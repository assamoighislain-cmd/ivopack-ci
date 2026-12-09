import React, { useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { DiscountCoupon, Vehicle } from '../types';
import { clampStr, formatDateFr, formatFcfa, formatNumber, todayIso } from '../utils/format';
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

export function VehiclesPage() {
  const { vehicles, fuelLogs, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Vehicle | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    registration: '',
    brand: '',
    model: '',
    year: '2023',
    fuelType: 'diesel' as Vehicle['fuelType'],
    currentMileage: '0',
    status: 'active' as Vehicle['status'],
    driverName: '',
    insuranceExpiry: todayIso(),
    technicalVisitExpiry: todayIso(),
    notes: '',
  });

  const openNew = () => {
    setEditing(null);
    setForm({
      registration: '',
      brand: '',
      model: '',
      year: '2023',
      fuelType: 'diesel',
      currentMileage: '0',
      status: 'active',
      driverName: '',
      insuranceExpiry: todayIso(),
      technicalVisitExpiry: todayIso(),
      notes: '',
    });
    setOpen(true);
  };

  const openEdit = (v: Vehicle) => {
    setEditing(v);
    setForm({
      registration: v.registration,
      brand: v.brand,
      model: v.model,
      year: String(v.year || 2023),
      fuelType: v.fuelType,
      currentMileage: String(v.currentMileage),
      status: v.status,
      driverName: v.driverName || '',
      insuranceExpiry: v.insuranceExpiry || todayIso(),
      technicalVisitExpiry: v.technicalVisitExpiry || todayIso(),
      notes: v.notes || '',
    });
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        registration: clampStr(form.registration, 40),
        brand: clampStr(form.brand, 60),
        model: clampStr(form.model, 80),
        year: Number(form.year) || 2023,
        fuelType: form.fuelType,
        currentMileage: Math.max(0, Number(form.currentMileage) || 0),
        status: form.status,
        driverName: clampStr(form.driverName, 120),
        insuranceExpiry: form.insuranceExpiry,
        technicalVisitExpiry: form.technicalVisitExpiry,
        notes: clampStr(form.notes, 400),
      };
      if (editing) {
        await updateEntity('vehicles', editing.id, payload);
        notify('Fiche véhicule mise à jour.', 'success');
      } else {
        await createEntity('vehicles', payload);
        notify('Véhicule ajouté à la flotte.', 'success');
      }
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Fiche Véhicule & Flotte"
        subtitle={`${vehicles.length} véhicules · Suivi kilométrique, assurance et visite technique`}
        actions={
          <button type="button" onClick={openNew} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            Ajouter un véhicule
          </button>
        }
      />

      {vehicles.length === 0 ? (
        <EmptyState
          title="Aucun véhicule"
          description="Ajoutez vos camions et fourgons de livraison pour suivre leurs échéances administratives et entretiens."
        />
      ) : (
        <div className="grid md:grid-cols-2 gap-5">
          {vehicles.map((v) => {
            const logs = fuelLogs.filter((l) => l.vehicleId === v.id);
            const totalSpent = logs.reduce((s, l) => s + l.amount, 0);
            return (
              <div key={v.id} className="bg-white border border-slate-200 rounded-xl p-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-mono text-xs font-semibold text-sky-700">{v.registration}</p>
                    <h3 className="font-display text-lg font-bold text-slate-900 mt-0.5">
                      {v.brand} {v.model} {v.year ? `(${v.year})` : ''}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Chauffeur : {v.driverName || 'Non assigné'} · {v.fuelType} ·{' '}
                      <span className={v.status === 'active' ? 'text-emerald-700 font-medium' : 'text-amber-700 font-medium'}>
                        {v.status === 'active' ? 'En service' : v.status === 'maintenance' ? 'En maintenance' : 'Inactif'}
                      </span>
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(v)}
                      className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                      title="Modifier"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void deleteEntity('vehicles', v.id).then(() => notify('Véhicule supprimé.', 'info'))
                      }
                      className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 grid grid-cols-3 gap-4 text-xs">
                  <div>
                    <p className="text-slate-500">Kilométrage</p>
                    <p className="font-mono text-sm font-semibold text-slate-900 mt-0.5 tabular-nums">
                      {formatNumber(v.currentMileage)} km
                    </p>
                  </div>
                  <div>
                    <p className="text-slate-500">Assurance exp.</p>
                    <p className="font-medium text-slate-800 mt-0.5">{formatDateFr(v.insuranceExpiry)}</p>
                  </div>
                  <div>
                    <p className="text-slate-500">Visite technique</p>
                    <p className="font-medium text-slate-800 mt-0.5">{formatDateFr(v.technicalVisitExpiry)}</p>
                  </div>
                </div>

                <p className="mt-4 text-xs text-slate-500">
                  Dépenses carburant & entretien enregistrées :{' '}
                  <span className="font-mono font-semibold text-slate-800">{formatFcfa(totalSpent)}</span>
                </p>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le véhicule' : 'Nouveau véhicule'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Immatriculation" required>
              <input type="text" required value={form.registration} onChange={(e) => setForm({ ...form, registration: e.target.value })} className={`${INPUT_CLS} font-mono uppercase`} placeholder="AA 4521 CI" />
            </Field>
            <Field label="Chauffeur attitré">
              <input type="text" value={form.driverName} onChange={(e) => setForm({ ...form, driverName: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Marque" required>
              <input type="text" required value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} className={INPUT_CLS} placeholder="Kia / Hyundai" />
            </Field>
            <Field label="Modèle" required>
              <input type="text" required value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} className={INPUT_CLS} placeholder="Bongo K2700" />
            </Field>
            <Field label="Carburant">
              <select value={form.fuelType} onChange={(e) => setForm({ ...form, fuelType: e.target.value as Vehicle['fuelType'] })} className={INPUT_CLS}>
                <option value="diesel">Gasoil (Diesel)</option>
                <option value="essence">Super (Essence)</option>
                <option value="hybride">Hybride</option>
              </select>
            </Field>
            <Field label="Kilométrage actuel (km)">
              <input type="number" min={0} value={form.currentMileage} onChange={(e) => setForm({ ...form, currentMileage: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Échéance assurance">
              <input type="date" value={form.insuranceExpiry} onChange={(e) => setForm({ ...form, insuranceExpiry: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Échéance visite technique">
              <input type="date" value={form.technicalVisitExpiry} onChange={(e) => setForm({ ...form, technicalVisitExpiry: e.target.value })} className={INPUT_CLS} />
            </Field>
          </div>
          <Field label="Observations">
            <textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function FuelTrackingPage() {
  const { vehicles, fuelLogs, createEntity, updateEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    vehicleId: '',
    logType: 'fuel' as 'fuel' | 'maintenance',
    date: todayIso(),
    liters: '60',
    amount: '',
    mileage: '',
    stationOrVendor: '',
    description: '',
  });

  const fuelOnly = fuelLogs.filter((l) => l.logType === 'fuel');
  const totalLiters = fuelOnly.reduce((s, l) => s + (l.liters || 0), 0);
  const totalFuelCost = fuelOnly.reduce((s, l) => s + l.amount, 0);
  const totalMaintCost = fuelLogs.filter((l) => l.logType === 'maintenance').reduce((s, l) => s + l.amount, 0);

  const chartData = vehicles.map((v) => ({
    name: v.registration,
    carburant: fuelLogs.filter((l) => l.vehicleId === v.id && l.logType === 'fuel').reduce((s, l) => s + l.amount, 0),
    entretien: fuelLogs.filter((l) => l.vehicleId === v.id && l.logType === 'maintenance').reduce((s, l) => s + l.amount, 0),
  }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const veh = vehicles.find((v) => v.id === form.vehicleId);
    if (!veh) {
      notify('Sélectionnez un véhicule.', 'info');
      return;
    }
    setSaving(true);
    try {
      const mileage = Math.max(0, Number(form.mileage) || veh.currentMileage);
      await createEntity('fuel_logs', {
        vehicleId: veh.id,
        vehicleReg: veh.registration,
        logType: form.logType,
        date: form.date,
        liters: form.logType === 'fuel' ? Math.max(0, Number(form.liters) || 0) : 0,
        amount: Math.max(0, Number(form.amount) || 0),
        mileage,
        stationOrVendor: clampStr(form.stationOrVendor, 120),
        description: clampStr(form.description, 300),
      });
      if (mileage > veh.currentMileage) {
        await updateEntity('vehicles', veh.id, { currentMileage: mileage });
      }
      notify('Relevé carburant / entretien enregistré.', 'success');
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur enregistrement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Suivi Carburant & Entretiens"
        subtitle="Contrôle des pleins gasoil/essence, kilométrages et coûts d'exploitation flotte"
        actions={
          <button
            type="button"
            onClick={() => {
              const first = vehicles[0];
              setForm({
                vehicleId: first?.id || '',
                logType: 'fuel',
                date: todayIso(),
                liters: '60',
                amount: '42900',
                mileage: String(first?.currentMileage || 0),
                stationOrVendor: 'TotalEnergies Yopougon',
                description: '',
              });
              setOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" />
            Enregistrer un plein
          </button>
        }
      />

      <KpiRow
        items={[
          { label: 'Volume carburant total', value: `${formatNumber(totalLiters)} L` },
          { label: 'Budget carburant', value: formatFcfa(totalFuelCost), tone: 'warning' },
          { label: 'Entretiens véhicules', value: formatFcfa(totalMaintCost) },
          {
            label: 'Prix moyen au litre',
            value: totalLiters > 0 ? formatFcfa(Math.round(totalFuelCost / totalLiters)) : '—',
          },
        ]}
      />

      {chartData.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl p-6 mb-6">
          <h3 className="font-display text-base font-semibold text-slate-900 mb-4">Dépenses flotte par véhicule (FCFA)</h3>
          <div className="h-56 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748b' }} axisLine={false} tickLine={false} />
                <Tooltip formatter={(v) => formatFcfa(Number(v))} />
                <Bar dataKey="carburant" name="Carburant" fill="#0284c7" radius={[4, 4, 0, 0]} maxBarSize={42} />
                <Bar dataKey="entretien" name="Entretien" fill="#d97706" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Véhicule</th>
                <th className="px-5 py-3">Type & Station / Garage</th>
                <th className="px-5 py-3 text-right">Litres</th>
                <th className="px-5 py-3 text-right">Kilométrage</th>
                <th className="px-5 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {fuelLogs.map((l) => (
                <tr key={l.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5 tabular-nums text-slate-600">{formatDateFr(l.date)}</td>
                  <td className="px-5 py-3.5 font-mono text-xs font-semibold text-slate-900">{l.vehicleReg}</td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">
                      {l.logType === 'fuel' ? 'Carburant' : 'Entretien'} · {l.stationOrVendor || '—'}
                    </p>
                    <p className="text-xs text-slate-500">{l.description || '—'}</p>
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {l.liters ? `${l.liters} L` : '—'}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700">
                    {formatNumber(l.mileage)} km
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                    {formatFcfa(l.amount)}
                  </td>
                </tr>
              ))}
              {fuelLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                    Aucun relevé enregistré.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Nouveau relevé carburant / entretien" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Véhicule" required>
              <select required value={form.vehicleId} onChange={(e) => setForm({ ...form, vehicleId: e.target.value })} className={INPUT_CLS}>
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.registration} — {v.brand} {v.model}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Type de dépense">
              <select value={form.logType} onChange={(e) => setForm({ ...form, logType: e.target.value as 'fuel' | 'maintenance' })} className={INPUT_CLS}>
                <option value="fuel">Plein carburant</option>
                <option value="maintenance">Entretien / Vidange</option>
              </select>
            </Field>
            <Field label="Date" required>
              <input type="date" required value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Kilométrage compteur" required>
              <input type="number" min={0} required value={form.mileage} onChange={(e) => setForm({ ...form, mileage: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            {form.logType === 'fuel' && (
              <Field label="Quantité (Litres)">
                <input type="number" min={0} step="0.1" value={form.liters} onChange={(e) => setForm({ ...form, liters: e.target.value })} className={`${INPUT_CLS} font-mono`} />
              </Field>
            )}
            <Field label="Montant (FCFA)" required>
              <input type="number" min={0} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Station-service ou Garage">
            <input type="text" value={form.stationOrVendor} onChange={(e) => setForm({ ...form, stationOrVendor: e.target.value })} className={INPUT_CLS} />
          </Field>
          <Field label="Détails">
            <input type="text" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function DiscountCouponsPage() {
  const { discountCoupons, clients, role, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    code: '',
    label: '',
    percentage: '10',
    validFrom: todayIso(),
    validUntil: todayIso(),
    maxUses: '50',
    assignedClientName: '',
    notes: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEntity('discount_coupons', {
        code: clampStr(form.code.toUpperCase(), 40),
        label: clampStr(form.label, 120),
        percentage: Math.max(1, Math.min(100, Number(form.percentage) || 5)),
        validFrom: form.validFrom,
        validUntil: form.validUntil,
        maxUses: Math.max(1, Number(form.maxUses) || 10),
        usedCount: 0,
        assignedClientName: clampStr(form.assignedClientName, 140),
        active: true,
        notes: clampStr(form.notes, 300),
      });
      notify(`Bon de réduction ${form.code.toUpperCase()} créé.`, 'success');
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création bon.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: DiscountCoupon) => {
    try {
      await updateEntity('discount_coupons', c.id, { active: !c.active });
      notify(`Bon ${c.code} ${!c.active ? 'activé' : 'désactivé'}.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Bons de réduction"
        subtitle="Codes promo applicables directement lors de la saisie des commandes clients"
        actions={
          role === 'admin' ? (
            <button type="button" onClick={() => setOpen(true)} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Créer un bon
            </button>
          ) : undefined
        }
      />

      {discountCoupons.length === 0 ? (
        <EmptyState
          title="Aucun bon de réduction"
          description="Créez des remises fidélité ou commerciales pour récompenser vos clients grands comptes."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Code</th>
                  <th className="px-5 py-3">Libellé & Bénéficiaire</th>
                  <th className="px-5 py-3 text-right">Remise</th>
                  <th className="px-5 py-3 text-right">Utilisations</th>
                  <th className="px-5 py-3">Validité</th>
                  <th className="px-5 py-3">Statut</th>
                  {role === 'admin' && <th className="px-5 py-3 text-right">Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {discountCoupons.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5 font-mono font-bold text-sky-700">{c.code}</td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{c.label}</p>
                      <p className="text-xs text-slate-500">{c.assignedClientName || 'Tous les clients'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      -{c.percentage}%
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700">
                      {c.usedCount} / {c.maxUses}
                    </td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      {formatDateFr(c.validFrom)} → {formatDateFr(c.validUntil)}
                    </td>
                    <td className={`px-5 py-3.5 font-medium ${c.active ? 'text-emerald-700' : 'text-slate-500'}`}>
                      {c.active ? 'Actif' : 'Désactivé'}
                    </td>
                    {role === 'admin' && (
                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => void toggleActive(c)}
                            className="text-xs font-medium text-slate-700 hover:underline cursor-pointer"
                          >
                            {c.active ? 'Désactiver' : 'Activer'}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void deleteEntity('discount_coupons', c.id).then(() => notify('Bon supprimé.', 'info'))
                            }
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Créer un bon de réduction" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Code promo" required>
              <input type="text" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} className={`${INPUT_CLS} font-mono uppercase`} placeholder="IVOPACK15" />
            </Field>
            <Field label="Pourcentage de remise (%)" required>
              <input type="number" min={1} max={100} required value={form.percentage} onChange={(e) => setForm({ ...form, percentage: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Libellé" required>
            <input type="text" required value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} className={INPUT_CLS} placeholder="Remise gros volumes 15%" />
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Valide du">
              <input type="date" value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Jusqu'au">
              <input type="date" value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Nb max utilisations">
              <input type="number" min={1} value={form.maxUses} onChange={(e) => setForm({ ...form, maxUses: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Client bénéficiaire (optionnel)">
            <select value={form.assignedClientName} onChange={(e) => setForm({ ...form, assignedClientName: e.target.value })} className={INPUT_CLS}>
              <option value="">Tous les clients</option>
              {clients.map((cl) => (
                <option key={cl.id} value={cl.name}>
                  {cl.name}
                </option>
              ))}
            </select>
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Création...' : 'Créer le bon'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
