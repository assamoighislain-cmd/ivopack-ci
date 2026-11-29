import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Plus, Trash2, Check, X, Edit2, Zap } from 'lucide-react';

interface Period {
  id: string;
  name: string;
  prix_kwh: number;
  color: string;
  position: number;
}

interface EditRow { name: string; prix_kwh: string; color: string; }

const PRESET_COLORS = [
  '#facc15', '#f97316', '#ef4444', '#22c55e', '#3b82f6', '#8b5cf6', '#64748b',
];

function emptyEdit(): EditRow { return { name: '', prix_kwh: '', color: '#facc15' }; }

export default function ElectricityPeriodSettings({ userId }: { userId: string }) {
  const [periods, setPeriods] = useState<Period[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<EditRow>(emptyEdit());
  const [adding, setAdding] = useState(false);
  const [newRow, setNewRow] = useState<EditRow>(emptyEdit());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetch = async () => {
    setLoading(true);
    const { data } = await supabase
      .from('electricity_period_settings')
      .select('*')
      .order('position')
      .order('created_at');
    setPeriods((data ?? []) as Period[]);
    setLoading(false);
  };

  useEffect(() => { fetch(); }, []);

  const startEdit = (p: Period) => {
    setEditingId(p.id);
    setEditRow({ name: p.name, prix_kwh: String(p.prix_kwh), color: p.color });
  };

  const cancelEdit = () => { setEditingId(null); setEditRow(emptyEdit()); };

  const saveEdit = async (id: string) => {
    const prixNum = parseFloat(editRow.prix_kwh.replace(',', '.'));
    if (!editRow.name.trim()) { setError('Le nom est requis'); return; }
    if (isNaN(prixNum) || prixNum < 0) { setError('Prix kWh invalide'); return; }
    setSaving(true); setError(null);
    await supabase.from('electricity_period_settings').update({
      name: editRow.name.trim(), prix_kwh: prixNum, color: editRow.color,
      updated_at: new Date().toISOString(),
    }).eq('id', id);
    setSaving(false);
    setEditingId(null);
    fetch();
  };

  const saveNew = async () => {
    const prixNum = parseFloat(newRow.prix_kwh.replace(',', '.'));
    if (!newRow.name.trim()) { setError('Le nom est requis'); return; }
    if (isNaN(prixNum) || prixNum < 0) { setError('Prix kWh invalide'); return; }
    setSaving(true); setError(null);
    await supabase.from('electricity_period_settings').insert({
      user_id: userId, name: newRow.name.trim(), prix_kwh: prixNum, color: newRow.color,
      position: periods.length,
    });
    setSaving(false);
    setAdding(false);
    setNewRow(emptyEdit());
    fetch();
  };

  const deletePeriod = async (id: string) => {
    if (!confirm('Supprimer cette période tarifaire ?')) return;
    await supabase.from('electricity_period_settings').delete().eq('id', id);
    fetch();
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6">
      <div className="flex items-center justify-between mb-5">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-yellow-100 flex items-center justify-center">
            <Zap className="w-4 h-4 text-yellow-600" />
          </div>
          <div>
            <h3 className="font-semibold text-slate-800 text-sm">Périodes d'électricité</h3>
            <p className="text-xs text-slate-400 mt-0.5">Définissez les tranches horaires et leur prix au kWh</p>
          </div>
        </div>
        {!adding && (
          <button onClick={() => { setAdding(true); setNewRow(emptyEdit()); setError(null); }}
            className="flex items-center gap-1.5 text-xs font-medium text-yellow-700 bg-yellow-50 hover:bg-yellow-100 px-3 py-1.5 rounded-lg transition-colors">
            <Plus className="w-3.5 h-3.5" /> Nouvelle période
          </button>
        )}
      </div>

      {error && (
        <div className="mb-3 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">{error}</div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <div className="w-6 h-6 border-2 border-yellow-400 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : (
        <div className="space-y-2">
          {periods.length === 0 && !adding && (
            <div className="text-center py-8 bg-slate-50 rounded-xl border border-dashed border-slate-200">
              <Zap className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm text-slate-400">Aucune période configurée</p>
              <p className="text-xs text-slate-400 mt-1">Ajoutez des tranches comme "Heures de pointe" avec leur tarif</p>
            </div>
          )}

          {periods.map(p => (
            <div key={p.id}
              className="flex items-center gap-3 px-4 py-3 bg-slate-50 rounded-xl border border-slate-100 hover:border-slate-200 transition-colors group">
              {editingId === p.id ? (
                <>
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: editRow.color }} />
                  <div className="flex-1 flex items-center gap-2 flex-wrap">
                    <input
                      type="text"
                      value={editRow.name}
                      onChange={e => setEditRow(r => ({ ...r, name: e.target.value }))}
                      placeholder="Nom de la période"
                      className="px-2 py-1 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-yellow-400 min-w-[140px]"
                    />
                    <div className="flex items-center gap-1">
                      <input
                        type="number" min={0} step={0.0001}
                        value={editRow.prix_kwh}
                        onChange={e => setEditRow(r => ({ ...r, prix_kwh: e.target.value }))}
                        placeholder="Prix/kWh"
                        className="w-24 px-2 py-1 border border-slate-200 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-yellow-400"
                      />
                      <span className="text-xs text-slate-400">FCFA/kWh</span>
                    </div>
                    <div className="flex gap-1">
                      {PRESET_COLORS.map(c => (
                        <button key={c} type="button"
                          onClick={() => setEditRow(r => ({ ...r, color: c }))}
                          className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${editRow.color === c ? 'border-slate-600 scale-110' : 'border-transparent'}`}
                          style={{ backgroundColor: c }} />
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button onClick={() => saveEdit(p.id)} disabled={saving}
                      className="p-1.5 bg-green-100 hover:bg-green-200 text-green-700 rounded-lg transition-colors">
                      <Check className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={cancelEdit}
                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: p.color }} />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-800 truncate">{p.name}</p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <span className="text-sm font-bold text-yellow-700">{Number(p.prix_kwh).toLocaleString('fr-FR', { maximumFractionDigits: 4 })}</span>
                    <span className="text-xs text-slate-400 ml-1">FCFA/kWh</span>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                    <button onClick={() => startEdit(p)}
                      className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={() => deletePeriod(p.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </>
              )}
            </div>
          ))}

          {/* Add new row */}
          {adding && (
            <div className="flex items-center gap-3 px-4 py-3 bg-yellow-50 rounded-xl border border-yellow-200">
              <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ backgroundColor: newRow.color }} />
              <div className="flex-1 flex items-center gap-2 flex-wrap">
                <input
                  type="text"
                  value={newRow.name}
                  onChange={e => setNewRow(r => ({ ...r, name: e.target.value }))}
                  placeholder="Ex : Heures de pointe"
                  autoFocus
                  className="px-2 py-1 border border-yellow-300 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-yellow-400 min-w-[160px]"
                />
                <div className="flex items-center gap-1">
                  <input
                    type="number" min={0} step={0.0001}
                    value={newRow.prix_kwh}
                    onChange={e => setNewRow(r => ({ ...r, prix_kwh: e.target.value }))}
                    placeholder="Prix/kWh"
                    className="w-24 px-2 py-1 border border-yellow-300 rounded-lg text-xs text-right focus:outline-none focus:ring-2 focus:ring-yellow-400"
                  />
                  <span className="text-xs text-slate-400">FCFA/kWh</span>
                </div>
                <div className="flex gap-1">
                  {PRESET_COLORS.map(c => (
                    <button key={c} type="button"
                      onClick={() => setNewRow(r => ({ ...r, color: c }))}
                      className={`w-5 h-5 rounded-full border-2 transition-transform hover:scale-110 ${newRow.color === c ? 'border-slate-600 scale-110' : 'border-transparent'}`}
                      style={{ backgroundColor: c }} />
                  ))}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button onClick={saveNew} disabled={saving}
                  className="p-1.5 bg-green-100 hover:bg-green-200 text-green-700 rounded-lg transition-colors">
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => { setAdding(false); setNewRow(emptyEdit()); setError(null); }}
                  className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
