import { useEffect, useState, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth, UserProfile, UserRole } from '../hooks/useAuth';
import { useCompanySettings } from '../hooks/useCompanySettings';
import { UserPlus, Trash2, Shield, X, Check, AlertCircle, Pencil, Save, ImagePlus, Loader2, Trash } from 'lucide-react';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string;

const ROLES: { value: UserRole; label: string; color: string; bg: string }[] = [
  { value: 'admin',            label: 'Administrateur',    color: 'text-red-700',     bg: 'bg-red-50 border-red-200' },
  { value: 'assistante_direction', label: 'Assistante de Direction', color: 'text-purple-700', bg: 'bg-purple-50 border-purple-200' },
  { value: 'commercial',       label: 'Commercial',        color: 'text-blue-700',    bg: 'bg-blue-50 border-blue-200' },
  { value: 'stock',            label: 'Gestion Stock',     color: 'text-emerald-700', bg: 'bg-emerald-50 border-emerald-200' },
  { value: 'agent_production', label: 'Agent Production',  color: 'text-orange-700',  bg: 'bg-orange-50 border-orange-200' },
  { value: 'maintenancier',    label: 'Maintenancier',     color: 'text-teal-700',    bg: 'bg-teal-50 border-teal-200' },
  { value: 'technicien',       label: 'Technicien',        color: 'text-orange-700',  bg: 'bg-orange-50 border-orange-200' },
  { value: 'viewer',           label: 'Observateur',       color: 'text-slate-600',   bg: 'bg-slate-50 border-slate-200' },
  { value: 'livreur',          label: 'Livreur',           color: 'text-blue-700',    bg: 'bg-blue-50 border-blue-200' },
];

const roleInfo = (role: UserRole) => ROLES.find(r => r.value === role)!;

export default function UserManagement() {
  const { user: currentUser } = useAuth();
  const { logoUrl, updateLogoUrl } = useCompanySettings();
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newFullName, setNewFullName] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('commercial');

  const [editingName, setEditingName] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');

  const [logoUploading, setLogoUploading] = useState(false);
  const [logoError, setLogoError] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  const fetchUsers = async () => {
    const { data } = await supabase
      .from('user_profiles')
      .select('*')
      .order('created_at', { ascending: true });
    setUsers(data ?? []);
    setLoading(false);
  };

  useEffect(() => { fetchUsers(); }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const { data: { session } } = await supabase.auth.getSession();
    const res = await fetch(`${SUPABASE_URL}/functions/v1/create-user`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${session?.access_token}`,
      },
      body: JSON.stringify({
        email: newEmail,
        password: newPassword,
        role: newRole,
        full_name: newFullName || null,
      }),
    });
    const json = await res.json();
    setSubmitting(false);

    if (!res.ok || json.error) {
      setError(json.error ?? 'Erreur lors de la creation');
    } else {
      setSuccess('Utilisateur cree avec succes.');
      setNewEmail(''); setNewPassword(''); setNewFullName(''); setNewRole('commercial');
      setShowForm(false);
      setTimeout(() => setSuccess(null), 3000);
      // Small delay to let the trigger + update propagate
      setTimeout(() => fetchUsers(), 500);
    }
  };

  const handleRoleChange = async (userId: string, role: UserRole) => {
    if (userId === currentUser?.id) {
      setError('Vous ne pouvez pas modifier votre propre role.');
      setTimeout(() => setError(null), 4000);
      return;
    }
    const { error, data } = await supabase
      .from('user_profiles')
      .update({ role, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select('id')
      .single();
    if (error || !data) {
      const msg = error?.message?.includes('modifier votre propre role')
        ? 'Vous ne pouvez pas modifier votre propre role.'
        : 'Impossible de modifier le role. Verifiez vos permissions.';
      setError(msg);
      setTimeout(() => setError(null), 4000);
      return;
    }
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, role } : u));
  };

  const startEditName = (u: UserProfile) => {
    setEditingName(u.id);
    setEditNameValue(u.full_name ?? '');
  };

  const saveEditName = async (userId: string) => {
    const trimmed = editNameValue.trim();
    const { error, data } = await supabase
      .from('user_profiles')
      .update({ full_name: trimmed || null, updated_at: new Date().toISOString() })
      .eq('id', userId)
      .select('id')
      .single();
    if (error || !data) {
      setError('Impossible de modifier le nom. Verifiez vos permissions.');
      setTimeout(() => setError(null), 4000);
      setEditingName(null);
      return;
    }
    setUsers(prev => prev.map(u => u.id === userId ? { ...u, full_name: trimmed || null } : u));
    setEditingName(null);
  };

  const handleDelete = async (userId: string) => {
    if (userId === currentUser?.id) return;
    if (!confirm('Supprimer cet utilisateur ? Cette action est irreversible.')) return;
    const { error } = await supabase.from('user_profiles').delete().eq('id', userId);
    if (error) {
      setError('Impossible de supprimer cet utilisateur.');
      setTimeout(() => setError(null), 4000);
      return;
    }
    setUsers(prev => prev.filter(u => u.id !== userId));
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLogoError(null);
    setLogoUploading(true);

    // Local preview
    const reader = new FileReader();
    reader.onload = (ev) => setLogoPreview(ev.target?.result as string);
    reader.readAsDataURL(file);

    const ext = file.name.split('.').pop() ?? 'png';
    const filename = `logo-${Date.now()}.${ext}`;

    const { error: uploadError } = await supabase.storage
      .from('company-assets')
      .upload(filename, file, { upsert: true, contentType: file.type });

    if (uploadError) {
      setLogoError('Erreur lors du telechargement : ' + uploadError.message);
      setLogoUploading(false);
      return;
    }

    const { data: urlData } = supabase.storage.from('company-assets').getPublicUrl(filename);
    await updateLogoUrl(urlData.publicUrl);
    setLogoPreview(null);
    setLogoUploading(false);
    if (logoInputRef.current) logoInputRef.current.value = '';
  };

  const handleLogoRemove = async () => {
    if (!confirm('Supprimer le logo ? Il sera remplace par l\'icone par defaut.')) return;
    await updateLogoUrl(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-800">Utilisateurs</h2>
          <p className="text-sm text-slate-500 mt-0.5">{users.length} utilisateur{users.length > 1 ? 's' : ''}</p>
        </div>
        <button
          onClick={() => { setShowForm(true); setError(null); }}
          className="flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors"
        >
          <UserPlus className="w-4 h-4" />
          Nouvel utilisateur
        </button>
      </div>

      {success && (
        <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl px-4 py-3 text-sm">
          <Check className="w-4 h-4 flex-shrink-0" />
          {success}
        </div>
      )}

      {showForm && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <Shield className="w-4 h-4 text-primary-600" />
              Creer un utilisateur
            </h3>
            <button onClick={() => { setShowForm(false); setError(null); }} className="text-slate-400 hover:text-slate-600">
              <X className="w-5 h-5" />
            </button>
          </div>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Nom complet</label>
                <input
                  type="text"
                  value={newFullName}
                  onChange={e => setNewFullName(e.target.value)}
                  placeholder="Jean Dupont"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Email</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={e => setNewEmail(e.target.value)}
                  placeholder="email@exemple.com"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Mot de passe</label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Min. 8 caracteres"
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Role</label>
                <select
                  value={newRole}
                  onChange={e => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all bg-white"
                >
                  {ROLES.map(r => (
                    <option key={r.value} value={r.value}>{r.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {error && (
              <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                {error}
              </div>
            )}

            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => { setShowForm(false); setError(null); }}
                className="flex-1 border border-slate-200 text-slate-700 hover:bg-slate-50 font-medium py-2.5 rounded-xl transition-colors text-sm"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50 text-sm"
              >
                {submitting ? 'Creation...' : 'Creer'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Mobile: card layout */}
      <div className="sm:hidden space-y-3">
        {loading ? (
          <div className="flex items-center justify-center py-16 bg-white border border-slate-200 rounded-2xl">
            <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-sm bg-white border border-slate-200 rounded-2xl">Aucun utilisateur</div>
        ) : users.map(u => {
          const ri = roleInfo(u.role);
          const isSelf = u.id === currentUser?.id;
          return (
            <div key={u.id} className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm flex-shrink-0">
                  {(u.full_name || u.email).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  {editingName === u.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        autoFocus
                        value={editNameValue}
                        onChange={e => setEditNameValue(e.target.value)}
                        onKeyDown={e => { if (e.key === 'Enter') saveEditName(u.id); if (e.key === 'Escape') setEditingName(null); }}
                        className="text-sm border border-primary-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary-500 w-full"
                        placeholder="Nom complet"
                      />
                      <button onClick={() => saveEditName(u.id)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors flex-shrink-0">
                        <Save className="w-4 h-4" />
                      </button>
                      <button onClick={() => setEditingName(null)} className="p-1 text-slate-400 hover:bg-slate-50 rounded-lg transition-colors flex-shrink-0">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-medium text-slate-800 truncate">{u.full_name || <span className="text-slate-400 italic">Sans nom</span>}</p>
                      <button onClick={() => startEditName(u)} className="p-1 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded transition-all flex-shrink-0">
                        <Pencil className="w-3 h-3" />
                      </button>
                      {isSelf && <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full font-medium flex-shrink-0">Vous</span>}
                    </div>
                  )}
                  <p className="text-xs text-slate-500 truncate mb-2">{u.email}</p>
                  <select
                    value={u.role}
                    onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
                    disabled={isSelf}
                    className={`w-full text-sm font-medium px-3 py-2.5 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 ${ri.bg} ${ri.color} ${isSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                  >
                    {ROLES.map(r => (
                      <option key={r.value} value={r.value}>{r.label}</option>
                    ))}
                  </select>
                </div>
                {!isSelf && (
                  <button
                    onClick={() => handleDelete(u.id)}
                    className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors flex-shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Desktop: table layout */}
      <div className="hidden sm:block bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        {loading ? (
          <div className="flex items-center justify-center py-16">
            <div className="w-6 h-6 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : users.length === 0 ? (
          <div className="text-center py-16 text-slate-400 text-sm">Aucun utilisateur</div>
        ) : (
          <table className="w-full">
            <thead className="bg-slate-50 border-b border-slate-200">
              <tr>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Utilisateur</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Role</th>
                <th className="text-left px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">Cree le</th>
                <th className="px-6 py-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map(u => {
                const ri = roleInfo(u.role);
                const isSelf = u.id === currentUser?.id;
                return (
                  <tr key={u.id} className="hover:bg-slate-50 transition-colors">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm flex-shrink-0">
                          {(u.full_name || u.email).charAt(0).toUpperCase()}
                        </div>
                        <div className="min-w-0">
                          {editingName === u.id ? (
                            <div className="flex items-center gap-2">
                              <input
                                autoFocus
                                value={editNameValue}
                                onChange={e => setEditNameValue(e.target.value)}
                                onKeyDown={e => { if (e.key === 'Enter') saveEditName(u.id); if (e.key === 'Escape') setEditingName(null); }}
                                className="text-sm border border-primary-300 rounded-lg px-2 py-1 focus:outline-none focus:ring-2 focus:ring-primary-500 w-36"
                                placeholder="Nom complet"
                              />
                              <button onClick={() => saveEditName(u.id)} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded-lg transition-colors">
                                <Save className="w-4 h-4" />
                              </button>
                              <button onClick={() => setEditingName(null)} className="p-1 text-slate-400 hover:bg-slate-50 rounded-lg transition-colors">
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5 group/name">
                              <p className="text-sm font-medium text-slate-800">{u.full_name || <span className="text-slate-400 italic">Sans nom</span>}</p>
                              <button onClick={() => startEditName(u)} className="opacity-0 group-hover/name:opacity-100 p-1 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded transition-all">
                                <Pencil className="w-3 h-3" />
                              </button>
                            </div>
                          )}
                          <p className="text-xs text-slate-500">{u.email}</p>
                        </div>
                        {isSelf && (
                          <span className="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full font-medium">Vous</span>
                        )}
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <select
                        value={u.role}
                        onChange={e => handleRoleChange(u.id, e.target.value as UserRole)}
                        disabled={isSelf}
                        className={`text-xs font-medium px-3 py-2 rounded-lg border transition-colors focus:outline-none focus:ring-2 focus:ring-primary-500 min-w-[140px] ${ri.bg} ${ri.color} ${isSelf ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                      >
                        {ROLES.map(r => (
                          <option key={r.value} value={r.value}>{r.label}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-sm text-slate-500">
                        {new Date(u.created_at).toLocaleDateString('fr-FR')}
                      </span>
                    </td>
                    <td className="px-6 py-4 text-right">
                      {!isSelf && (
                        <button
                          onClick={() => handleDelete(u.id)}
                          className="p-2 text-slate-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>

      {/* Logo section */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 shadow-sm">
        <h3 className="text-sm font-bold text-slate-800 mb-1 flex items-center gap-2">
          <ImagePlus className="w-4 h-4 text-primary-600" />
          Logo de l'entreprise
        </h3>
        <p className="text-xs text-slate-500 mb-5">Affiché dans la barre latérale et sur les bons de livraison. Formats : JPG, PNG, WebP, SVG (max 5 Mo).</p>

        <div className="flex items-center gap-6">
          {/* Preview */}
          <div className="w-24 h-24 rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50 flex items-center justify-center overflow-hidden flex-shrink-0">
            {logoUploading ? (
              <Loader2 className="w-6 h-6 text-primary-500 animate-spin" />
            ) : (logoPreview || logoUrl) ? (
              <img src={logoPreview || logoUrl!} alt="Logo" className="w-full h-full object-contain p-2" />
            ) : (
              <div className="text-center">
                <ImagePlus className="w-6 h-6 text-slate-300 mx-auto mb-1" />
                <p className="text-xs text-slate-400">Aucun logo</p>
              </div>
            )}
          </div>

          {/* Actions */}
          <div className="space-y-3">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,image/svg+xml"
              onChange={handleLogoUpload}
              className="hidden"
              id="logo-upload-input"
            />
            <label
              htmlFor="logo-upload-input"
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${logoUploading ? 'bg-slate-100 text-slate-400 pointer-events-none' : 'bg-primary-600 hover:bg-primary-700 text-white'}`}
            >
              {logoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
              {logoUploading ? 'Envoi en cours...' : logoUrl ? 'Changer le logo' : 'Télécharger un logo'}
            </label>
            {logoUrl && !logoUploading && (
              <button
                onClick={handleLogoRemove}
                className="flex items-center gap-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-50 px-3 py-1.5 rounded-lg transition-colors"
              >
                <Trash className="w-3.5 h-3.5" />
                Supprimer le logo
              </button>
            )}
          </div>
        </div>

        {logoError && (
          <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm mt-4">
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
            {logoError}
          </div>
        )}
      </div>

      <div className="bg-slate-50 border border-slate-200 rounded-2xl p-5">
        <h4 className="text-sm font-semibold text-slate-700 mb-3">Permissions par role</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { role: 'admin' as UserRole,      perms: ['Tout gerer', 'Creer des utilisateurs', 'Modifier les roles'] },
            { role: 'commercial' as UserRole,  perms: ['Clients', 'Commandes', 'Livraisons', 'Commerciaux'] },
            { role: 'stock' as UserRole,       perms: ['Produits', 'Stock', 'Tableau de bord', 'Gestion usine (besoins)'] },
            { role: 'technicien' as UserRole,  perms: ['Ordres de fabrication', 'Rapports de production', 'Besoins de stock'] },
            { role: 'viewer' as UserRole,      perms: ['Tableau de bord (lecture seule)', 'Commandes (lecture seule)'] },
            { role: 'livreur' as UserRole,     perms: ['Voir ses commandes assignees', 'Marquer en route / livree'] },
          ].map(({ role, perms }) => {            const ri = roleInfo(role);
            return (
              <div key={role} className={`rounded-xl border p-3 ${ri.bg}`}>
                <p className={`text-xs font-semibold mb-2 ${ri.color}`}>{ri.label}</p>
                <ul className="space-y-0.5">
                  {perms.map(p => (
                    <li key={p} className={`text-xs flex items-center gap-1.5 ${ri.color} opacity-80`}>
                      <Check className="w-3 h-3 flex-shrink-0" />
                      {p}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
