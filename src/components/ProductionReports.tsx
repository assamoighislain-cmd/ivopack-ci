import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type {
  ProductionReport, ProductionReportProduct, ProductionReportMaterial,
  ProductionReportLaborLine, ProductionReportElectricityLine, ProductionReportWaterLine,
  ProductionOrder, StockMovement, StopType, ProductionStop, Product,
} from '../lib/types';
import {
  Plus, X, AlertCircle, Trash2, BarChart3,
  CheckCircle2, Clock, AlertTriangle, Zap,
  ChevronDown, ChevronUp, Box, FlaskConical,
  TrendingUp, TrendingDown, Target, Timer, StopCircle, DollarSign,
} from 'lucide-react';
import { unitsToPacks, getPackInfo, type PackInfo } from '../lib/packUtils';

const ENTRY_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  pending:   { label: 'Entrée en attente', color: 'text-amber-700', bg: 'bg-amber-50' },
  validated: { label: 'Stock validé',      color: 'text-green-700', bg: 'bg-green-50' },
  rejected:  { label: 'Entrée refusée',    color: 'text-red-700',   bg: 'bg-red-50' },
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

function toLocalDatetimeInput(d: Date): string {
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 16);
}

// ─── Detail panel ─────────────────────────────────────────────────────────────

function ReportDetailPanel({ report }: { report: ProductionReport }) {
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [stops, setStops] = useState<ProductionStop[]>([]);
  const [loadingMov, setLoadingMov] = useState(true);

  const reportMaterials: ProductionReportMaterial[] = report.production_report_materials ?? [];
  const laborLines: ProductionReportLaborLine[] = report.production_report_labor_lines ?? [];
  const electricityLines: ProductionReportElectricityLine[] = report.production_report_electricity_lines ?? [];
  const waterLines: ProductionReportWaterLine[] = report.production_report_water_lines ?? [];
  const hasMaterialBreakdown = reportMaterials.length > 0;

  useEffect(() => {
    // Only fetch stock movements as fallback for older reports without cost breakdown
    if (!hasMaterialBreakdown) {
      supabase.from('stock_movements')
        .select('*, products(name, volume)')
        .eq('production_report_id', report.id).eq('type', 'exit').order('created_at')
        .then(({ data }) => { setMovements((data ?? []) as StockMovement[]); setLoadingMov(false); });
    } else {
      setLoadingMov(false);
    }

    supabase.from('production_stops')
      .select('*').eq('report_id', report.id).order('started_at')
      .then(({ data }) => setStops((data ?? []) as ProductionStop[]));
  }, [report.id, hasMaterialBreakdown]);

  const order = report.production_orders;
  const reportProds: ProductionReportProduct[] = report.production_report_products ?? [];
  const ofProds = order?.production_order_products ?? [];
  const totalPlanned = order?.quantity_planned ?? 0;

  const finishedLines = reportProds.length > 0
    ? reportProds.map(rp => {
        const ofProd = ofProds.find(p => p.product_id === rp.product_id || p.product_name === rp.product_name);
        return { name: rp.product_name, volume: rp.volume, planned: ofProd?.quantity_planned ?? 0, obtained: rp.quantity_produced, lost: rp.quantity_rejected };
      })
    : ofProds.map(p => ({
        name: p.product_name, volume: p.volume, planned: p.quantity_planned,
        obtained: totalPlanned > 0 ? Math.round((p.quantity_planned / totalPlanned) * report.quantity_produced) : 0,
        lost:     totalPlanned > 0 ? Math.round((p.quantity_planned / totalPlanned) * report.quantity_rejected) : 0,
      }));

  const durBrut  = durationMinutes(report.started_at, report.ended_at);
  const durArrets = stops.reduce((s, st) => s + (durationMinutes(st.started_at, st.ended_at) ?? 0), 0);
  const durUtile  = durBrut !== null ? Math.max(0, durBrut - durArrets) : null;
  const cadence   = durUtile && durUtile > 0 && report.quantity_produced > 0
    ? Math.round((report.quantity_produced / durUtile) * 60) : null;

  const totalCost = hasMaterialBreakdown
    ? reportMaterials.reduce((s, m) => s + m.line_total, 0)
    : (report.total_material_cost ?? 0);
  const totalLaborFromLines = laborLines.reduce((s, l) => s + l.line_total, 0);
  const totalLaborCost = totalLaborFromLines > 0 ? totalLaborFromLines : (report.labor_cost ?? 0);
  const totalElecFromLines = electricityLines.reduce((s, l) => s + l.line_total, 0);
  const totalElecCost = totalElecFromLines > 0 ? totalElecFromLines : (report.electricity_cost ?? 0);
  const totalWaterFromLines = waterLines.reduce((s, l) => s + l.line_total, 0);
  const totalWaterCost = totalWaterFromLines > 0 ? totalWaterFromLines : (report.water_cost ?? 0);
  const totalDirectCost = totalCost + totalLaborCost + totalElecCost + totalWaterCost;
  const coutUnite = report.quantity_produced > 0 && totalDirectCost > 0
    ? Math.round(totalDirectCost / report.quantity_produced) : null;

  return (
    <div className="mt-4 pt-4 border-t border-slate-100 space-y-4">

      {/* Temps de production */}
      {(report.started_at || report.ended_at) && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Timer className="w-3.5 h-3.5 text-blue-500" /> Temps de production
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {report.started_at && (
              <div className="bg-blue-50 rounded-xl px-3 py-2.5 text-center">
                <p className="text-xs text-slate-400 mb-0.5">Début</p>
                <p className="text-xs font-semibold text-blue-800">
                  {new Date(report.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="text-xs text-slate-400">{new Date(report.started_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</p>
              </div>
            )}
            {report.ended_at && (
              <div className="bg-blue-50 rounded-xl px-3 py-2.5 text-center">
                <p className="text-xs text-slate-400 mb-0.5">Fin</p>
                <p className="text-xs font-semibold text-blue-800">
                  {new Date(report.ended_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                </p>
                <p className="text-xs text-slate-400">{new Date(report.ended_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</p>
              </div>
            )}
            {durBrut !== null && (
              <div className="bg-slate-50 rounded-xl px-3 py-2.5 text-center">
                <p className="text-xs text-slate-400 mb-0.5">Durée brute</p>
                <p className="text-sm font-bold text-slate-600">{formatDuration(durBrut)}</p>
                {durArrets > 0 && <p className="text-xs text-red-400">-{formatDuration(durArrets)} arrêts</p>}
              </div>
            )}
            {durUtile !== null && (
              <div className="bg-indigo-50 rounded-xl px-3 py-2.5 text-center">
                <p className="text-xs text-slate-400 mb-0.5">Temps utile</p>
                <p className="text-sm font-bold text-indigo-700">{formatDuration(durUtile)}</p>
                {cadence !== null && <p className="text-xs text-teal-600">{cadence} u/h</p>}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Arrêts de production */}
      {stops.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <StopCircle className="w-3.5 h-3.5 text-red-500" /> Arrêts de production
            <span className="ml-auto text-xs font-semibold text-red-600">{formatDuration(durArrets)} total</span>
          </p>
          <div className="space-y-1.5">
            {stops.map(st => {
              const dur = durationMinutes(st.started_at, st.ended_at);
              return (
                <div key={st.id} className="flex items-start gap-3 bg-red-50 rounded-xl px-4 py-3">
                  <div className="w-2.5 h-2.5 rounded-full mt-1.5 flex-shrink-0" style={{ backgroundColor: st.stop_color }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-slate-800">{st.stop_type_name}</span>
                      {dur !== null && (
                        <span className="text-xs font-semibold text-red-600 bg-red-100 px-2 py-0.5 rounded-full">
                          {formatDuration(dur)}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {new Date(st.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                      {' → '}
                      {new Date(st.ended_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                    {st.notes && <p className="text-xs text-slate-500 italic mt-0.5">{st.notes}</p>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Produits finis */}
      {finishedLines.length > 0 && (
        <div>
          <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Box className="w-3.5 h-3.5 text-green-600" /> Produits finis obtenus
          </p>
          <div className="space-y-1.5">
            {finishedLines.map((line, i) => {
              const qualite = pct(line.obtained, line.obtained + line.lost);
              return (
                <div key={i} className="bg-slate-50 rounded-xl px-4 py-3">
                  <div className="flex items-center justify-between gap-3 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-medium text-slate-800 truncate">{line.name}</span>
                      {line.volume && <span className="text-xs text-slate-400">{line.volume}</span>}
                    </div>
                    <span className={`text-xs font-semibold px-2 py-0.5 rounded-full flex-shrink-0 ${qualite >= 95 ? 'bg-green-100 text-green-700' : qualite >= 80 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'}`}>
                      qualité {qualite}%
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div><p className="text-xs text-slate-400">Planifié</p><p className="text-sm font-bold text-slate-600">{line.planned}</p></div>
                    <div><p className="text-xs text-slate-400">Obtenu</p><p className="text-sm font-bold text-green-700">{line.obtained}</p></div>
                    <div><p className="text-xs text-slate-400">Pertes</p><p className={`text-sm font-bold ${line.lost > 0 ? 'text-red-600' : 'text-slate-400'}`}>{line.lost}</p></div>
                  </div>
                  {(line.obtained + line.lost) > 0 && (
                    <div className="mt-2 h-1.5 bg-slate-200 rounded-full overflow-hidden flex">
                      <div className="bg-green-500 h-full" style={{ width: `${pct(line.obtained, line.obtained + line.lost)}%` }} />
                      <div className="bg-red-400 h-full" style={{ width: `${pct(line.lost, line.obtained + line.lost)}%` }} />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Matières premières & coût */}
      <div>
        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
          <FlaskConical className="w-3.5 h-3.5 text-orange-500" /> Matières premières consommées
        </p>

        {loadingMov ? (
          <div className="flex items-center justify-center py-4">
            <div className="w-5 h-5 border-2 border-orange-400 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : hasMaterialBreakdown ? (
          <>
            {/* Detailed cost breakdown table */}
            <div className="rounded-xl border border-orange-100 overflow-hidden">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-orange-50 text-slate-500">
                    <th className="text-left px-3 py-2 font-semibold">Matière</th>
                    <th className="text-center px-3 py-2 font-semibold">Qté</th>
                    <th className="text-center px-3 py-2 font-semibold">Unité</th>
                    <th className="text-right px-3 py-2 font-semibold">Coût unit.</th>
                    <th className="text-right px-3 py-2 font-semibold">Sous-total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-orange-50">
                  {reportMaterials.map(m => (
                    <tr key={m.id} className="bg-white hover:bg-orange-50/50 transition-colors">
                      <td className="px-3 py-2.5 font-medium text-slate-800">{m.material_name}</td>
                      <td className="px-3 py-2.5 text-center text-slate-600 font-semibold">{unitsToPacks(m.quantity_used, (m as { products?: Product }).products)}</td>
                      <td className="px-3 py-2.5 text-center text-slate-400">{m.unit}</td>
                      <td className="px-3 py-2.5 text-right text-slate-500">
                        {m.unit_cost > 0 ? m.unit_cost.toLocaleString('fr-FR') : <span className="text-slate-300">—</span>}
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-orange-700">
                        {m.line_total > 0 ? m.line_total.toLocaleString('fr-FR') : <span className="text-slate-300">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {totalCost > 0 && (
                  <tfoot>
                    <tr className="bg-orange-50 border-t border-orange-200">
                      <td colSpan={4} className="px-3 py-2.5 font-semibold text-slate-700 text-right">Coût total matières</td>
                      <td className="px-3 py-2.5 text-right font-bold text-orange-800">{totalCost.toLocaleString('fr-FR')} FCFA</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Coût de revient highlight */}
            {(coutUnite !== null || laborLines.length > 0 || electricityLines.length > 0 || waterLines.length > 0 || report.labor_cost || report.electricity_cost || report.water_cost) && (
              <div className="mt-3 space-y-1.5">

                {/* Labor lines table */}
                {laborLines.length > 0 && (
                  <div className="rounded-xl border border-blue-100 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-blue-50 text-slate-500">
                          <th className="text-left px-3 py-2 font-semibold">Type M.O.</th>
                          <th className="text-center px-3 py-2 font-semibold">Pers.</th>
                          <th className="text-center px-3 py-2 font-semibold">Heures</th>
                          <th className="text-right px-3 py-2 font-semibold">Taux/h</th>
                          <th className="text-right px-3 py-2 font-semibold">Sous-total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-blue-50">
                        {laborLines.map(l => (
                          <tr key={l.id} className="bg-white hover:bg-blue-50/50 transition-colors">
                            <td className="px-3 py-2.5 font-medium text-slate-800">{l.labor_type}</td>
                            <td className="px-3 py-2.5 text-center text-slate-600 font-semibold">{l.nb_people}</td>
                            <td className="px-3 py-2.5 text-center text-slate-600">{l.nb_hours}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{l.hourly_rate.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-blue-700">{l.line_total.toLocaleString('fr-FR')}</td>
                          </tr>
                        ))}
                      </tbody>
                      {totalLaborCost > 0 && (
                        <tfoot>
                          <tr className="bg-blue-50 border-t border-blue-200">
                            <td colSpan={4} className="px-3 py-2.5 font-semibold text-slate-700 text-right">Total main d'œuvre</td>
                            <td className="px-3 py-2.5 text-right font-bold text-blue-800">{totalLaborCost.toLocaleString('fr-FR')} FCFA</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                )}

                {/* Flat fallback for older reports with only labor_cost */}
                {laborLines.length === 0 && (report.labor_cost ?? 0) > 0 && (
                  <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-2.5 text-xs">
                    <span className="text-slate-600 font-medium">Main d'œuvre</span>
                    <span className="font-semibold text-slate-700">{(report.labor_cost!).toLocaleString('fr-FR')} FCFA</span>
                  </div>
                )}

                {/* Electricity lines table */}
                {electricityLines.length > 0 ? (
                  <div className="rounded-xl border border-yellow-100 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-yellow-50 text-slate-500">
                          <th className="text-left px-3 py-2 font-semibold">Période</th>
                          <th className="text-center px-3 py-2 font-semibold">Heure</th>
                          <th className="text-right px-3 py-2 font-semibold">Idx départ</th>
                          <th className="text-right px-3 py-2 font-semibold">Idx fin</th>
                          <th className="text-right px-3 py-2 font-semibold">kWh</th>
                          <th className="text-right px-3 py-2 font-semibold">Prix/kWh</th>
                          <th className="text-right px-3 py-2 font-semibold">Sous-total</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-yellow-50">
                        {electricityLines.map(el => (
                          <tr key={el.id} className="bg-white hover:bg-yellow-50/50 transition-colors">
                            <td className="px-3 py-2.5 font-medium text-slate-800">{el.periode || '—'}</td>
                            <td className="px-3 py-2.5 text-center text-slate-500">{el.heure || '—'}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{el.index_depart.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{el.index_fin.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-yellow-700">{el.kwh_consomme.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{el.prix_kwh.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-yellow-800">{el.line_total.toLocaleString('fr-FR')}</td>
                          </tr>
                        ))}
                      </tbody>
                      {totalElecCost > 0 && (
                        <tfoot>
                          <tr className="bg-yellow-50 border-t border-yellow-200">
                            <td colSpan={6} className="px-3 py-2.5 font-semibold text-slate-700 text-right">Total électricité</td>
                            <td className="px-3 py-2.5 text-right font-bold text-yellow-900">{totalElecCost.toLocaleString('fr-FR')} FCFA</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                ) : (report.electricity_cost ?? 0) > 0 ? (
                  <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-2.5 text-xs">
                    <span className="text-slate-600 font-medium">Électricité</span>
                    <span className="font-semibold text-slate-700">{(report.electricity_cost!).toLocaleString('fr-FR')} FCFA</span>
                  </div>
                ) : null}
                {/* Water lines table */}
                {waterLines.length > 0 ? (
                  <div className="rounded-xl border border-cyan-100 overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-cyan-50 text-slate-500">
                          <th className="text-right px-3 py-2 font-semibold">Index départ (m³)</th>
                          <th className="text-right px-3 py-2 font-semibold">Index fin (m³)</th>
                          <th className="text-right px-3 py-2 font-semibold">Volume (m³)</th>
                          <th className="text-right px-3 py-2 font-semibold">Prix/m³</th>
                          <th className="text-right px-3 py-2 font-semibold">Montant</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-cyan-50">
                        {waterLines.map(w => (
                          <tr key={w.id} className="bg-white hover:bg-cyan-50/50 transition-colors">
                            <td className="px-3 py-2.5 text-right text-slate-500">{w.index_depart.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{w.index_fin.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-cyan-700">{w.volume_consomme.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right text-slate-500">{w.prix_m3.toLocaleString('fr-FR')}</td>
                            <td className="px-3 py-2.5 text-right font-semibold text-cyan-800">{w.line_total.toLocaleString('fr-FR')}</td>
                          </tr>
                        ))}
                      </tbody>
                      {totalWaterCost > 0 && (
                        <tfoot>
                          <tr className="bg-cyan-50 border-t border-cyan-200">
                            <td colSpan={4} className="px-3 py-2.5 font-semibold text-slate-700 text-right">Total eau</td>
                            <td className="px-3 py-2.5 text-right font-bold text-cyan-900">{totalWaterCost.toLocaleString('fr-FR')} FCFA</td>
                          </tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                ) : (report.water_cost ?? 0) > 0 ? (
                  <div className="flex items-center justify-between bg-slate-50 rounded-xl px-4 py-2.5 text-xs">
                    <span className="text-slate-600 font-medium">Eau</span>
                    <span className="font-semibold text-slate-700">{(report.water_cost!).toLocaleString('fr-FR')} FCFA</span>
                  </div>
                ) : null}
                {coutUnite !== null && (
                  <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                      <DollarSign className="w-4 h-4 text-teal-600" />
                      <div>
                        <p className="text-xs font-semibold text-teal-800">Coût direct de production</p>
                        <p className="text-xs text-teal-500 mt-0.5">
                          {totalDirectCost.toLocaleString('fr-FR')} FCFA ÷ {report.quantity_produced} unités produites
                        </p>
                      </div>
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className="text-2xl font-bold text-teal-700 leading-tight">{coutUnite.toLocaleString('fr-FR')}</p>
                      <p className="text-xs font-semibold text-teal-600">FCFA / unité</p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        ) : movements.length === 0 ? (
          <p className="text-xs text-slate-400 italic">
            {report.materials_consumed ? 'Aucun mouvement enregistré' : 'Consommation non enregistrée'}
          </p>
        ) : (
          // Fallback: older reports without cost breakdown — show stock movements only
          <div className="space-y-1.5">
            {movements.map(m => (
              <div key={m.id} className="flex items-center justify-between bg-orange-50 rounded-xl px-4 py-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <FlaskConical className="w-3.5 h-3.5 text-orange-500 flex-shrink-0" />
                  <span className="text-sm font-medium text-slate-800 truncate">{m.products?.name ?? '—'}</span>
                  {m.products?.volume && <span className="text-xs text-slate-400 flex-shrink-0">{m.products.volume}</span>}
                </div>
                <span className="text-sm font-bold text-orange-700 flex-shrink-0 ml-4">-{unitsToPacks(m.quantity, m.products)}</span>
              </div>
            ))}
            {coutUnite !== null && (
              <div className="mt-2 bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-teal-600" />
                  <p className="text-xs font-semibold text-teal-800">Coût direct de production</p>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold text-teal-700">{coutUnite.toLocaleString('fr-FR')}</p>
                  <p className="text-xs text-teal-500">FCFA / unité</p>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {report.notes && (
        <p className="text-xs text-slate-500 italic bg-slate-50 rounded-xl px-3 py-2">{report.notes}</p>
      )}
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export default function ProductionReports({ canReport, userId }: { canReport: boolean; userId: string }) {
  const [reports, setReports] = useState<ProductionReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const fetchReports = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('production_reports')
      .select(`*, production_report_products(*), production_report_materials(*), production_report_labor_lines(*), production_report_electricity_lines(*), production_report_water_lines(*), production_orders(
        id, reference, title, quantity_planned,
        production_order_products(*, products(*)),
        production_order_materials(*, products(*))
      )`)
      .order('reported_at', { ascending: false });
    if (data) setReports(data as ProductionReport[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchReports(); }, [fetchReports]);

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce rapport ?')) return;
    await supabase.from('production_reports').delete().eq('id', id);
    setReports(prev => prev.filter(r => r.id !== id));
  };

  const totalProduced  = reports.reduce((s, r) => s + r.quantity_produced, 0);
  const totalRejected  = reports.reduce((s, r) => s + r.quantity_rejected, 0);
  const qualiteGlobal  = pct(totalProduced, totalProduced + totalRejected);
  const totalDurMin    = reports.reduce((s, r) => s + (durationMinutes(r.started_at, r.ended_at) ?? 0), 0);
  const totalCostAll   = reports.reduce((s, r) => s + (r.total_material_cost ?? 0) + (r.labor_cost ?? 0) + (r.electricity_cost ?? 0) + (r.water_cost ?? 0), 0);
  const avgCoutBouteille = totalProduced > 0 && totalCostAll > 0
    ? Math.round(totalCostAll / totalProduced) : null;

  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {[
          { label: 'Rapports',      value: reports.length,     sub: null,        color: 'text-slate-800',  bg: 'bg-slate-50', icon: BarChart3 },
          { label: 'Total produit', value: totalProduced,      sub: 'u.',        color: 'text-green-700',  bg: 'bg-green-50', icon: TrendingUp },
          { label: 'Total pertes',  value: totalRejected,      sub: 'u.',        color: 'text-red-700',    bg: 'bg-red-50',   icon: TrendingDown },
          { label: 'Taux qualité',  value: `${qualiteGlobal}%`, sub: 'global',   color: qualiteGlobal >= 90 ? 'text-green-700' : qualiteGlobal >= 70 ? 'text-amber-700' : 'text-red-700', bg: 'bg-slate-50', icon: Target },
        ].map(({ label, value, sub, color, bg, icon: Icon }) => (
          <div key={label} className={`rounded-xl border border-slate-200 p-4 ${bg}`}>
            <div className="flex items-center gap-2 mb-1"><Icon className={`w-3.5 h-3.5 ${color}`} /><p className="text-xs text-slate-500">{label}</p></div>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
            {sub && <p className="text-xs text-slate-400">{sub}</p>}
          </div>
        ))}
      </div>

      {/* Cost & time summary bar */}
      {(totalDurMin > 0 || avgCoutBouteille !== null) && (
        <div className="flex flex-wrap gap-3 mb-6">
          {totalDurMin > 0 && (
            <div className="flex items-center gap-2 bg-blue-50 border border-blue-100 rounded-xl px-4 py-2.5 flex-1 min-w-0">
              <Timer className="w-4 h-4 text-blue-500 flex-shrink-0" />
              <p className="text-sm text-blue-700">
                Temps cumulé : <span className="font-bold">{formatDuration(totalDurMin)}</span>
              </p>
            </div>
          )}
          {avgCoutBouteille !== null && (
            <div className="flex items-center gap-2 bg-teal-50 border border-teal-100 rounded-xl px-4 py-2.5 flex-1 min-w-0">
              <DollarSign className="w-4 h-4 text-teal-600 flex-shrink-0" />
              <div>
                <p className="text-sm text-teal-700">
                  Coût de revient moyen : <span className="font-bold">{avgCoutBouteille.toLocaleString('fr-FR')} FCFA/u.</span>
                </p>
                <p className="text-xs text-teal-500">
                  Coût total matières : {totalCostAll.toLocaleString('fr-FR')} FCFA
                </p>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end mb-4">
        {canReport && (
          <button onClick={() => setShowForm(true)}
            className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Nouveau rapport
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : reports.length === 0 ? (
        <div className="text-center py-20">
          <BarChart3 className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun rapport de production</p>
        </div>
      ) : (
        <div className="space-y-3">
          {reports.map(r => {
            const es = ENTRY_LABELS[r.stock_entry_status] ?? ENTRY_LABELS.pending;
            const order = r.production_orders;
            const totalInput    = r.quantity_produced + r.quantity_rejected;
            const tauxQualite   = pct(r.quantity_produced, totalInput);
            const tauxPerte     = pct(r.quantity_rejected, totalInput);
            const tauxRendement = order?.quantity_planned ? pct(r.quantity_produced, order.quantity_planned) : null;
            const durMin        = durationMinutes(r.started_at, r.ended_at);
            const cadence       = durMin && durMin > 0 && r.quantity_produced > 0
              ? Math.round((r.quantity_produced / durMin) * 60) : null;
            const isExpanded = expandedId === r.id;

            return (
              <div key={r.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5">
                  <div className="flex items-start justify-between gap-4 mb-4">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs text-orange-700 bg-orange-50 px-2 py-0.5 rounded">{order?.reference ?? '-'}</span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${es.bg} ${es.color}`}>{es.label}</span>
                        {durMin !== null && (
                          <span className="text-xs font-medium text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Timer className="w-3 h-3" /> {formatDuration(durMin)}
                          </span>
                        )}
                        {r.materials_consumed && (
                          <span className="text-xs font-medium text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <Zap className="w-3 h-3" /> Matières consommées
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-semibold text-slate-800 mt-1">{order?.title}</p>
                      <p className="text-xs text-slate-400 mt-0.5">
                        {new Date(r.reported_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
                        {r.started_at && (
                          <span className="ml-2 text-slate-300">
                            · {new Date(r.started_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                            {r.ended_at && ` → ${new Date(r.ended_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`}
                          </span>
                        )}
                      </p>
                    </div>
                    {canReport && (
                      <button onClick={() => handleDelete(r.id)}
                        className="p-1.5 text-slate-300 hover:text-red-500 rounded-lg transition-colors flex-shrink-0">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
                    <div className="bg-green-50 rounded-xl p-3 text-center">
                      <p className="text-xs text-slate-500 mb-0.5">Produit</p>
                      <p className="text-xl font-bold text-green-700">{unitsToPacks(r.quantity_produced, (r as { production_report_products?: { products?: Product }[] }).production_report_products?.[0]?.products)}</p>
                      <p className="text-xs text-slate-400">unités</p>
                    </div>
                    <div className="bg-red-50 rounded-xl p-3 text-center">
                      <p className="text-xs text-slate-500 mb-0.5">Pertes</p>
                      <p className="text-xl font-bold text-red-600">{unitsToPacks(r.quantity_rejected, (r as { production_report_products?: { products?: Product }[] }).production_report_products?.[0]?.products)}</p>
                      <p className="text-xs text-red-400">{tauxPerte}%</p>
                    </div>
                    <div className={`rounded-xl p-3 text-center ${tauxQualite >= 95 ? 'bg-green-50' : tauxQualite >= 80 ? 'bg-amber-50' : 'bg-red-50'}`}>
                      <p className="text-xs text-slate-500 mb-0.5">Taux qualité</p>
                      <p className={`text-xl font-bold ${tauxQualite >= 95 ? 'text-green-700' : tauxQualite >= 80 ? 'text-amber-700' : 'text-red-600'}`}>{tauxQualite}%</p>
                      <p className="text-xs text-slate-400">bons/total</p>
                    </div>
                    {cadence !== null ? (
                      <div className="bg-blue-50 rounded-xl p-3 text-center">
                        <p className="text-xs text-slate-500 mb-0.5">Cadence</p>
                        <p className="text-xl font-bold text-blue-700">{cadence}</p>
                        <p className="text-xs text-slate-400">u/heure</p>
                      </div>
                    ) : tauxRendement !== null ? (
                      <div className={`rounded-xl p-3 text-center ${tauxRendement >= 100 ? 'bg-green-50' : tauxRendement >= 70 ? 'bg-blue-50' : 'bg-slate-50'}`}>
                        <p className="text-xs text-slate-500 mb-0.5">Rendement</p>
                        <p className={`text-xl font-bold ${tauxRendement >= 100 ? 'text-green-700' : tauxRendement >= 70 ? 'text-blue-700' : 'text-slate-700'}`}>{tauxRendement}%</p>
                        <p className="text-xs text-slate-400">vs plan</p>
                      </div>
                    ) : (
                      <div className="bg-slate-50 rounded-xl p-3 text-center">
                        <p className="text-xs text-slate-500 mb-0.5">Rendement</p>
                        <p className="text-xl font-bold text-slate-400">—</p>
                      </div>
                    )}
                    <div className="bg-amber-50 rounded-xl p-3 text-center">
                      <p className="text-xs text-slate-500 mb-0.5">Coût/unité</p>
                      {r.quantity_produced > 0 && ((r.total_material_cost ?? 0) + (r.labor_cost ?? 0) + (r.electricity_cost ?? 0) + (r.water_cost ?? 0)) > 0 ? (
                        <>
                          <p className="text-lg font-bold text-amber-700 leading-tight">
                            {Math.round(((r.total_material_cost ?? 0) + (r.labor_cost ?? 0) + (r.electricity_cost ?? 0) + (r.water_cost ?? 0)) / r.quantity_produced).toLocaleString('fr-FR')}
                          </p>
                          <p className="text-xs text-amber-600">FCFA</p>
                        </>
                      ) : (
                        <p className="text-xl font-bold text-slate-300">—</p>
                      )}
                    </div>
                  </div>

                  {totalInput > 0 && (
                    <div className="mb-4">
                      <div className="flex justify-between text-xs text-slate-500 mb-1">
                        <span>Répartition production</span>
                        <span>{unitsToPacks(r.quantity_produced, (r as { production_report_products?: { products?: Product }[] }).production_report_products?.[0]?.products)} bons · {unitsToPacks(r.quantity_rejected, (r as { production_report_products?: { products?: Product }[] }).production_report_products?.[0]?.products)} rejetés</span>
                      </div>
                      <div className="h-2 rounded-full overflow-hidden flex bg-slate-100">
                        <div className="bg-green-500 h-full transition-all" style={{ width: `${tauxQualite}%` }} />
                        <div className="bg-red-400 h-full transition-all" style={{ width: `${tauxPerte}%` }} />
                      </div>
                    </div>
                  )}

                  <button
                    onClick={() => setExpandedId(isExpanded ? null : r.id)}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 py-2 rounded-xl transition-colors"
                  >
                    {isExpanded ? <><ChevronUp className="w-3.5 h-3.5" /> Masquer le détail</> : <><ChevronDown className="w-3.5 h-3.5" /> Voir arrêts, matières & produits obtenus</>}
                  </button>
                </div>

                {isExpanded && (
                  <div className="px-5 pb-5">
                    <ReportDetailPanel report={r} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <ReportFormModal userId={userId}
          onSave={() => { setShowForm(false); fetchReports(); }}
          onClose={() => setShowForm(false)} />
      )}
    </>
  );
}

// ─── Report form ──────────────────────────────────────────────────────────────

interface MaterialLine {
  product_id: string | null;
  product_name: string;
  unit: string;
  quantity: number;
  unit_cost: number;
  available: number;
}

interface LaborLine {
  labor_type: string;
  hourly_rate: number;
  nb_people: number;
  nb_hours: number;
}

interface ElectricityLine {
  periode: string;
  heure: string;
  index_depart: number;
  index_fin: number;
  prix_kwh: number;
}

interface WaterLine {
  index_depart: number;
  index_fin: number;
  prix_m3: number;
}

interface ProductLine {
  product_id: string | null;
  product_name: string;
  volume: string;
  planned: number;
  quantity_produced: number;
  quantity_rejected: number;
  bottles_per_pack: number | null;
  packs_produced: number;
  remaining_bottles: number;
}

interface StopLine {
  stop_type_id: string | null;
  stop_type_name: string;
  stop_category: string;
  stop_color: string;
  started_at: string;
  ended_at: string;
  notes: string;
}

function emptyStop(): StopLine {
  const now = new Date();
  return {
    stop_type_id: null, stop_type_name: '', stop_category: 'autre', stop_color: '#64748b',
    started_at: toLocalDatetimeInput(now), ended_at: toLocalDatetimeInput(now), notes: '',
  };
}

function ReportFormModal({ userId, onSave, onClose }: {
  userId: string; onSave: () => void; onClose: () => void;
}) {
  const now = new Date();
  const hourAgo = new Date(now.getTime() - 3600000);

  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [stopTypes, setStopTypes] = useState<StopType[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
  const [productLines, setProductLines] = useState<ProductLine[]>([]);
  const [materialLines, setMaterialLines] = useState<MaterialLine[]>([]);
  const [stopLines, setStopLines] = useState<StopLine[]>([]);
  const [startedAt, setStartedAt] = useState(toLocalDatetimeInput(hourAgo));
  const [endedAt, setEndedAt] = useState(toLocalDatetimeInput(now));
  const [notes, setNotes] = useState('');
  const [laborLines, setLaborLines] = useState<LaborLine[]>([]);
  const [electricityLines, setElectricityLines] = useState<ElectricityLine[]>([]);
  const [electricityPeriodSettings, setElectricityPeriodSettings] = useState<{ name: string; prix_kwh: number; color: string }[]>([]);
  const [waterLines, setWaterLines] = useState<WaterLine[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('production_orders')
      .select(`id, reference, title, quantity_planned,
        production_order_products(*, products(*)),
        production_order_materials(*, products(*))`)
      .in('status', ['draft', 'in_progress']).order('created_at', { ascending: false })
      .then(({ data }) => setOrders((data ?? []) as ProductionOrder[]));

    supabase.from('stop_types').select('*').order('category').order('name')
      .then(({ data }) => setStopTypes((data ?? []) as StopType[]));

    supabase.from('products').select('*')
      .neq('category', 'produit_fini').order('name')
      .then(({ data }) => setCatalogProducts((data ?? []) as Product[]));

    supabase.from('electricity_period_settings').select('name, prix_kwh, color').order('position').order('created_at')
      .then(({ data }) => setElectricityPeriodSettings((data ?? []) as { name: string; prix_kwh: number; color: string }[]));
  }, []);

  useEffect(() => {
    const o = orders.find(o => o.id === selectedOrderId) ?? null;
    setSelectedOrder(o);
    setProductLines(o
      ? (o.production_order_products ?? []).map(p => ({
          product_id: p.product_id ?? null, product_name: p.product_name,
          volume: p.volume, planned: p.quantity_planned,
          quantity_produced: 0, quantity_rejected: 0,
          bottles_per_pack: p.products?.bottles_per_pack ?? null,
          packs_produced: 0, remaining_bottles: 0,
        }))
      : []);
    // Pre-fill material lines from OF definition
    const ofMats = (o?.production_order_materials ?? []);
    if (ofMats.length) {
      const pids = ofMats.filter(m => m.product_id).map(m => m.product_id!);
      (pids.length
        ? supabase.from('stock').select('product_id, quantity').in('product_id', pids)
        : Promise.resolve({ data: [] })
      ).then(({ data: stocks }) => {
        const stockMap: Record<string, number> = {};
        (stocks ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });
        setMaterialLines(ofMats.map(m => ({
          product_id: m.product_id ?? null,
          product_name: m.material_name,
          unit: m.unit,
          quantity: m.quantity_needed,
          unit_cost: m.products?.unit_cost ?? 0,
          available: m.product_id ? (stockMap[m.product_id] ?? 0) : 0,
        })));
      });
    } else {
      setMaterialLines([]);
    }
  }, [selectedOrderId, orders]);

  const totalProduced = productLines.reduce((s, l) => s + (l.quantity_produced || 0), 0);
  const totalRejected = productLines.reduce((s, l) => s + (l.quantity_rejected || 0), 0);
  const totalInput    = totalProduced + totalRejected;
  const tauxQualite   = pct(totalProduced, totalInput);
  const totalStopMin  = stopLines.reduce((s, st) => s + (durationMinutes(st.started_at || null, st.ended_at || null) ?? 0), 0);
  const durBrutMin    = durationMinutes(startedAt || null, endedAt || null);
  const durUtileMin   = durBrutMin !== null ? Math.max(0, durBrutMin - totalStopMin) : null;
  const cadence       = durUtileMin && durUtileMin > 0 && totalProduced > 0
    ? Math.round((totalProduced / durUtileMin) * 60) : null;
  const totalMatCost  = materialLines.reduce((s, m) => s + (m.quantity || 0) * (m.unit_cost || 0), 0);
  const laborCostNum  = laborLines.reduce((s, l) => s + l.hourly_rate * l.nb_people * l.nb_hours, 0);
  const electricityCostNum = electricityLines.reduce((s, el) => s + Math.max(0, el.index_fin - el.index_depart) * el.prix_kwh, 0);
  const waterCostNum = waterLines.reduce((s, w) => s + Math.max(0, w.index_fin - w.index_depart) * w.prix_m3, 0);
  const totalDirectCost = totalMatCost + laborCostNum + electricityCostNum + waterCostNum;
  const coutParBouteille = totalProduced > 0 && totalDirectCost > 0
    ? Math.round(totalDirectCost / totalProduced) : null;

  const updateLine = (idx: number, field: 'quantity_produced' | 'quantity_rejected', value: number) =>
    setProductLines(prev => prev.map((l, i) => i === idx ? { ...l, [field]: value } : l));

  const updatePackInfo = (idx: number, field: 'packs_produced' | 'remaining_bottles', value: number) =>
    setProductLines(prev => prev.map((l, i) => {
      if (i !== idx) return l;
      const packs = field === 'packs_produced' ? value : l.packs_produced;
      const remaining = field === 'remaining_bottles' ? value : l.remaining_bottles;
      const bpp = l.bottles_per_pack ?? 0;
      return { ...l, [field]: value, quantity_produced: packs * bpp + remaining };
    }));

  const updateMaterial = (idx: number, patch: Partial<MaterialLine>) =>
    setMaterialLines(prev => prev.map((m, i) => i === idx ? { ...m, ...patch } : m));

  const updateLaborLine = (idx: number, patch: Partial<LaborLine>) =>
    setLaborLines(prev => prev.map((l, i) => i === idx ? { ...l, ...patch } : l));

  const updateElectricityLine = (idx: number, patch: Partial<ElectricityLine>) =>
    setElectricityLines(prev => prev.map((el, i) => i === idx ? { ...el, ...patch } : el));

  const updateWaterLine = (idx: number, patch: Partial<WaterLine>) =>
    setWaterLines(prev => prev.map((w, i) => i === idx ? { ...w, ...patch } : w));

  const selectMaterialProduct = (idx: number, productId: string) => {
    const p = catalogProducts.find(cp => cp.id === productId);
    if (!p) return;
    supabase.from('stock').select('quantity').eq('product_id', productId).maybeSingle()
      .then(({ data }) => updateMaterial(idx, {
        product_id: p.id, product_name: p.name, unit: p.volume || 'u.',
        unit_cost: p.unit_cost ?? 0,
        available: (data as { quantity: number } | null)?.quantity ?? 0,
      }));
  };

  const updateStop = (idx: number, patch: Partial<StopLine>) =>
    setStopLines(prev => prev.map((s, i) => i === idx ? { ...s, ...patch } : s));

  const selectStopType = (idx: number, typeId: string) => {
    const t = stopTypes.find(st => st.id === typeId);
    if (t) updateStop(idx, { stop_type_id: t.id, stop_type_name: t.name, stop_category: t.category, stop_color: t.color });
    else updateStop(idx, { stop_type_id: null });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOrderId || !selectedOrder) { setError('Sélectionnez un ordre de fabrication'); return; }
    if (totalProduced === 0 && totalRejected === 0) { setError('Saisissez au moins une quantité produite ou rejetée'); return; }
    if (startedAt && endedAt && new Date(endedAt) <= new Date(startedAt)) { setError("L'heure de fin doit être après l'heure de début"); return; }
    for (const st of stopLines) {
      if (!st.stop_type_id) { setError("Sélectionnez un type pour chaque arrêt"); return; }
      if (!st.started_at || !st.ended_at) { setError("Renseignez les heures de chaque arrêt"); return; }
      if (new Date(st.ended_at) <= new Date(st.started_at)) { setError(`L'heure de fin d'un arrêt est invalide`); return; }
    }
    const activeMats = materialLines.filter(m => m.quantity > 0);
    for (const m of activeMats) {
      if (!m.product_id) { setError("Sélectionnez un produit pour chaque matière première saisie"); return; }
    }
    setSaving(true); setError(null);

    const { data: reportData, error: rErr } = await supabase.from('production_reports').insert({
      user_id: userId, order_id: selectedOrderId,
      quantity_produced: totalProduced, quantity_rejected: totalRejected,
      notes: notes || null, stock_entry_status: 'pending',
      started_at: startedAt ? new Date(startedAt).toISOString() : null,
      ended_at:   endedAt   ? new Date(endedAt).toISOString()   : null,
      labor_cost:       laborCostNum       > 0 ? laborCostNum       : null,
      electricity_cost: electricityCostNum > 0 ? electricityCostNum : null,
      water_cost:       waterCostNum       > 0 ? waterCostNum       : null,
    }).select().single();

    if (rErr || !reportData) { setError(rErr?.message ?? 'Erreur'); setSaving(false); return; }
    const reportId = (reportData as ProductionReport).id;

    // Per-product lines
    const prodRows = productLines.filter(l => l.quantity_produced > 0 || l.quantity_rejected > 0)
      .map(l => ({
        report_id: reportId, product_id: l.product_id, product_name: l.product_name, volume: l.volume,
        quantity_produced: l.quantity_produced, quantity_rejected: l.quantity_rejected,
        packs_produced: l.bottles_per_pack ? l.packs_produced : null,
        remaining_bottles: l.bottles_per_pack ? l.remaining_bottles : null,
      }));
    if (prodRows.length) await supabase.from('production_report_products').insert(prodRows);

    // Labor lines
    const activeLabor = laborLines.filter(l => l.labor_type && l.hourly_rate > 0 && l.nb_hours > 0 && l.nb_people > 0);
    if (activeLabor.length) {
      await supabase.from('production_report_labor_lines').insert(
        activeLabor.map(l => ({ report_id: reportId, user_id: userId, labor_type: l.labor_type, hourly_rate: l.hourly_rate, nb_people: l.nb_people, nb_hours: l.nb_hours }))
      );
    }

    // Electricity lines
    const activeElec = electricityLines.filter(el => el.index_fin > el.index_depart && el.prix_kwh > 0);
    if (activeElec.length) {
      await supabase.from('production_report_electricity_lines').insert(
        activeElec.map(el => ({ report_id: reportId, user_id: userId, periode: el.periode, heure: el.heure, index_depart: el.index_depart, index_fin: el.index_fin, prix_kwh: el.prix_kwh }))
      );
    }

    // Water lines
    const activeWater = waterLines.filter(w => w.index_fin > w.index_depart && w.prix_m3 > 0);
    if (activeWater.length) {
      await supabase.from('production_report_water_lines').insert(
        activeWater.map(w => ({ report_id: reportId, user_id: userId, index_depart: w.index_depart, index_fin: w.index_fin, prix_m3: w.prix_m3 }))
      );
    }

    // Stop lines
    if (stopLines.length) {
      await supabase.from('production_stops').insert(stopLines.map(st => ({
        report_id: reportId,
        stop_type_id: st.stop_type_id,
        stop_type_name: st.stop_type_name,
        stop_category: st.stop_category,
        stop_color: st.stop_color,
        started_at: new Date(st.started_at).toISOString(),
        ended_at: new Date(st.ended_at).toISOString(),
        notes: st.notes || null,
      })));
    }

    // Consume materials (from editable list)
    if (activeMats.length) {
      const { data: currentStocks } = await supabase.from('stock').select('product_id, quantity')
        .in('product_id', activeMats.map(m => m.product_id!));
      const stockMap: Record<string, number> = {};
      (currentStocks ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });
      for (const m of activeMats) {
        const newQty = Math.max(0, (stockMap[m.product_id!] ?? 0) - m.quantity);
        await supabase.from('stock').upsert(
          { user_id: userId, product_id: m.product_id, quantity: newQty, updated_at: new Date().toISOString() },
          { onConflict: 'product_id' }
        );
        await supabase.from('stock_movements').insert({
          user_id: userId, product_id: m.product_id, type: 'exit', quantity: m.quantity,
          reason: `Production ${selectedOrder.reference}`,
          production_order_id: selectedOrderId, production_report_id: reportId,
        });
      }

      // Save detailed cost breakdown per material line
      await supabase.from('production_report_materials').insert(
        activeMats.map(m => ({
          report_id: reportId,
          user_id: userId,
          product_id: m.product_id,
          material_name: m.product_name,
          unit: m.unit,
          quantity_used: m.quantity,
          unit_cost: m.unit_cost,
        }))
      );

      await supabase.from('production_reports').update({
        materials_consumed: true,
        total_material_cost: totalMatCost > 0 ? totalMatCost : null,
      }).eq('id', reportId);
    }

    onSave();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-orange-600" /> Nouveau rapport de production
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-5">

          {/* OF */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Ordre de fabrication *</label>
            <select value={selectedOrderId} onChange={e => setSelectedOrderId(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white">
              <option value="">Sélectionner un OF...</option>
              {orders.map(o => <option key={o.id} value={o.id}>{o.reference} — {o.title}</option>)}
            </select>
          </div>

          {/* Temps de production */}
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Timer className="w-3.5 h-3.5 text-blue-500" />
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Temps de production</p>
              {durBrutMin !== null && (
                <span className="ml-auto text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                  brut: {formatDuration(durBrutMin)}
                  {totalStopMin > 0 && <span className="text-red-500 ml-1">· -{formatDuration(totalStopMin)} arrêts</span>}
                  {durUtileMin !== null && <span className="text-indigo-600 ml-1">· utile: {formatDuration(durUtileMin)}</span>}
                  {cadence !== null && <span className="text-teal-600 ml-1">· {cadence} u/h</span>}
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-500 mb-1">Heure de début</label>
                <input type="datetime-local" value={startedAt} onChange={e => setStartedAt(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">Heure de fin</label>
                <input type="datetime-local" value={endedAt} onChange={e => setEndedAt(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
              </div>
            </div>
          </div>

          {/* Arrêts */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <StopCircle className="w-3.5 h-3.5 text-red-500" /> Arrêts de production
                {stopLines.length > 0 && <span className="text-red-500">({stopLines.length})</span>}
              </p>
              <button type="button"
                onClick={() => setStopLines(prev => [...prev, emptyStop()])}
                className="flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1 rounded-lg transition-colors">
                <Plus className="w-3 h-3" /> Ajouter un arrêt
              </button>
            </div>

            {stopLines.length === 0 ? (
              <div className="text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-400">Aucun arrêt enregistré pour cette session</p>
              </div>
            ) : (
              <div className="space-y-2">
                {stopLines.map((st, i) => {
                  const dur = durationMinutes(st.started_at || null, st.ended_at || null);
                  return (
                    <div key={i} className="bg-red-50 border border-red-100 rounded-xl p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          {st.stop_color && <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: st.stop_color }} />}
                          <select
                            value={st.stop_type_id ?? ''}
                            onChange={e => selectStopType(i, e.target.value)}
                            className="flex-1 min-w-0 px-2 py-1.5 border border-red-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-red-300">
                            <option value="">Choisir un type d'arrêt...</option>
                            {stopTypes.map(t => (
                              <option key={t.id} value={t.id}>{t.name}</option>
                            ))}
                          </select>
                          {dur !== null && dur > 0 && (
                            <span className="text-xs font-semibold text-red-600 bg-red-100 px-2 py-0.5 rounded-full flex-shrink-0">
                              {formatDuration(dur)}
                            </span>
                          )}
                        </div>
                        <button type="button" onClick={() => setStopLines(prev => prev.filter((_, idx) => idx !== i))}
                          className="p-1 text-red-300 hover:text-red-600 rounded transition-colors flex-shrink-0">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs text-slate-400 mb-0.5">Début arrêt</label>
                          <input type="datetime-local" value={st.started_at}
                            onChange={e => updateStop(i, { started_at: e.target.value })}
                            className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-300" />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-0.5">Fin arrêt</label>
                          <input type="datetime-local" value={st.ended_at}
                            onChange={e => updateStop(i, { ended_at: e.target.value })}
                            className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-300" />
                        </div>
                      </div>
                      <input type="text" placeholder="Observation (optionnel)" value={st.notes}
                        onChange={e => updateStop(i, { notes: e.target.value })}
                        className="w-full px-2 py-1.5 border border-red-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-red-300 bg-white" />
                    </div>
                  );
                })}
              </div>
            )}

            {stopTypes.length === 0 && (
              <p className="text-xs text-amber-600 bg-amber-50 rounded-lg px-3 py-2 mt-2">
                Aucun type d'arrêt configuré. Rendez-vous dans l'onglet Paramètres pour en créer.
              </p>
            )}
          </div>

          {/* Products */}
          {productLines.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5 mb-2">
                <Box className="w-3.5 h-3.5 text-green-600" /> Produits réalisés
              </p>
              <div className="space-y-2">
                {productLines.map((line, i) => (
                  <div key={i} className="bg-slate-50 rounded-xl px-4 py-3">
                    <div className="flex items-center gap-2 mb-2.5">
                      <span className="text-sm font-medium text-slate-800 flex-1 truncate">{line.product_name}</span>
                      {line.volume && <span className="text-xs text-slate-400 flex-shrink-0">{line.volume}</span>}
                      {line.bottles_per_pack && (
                        <span className="text-xs text-blue-600 bg-blue-50 px-2 py-0.5 rounded-full flex-shrink-0">{line.bottles_per_pack} btl/pack</span>
                      )}
                      <span className="text-xs text-slate-400 bg-slate-200 px-2 py-0.5 rounded-full flex-shrink-0">plan: {line.planned}</span>
                    </div>

                    {line.bottles_per_pack ? (
                      /* Pack mode: enter packs + remaining bottles */
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-3">
                          <div>
                            <label className="block text-xs text-blue-700 font-medium mb-1">Packs obtenus</label>
                            <input type="number" min={0} value={line.packs_produced}
                              onChange={e => updatePackInfo(i, 'packs_produced', Math.max(0, Number(e.target.value)))}
                              className="w-full px-3 py-2 border border-blue-200 bg-blue-50 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-400 font-semibold text-blue-800" />
                          </div>
                          <div>
                            <label className="block text-xs text-blue-600 font-medium mb-1">Bouteilles restantes</label>
                            <input type="number" min={0} max={line.bottles_per_pack - 1} value={line.remaining_bottles}
                              onChange={e => updatePackInfo(i, 'remaining_bottles', Math.max(0, Number(e.target.value)))}
                              className="w-full px-3 py-2 border border-blue-200 bg-blue-50 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-blue-400 font-semibold text-blue-700" />
                          </div>
                        </div>
                        {(line.packs_produced > 0 || line.remaining_bottles > 0) && (
                          <div className="bg-blue-100 rounded-lg px-3 py-2 flex items-center justify-between text-xs">
                            <span className="text-blue-700">
                              {line.packs_produced} pack{line.packs_produced !== 1 ? 's' : ''} × {line.bottles_per_pack} + {line.remaining_bottles} restantes
                            </span>
                            <span className="font-bold text-blue-900">= {line.quantity_produced} bouteilles</span>
                          </div>
                        )}
                        <div>
                          <label className="block text-xs text-red-600 font-medium mb-1">Qté rejetée</label>
                          <input type="number" min={0} value={line.quantity_rejected}
                            onChange={e => updateLine(i, 'quantity_rejected', Math.max(0, Number(e.target.value)))}
                            className="w-full px-3 py-2 border border-red-200 bg-red-50 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-red-400 font-semibold text-red-700" />
                        </div>
                      </div>
                    ) : (
                      /* Classic mode: direct quantity input */
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-green-700 font-medium mb-1">Qté produite</label>
                          <input type="number" min={0} value={line.quantity_produced}
                            onChange={e => updateLine(i, 'quantity_produced', Math.max(0, Number(e.target.value)))}
                            className="w-full px-3 py-2 border border-green-200 bg-green-50 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-green-400 font-semibold text-green-800" />
                        </div>
                        <div>
                          <label className="block text-xs text-red-600 font-medium mb-1">Qté rejetée</label>
                          <input type="number" min={0} value={line.quantity_rejected}
                            onChange={e => updateLine(i, 'quantity_rejected', Math.max(0, Number(e.target.value)))}
                            className="w-full px-3 py-2 border border-red-200 bg-red-50 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-red-400 font-semibold text-red-700" />
                        </div>
                      </div>
                    )}

                    {(line.quantity_produced + line.quantity_rejected) > 0 && (
                      <div className="mt-2">
                        <div className="h-1.5 bg-slate-200 rounded-full overflow-hidden flex">
                          <div className="bg-green-500 h-full" style={{ width: `${pct(line.quantity_produced, line.quantity_produced + line.quantity_rejected)}%` }} />
                          <div className="bg-red-400 h-full" style={{ width: `${pct(line.quantity_rejected, line.quantity_produced + line.quantity_rejected)}%` }} />
                        </div>
                        <p className="text-xs text-slate-400 mt-0.5 text-right">
                          qualité {pct(line.quantity_produced, line.quantity_produced + line.quantity_rejected)}%
                        </p>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Global KPI */}
          {totalInput > 0 && (
            <div className="grid grid-cols-3 gap-2">
              <div className="bg-green-50 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500">Total produit</p>
                <p className="text-lg font-bold text-green-700">{totalProduced}</p>
              </div>
              <div className="bg-red-50 rounded-xl p-3 text-center">
                <p className="text-xs text-slate-500">Total rejeté</p>
                <p className="text-lg font-bold text-red-600">{totalRejected}</p>
              </div>
              <div className={`rounded-xl p-3 text-center ${tauxQualite >= 95 ? 'bg-green-50' : tauxQualite >= 80 ? 'bg-amber-50' : 'bg-red-50'}`}>
                <p className="text-xs text-slate-500">Taux qualité</p>
                <p className={`text-lg font-bold ${tauxQualite >= 95 ? 'text-green-700' : tauxQualite >= 80 ? 'text-amber-700' : 'text-red-600'}`}>{tauxQualite}%</p>
              </div>
            </div>
          )}

          {/* Materials consumed — editable */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-orange-500" /> Matières premières consommées
              </p>
              <button type="button"
                onClick={() => setMaterialLines(prev => [...prev, { product_id: null, product_name: '', unit: 'u.', quantity: 0, unit_cost: 0, available: 0 }])}
                className="flex items-center gap-1 text-xs font-medium text-orange-600 hover:text-orange-700 bg-orange-50 hover:bg-orange-100 px-2.5 py-1 rounded-lg transition-colors">
                <Plus className="w-3 h-3" /> Ajouter
              </button>
            </div>
            {materialLines.length === 0 ? (
              <div className="text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                <p className="text-xs text-slate-400">Aucune matière saisie — cliquez "Ajouter" pour enregistrer une consommation</p>
              </div>
            ) : (
              <div className="space-y-2">
                {materialLines.map((mat, i) => (
                  <div key={i} className="flex items-center gap-2 bg-orange-50 rounded-xl px-3 py-2.5">
                    <FlaskConical className="w-3.5 h-3.5 text-orange-400 flex-shrink-0" />
                    <select
                      value={mat.product_id ?? ''}
                      onChange={e => selectMaterialProduct(i, e.target.value)}
                      className="flex-1 min-w-0 px-2 py-1 border border-orange-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-orange-300">
                      <option value="">Sélectionner une matière...</option>
                      {catalogProducts.map(p => (
                        <option key={p.id} value={p.id}>{p.name}{p.volume ? ` — ${p.volume}` : ''}</option>
                      ))}
                    </select>
                    <input
                      type="number" min={0} step={0.01}
                      value={mat.quantity}
                      onChange={e => updateMaterial(i, { quantity: Math.max(0, Number(e.target.value)) })}
                      className="w-16 px-2 py-1 border border-orange-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-orange-300 font-semibold" />
                    <span className="text-xs text-slate-500 flex-shrink-0">{mat.unit}</span>
                    {mat.product_id && (
                      <span className={`text-xs flex-shrink-0 ${mat.available < mat.quantity ? 'text-red-500' : 'text-green-600'}`}>
                        {mat.available < mat.quantity
                          ? <><AlertTriangle className="w-3 h-3 inline" /> {unitsToPacks(mat.available, null)}</>
                          : <><CheckCircle2 className="w-3 h-3 inline" /> {unitsToPacks(mat.available, null)}</>
                        }
                      </span>
                    )}
                    <button type="button" onClick={() => setMaterialLines(prev => prev.filter((_, idx) => idx !== i))}
                      className="p-1 text-orange-300 hover:text-red-500 rounded transition-colors flex-shrink-0">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Charges directes */}
          <div>
            <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5 mb-3">
              <DollarSign className="w-3.5 h-3.5 text-teal-600" /> Charges directes de production
            </p>

            {/* Main d'œuvre — dynamic lines */}
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs font-medium text-blue-700">Main d'œuvre</p>
                <button type="button"
                  onClick={() => setLaborLines(prev => [...prev, {
                    labor_type: '', hourly_rate: 0, nb_people: 1,
                    nb_hours: durUtileMin ? Math.round((durUtileMin / 60) * 10) / 10 : 0,
                  }])}
                  className="flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1 rounded-lg transition-colors">
                  <Plus className="w-3 h-3" /> Ajouter un type
                </button>
              </div>

              {laborLines.length === 0 ? (
                <div className="text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs text-slate-400">Aucune main d'œuvre saisie</p>
                </div>
              ) : (
                <div className="rounded-xl border border-blue-100 overflow-hidden">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-blue-50 text-slate-500">
                        <th className="text-left px-2 py-2 font-semibold">Type</th>
                        <th className="text-center px-2 py-2 font-semibold">Pers.</th>
                        <th className="text-center px-2 py-2 font-semibold">Heures</th>
                        <th className="text-right px-2 py-2 font-semibold">Taux/h</th>
                        <th className="text-right px-2 py-2 font-semibold">Sous-total</th>
                        <th className="w-6" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-blue-50">
                      {laborLines.map((l, i) => {
                        const lineTotal = l.hourly_rate * l.nb_people * l.nb_hours;
                        return (
                          <tr key={i} className="bg-white">
                            <td className="px-2 py-1.5">
                              <input type="text"
                                value={l.labor_type}
                                onChange={e => updateLaborLine(i, { labor_type: e.target.value })}
                                placeholder="Ex : Opérateur"
                                className="w-full px-2 py-1 border border-blue-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-blue-300 min-w-0" />
                            </td>
                            <td className="px-2 py-1.5">
                              <input type="number" min={1} step={1}
                                value={l.nb_people}
                                onChange={e => updateLaborLine(i, { nb_people: Math.max(1, Number(e.target.value)) })}
                                className="w-14 px-1 py-1 border border-blue-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-blue-300 font-semibold" />
                            </td>
                            <td className="px-2 py-1.5">
                              <input type="number" min={0} step={0.5}
                                value={l.nb_hours}
                                onChange={e => updateLaborLine(i, { nb_hours: Math.max(0, Number(e.target.value)) })}
                                className="w-16 px-1 py-1 border border-blue-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-blue-300" />
                            </td>
                            <td className="px-2 py-1.5">
                              <input type="number" min={0} step={100}
                                value={l.hourly_rate}
                                onChange={e => updateLaborLine(i, { hourly_rate: Math.max(0, Number(e.target.value)) })}
                                className="w-20 px-1 py-1 border border-blue-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-blue-300" />
                            </td>
                            <td className="px-2 py-1.5 text-right font-semibold text-blue-700 whitespace-nowrap">
                              {lineTotal > 0 ? lineTotal.toLocaleString('fr-FR') : '—'}
                            </td>
                            <td className="pr-2 py-1.5">
                              <button type="button"
                                onClick={() => setLaborLines(prev => prev.filter((_, idx) => idx !== i))}
                                className="p-1 text-blue-200 hover:text-red-500 rounded transition-colors">
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                    {laborCostNum > 0 && (
                      <tfoot>
                        <tr className="bg-blue-50 border-t border-blue-200">
                          <td colSpan={4} className="px-2 py-2 font-semibold text-slate-700 text-right">Total M.O.</td>
                          <td className="px-2 py-2 text-right font-bold text-blue-800">{laborCostNum.toLocaleString('fr-FR')} FCFA</td>
                          <td />
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              )}
            </div>

            {/* Électricité — index lines */}
            <div className="mb-3">
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs font-medium text-yellow-700">Électricité</p>
                <button type="button"
                  onClick={() => {
                    const first = electricityPeriodSettings[0];
                    setElectricityLines(prev => [...prev, {
                      periode: first?.name ?? '', heure: '',
                      index_depart: 0, index_fin: 0,
                      prix_kwh: first?.prix_kwh ?? 0,
                    }]);
                  }}
                  className="flex items-center gap-1 text-xs font-medium text-yellow-600 hover:text-yellow-700 bg-yellow-50 hover:bg-yellow-100 px-2.5 py-1 rounded-lg transition-colors">
                  <Plus className="w-3 h-3" /> Ajouter une période
                </button>
              </div>

              {electricityLines.length === 0 ? (
                <div className="text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs text-slate-400">Aucune période d'électricité saisie</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {electricityLines.map((el, i) => {
                    const kwh = Math.max(0, el.index_fin - el.index_depart);
                    const lineTotal = kwh * el.prix_kwh;
                    return (
                      <div key={i} className="bg-yellow-50 border border-yellow-200 rounded-xl p-3 space-y-2">
                        {/* Row 1: Période + Heure + delete */}
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Période</label>
                            <select
                              value={el.periode}
                              onChange={e => {
                                const name = e.target.value;
                                const preset = electricityPeriodSettings.find(p => p.name === name);
                                updateElectricityLine(i, { periode: name, prix_kwh: preset?.prix_kwh ?? el.prix_kwh });
                              }}
                              className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-yellow-300">
                              <option value="">Choisir...</option>
                              {electricityPeriodSettings.map(p => (
                                <option key={p.name} value={p.name}>{p.name}</option>
                              ))}
                              <option value="Heures de pointe">Heures de pointe</option>
                              <option value="Heures pleines">Heures pleines</option>
                              <option value="Heures creuses">Heures creuses</option>
                              <option value="Autre">Autre</option>
                            </select>
                          </div>
                          <div className="w-24">
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Heure</label>
                            <input type="time"
                              value={el.heure}
                              onChange={e => updateElectricityLine(i, { heure: e.target.value })}
                              className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-yellow-300" />
                          </div>
                          <button type="button"
                            onClick={() => setElectricityLines(prev => prev.filter((_, idx) => idx !== i))}
                            className="mt-4 p-1.5 text-yellow-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        {/* Row 2: index départ, index fin, kWh (computed) */}
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Index départ (kWh)</label>
                            <input type="number" min={0} step={0.01}
                              value={el.index_depart}
                              onChange={e => updateElectricityLine(i, { index_depart: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-yellow-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Index fin (kWh)</label>
                            <input type="number" min={0} step={0.01}
                              value={el.index_fin}
                              onChange={e => updateElectricityLine(i, { index_fin: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-yellow-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-yellow-700 mb-0.5">kWh consommé</label>
                            <div className="w-full px-2 py-1.5 border border-yellow-100 rounded-lg text-xs text-right bg-yellow-100 font-semibold text-yellow-800">
                              {kwh > 0 ? kwh.toLocaleString('fr-FR') : '—'}
                            </div>
                          </div>
                        </div>
                        {/* Row 3: Prix kWh + Total */}
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Prix / kWh (FCFA)</label>
                            <input type="number" min={0} step={0.0001}
                              value={el.prix_kwh}
                              onChange={e => updateElectricityLine(i, { prix_kwh: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-yellow-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-yellow-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-yellow-700 mb-0.5">Montant (FCFA)</label>
                            <div className={`w-full px-2 py-1.5 border rounded-lg text-xs text-right font-bold ${lineTotal > 0 ? 'bg-yellow-200 border-yellow-300 text-yellow-900' : 'bg-yellow-100 border-yellow-100 text-yellow-400'}`}>
                              {lineTotal > 0 ? lineTotal.toLocaleString('fr-FR') : '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {electricityCostNum > 0 && (
                    <div className="flex items-center justify-between bg-yellow-100 rounded-xl px-3 py-2">
                      <span className="text-xs font-semibold text-yellow-800">Total électricité</span>
                      <span className="text-sm font-bold text-yellow-900">{electricityCostNum.toLocaleString('fr-FR')} FCFA</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Eau — index lines */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <p className="text-xs font-medium text-cyan-700">Eau</p>
                <button type="button"
                  onClick={() => setWaterLines(prev => [...prev, { index_depart: 0, index_fin: 0, prix_m3: 0 }])}
                  className="flex items-center gap-1 text-xs font-medium text-cyan-600 hover:text-cyan-700 bg-cyan-50 hover:bg-cyan-100 px-2.5 py-1 rounded-lg transition-colors">
                  <Plus className="w-3 h-3" /> Ajouter un relevé
                </button>
              </div>

              {waterLines.length === 0 ? (
                <div className="text-center py-3 bg-slate-50 rounded-xl border border-dashed border-slate-200">
                  <p className="text-xs text-slate-400">Aucun relevé d'eau saisi</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {waterLines.map((w, i) => {
                    const vol = Math.max(0, w.index_fin - w.index_depart);
                    const lineTotal = vol * w.prix_m3;
                    return (
                      <div key={i} className="bg-cyan-50 border border-cyan-200 rounded-xl p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-medium text-cyan-700">Relevé compteur eau {waterLines.length > 1 ? `#${i + 1}` : ''}</span>
                          <button type="button"
                            onClick={() => setWaterLines(prev => prev.filter((_, idx) => idx !== i))}
                            className="p-1 text-cyan-200 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-2">
                          <div>
                            <label className="block text-[10px] text-cyan-700 mb-0.5">Index départ (m³)</label>
                            <input type="number" min={0} step={0.001}
                              value={w.index_depart}
                              onChange={e => updateWaterLine(i, { index_depart: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-cyan-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-cyan-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-cyan-700 mb-0.5">Index fin (m³)</label>
                            <input type="number" min={0} step={0.001}
                              value={w.index_fin}
                              onChange={e => updateWaterLine(i, { index_fin: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-cyan-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-cyan-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-cyan-700 mb-0.5">Volume (m³)</label>
                            <div className={`w-full px-2 py-1.5 border rounded-lg text-xs text-right font-semibold ${vol > 0 ? 'bg-cyan-100 border-cyan-200 text-cyan-800' : 'bg-cyan-50 border-cyan-100 text-cyan-300'}`}>
                              {vol > 0 ? vol.toLocaleString('fr-FR') : '—'}
                            </div>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[10px] text-cyan-700 mb-0.5">Prix / m³ (FCFA)</label>
                            <input type="number" min={0} step={1}
                              value={w.prix_m3}
                              onChange={e => updateWaterLine(i, { prix_m3: Math.max(0, Number(e.target.value)) })}
                              className="w-full px-2 py-1.5 border border-cyan-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-cyan-300" />
                          </div>
                          <div>
                            <label className="block text-[10px] text-cyan-700 mb-0.5">Montant (FCFA)</label>
                            <div className={`w-full px-2 py-1.5 border rounded-lg text-xs text-right font-bold ${lineTotal > 0 ? 'bg-cyan-200 border-cyan-300 text-cyan-900' : 'bg-cyan-100 border-cyan-100 text-cyan-300'}`}>
                              {lineTotal > 0 ? lineTotal.toLocaleString('fr-FR') : '—'}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  {waterCostNum > 0 && (
                    <div className="flex items-center justify-between bg-cyan-100 rounded-xl px-3 py-2">
                      <span className="text-xs font-semibold text-cyan-800">Total eau</span>
                      <span className="text-sm font-bold text-cyan-900">{waterCostNum.toLocaleString('fr-FR')} FCFA</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Cost summary */}
          {totalDirectCost > 0 && (
            <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3 space-y-2">
              <div className="flex items-center gap-2 mb-1">
                <DollarSign className="w-4 h-4 text-teal-600 flex-shrink-0" />
                <p className="text-xs font-semibold text-teal-800">Récapitulatif du coût direct</p>
              </div>
              <div className="space-y-1 text-xs">
                {totalMatCost > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span className="flex items-center gap-1"><FlaskConical className="w-3 h-3 text-orange-400" /> Matières premières</span>
                    <span className="font-medium">{totalMatCost.toLocaleString('fr-FR')} FCFA</span>
                  </div>
                )}
                {laborCostNum > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Main d'œuvre ({laborLines.filter(l => l.labor_type).map(l => l.labor_type).join(', ') || 'total'})</span>
                    <span className="font-medium">{laborCostNum.toLocaleString('fr-FR')} FCFA</span>
                  </div>
                )}
                {electricityCostNum > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Électricité ({electricityLines.reduce((s, el) => s + Math.max(0, el.index_fin - el.index_depart), 0).toLocaleString('fr-FR')} kWh)</span>
                    <span className="font-medium">{electricityCostNum.toLocaleString('fr-FR')} FCFA</span>
                  </div>
                )}
                {waterCostNum > 0 && (
                  <div className="flex justify-between text-slate-600">
                    <span>Eau ({waterLines.reduce((s, w) => s + Math.max(0, w.index_fin - w.index_depart), 0).toLocaleString('fr-FR')} m³)</span>
                    <span className="font-medium">{waterCostNum.toLocaleString('fr-FR')} FCFA</span>
                  </div>
                )}
              </div>
              <div className="border-t border-teal-200 pt-2 flex items-center justify-between">
                <span className="text-xs font-semibold text-teal-800">Coût total direct</span>
                <span className="text-sm font-bold text-teal-800">{totalDirectCost.toLocaleString('fr-FR')} FCFA</span>
              </div>
              {coutParBouteille !== null && (
                <div className="bg-teal-100 rounded-lg px-3 py-2 flex items-center justify-between">
                  <span className="text-xs font-semibold text-teal-700">Coût de revient estimé</span>
                  <span className="text-base font-bold text-teal-800">{coutParBouteille.toLocaleString('fr-FR')} FCFA / u.</span>
                </div>
              )}
            </div>
          )}

          {selectedOrderId && (
            <div className="bg-blue-50 border border-blue-100 rounded-xl p-3 flex items-start gap-2">
              <Clock className="w-4 h-4 text-blue-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-blue-700">
                Une entrée en stock des produits finis sera générée et devra être validée par le gestionnaire.
              </p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
          </div>

          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}
        </form>

        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50">
            {saving ? 'Enregistrement...' : 'Enregistrer le rapport'}
          </button>
          <button type="button" onClick={onClose}
            className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
