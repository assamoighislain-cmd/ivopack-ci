import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Order, OrderItem } from '../lib/types';
import { Calendar, Package, Filter, MapPin, Truck } from 'lucide-react';

interface DeliveryRow {
  product_name: string;
  volume: string;
  total_packs: number;
  total_bottles: number;
  clients: { name: string; address: string | null; commune: string | null; packs: number; bottles: number | null }[];
}

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

export default function DeliveryList(_props: Props) {
  const [orders, setOrders] = useState<(Order & { order_items: OrderItem[] })[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodStart, setPeriodStart] = useState('');
  const [periodEnd, setPeriodEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState('delivering');

  const fetchDeliveries = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('orders')
      .select('*, clients(name, address, commune), commercials(name, phone), order_items(*, products(bottles_per_pack))')
      .order('created_at', { ascending: false });

    const statuses = statusFilter.split(',').filter(Boolean);
    if (statuses.length > 0 && statuses.length < 5) {
      query = query.in('status', statuses);
    }

    if (periodStart) query = query.gte('created_at', periodStart);
    if (periodEnd) query = query.lte('created_at', periodEnd + 'T23:59:59');

    const { data, error } = await query;
    if (!error && data) setOrders(data as unknown as (Order & { order_items: OrderItem[] })[]);
    setLoading(false);
  }, [periodStart, periodEnd, statusFilter]);

  useEffect(() => {
    fetchDeliveries();
  }, [fetchDeliveries]);

  // Aggregate products across all orders
  const productMap: Record<string, DeliveryRow> = {};
  orders.forEach(order => {
    const client = order.clients as unknown as { name: string; address: string | null; commune: string | null } | null;
    order.order_items.forEach(item => {
      const bpp = (item as unknown as { products?: { bottles_per_pack: number | null } | null }).products?.bottles_per_pack ?? null;
      const key = `${item.product_name}-${item.volume}`;
      if (!productMap[key]) {
        productMap[key] = { product_name: item.product_name, volume: item.volume, total_packs: 0, total_bottles: 0, clients: [] };
      }
      const bottles = bpp ? item.quantity * bpp : 0;
      productMap[key].total_packs += item.quantity;
      productMap[key].total_bottles += bottles;
      productMap[key].clients.push({
        name: client?.name ?? 'Inconnu',
        address: client?.address ?? null,
        commune: client?.commune ?? null,
        packs: item.quantity,
        bottles: bpp ? item.quantity * bpp : null,
      });
    });
  });

  const deliveryRows = Object.values(productMap).sort((a, b) => b.total_packs - a.total_packs);
  const grandTotalPacks = deliveryRows.reduce((s, r) => s + r.total_packs, 0);
  const grandTotalBottles = deliveryRows.reduce((s, r) => s + r.total_bottles, 0);

  // Also build per-commercial grouping
  const commercialMap: Record<string, { name: string; orders: (Order & { order_items: OrderItem[] })[] }> = {};
  orders.forEach(order => {
    const comm = order.commercials as unknown as { name: string } | null;
    const key = comm?.name ?? '_none';
    if (!commercialMap[key]) {
      commercialMap[key] = { name: comm?.name ?? 'Non assigne', orders: [] };
    }
    commercialMap[key].orders.push(order);
  });
  const commercialGroups = Object.values(commercialMap);

  const setQuickPeriod = (days: number) => {
    const end = new Date();
    const start = new Date();
    start.setDate(start.getDate() - days);
    setPeriodStart(start.toISOString().split('T')[0]);
    setPeriodEnd(end.toISOString().split('T')[0]);
  };

  const thisMonth = () => {
    const now = new Date();
    setPeriodStart(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`);
    setPeriodEnd(now.toISOString().split('T')[0]);
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800">Produits a livrer</h1>
        <p className="text-slate-500 text-sm mt-0.5">Liste globale des produits a livrer par periode</p>
      </div>

      {/* Period filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 mb-6">
        <div className="flex items-center gap-2 mb-3">
          <Filter className="w-4 h-4 text-slate-500" />
          <span className="text-sm font-medium text-slate-700">Filtrer par periode</span>
        </div>
        <div className="flex flex-wrap gap-2 mb-3">
          <button onClick={() => { setPeriodStart(''); setPeriodEnd(''); }} className={`text-xs font-medium px-3 py-1.5 rounded-lg transition-colors ${!periodStart && !periodEnd ? 'bg-primary-100 text-primary-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
            Tout
          </button>
          <button onClick={() => setQuickPeriod(7)} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors">
            7 derniers jours
          </button>
          <button onClick={() => setQuickPeriod(30)} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors">
            30 derniers jours
          </button>
          <button onClick={thisMonth} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors">
            Ce mois
          </button>
        </div>
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="flex items-center gap-2 flex-1">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input type="date" value={periodStart} onChange={(e) => setPeriodStart(e.target.value)} className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <span className="text-sm text-slate-400 self-center">a</span>
          <div className="flex items-center gap-2 flex-1">
            <Calendar className="w-4 h-4 text-slate-400" />
            <input type="date" value={periodEnd} onChange={(e) => setPeriodEnd(e.target.value)} className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
          >
            <option value="delivering">En livraison</option>
            <option value="delivered">Livrees</option>
            <option value="pending">En attente</option>
            <option value="confirmed">Confirmee</option>
            <option value="collected">Collectee</option>
            <option value="">Tous</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : deliveryRows.length === 0 ? (
        <div className="text-center py-20">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun produit a livrer pour cette periode</p>
        </div>
      ) : (
        <>
          {/* Global summary table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mb-6">
            <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">Recapitulatif par produit</h2>
              <div className="text-right">
                <span className="text-sm font-bold text-primary-700">{grandTotalPacks.toLocaleString('fr-FR')} packs</span>
                {grandTotalBottles > 0 && (
                  <span className="text-xs text-slate-500 ml-2">= {grandTotalBottles.toLocaleString('fr-FR')} btl</span>
                )}
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50">
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Produit</th>
                    <th className="text-center px-4 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Volume</th>
                    <th className="text-center px-4 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Packs</th>
                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Clients</th>
                  </tr>
                </thead>
                <tbody>
                  {deliveryRows.map((row, i) => (
                    <tr key={i} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium text-slate-800">{row.product_name}</td>
                      <td className="px-4 py-3 text-center"><span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{row.volume}</span></td>
                      <td className="px-4 py-3 text-center">
                        <span className="text-sm font-bold text-slate-800">{row.total_packs}</span>
                        {row.total_bottles > 0 && (
                          <span className="block text-xs text-slate-400">{row.total_bottles.toLocaleString('fr-FR')} btl</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {row.clients.map((c, j) => (
                          <span key={j}>
                            {c.name} ({c.packs} pack{c.packs > 1 ? 's' : ''}{c.bottles != null ? ` / ${c.bottles.toLocaleString('fr-FR')} btl` : ''}){j < row.clients.length - 1 ? ', ' : ''}
                          </span>
                        ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Per-commercial delivery detail */}
          {commercialGroups.length > 0 && (
            <div className="space-y-4">
              <h2 className="font-semibold text-slate-800 text-sm uppercase tracking-wider">Details par commercial</h2>
              {commercialGroups.map((group) => {
                const commPacks: Record<string, number> = {};
                group.orders.forEach(o => {
                  o.order_items.forEach(item => {
                    commPacks[item.product_name] = (commPacks[item.product_name] || 0) + item.quantity;
                  });
                });
                const commTotal = Object.values(commPacks).reduce((s, v) => s + v, 0);

                return (
                  <div key={group.name} className="bg-white rounded-2xl border border-slate-200 p-4">
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-8 h-8 rounded-lg bg-accent-100 flex items-center justify-center flex-shrink-0">
                        <Truck className="w-4 h-4 text-accent-600" />
                      </div>
                      <div className="flex-1">
                        <h3 className="font-semibold text-slate-800">{group.name}</h3>
                        <p className="text-xs text-slate-500">{group.orders.length} commande{group.orders.length > 1 ? 's' : ''} - {commTotal} pack{commTotal > 1 ? 's' : ''}</p>
                      </div>
                    </div>
                    <div className="space-y-2">
                      {group.orders.map(order => {
                        const client = order.clients as unknown as { name: string; address: string | null; commune: string | null } | null;
                        const addr = [client?.address, client?.commune].filter(Boolean).join(', ');
                        return (
                          <div key={order.id} className="bg-slate-50 rounded-xl p-3">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-medium text-slate-800">{client?.name ?? 'Inconnu'}</p>
                                {addr && (
                                  <p className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                                    <MapPin className="w-3 h-3" />{addr}
                                  </p>
                                )}
                              </div>
                              <span className="text-xs text-slate-400 flex-shrink-0">{new Date(order.created_at).toLocaleDateString('fr-FR')}</span>
                              {order.delivery_date && (
                                <span className="text-xs text-blue-600 font-medium flex items-center gap-1 flex-shrink-0">
                                  <Calendar className="w-3 h-3" />Liv. {new Date(order.delivery_date).toLocaleDateString('fr-FR')}
                                </span>
                              )}
                            </div>
                            <div className="flex flex-wrap gap-2 mt-2">
                              {order.order_items.map(item => (
                                <span key={item.id} className="inline-flex px-2 py-0.5 rounded-lg text-xs font-medium bg-white border border-slate-200 text-slate-700">
                                  {item.product_name} &times;{item.quantity} pack{item.quantity > 1 ? 's' : ''}
                                </span>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
