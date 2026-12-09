import React, { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Commercial } from '../types';
import { clampStr, formatFcfa } from '../utils/format';
import { BTN_PRIMARY, BTN_SECONDARY, EmptyState, Field, INPUT_CLS, Modal, PageHeader } from '../components/UiPrimitives';

export function CommercialsPage() {
  const { commercials, clients, orders, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Commercial | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', zone: '', active: true });
  const [saving, setSaving] = useState(false);

  const openNew = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', zone: 'Abidjan Nord', active: true });
    setOpen(true);
  };

  const openEdit = (c: Commercial) => {
    setEditing(c);
    setForm({ name: c.name, email: c.email || '', phone: c.phone || '', zone: c.zone, active: c.active });
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: clampStr(form.name, 120),
        email: clampStr(form.email, 160),
        phone: clampStr(form.phone, 40),
        zone: clampStr(form.zone, 140),
        active: form.active,
      };
      if (editing) {
        await updateEntity('commercials', editing.id, payload);
        notify('Commercial mis à jour.', 'success');
      } else {
        await createEntity('commercials', payload);
        notify('Commercial ajouté.', 'success');
      }
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Commerciaux"
        subtitle={`${commercials.length} agents commerciaux couvrant le district d'Abidjan`}
        actions={
          <button type="button" onClick={openNew} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            Ajouter un commercial
          </button>
        }
      />

      {commercials.length === 0 ? (
        <EmptyState
          title="Aucun commercial enregistré"
          description="Ajoutez les membres de votre force de vente pour suivre leurs zones et chiffres d'affaires."
          action={
            <button type="button" onClick={openNew} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Ajouter un commercial
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Nom</th>
                  <th className="px-5 py-3">Zone de couverture</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3 text-right">Clients</th>
                  <th className="px-5 py-3 text-right">CA généré</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {commercials.map((cm) => {
                  const assignedClients = clients.filter((c) => c.commercialId === cm.id).length;
                  const revenue = orders
                    .filter((o) => o.commercialId === cm.id && o.status === 'delivered')
                    .reduce((s, o) => s + o.total, 0);
                  return (
                    <tr key={cm.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">{cm.name}</p>
                        <p className="text-xs text-slate-500">{cm.active ? 'Actif' : 'Inactif'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-slate-700">{cm.zone}</td>
                      <td className="px-5 py-3.5">
                        <p className="font-mono text-xs text-slate-800">{cm.phone || '—'}</p>
                        <p className="text-xs text-slate-500">{cm.email || '—'}</p>
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-900">{assignedClients}</td>
                      <td className="px-5 py-3.5 text-right font-mono font-medium tabular-nums text-slate-900">
                        {formatFcfa(revenue)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(cm)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Modifier"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void deleteEntity('commercials', cm.id).then(() => notify('Commercial supprimé.', 'info'))}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le commercial' : 'Nouveau commercial'} maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <Field label="Nom complet" required>
            <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLS} />
          </Field>
          <Field label="Zone géographique" required>
            <input type="text" required value={form.zone} onChange={(e) => setForm({ ...form, zone: e.target.value })} className={INPUT_CLS} placeholder="Abidjan Nord (Cocody / Plateau)" />
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Téléphone">
              <input type="text" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Email">
              <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT_CLS} />
            </Field>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} />
            Commercial actif
          </label>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
