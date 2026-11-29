import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { StopType, StopCategory } from '../lib/types';
import { Plus, Trash2, AlertCircle, Settings2, Edit2, Check, X } from 'lucide-react';

const CATEGORIES: { id: StopCategory; label: string; color: string }[] = [
  { id: 'panne',           label: 'Panne / Avarie',     color: 'text-red-700 bg-red-50 border-red-200' },
  { id: 'changement',      label: 'Changement / Réglage', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  { id: 'qualite',         label: 'Qualité / Contrôle', color: 'text-purple-700 bg-purple-50 border-purple-200' },
  { id: 'organisationnel', label: 'Organisationnel',    color: 'text-blue-700 bg-blue-50 border-blue-200' },
  { id: 'autre',           label: 'Autre',              color: 'text-slate-700 bg-slate-50 border-slate-200' },
];

const PRESET_COLORS = [
  '#ef4444', '#f97316', '#eab308', '#22c55e', '#14b8a6',
  '#3b82f6', '#8b5cf6', '#ec4899', '#64748b', '#0f172a',
];

function categoryStyle(cat: StopCategory): string {
  return CATEGORIES.find(c => c.id === cat)?.color ?? 'text-slate-700 bg-slate-50 border-slate-200';
}

function categoryLabel(cat: StopCategory): string {
  return CATEGORIES.find(c => c.id === cat)?.label ?? cat;
}

interface EditRow {
  name: string;
  category: StopCategory;
  color: string;
}

export default function StopTypesManager({ userId }: { userId: string }) {
  const [types, setTypes] = useState<StopType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<EditRow>({ name: '', category: 'panne', color: '#ef4444' });
  const [addRow, setAddRow] = useState<EditRow>({ name: '', category: 'panne', color: '#ef4444' });
  const [showAdd, setShowAdd] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const fetchTypes = async () => {
    setLoading(true);
    const { data } = await supabase.from('stop_types').select('*').order('category').order('name');
    setTypes((data ?? []) as StopType[]);
    setLoading(false);
  };

  useEffect(() => { fetchTypes(); }, []);

  const handleAdd = async () => {
    if (!addRow.name.trim()) { setError('Le nom est requis'); return; }
    setError(null);
    const { error: err } = await supabase.from('stop_types').insert({
      user_id: userId,
      name: addRow.name.trim(),
      category: addRow.category,
      color: addRow.color,
    });
    if (err) { setError(err.message); return; }
    setAddRow({ name: '', category: 'panne', color: '#ef4444' });
    setShowAdd(false);
    fetchTypes();
  };

  const handleUpdate = async (id: string) => {
    if (!editRow.name.trim()) return;
    setSavingId(id);
    await supabase.from('stop_types').update({
      name: editRow.name.trim(),
      category: editRow.category,
      color: editRow.color,
    }).eq('id', id);
    setSavingId(null);
    setEditingId(null);
    fetchTypes();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce type d\'arrêt ?')) return;
    await supabase.from('stop_types').delete().eq('id', id);
    setTypes(prev => prev.filter(t => t.id !== id));
  };

  const startEdit = (t: StopType) => {
    setEditingId(t.id);
    setEditRow({ name: t.name, category: t.category, color: t.color });
  };

  const grouped = CATEGORIES.map(cat => ({
    ...cat,
    items: types.filter(t => t.category === cat.id),
  })).filter(g => g.items.length > 0 || g.id === 'panne');

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <Settings2 className="w-4.5 h-4.5 text-slate-500" />
          <div>
            <h3 className="text-sm font-semibold text-slate-800">Types d'arrêt de production</h3>
            <p className="text-xs text-slate-400 mt-0.5">Configurez les causes d'arrêt utilisées dans les rapports</p>
          </div>
        </div>
        <button
          onClick={() => { setShowAdd(true); setError(null); }}
          className="flex items-center gap-1.5 bg-orange-600 hover:bg-orange-700 text-white px-3.5 py-2 rounded-xl text-xs font-medium transition-colors"
        >
          <Plus className="w-3.5 h-3.5" /> Nouveau type
        </button>
      </div>

      {/* Add form */}
      {showAdd && (
        <div className="mb-5 bg-orange-50 border border-orange-200 rounded-2xl p-4">
          <p className="text-xs font-semibold text-orange-800 mb-3">Nouveau type d'arrêt</p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
            <div className="sm:col-span-1">
              <label className="block text-xs text-slate-500 mb-1">Nom *</label>
              <input
                type="text" value={addRow.name} autoFocus
                onChange={e => setAddRow(r => ({ ...r, name: e.target.value }))}
                onKeyDown={e => e.key === 'Enter' && handleAdd()}
                placeholder="Ex: Panne électrique"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Catégorie</label>
              <select value={addRow.category}
                onChange={e => setAddRow(r => ({ ...r, category: e.target.value as StopCategory }))}
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-orange-400 bg-white">
                {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-500 mb-1">Couleur</label>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PRESET_COLORS.map(c => (
                  <button key={c} type="button"
                    onClick={() => setAddRow(r => ({ ...r, color: c }))}
                    className={`w-6 h-6 rounded-full border-2 transition-transform ${addRow.color === c ? 'border-slate-800 scale-110' : 'border-transparent'}`}
                    style={{ backgroundColor: c }}
                  />
                ))}
              </div>
            </div>
          </div>
          {error && (
            <p className="text-xs text-red-600 flex items-center gap-1 mb-2">
              <AlertCircle className="w-3.5 h-3.5" />{error}
            </p>
          )}
          <div className="flex gap-2">
            <button onClick={handleAdd}
              className="flex items-center gap-1.5 bg-orange-600 text-white px-3.5 py-1.5 rounded-lg text-xs font-medium hover:bg-orange-700 transition-colors">
              <Check className="w-3.5 h-3.5" /> Enregistrer
            </button>
            <button onClick={() => { setShowAdd(false); setError(null); }}
              className="flex items-center gap-1.5 border border-slate-200 text-slate-600 px-3.5 py-1.5 rounded-lg text-xs font-medium hover:bg-slate-50 transition-colors">
              <X className="w-3.5 h-3.5" /> Annuler
            </button>
          </div>
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-10">
          <div className="w-6 h-6 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : types.length === 0 && !showAdd ? (
        <div className="text-center py-12 bg-slate-50 rounded-2xl border border-dashed border-slate-200">
          <Settings2 className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          <p className="text-sm text-slate-500">Aucun type d'arrêt configuré</p>
          <p className="text-xs text-slate-400 mt-1">Ajoutez des types pour les utiliser dans vos rapports de production</p>
        </div>
      ) : (
        <div className="space-y-4">
          {CATEGORIES.map(cat => {
            const items = types.filter(t => t.category === cat.id);
            if (!items.length) return null;
            return (
              <div key={cat.id}>
                <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold mb-2 ${cat.color}`}>
                  {cat.label}
                  <span className="opacity-60">({items.length})</span>
                </div>
                <div className="space-y-1.5">
                  {items.map(t => (
                    <div key={t.id} className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
                      {editingId === t.id ? (
                        <>
                          <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: editRow.color }} />
                          <input
                            type="text" value={editRow.name} autoFocus
                            onChange={e => setEditRow(r => ({ ...r, name: e.target.value }))}
                            className="flex-1 px-2 py-1 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                          />
                          <select value={editRow.category}
                            onChange={e => setEditRow(r => ({ ...r, category: e.target.value as StopCategory }))}
                            className="px-2 py-1 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none">
                            {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                          </select>
                          <div className="flex items-center gap-1">
                            {PRESET_COLORS.map(c => (
                              <button key={c} type="button"
                                onClick={() => setEditRow(r => ({ ...r, color: c }))}
                                className={`w-4 h-4 rounded-full border transition-transform ${editRow.color === c ? 'border-slate-800 scale-110' : 'border-transparent'}`}
                                style={{ backgroundColor: c }}
                              />
                            ))}
                          </div>
                          <button onClick={() => handleUpdate(t.id)} disabled={savingId === t.id}
                            className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors">
                            <Check className="w-4 h-4" />
                          </button>
                          <button onClick={() => setEditingId(null)}
                            className="p-1.5 text-slate-400 hover:bg-slate-50 rounded-lg transition-colors">
                            <X className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <>
                          <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: t.color }} />
                          <span className="text-sm font-medium text-slate-800 flex-1">{t.name}</span>
                          <span className={`text-xs px-2 py-0.5 rounded-full border ${categoryStyle(t.category)}`}>
                            {categoryLabel(t.category)}
                          </span>
                          <button onClick={() => startEdit(t)}
                            className="p-1.5 text-slate-300 hover:text-blue-500 rounded-lg transition-colors">
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button onClick={() => handleDelete(t.id)}
                            className="p-1.5 text-slate-300 hover:text-red-500 rounded-lg transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { CATEGORIES as STOP_CATEGORIES, categoryStyle as stopCategoryStyle, categoryLabel as stopCategoryLabel };
