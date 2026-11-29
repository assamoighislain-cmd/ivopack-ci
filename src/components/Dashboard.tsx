import { useEffect, useState, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCompanySettings } from '../hooks/useCompanySettings';
import type { Client, Commercial, Order } from '../lib/types';
import { Users, UserCheck, Eye, MapPin, TrendingUp, Building2, Clock, Package, Truck, ShoppingBag, Target, Edit3, Save, X, UserX } from 'lucide-react';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

export default function Dashboard({ onNavigate }: Props) {
  const { role } = useAuth();
  const { monthlyRevenueTarget, updateSettings } = useCompanySettings();
  const [clientCounts, setClientCounts] = useState({ total: 0, active: 0, prospect: 0, inactive: 0, withGps: 0 });
  const [recentClients, setRecentClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetValue, setTargetValue] = useState('');
  const [savingTarget, setSavingTarget] = useState(false);

  const stockOnly = role === 'stock';
  const canViewOrders = role === 'admin' || role === 'assistante_direction' || role === 'commercial';
  const canEditTarget = role === 'admin' || role === 'assistante_direction';

  useEffect(() => {
    const fetchClientCounts = async () => {
      const { data, error } = await supabase.rpc('get_client_counts');
      if (error || !data) return;
      const counts = data as { total: number; active: number; prospect: number; inactive: number; with_gps: number };
      setClientCounts({
        total: counts.total ?? 0,
        active: counts.active ?? 0,
        prospect: counts.prospect ?? 0,
        inactive: counts.inactive ?? 0,
        withGps: counts.with_gps ?? 0,
      });
    };

    if (!canViewOrders) {
      Promise.all([
        fetchClientCounts(),
        supabase.from('commercials').select('*').order('name'),
        supabase.from('clients').select('*').order('created_at', { ascending: false }).limit(5),
      ]).then(([, commercialsRes, recentClientsRes]) => {
        if (commercialsRes.data) setCommercials(commercialsRes.data as Commercial[]);
        if (recentClientsRes.data) setRecentClients(recentClientsRes.data as Client[]);
        setLoading(false);
      });
      return;
    }
    Promise.all([
      fetchClientCounts(),
      supabase.from('commercials').select('*').order('name'),
      supabase.from('orders').select('*, clients(name), commercials(name)').order('created_at', { ascending: false }),
      supabase.from('clients').select('*').order('created_at', { ascending: false }).limit(5),
    ]).then(([, commercialsRes, ordersRes, recentClientsRes]) => {
      if (commercialsRes.data) setCommercials(commercialsRes.data as Commercial[]);
      if (ordersRes.data) setOrders(ordersRes.data as unknown as Order[]);
      if (recentClientsRes.data) setRecentClients(recentClientsRes.data as Client[]);
      setLoading(false);
    });
  }, [canViewOrders]);

  // Current month revenue
  const monthRevenue = useMemo(() => {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return orders
      .filter(o => o.status === 'delivered' && new Date(o.created_at) >= monthStart)
      .reduce((s, o) => s + o.total, 0);
  }, [orders]);

  const totalRevenue = orders.filter(o => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  const targetProgress = monthlyRevenueTarget && monthlyRevenueTarget > 0
    ? Math.min(100, (monthRevenue / monthlyRevenueTarget) * 100)
    : 0;

  const monthLabel = new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });

  const saveTarget = async () => {
    const val = parseInt(targetValue);
    if (isNaN(val) || val <= 0) return;
    setSavingTarget(true);
    await updateSettings({ monthlyRevenueTarget: val });
    setSavingTarget(false);
    setEditingTarget(false);
  };

  const startEditTarget = () => {
    setTargetValue(monthlyRevenueTarget?.toString() ?? '');
    setEditingTarget(true);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const totalClients = clientCounts.total;
  const activeClients = clientCounts.active;
  const prospects = clientCounts.prospect;
  const inactiveClients = clientCounts.inactive;
  const withGps = clientCounts.withGps;

  const totalOrders = orders.length;
  const pendingOrders = orders.filter(o => o.status === 'pending').length;
  const deliveringOrders = orders.filter(o => o.status === 'delivering').length;
  const deliveredOrders = orders.filter(o => o.status === 'delivered').length;

  const stats = [
    { label: 'Total clients', value: totalClients, icon: Users, color: 'bg-primary-50 text-primary-600' },
    { label: 'Clients actifs', value: activeClients, icon: UserCheck, color: 'bg-green-50 text-green-600' },
    { label: 'Prospects', value: prospects, icon: TrendingUp, color: 'bg-amber-50 text-amber-600' },
    { label: 'Inactifs', value: inactiveClients, icon: UserX, color: 'bg-slate-100 text-slate-500' },
  ];

  const orderStats = [
    { label: 'Commandes', value: totalOrders, icon: ShoppingBag, color: 'bg-blue-50 text-blue-600' },
    { label: 'En attente', value: pendingOrders, icon: Clock, color: 'bg-amber-50 text-amber-600' },
    { label: 'En livraison', value: deliveringOrders, icon: Truck, color: 'bg-purple-50 text-purple-600' },
    { label: 'Livrees', value: deliveredOrders, icon: Package, color: 'bg-green-50 text-green-600' },
  ];

  const recentOrders = orders.slice(0, 5);

  return (
    <div className="animate-fade-in">
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-800">Tableau de bord</h1>
        <p className="text-slate-500 text-sm mt-0.5">Vue d'ensemble de votre CRM IVOPACK</p>
      </div>

      {/* Revenue + Target card */}
      {canViewOrders && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 mb-6">
          <div className="flex flex-col lg:flex-row lg:items-center gap-6">
            {/* Current month revenue */}
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <p className="text-sm text-slate-500 font-medium capitalize">{monthLabel}</p>
                <span className="inline-block w-2 h-2 rounded-full bg-green-500" />
              </div>
              <p className="text-3xl font-bold text-slate-800">{monthRevenue.toLocaleString('fr-FR')} <span className="text-lg text-slate-400">FCFA</span></p>
              <p className="text-xs text-slate-400 mt-0.5">Chiffre d'affaires livre ce mois</p>
            </div>

            {/* Divider */}
            <div className="hidden lg:block w-px h-16 bg-slate-200" />

            {/* Target */}
            <div className="flex-1">
              {editingTarget ? (
                <div className="flex items-center gap-2">
                  <div className="flex-1">
                    <label className="block text-xs text-slate-500 font-medium mb-1">Objectif du mois (FCFA)</label>
                    <input
                      type="number"
                      value={targetValue}
                      onChange={e => setTargetValue(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      placeholder="Ex: 5000000"
                      autoFocus
                    />
                  </div>
                  <button onClick={saveTarget} disabled={savingTarget} className="mt-5 p-2 rounded-lg bg-primary-600 text-white hover:bg-primary-700 transition-colors disabled:opacity-50">
                    <Save className="w-4 h-4" />
                  </button>
                  <button onClick={() => setEditingTarget(false)} className="mt-5 p-2 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <Target className="w-4 h-4 text-primary-500" />
                      <p className="text-sm text-slate-500 font-medium">Objectif du mois</p>
                    </div>
                    {monthlyRevenueTarget ? (
                      <>
                        <p className="text-xl font-bold text-slate-700">{monthlyRevenueTarget.toLocaleString('fr-FR')} <span className="text-sm text-slate-400">FCFA</span></p>
                        <div className="mt-2 w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                          <div
                            className={`h-2.5 rounded-full transition-all duration-700 ${targetProgress >= 100 ? 'bg-green-500' : 'bg-primary-600'}`}
                            style={{ width: `${targetProgress}%` }}
                          />
                        </div>
                        <p className="text-xs text-slate-400 mt-1">
                          {targetProgress.toFixed(0)}% de l'objectif
                          {targetProgress >= 100 && <span className="text-green-600 font-medium ml-1">— Objectif atteint!</span>}
                        </p>
                      </>
                    ) : (
                      <>
                        <p className="text-sm text-slate-400 italic mt-0.5">Aucun objectif defini</p>
                        {canEditTarget && (
                          <button onClick={startEditTarget} className="mt-1.5 text-xs font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1">
                            <Edit3 className="w-3 h-3" /> Definir un objectif
                          </button>
                        )}
                      </>
                    )}
                  </div>
                  {monthlyRevenueTarget && canEditTarget && !editingTarget && (
                    <button onClick={startEditTarget} className="p-2 rounded-lg text-slate-400 hover:text-primary-600 hover:bg-slate-50 transition-colors">
                      <Edit3 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Client stats */}
      {!stockOnly && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {stats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-2xl font-bold text-slate-800">{value}</span>
            </div>
            <p className="text-sm text-slate-500 font-medium">{label}</p>
          </div>
        ))}
      </div>
      )}

      {/* Order stats */}
      {canViewOrders && (
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {orderStats.map(({ label, value, icon: Icon, color }) => (
          <div key={label} className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
            <div className="flex items-center justify-between mb-3">
              <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${color}`}>
                <Icon className="w-5 h-5" />
              </div>
              <span className="text-2xl font-bold text-slate-800">{value}</span>
            </div>
            <p className="text-sm text-slate-500 font-medium">{label}</p>
          </div>
        ))}
      </div>
      )}

      {/* GPS stat + Revenue total + quick action */}
      {!stockOnly && (
      <div className="grid sm:grid-cols-3 gap-4 mb-8">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-3 mb-3">
            <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center text-primary-600">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Clients geolocalises</p>
              <p className="text-lg font-bold text-slate-800">{withGps} / {totalClients}</p>
            </div>
          </div>
          <div className="w-full bg-slate-100 rounded-full h-2">
            <div className="bg-primary-600 rounded-full h-2 transition-all duration-500" style={{ width: totalClients > 0 ? `${(withGps / totalClients) * 100}%` : '0%' }} />
          </div>
        </div>

        {canViewOrders && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-600">
              <UserCheck className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm text-slate-500">Chiffre d'affaires total</p>
              <p className="text-lg font-bold text-slate-800">{totalRevenue.toLocaleString('fr-FR')} FCFA</p>
            </div>
          </div>
        </div>
        )}

        {canViewOrders && (
        <div className="bg-gradient-to-br from-primary-600 to-primary-700 rounded-2xl p-5 text-white shadow-lg shadow-primary-600/20">
          <Building2 className="w-8 h-8 mb-3 opacity-80" />
          <h3 className="font-semibold text-lg">Nouvelle commande</h3>
          <p className="text-primary-100 text-sm mt-1 mb-4">Enregistrez une commande de bouteilles</p>
          <button
            onClick={() => onNavigate('order-form')}
            className="bg-white text-primary-700 font-medium px-4 py-2 rounded-xl text-sm hover:bg-primary-50 transition-colors"
          >
            Creer commande
          </button>
        </div>
        )}
      </div>
      )}

      {/* Recent orders */}
      {canViewOrders && (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800">Commandes recentes</h2>
          <button onClick={() => onNavigate('orders')} className="text-sm text-primary-600 hover:text-primary-700 font-medium transition-colors">
            Voir tout
          </button>
        </div>
        {recentOrders.length === 0 ? (
          <p className="text-center text-slate-400 text-sm py-6">Aucune commande encore</p>
        ) : (
          <div className="space-y-3">
            {recentOrders.map((order) => {
              const clientName = (order.clients as unknown as { name: string } | null)?.name ?? 'Inconnu';
              const statusLabels: Record<string, string> = { pending: 'En attente', confirmed: 'Confirmee', collected: 'Collectee', delivering: 'En livraison', delivered: 'Livree', cancelled: 'Annulee' };
              const statusColors: Record<string, string> = { pending: 'bg-amber-100 text-amber-700', confirmed: 'bg-blue-100 text-blue-700', collected: 'bg-indigo-100 text-indigo-700', delivering: 'bg-purple-100 text-purple-700', delivered: 'bg-green-100 text-green-700', cancelled: 'bg-red-100 text-red-700' };
              return (
                <div
                  key={order.id}
                  onClick={() => onNavigate('order-detail', { id: order.id })}
                  className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer group"
                >
                  <div className="w-9 h-9 rounded-xl bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0">
                    <Package className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{clientName}</p>
                    <p className="text-xs text-slate-500">{order.total.toLocaleString('fr-FR')} FCFA</p>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusColors[order.status]}`}>
                    {statusLabels[order.status]}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>
      )}

      {/* Recent clients */}
      {!stockOnly && (
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-slate-800">Clients recents</h2>
          <button onClick={() => onNavigate('clients')} className="text-sm text-primary-600 hover:text-primary-700 font-medium transition-colors">
            Voir tout
          </button>
        </div>
        {recentClients.length === 0 ? (
          <p className="text-center text-slate-400 text-sm py-8">Aucun client encore. Ajoutez votre premier client !</p>
        ) : (
          <div className="space-y-3">
            {recentClients.map((client) => (
              <div
                key={client.id}
                onClick={() => onNavigate('client-detail', { id: client.id })}
                className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors cursor-pointer group"
              >
                <div className="w-9 h-9 rounded-xl bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm flex-shrink-0">
                  {client.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800 truncate">{client.name}</p>
                  <p className="text-xs text-slate-500 truncate">{client.company ?? client.email ?? client.phone ?? 'Pas de details'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  {client.latitude && client.longitude && <MapPin className="w-3.5 h-3.5 text-primary-500" />}
                  <Eye className="w-4 h-4 text-slate-300 group-hover:text-primary-500 transition-colors" />
                </div>
                <div className="flex items-center gap-1 text-xs text-slate-400 flex-shrink-0">
                  <Clock className="w-3 h-3" />
                  {new Date(client.created_at).toLocaleDateString('fr-FR')}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      )}
    </div>
  );
}
