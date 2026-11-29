import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { ProductionOrder, ProductionReport, ProductionOrderStatus } from '../lib/types';
import {
  Factory, TrendingUp, TrendingDown, Target, Timer,
  Box, AlertTriangle, CheckCircle2, PlayCircle, Layers,
  BarChart3, DollarSign, Zap,
} from 'lucide-react';
import { unitsToPacks } from '../lib/packUtils';

const STATUS_META: Record<ProductionOrderStatus, { label: string; color: string; bg: string; dot: string }> = {
  draft:       { label: 'Brouillon',  color: 'text-slate-600',  bg: 'bg-slate-100',  dot: 'bg-slate-400' },
  in_progress: { label: 'En cours',   color: 'text-blue-700',   bg: 'bg-blue-100',   dot: 'bg-blue-500' },
  completed:   { label: 'Terminé',    color: 'text-green-700',  bg: 'bg-green-100',  dot: 'bg-green-500' },
  cancelled:   { label: 'Annulé',     color: 'text-red-700',    bg: 'bg-red-100',    dot: 'bg-red-500' },
};

function pct(num: number, den: number) {
  return den > 0 ? Math.round((num / den) * 100) : 0;
}

function durationMinutes(a: string | null, b: string | null): number | null {
  if (!a || !b) return null;
  const d = new Date(b).getTime() - new Date(a).getTime();
  return d > 0 ? Math.round(d / 60000) : null;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m > 0 ? `${h}h ${m}min` : `${h}h`;
}

export default function ProductionDashboard({ onNavigateTab }: { onNavigateTab: (tab: string) => void }) {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [reports, setReports] = useState<ProductionReport[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchData = useCallback(async () => {
    const [ordersRes, reportsRes] = await Promise.all([
      supabase
        .from('production_orders')
        .select('*, production_order_products(*, products(*)), production_order_materials(*)')
        .order('created_at', { ascending: false }),
      supabase
        .from('production_reports')
        .select('*, production_orders(id, reference, title, quantity_planned)')
        .order('reported_at', { ascending: false }),
    ]);
    if (ordersRes.data) setOrders(ordersRes.data as ProductionOrder[]);
    if (reportsRes.data) setReports(reportsRes.data as ProductionReport[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  // ── OF stats ──────────────────────────────────────────────────────────────
  const activeOrders = orders.filter(o => o.status === 'in_progress' || o.status === 'draft');
  const completedOrders = orders.filter(o => o.status === 'completed');
  const inProgress = orders.filter(o => o.status === 'in_progress');
  const drafts = orders.filter(o => o.status === 'draft');

  // ── Report stats ──────────────────────────────────────────────────────────
  const totalProduced = reports.reduce((s, r) => s + r.quantity_produced, 0);
  const totalRejected = reports.reduce((s, r) => s + r.quantity_rejected, 0);
  const totalInput = totalProduced + totalRejected;
  const qualiteGlobal = pct(totalProduced, totalInput);

  const totalDurMin = reports.reduce((s, r) => s + (durationMinutes(r.started_at, r.ended_at) ?? 0), 0);
  const totalCost = reports.reduce(
    (s, r) => s + (r.total_material_cost ?? 0) + (r.labor_cost ?? 0) + (r.electricity_cost ?? 0) + (r.water_cost ?? 0),
    0,
  );
  const avgCoutUnite = totalProduced > 0 && totalCost > 0 ? Math.round(totalCost / totalProduced) : null;

  // Recent reports (last 5)
  const recentReports = reports.slice(0, 5);

  // Last 7 days production trend
  const today = new Date();
  const days: { label: string; produced: number; rejected: number }[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(d.getDate() - i);
    const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate());
    const dayEnd = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    const dayReports = reports.filter(r => {
      const rd = new Date(r.reported_at);
      return rd >= dayStart && rd < dayEnd;
    });
    days.push({
      label: d.toLocaleDateString('fr-FR', { weekday: 'short' }),
      produced: dayReports.reduce((s, r) => s + r.quantity_produced, 0),
      rejected: dayReports.reduce((s, r) => s + r.quantity_rejected, 0),
    });
  }
  const maxDayVal = Math.max(...days.map(d => Math.max(d.produced, d.rejected)), 1);

  return (
    <div className="space-y-6">
      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          icon={Layers}
          label="OF en cours"
          value={inProgress.length}
          sub={`${drafts.length} brouillon${drafts.length > 1 ? 's' : ''}`}
          color="text-blue-700"
          bg="bg-blue-50"
        />
        <KpiCard
          icon={TrendingUp}
          label="Unités produites"
          value={totalProduced.toLocaleString('fr-FR')}
          sub={`${reports.length} rapport${reports.length > 1 ? 's' : ''}`}
          color="text-green-700"
          bg="bg-green-50"
        />
        <KpiCard
          icon={Target}
          label="Taux qualité"
          value={`${qualiteGlobal}%`}
          sub={`${totalRejected.toLocaleString('fr-FR')} pertes`}
          color={qualiteGlobal >= 90 ? 'text-green-700' : qualiteGlobal >= 70 ? 'text-amber-700' : 'text-red-700'}
          bg="bg-slate-50"
        />
        <KpiCard
          icon={DollarSign}
          label="Coût moyen/unité"
          value={avgCoutUnite !== null ? avgCoutUnite.toLocaleString('fr-FR') : '—'}
          sub="FCFA"
          color="text-teal-700"
          bg="bg-teal-50"
        />
      </div>

      {/* Time + Status overview */}
      <div className="grid lg:grid-cols-3 gap-4">
        {/* Production time */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="w-9 h-9 rounded-xl bg-blue-50 flex items-center justify-center">
              <Timer className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-700">Temps de production</p>
              <p className="text-xs text-slate-400">Cumulé tous rapports</p>
            </div>
          </div>
          <p className="text-2xl font-bold text-slate-800">{formatDuration(totalDurMin)}</p>
          <div className="mt-3 flex items-center gap-1.5 text-xs text-slate-400">
            <Zap className="w-3.5 h-3.5 text-amber-500" />
            <span>{reports.filter(r => r.materials_consumed).length} consommation{reports.filter(r => r.materials_consumed).length > 1 ? 's' : ''} matière enregistrée{reports.filter(r => r.materials_consumed).length > 1 ? 's' : ''}</span>
          </div>
        </div>

        {/* OF status breakdown */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-9 h-9 rounded-xl bg-orange-50 flex items-center justify-center">
              <Factory className="w-4 h-4 text-orange-600" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Statut des ordres de fabrication</p>
          </div>
          <div className="space-y-2.5">
            {(['draft', 'in_progress', 'completed', 'cancelled'] as ProductionOrderStatus[]).map(st => {
              const meta = STATUS_META[st];
              const count = orders.filter(o => o.status === st).length;
              const total = orders.length || 1;
              return (
                <div key={st} className="flex items-center gap-3">
                  <div className={`w-2 h-2 rounded-full ${meta.dot}`} />
                  <span className="text-xs text-slate-600 w-20">{meta.label}</span>
                  <div className="flex-1 h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${meta.dot}`}
                      style={{ width: `${(count / total) * 100}%` }}
                    />
                  </div>
                  <span className="text-xs font-bold text-slate-700 w-6 text-right">{count}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Quality distribution */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center">
              <Target className="w-4 h-4 text-green-600" />
            </div>
            <p className="text-sm font-semibold text-slate-700">Qualité de production</p>
          </div>
          {totalInput > 0 ? (
            <>
              <div className="flex items-end justify-between mb-3">
                <div>
                  <p className="text-3xl font-bold text-green-700">{totalProduced.toLocaleString('fr-FR')}</p>
                  <p className="text-xs text-slate-400">unités conformes</p>
                </div>
                <div className="text-right">
                  <p className="text-3xl font-bold text-red-500">{totalRejected.toLocaleString('fr-FR')}</p>
                  <p className="text-xs text-slate-400">rejetées</p>
                </div>
              </div>
              <div className="h-3 rounded-full overflow-hidden flex bg-slate-100">
                <div className="bg-green-500 h-full transition-all duration-500" style={{ width: `${qualiteGlobal}%` }} />
                <div className="bg-red-400 h-full transition-all duration-500" style={{ width: `${100 - qualiteGlobal}%` }} />
              </div>
              <p className="text-xs text-slate-400 mt-2 text-center">{qualiteGlobal}% de conformité</p>
            </>
          ) : (
            <div className="flex items-center justify-center py-8">
              <p className="text-sm text-slate-400">Aucune donnée</p>
            </div>
          )}
        </div>
      </div>

      {/* 7-day production trend */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <div className="flex items-center gap-2 mb-5">
          <div className="w-9 h-9 rounded-xl bg-indigo-50 flex items-center justify-center">
            <BarChart3 className="w-4 h-4 text-indigo-600" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700">Production des 7 derniers jours</p>
            <p className="text-xs text-slate-400">Unités produites vs rejetées</p>
          </div>
        </div>
        {days.every(d => d.produced === 0 && d.rejected === 0) ? (
          <div className="flex items-center justify-center py-10">
            <p className="text-sm text-slate-400">Aucune production cette semaine</p>
          </div>
        ) : (
          <div className="flex items-end justify-between gap-2 h-40">
            {days.map((day, i) => (
              <div key={i} className="flex-1 flex flex-col items-center gap-1.5">
                <div className="w-full flex flex-col items-center justify-end gap-0.5 h-28">
                  {day.produced > 0 && (
                    <div
                      className="w-full max-w-[32px] bg-green-500 rounded-t-md transition-all duration-500 hover:bg-green-600"
                      style={{ height: `${(day.produced / maxDayVal) * 100}%` }}
                      title={`${day.produced} produites`}
                    />
                  )}
                  {day.rejected > 0 && (
                    <div
                      className="w-full max-w-[32px] bg-red-300 rounded-b-md transition-all duration-500 hover:bg-red-400"
                      style={{ height: `${(day.rejected / maxDayVal) * 100}%` }}
                      title={`${day.rejected} rejetées`}
                    />
                  )}
                </div>
                <span className="text-xs text-slate-400 capitalize">{day.label}</span>
              </div>
            ))}
          </div>
        )}
        {days.some(d => d.produced > 0 || d.rejected > 0) && (
          <div className="flex items-center justify-center gap-6 mt-4 pt-3 border-t border-slate-100">
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="w-3 h-3 bg-green-500 rounded" /> Produites
            </span>
            <span className="flex items-center gap-1.5 text-xs text-slate-500">
              <span className="w-3 h-3 bg-red-300 rounded" /> Rejetées
            </span>
          </div>
        )}
      </div>

      {/* Active OFs + Recent reports */}
      <div className="grid lg:grid-cols-2 gap-4">
        {/* Active OFs */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 text-sm">Ordres de fabrication actifs</h3>
            <button onClick={() => onNavigateTab('atelier')} className="text-xs text-orange-600 hover:text-orange-700 font-medium transition-colors">
              Voir l'atelier
            </button>
          </div>
          {activeOrders.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-8">Aucun OF actif</p>
          ) : (
            <div className="space-y-2.5">
              {activeOrders.slice(0, 5).map(order => {
                const meta = STATUS_META[order.status];
                const progress = order.quantity_planned > 0
                  ? Math.min(100, Math.round((order.quantity_produced / order.quantity_planned) * 100))
                  : 0;
                return (
                  <div key={order.id} className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors">
                    <div className={`w-2 h-2 rounded-full flex-shrink-0 ${meta.dot}`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs text-orange-700 bg-orange-50 px-1.5 py-0.5 rounded">{order.reference}</span>
                        <span className="text-sm font-medium text-slate-700 truncate">{order.title}</span>
                      </div>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex-1 h-1.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className={`h-full rounded-full transition-all ${progress >= 100 ? 'bg-green-500' : 'bg-orange-500'}`} style={{ width: `${progress}%` }} />
                        </div>
                        <span className="text-xs text-slate-400 flex-shrink-0">{unitsToPacks(order.quantity_produced, order.production_order_products?.[0]?.products)}/{unitsToPacks(order.quantity_planned, order.production_order_products?.[0]?.products)}</span>
                      </div>
                    </div>
                    {order.status === 'in_progress' && <PlayCircle className="w-4 h-4 text-blue-500 flex-shrink-0" />}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent reports */}
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-semibold text-slate-800 text-sm">Rapports récents</h3>
            <button onClick={() => onNavigateTab('rapports')} className="text-xs text-orange-600 hover:text-orange-700 font-medium transition-colors">
              Voir tout
            </button>
          </div>
          {recentReports.length === 0 ? (
            <p className="text-center text-slate-400 text-sm py-8">Aucun rapport</p>
          ) : (
            <div className="space-y-2.5">
              {recentReports.map(r => {
                const order = r.production_orders;
                const totalR = r.quantity_produced + r.quantity_rejected;
                const qual = pct(r.quantity_produced, totalR);
                return (
                  <div key={r.id} className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-slate-50 transition-colors">
                    <div className="w-9 h-9 rounded-xl bg-green-50 flex items-center justify-center flex-shrink-0">
                      <CheckCircle2 className="w-4 h-4 text-green-600" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-700 truncate">{order?.title ?? 'Production'}</p>
                      <p className="text-xs text-slate-400">
                        {r.quantity_produced} produites · {r.quantity_rejected} rejetées
                      </p>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <span className={`text-xs font-bold ${qual >= 95 ? 'text-green-700' : qual >= 80 ? 'text-amber-700' : 'text-red-700'}`}>{qual}%</span>
                      <p className="text-xs text-slate-400">{new Date(r.reported_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Alerts: low stock materials from active OFs */}
      {activeOrders.length > 0 && (
        <MaterialAlerts orders={activeOrders} />
      )}
    </div>
  );
}

// ─── KPI card ──────────────────────────────────────────────────────────────────

function KpiCard({ icon: Icon, label, value, sub, color, bg }: {
  icon: typeof Factory;
  label: string;
  value: string | number;
  sub: string;
  color: string;
  bg: string;
}) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition-shadow">
      <div className="flex items-center justify-between mb-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${bg}`}>
          <Icon className={`w-5 h-5 ${color}`} />
        </div>
        <span className={`text-2xl font-bold ${color}`}>{value}</span>
      </div>
      <p className="text-sm text-slate-500 font-medium">{label}</p>
      <p className="text-xs text-slate-400 mt-0.5">{sub}</p>
    </div>
  );
}

// ─── Material alerts ───────────────────────────────────────────────────────────

function MaterialAlerts({ orders }: { orders: ProductionOrder[] }) {
  const [alerts, setAlerts] = useState<{ orderRef: string; materialName: string; needed: number; available: number }[]>([]);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    const mats = orders.flatMap(o =>
      (o.production_order_materials ?? [])
        .filter(m => m.product_id)
        .map(m => ({ orderRef: o.reference, materialName: m.material_name, needed: m.quantity_needed, productId: m.product_id! }))
    );
    if (mats.length === 0) { setChecked(true); return; }
    supabase.from('stock').select('product_id, quantity').in('product_id', mats.map(m => m.productId))
      .then(({ data }) => {
        const stockMap: Record<string, number> = {};
        (data ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });
        setAlerts(mats
          .filter(m => (stockMap[m.productId] ?? 0) < m.needed)
          .map(m => ({ orderRef: m.orderRef, materialName: m.materialName, needed: m.needed, available: stockMap[m.productId] ?? 0 }))
        );
        setChecked(true);
      });
  }, [orders]);

  if (!checked || alerts.length === 0) return null;

  return (
    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
      <div className="flex items-center gap-2 mb-3">
        <div className="w-9 h-9 rounded-xl bg-amber-100 flex items-center justify-center">
          <AlertTriangle className="w-4 h-4 text-amber-600" />
        </div>
        <div>
          <p className="text-sm font-semibold text-amber-800">Alertes stock matière</p>
          <p className="text-xs text-amber-600">{alerts.length} matière{alerts.length > 1 ? 's' : ''} en rupture pour les OF actifs</p>
        </div>
      </div>
      <div className="space-y-1.5">
        {alerts.slice(0, 6).map((a, i) => (
          <div key={i} className="flex items-center justify-between bg-white rounded-lg px-3 py-2">
            <div className="flex items-center gap-2 min-w-0">
              <Box className="w-3.5 h-3.5 text-amber-500 flex-shrink-0" />
              <span className="text-xs font-medium text-slate-700 truncate">{a.materialName}</span>
              <span className="font-mono text-xs text-amber-600 flex-shrink-0">{a.orderRef}</span>
            </div>
            <span className="text-xs font-semibold text-red-600 flex-shrink-0">
              {a.available}/{a.needed} dispo
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
