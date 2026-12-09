import React, { useState } from 'react';
import { CheckCircle2, PauseCircle, Plus } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { ProductionOrder, ProductionStatus } from '../types';
import {
  clampStr,
  formatDateFr,
  formatFcfa,
  formatNumber,
  PRODUCTION_STATUS_META,
  todayIso,
} from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  KpiRow,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

const ELECTRICITY_TARIFFS = [
  { periode: 'Heures pleines', plage: '07:30 — 19:30', prixKwh: 95 },
  { periode: 'Heures de pointe', plage: '19:30 — 23:00', prixKwh: 135 },
  { periode: 'Heures creuses', plage: '23:00 — 07:30', prixKwh: 72 },
];

export function ProductionPage() {
  const { productionOrders, productionStops, products, createEntity, updateEntity, notify } = useErp();
  const [ofModal, setOfModal] = useState(false);
  const [stopModal, setStopModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<ProductionOrder | null>(null);
  const [saving, setSaving] = useState(false);

  const finishedProducts = products.filter((p) => p.category === 'produit_fini');

  const [ofForm, setOfForm] = useState({
    title: '',
    productId: '',
    quantityPlanned: '15000',
    plannedStart: todayIso(),
    plannedEnd: todayIso(),
    notes: '',
  });

  const [reportForm, setReportForm] = useState({
    quantityProduced: '0',
    quantityRejected: '0',
    status: 'in_progress' as ProductionStatus,
    materialCost: '0',
    laborCost: '0',
    electricityCost: '0',
    waterCost: '0',
  });

  const [stopForm, setStopForm] = useState({
    orderRef: '',
    stopType: 'Coupure électrique CIE',
    category: 'organisationnel' as 'panne' | 'changement' | 'organisationnel',
    durationMinutes: '30',
    notes: '',
  });

  const totalProduced = productionOrders.reduce((s, o) => s + o.quantityProduced, 0);
  const totalRejected = productionOrders.reduce((s, o) => s + (o.quantityRejected || 0), 0);
  const totalProdCost = productionOrders.reduce(
    (s, o) => s + (o.materialCost || 0) + (o.laborCost || 0) + (o.electricityCost || 0) + (o.waterCost || 0),
    0
  );
  const totalStopMinutes = productionStops.reduce((s, st) => s + st.durationMinutes, 0);

  const handleCreateOf = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === ofForm.productId) || finishedProducts[0];
    setSaving(true);
    try {
      const seq = String(productionOrders.length + 1).padStart(3, '0');
      const reference = `OF-${new Date().getFullYear()}-${seq}`;
      await createEntity('production_orders', {
        reference,
        title: clampStr(ofForm.title, 160),
        productId: prod?.id || '',
        productName: prod?.name || 'Bouteille PET',
        volume: prod?.volume || '',
        quantityPlanned: Math.max(1, Number(ofForm.quantityPlanned) || 1000),
        quantityProduced: 0,
        quantityRejected: 0,
        status: 'planned',
        plannedStart: ofForm.plannedStart,
        plannedEnd: ofForm.plannedEnd,
        materialCost: 0,
        laborCost: 0,
        electricityCost: 0,
        waterCost: 0,
        stockValidated: false,
        notes: clampStr(ofForm.notes, 600),
      });
      notify(`Ordre de fabrication ${reference} créé.`, 'success');
      setOfModal(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création OF.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const openReport = (of: ProductionOrder) => {
    setReportTarget(of);
    setReportForm({
      quantityProduced: String(of.quantityProduced),
      quantityRejected: String(of.quantityRejected || 0),
      status: of.status,
      materialCost: String(of.materialCost || 0),
      laborCost: String(of.laborCost || 0),
      electricityCost: String(of.electricityCost || 0),
      waterCost: String(of.waterCost || 0),
    });
  };

  const handleSaveReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    setSaving(true);
    try {
      await updateEntity('production_orders', reportTarget.id, {
        quantityProduced: Math.max(0, Number(reportForm.quantityProduced) || 0),
        quantityRejected: Math.max(0, Number(reportForm.quantityRejected) || 0),
        status: reportForm.status,
        materialCost: Math.max(0, Number(reportForm.materialCost) || 0),
        laborCost: Math.max(0, Number(reportForm.laborCost) || 0),
        electricityCost: Math.max(0, Number(reportForm.electricityCost) || 0),
        waterCost: Math.max(0, Number(reportForm.waterCost) || 0),
      });
      notify(`Rapport de production ${reportTarget.reference} mis à jour.`, 'success');
      setReportTarget(null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur rapport production.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const validateStockEntry = async (of: ProductionOrder) => {
    if (of.stockValidated || !of.productId || of.quantityProduced <= 0) return;
    const prod = products.find((p) => p.id === of.productId);
    if (!prod) return;
    try {
      await updateEntity('products', prod.id, { stockQuantity: prod.stockQuantity + of.quantityProduced });
      await createEntity('stock_movements', {
        productId: prod.id,
        productName: `${prod.name} ${prod.volume || ''}`.trim(),
        type: 'entry',
        quantity: of.quantityProduced,
        reason: `Validation production ${of.reference}`,
        reference: `BE-${of.reference}`,
      });
      await updateEntity('production_orders', of.id, { stockValidated: true, status: 'completed' });
      notify(`+${formatNumber(of.quantityProduced)} unités entrées en stock pour ${of.reference}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur validation stock.', 'error');
    }
  };

  const handleLogStop = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEntity('production_stops', {
        orderRef: clampStr(stopForm.orderRef, 60),
        stopType: clampStr(stopForm.stopType, 100),
        category: stopForm.category,
        durationMinutes: Math.max(1, Number(stopForm.durationMinutes) || 15),
        notes: clampStr(stopForm.notes, 400),
      });
      notify('Arrêt machine enregistré.', 'info');
      setStopModal(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement arrêt.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Production & Soufflage"
        subtitle="Ordres de fabrication (OF), coûts de revient (matières, main d'œuvre, CIE/SODECI) et suivi des arrêts"
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setStopForm({
                  orderRef: productionOrders[0]?.reference || '',
                  stopType: 'Coupure électrique CIE',
                  category: 'organisationnel',
                  durationMinutes: '30',
                  notes: '',
                });
                setStopModal(true);
              }}
              className={BTN_SECONDARY}
            >
              <PauseCircle className="w-4 h-4" />
              Déclarer un arrêt
            </button>
            <button
              type="button"
              onClick={() => {
                setOfForm({
                  title: '',
                  productId: finishedProducts[0]?.id || '',
                  quantityPlanned: '15000',
                  plannedStart: todayIso(),
                  plannedEnd: todayIso(),
                  notes: '',
                });
                setOfModal(true);
              }}
              className={BTN_PRIMARY}
            >
              <Plus className="w-4 h-4" />
              Nouvel ordre (OF)
            </button>
          </>
        }
      />

      <KpiRow
        items={[
          { label: 'Unités produites', value: formatNumber(totalProduced), tone: 'positive' },
          {
            label: 'Rebuts déclarés',
            value: formatNumber(totalRejected),
            note: totalProduced > 0 ? `Taux rebut ${((totalRejected / totalProduced) * 100).toFixed(2)}%` : '0%',
            tone: totalRejected > 0 ? 'warning' : 'default',
          },
          { label: 'Coût total production', value: formatFcfa(totalProdCost) },
          {
            label: "Temps d'arrêt cumulé",
            value: `${totalStopMinutes} min`,
            note: `${productionStops.length} événement(s)`,
            tone: totalStopMinutes > 60 ? 'warning' : 'default',
          },
        ]}
      />

      {productionOrders.length === 0 ? (
        <EmptyState
          title="Aucun ordre de fabrication"
          description="Planifiez un lot de soufflage pour suivre les rendements, rebuts et coûts d'énergie."
        />
      ) : (
        <div className="space-y-4 mb-6">
          {productionOrders.map((of) => {
            const pct = Math.min(100, Math.round((of.quantityProduced / Math.max(1, of.quantityPlanned)) * 100));
            const totalCost =
              (of.materialCost || 0) + (of.laborCost || 0) + (of.electricityCost || 0) + (of.waterCost || 0);
            const st = PRODUCTION_STATUS_META[of.status];
            return (
              <div key={of.id} className="bg-white border border-slate-200 rounded-xl p-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-mono font-semibold text-slate-900">{of.reference}</span>
                      <span>·</span>
                      <span className={`font-semibold ${st.color}`}>{st.label}</span>
                      <span>·</span>
                      <span>
                        {of.productName} {of.volume || ''}
                      </span>
                      <span>·</span>
                      <span>
                        Du {formatDateFr(of.plannedStart)} au {formatDateFr(of.plannedEnd)}
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold text-slate-900">{of.title}</h3>
                    <p className="text-xs text-slate-500">
                      Coût global : <span className="font-mono font-medium text-slate-800">{formatFcfa(totalCost)}</span>
                      {' · '}Matières {formatFcfa(of.materialCost)} · MO {formatFcfa(of.laborCost)} · Électricité{' '}
                      {formatFcfa(of.electricityCost)} · Eau {formatFcfa(of.waterCost)}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    <button type="button" onClick={() => openReport(of)} className={BTN_SECONDARY}>
                      Saisir rapport
                    </button>
                    {!of.stockValidated && of.quantityProduced > 0 && of.productId && (
                      <button type="button" onClick={() => void validateStockEntry(of)} className={BTN_PRIMARY}>
                        <CheckCircle2 className="w-4 h-4" />
                        Entrer en stock
                      </button>
                    )}
                    {of.stockValidated && (
                      <span className="text-xs font-medium text-emerald-700 px-2">Stock validé</span>
                    )}
                  </div>
                </div>

                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-slate-600 mb-1">
                    <span className="font-mono tabular-nums">
                      {formatNumber(of.quantityProduced)} / {formatNumber(of.quantityPlanned)} unités ({pct}%) · Rebuts :{' '}
                      {formatNumber(of.quantityRejected || 0)}
                    </span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className="h-full bg-sky-600 rounded-full" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">Journal des arrêts machines</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {productionStops.map((st) => (
              <div key={st.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-slate-900">{st.stopType}</p>
                  <p className="text-xs text-slate-500">
                    {st.orderRef || 'Atelier'} · {st.category} · {st.notes || '—'}
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold text-amber-700 tabular-nums shrink-0">
                  {st.durationMinutes} min
                </span>
              </div>
            ))}
            {productionStops.length === 0 && (
              <p className="p-6 text-sm text-slate-500 text-center">Aucun arrêt déclaré.</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">Grille tarifaire électricité CIE</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {ELECTRICITY_TARIFFS.map((t) => (
              <div key={t.periode} className="px-5 py-3.5 flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-900">{t.periode}</p>
                  <p className="text-xs text-slate-500 font-mono">{t.plage}</p>
                </div>
                <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                  {t.prixKwh} FCFA / kWh
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Modal open={ofModal} onClose={() => setOfModal(false)} title="Nouvel ordre de fabrication (OF)" maxWidth="max-w-lg">
        <form onSubmit={handleCreateOf} className="space-y-4">
          <Field label="Libellé du lot" required>
            <input type="text" required value={ofForm.title} onChange={(e) => setOfForm({ ...ofForm, title: e.target.value })} className={INPUT_CLS} placeholder="Soufflage Bouteilles 500ml — Lot Juin" />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Produit fini" required>
              <select value={ofForm.productId} onChange={(e) => setOfForm({ ...ofForm, productId: e.target.value })} className={INPUT_CLS}>
                {finishedProducts.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.volume || ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Quantité planifiée" required>
              <input type="number" min={1} required value={ofForm.quantityPlanned} onChange={(e) => setOfForm({ ...ofForm, quantityPlanned: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Début prévu">
              <input type="date" value={ofForm.plannedStart} onChange={(e) => setOfForm({ ...ofForm, plannedStart: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Fin prévue">
              <input type="date" value={ofForm.plannedEnd} onChange={(e) => setOfForm({ ...ofForm, plannedEnd: e.target.value })} className={INPUT_CLS} />
            </Field>
          </div>
          <Field label="Consignes atelier">
            <textarea rows={2} value={ofForm.notes} onChange={(e) => setOfForm({ ...ofForm, notes: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOfModal(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Création...' : "Créer l'OF"}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(reportTarget)} onClose={() => setReportTarget(null)} title={`Rapport de production · ${reportTarget?.reference || ''}`}>
        <form onSubmit={handleSaveReport} className="space-y-4">
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Quantité produite">
              <input type="number" min={0} value={reportForm.quantityProduced} onChange={(e) => setReportForm({ ...reportForm, quantityProduced: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Quantité rebuts">
              <input type="number" min={0} value={reportForm.quantityRejected} onChange={(e) => setReportForm({ ...reportForm, quantityRejected: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Statut OF">
              <select value={reportForm.status} onChange={(e) => setReportForm({ ...reportForm, status: e.target.value as ProductionStatus })} className={INPUT_CLS}>
                {Object.entries(PRODUCTION_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Coût matières premières (FCFA)">
              <input type="number" min={0} value={reportForm.materialCost} onChange={(e) => setReportForm({ ...reportForm, materialCost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Coût main d'œuvre (FCFA)">
              <input type="number" min={0} value={reportForm.laborCost} onChange={(e) => setReportForm({ ...reportForm, laborCost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Coût électricité CIE (FCFA)">
              <input type="number" min={0} value={reportForm.electricityCost} onChange={(e) => setReportForm({ ...reportForm, electricityCost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Coût eau SODECI (FCFA)">
              <input type="number" min={0} value={reportForm.waterCost} onChange={(e) => setReportForm({ ...reportForm, waterCost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setReportTarget(null)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer le rapport'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={stopModal} onClose={() => setStopModal(false)} title="Déclarer un arrêt de production" maxWidth="max-w-lg">
        <form onSubmit={handleLogStop} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Ordre de fabrication">
              <select value={stopForm.orderRef} onChange={(e) => setStopForm({ ...stopForm, orderRef: e.target.value })} className={INPUT_CLS}>
                <option value="">Atelier général</option>
                {productionOrders.map((o) => (
                  <option key={o.id} value={o.reference}>
                    {o.reference}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Durée (minutes)" required>
              <input type="number" min={1} required value={stopForm.durationMinutes} onChange={(e) => setStopForm({ ...stopForm, durationMinutes: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Motif d'arrêt" required>
              <input type="text" required value={stopForm.stopType} onChange={(e) => setStopForm({ ...stopForm, stopType: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Catégorie">
              <select value={stopForm.category} onChange={(e) => setStopForm({ ...stopForm, category: e.target.value as 'panne' | 'changement' | 'organisationnel' })} className={INPUT_CLS}>
                <option value="panne">Panne mécanique / électrique</option>
                <option value="changement">Changement de moule</option>
                <option value="organisationnel">Organisationnel / CIE</option>
              </select>
            </Field>
          </div>
          <Field label="Observations">
            <textarea rows={2} value={stopForm.notes} onChange={(e) => setStopForm({ ...stopForm, notes: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setStopModal(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
