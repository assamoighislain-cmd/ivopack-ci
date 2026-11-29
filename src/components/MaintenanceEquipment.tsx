import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Equipment, EquipmentCategory, EquipmentStatus } from '../lib/types';
import {
  Plus, Edit3, Trash2, X, AlertCircle, Wrench, Car, Hammer,
  Building2, HelpCircle, CheckCircle2, AlertTriangle, XCircle, Archive,
  MapPin, Tag,
} from 'lucide-react';

const CATEGORIES: { value: EquipmentCategory; label: string; icon: typeof Wrench }[] = [
  { value: 'machine',        label: 'Machine',        icon: Wrench },
  { value: 'vehicule',       label: 'Véhicule',       icon: Car },
  { value: 'outil',          label: 'Outil',          icon: Hammer },
  { value: 'infrastructure', label: 'Infrastructure', icon: Building2 },
  { value: 'autre',          label: 'Autre',          icon: HelpCircle },
];

const STATUS_META: Record<EquipmentStatus, { label: string; color: string; bg: string; icon: typeof CheckCircle2 }> = {
  operational:    { label: 'Opérationnel',   color: 'text-green-700',  bg: 'bg-green-100',  icon: CheckCircle2 },
  maintenance:    { label: 'En maintenance', color: 'text-amber-700',  bg: 'bg-amber-100',  icon: AlertTriangle },
  broken:         { label: 'En panne',       color: 'text-red-700',    bg: 'bg-red-100',    icon: XCircle },
  decommissioned: { label: 'Hors service',   color: 'text-slate-500',  bg: 'bg-slate-100',  icon: Archive },
};

const emptyForm = {
  name: '', reference: '', category: 'machine' as EquipmentCategory,
  location: '', status: 'operational' as EquipmentStatus,
  last_maintenance_date: '', next_maintenance_date: '', notes: '',
};

export default function MaintenanceEquipment({
  canEdit, userId,
}: {
  canEdit: boolean;
  userId: string;
}) {
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState<Equipment | null>(null);
  const [statusFilter, setStatusFilter] = useState<EquipmentStatus | 'all'>('all');

  const fetchEquipment = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from('equipment').select('*').order('name');
    if (data) setEquipment(data as Equipment[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchEquipment(); }, [fetchEquipment]);

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet équipement ? Les interventions associées seront supprimées.')) return;
    await supabase.from('equipment').delete().eq('id', id);
    setEquipment(prev => prev.filter(e => e.id !== id));
  };

  const filtered = equipment.filter(e => statusFilter === 'all' || e.status === statusFilter);

  const counts = {
    operational:    equipment.filter(e => e.status === 'operational').length,
    maintenance:    equipment.filter(e => e.status === 'maintenance').length,
    broken:         equipment.filter(e => e.status === 'broken').length,
    decommissioned: equipment.filter(e => e.status === 'decommissioned').length,
  };

  return (
    <>
      {/* Summary */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {(Object.entries(STATUS_META) as [EquipmentStatus, typeof STATUS_META[EquipmentStatus]][]).map(([key, meta]) => {
          const Icon = meta.icon;
          return (
            <button key={key} onClick={() => setStatusFilter(statusFilter === key ? 'all' : key)}
              className={`rounded-xl border-2 p-4 text-left transition-all ${
                statusFilter === key ? `${meta.bg} border-current` : 'bg-white border-slate-200 hover:border-slate-300'
              }`}>
              <div className="flex items-center gap-2 mb-1">
                <Icon className={`w-4 h-4 ${meta.color}`} />
                <p className="text-xs text-slate-500">{meta.label}</p>
              </div>
              <p className={`text-2xl font-bold ${meta.color}`}>{counts[key]}</p>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-between mb-4">
        <p className="text-sm text-slate-500">
          {filtered.length} équipement{filtered.length > 1 ? 's' : ''}
          {statusFilter !== 'all' && ` · filtre: ${STATUS_META[statusFilter].label}`}
        </p>
        {canEdit && (
          <button onClick={() => { setEditItem(null); setShowForm(true); }}
            className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Ajouter un équipement
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Wrench className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun équipement</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map(e => {
            const st = STATUS_META[e.status];
            const StIcon = st.icon;
            const cat = CATEGORIES.find(c => c.value === e.category);
            const CatIcon = cat?.icon ?? HelpCircle;
            return (
              <div key={e.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 hover:shadow-md transition-shadow">
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${st.bg}`}>
                      <CatIcon className={`w-5 h-5 ${st.color}`} />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800 truncate">{e.name}</p>
                      {e.reference && (
                        <p className="text-xs text-slate-400 font-mono">{e.reference}</p>
                      )}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1 flex-shrink-0">
                      <button onClick={() => { setEditItem(e); setShowForm(true); }}
                        className="p-1.5 text-slate-300 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors">
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => handleDelete(e.id)}
                        className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full ${st.bg} ${st.color}`}>
                      <StIcon className="w-3 h-3" />
                      {st.label}
                    </span>
                    <span className="text-xs text-slate-400">{cat?.label}</span>
                  </div>

                  {e.location && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      <MapPin className="w-3 h-3" />
                      {e.location}
                    </div>
                  )}

                  {(e.last_maintenance_date || e.next_maintenance_date) && (
                    <div className="flex gap-3 pt-1 border-t border-slate-100">
                      {e.last_maintenance_date && (
                        <div>
                          <p className="text-xs text-slate-400">Dernière maintenance</p>
                          <p className="text-xs font-medium text-slate-600">
                            {new Date(e.last_maintenance_date).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                      )}
                      {e.next_maintenance_date && (
                        <div>
                          <p className="text-xs text-slate-400">Prochaine</p>
                          <p className={`text-xs font-medium ${
                            new Date(e.next_maintenance_date) < new Date() ? 'text-red-600' : 'text-slate-600'
                          }`}>
                            {new Date(e.next_maintenance_date).toLocaleDateString('fr-FR')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <EquipmentFormModal
          item={editItem}
          userId={userId}
          onSave={() => { setShowForm(false); fetchEquipment(); }}
          onClose={() => setShowForm(false)}
        />
      )}
    </>
  );
}

// ─── Form modal ───────────────────────────────────────────────────────────────

function EquipmentFormModal({ item, userId, onSave, onClose }: {
  item: Equipment | null;
  userId: string;
  onSave: () => void;
  onClose: () => void;
}) {
  const [form, setForm] = useState(item ? {
    name: item.name,
    reference: item.reference ?? '',
    category: item.category,
    location: item.location ?? '',
    status: item.status,
    last_maintenance_date: item.last_maintenance_date ?? '',
    next_maintenance_date: item.next_maintenance_date ?? '',
    notes: item.notes ?? '',
  } : { ...emptyForm });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (field: string, value: string) => setForm(f => ({ ...f, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Le nom est requis'); return; }
    setSaving(true); setError(null);

    const payload = {
      name: form.name.trim(),
      reference: form.reference.trim() || null,
      category: form.category,
      location: form.location.trim() || null,
      status: form.status,
      last_maintenance_date: form.last_maintenance_date || null,
      next_maintenance_date: form.next_maintenance_date || null,
      notes: form.notes.trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { error: err } = item
      ? await supabase.from('equipment').update(payload).eq('id', item.id)
      : await supabase.from('equipment').insert({ ...payload, user_id: userId });

    if (err) { setError(err.message); setSaving(false); return; }
    onSave();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-teal-600" />
            {item ? "Modifier l'équipement" : 'Nouvel équipement'}
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Nom *</label>
              <input value={form.name} onChange={e => set('name', e.target.value)} placeholder="Ex: Presse hydraulique 1"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Référence</label>
              <input value={form.reference} onChange={e => set('reference', e.target.value)} placeholder="EQ-001"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Catégorie</label>
              <select value={form.category} onChange={e => set('category', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                {CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Statut</label>
              <select value={form.status} onChange={e => set('status', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Emplacement</label>
              <input value={form.location} onChange={e => set('location', e.target.value)} placeholder="Atelier A, Ligne 2..."
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Dernière maintenance</label>
              <input type="date" value={form.last_maintenance_date} onChange={e => set('last_maintenance_date', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Prochaine maintenance</label>
              <input type="date" value={form.next_maintenance_date} onChange={e => set('next_maintenance_date', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div className="col-span-2">
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes</label>
              <textarea value={form.notes} onChange={e => set('notes', e.target.value)} rows={2}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none" />
            </div>
          </div>
          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}
        </form>
        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50">
            {saving ? 'Enregistrement...' : (item ? 'Enregistrer' : 'Ajouter')}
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

export { Tag };
