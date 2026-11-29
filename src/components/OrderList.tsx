import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { createDeliverySlipFromOrder } from '../lib/deliverySlip';
import type { Order, Livreur } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { Search, Plus, Package, Truck, CheckCircle2, XCircle, Clock, Eye, MoreHorizontal, MapPin, Trash2, Calendar, X } from 'lucide-react';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

const statusConfig: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  pending: { label: 'En attente', color: 'bg-amber-100 text-amber-700', icon: Clock },
  confirmed: { label: 'Confirmee', color: 'bg-blue-100 text-blue-700', icon: Package },
  collected: { label: 'Collectee', color: 'bg-indigo-100 text-indigo-700', icon: Package },
  delivering: { label: 'En livraison', color: 'bg-purple-100 text-purple-700', icon: Truck },
  delivered: { label: 'Livree', color: 'bg-green-100 text-green-700', icon: CheckCircle2 },
  cancelled: { label: 'Annulee', color: 'bg-red-100 text-red-700', icon: XCircle },
};

export default function OrderList({ onNavigate }: Props) {
  const { role, user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [confirmAction, setConfirmAction] = useState<{ type: 'cancel' | 'delete'; id: string; clientName: string } | null>(null);
  const [livreurs, setLivreurs] = useState<Livreur[]>([]);
  const [deliverPicker, setDeliverPicker] = useState<Order | null>(null);
  const [delivering, setDelivering] = useState(false);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    let query = supabase
      .from('orders')
      .select('*, clients(name, address, commune), commercials(name)')
      .order('created_at', { ascending: false });

    if (statusFilter !== 'all') query = query.eq('status', statusFilter);

    const { data, error } = await query;
    if (!error && data) setOrders(data as unknown as Order[]);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    supabase.from('livreurs').select('*').eq('active', true).order('name').then(({ data }) => {
      if (data) setLivreurs(data as Livreur[]);
    });
  }, []);

  const updateStatus = async (id: string, status: string) => {
    const { error } = await supabase
      .from('orders')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', id);
    if (!error) {
      fetchOrders();
      if (status === 'delivering') {
        const order = orders.find((o) => o.id === id);
        if (order && user) createDeliverySlipFromOrder(order, user.id).catch(() => {});
        const clientName = (order?.clients as unknown as { name: string } | null)?.name ?? 'Client';
        fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-push-notification`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
          },
          body: JSON.stringify({ orderId: id, clientName }),
        }).catch(() => {});
      }
    }
  };

  const startDelivering = async (order: Order, livreurId: string) => {
    setDelivering(true);
    setDeliverPicker(null);
    const { error } = await supabase
      .from('orders')
      .update({ status: 'delivering', livreur_id: livreurId, updated_at: new Date().toISOString() })
      .eq('id', order.id);
    if (!error) {
      fetchOrders();
      if (user) createDeliverySlipFromOrder(order, user.id).catch(() => {});
      const clientName = (order.clients as unknown as { name: string } | null)?.name ?? 'Client';
      fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/send-push-notification`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ orderId: order.id, clientName }),
      }).catch(() => {});
    }
    setDelivering(false);
  };

  const handleMettreEnLivraison = (order: Order) => {
    if (order.livreur_id) {
      updateStatus(order.id, 'delivering');
    } else {
      setDeliverPicker(order);
    }
  };

  const deleteOrder = async (id: string) => {
    await supabase.from('order_items').delete().eq('order_id', id);
    const { error } = await supabase.from('orders').delete().eq('id', id);
    if (!error) fetchOrders();
  };

  const handleConfirm = () => {
    if (!confirmAction) return;
    if (confirmAction.type === 'cancel') updateStatus(confirmAction.id, 'cancelled');
    else deleteOrder(confirmAction.id);
    setConfirmAction(null);
  };

  const filtered = orders.filter(o => {
    if (!search) return true;
    const q = search.toLowerCase();
    const client = o.clients as unknown as { name: string; address: string | null; commune: string | null } | null;
    const commercial = o.commercials as unknown as { name: string } | null;
    return (
      client?.name?.toLowerCase().includes(q) ??
      client?.address?.toLowerCase().includes(q) ??
      client?.commune?.toLowerCase().includes(q) ??
      commercial?.name?.toLowerCase().includes(q) ??
      false
    );
  });

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Commandes</h1>
          <p className="text-slate-500 text-sm mt-0.5">{orders.length} commande{orders.length !== 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => onNavigate('order-form')}
          className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Nouvelle commande
        </button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher par client, adresse, ville, commercial..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
        >
          <option value="all">Tous les statuts</option>
          <option value="pending">En attente</option>
          <option value="confirmed">Confirmee</option>
          <option value="collected">Collectee</option>
          <option value="delivering">En livraison</option>
          <option value="delivered">Livree</option>
          <option value="cancelled">Annulee</option>
        </select>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucune commande trouvee</p>
          <button onClick={() => onNavigate('order-form')} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">
            Creer votre premiere commande
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((order) => {
            const sc = statusConfig[order.status];
            const client = order.clients as unknown as { name: string; address: string | null; commune: string | null } | null;
            const clientName = client?.name ?? 'Client inconnu';
            const clientAddress = [client?.address, client?.commune].filter(Boolean).join(', ');
            const commercialName = (order.commercials as unknown as { name: string } | null)?.name;
            const StatusIcon = sc.icon;
            return (
              <div key={order.id} className="bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md hover:border-slate-300 transition-all">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <h3 className="font-semibold text-slate-800 truncate">{clientName}</h3>
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${sc.color}`}>
                        <StatusIcon className="w-3 h-3" />
                        {sc.label}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-500">
                      {clientAddress && (
                        <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{clientAddress}</span>
                      )}
                      {commercialName && (
                        <span>Commercial: <span className="text-slate-700 font-medium">{commercialName}</span></span>
                      )}
                      <span>Total: <span className="text-slate-700 font-semibold">{order.total.toLocaleString('fr-FR')} FCFA</span></span>
                      <span>{new Date(order.created_at).toLocaleDateString('fr-FR')}</span>
                      {order.delivery_date && (
                        <span className="flex items-center gap-1 text-blue-600 font-medium"><Calendar className="w-3.5 h-3.5" />Liv. {new Date(order.delivery_date).toLocaleDateString('fr-FR')}</span>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => onNavigate('order-detail', { id: order.id })}
                      className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                      title="Details"
                    >
                      <Eye className="w-4 h-4" />
                    </button>
                    <div className="relative">
                      <MoreHorizontal className="w-4 h-4 text-slate-400" />
                    </div>
                  </div>
                </div>
                <div className="flex gap-2 mt-3 pt-3 border-t border-slate-100">
                  {order.status === 'pending' && (
                    <>
                      <button onClick={() => updateStatus(order.id, 'confirmed')} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-blue-50 text-blue-700 hover:bg-blue-100 transition-colors">Confirmer</button>
                      <button onClick={() => setConfirmAction({ type: 'delete', id: order.id, clientName: clientName })} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-colors">Supprimer</button>
                    </>
                  )}
                  {order.status === 'confirmed' && (
                    <>
                      {(role === 'admin' || role === 'assistante_direction') && (
                        <button onClick={() => handleMettreEnLivraison(order)} disabled={delivering} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors disabled:opacity-50 flex items-center gap-1.5">
                          <Truck className="w-3.5 h-3.5" />
                          Mettre en livraison
                        </button>
                      )}
                      <button onClick={() => setConfirmAction({ type: 'cancel', id: order.id, clientName: clientName })} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-red-50 text-red-700 hover:bg-red-100 transition-colors">Annuler</button>
                    </>
                  )}
                  {order.status === 'delivering' && (role === 'livreur' || role === 'commercial') && (
                    <button onClick={() => updateStatus(order.id, 'delivered')} className="text-xs font-medium px-3 py-1.5 rounded-lg bg-green-50 text-green-700 hover:bg-green-100 transition-colors">Marquer livree</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {deliverPicker && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full my-auto">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center">
                  <Truck className="w-5 h-5 text-purple-600" />
                </div>
                <div>
                  <h3 className="text-base font-semibold text-slate-800">Assigner un livreur</h3>
                  <p className="text-xs text-slate-500">{deliverPicker.clients ? (deliverPicker.clients as unknown as { name: string }).name : 'Commande'}</p>
                </div>
              </div>
              <button onClick={() => setDeliverPicker(null)} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"><X className="w-4 h-4" /></button>
            </div>
            <p className="text-sm text-slate-600 mb-4">Choisissez un livreur. La commande apparaitra dans sa rubrique de livraisons.</p>
            <div className="space-y-1.5 max-h-56 overflow-y-auto mb-4">
              {livreurs.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">Aucun livreur actif. Creez un livreur d'abord.</p>
              ) : livreurs.map(l => (
                <button key={l.id} onClick={() => startDelivering(deliverPicker, l.id)} className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm hover:bg-purple-50 transition-colors text-left">
                  <Truck className="w-4 h-4 text-purple-500 flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="font-medium text-slate-700 truncate">{l.name}</p>
                    {(l.zone || l.vehicle) && <p className="text-xs text-slate-400 truncate">{[l.zone, l.vehicle].filter(Boolean).join(' · ')}</p>}
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full my-auto animate-fade-in">
            <div className="flex items-center gap-3 mb-3">
              <div className={`w-10 h-10 rounded-full flex items-center justify-center ${confirmAction.type === 'delete' ? 'bg-red-100' : 'bg-amber-100'}`}>
                {confirmAction.type === 'delete' ? <Trash2 className="w-5 h-5 text-red-600" /> : <XCircle className="w-5 h-5 text-amber-600" />}
              </div>
              <h3 className="text-base font-semibold text-slate-800">
                {confirmAction.type === 'delete' ? 'Supprimer la commande' : 'Annuler la commande'}
              </h3>
            </div>
            <p className="text-sm text-slate-600 mb-5">
              {confirmAction.type === 'delete'
                ? `Voulez-vous vraiment supprimer la commande de ${confirmAction.clientName} ? Cette action est irreversible.`
                : `Voulez-vous vraiment annuler la commande de ${confirmAction.clientName} ?`}
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmAction(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Non</button>
              <button onClick={handleConfirm} className={`px-4 py-2 rounded-lg text-sm font-medium text-white transition-colors ${confirmAction.type === 'delete' ? 'bg-red-600 hover:bg-red-700' : 'bg-amber-600 hover:bg-amber-700'}`}>
                {confirmAction.type === 'delete' ? 'Supprimer' : 'Annuler'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
