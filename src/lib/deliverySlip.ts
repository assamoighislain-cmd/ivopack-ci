import { supabase } from './supabase';
import type { Order, OrderItem } from './types';
import { getPackInfo } from './packUtils';
import type { Product } from './types';

export async function createDeliverySlipFromOrder(
  order: Order,
  userId: string
): Promise<{ id: string; reference: string } | null> {
  const clientName = (order.clients as unknown as { name: string | null } | null)?.name ?? null;

  // Don't create a duplicate slip if one already exists for this order
  const { data: existing } = await supabase
    .from('delivery_slips')
    .select('id, reference')
    .eq('order_id', order.id)
    .maybeSingle();
  if (existing) return existing as { id: string; reference: string };

  const { data: slip, error: slipError } = await supabase
    .from('delivery_slips')
    .insert({
      user_id: userId,
      reference: '',
      destination: clientName,
      motif: 'Livraison client',
      notes: `Bon de sortie genere depuis la commande ${order.id.slice(0, 8)}`,
      order_id: order.id,
    })
    .select()
    .single();

  if (slipError || !slip) return null;

  const slipId = (slip as { id: string }).id;
  const reference = (slip as { reference: string }).reference;

  // Fetch order items from DB — callers (OrderList, OrderDetail) don't include order_items in their select
  let orderItems = order.order_items;
  if (!orderItems) {
    const { data: fetchedItems, error: fetchErr } = await supabase
      .from('order_items')
      .select('product_id, product_name, volume, quantity')
      .eq('order_id', order.id);
    if (fetchErr) {
      await supabase.from('delivery_slips').delete().eq('id', slipId);
      return null;
    }
    orderItems = (fetchedItems as OrderItem[]) ?? [];
  }

  // Fetch product pack info to convert pack quantities to units (bottles)
  const productIds = orderItems.map(i => i.product_id).filter(Boolean) as string[];
  const { data: productsData } = await supabase
    .from('products')
    .select('id, category, bottles_per_pack, units_per_packaging, packaging_label')
    .in('id', productIds);
  const productMap: Record<string, Product> = {};
  (productsData ?? []).forEach(p => { productMap[p.id] = p as unknown as Product; });

  const itemsToInsert = orderItems
    .filter(item => item.product_id && item.quantity > 0)
    .map(item => {
      const product = productMap[item.product_id!];
      const packInfo = getPackInfo(product);
      const unitQuantity = packInfo ? item.quantity * packInfo.packSize : item.quantity;
      return {
        slip_id: slipId,
        product_id: item.product_id,
        product_name: item.product_name,
        volume: item.volume,
        quantity: unitQuantity,
        is_bom_generated: false,
      };
    });

  if (itemsToInsert.length === 0) {
    await supabase.from('delivery_slips').delete().eq('id', slipId);
    return null;
  }

  const { error: itemsError } = await supabase
    .from('delivery_slip_items')
    .insert(itemsToInsert);

  if (itemsError) {
    await supabase.from('delivery_slips').delete().eq('id', slipId);
    return null;
  }

  return { id: slipId, reference };
}
