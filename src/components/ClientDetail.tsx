import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import type { Client, Commercial, Order, OrderItem } from '../lib/types';
import { ArrowLeft, MapPin, Building2, Phone, Mail, Calendar, Edit3, Trash2, Globe, FileText, ArrowRightLeft, User, Package, ShoppingBag, MessageCircle, Tags, MessageSquare } from 'lucide-react';

interface Props {
  clientId: string;
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

interface ConsumptionRow {
  product_name: string;
  volume: string;
  total_quantity: number;
  total_amount: number;
  order_count: number;
}

export default function ClientDetail({ clientId, onNavigate }: Props) {
  const [client, setClient] = useState<Client | null>(null);
  const [commercial, setCommercial] = useState<Commercial | null>(null);
  const [loading, setLoading] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [showTransfer, setShowTransfer] = useState(false);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [transferTo, setTransferTo] = useState('');
  const [transferring, setTransferring] = useState(false);
  const [clientOrders, setClientOrders] = useState<(Order & { order_items: OrderItem[] })[]>([]);
  const [consumption, setConsumption] = useState<ConsumptionRow[]>([]);
  const mapRef = useRef<HTMLDivElement>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapInstanceRef = useRef<any>(null);

  const fetchClient = async () => {
    const { data, error } = await supabase
      .from('clients')
      .select('*')
      .eq('id', clientId)
      .single();
    if (!error && data) {
      const c = data as Client;
      setClient(c);
      if (c.commercial_id) {
        const { data: comData } = await supabase
          .from('commercials')
          .select('*')
          .eq('id', c.commercial_id)
          .single();
        if (comData) setCommercial(comData as Commercial);
      } else {
        setCommercial(null);
      }
    }
    setLoading(false);
  };

  const fetchClientOrders = async () => {
    const { data } = await supabase
      .from('orders')
      .select('*, order_items(*)')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false });

    if (data) {
      setClientOrders(data as unknown as (Order & { order_items: OrderItem[] })[]);

      // Aggregate consumption
      const map: Record<string, ConsumptionRow> = {};
      data.forEach((order: { status: string; order_items: OrderItem[] }) => {
        if (order.status === 'cancelled') return;
        order.order_items.forEach((item: OrderItem) => {
          const key = `${item.product_name}-${item.volume}`;
          if (!map[key]) {
            map[key] = { product_name: item.product_name, volume: item.volume, total_quantity: 0, total_amount: 0, order_count: 0 };
          }
          map[key].total_quantity += item.quantity;
          map[key].total_amount += item.subtotal;
          map[key].order_count += 1;
        });
      });
      setConsumption(Object.values(map).sort((a, b) => b.total_quantity - a.total_quantity));
    }
  };

  useEffect(() => {
    fetchClient();
    fetchClientOrders();
  }, [clientId]);

  useEffect(() => {
    if (!client?.latitude || !client?.longitude || !mapRef.current) return;

    let cancelled = false;

    import('leaflet').then((L) => {
      if (cancelled || !mapRef.current) return;

      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
      }

      const map = L.map(mapRef.current).setView([client.latitude!, client.longitude!], 14);
      mapInstanceRef.current = map;

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(map);

      const icon = L.divIcon({
        html: `<div style="background:#2563eb;width:24px;height:24px;border-radius:50%;border:3px solid white;box-shadow:0 2px 8px rgba(0,0,0,0.3);"></div>`,
        iconSize: [24, 24],
        iconAnchor: [12, 12],
        className: '',
      });

      L.marker([client.latitude!, client.longitude!], { icon })
        .addTo(map)
        .bindPopup(`<strong>${client.name}</strong><br/>${client.address ?? ''} ${client.commune ?? ''}`)
        .openPopup();

      setTimeout(() => map.invalidateSize(), 100);
    });

    return () => { cancelled = true; };
  }, [client]);

  const handleDelete = async () => {
    const { error } = await supabase.from('clients').delete().eq('id', clientId);
    if (!error) onNavigate('clients');
  };

  const openTransfer = async () => {
    const { data } = await supabase.from('commercials').select('*').order('name');
    if (data) setCommercials(data as Commercial[]);
    setTransferTo('');
    setShowTransfer(true);
  };

  const handleTransfer = async () => {
    if (!transferTo) return;
    setTransferring(true);
    const { error } = await supabase
      .from('clients')
      .update({ commercial_id: transferTo, updated_at: new Date().toISOString() })
      .eq('id', clientId);
    if (!error) {
      setShowTransfer(false);
      fetchClient();
    }
    setTransferring(false);
  };

  const removeCommercial = async () => {
    const { error } = await supabase
      .from('clients')
      .update({ commercial_id: null, updated_at: new Date().toISOString() })
      .eq('id', clientId);
    if (!error) {
      setCommercial(null);
      fetchClient();
    }
  };

  const statusColors: Record<string, string> = {
    active: 'bg-green-100 text-green-700',
    inactive: 'bg-red-100 text-red-700',
    prospect: 'bg-amber-100 text-amber-700',
  };
  const statusLabels: Record<string, string> = {
    active: 'Actif',
    inactive: 'Inactif',
    prospect: 'Prospect',
  };

  const orderStatusLabels: Record<string, string> = {
    pending: 'En attente', confirmed: 'Confirmee', delivering: 'En livraison', delivered: 'Livree', cancelled: 'Annulee',
  };
  const orderStatusColors: Record<string, string> = {
    pending: 'bg-amber-100 text-amber-700', confirmed: 'bg-blue-100 text-blue-700', delivering: 'bg-purple-100 text-purple-700', delivered: 'bg-green-100 text-green-700', cancelled: 'bg-red-100 text-red-700',
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!client) {
    return (
      <div className="text-center py-20">
        <p className="text-slate-500">Client non trouve</p>
        <button onClick={() => onNavigate('clients')} className="mt-3 text-primary-600 text-sm font-medium">
          Retour aux clients
        </button>
      </div>
    );
  }

  const openWhatsapp = () => {
    if (!client?.whatsapp) return;
    const digits = client.whatsapp.replace(/\D/g, '');
    const normalized = digits.startsWith('225') ? digits : digits.startsWith('0') ? '225' + digits.slice(1) : digits;
    window.open(`https://wa.me/${normalized}`, '_blank', 'noopener,noreferrer');
  };

  const infoItems = [
    { icon: Mail, label: 'Email', value: client.email },
    { icon: Phone, label: 'Telephone', value: client.phone },
    { icon: MessageCircle, label: 'WhatsApp', value: client.whatsapp },
    { icon: Building2, label: 'Entreprise', value: client.company },
    { icon: MapPin, label: 'Adresse', value: client.address },
    { icon: Globe, label: 'Commune', value: client.commune },
    { icon: Globe, label: 'Pays', value: client.country },
    { icon: Tags, label: 'Produits vendus', value: client.products_sold },
    { icon: Calendar, label: 'Cree le', value: new Date(client.created_at).toLocaleDateString('fr-FR') },
  ].filter(item => item.value);

  const totalConsumed = consumption.reduce((s, c) => s + c.total_amount, 0);

  return (
    <div className="max-w-3xl mx-auto animate-fade-in">
      <button
        onClick={() => onNavigate('clients')}
        className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Retour aux clients
      </button>

      {/* Header */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-4">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-4">
            {client.photo_url ? (
              <img
                src={client.photo_url}
                alt={client.name}
                className="w-14 h-14 rounded-2xl object-cover flex-shrink-0 border border-slate-200"
              />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-primary-100 flex items-center justify-center text-primary-700 font-bold text-xl flex-shrink-0">
                {client.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold text-slate-800">{client.name}</h1>
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium mt-1 ${statusColors[client.status]}`}>
                {statusLabels[client.status]}
              </span>
            </div>
          </div>
          <div className="flex gap-2">
            {client.whatsapp && (
              <button
                onClick={openWhatsapp}
                className="p-2 text-green-600 hover:text-green-700 hover:bg-green-50 rounded-xl transition-colors"
                title={`WhatsApp: ${client.whatsapp}`}
              >
                <MessageSquare className="w-5 h-5" />
              </button>
            )}
            <button
              onClick={openTransfer}
              className="p-2 text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-xl transition-colors"
              title="Transferer le commercial"
            >
              <ArrowRightLeft className="w-5 h-5" />
            </button>
            <button
              onClick={() => onNavigate('client-form', { id: client.id })}
              className="p-2 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              title="Modifier"
            >
              <Edit3 className="w-5 h-5" />
            </button>
            <button
              onClick={() => setConfirmDelete(true)}
              className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-colors"
              title="Supprimer"
            >
              <Trash2 className="w-5 h-5" />
            </button>
          </div>
        </div>
      </div>

      {/* Commercial info */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-4">
        <div className="flex items-center justify-between mb-3">
          <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">Commercial attitre</h2>
          <button onClick={openTransfer} className="text-xs font-medium text-primary-600 hover:text-primary-700 transition-colors">
            Transferer
          </button>
        </div>
        {commercial ? (
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-accent-100 flex items-center justify-center flex-shrink-0 text-accent-700 font-semibold text-sm">
                {commercial.name.charAt(0).toUpperCase()}
              </div>
              <div>
                <p className="text-sm font-medium text-slate-800">{commercial.name}</p>
                <div className="flex items-center gap-3 text-xs text-slate-500 mt-0.5">
                  {commercial.phone && <span>{commercial.phone}</span>}
                  {commercial.zone && <span>Zone: {commercial.zone}</span>}
                </div>
              </div>
            </div>
            <button onClick={removeCommercial} className="text-xs text-red-500 hover:text-red-700 font-medium transition-colors">
              Retirer
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-3 text-slate-400">
            <User className="w-5 h-5" />
            <p className="text-sm">Aucun commercial assigne</p>
          </div>
        )}
      </div>

      {/* Info grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 mb-4">
        <h2 className="text-sm font-semibold text-slate-800 mb-4 uppercase tracking-wider">Informations</h2>
        <div className="grid sm:grid-cols-2 gap-4">
          {infoItems.map(({ icon: Icon, label, value }) => (
            <div key={label} className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                <Icon className="w-4 h-4 text-slate-500" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-xs text-slate-500">{label}</p>
                {label === 'WhatsApp' ? (
                  <div className="flex items-center gap-2">
                    <p className="text-sm font-medium text-slate-800">{value}</p>
                    <button
                      onClick={openWhatsapp}
                      className="inline-flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-2 py-0.5 rounded-lg transition-colors"
                    >
                      <MessageSquare className="w-3 h-3" />
                      Ouvrir
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-slate-800">{value}</p>
                )}
              </div>
            </div>
          ))}
        </div>
        {client.latitude && client.longitude && (
          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary-100 flex items-center justify-center flex-shrink-0">
              <MapPin className="w-4 h-4 text-primary-600" />
            </div>
            <div>
              <p className="text-xs text-slate-500">Coordonnees GPS</p>
              <p className="text-sm font-medium text-slate-800">{client.latitude}, {client.longitude}</p>
            </div>
          </div>
        )}
        {client.notes && (
          <div className="mt-4 pt-4 border-t border-slate-100">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-slate-100 flex items-center justify-center flex-shrink-0">
                <FileText className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs text-slate-500">Notes</p>
                <p className="text-sm text-slate-700 whitespace-pre-wrap">{client.notes}</p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Product consumption */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Package className="w-5 h-5 text-primary-600" />
            <h2 className="font-semibold text-slate-800">Produits consommes</h2>
          </div>
          {totalConsumed > 0 && (
            <span className="text-sm font-bold text-primary-700">{totalConsumed.toLocaleString('fr-FR')} FCFA</span>
          )}
        </div>
        {consumption.length === 0 ? (
          <p className="text-center text-slate-400 text-sm py-6">Aucune commande enregistree pour ce client</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-3 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Produit</th>
                  <th className="text-center px-3 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Volume</th>
                  <th className="text-center px-3 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Qte totale</th>
                  <th className="text-center px-3 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Commandes</th>
                  <th className="text-right px-3 py-2.5 text-xs font-semibold text-slate-600 uppercase tracking-wider">Montant total</th>
                </tr>
              </thead>
              <tbody>
                {consumption.map((row, i) => (
                  <tr key={i} className="border-b border-slate-100 last:border-0">
                    <td className="px-3 py-2.5 text-sm font-medium text-slate-800">{row.product_name}</td>
                    <td className="px-3 py-2.5 text-center">
                      <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{row.volume}</span>
                    </td>
                    <td className="px-3 py-2.5 text-center text-sm font-semibold text-slate-800">{row.total_quantity}</td>
                    <td className="px-3 py-2.5 text-center text-sm text-slate-600">{row.order_count}</td>
                    <td className="px-3 py-2.5 text-right text-sm font-semibold text-slate-800">{row.total_amount.toLocaleString('fr-FR')} FCFA</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent orders */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-6 mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-primary-600" />
            <h2 className="font-semibold text-slate-800">Historique des commandes</h2>
          </div>
          <button onClick={() => onNavigate('orders')} className="text-xs text-primary-600 hover:text-primary-700 font-medium">
            Voir tout
          </button>
        </div>
        {clientOrders.length === 0 ? (
          <p className="text-center text-slate-400 text-sm py-6">Aucune commande</p>
        ) : (
          <div className="space-y-2">
            {clientOrders.slice(0, 10).map(order => (
              <div
                key={order.id}
                onClick={() => onNavigate('order-detail', { id: order.id })}
                className="flex items-center justify-between p-3 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${orderStatusColors[order.status]}`}>
                    {orderStatusLabels[order.status]}
                  </span>
                  <span className="text-sm text-slate-600 truncate">
                    {order.order_items.length} article{order.order_items.length !== 1 ? 's' : ''}
                  </span>
                </div>
                <div className="flex items-center gap-3 flex-shrink-0">
                  <span className="text-sm font-semibold text-slate-700">{order.total.toLocaleString('fr-FR')} FCFA</span>
                  <span className="text-xs text-slate-400">{new Date(order.created_at).toLocaleDateString('fr-FR')}</span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Map */}
      {client.latitude && client.longitude && (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden mb-4">
          <div className="p-4 pb-0">
            <h2 className="text-sm font-semibold text-slate-800 uppercase tracking-wider">Localisation</h2>
          </div>
          <div className="p-4">
            <div ref={mapRef} className="w-full h-64 sm:h-80 rounded-xl overflow-hidden" />
          </div>
        </div>
      )}

      {/* Transfer modal */}
      {showTransfer && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowTransfer(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2 mb-4">
              <ArrowRightLeft className="w-5 h-5 text-primary-600" />
              <h3 className="font-semibold text-slate-800">Transferer le client</h3>
            </div>
            <p className="text-sm text-slate-500 mb-4">
              Selectionnez le commercial auquel transferer <strong>{client.name}</strong>
              {commercial && (
                <span className="block mt-1 text-xs text-amber-600">
                  Actuellement assigne a: {commercial.name}
                </span>
              )}
            </p>
            <select
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
              className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white mb-4"
            >
              <option value="">Selectionner un commercial</option>
              {commercials.map(c => (
                <option key={c.id} value={c.id} disabled={c.id === client.commercial_id}>
                  {c.name}{c.zone ? ` - ${c.zone}` : ''}{c.id === client.commercial_id ? ' (actuel)' : ''}
                </option>
              ))}
            </select>
            <div className="flex gap-3">
              <button onClick={handleTransfer} disabled={!transferTo || transferring} className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2 rounded-xl transition-colors text-sm disabled:opacity-50">
                {transferring ? 'Transfert...' : 'Transferer'}
              </button>
              <button onClick={() => setShowTransfer(false)} className="flex-1 border border-slate-200 text-slate-600 font-medium py-2 rounded-xl hover:bg-slate-50 transition-colors text-sm">
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setConfirmDelete(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-sm w-full shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold text-slate-800 mb-2">Confirmer la suppression</h3>
            <p className="text-sm text-slate-500 mb-4">
              Voulez-vous vraiment supprimer {client.name} ? Cette action est irreversible.
            </p>
            <div className="flex gap-3">
              <button onClick={handleDelete} className="flex-1 bg-red-600 hover:bg-red-700 text-white font-medium py-2 rounded-xl transition-colors text-sm">
                Supprimer
              </button>
              <button onClick={() => setConfirmDelete(false)} className="flex-1 border border-slate-200 text-slate-600 font-medium py-2 rounded-xl hover:bg-slate-50 transition-colors text-sm">
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
