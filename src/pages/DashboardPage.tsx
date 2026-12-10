import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ArrowUpRight, Calendar } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { PageId } from '../types';
import {
  formatDateFr,
  formatFcfa,
  formatMonthLabelFr,
  formatNumber,
  getMonthKey,
  ORDER_STATUS_META,
  parseEntityDate,
} from '../utils/format';
import { BTN_PRIMARY, EmptyState, KpiRow, PageHeader } from '../components/UiPrimitives';

export function DashboardPage({ onNavigate }: { onNavigate: (p: PageId) => void }) {
  const {
    role,
    settings,
    clients,
    products,
    orders,
    productionOrders,
    equipment,
    cashRegisters,
    cashTransactions,
    spendingIntentions,
  } = useErp();

  const [selectedMonth, setSelectedMonth] = useState<string>(() => getMonthKey(new Date()));
  const monthLabel = useMemo(() => formatMonthLabelFr(selectedMonth), [selectedMonth]);

  const deliveredOrders = useMemo(() => orders.filter((o) => o.status === 'delivered'), [orders]);

  const monthlyOrders = useMemo(
    () =>
      deliveredOrders.filter((o) => {
        const d = parseEntityDate(o.createdAt) || parseEntityDate(o.deliveryDate);
        return d ? getMonthKey(d) === selectedMonth : false;
      }),
    [deliveredOrders, selectedMonth]
  );

  const monthlyRevenue = useMemo(
    () => monthlyOrders.reduce((sum, o) => sum + (o.total || 0), 0),
    [monthlyOrders]
  );

  const target = settings?.monthlyRevenueTarget || 15000000;
  const rawTargetPct = target > 0 ? Math.round((monthlyRevenue / target) * 100) : 0;
  const progressBarPct = Math.min(100, Math.max(0, rawTargetPct));

  const activeDeliveries = orders.filter((o) => ['confirmed', 'preparing', 'delivering'].includes(o.status));
  const lowStockProducts = products.filter((p) => p.stockQuantity <= p.stockThreshold);
  const openMaintenance = equipment.filter((e) => e.status !== 'operational');
  const pendingIntentions = spendingIntentions.filter((s) => s.status === 'pending');

  const openingCash = cashRegisters.reduce((s, r) => s + (r.openingBalance || 0), 0);
  const cashIn = cashTransactions.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const cashOut = cashTransactions.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const cashBalance = openingCash + cashIn - cashOut;

  const totalProduced = productionOrders.reduce((s, p) => s + (p.quantityProduced || 0), 0);
  const totalPlanned = productionOrders.reduce((s, p) => s + (p.quantityPlanned || 0), 0);

  // Chart data: monthly revenue by client (delivered orders, top 6)
  const revenueChartData = useMemo(() => {
    const clientRevMap = new Map<string, number>();
    monthlyOrders.forEach((o) => {
      clientRevMap.set(o.clientName, (clientRevMap.get(o.clientName) || 0) + o.total);
    });
    return Array.from(clientRevMap.entries())
      .map(([name, montant]) => ({
        name: name.length > 18 ? name.slice(0, 18) + '…' : name,
        montant,
      }))
      .sort((a, b) => b.montant - a.montant)
      .slice(0, 6);
  }, [monthlyOrders]);

  const deliveredItemsSummary = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; orderIds: Set<string>; quantity: number; revenue: number }
    >();
    monthlyOrders.forEach((o) => {
      o.items.forEach((it) => {
        const label = `${it.productName} ${it.volume || ''}`.trim() || 'Article';
        const key = it.productId || label.toLowerCase();
        let entry = map.get(key);
        if (!entry) {
          entry = { id: key, name: label, orderIds: new Set<string>(), quantity: 0, revenue: 0 };
          map.set(key, entry);
        }
        entry.orderIds.add(o.id);
        entry.quantity += it.quantity || 0;
        entry.revenue += it.lineTotal || 0;
      });
    });
    return Array.from(map.values())
      .map((e) => ({
        id: e.id,
        name: e.name,
        ordersCount: e.orderIds.size,
        quantity: e.quantity,
        revenue: e.revenue,
      }))
      .sort((a, b) => b.revenue - a.revenue || b.quantity - a.quantity || a.name.localeCompare(b.name, 'fr'));
  }, [monthlyOrders]);

  const totalDeliveredUnits = useMemo(
    () => deliveredItemsSummary.reduce((sum, it) => sum + it.quantity, 0),
    [deliveredItemsSummary]
  );

  const totalDeliveredItemsRevenue = useMemo(
    () => deliveredItemsSummary.reduce((sum, it) => sum + it.revenue, 0),
    [deliveredItemsSummary]
  );

  const isEmpty = clients.length === 0 && products.length === 0 && orders.length === 0;

  return (
    <div>
      <PageHeader
        title="Tableau de bord"
        subtitle={`${settings?.companyName || 'IVOPACK CI'} · ${settings?.address || 'Zone Industrielle de Yopougon, Abidjan'}`}
        actions={
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 bg-white border border-slate-200/90 hover:border-slate-300 rounded-xl px-3.5 py-2 text-sm text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors">
              <Calendar className="w-4 h-4 text-sky-600 shrink-0" />
              <span className="text-xs font-semibold text-slate-500">Mois</span>
              <input
                type="month"
                value={selectedMonth}
                onChange={(e) => {
                  if (e.target.value) setSelectedMonth(e.target.value);
                }}
                aria-label="Mois du tableau de bord"
                className="text-sm font-semibold text-slate-900 bg-transparent focus:outline-none cursor-pointer"
              />
            </label>
            {(role === 'admin' || role === 'commercial') && (
              <button type="button" onClick={() => onNavigate('orders')} className={BTN_PRIMARY}>
                Nouvelle commande
              </button>
            )}
          </div>
        }
      />

      {isEmpty && (
        <div className="mb-6">
          <EmptyState
            title="Aucune donnée visible pour ce compte"
            description="Vérifiez que votre compte dispose bien des permissions nécessaires dans la base IVOPACK ou actualisez les données."
          />
        </div>
      )}

      <KpiRow
        items={[
          {
            label: `Chiffre d'affaires (${monthLabel})`,
            value: formatFcfa(monthlyRevenue),
            note: `${rawTargetPct}% de l'objectif mensuel (${formatFcfa(target)}) · ${monthlyOrders.length} livrée(s)`,
            tone: rawTargetPct >= 70 ? 'positive' : 'default',
          },
          {
            label: 'Commandes à livrer',
            value: String(activeDeliveries.length),
            note: `${orders.length} commandes totales · ${clients.filter((c) => c.status === 'active').length} clients actifs`,
          },
          {
            label: 'Alertes stock bas',
            value: String(lowStockProducts.length),
            note: `${products.length} références suivies en magasin`,
            tone: lowStockProducts.length > 0 ? 'warning' : 'positive',
          },
          {
            label: role === 'admin' ? 'Solde trésorerie' : 'Production cumulée',
            value: role === 'admin' ? formatFcfa(cashBalance) : `${formatNumber(totalProduced)} u.`,
            note:
              role === 'admin'
                ? `${pendingIntentions.length} intention(s) de dépense en attente`
                : `Sur ${formatNumber(totalPlanned)} unités planifiées`,
            tone: role === 'admin' && cashBalance < 0 ? 'danger' : 'positive',
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)]">
          <div className="flex items-center justify-between mb-5">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Chiffre d'affaires par client
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Commandes livrées — {monthLabel} (FCFA)
              </p>
            </div>
            {(role === 'admin' || role === 'commercial') && (
              <button
                type="button"
                onClick={() => onNavigate('sales-report')}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
              >
                Rapport commercial
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {revenueChartData.length === 0 ? (
            <p className="text-sm text-slate-500 py-14 text-center">
              Aucune commande livrée pour {monthLabel}.
            </p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={revenueChartData} margin={{ top: 8, right: 12, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip
                    formatter={(value) => [formatFcfa(Number(value)), 'CA mensuel']}
                    contentStyle={{ borderRadius: 12, borderColor: '#e2e8f0', boxShadow: '0 8px 24px rgba(15,23,42,0.08)', fontSize: 12 }}
                  />
                  <Bar dataKey="montant" fill="#0284c7" radius={[8, 8, 0, 0]} maxBarSize={44} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-6 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-base font-semibold text-slate-900">Points d'attention usine</h3>
              <button
                type="button"
                onClick={() => onNavigate('stock')}
                className="text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
              >
                Voir les stocks
              </button>
            </div>

            <div className="divide-y divide-slate-100">
              {lowStockProducts.slice(0, 4).map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {p.name} {p.volume ? `· ${p.volume}` : ''}
                    </p>
                    <p className="text-xs text-amber-700">Stock sous le seuil ({formatNumber(p.stockThreshold)})</p>
                  </div>
                  <span className="font-mono text-sm font-semibold text-rose-700 tabular-nums shrink-0">
                    {formatNumber(p.stockQuantity)}
                  </span>
                </div>
              ))}
              {openMaintenance.slice(0, 3).map((eq) => (
                <div key={eq.id} className="py-3 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{eq.name}</p>
                    <p className="text-xs text-slate-500">
                      {eq.code} · {eq.location || 'Atelier'}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-amber-700 shrink-0">
                    {eq.status === 'down' ? 'À l’arrêt' : 'En maintenance'}
                  </span>
                </div>
              ))}
              {lowStockProducts.length === 0 && openMaintenance.length === 0 && (
                <p className="text-sm text-slate-500 py-8 text-center">
                  Aucune alerte critique sur les stocks ou équipements.
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t border-slate-100">
            <div className="flex items-center justify-between text-xs text-slate-500 mb-1.5">
              <span>Objectif mensuel ({monthLabel})</span>
              <span className="font-mono font-semibold text-slate-900 tabular-nums">{rawTargetPct}%</span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-sky-600 rounded-full transition-all" style={{ width: `${progressBarPct}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-500 font-mono tabular-nums">
              {formatFcfa(monthlyRevenue)} / {formatFcfa(target)}
            </p>
          </div>
        </section>
      </div>

      <section className="bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden mb-6">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Synthèse des articles livrés ({deliveredItemsSummary.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {monthLabel} · {formatNumber(totalDeliveredUnits)} unité(s) livrée(s) · Total{' '}
              {formatFcfa(totalDeliveredItemsRevenue)}
            </p>
          </div>
          {(role === 'admin' || role === 'commercial') && (
            <button
              type="button"
              onClick={() => onNavigate('sales-report')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              Rapport commercial
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-left text-xs font-semibold text-slate-500">
                <th className="px-6 py-3">Article</th>
                <th className="px-6 py-3 text-right">Commandes</th>
                <th className="px-6 py-3 text-right">Quantité livrée</th>
                <th className="px-6 py-3 text-right">Part du CA</th>
                <th className="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {deliveredItemsSummary.map((item) => {
                const share =
                  totalDeliveredItemsRevenue > 0
                    ? Math.round((item.revenue / totalDeliveredItemsRevenue) * 100)
                    : 0;
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3 font-medium text-slate-900">{item.name}</td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-600">
                      {item.ordersCount}
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(item.quantity)} u.
                    </td>
                    <td className="px-6 py-3 text-right font-mono tabular-nums text-slate-500">{share}%</td>
                    <td className="px-6 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {formatFcfa(item.revenue)}
                    </td>
                  </tr>
                );
              })}
              {deliveredItemsSummary.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                    Aucun article livré pour {monthLabel}.
                  </td>
                </tr>
              )}
            </tbody>
            {deliveredItemsSummary.length > 0 && (
              <tfoot>
                <tr className="border-t border-slate-200 bg-slate-50 font-semibold text-slate-900">
                  <td className="px-6 py-3">Total articles livrés</td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums">{monthlyOrders.length}</td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums">
                    {formatNumber(totalDeliveredUnits)} u.
                  </td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums">100%</td>
                  <td className="px-6 py-3 text-right font-mono tabular-nums">
                    {formatFcfa(totalDeliveredItemsRevenue)}
                  </td>
                </tr>
                {totalDeliveredItemsRevenue !== monthlyRevenue && (
                  <tr className="border-t border-slate-100 bg-slate-50/70 text-xs text-slate-600">
                    <td colSpan={4} className="px-6 py-2.5">
                      Écart avec le CA commandes livrées (remises, frais ou commandes sans lignes détaillées) · Net livré :{' '}
                      <strong className="font-mono text-slate-900">{formatFcfa(monthlyRevenue)}</strong>
                    </td>
                    <td className="px-6 py-2.5 text-right font-mono font-medium tabular-nums text-slate-700">
                      {monthlyRevenue - totalDeliveredItemsRevenue > 0 ? '+' : ''}
                      {formatFcfa(monthlyRevenue - totalDeliveredItemsRevenue)}
                    </td>
                  </tr>
                )}
              </tfoot>
            )}
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden mb-6">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">
              Commandes livrées ({monthlyOrders.length})
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              {monthLabel} · Total {formatFcfa(monthlyRevenue)}
            </p>
          </div>
          {(role === 'admin' || role === 'commercial' || role === 'assistante_direction') && (
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
            >
              Voir les commandes
              <ArrowUpRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="overflow-x-auto max-h-80 overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 z-10">
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-left text-xs font-semibold text-slate-500">
                <th className="px-6 py-3">Référence</th>
                <th className="px-6 py-3">Client</th>
                <th className="px-6 py-3">Commercial</th>
                <th className="px-6 py-3">Livreur</th>
                <th className="px-6 py-3">Date</th>
                <th className="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {monthlyOrders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-50/70">
                  <td className="px-6 py-3 font-mono text-xs font-medium text-slate-900">{o.reference}</td>
                  <td className="px-6 py-3 font-medium text-slate-900">{o.clientName}</td>
                  <td className="px-6 py-3 text-slate-600">{o.commercialName || '—'}</td>
                  <td className="px-6 py-3 text-slate-600">{o.livreurName || '—'}</td>
                  <td className="px-6 py-3 text-slate-600 tabular-nums">
                    {formatDateFr(o.deliveryDate || o.createdAt)}
                  </td>
                  <td className="px-6 py-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                    {formatFcfa(o.total)}
                  </td>
                </tr>
              ))}
              {monthlyOrders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-8 text-center text-slate-500">
                    Aucune commande livrée pour {monthLabel}.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900">Dernières commandes</h3>
          <button
            type="button"
            onClick={() => onNavigate('orders')}
            className="text-xs font-semibold text-sky-700 hover:text-sky-800 cursor-pointer"
          >
            Toutes les commandes
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200/80 bg-slate-50/90 text-left text-xs font-semibold text-slate-500">
                <th className="px-6 py-3">Référence</th>
                <th className="px-6 py-3">Client</th>
                <th className="px-6 py-3">Commercial</th>
                <th className="px-6 py-3">Livraison prévue</th>
                <th className="px-6 py-3">Statut</th>
                <th className="px-6 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.slice(0, 6).map((o) => {
                const st = ORDER_STATUS_META[o.status];
                return (
                  <tr key={o.id} className="hover:bg-slate-50/70">
                    <td className="px-6 py-3.5 font-mono text-xs font-medium text-slate-900">{o.reference}</td>
                    <td className="px-6 py-3.5 font-medium text-slate-900">{o.clientName}</td>
                    <td className="px-6 py-3.5 text-slate-600">{o.commercialName || '—'}</td>
                    <td className="px-6 py-3.5 text-slate-600 tabular-nums">{formatDateFr(o.deliveryDate)}</td>
                    <td className={`px-6 py-3.5 font-medium ${st.color}`}>{st.label}</td>
                    <td className="px-6 py-3.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                      {formatFcfa(o.total)}
                    </td>
                  </tr>
                );
              })}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-10 text-center text-slate-500">
                    Aucune commande enregistrée.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
