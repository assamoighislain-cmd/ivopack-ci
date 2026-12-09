import React, { useMemo, useState } from 'react';
import { LocateFixed, MessageSquare, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Client } from '../types';
import { clampStr } from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

const ABIDJAN_COMMUNES = [
  'Cocody',
  'Marcory',
  'Yopougon',
  'Koumassi',
  'Plateau',
  'Treichville',
  'Abobo',
  'Adjamé',
  'Port-Bouët',
  'Bingerville',
  'Grand-Bassam',
];

const STATUS_LABEL: Record<Client['status'], { label: string; color: string }> = {
  active: { label: 'Actif', color: 'text-emerald-700' },
  prospect: { label: 'Prospect', color: 'text-sky-700' },
  inactive: { label: 'Inactif', color: 'text-slate-500' },
};

const EMPTY_FORM = {
  name: '',
  company: '',
  email: '',
  phone: '',
  whatsapp: '',
  address: '',
  commune: 'Cocody',
  country: "Côte d'Ivoire",
  latitude: '5.345',
  longitude: '-4.024',
  productsSold: '',
  notes: '',
  status: 'active' as Client['status'],
  commercialId: '',
};

export function ClientsPage() {
  const { clients, commercials, role, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Client['status']>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [geocoding, setGeocoding] = useState(false);

  // WhatsApp campaign state
  const [waOpen, setWaOpen] = useState(false);
  const [waMessage, setWaMessage] = useState(
    'Bonjour, IVOPACK CI vous informe de la disponibilité de nos nouveaux lots de bouteilles PET 500ml, 1.5L et bidons 5L.'
  );
  const [waSelected, setWaSelected] = useState<string[]>([]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return clients.filter((c) => {
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        (c.company || '').toLowerCase().includes(q) ||
        (c.commune || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q)
      );
    });
  }, [clients, search, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({ ...EMPTY_FORM, commercialId: commercials[0]?.id || '' });
    setModalOpen(true);
  };

  const openEdit = (c: Client) => {
    setEditing(c);
    setForm({
      name: c.name,
      company: c.company || '',
      email: c.email || '',
      phone: c.phone || '',
      whatsapp: c.whatsapp || '',
      address: c.address || '',
      commune: c.commune || 'Cocody',
      country: c.country || "Côte d'Ivoire",
      latitude: c.latitude !== undefined ? String(c.latitude) : '',
      longitude: c.longitude !== undefined ? String(c.longitude) : '',
      productsSold: c.productsSold || '',
      notes: c.notes || '',
      status: c.status,
      commercialId: c.commercialId || '',
    });
    setModalOpen(true);
  };

  const geocodeAddress = async () => {
    const queryStr = [form.address, form.commune, form.country].filter(Boolean).join(', ');
    if (!queryStr.trim()) {
      notify('Renseignez une adresse ou une commune avant de géolocaliser.', 'info');
      return;
    }
    setGeocoding(true);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(queryStr)}&format=json&limit=1`,
        { headers: { 'Accept-Language': 'fr' } }
      );
      const data = (await res.json()) as { lat: string; lon: string }[];
      if (data.length > 0) {
        setForm((prev) => ({
          ...prev,
          latitude: Number(data[0].lat).toFixed(5),
          longitude: Number(data[0].lon).toFixed(5),
        }));
        notify('Coordonnées GPS trouvées et renseignées.', 'success');
      } else {
        notify('Adresse introuvable. Vous pouvez saisir les coordonnées manuellement.', 'info');
      }
    } catch {
      notify('Impossible de contacter le service de géocodage.', 'error');
    } finally {
      setGeocoding(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const comm = commercials.find((cm) => cm.id === form.commercialId);
      const lat = form.latitude ? Number(form.latitude) : undefined;
      const lng = form.longitude ? Number(form.longitude) : undefined;
      const payload = {
        name: clampStr(form.name, 140),
        company: clampStr(form.company, 140),
        email: clampStr(form.email, 160),
        phone: clampStr(form.phone, 40),
        whatsapp: clampStr(form.whatsapp, 40),
        address: clampStr(form.address, 240),
        commune: clampStr(form.commune, 80),
        country: clampStr(form.country, 80),
        latitude: Number.isFinite(lat) ? lat : undefined,
        longitude: Number.isFinite(lng) ? lng : undefined,
        productsSold: clampStr(form.productsSold, 240),
        notes: clampStr(form.notes, 600),
        status: form.status,
        commercialId: comm?.id || '',
        commercialName: comm?.name || '',
      };
      if (editing) {
        await updateEntity('clients', editing.id, payload);
        notify('Fiche client mise à jour.', 'success');
      } else {
        await createEntity('clients', payload);
        notify('Nouveau client ajouté.', 'success');
      }
      setModalOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: Client) => {
    try {
      await deleteEntity('clients', c.id);
      notify(`Client ${c.name} supprimé.`, 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Suppression refusée.', 'error');
    }
  };

  const toggleWaClient = (id: string) => {
    setWaSelected((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const waClients = clients.filter((c) => Boolean(c.whatsapp || c.phone));

  return (
    <div>
      <PageHeader
        title="Clients & Prospects"
        subtitle={`${clients.length} comptes · ${clients.filter((c) => c.status === 'active').length} actifs · ${clients.filter((c) => c.status === 'prospect').length} prospects`}
        actions={
          <>
            <button
              type="button"
              onClick={() => {
                setWaSelected(waClients.map((c) => c.id));
                setWaOpen(true);
              }}
              className={BTN_SECONDARY}
            >
              <MessageSquare className="w-4 h-4" />
              WhatsApp groupé
            </button>
            <button type="button" onClick={openNew} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Nouveau client
            </button>
          </>
        }
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher par nom, société, commune ou téléphone..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['all', 'active', 'prospect', 'inactive'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                statusFilter === st ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {st === 'all' ? 'Tous' : STATUS_LABEL[st].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Aucun client trouvé"
          description="Modifiez vos filtres ou ajoutez votre premier client IVOPACK."
          action={
            <button type="button" onClick={openNew} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Ajouter un client
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Client / Société</th>
                  <th className="px-5 py-3">Localisation</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Commercial</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{c.name}</p>
                      <p className="text-xs text-slate-500">
                        {[c.company, c.productsSold].filter(Boolean).join(' · ') || '—'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="text-slate-800">{c.commune || 'Abidjan'}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[220px]">{c.address || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs text-slate-800 tabular-nums">{c.phone || '—'}</p>
                      <p className="text-xs text-slate-500">{c.email || '—'}</p>
                    </td>
                    <td className="px-5 py-3.5 text-slate-600">{c.commercialName || 'Non assigné'}</td>
                    <td className={`px-5 py-3.5 font-medium ${STATUS_LABEL[c.status].color}`}>
                      {STATUS_LABEL[c.status].label}
                    </td>
                    <td className="px-5 py-3.5">
                      <div className="flex items-center justify-end gap-2">
                        {c.whatsapp && (
                          <a
                            href={`https://wa.me/${c.whatsapp.replace(/[^0-9]/g, '')}`}
                            target="_blank"
                            rel="noreferrer"
                            className="p-1.5 text-emerald-700 hover:bg-emerald-50 rounded-md"
                            title="Contacter sur WhatsApp"
                          >
                            <MessageSquare className="w-4 h-4" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => openEdit(c)}
                          className="p-1.5 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-md cursor-pointer"
                          title="Modifier"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {role === 'admin' && (
                          <button
                            type="button"
                            onClick={() => void handleDelete(c)}
                            className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Modifier le client' : 'Nouveau client'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Nom du client" required>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className={INPUT_CLS}
                placeholder="Ex. Eau Minérale Céleste SA"
              />
            </Field>
            <Field label="Raison sociale / Société">
              <input
                type="text"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                className={INPUT_CLS}
                placeholder="Ex. Céleste SA"
              />
            </Field>
            <Field label="Téléphone">
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={INPUT_CLS}
                placeholder="+225 07 00 00 00 00"
              />
            </Field>
            <Field label="Numéro WhatsApp (format international)">
              <input
                type="text"
                value={form.whatsapp}
                onChange={(e) => setForm({ ...form, whatsapp: e.target.value })}
                className={INPUT_CLS}
                placeholder="2250701020304"
              />
            </Field>
            <Field label="Email">
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className={INPUT_CLS}
                placeholder="achats@client.ci"
              />
            </Field>
            <Field label="Statut">
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Client['status'] })}
                className={INPUT_CLS}
              >
                <option value="active">Actif</option>
                <option value="prospect">Prospect</option>
                <option value="inactive">Inactif</option>
              </select>
            </Field>
            <Field label="Commune">
              <select
                value={form.commune}
                onChange={(e) => setForm({ ...form, commune: e.target.value })}
                className={INPUT_CLS}
              >
                {ABIDJAN_COMMUNES.map((com) => (
                  <option key={com} value={com}>
                    {com}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Commercial attribué">
              <select
                value={form.commercialId}
                onChange={(e) => setForm({ ...form, commercialId: e.target.value })}
                className={INPUT_CLS}
              >
                <option value="">Non assigné</option>
                {commercials.map((cm) => (
                  <option key={cm.id} value={cm.id}>
                    {cm.name} — {cm.zone}
                  </option>
                ))}
              </select>
            </Field>
          </div>

          <Field label="Adresse complète">
            <div className="flex gap-2">
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className={INPUT_CLS}
                placeholder="Boulevard Latrille, II Plateaux"
              />
              <button
                type="button"
                onClick={() => void geocodeAddress()}
                disabled={geocoding}
                className={BTN_SECONDARY}
              >
                <LocateFixed className="w-4 h-4" />
                {geocoding ? 'Recherche...' : 'Localiser'}
              </button>
            </div>
          </Field>

          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Latitude GPS">
              <input
                type="number"
                step="0.00001"
                value={form.latitude}
                onChange={(e) => setForm({ ...form, latitude: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </Field>
            <Field label="Longitude GPS">
              <input
                type="number"
                step="0.00001"
                value={form.longitude}
                onChange={(e) => setForm({ ...form, longitude: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </Field>
          </div>

          <Field label="Produits habituels">
            <input
              type="text"
              value={form.productsSold}
              onChange={(e) => setForm({ ...form, productsSold: e.target.value })}
              className={INPUT_CLS}
              placeholder="Bouteilles PET 500ml & 1.5L, Bidons 5L"
            />
          </Field>

          <Field label="Notes internes">
            <textarea
              rows={2}
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              className={INPUT_CLS}
            />
          </Field>

          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className={BTN_SECONDARY}>
              Annuler
            </button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>
              {saving ? 'Enregistrement...' : editing ? 'Mettre à jour' : 'Créer le client'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal open={waOpen} onClose={() => setWaOpen(false)} title="Campagne WhatsApp groupée">
        <div className="space-y-4">
          <Field label="Message à diffuser">
            <textarea
              rows={3}
              value={waMessage}
              onChange={(e) => setWaMessage(e.target.value)}
              className={INPUT_CLS}
            />
          </Field>

          <div>
            <p className="text-xs font-medium text-slate-700 mb-2">
              Destinataires ({waSelected.length} / {waClients.length} sélectionnés)
            </p>
            <div className="border border-slate-200 rounded-lg divide-y divide-slate-100 max-h-60 overflow-y-auto">
              {waClients.map((c) => {
                const digits = (c.whatsapp || c.phone || '').replace(/[^0-9]/g, '');
                const checked = waSelected.includes(c.id);
                return (
                  <div key={c.id} className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-sm">
                    <label className="flex items-center gap-2.5 cursor-pointer min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleWaClient(c.id)}
                        className="rounded border-slate-300 text-sky-600"
                      />
                      <span className="truncate font-medium text-slate-800">{c.name}</span>
                      <span className="text-xs text-slate-400 font-mono shrink-0">{digits}</span>
                    </label>
                    <a
                      href={`https://wa.me/${digits}?text=${encodeURIComponent(waMessage)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-medium text-emerald-700 hover:underline whitespace-nowrap shrink-0"
                    >
                      Envoyer
                    </a>
                  </div>
                );
              })}
              {waClients.length === 0 && (
                <p className="p-4 text-xs text-slate-500 text-center">Aucun client avec numéro WhatsApp renseigné.</p>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={() => setWaOpen(false)} className={BTN_SECONDARY}>
              Fermer
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
