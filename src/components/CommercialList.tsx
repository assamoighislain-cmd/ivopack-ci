import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Commercial } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { Plus, Search, Phone, Mail, MapPin, MoreHorizontal, Edit3, Trash2, Users, Link2, Unlink, X } from 'lucide-react';
import type { UserProfile } from '../hooks/useAuth';

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

export default function CommercialList(_props: Props) {
  const { user, refreshProfile } = useAuth();
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [userProfiles, setUserProfiles] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', zone: '', auth_user_id: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [clientCounts, setClientCounts] = useState<Record<string, number>>({});

  const fetchCommercials = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('commercials').select('*').order('name');
    if (!error && data) setCommercials(data as Commercial[]);
    setLoading(false);
  }, []);

  const fetchUserProfiles = useCallback(async () => {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .eq('role', 'commercial')
      .order('email');
    if (data) setUserProfiles(data as UserProfile[]);
  }, []);

  const fetchClientCounts = useCallback(async () => {
    const { data } = await supabase.from('clients').select('commercial_id');
    if (data) {
      const counts: Record<string, number> = {};
      data.forEach((c: { commercial_id: string | null }) => {
        if (c.commercial_id) counts[c.commercial_id] = (counts[c.commercial_id] || 0) + 1;
      });
      setClientCounts(counts);
    }
  }, []);

  useEffect(() => {
    fetchCommercials();
    fetchClientCounts();
    fetchUserProfiles();
  }, [fetchCommercials, fetchClientCounts, fetchUserProfiles]);

  const linkedUserIds = new Set(commercials.map(c => c.auth_user_id).filter(Boolean));

  const openAdd = () => {
    setEditId(null);
    setForm({ name: '', email: '', phone: '', zone: '', auth_user_id: '' });
    setError(null);
    setShowForm(true);
  };

  const openEdit = (c: Commercial) => {
    setEditId(c.id);
    setForm({
      name: c.name,
      email: c.email ?? '',
      phone: c.phone ?? '',
      zone: c.zone ?? '',
      auth_user_id: c.auth_user_id ?? '',
    });
    setError(null);
    setShowForm(true);
    setMenuOpen(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);

    const payload = {
      name: form.name,
      email: form.email || null,
      phone: form.phone || null,
      zone: form.zone || null,
      auth_user_id: form.auth_user_id || null,
    };

    const result = editId
      ? await supabase.from('commercials').update(payload).eq('id', editId)
      : await supabase.from('commercials').insert({ ...payload, user_id: user!.id });

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setShowForm(false);
    await fetchCommercials();
    fetchClientCounts();
    refreshProfile();
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce commercial ? Cette action est irréversible.')) { setMenuOpen(null); return; }
    await supabase.from('commercials').delete().eq('id', id);
    setCommercials(prev => prev.filter(c => c.id !== id));
    setMenuOpen(null);
    fetchClientCounts();
  };

  const filtered = commercials.filter(c => {
    if (!search) return true;
    const q = search.toLowerCase();
    return (
      c.name.toLowerCase().includes(q) ||
      (c.email?.toLowerCase() ?? '').includes(q) ||
      (c.zone?.toLowerCase() ?? '').includes(q)
    );
  });

  const getLinkedUser = (c: Commercial) =>
    userProfiles.find(u => u.id === c.auth_user_id);

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Commerciaux</h1>
          <p className="text-slate-500 text-sm mt-0.5">{commercials.length} commercial{commercials.length !== 1 ? 'aux' : ''}</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nouveau commercial
          </button>
        </div>
      </div>

      <div className="relative mb-6">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Rechercher un commercial..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Users className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun commercial trouve</p>
          <button onClick={openAdd} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">
            Ajouter votre premier commercial
          </button>
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map((c) => {
            const linkedUser = getLinkedUser(c);
            return (
              <div key={c.id} className="bg-white rounded-xl border border-slate-200 p-4 hover:shadow-md hover:border-slate-300 transition-all">
                <div className="flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-accent-100 flex items-center justify-center flex-shrink-0 text-accent-700 font-semibold text-sm">
                    {c.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-slate-800 truncate">{c.name}</h3>
                      <span className="bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full text-xs font-medium">
                        {clientCounts[c.id] || 0} client{(clientCounts[c.id] || 0) !== 1 ? 's' : ''}
                      </span>
                      {linkedUser ? (
                        <span className="flex items-center gap-1 bg-emerald-50 text-emerald-700 border border-emerald-200 px-2 py-0.5 rounded-full text-xs font-medium">
                          <Link2 className="w-3 h-3" />
                          {linkedUser.full_name || linkedUser.email}
                        </span>
                      ) : (
                        <span className="flex items-center gap-1 bg-slate-50 text-slate-400 border border-slate-200 px-2 py-0.5 rounded-full text-xs">
                          <Unlink className="w-3 h-3" />
                          Non lie
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-1.5 text-sm text-slate-500">
                      {c.email && (
                        <span className="flex items-center gap-1"><Mail className="w-3.5 h-3.5" />{c.email}</span>
                      )}
                      {c.phone && (
                        <span className="flex items-center gap-1"><Phone className="w-3.5 h-3.5" />{c.phone}</span>
                      )}
                      {c.zone && (
                        <span className="flex items-center gap-1"><MapPin className="w-3.5 h-3.5" />{c.zone}</span>
                      )}
                    </div>
                  </div>
                  <div className="relative flex-shrink-0">
                    <button
                      onClick={() => setMenuOpen(menuOpen === c.id ? null : c.id)}
                      className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <MoreHorizontal className="w-4 h-4" />
                    </button>
                    {menuOpen === c.id && (
                      <div className="absolute right-0 top-10 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-10 min-w-[160px]">
                        <button
                          onClick={() => openEdit(c)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="w-4 h-4" />Modifier
                        </button>
                        <hr className="my-1 border-slate-100" />
                        <button
                          onClick={() => handleDelete(c.id)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
                        >
                          <Trash2 className="w-4 h-4" />Supprimer
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-800 mb-4">
              {editId ? 'Modifier le commercial' : 'Nouveau commercial'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom *</label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm(p => ({ ...p, name: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Nom complet"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Email</label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm(p => ({ ...p, email: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="email@exemple.com"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Telephone</label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm(p => ({ ...p, phone: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="+225 XX XX XX XX"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Zone</label>
                <input
                  type="text"
                  value={form.zone}
                  onChange={(e) => setForm(p => ({ ...p, zone: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  placeholder="Zone de couverture"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">
                  <span className="flex items-center gap-1.5"><Link2 className="w-4 h-4" />Compte utilisateur lie</span>
                </label>
                <select
                  value={form.auth_user_id}
                  onChange={(e) => setForm(p => ({ ...p, auth_user_id: e.target.value }))}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                >
                  <option value="">Aucun compte lie</option>
                  {userProfiles
                    .filter(u => !linkedUserIds.has(u.id) || u.id === form.auth_user_id)
                    .map(u => (
                      <option key={u.id} value={u.id}>
                        {u.full_name ? `${u.full_name} (${u.email})` : u.email}
                      </option>
                    ))}
                </select>
                <p className="text-xs text-slate-400 mt-1">Seuls les utilisateurs avec le role "Commercial" sont affiches.</p>
              </div>
              {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50"
                >
                  {saving ? 'Enregistrement...' : editId ? 'Enregistrer' : 'Creer'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
