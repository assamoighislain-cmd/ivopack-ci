import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { createDeliverySlipFromOrder } from '../lib/deliverySlip';
import type { Order, OrderItem, FneInvoice, Livreur } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { useCompanySettings } from '../hooks/useCompanySettings';
import { ArrowLeft, Package, Truck, CheckCircle2, XCircle, Clock, User, MapPin, MessageCircle, Printer, X, AlertCircle, ShieldCheck, Loader2, QrCode, ExternalLink, FileCheck, Trash2, Calendar } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

interface Props {
  orderId: string;
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

interface ExtendedClient {
  name: string;
  commune: string | null;
  address: string | null;
  phone: string | null;
  whatsapp: string | null;
}

interface ExtendedItem extends OrderItem {
  products?: { bottles_per_pack: number | null; category: string | null } | null;
}

const statusConfig: Record<string, { label: string; color: string; bg: string; icon: typeof Clock }> = {
  pending:   { label: 'En attente',   color: 'text-amber-700',  bg: 'bg-amber-100',  icon: Clock },
  confirmed: { label: 'Confirmee',    color: 'text-blue-700',   bg: 'bg-blue-100',   icon: Package },
  collected: { label: 'Collectee',     color: 'text-indigo-700', bg: 'bg-indigo-100', icon: Package },
  delivering:{ label: 'En livraison', color: 'text-purple-700', bg: 'bg-purple-100', icon: Truck },
  delivered: { label: 'Livree',       color: 'text-green-700',  bg: 'bg-green-100',  icon: CheckCircle2 },
  cancelled: { label: 'Annulee',      color: 'text-red-700',    bg: 'bg-red-100',    icon: XCircle },
};

function BonLivraison({ order, orderItems, client, commercial, logoUrl, onClose }: {
  order: Order;
  orderItems: ExtendedItem[];
  client: ExtendedClient | null;
  commercial: { name: string; phone: string | null } | null;
  logoUrl: string | null;
  onClose: () => void;
}) {
  const dateStr = new Date(order.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  const ref = `BL-${order.id.slice(0, 8).toUpperCase()}`;
  const deliveryStr = order.delivery_date ? new Date(order.delivery_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }) : null;

  return (
    <div className="fixed inset-0 z-50 bg-white overflow-y-auto" id="bon-livraison-print">
      <style>{`
        @media print {
          .no-print { display: none !important; }
          #bon-livraison-print { position: static !important; overflow: visible !important; }
          body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
        }
      `}</style>

      {/* Toolbar (hidden on print) */}
      <div className="no-print sticky top-0 z-10 bg-slate-800 px-6 py-3 flex items-center justify-between">
        <p className="text-white text-sm font-medium">Apercu du bon de livraison</p>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium px-4 py-2 rounded-lg transition-colors"
          >
            <Printer className="w-4 h-4" />
            Imprimer
          </button>
          <button
            onClick={onClose}
            className="p-2 text-slate-300 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* A4 slip */}
      <div className="max-w-[794px] mx-auto my-6 no-print:shadow-xl" style={{ fontFamily: 'Arial, sans-serif' }}>
        <div className="bg-white border border-slate-200 p-10">

          {/* Header */}
          <div className="flex items-start justify-between mb-8">
            <div>
              <div className="flex items-center gap-3 mb-1">
                {logoUrl ? (
                  <div className="w-12 h-12 rounded-xl overflow-hidden border border-slate-200 bg-white flex items-center justify-center">
                    <img src={logoUrl} alt="Logo" className="w-full h-full object-contain p-1" />
                  </div>
                ) : (
                  <div className="w-10 h-10 bg-primary-600 rounded-xl flex items-center justify-center">
                    <Package className="w-5 h-5 text-white" />
                  </div>
                )}
                <div>
                  <h1 className="text-2xl font-black text-slate-900 tracking-tight">IVOPACK</h1>
                  <p className="text-xs text-slate-500">Production & Distribution</p>
                </div>
              </div>
            </div>
            <div className="text-right">
              <h2 className="text-xl font-bold text-slate-800 uppercase tracking-wider">Bon de Livraison</h2>
              <p className="text-sm text-slate-500 mt-1">Ref: <span className="font-mono font-semibold text-slate-700">{ref}</span></p>
              <p className="text-sm text-slate-500">Date: <span className="font-medium text-slate-700">{dateStr}</span></p>
              {deliveryStr && <p className="text-sm text-slate-500">Livraison prevue: <span className="font-medium text-slate-700">{deliveryStr}</span></p>}
            </div>
          </div>

          {/* Divider */}
          <div className="h-0.5 bg-slate-800 mb-6" />

          {/* Client & Commercial info */}
          <div className="grid grid-cols-2 gap-8 mb-8">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Client</p>
              <div className="bg-slate-50 rounded-lg p-4">
                <p className="font-bold text-slate-800 text-base">{client?.name ?? '—'}</p>
                {client?.address && <p className="text-sm text-slate-600 mt-1">{client.address}</p>}
                {client?.commune && <p className="text-sm text-slate-600">{client.commune}</p>}
                {client?.phone && <p className="text-sm text-slate-500 mt-1">{client.phone}</p>}
              </div>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Commercial</p>
              <div className="bg-slate-50 rounded-lg p-4">
                {commercial ? (
                  <>
                    <p className="font-bold text-slate-800 text-base">{commercial.name}</p>
                    {commercial.phone && <p className="text-sm text-slate-500 mt-1">{commercial.phone}</p>}
                  </>
                ) : (
                  <p className="text-sm text-slate-400">Non assigne</p>
                )}
              </div>
            </div>
          </div>

          {/* Products table */}
          <table className="w-full mb-3" style={{ borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ backgroundColor: '#1e293b' }}>
                <th className="text-left px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Produit</th>
                <th className="text-center px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Volume</th>
                <th className="text-center px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Packs</th>
                <th className="text-center px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Bouteilles</th>
                <th className="text-right px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Prix unit.</th>
                <th className="text-right px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Sous-total</th>
              </tr>
            </thead>
            <tbody>
              {orderItems.filter(i => i.products?.category !== 'autre').map((item, i) => {
                const bpp = item.products?.bottles_per_pack;
                const bottles = bpp ? item.quantity * bpp : '—';
                return (
                  <tr key={item.id} style={{ backgroundColor: i % 2 === 0 ? '#f8fafc' : '#ffffff', borderBottom: '1px solid #e2e8f0' }}>
                    <td className="px-4 py-3 text-sm font-medium text-slate-800">{item.product_name}</td>
                    <td className="px-4 py-3 text-center text-sm text-slate-600">{item.volume}</td>
                    <td className="px-4 py-3 text-center text-sm font-semibold text-slate-800">{item.quantity}</td>
                    <td className="px-4 py-3 text-center text-sm text-slate-600">{typeof bottles === 'number' ? bottles.toLocaleString('fr-FR') : bottles}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-600">{item.unit_price.toLocaleString('fr-FR')} FCFA</td>
                    <td className="px-4 py-3 text-right text-sm font-semibold text-slate-800">{item.subtotal.toLocaleString('fr-FR')} FCFA</td>
                  </tr>
                );
              })}
            </tbody>
          </table>

          {/* Fermetures table */}
          {(() => {
            const fermetureItems = orderItems.filter(i => i.products?.category === 'autre');
            if (fermetureItems.length === 0) return null;
            return (
              <table className="w-full mb-6" style={{ borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ backgroundColor: '#0f766e' }}>
                    <th className="text-left px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Fermeture / Emballage</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Volume</th>
                    <th className="text-center px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Quantite</th>
                    <th className="text-right px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Prix unit.</th>
                    <th className="text-right px-4 py-3 text-xs font-bold text-white uppercase tracking-wider">Sous-total</th>
                  </tr>
                </thead>
                <tbody>
                  {fermetureItems.map((item, i) => (
                    <tr key={item.id} style={{ backgroundColor: '#f0fdfa', borderBottom: '1px solid #99f6e4' }}>
                      <td className="px-4 py-3 text-sm font-medium text-slate-800">{item.product_name}</td>
                      <td className="px-4 py-3 text-center text-sm text-slate-600">{item.volume}</td>
                      <td className="px-4 py-3 text-center text-sm font-semibold text-teal-800">{item.quantity.toLocaleString('fr-FR')}</td>
                      <td className="px-4 py-3 text-right text-sm text-slate-600">{item.unit_price.toLocaleString('fr-FR')} FCFA</td>
                      <td className="px-4 py-3 text-right text-sm font-semibold text-slate-800">{item.subtotal.toLocaleString('fr-FR')} FCFA</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            );
          })()}

          {/* Total */}
          <div className="flex justify-end mb-8">
            <div className="bg-slate-800 text-white rounded-xl px-6 py-4 text-right min-w-[240px]">
              <p className="text-xs uppercase tracking-wider text-slate-400 mb-1">Total de la commande</p>
              <p className="text-2xl font-black">{order.total.toLocaleString('fr-FR')} FCFA</p>
            </div>
          </div>

          {/* Notes */}
          {order.notes && (
            <div className="mb-8 p-4 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-1">Instructions</p>
              <p className="text-sm text-amber-800 whitespace-pre-wrap">{order.notes}</p>
            </div>
          )}



          {/* Signatures */}
          <div className="h-0.5 bg-slate-200 mb-6" />
          <div className="grid grid-cols-2 gap-x-12 gap-y-10">
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-6">Signature de l'administrateur</p>
              <div className="border-b-2 border-slate-300 h-12" />
              <p className="text-xs text-slate-400 mt-2">Nom & Cachet</p>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-6">Signature du gestionnaire de stock</p>
              <div className="border-b-2 border-slate-300 h-12" />
              <p className="text-xs text-slate-400 mt-2">Nom & Cachet</p>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-6">Signature du livreur</p>
              <div className="border-b-2 border-slate-300 h-12" />
              <p className="text-xs text-slate-400 mt-2">Nom & Cachet</p>
            </div>
            <div>
              <p className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-6">Visa du responsable de sécurité</p>
              <div className="border-b-2 border-slate-300 h-12" />
              <p className="text-xs text-slate-400 mt-2">Nom & Cachet</p>
            </div>
          </div>

          {/* Footer */}
          <div className="mt-8 pt-4 border-t border-slate-200 text-center">
            <p className="text-xs text-slate-400">Document genere par IVOPACK CRM — {new Date().toLocaleDateString('fr-FR')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderDetail({ orderId, onNavigate }: Props) {
  const { role, user } = useAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [orderItems, setOrderItems] = useState<ExtendedItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showPrint, setShowPrint] = useState(false);
  const [noWhatsApp, setNoWhatsApp] = useState(false);
  const { logoUrl } = useCompanySettings();
  const [fneInvoices, setFneInvoices] = useState<FneInvoice[]>([]);
  const [certifying, setCertifying] = useState(false);
  const [certifyError, setCertifyError] = useState<string | null>(null);
  const [certifySuccess, setCertifySuccess] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<'cancel' | 'delete' | null>(null);
  const [editingDelivery, setEditingDelivery] = useState(false);
  const [deliveryDateInput, setDeliveryDateInput] = useState('');
  const [savingDelivery, setSavingDelivery] = useState(false);
  const [livreurs, setLivreurs] = useState<Livreur[]>([]);
  const [showLivreurPicker, setShowLivreurPicker] = useState(false);
  const [delivering, setDelivering] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);

  const fetchFneInvoices = useCallback(async () => {
    const { data } = await supabase
      .from('fne_invoices')
      .select('*')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false });
    if (data) setFneInvoices(data as unknown as FneInvoice[]);
  }, [orderId]);

  useEffect(() => {
    supabase
      .from('orders')
      .select('*, clients(name, commune, address, phone, whatsapp), commercials(name, phone)')
      .eq('id', orderId)
      .single()
      .then(({ data, error }) => {
        if (!error && data) setOrder(data as unknown as Order);
        setLoading(false);
      });

    supabase
      .from('order_items')
      .select('*, products(bottles_per_pack, category)')
      .eq('order_id', orderId)
      .then(({ data, error }) => {
        if (!error && data) setOrderItems(data as unknown as ExtendedItem[]);
      });

    fetchFneInvoices();

    supabase.from('livreurs').select('*').eq('active', true).order('name').then(({ data }) => {
      if (data) setLivreurs(data as Livreur[]);
    });
  }, [orderId, fetchFneInvoices]);

  const handleCertifyFne = async () => {
    setCertifying(true);
    setCertifyError(null);
    setCertifySuccess(null);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch(`${SUPABASE_URL}/functions/v1/fne-certify`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${session?.access_token}`,
        },
        body: JSON.stringify({ orderId }),
      });
      const json = await res.json();
      if (!res.ok || json.error) {
        setCertifyError(json.error ?? 'Erreur lors de la certification FNE');
      } else {
        setCertifySuccess(`Facture certifiee : ${json.reference}`);
        fetchFneInvoices();
        setTimeout(() => setCertifySuccess(null), 5000);
      }
    } catch {
      setCertifyError('Erreur reseau lors de la certification FNE');
    }
    setCertifying(false);
  };

  const updateStatus = async (status: string) => {
    setStatusError(null);
    const { error } = await supabase
      .from('orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) {
      setStatusError(error.message);
      return;
    }
    if (order) {
      setOrder({ ...order, status: status as Order['status'] });
      if (status === 'delivering' && user) {
        createDeliverySlipFromOrder(order, user.id).catch(() => {});
        const clientName = (order.clients as unknown as { name: string } | null)?.name ?? 'Client';
        fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-push-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({ orderId, clientName }),
        }).catch(() => {});
      }
    }
  };

  const startDelivering = async (livreurId: string | null) => {
    setDelivering(true);
    setShowLivreurPicker(false);
    setStatusError(null);
    const { error } = await supabase
      .from('orders')
      .update({ status: 'delivering', livreur_id: livreurId, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) {
      setStatusError(error.message);
      setDelivering(false);
      return;
    }
    if (order) {
      setOrder({ ...order, status: 'delivering', livreur_id: livreurId });
      if (user) createDeliverySlipFromOrder(order, user.id).catch(() => {});
      const clientName = (order.clients as unknown as { name: string } | null)?.name ?? 'Client';
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-push-notification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ orderId, clientName }),
      }).catch(() => {});
    }
    setDelivering(false);
  };

  const handleMettreEnLivraison = () => {
    if (!order) return;
    if (order.livreur_id) {
      updateStatus('delivering');
    } else {
      setShowLivreurPicker(true);
    }
  };

  const deleteOrder = async () => {
    if (!confirm('Supprimer cette commande ? Cette action est irréversible.')) return;
    await supabase.from('order_items').delete().eq('order_id', orderId);
    await supabase.from('orders').delete().eq('id', orderId);
    onNavigate('orders');
  };

  const saveDeliveryDate = async () => {
    setSavingDelivery(true);
    const { error } = await supabase
      .from('orders')
      .update({ delivery_date: deliveryDateInput || null, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (!error && order) {
      setOrder({ ...order, delivery_date: deliveryDateInput || null });
      setEditingDelivery(false);
    }
    setSavingDelivery(false);
  };

  const startEditDelivery = () => {
    setDeliveryDateInput(order?.delivery_date ?? '');
    setEditingDelivery(true);
  };

  const handleConfirm = () => {
    if (confirmAction === 'cancel') updateStatus('cancelled');
    else if (confirmAction === 'delete') deleteOrder();
    setConfirmAction(null);
  };

  const handleWhatsApp = () => {
    const clientData = order?.clients as unknown as ExtendedClient | null;
    const rawPhone = clientData?.whatsapp || clientData?.phone;
    if (!rawPhone) {
      setNoWhatsApp(true);
      setTimeout(() => setNoWhatsApp(false), 3000);
      return;
    }

    const phone = rawPhone.replace(/\D/g, '');
    const dateStr = new Date(order!.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
    const ref = `BL-${order!.id.slice(0, 8).toUpperCase()}`;

    let msg = `*Bon de commande — IVOPACK*\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `📋 Ref: ${ref}\n`;
    msg += `📅 Date: ${dateStr}\n`;
    if (order!.delivery_date) {
      const deliveryStr = new Date(order!.delivery_date).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
      msg += `🚚 Livraison prevue: ${deliveryStr}\n`;
    }
    msg += `👤 Client: ${clientData?.name ?? '—'}\n`;
    msg += `━━━━━━━━━━━━━━━━━━━━\n\n`;
    msg += `*Produits commandés:*\n`;

    orderItems.filter(i => i.products?.category !== 'autre').forEach(item => {
      const bpp = item.products?.bottles_per_pack;
      const bottles = bpp ? ` = ${(item.quantity * bpp).toLocaleString('fr-FR')} btl` : '';
      msg += `• ${item.product_name} (${item.volume})\n`;
      msg += `  ${item.quantity} pack${item.quantity > 1 ? 's' : ''}${bottles} — ${item.subtotal.toLocaleString('fr-FR')} FCFA\n`;
    });

    const fermetureItems = orderItems.filter(i => i.products?.category === 'autre');
    if (fermetureItems.length > 0) {
      msg += `\n*Fermetures:*\n`;
      fermetureItems.forEach(item => {
        msg += `• ${item.product_name} (${item.volume}) — ${item.quantity.toLocaleString('fr-FR')} unites\n`;
      });
    }

    msg += `\n━━━━━━━━━━━━━━━━━━━━\n`;
    msg += `💰 *Total: ${order!.total.toLocaleString('fr-FR')} FCFA*\n`;
    if (order!.notes) msg += `\n📝 ${order!.notes}\n`;
    msg += `\nMerci pour votre confiance ! 🙏\n— Equipe IVOPACK`;

    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, '_blank');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!order) {
    return (
      <div className="text-center py-20">
        <p className="text-slate-500">Commande non trouvee</p>
        <button onClick={() => onNavigate('orders')} className="mt-3 text-primary-600 text-sm font-medium">Retour</button>
      </div>
    );
  }

  const sc = statusConfig[order.status];
  const StatusIcon = sc.icon;
  const client = order.clients as unknown as ExtendedClient | null;
  const commercial = order.commercials as unknown as { name: string; phone: string | null } | null;

  return (
    <>
      {showPrint && (
        <BonLivraison
          order={order}
          orderItems={orderItems}
          client={client}
          commercial={commercial}
          logoUrl={logoUrl}
          onClose={() => setShowPrint(false)}
        />
      )}

      <div className="max-w-2xl mx-auto animate-fade-in">
        <button
          onClick={() => onNavigate('orders')}
          className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux commandes
        </button>

        {/* Status header */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-4">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-xl font-bold text-slate-800 mb-2">Commande</h1>
              <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-sm font-medium ${sc.bg} ${sc.color}`}>
                <StatusIcon className="w-4 h-4" />
                {sc.label}
              </span>
            </div>
            <p className="text-sm text-slate-500">{new Date(order.created_at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })}</p>
          </div>

          {/* Action buttons */}
          <div className="flex flex-wrap gap-2 mt-4 pt-4 border-t border-slate-100">
            {order.status === 'pending' && (
              <>
                <button onClick={() => updateStatus('confirmed')} className="text-xs font-medium px-4 py-2 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors">Confirmer</button>
                <button onClick={() => setConfirmAction('delete')} className="text-xs font-medium px-4 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-colors">Supprimer</button>
              </>
            )}
            {order.status === 'confirmed' && (
              <>
                {(role === 'admin' || role === 'assistante_direction') && (
                  <button onClick={handleMettreEnLivraison} disabled={delivering} className="text-xs font-medium px-4 py-2 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors disabled:opacity-50 flex items-center gap-1.5">
                    {delivering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Truck className="w-3.5 h-3.5" />}
                    Mettre en livraison
                  </button>
                )}
                <button onClick={() => setConfirmAction('cancel')} className="text-xs font-medium px-4 py-2 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-colors">Annuler</button>
              </>
            )}
            {order.status === 'delivering' && (role === 'livreur' || role === 'commercial') && (
              <button onClick={() => updateStatus('delivered')} className="text-xs font-medium px-4 py-2 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors">Marquer livree</button>
            )}

            {/* Separator */}
            <div className="flex-1" />

            {/* WhatsApp */}
            <div className="relative">
              <button
                onClick={handleWhatsApp}
                className="inline-flex items-center gap-2 text-xs font-medium px-4 py-2 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </button>
              {noWhatsApp && (
                <div className="absolute bottom-full mb-2 right-0 bg-slate-800 text-white text-xs rounded-lg px-3 py-2 whitespace-nowrap flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 text-amber-400" />
                  Aucun numero WhatsApp / telephone
                </div>
              )}
            </div>

            {/* Print */}
            <button
              onClick={() => setShowPrint(true)}
              className="inline-flex items-center gap-2 text-xs font-medium px-4 py-2 rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              Bon de livraison
            </button>
          </div>
          {statusError && (
            <div className="mt-3 flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {statusError}
            </div>
          )}
        </div>

        {/* Delivery date card */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 mb-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <Calendar className="w-4 h-4 text-blue-500" />
              Date de livraison souhaitee
            </h2>
            {!editingDelivery && (
              <button
                onClick={startEditDelivery}
                className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors"
              >
                {order.delivery_date ? 'Modifier' : 'Definir'}
              </button>
            )}
          </div>
          {editingDelivery ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={deliveryDateInput}
                onChange={(e) => setDeliveryDateInput(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              />
              <button
                onClick={saveDeliveryDate}
                disabled={savingDelivery}
                className="inline-flex items-center gap-1.5 text-xs font-medium px-4 py-2 rounded-lg bg-primary-600 text-white hover:bg-primary-700 transition-colors disabled:opacity-50"
              >
                {savingDelivery ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Enregistrer
              </button>
              <button
                onClick={() => setEditingDelivery(false)}
                className="text-xs font-medium px-4 py-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors"
              >
                Annuler
              </button>
            </div>
          ) : order.delivery_date ? (
            <p className="mt-2 text-sm text-slate-700">
              {new Date(order.delivery_date).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
            </p>
          ) : (
            <p className="mt-2 text-sm text-slate-400">Aucune date definie</p>
          )}
        </div>

        {/* Client & Commercial */}
        <div className="grid sm:grid-cols-2 gap-4 mb-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-3 uppercase tracking-wider">Client</h2>
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
                <User className="w-4 h-4 text-primary-600" />
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">{client?.name ?? 'Inconnu'}</p>
                {client?.address && <p className="text-xs text-slate-500">{client.address}</p>}
                {client?.commune && (
                  <span className="flex items-center gap-1 text-xs text-slate-500 mt-0.5">
                    <MapPin className="w-3 h-3" />{client.commune}
                  </span>
                )}
                {client?.phone && <p className="text-xs text-slate-400 mt-1">{client.phone}</p>}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-3 uppercase tracking-wider">Commercial / Livreur</h2>
            {commercial ? (
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-accent-100 flex items-center justify-center flex-shrink-0">
                  <Truck className="w-4 h-4 text-accent-600" />
                </div>
                <div>
                  <p className="text-sm font-medium text-slate-800">{commercial.name}</p>
                  {commercial.phone && <p className="text-xs text-slate-500">{commercial.phone}</p>}
                </div>
              </div>
            ) : (
              <p className="text-sm text-slate-400">Non assigne</p>
            )}
          </div>
        </div>

        {/* Order items */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 mb-4">
          <h2 className="text-sm font-semibold text-slate-800 mb-4 uppercase tracking-wider">Produits commandes</h2>
          <div className="space-y-3">
            {orderItems.filter(i => i.products?.category !== 'autre').map((item) => {
              const bpp = item.products?.bottles_per_pack;
              const totalBottles = bpp ? item.quantity * bpp : null;
              return (
                <div key={item.id} className="flex items-center justify-between py-2 border-b border-slate-100 last:border-0">
                  <div>
                    <p className="text-sm font-medium text-slate-800">{item.product_name}</p>
                    <p className="text-xs text-slate-500">
                      {item.volume} &mdash; <span className="font-medium">{item.quantity} pack{item.quantity > 1 ? 's' : ''}</span>
                      {totalBottles != null && <span className="text-slate-400"> = {totalBottles.toLocaleString('fr-FR')} btl</span>}
                    </p>
                  </div>
                  <p className="text-sm font-semibold text-slate-700">{item.subtotal.toLocaleString('fr-FR')} FCFA</p>
                </div>
              );
            })}
          </div>

          {/* Fermetures */}
          {orderItems.some(i => i.products?.category === 'autre') && (
            <div className="mt-4 pt-3 border-t border-teal-100">
              <p className="text-xs font-semibold text-teal-700 uppercase tracking-wider mb-2">Fermetures / Emballages</p>
              <div className="space-y-2">
                {orderItems.filter(i => i.products?.category === 'autre').map((item) => (
                  <div key={item.id} className="flex items-center justify-between py-1.5 bg-teal-50/50 rounded-lg px-3">
                    <div>
                      <p className="text-sm font-medium text-slate-700">{item.product_name}</p>
                      <p className="text-xs text-slate-500">{item.volume} &mdash; <span className="font-medium">{item.quantity.toLocaleString('fr-FR')} unites</span></p>
                    </div>
                    <p className="text-sm font-semibold text-teal-700">{item.subtotal.toLocaleString('fr-FR')} FCFA</p>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="mt-4 pt-4 border-t border-slate-200 flex items-center justify-between">
            <span className="font-semibold text-slate-800">Total</span>
            <span className="text-lg font-bold text-primary-700">{order.total.toLocaleString('fr-FR')} FCFA</span>
          </div>
        </div>

        {/* Notes */}
        {order.notes && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5">
            <h2 className="text-sm font-semibold text-slate-800 mb-2 uppercase tracking-wider">Notes</h2>
            <p className="text-sm text-slate-600 whitespace-pre-wrap">{order.notes}</p>
          </div>
        )}

        {/* FNE Certification */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-primary-600" />
              Facturation FNE (DGI)
            </h2>
            {fneInvoices.find(i => i.status === 'certified' && i.invoice_type === 'sale') && (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-100 text-emerald-700">
                <FileCheck className="w-3 h-3" />
                Certifiee
              </span>
            )}
          </div>

          {certifyError && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm mb-3">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {certifyError}
            </div>
          )}

          {certifySuccess && (
            <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl px-4 py-3 text-sm mb-3">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              {certifySuccess}
            </div>
          )}

          {fneInvoices.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-6 text-center">
              <ShieldCheck className="w-10 h-10 text-slate-300 mb-2" />
              <p className="text-sm text-slate-500 mb-3">Cette commande n'est pas encore certifiee FNE</p>
              <button
                onClick={handleCertifyFne}
                disabled={certifying || order.status === 'cancelled'}
                className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50 text-sm"
              >
                {certifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                {certifying ? 'Certification...' : 'Certifier la facture FNE'}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {fneInvoices.map((inv) => {
                const isRefund = inv.invoice_type === 'refund';
                const isFailed = inv.status === 'failed';
                return (
                  <div key={inv.id} className={`rounded-xl border p-4 ${
                    isFailed ? 'border-red-200 bg-red-50' :
                    isRefund ? 'border-orange-200 bg-orange-50' :
                    inv.status === 'refunded' ? 'border-slate-200 bg-slate-50' :
                    'border-emerald-200 bg-emerald-50'
                  }`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap mb-1">
                          <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                            isFailed ? 'bg-red-100 text-red-700' :
                            isRefund ? 'bg-orange-100 text-orange-700' :
                            inv.status === 'refunded' ? 'bg-slate-100 text-slate-600' :
                            'bg-emerald-100 text-emerald-700'
                          }`}>
                            {isFailed ? <AlertCircle className="w-3 h-3" /> :
                             isRefund ? <XCircle className="w-3 h-3" /> :
                             <CheckCircle2 className="w-3 h-3" />}
                            {isFailed ? 'Echec' : isRefund ? 'Avoir' : inv.status === 'refunded' ? 'Annulee' : 'Certifiee'}
                          </span>
                          {inv.fne_reference && (
                            <span className="font-mono text-sm font-semibold text-slate-800">{inv.fne_reference}</span>
                          )}
                        </div>
                        {inv.error_message && (
                          <p className="text-xs text-red-600 mt-1">{inv.error_message}</p>
                        )}
                        {inv.amount != null && (
                          <p className="text-xs text-slate-500 mt-1">
                            Montant TTC: {inv.amount.toLocaleString('fr-FR')} FCFA
                            {inv.vat_amount != null && ` - TVA: ${inv.vat_amount.toLocaleString('fr-FR')} FCFA`}
                          </p>
                        )}
                        {inv.balance_sticker != null && (
                          <p className="text-xs text-slate-400 mt-0.5">Solde stickers: {inv.balance_sticker}</p>
                        )}
                        <p className="text-xs text-slate-400 mt-0.5">
                          {new Date(inv.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                        </p>
                      </div>
                      {inv.fne_token && (
                        <a
                          href={inv.fne_token}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex flex-col items-center gap-1 p-2 text-slate-500 hover:text-primary-600 hover:bg-white rounded-lg transition-colors flex-shrink-0"
                          title="Verifier sur la plateforme DGI"
                        >
                          <QrCode className="w-6 h-6" />
                          <span className="text-xs">Verifier</span>
                        </a>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Certify button if no successful certification */}
              {!fneInvoices.find(i => i.status === 'certified' && i.invoice_type === 'sale') && order.status !== 'cancelled' && (
                <button
                  onClick={handleCertifyFne}
                  disabled={certifying}
                  className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors disabled:opacity-50 text-sm w-full justify-center"
                >
                  {certifying ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                  {certifying ? 'Certification...' : 'Reessayer la certification FNE'}
                </button>
              )}
            </div>
          )}

          <p className="text-xs text-slate-400 mt-3 flex items-center gap-1">
            <ExternalLink className="w-3 h-3" />
            Configurez vos parametres FNE dans l'onglet Facturation FNE
          </p>
        </div>
      </div>

      {showLivreurPicker && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full my-auto">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                <Truck className="w-5 h-5 text-purple-600" />
              </div>
              <div>
                <h3 className="text-base font-semibold text-slate-800">Assigner un livreur</h3>
                <p className="text-xs text-slate-500">Aucun livreur n'est assigne a cette commande</p>
              </div>
            </div>
            <p className="text-sm text-slate-600 mb-4">Choisissez un livreur pour mettre la commande en livraison. La commande apparaitra dans sa rubrique de livraisons.</p>
            <div className="space-y-1.5 max-h-56 overflow-y-auto mb-4">
              {livreurs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Aucun livreur actif. Creez un livreur d'abord.</p>
              ) : livreurs.map(l => (
                <button key={l.id} onClick={() => startDelivering(l.id)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-purple-50 transition-colors text-left">
                  <Truck className="w-4 h-4 text-purple-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700 truncate">{l.name}</p>
                    {(l.zone || l.vehicle) && <p className="text-xs text-slate-400 truncate">{[l.zone, l.vehicle].filter(Boolean).join(' · ')}</p>}
                  </div>
                </button>
              ))}
            </div>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowLivreurPicker(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Annuler</button>
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full my-auto">
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${confirmAction === 'delete' ? 'bg-red-100' : 'bg-amber-100'}`}>
                {confirmAction === 'delete' ? <Trash2 className="w-5 h-5 text-red-600" /> : <XCircle className="w-5 h-5 text-amber-600" />}
              </div>
              <h3 className="text-base font-semibold text-slate-800">
                {confirmAction === 'delete' ? 'Supprimer la commande' : 'Annuler la commande'}
              </h3>
            </div>
            <p className="text-sm text-slate-600 mb-5">
              {confirmAction === 'delete'
                ? 'Voulez-vous vraiment supprimer cette commande ? Cette action est irreversible.'
                : 'Voulez-vous vraiment annuler cette commande ?'}
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmAction(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Non</button>
              <button onClick={handleConfirm} className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${confirmAction === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>
                {confirmAction === 'delete' ? 'Supprimer' : 'Annuler'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
