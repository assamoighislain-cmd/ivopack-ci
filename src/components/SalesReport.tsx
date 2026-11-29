import { useEffect, useState, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Commercial, Order, OrderItem } from '../lib/types';
import {
  BarChart3,
  TrendingUp,
  Trophy,
  Calendar,
  Users,
  Package,
  ShoppingBag,
  ArrowUpRight,
  Crown,
} from 'lucide-react';

type PeriodPreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom';

interface CommercialStat {
  commercial: Commercial | null;
  revenue: number;
  orderCount: number;
  deliveredCount: number;
}

interface ProductStat {
  productName: string;
  volume: string;
  totalQuantity: number;
  totalRevenue: number;
  orderCount: number;
}

interface TopClientStat {
  clientId: string;
  clientName: string;
  commune: string | null;
  revenue: number;
  orderCount: number;
  lastOrderDate: string | null;
}

const fmtMoney = (n: number) => n.toLocaleString('fr-FR') + ' FCFA';
const fmtNum = (n: number) => n.toLocaleString('fr-FR');

export default function SalesReport() {
  const { user } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('orders').select('*, clients(name, commune), commercials(name), order_items(*)').order('created_at', { ascending: false }),
      supabase.from('commercials').select('*').order('name'),
    ]).then(([ordersRes, comRes]) => {
      if (ordersRes.data) setOrders(ordersRes.data as unknown as Order[]);
      if (comRes.data) setCommercials(comRes.data as Commercial[]);
      setLoading(false);
    });
  }, [user]);

  // Compute date range from preset
  const { rangeStart, rangeEnd } = useMemo(() => {
    if (preset === 'custom') {
      return {
        rangeStart: startDate ? new Date(startDate + 'T00:00:00') : null,
        rangeEnd: endDate ? new Date(endDate + 'T23:59:59') : null,
      };
    }
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    let start = new Date(now);
    start.setHours(0, 0, 0, 0);

    switch (preset) {
      case 'today':
        break;
      case 'week': {
        const day = start.getDay() || 7;
        start.setDate(start.getDate() - day + 1);
        break;
      }
      case 'month':
        start.setDate(1);
        break;
      case 'quarter': {
        const q = Math.floor(start.getMonth() / 3);
        start.setMonth(q * 3, 1);
        break;
      }
      case 'year':
        start.setMonth(0, 1);
        break;
      case 'all':
        return { rangeStart: null, rangeEnd: null };
    }
    return { rangeStart: start, rangeEnd: end };
  }, [preset, startDate, endDate]);

  // Filter orders by date range
  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      const d = new Date(o.created_at);
      if (rangeStart && d < rangeStart) return false;
      if (rangeEnd && d > rangeEnd) return false;
      return true;
    });
  }, [orders, rangeStart, rangeEnd]);

  // General CA: sum of delivered orders
  const generalCA = useMemo(() => {
    return filteredOrders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.total, 0);
  }, [filteredOrders]);

  const totalOrders = filteredOrders.length;
  const deliveredOrders = filteredOrders.filter((o) => o.status === 'delivered');
  const pendingOrders = filteredOrders.filter((o) => o.status === 'pending');
  const deliveringOrders = filteredOrders.filter((o) => o.status === 'delivering');

  // CA by commercial
  const commercialStats = useMemo<CommercialStat[]>(() => {
    const map: Record<string, CommercialStat> = {};
    for (const c of commercials) {
      map[c.id] = { commercial: c, revenue: 0, orderCount: 0, deliveredCount: 0 };
    }
    for (const o of filteredOrders) {
      const cid = o.commercial_id ?? 'none';
      if (!map[cid]) {
        map[cid] = { commercial: null, revenue: 0, orderCount: 0, deliveredCount: 0 };
      }
      map[cid].orderCount++;
      if (o.status === 'delivered') {
        map[cid].revenue += o.total;
        map[cid].deliveredCount++;
      }
    }
    return Object.values(map)
      .filter((s) => s.orderCount > 0)
      .sort((a, b) => b.revenue - a.revenue);
  }, [filteredOrders, commercials]);

  const maxCommercialRevenue = Math.max(1, ...commercialStats.map((s) => s.revenue));

  // Top products
  const productStats = useMemo<ProductStat[]>(() => {
    const map: Record<string, ProductStat> = {};
    for (const o of filteredOrders) {
      if (o.status !== 'delivered') continue;
      const items = (o.order_items ?? []) as unknown as OrderItem[];
      for (const item of items) {
        const key = `${item.product_name}-${item.volume}`;
        if (!map[key]) {
          map[key] = { productName: item.product_name, volume: item.volume, totalQuantity: 0, totalRevenue: 0, orderCount: 0 };
        }
        map[key].totalQuantity += item.quantity;
        map[key].totalRevenue += item.subtotal;
        map[key].orderCount++;
      }
    }
    return Object.values(map).sort((a, b) => b.totalRevenue - a.totalRevenue);
  }, [filteredOrders]);

  const maxProductRevenue = Math.max(1, ...productStats.map((p) => p.totalRevenue));

  // Top clients by revenue
  const topClientStats = useMemo<TopClientStat[]>(() => {
    const map: Record<string, TopClientStat> = {};
    for (const o of filteredOrders) {
      if (o.status !== 'delivered') continue;
      const clientData = o.clients as unknown as { name: string; commune: string | null } | null;
      const cid = o.client_id;
      if (!map[cid]) {
        map[cid] = {
          clientId: cid,
          clientName: clientData?.name ?? 'Client inconnu',
          commune: clientData?.commune ?? null,
          revenue: 0,
          orderCount: 0,
          lastOrderDate: null,
        };
      }
      map[cid].revenue += o.total;
      map[cid].orderCount++;
      const orderDate = o.created_at;
      if (!map[cid].lastOrderDate || orderDate > map[cid].lastOrderDate) {
        map[cid].lastOrderDate = orderDate;
      }
    }
    return Object.values(map).sort((a, b) => b.revenue - a.revenue);
  }, [filteredOrders]);

  const maxClientRevenue = Math.max(1, ...topClientStats.map((c) => c.revenue));

  // Status breakdown
  const statusBreakdown = useMemo(() => {
    return [
      { label: 'Livrees', count: deliveredOrders.length, color: 'bg-green-500' },
      { label: 'En attente', count: pendingOrders.length, color: 'bg-amber-500' },
      { label: 'En livraison', count: deliveringOrders.length, color: 'bg-blue-500' },
    ];
  }, [deliveredOrders, pendingOrders, deliveringOrders]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const presetLabels: Record<PeriodPreset, string> = {
    today: "Aujourd'hui",
    week: 'Cette semaine',
    month: 'Ce mois',
    quarter: 'Ce trimestre',
    year: 'Cette annee',
    all: 'Tout',
    custom: 'Personnalise',
  };

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
          <BarChart3 className="w-5 h-5 text-blue-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Rapport Commercial</h1>
          <p className="text-slate-500 text-sm">Chiffre d'affaires et performance des ventes</p>
        </div>
      </div>

      {/* Period selector */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm text-slate-500">
            <Calendar className="w-4 h-4" /> Periode:
          </div>
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
            {(Object.keys(presetLabels) as PeriodPreset[]).map((p) => (
              <button
                key={p}
                onClick={() => setPreset(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  preset === p ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {presetLabels[p]}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
              <span className="text-slate-400 text-sm">→</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* General stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-gradient-to-br from-blue-600 to-blue-700 rounded-2xl p-5 text-white shadow-lg shadow-blue-600/20">
          <div className="flex items-center justify-between mb-3">
            <TrendingUp className="w-8 h-8 opacity-80" />
            <ShoppingBag className="w-5 h-5 opacity-60" />
          </div>
          <p className="text-blue-100 text-sm font-medium">Chiffre d'affaires livre</p>
          <p className="text-2xl font-bold mt-1">{fmtMoney(generalCA)}</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{totalOrders}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Total commandes</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-600">
              <Package className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{deliveredOrders.length}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Commandes livrees</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <Users className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{commercialStats.length}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Commerciaux actifs</p>
        </div>
      </div>

      {/* Status breakdown bar */}
      {totalOrders > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-6">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Repartition des commandes</h3>
          <div className="flex h-3 rounded-full overflow-hidden bg-slate-100">
            {statusBreakdown.map((s) => (
              <div
                key={s.label}
                className={s.color}
                style={{ width: `${(s.count / totalOrders) * 100}%` }}
                title={`${s.label}: ${s.count}`}
              />
            ))}
          </div>
          <div className="flex flex-wrap gap-4 mt-3">
            {statusBreakdown.map((s) => (
              <div key={s.label} className="flex items-center gap-1.5">
                <div className={`w-2.5 h-2.5 rounded-full ${s.color}`} />
                <span className="text-xs text-slate-600">{s.label}: <strong>{s.count}</strong></span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Two columns: CA by commercial + Top products */}
      <div className="grid lg:grid-cols-2 gap-6">
        {/* CA by commercial */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-5">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="font-semibold text-slate-800">CA par commercial</h2>
          </div>
          {commercialStats.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-8">Aucune donnee sur cette periode</p>
          ) : (
            <div className="space-y-4">
              {commercialStats.map((stat, idx) => {
                const name = stat.commercial?.name ?? 'Sans commercial';
                const pct = (stat.revenue / maxCommercialRevenue) * 100;
                return (
                  <div key={idx}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2 min-w-0">
                        {idx === 0 && stat.revenue > 0 && (
                          <Trophy className="w-4 h-4 text-amber-500 flex-shrink-0" />
                        )}
                        <span className="text-sm font-medium text-slate-700 truncate">{name}</span>
                      </div>
                      <span className="text-sm font-semibold text-slate-800 flex-shrink-0 ml-2">{fmtMoney(stat.revenue)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2.5 bg-slate-100 rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-700 ${idx === 0 ? 'bg-amber-400' : 'bg-blue-400'}`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <span className="text-xs text-slate-400 flex-shrink-0 w-20 text-right">{stat.deliveredCount} liv. / {stat.orderCount} cmd.</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top products */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
          <div className="flex items-center gap-2 mb-5">
            <Package className="w-5 h-5 text-blue-500" />
            <h2 className="font-semibold text-slate-800">Produits les plus vendus</h2>
          </div>
          {productStats.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-8">Aucune vente livre sur cette periode</p>
          ) : (
            <div className="space-y-3">
              {productStats.slice(0, 10).map((p, idx) => {
                const pct = (p.totalRevenue / maxProductRevenue) * 100;
                return (
                  <div key={idx} className="flex items-center gap-3">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                      idx === 0 ? 'bg-amber-100 text-amber-700' :
                      idx === 1 ? 'bg-slate-100 text-slate-600' :
                      idx === 2 ? 'bg-orange-100 text-orange-700' :
                      'bg-slate-50 text-slate-400'
                    }`}>
                      {idx + 1}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-sm font-medium text-slate-700 truncate">{p.productName}</span>
                        <span className="text-sm font-semibold text-slate-800 flex-shrink-0 ml-2">{fmtMoney(p.totalRevenue)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-gradient-to-r from-blue-400 to-blue-500 rounded-full transition-all duration-700" style={{ width: `${pct}%` }} />
                        </div>
                        <span className="text-xs text-slate-400 flex-shrink-0">{fmtNum(p.totalQuantity)} unites</span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Detailed commercial table */}
      {commercialStats.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mt-6">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100">
            <h2 className="font-semibold text-slate-800">Detail par commercial</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">#</th>
                  <th className="text-left px-4 py-3 font-medium">Commercial</th>
                  <th className="text-left px-4 py-3 font-medium">Zone</th>
                  <th className="text-right px-4 py-3 font-medium">Commandes</th>
                  <th className="text-right px-4 py-3 font-medium">Livrees</th>
                  <th className="text-right px-4 py-3 font-medium">Taux livraison</th>
                  <th className="text-right px-4 py-3 font-medium">CA livre</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commercialStats.map((stat, idx) => {
                  const rate = stat.orderCount > 0 ? Math.round((stat.deliveredCount / stat.orderCount) * 100) : 0;
                  return (
                    <tr key={idx} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3 text-slate-400 font-medium">{idx + 1}</td>
                      <td className="px-4 py-3 text-slate-700 font-medium">{stat.commercial?.name ?? 'Sans commercial'}</td>
                      <td className="px-4 py-3 text-slate-500">{stat.commercial?.zone ?? '-'}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{stat.orderCount}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{stat.deliveredCount}</td>
                      <td className="px-4 py-3 text-right">
                        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                          rate >= 80 ? 'bg-green-100 text-green-700' :
                          rate >= 50 ? 'bg-amber-100 text-amber-700' :
                          'bg-red-100 text-red-700'
                        }`}>
                          {rate}%
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-slate-800">{fmtMoney(stat.revenue)}</td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="bg-slate-50 font-semibold text-slate-800">
                <tr>
                  <td colSpan={3} className="px-4 py-3 text-right">Total</td>
                  <td className="px-4 py-3 text-right">{commercialStats.reduce((s, c) => s + c.orderCount, 0)}</td>
                  <td className="px-4 py-3 text-right">{commercialStats.reduce((s, c) => s + c.deliveredCount, 0)}</td>
                  <td></td>
                  <td className="px-4 py-3 text-right">{fmtMoney(commercialStats.reduce((s, c) => s + c.revenue, 0))}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}

      {/* Top clients table */}
      {topClientStats.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden mt-6">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center gap-2">
            <Crown className="w-5 h-5 text-amber-500" />
            <h2 className="font-semibold text-slate-800">Meilleurs clients</h2>
            <span className="text-xs text-slate-400 ml-1">({topClientStats.length})</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                <tr>
                  <th className="text-left px-4 py-3 font-medium">#</th>
                  <th className="text-left px-4 py-3 font-medium">Client</th>
                  <th className="text-left px-4 py-3 font-medium">Commune</th>
                  <th className="text-right px-4 py-3 font-medium">Commandes</th>
                  <th className="text-right px-4 py-3 font-medium">Derniere commande</th>
                  <th className="text-right px-4 py-3 font-medium">CA cumule</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {topClientStats.slice(0, 20).map((stat, idx) => {
                  const pct = (stat.revenue / maxClientRevenue) * 100;
                  const lastDate = stat.lastOrderDate ? new Date(stat.lastOrderDate).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }) : '-';
                  return (
                    <tr key={stat.clientId} className="hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                            idx === 0 ? 'bg-amber-100 text-amber-700' :
                            idx === 1 ? 'bg-slate-100 text-slate-600' :
                            idx === 2 ? 'bg-orange-100 text-orange-700' :
                            'bg-slate-50 text-slate-400'
                          }`}>
                            {idx + 1}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700 font-medium">{stat.clientName}</td>
                      <td className="px-4 py-3 text-slate-500">{stat.commune ?? '-'}</td>
                      <td className="px-4 py-3 text-right text-slate-700">{stat.orderCount}</td>
                      <td className="px-4 py-3 text-right text-slate-500 whitespace-nowrap">{lastDate}</td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <div className="hidden lg:block w-24 h-2 bg-slate-100 rounded-full overflow-hidden">
                            <div className="h-full bg-gradient-to-r from-amber-400 to-amber-500 rounded-full transition-all duration-700" style={{ width: `${pct}%` }} />
                          </div>
                          <span className="font-semibold text-slate-800 whitespace-nowrap">{fmtMoney(stat.revenue)}</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
