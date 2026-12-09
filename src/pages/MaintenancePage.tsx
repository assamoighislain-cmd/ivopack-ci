import React, { useState } from 'react';
import { Plus, Wrench } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Equipment, MaintenanceOrder } from '../types';
import { clampStr, formatDateFr, formatFcfa, todayIso } from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  Field,
  INPUT_CLS,
  KpiRow,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

const EQ_STATUS = {
  operational: { label: 'Opérationnel', color: 'text-emerald-700' },
  maintenance: { label: 'En maintenance', color: 'text-amber-700' },
  down: { label: 'En panne', color: 'text-rose-700' },
};

const OM_STATUS = {
  open: { label: 'Ouvert', color: 'text-slate-600' },
  in_progress: { label: 'En cours', color: 'text-sky-700' },
  completed: { label: 'Terminé', color: 'text-emerald-700' },
  cancelled: { label: 'Annulé', color: 'text-rose-700' },
};

export function MaintenancePage() {
  const { equipment, maintenanceOrders, createEntity, updateEntity, notify } = useErp();
  const [eqOpen, setEqOpen] = useState(false);
  const [omOpen, setOmOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const [eqForm, setEqForm] = useState({
    name: '',
    code: '',
    category: 'Soufflage',
    location: 'Atelier A',
    status: 'operational' as Equipment['status'],
    nextMaintenance: todayIso(),
    notes: '',
  });

  const [omForm, setOmForm] = useState({
    equipmentId: '',
    title: '',
    type: 'preventive' as MaintenanceOrder['type'],
    priority: 'medium' as MaintenanceOrder['priority'],
    scheduledDate: todayIso(),
    partsUsed: '',
    cost: '0',
    description: '',
  });

  const handleAddEquipment = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEntity('equipment', {
        name: clampStr(eqForm.name, 140),
        code: clampStr(eqForm.code, 60),
        category: clampStr(eqForm.category, 80),
        location: clampStr(eqForm.location, 120),
        status: eqForm.status,
        lastMaintenance: todayIso(),
        nextMaintenance: eqForm.nextMaintenance,
        notes: clampStr(eqForm.notes, 400),
      });
      notify('Équipement ajouté au parc usine.', 'success');
      setEqOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création équipement.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAddOm = async (e: React.FormEvent) => {
    e.preventDefault();
    const eq = equipment.find((x) => x.id === omForm.equipmentId);
    setSaving(true);
    try {
      const ref = `OM-${new Date().getFullYear()}-${String(maintenanceOrders.length + 1).padStart(3, '0')}`;
      await createEntity('maintenance_orders', {
        reference: ref,
        equipmentId: eq?.id || '',
        equipmentName: eq?.name || 'Équipement usine',
        title: clampStr(omForm.title, 160),
        type: omForm.type,
        priority: omForm.priority,
        status: 'open',
        scheduledDate: omForm.scheduledDate,
        partsUsed: clampStr(omForm.partsUsed, 240),
        cost: Math.max(0, Number(omForm.cost) || 0),
        description: clampStr(omForm.description, 600),
      });
      notify(`Ordre de maintenance ${ref} créé.`, 'success');
      setOmOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création ordre.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const updateOmStatus = async (om: MaintenanceOrder, status: MaintenanceOrder['status']) => {
    try {
      await updateEntity('maintenance_orders', om.id, { status });
      if (status === 'completed' && om.equipmentId) {
        await updateEntity('equipment', om.equipmentId, {
          status: 'operational',
          lastMaintenance: todayIso(),
        });
      }
      notify(`Ordre ${om.reference} mis à jour.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Mise à jour impossible.', 'error');
    }
  };

  return (
    <div>
      <PageHeader
        title="Maintenance Industrielle"
        subtitle="Parc machines (souffleuses, compresseurs 40 bar, chillers) et ordres d'intervention"
        actions={
          <>
            <button type="button" onClick={() => setEqOpen(true)} className={BTN_SECONDARY}>
              <Plus className="w-4 h-4" />
              Ajouter équipement
            </button>
            <button
              type="button"
              onClick={() => {
                setOmForm({
                  equipmentId: equipment[0]?.id || '',
                  title: '',
                  type: 'preventive',
                  priority: 'medium',
                  scheduledDate: todayIso(),
                  partsUsed: '',
                  cost: '0',
                  description: '',
                });
                setOmOpen(true);
              }}
              className={BTN_PRIMARY}
            >
              <Wrench className="w-4 h-4" />
              Nouvel ordre (OM)
            </button>
          </>
        }
      />

      <KpiRow
        items={[
          { label: 'Équipements suivis', value: String(equipment.length) },
          {
            label: 'Machines opérationnelles',
            value: String(equipment.filter((e) => e.status === 'operational').length),
            tone: 'positive',
          },
          {
            label: 'Interventions en cours',
            value: String(maintenanceOrders.filter((o) => o.status === 'open' || o.status === 'in_progress').length),
            tone: 'warning',
          },
          {
            label: 'Coût maintenance cumulé',
            value: formatFcfa(maintenanceOrders.reduce((s, o) => s + (o.cost || 0), 0)),
          },
        ]}
      />

      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">Parc machines</h3>
          </div>
          <div className="divide-y divide-slate-100">
            {equipment.map((eq) => (
              <div key={eq.id} className="p-5 flex items-start justify-between gap-4">
                <div>
                  <p className="font-medium text-slate-900">{eq.name}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    <span className="font-mono">{eq.code}</span> · {eq.location || 'Usine'}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Prochaine révision : {formatDateFr(eq.nextMaintenance)}
                  </p>
                </div>
                <select
                  value={eq.status}
                  onChange={(e) =>
                    void updateEntity('equipment', eq.id, { status: e.target.value as Equipment['status'] }).then(() =>
                      notify(`Statut de ${eq.name} actualisé.`, 'success')
                    )
                  }
                  className={`text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1 ${EQ_STATUS[eq.status].color}`}
                >
                  <option value="operational">Opérationnel</option>
                  <option value="maintenance">Maintenance</option>
                  <option value="down">En panne</option>
                </select>
              </div>
            ))}
            {equipment.length === 0 && (
              <p className="p-6 text-sm text-slate-500 text-center">Aucun équipement enregistré.</p>
            )}
          </div>
        </section>

        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">Ordres de maintenance</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Réf. & Intervention</th>
                  <th className="px-5 py-3">Machine</th>
                  <th className="px-5 py-3">Date / Type</th>
                  <th className="px-5 py-3 text-right">Coût</th>
                  <th className="px-5 py-3">Statut</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {maintenanceOrders.map((om) => (
                  <tr key={om.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-slate-900">{om.reference}</p>
                      <p className="font-medium text-slate-900">{om.title}</p>
                      {om.partsUsed && <p className="text-xs text-slate-500">{om.partsUsed}</p>}
                    </td>
                    <td className="px-5 py-3.5 text-slate-700">{om.equipmentName}</td>
                    <td className="px-5 py-3.5 text-xs text-slate-600">
                      <p>{formatDateFr(om.scheduledDate)}</p>
                      <p>{om.type === 'preventive' ? 'Préventive' : 'Corrective'} · Priorité {om.priority}</p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-900">
                      {formatFcfa(om.cost)}
                    </td>
                    <td className="px-5 py-3.5">
                      <select
                        value={om.status}
                        onChange={(e) => void updateOmStatus(om, e.target.value as MaintenanceOrder['status'])}
                        className={`text-xs font-medium bg-white border border-slate-200 rounded-md px-2 py-1 ${OM_STATUS[om.status].color}`}
                      >
                        <option value="open">Ouvert</option>
                        <option value="in_progress">En cours</option>
                        <option value="completed">Terminé</option>
                        <option value="cancelled">Annulé</option>
                      </select>
                    </td>
                  </tr>
                ))}
                {maintenanceOrders.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                      Aucun ordre de maintenance.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      <Modal open={eqOpen} onClose={() => setEqOpen(false)} title="Ajouter un équipement" maxWidth="max-w-lg">
        <form onSubmit={handleAddEquipment} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Nom de la machine" required>
              <input type="text" required value={eqForm.name} onChange={(e) => setEqForm({ ...eqForm, name: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Code interne" required>
              <input type="text" required value={eqForm.code} onChange={(e) => setEqForm({ ...eqForm, code: e.target.value })} className={`${INPUT_CLS} font-mono`} placeholder="EQ-SOUF-02" />
            </Field>
            <Field label="Catégorie">
              <input type="text" value={eqForm.category} onChange={(e) => setEqForm({ ...eqForm, category: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Emplacement">
              <input type="text" value={eqForm.location} onChange={(e) => setEqForm({ ...eqForm, location: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Prochaine révision">
              <input type="date" value={eqForm.nextMaintenance} onChange={(e) => setEqForm({ ...eqForm, nextMaintenance: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Statut initial">
              <select value={eqForm.status} onChange={(e) => setEqForm({ ...eqForm, status: e.target.value as Equipment['status'] })} className={INPUT_CLS}>
                <option value="operational">Opérationnel</option>
                <option value="maintenance">Maintenance</option>
                <option value="down">En panne</option>
              </select>
            </Field>
          </div>
          <Field label="Notes techniques">
            <textarea rows={2} value={eqForm.notes} onChange={(e) => setEqForm({ ...eqForm, notes: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setEqOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={omOpen} onClose={() => setOmOpen(false)} title="Nouvel ordre de maintenance" maxWidth="max-w-lg">
        <form onSubmit={handleAddOm} className="space-y-4">
          <Field label="Équipement concerné" required>
            <select value={omForm.equipmentId} onChange={(e) => setOmForm({ ...omForm, equipmentId: e.target.value })} className={INPUT_CLS}>
              {equipment.map((eq) => (
                <option key={eq.id} value={eq.id}>
                  {eq.name} ({eq.code})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Titre de l'intervention" required>
            <input type="text" required value={omForm.title} onChange={(e) => setOmForm({ ...omForm, title: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="grid sm:grid-cols-3 gap-4">
            <Field label="Type">
              <select value={omForm.type} onChange={(e) => setOmForm({ ...omForm, type: e.target.value as MaintenanceOrder['type'] })} className={INPUT_CLS}>
                <option value="preventive">Préventive</option>
                <option value="corrective">Corrective</option>
              </select>
            </Field>
            <Field label="Priorité">
              <select value={omForm.priority} onChange={(e) => setOmForm({ ...omForm, priority: e.target.value as MaintenanceOrder['priority'] })} className={INPUT_CLS}>
                <option value="low">Basse</option>
                <option value="medium">Moyenne</option>
                <option value="high">Haute</option>
              </select>
            </Field>
            <Field label="Date prévue">
              <input type="date" value={omForm.scheduledDate} onChange={(e) => setOmForm({ ...omForm, scheduledDate: e.target.value })} className={INPUT_CLS} />
            </Field>
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Pièces utilisées">
              <input type="text" value={omForm.partsUsed} onChange={(e) => setOmForm({ ...omForm, partsUsed: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Coût estimé (FCFA)">
              <input type="number" min={0} value={omForm.cost} onChange={(e) => setOmForm({ ...omForm, cost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Description">
            <textarea rows={2} value={omForm.description} onChange={(e) => setOmForm({ ...omForm, description: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOmOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Création...' : "Créer l'ordre"}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
