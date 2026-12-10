import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Calendar, FileDown, Save } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ROLE_META, UserRole } from '../types';
import {
  aggregateProductsByRevenue,
  clampStr,
  formatDateFr,
  formatFcfa,
  formatNumber,
  parseEntityDate,
  toLocalDateIso,
} from '../utils/format';
import { exportStructuredPdfReport } from '../utils/pdfReport';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  Field,
  INPUT_CLS,
  KpiRow,
  PageHeader,
} from '../components/UiPrimitives';

type PeriodPreset = 'current_month' | 'last_month' | 'quarter' | 'year' | 'all' | 'custom';

function getPresetRange(preset: Exclude<PeriodPreset, 'custom'>): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === 'current_month') {
    return {
      start: toLocalDateIso(new Date(y, m, 1)),
      end: toLocalDateIso(new Date(y, m + 1, 0)),
    };
  }
  if (preset === 'last_month') {
    return {
      start: toLocalDateIso(new Date(y, m - 1, 1)),
      end: toLocalDateIso(new Date(y, m, 0)),
    };
  }
  if (preset === 'quarter') {
    const qStartMonth = Math.floor(m / 3) * 3;
    return {
      start: toLocalDateIso(new Date(y, qStartMonth, 1)),
      end: toLocalDateIso(new Date(y, qStartMonth + 3, 0)),
    };
  }
  if (preset === 'year') {
    return {
      start: toLocalDateIso(new Date(y, 0, 1)),
      end: toLocalDateIso(new Date(y, 11, 31)),
    };
  }
  return { start: '', end: '' };
}

const PRESET_OPTIONS: { id: Exclude<PeriodPreset, 'custom'>; label: string }[] = [
  { id: 'current_month', label: 'Ce mois' },
  { id: 'last_month', label: 'Mois dernier' },
  { id: 'quarter', label: 'Ce trimestre' },
  { id: 'year', label: 'Cette année' },
  { id: 'all', label: 'Tout' },
];

function isWithinDateRange(
  dateInput: unknown,
  startBound: Date | null,
  endBound: Date | null
): boolean {
  if (!startBound && !endBound) return true;
  const d = parseEntityDate(dateInput);
  if (!d) return false;
  if (startBound && d < startBound) return false;
  if (endBound && d > endBound) return false;
  return true;
}

function buildDateBounds(startDate: string, endDate: string): { startBound: Date | null; endBound: Date | null } {
  const startBound = startDate ? parseEntityDate(startDate) : null;
  if (startBound) startBound.setHours(0, 0, 0, 0);
  const endBound = endDate ? parseEntityDate(endDate) : null;
  if (endBound) endBound.setHours(23, 59, 59, 999);
  return { startBound, endBound };
}

function formatPeriodSummary(startDate: string, endDate: string): string {
  if (startDate && endDate) return `${formatDateFr(startDate)} – ${formatDateFr(endDate)}`;
  if (startDate) return `À partir du ${formatDateFr(startDate)}`;
  if (endDate) return `Jusqu'au ${formatDateFr(endDate)}`;
  return 'Toutes les périodes';
}

function PeriodFilterBar({
  idPrefix,
  preset,
  startDate,
  endDate,
  onSelectPreset,
  onChangeStart,
  onChangeEnd,
}: {
  idPrefix: string;
  preset: PeriodPreset;
  startDate: string;
  endDate: string;
  onSelectPreset: (p: Exclude<PeriodPreset, 'custom'>) => void;
  onChangeStart: (v: string) => void;
  onChangeEnd: (v: string) => void;
}) {
  return (
    <section className="bg-white border border-slate-200 rounded-xl p-4 mb-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESET_OPTIONS.map((opt) => {
          const active = preset === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => onSelectPreset(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                active ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
          <label htmlFor={`${idPrefix}-start`} className="font-medium">
            Du
          </label>
          <input
            id={`${idPrefix}-start`}
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(e) => onChangeStart(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
          />
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <label htmlFor={`${idPrefix}-end`} className="font-medium">
            Au
          </label>
          <input
            id={`${idPrefix}-end`}
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(e) => onChangeEnd(e.target.value)}
            className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs text-slate-900 focus:outline-none focus:border-sky-500"
          />
        </div>
      </div>
    </section>
  );
}

export function SalesReportPage() {
  const { orders, commercials, products, settings } = useErp();

  const initialRange = useMemo(() => getPresetRange('current_month'), []);
  const [preset, setPreset] = useState<PeriodPreset>('current_month');
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);

  const applyPreset = (nextPreset: Exclude<PeriodPreset, 'custom'>) => {
    const range = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const activeOrders = useMemo(() => {
    const { startBound, endBound } = buildDateBounds(startDate, endDate);
    return orders.filter(
      (o) =>
        o.status === 'delivered' &&
        isWithinDateRange(o.createdAt || o.deliveryDate, startBound, endBound)
    );
  }, [orders, startDate, endDate]);

  const totalSales = activeOrders.reduce((s, o) => s + o.total, 0);
  const avgOrder = activeOrders.length > 0 ? Math.round(totalSales / activeOrders.length) : 0;
  const totalDiscounts = activeOrders.reduce((s, o) => s + (o.discountAmount || 0), 0);

  const byCommercial = useMemo(() => {
    const rows = commercials.map((cm) => {
      const cmOrders = activeOrders.filter((o) => o.commercialId === cm.id);
      const ca = cmOrders.reduce((s, o) => s + o.total, 0);
      return { id: cm.id, name: cm.name, zone: cm.zone, commandes: cmOrders.length, ca };
    });

    const unassigned = activeOrders.filter((o) => !o.commercialId || !commercials.some((c) => c.id === o.commercialId));
    if (unassigned.length > 0) {
      rows.push({
        id: '__unassigned__',
        name: 'Non attribué',
        zone: '—',
        commandes: unassigned.length,
        ca: unassigned.reduce((s, o) => s + o.total, 0),
      });
    }

    return rows.sort((a, b) => b.ca - a.ca);
  }, [commercials, activeOrders]);

  const finishedProducts = useMemo(
    () => products.filter((p) => p.category === 'produit_fini'),
    [products]
  );

  const allProductsSales = useMemo(
    () => aggregateProductsByRevenue(finishedProducts, activeOrders, { onlyCatalogProducts: true }),
    [finishedProducts, activeOrders]
  );

  const periodSummary = formatPeriodSummary(startDate, endDate);

  const exportPdf = () => {
    const suffix = startDate || endDate ? `-${startDate || 'debut'}_${endDate || 'fin'}` : '-tout';
    const totalProductQty = allProductsSales.reduce((sum, p) => sum + p.qty, 0);
    const totalProductCa = allProductsSales.reduce((sum, p) => sum + p.ca, 0);

    exportStructuredPdfReport({
      filename: `ivopack-rapport-commercial${suffix}.pdf`,
      title: 'Rapport Commercial',
      subtitle: 'Analyse des ventes livrées par commercial et par produit',
      periodLabel: periodSummary,
      company: settings,
      kpis: [
        {
          label: "Chiffre d'affaires",
          value: formatFcfa(totalSales),
          note: 'Commandes livrées',
        },
        {
          label: 'Commandes livrées',
          value: String(activeOrders.length),
          note: `${byCommercial.filter((c) => c.commandes > 0).length} commercial(aux) actif(s)`,
        },
        {
          label: 'Panier moyen',
          value: formatFcfa(avgOrder),
        },
        {
          label: 'Remises accordées',
          value: formatFcfa(totalDiscounts),
        },
      ],
      sections: [
        {
          title: 'Détail des ventes par commercial',
          head: ['Commercial', 'Zone', 'Commandes', 'Part du CA', "Chiffre d'affaires"],
          body: byCommercial.map((r) => {
            const share = totalSales > 0 ? Math.round((r.ca / totalSales) * 100) : 0;
            return [r.name, r.zone, r.commandes, `${share}%`, formatFcfa(r.ca)];
          }),
          foot: ['Total', '', activeOrders.length, totalSales > 0 ? '100%' : '0%', formatFcfa(totalSales)],
          rightAlignCols: [2, 3, 4],
        },
        {
          title: `Tous les produits - Produits finis (${allProductsSales.length})`,
          head: ['Produit', 'Volume vendu', 'Part du CA', 'CA généré'],
          body: allProductsSales.map((p) => {
            const share = totalProductCa > 0 ? Math.round((p.ca / totalProductCa) * 100) : 0;
            return [p.name, `${formatNumber(p.qty)} u.`, `${share}%`, formatFcfa(p.ca)];
          }),
          foot: [
            'Total articles',
            `${formatNumber(totalProductQty)} u.`,
            totalProductCa > 0 ? '100%' : '0%',
            formatFcfa(totalProductCa),
          ],
          rightAlignCols: [1, 2, 3],
        },
      ],
    });
  };

  return (
    <div>
      <PageHeader
        title="Rapport Commercial"
        subtitle="Analyse des ventes par période, commercial, panier moyen et produits les plus demandés"
        actions={
          <button type="button" onClick={exportPdf} className={BTN_SECONDARY}>
            <FileDown className="w-4 h-4" />
            Exporter PDF
          </button>
        }
      />

      <PeriodFilterBar
        idPrefix="sales-report"
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        onSelectPreset={applyPreset}
        onChangeStart={(v) => {
          setPreset('custom');
          setStartDate(v);
        }}
        onChangeEnd={(v) => {
          setPreset('custom');
          setEndDate(v);
        }}
      />

      <KpiRow
        items={[
          {
            label: "Chiffre d'affaires (période)",
            value: formatFcfa(totalSales),
            note: `Commandes livrées · ${periodSummary}`,
            tone: 'positive',
          },
          {
            label: 'Commandes livrées',
            value: String(activeOrders.length),
            note: `${byCommercial.filter((c) => c.commandes > 0).length} commercial(aux) actif(s)`,
          },
          { label: 'Panier moyen', value: formatFcfa(avgOrder) },
          { label: 'Remises accordées', value: formatFcfa(totalDiscounts) },
        ]}
      />

      <div className="grid lg:grid-cols-12 gap-6 mb-6">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-6">
          <div className="mb-4">
            <h3 className="font-display text-base font-semibold text-slate-900">Performance par commercial</h3>
            <p className="text-xs text-slate-500 mt-0.5">{periodSummary}</p>
          </div>
          {byCommercial.length === 0 ? (
            <p className="text-sm text-slate-500 py-10 text-center">Aucune donnée commerciale sur cette période.</p>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={byCommercial}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                  <YAxis
                    tick={{ fontSize: 11, fill: '#64748b' }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${Math.round(Number(v) / 1000)}k`}
                  />
                  <Tooltip formatter={(v) => formatFcfa(Number(v))} />
                  <Bar dataKey="ca" name="CA" fill="#0284c7" radius={[6, 6, 0, 0]} maxBarSize={48} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900">
                Tous les produits ({allProductsSales.length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {periodSummary} · Produits finis · Classés par CA généré décroissant
              </p>
            </div>
          </div>
          <div className="overflow-x-auto max-h-96 overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10">
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Produit</th>
                  <th className="px-5 py-3 text-right">Volume vendu</th>
                  <th className="px-5 py-3 text-right">CA généré</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {allProductsSales.map((p) => (
                  <tr key={p.id} className={p.ca === 0 ? 'text-slate-400' : ''}>
                    <td className={`px-5 py-3 font-medium ${p.ca > 0 ? 'text-slate-900' : 'text-slate-500'}`}>
                      {p.name}
                    </td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">
                      {formatNumber(p.qty)} u.
                    </td>
                    <td
                      className={`px-5 py-3 text-right font-mono font-semibold tabular-nums ${
                        p.ca > 0 ? 'text-slate-900' : 'text-slate-400'
                      }`}
                    >
                      {formatFcfa(p.ca)}
                    </td>
                  </tr>
                ))}
                {allProductsSales.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-5 py-8 text-center text-slate-500">
                      Aucun produit enregistré.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">Détail des ventes par commercial</h3>
            <p className="text-xs text-slate-500 mt-0.5">{periodSummary}</p>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Commercial</th>
                <th className="px-5 py-3">Zone</th>
                <th className="px-5 py-3 text-right">Commandes</th>
                <th className="px-5 py-3 text-right">Part du CA</th>
                <th className="px-5 py-3 text-right">Chiffre d'affaires</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {byCommercial.map((r) => {
                const share = totalSales > 0 ? Math.round((r.ca / totalSales) * 100) : 0;
                return (
                  <tr key={r.id}>
                    <td className="px-5 py-3 font-medium text-slate-900">{r.name}</td>
                    <td className="px-5 py-3 text-slate-600">{r.zone}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-700">{r.commandes}</td>
                    <td className="px-5 py-3 text-right font-mono tabular-nums text-slate-600">{share}%</td>
                    <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatFcfa(r.ca)}
                    </td>
                  </tr>
                );
              })}
              {byCommercial.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                    Aucun commercial enregistré.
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

export function ActivityReportPage() {
  const { orders, products, productionOrders, cashTransactions, maintenanceOrders, fuelLogs, settings } = useErp();

  const initialRange = useMemo(() => getPresetRange('current_month'), []);
  const [preset, setPreset] = useState<PeriodPreset>('current_month');
  const [startDate, setStartDate] = useState<string>(initialRange.start);
  const [endDate, setEndDate] = useState<string>(initialRange.end);
  const [domainFilter, setDomainFilter] = useState<'all' | 'commercial' | 'finance' | 'industriel' | 'flotte'>('all');

  const applyPreset = (nextPreset: Exclude<PeriodPreset, 'custom'>) => {
    const range = getPresetRange(nextPreset);
    setPreset(nextPreset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const { startBound, endBound } = useMemo(() => buildDateBounds(startDate, endDate), [startDate, endDate]);

  const validOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === 'delivered' &&
          isWithinDateRange(o.createdAt || o.deliveryDate, startBound, endBound)
      ),
    [orders, startBound, endBound]
  );

  const periodCashTx = useMemo(
    () => cashTransactions.filter((t) => isWithinDateRange(t.createdAt, startBound, endBound)),
    [cashTransactions, startBound, endBound]
  );

  const periodProduction = useMemo(
    () =>
      productionOrders.filter((p) =>
        isWithinDateRange(p.plannedStart || p.createdAt, startBound, endBound)
      ),
    [productionOrders, startBound, endBound]
  );

  const periodFuelLogs = useMemo(
    () => fuelLogs.filter((l) => isWithinDateRange(l.date || l.createdAt, startBound, endBound)),
    [fuelLogs, startBound, endBound]
  );

  const periodMaintOrders = useMemo(
    () =>
      maintenanceOrders.filter((m) =>
        isWithinDateRange(m.scheduledDate || m.createdAt, startBound, endBound)
      ),
    [maintenanceOrders, startBound, endBound]
  );

  const revenue = validOrders.reduce((s, o) => s + o.total, 0);
  const monthlyTarget = settings?.monthlyRevenueTarget || 15000000;
  const periodTarget =
    preset === 'quarter' ? monthlyTarget * 3 : preset === 'year' ? monthlyTarget * 12 : monthlyTarget;
  const targetLabel =
    preset === 'quarter'
      ? 'Objectif trimestre'
      : preset === 'year'
        ? 'Objectif annuel'
        : 'Objectif mensuel';

  // Estimate COGS from products unitCost
  let estCogs = 0;
  validOrders.forEach((o) => {
    o.items.forEach((it) => {
      const prod = products.find((p) => p.id === it.productId);
      estCogs += (prod?.unitCost ?? Math.round(it.unitPrice * 0.62)) * it.quantity;
    });
  });
  const grossMargin = revenue - estCogs;
  const cashIn = periodCashTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
  const cashOut = periodCashTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
  const producedUnits = periodProduction.reduce((s, p) => s + p.quantityProduced, 0);
  const rejectedUnits = periodProduction.reduce((s, p) => s + (p.quantityRejected || 0), 0);
  const fleetCost = periodFuelLogs.reduce((s, l) => s + l.amount, 0);
  const maintCost = periodMaintOrders.reduce((s, m) => s + (m.cost || 0), 0);

  const periodSummary = formatPeriodSummary(startDate, endDate);

  const allSummaryRows: {
    domain: 'commercial' | 'finance' | 'industriel' | 'flotte';
    indicateur: string;
    valeur: string;
    contexte: string;
  }[] = [
    {
      domain: 'commercial',
      indicateur: "Chiffre d'affaires (commandes livrées)",
      valeur: formatFcfa(revenue),
      contexte: `${validOrders.length} commande(s) livrée(s) · ${targetLabel} : ${formatFcfa(periodTarget)}`,
    },
    {
      domain: 'commercial',
      indicateur: 'Marge brute estimée',
      valeur: formatFcfa(grossMargin),
      contexte: revenue > 0 ? `${Math.round((grossMargin / revenue) * 100)}% du CA sur la période` : '—',
    },
    {
      domain: 'finance',
      indicateur: 'Flux net de trésorerie',
      valeur: formatFcfa(cashIn - cashOut),
      contexte: `Entrées ${formatFcfa(cashIn)} / Sorties ${formatFcfa(cashOut)} (${periodCashTx.length} écritures)`,
    },
    {
      domain: 'industriel',
      indicateur: 'Production cumulée',
      valeur: `${formatNumber(producedUnits)} unités`,
      contexte: `${periodProduction.length} ordre(s) · Rebuts : ${formatNumber(rejectedUnits)} unités`,
    },
    {
      domain: 'flotte',
      indicateur: 'Coût flotte & carburant',
      valeur: formatFcfa(fleetCost),
      contexte: `${periodFuelLogs.length} écritures flotte sur la période`,
    },
    {
      domain: 'industriel',
      indicateur: 'Coût maintenance usine',
      valeur: formatFcfa(maintCost),
      contexte: `${periodMaintOrders.length} ordre(s) de maintenance sur la période`,
    },
  ];

  const summaryRows =
    domainFilter === 'all' ? allSummaryRows : allSummaryRows.filter((r) => r.domain === domainFilter);

  const domainLabels: Record<'commercial' | 'finance' | 'industriel' | 'flotte', string> = {
    commercial: 'Commercial',
    finance: 'Trésorerie',
    industriel: 'Industriel',
    flotte: 'Flotte',
  };

  const exportPdf = () => {
    const suffix = startDate || endDate ? `-${startDate || 'debut'}_${endDate || 'fin'}` : '-tout';
    exportStructuredPdfReport({
      filename: `ivopack-rapport-activite${suffix}.pdf`,
      title: "Rapport d'Activité Direction",
      subtitle: 'Synthèse consolidée : commercial, production, trésorerie, maintenance et flotte',
      periodLabel: periodSummary,
      company: settings,
      kpis: [
        {
          label: 'CA réalisé',
          value: formatFcfa(revenue),
          note: `${Math.round((revenue / Math.max(1, periodTarget)) * 100)}% de l'objectif`,
        },
        {
          label: 'Marge brute estimée',
          value: formatFcfa(grossMargin),
          note: revenue > 0 ? `${Math.round((grossMargin / revenue) * 100)}% du CA` : 'Aucune vente',
        },
        {
          label: 'Trésorerie nette',
          value: formatFcfa(cashIn - cashOut),
          note: `${periodCashTx.length} mouvement(s)`,
        },
        {
          label: 'Volume soufflé',
          value: `${formatNumber(producedUnits)} u.`,
          note: `${periodProduction.length} ordre(s) prod.`,
        },
      ],
      sections: [
        {
          title:
            domainFilter === 'all'
              ? 'Tableau de synthèse opérationnelle (Tous pôles)'
              : `Tableau de synthèse opérationnelle (${domainLabels[domainFilter]})`,
          head: ['Pôle', 'Indicateur', 'Valeur', 'Contexte'],
          body: summaryRows.map((r) => [domainLabels[r.domain], r.indicateur, r.valeur, r.contexte]),
          rightAlignCols: [2],
        },
      ],
    });
  };

  return (
    <div>
      <PageHeader
        title="Rapport d'activité Direction"
        subtitle="Synthèse consolidée par période : commercial, production, trésorerie, maintenance et flotte"
        actions={
          <button type="button" onClick={exportPdf} className={BTN_SECONDARY}>
            <FileDown className="w-4 h-4" />
            Exporter synthèse PDF
          </button>
        }
      />

      <PeriodFilterBar
        idPrefix="activity-report"
        preset={preset}
        startDate={startDate}
        endDate={endDate}
        onSelectPreset={applyPreset}
        onChangeStart={(v) => {
          setPreset('custom');
          setStartDate(v);
        }}
        onChangeEnd={(v) => {
          setPreset('custom');
          setEndDate(v);
        }}
      />

      <KpiRow
        items={[
          {
            label: 'CA réalisé',
            value: formatFcfa(revenue),
            note: `${Math.round((revenue / Math.max(1, periodTarget)) * 100)}% de l'objectif · ${periodSummary}`,
            tone: 'positive',
          },
          {
            label: 'Marge brute estimée',
            value: formatFcfa(grossMargin),
            note: revenue > 0 ? `${Math.round((grossMargin / revenue) * 100)}% du CA` : 'Aucune vente',
            tone: grossMargin >= 0 ? 'positive' : 'danger',
          },
          {
            label: 'Trésorerie nette période',
            value: formatFcfa(cashIn - cashOut),
            note: `${periodCashTx.length} mouvement(s) de caisse`,
            tone: cashIn >= cashOut ? 'positive' : 'warning',
          },
          {
            label: 'Volume soufflé',
            value: `${formatNumber(producedUnits)} u.`,
            note: `${periodProduction.length} ordre(s) de production`,
          },
        ]}
      />

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900">Tableau de synthèse opérationnelle</h3>
            <p className="text-xs text-slate-500 mt-0.5">{periodSummary}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['all', 'Tous pôles'],
                ['commercial', 'Commercial'],
                ['finance', 'Trésorerie'],
                ['industriel', 'Industriel'],
                ['flotte', 'Flotte'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setDomainFilter(key)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                  domainFilter === key
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="divide-y divide-slate-100">
          {summaryRows.map((row) => (
            <div key={row.indicateur} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium text-slate-900">{row.indicateur}</p>
                <p className="text-xs text-slate-500">{row.contexte}</p>
              </div>
              <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">{row.valeur}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function UsersAndSettingsPage() {
  const { users, settings, user, updateEntity, saveCompanySettings, notify } = useErp();
  const [savingSettings, setSavingSettings] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const [cfg, setCfg] = useState({
    companyName: settings?.companyName || 'IVOPACK CI',
    address: settings?.address || "Zone Industrielle de Yopougon, Abidjan, Côte d'Ivoire",
    phone: settings?.phone || '+225 27 23 46 12 00',
    email: settings?.email || 'contact@ivopack.ci',
    monthlyRevenueTarget: String(settings?.monthlyRevenueTarget || 15000000),
    fneEnvironment: settings?.fneEnvironment || ('sandbox' as 'sandbox' | 'production'),
    fnePointOfSale: settings?.fnePointOfSale || 'Abidjan-Yopougon',
    fneEstablishment: settings?.fneEstablishment || 'IVOPACK CI',
    fneCommercialMessage: settings?.fneCommercialMessage || 'Merci pour votre confiance — IVOPACK CI',
    fneFooter: settings?.fneFooter || 'IVOPACK CI — Emballages & Bouteilles PET',
  });

  const updateField = <K extends keyof typeof cfg>(key: K, value: (typeof cfg)[K]) => {
    setIsDirty(true);
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  useEffect(() => {
    if (!settings || isDirty) return;
    setCfg({
      companyName: settings.companyName || 'IVOPACK CI',
      address: settings.address || '',
      phone: settings.phone || '',
      email: settings.email || '',
      monthlyRevenueTarget: String(settings.monthlyRevenueTarget || 15000000),
      fneEnvironment: settings.fneEnvironment || 'sandbox',
      fnePointOfSale: settings.fnePointOfSale || 'Abidjan-Yopougon',
      fneEstablishment: settings.fneEstablishment || 'IVOPACK CI',
      fneCommercialMessage: settings.fneCommercialMessage || '',
      fneFooter: settings.fneFooter || '',
    });
  }, [settings, isDirty]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      await saveCompanySettings({
        companyName: clampStr(cfg.companyName, 120),
        address: clampStr(cfg.address, 240),
        phone: clampStr(cfg.phone, 40),
        email: clampStr(cfg.email, 160),
        monthlyRevenueTarget: Math.max(0, Number(cfg.monthlyRevenueTarget) || 0),
        fneEnvironment: cfg.fneEnvironment,
        fnePointOfSale: clampStr(cfg.fnePointOfSale, 100),
        fneEstablishment: clampStr(cfg.fneEstablishment, 120),
        fneCommercialMessage: clampStr(cfg.fneCommercialMessage, 240),
        fneFooter: clampStr(cfg.fneFooter, 240),
      });
      setIsDirty(false);
      notify('Paramètres IVOPACK enregistrés.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur sauvegarde paramètres.', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  return (
    <div className="space-y-8">
      <PageHeader
        title="Utilisateurs & Paramètres"
        subtitle="Gestion des rôles collaborateurs (RBAC), paramètres IVOPACK CI et configuration FNE"
      />

      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h3 className="font-display text-base font-semibold text-slate-900">Comptes collaborateurs ({users.length})</h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Gérez les permissions des collaborateurs enregistrés dans la table user_profiles.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <th className="px-6 py-3">Collaborateur</th>
                <th className="px-6 py-3">Email</th>
                <th className="px-6 py-3">Rôle attribué</th>
                <th className="px-6 py-3">Statut</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => {
                const isSelf = u.uid === user?.id;
                return (
                  <tr key={u.id}>
                    <td className="px-6 py-3.5 font-medium text-slate-900">
                      {u.fullName} {isSelf && <span className="text-xs text-slate-400">(Vous)</span>}
                    </td>
                    <td className="px-6 py-3.5 text-slate-600">{u.email}</td>
                    <td className="px-6 py-3.5">
                      <select
                        value={u.role}
                        onChange={(e) => {
                          const nextRole = e.target.value as UserRole;
                          void updateEntity('users', u.id, {
                            role: nextRole,
                            department: ROLE_META[nextRole].department,
                          }).then(() => notify(`Rôle de ${u.fullName} mis à jour.`, 'success'));
                        }}
                        className={`${INPUT_CLS} w-48 py-1.5 text-xs`}
                      >
                        {Object.entries(ROLE_META).map(([k, meta]) => (
                          <option key={k} value={k}>
                            {meta.label} — {meta.department}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-3.5">
                      <button
                        type="button"
                        disabled={isSelf}
                        onClick={() =>
                          void updateEntity('users', u.id, { active: !u.active }).then(() =>
                            notify(`Compte ${u.active ? 'désactivé' : 'réactivé'}.`, 'info')
                          )
                        }
                        className={`text-xs font-medium cursor-pointer disabled:opacity-50 ${
                          u.active ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {u.active ? 'Actif' : 'Suspendu'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200/80 rounded-2xl shadow-[0_1px_3px_rgba(15,23,42,0.04)] p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 mb-4">Paramètres entreprise & Facturation FNE</h3>
        <form onSubmit={handleSaveSettings} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Raison sociale" required>
              <input type="text" required value={cfg.companyName} onChange={(e) => updateField('companyName', e.target.value)} className={INPUT_CLS} />
            </Field>
            <Field label="Objectif mensuel CA (FCFA)" required>
              <input type="number" min={0} required value={cfg.monthlyRevenueTarget} onChange={(e) => updateField('monthlyRevenueTarget', e.target.value)} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Téléphone">
              <input type="text" value={cfg.phone} onChange={(e) => updateField('phone', e.target.value)} className={INPUT_CLS} />
            </Field>
            <Field label="Email contact">
              <input type="email" value={cfg.email} onChange={(e) => updateField('email', e.target.value)} className={INPUT_CLS} />
            </Field>
          </div>
          <Field label="Adresse du siège / Usine">
            <input type="text" value={cfg.address} onChange={(e) => updateField('address', e.target.value)} className={INPUT_CLS} />
          </Field>

          <div className="pt-3 border-t border-slate-200 grid sm:grid-cols-3 gap-4">
            <Field label="Environnement FNE DGI">
              <select value={cfg.fneEnvironment} onChange={(e) => updateField('fneEnvironment', e.target.value as 'sandbox' | 'production')} className={INPUT_CLS}>
                <option value="sandbox">Sandbox (Test)</option>
                <option value="production">Production</option>
              </select>
            </Field>
            <Field label="Point de vente FNE">
              <input type="text" value={cfg.fnePointOfSale} onChange={(e) => updateField('fnePointOfSale', e.target.value)} className={INPUT_CLS} />
            </Field>
            <Field label="Établissement FNE">
              <input type="text" value={cfg.fneEstablishment} onChange={(e) => updateField('fneEstablishment', e.target.value)} className={INPUT_CLS} />
            </Field>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Message commercial facture">
              <input type="text" value={cfg.fneCommercialMessage} onChange={(e) => updateField('fneCommercialMessage', e.target.value)} className={INPUT_CLS} />
            </Field>
            <Field label="Pied de page facture">
              <input type="text" value={cfg.fneFooter} onChange={(e) => updateField('fneFooter', e.target.value)} className={INPUT_CLS} />
            </Field>
          </div>

          <div className="flex justify-end pt-2">
            <button type="submit" disabled={savingSettings} className={BTN_PRIMARY}>
              <Save className="w-4 h-4" />
              {savingSettings ? 'Sauvegarde...' : 'Enregistrer les paramètres'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
