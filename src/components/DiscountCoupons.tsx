import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { DiscountCoupon, DiscountCouponAssignment, DiscountCouponInsert } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import {
  Ticket, Plus, Search, X, Loader2, AlertCircle, Check, Calendar,
  Percent, Users, Trash2, Power, Send, ChevronRight, MessageCircle,
} from 'lucide-react';

type ClientRow = { id: string; name: string; phone: string | null; whatsapp: string | null; commune: string | null };

function normalizeWhatsapp(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.startsWith('225') && digits.length >= 11) return digits;
  if (digits.startsWith('0') && digits.length === 10) return '225' + digits.slice(1);
  return digits;
}

function buildCouponMessage(c: DiscountCoupon): string {
  return (
    `Bonjour,\n\n` +
    `Vous bénéficiez d'un bon de réduction *${c.code}* :\n` +
    `🎁 *-${c.percentage}%* sur votre prochaine commande\n` +
    `📝 ${c.label}\n` +
    `📅 Valable du ${formatDate(c.valid_from)} au ${formatDate(c.valid_until)}\n\n` +
    `Présentez ce code lors de votre commande pour en profiter !\n\n` +
    `Merci de votre confiance.`
  );
}

function openWhatsappForCoupon(whatsapp: string, coupon: DiscountCoupon) {
  const url = `https://wa.me/${normalizeWhatsapp(whatsapp)}?text=${encodeURIComponent(buildCouponMessage(coupon))}`;
  window.open(url, '_blank', 'noopener,noreferrer');
}

function generateCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return `PROMO-${s}`;
}

function formatDate(d: string): string {
  try { return new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' }); }
  catch { return d; }
}

function statusOf(c: DiscountCoupon): { label: string; cls: string } {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const from = new Date(c.valid_from);
  const until = new Date(c.valid_until);
  if (!c.active) return { label: 'Désactivé', cls: 'bg-slate-100 text-slate-600' };
  if (today < from) return { label: 'À venir', cls: 'bg-blue-100 text-blue-700' };
  if (today > until) return { label: 'Expiré', cls: 'bg-red-100 text-red-700' };
  if (c.max_uses != null && c.used_count >= c.max_uses) return { label: 'Épuisé', cls: 'bg-amber-100 text-amber-700' };
  return { label: 'Actif', cls: 'bg-emerald-100 text-emerald-700' };
}

export default function DiscountCoupons() {
  const { user } = useAuth();
  const [coupons, setCoupons] = useState<DiscountCoupon[]>([]);
  const [assignments, setAssignments] = useState<DiscountCouponAssignment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<DiscountCoupon | null>(null);
  const [showAssign, setShowAssign] = useState<DiscountCoupon | null>(null);
  const [selectedCouponId, setSelectedCouponId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [cRes, aRes] = await Promise.all([
      supabase.from('discount_coupons').select('*').order('created_at', { ascending: false }),
      supabase.from('discount_coupon_assignments')
        .select('*, clients(id, name, phone, whatsapp, commune), discount_coupons(id, code, label, percentage, valid_until)')
        .order('assigned_at', { ascending: false }),
    ]);
    if (cRes.error) setError(cRes.error.message);
    if (aRes.error) setError(aRes.error.message);
    setCoupons((cRes.data ?? []) as DiscountCoupon[]);
    setAssignments((aRes.data ?? []) as DiscountCouponAssignment[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const flash = (msg: string) => { setSuccess(msg); setTimeout(() => setSuccess(null), 3000); };

  const filtered = coupons.filter(c => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.code.toLowerCase().includes(q) || c.label.toLowerCase().includes(q);
  });

  const assignmentsFor = (couponId: string) => assignments.filter(a => a.coupon_id === couponId);
  const assignmentsForSelected = selectedCouponId ? assignmentsFor(selectedCouponId) : assignments;

  const handleToggleActive = async (c: DiscountCoupon) => {
    const { error: e } = await supabase.from('discount_coupons')
      .update({ active: !c.active, updated_at: new Date().toISOString() }).eq('id', c.id);
    if (e) { setError(e.message); return; }
    flash(c.active ? 'Bon désactivé' : 'Bon activé');
    load();
  };

  const handleDelete = async (c: DiscountCoupon) => {
    if (!confirm(`Supprimer le bon "${c.code}" ? Les assignations seront aussi supprimées.`)) return;
    const { error: e } = await supabase.from('discount_coupons').delete().eq('id', c.id);
    if (e) { setError(e.message); return; }
    flash('Bon supprimé');
    load();
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Ticket className="w-6 h-6 text-primary-600" />
            Bons de réduction
          </h1>
          <p className="text-slate-500 text-sm mt-0.5">
            Créez des bons en pourcentage et assignez-les à vos clients.
          </p>
        </div>
        <button
          onClick={() => { setEditing(null); setShowForm(true); }}
          className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors text-sm shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Nouveau bon
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-4 py-3 text-sm">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <div className="flex-1">{error}</div>
          <button onClick={() => setError(null)} className="text-red-400 hover:text-red-700"><X className="w-4 h-4" /></button>
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl px-4 py-3 text-sm">
          <Check className="w-4 h-4 flex-shrink-0" />
          {success}
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 flex items-center gap-3">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher (code, libellé)..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>
          <span className="text-xs text-slate-400">{filtered.length} bon{filtered.length > 1 ? 's' : ''}</span>
        </div>

        {filtered.length === 0 ? (
          <div className="py-16 text-center">
            <Ticket className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <p className="text-slate-500 text-sm">Aucun bon de réduction créé pour l'instant.</p>
            <p className="text-slate-400 text-xs mt-1">Cliquez sur « Nouveau bon » pour commencer.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {filtered.map(c => {
              const st = statusOf(c);
              const count = assignmentsFor(c.id).length;
              const usedCount = assignmentsFor(c.id).filter(a => a.used_at).length;
              return (
                <div key={c.id} className="p-4 hover:bg-slate-50/70 transition-colors">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <button
                      onClick={() => setSelectedCouponId(selectedCouponId === c.id ? null : c.id)}
                      className="flex-1 flex items-center gap-3 text-left min-w-0"
                    >
                      <div className="w-11 h-11 rounded-xl bg-primary-50 flex items-center justify-center flex-shrink-0">
                        <Percent className="w-5 h-5 text-primary-600" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-semibold text-slate-800 text-sm">{c.code}</span>
                          <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${st.cls}`}>{st.label}</span>
                          <span className="text-sm font-bold text-primary-700">-{c.percentage}%</span>
                        </div>
                        <p className="text-sm text-slate-600 truncate">{c.label}</p>
                        <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" />
                          {formatDate(c.valid_from)} → {formatDate(c.valid_until)}
                          {c.max_uses != null && <span className="ml-2">· {c.used_count}/{c.max_uses} utilisés</span>}
                        </p>
                      </div>
                      <ChevronRight className={`w-4 h-4 text-slate-400 transition-transform ${selectedCouponId === c.id ? 'rotate-90' : ''}`} />
                    </button>
                    <div className="flex items-center gap-2 sm:flex-shrink-0">
                      <button
                        onClick={() => setShowAssign(c)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-2 rounded-lg transition-colors"
                        title="Assigner à des clients"
                      >
                        <Users className="w-3.5 h-3.5" />
                        Clients
                        {count > 0 && <span className="font-semibold bg-blue-600 text-white rounded-full px-1.5 py-0.5 text-[10px]">{count}</span>}
                      </button>
                      <button
                        onClick={() => { setEditing(c); setShowForm(true); }}
                        className="text-xs font-medium text-slate-600 hover:text-slate-800 bg-slate-100 hover:bg-slate-200 px-3 py-2 rounded-lg transition-colors"
                      >
                        Modifier
                      </button>
                      <button
                        onClick={() => handleToggleActive(c)}
                        title={c.active ? 'Désactiver' : 'Activer'}
                        className={`p-2 rounded-lg transition-colors ${c.active ? 'text-emerald-600 hover:bg-emerald-50' : 'text-slate-400 hover:bg-slate-100'}`}
                      >
                        <Power className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() => handleDelete(c)}
                        title="Supprimer"
                        className="p-2 rounded-lg text-red-500 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {selectedCouponId === c.id && (
                    <div className="mt-4 pt-4 border-t border-slate-100">
                      <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
                        <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Clients assignés ({count})
                        </p>
                        <div className="flex items-center gap-2">
                          {(() => {
                            const assignable = assignmentsFor(c.id).filter(a => !a.used_at && a.clients?.whatsapp);
                            if (assignable.length === 0) return null;
                            return (
                              <button
                                onClick={() => {
                                  if (assignable.length === 1) {
                                    openWhatsappForCoupon(assignable[0].clients!.whatsapp!, c);
                                  } else {
                                    const first = assignable[0];
                                    openWhatsappForCoupon(first.clients!.whatsapp!, c);
                                    flash(`${assignable.length} clients à notifier — ouvrez chaque discussion puis cliquez sur l'icône WhatsApp de chaque client.`);
                                  }
                                }}
                                className="text-xs font-medium text-green-600 hover:text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-colors"
                                title="Envoyer le bon par WhatsApp"
                              >
                                <MessageCircle className="w-3.5 h-3.5" />
                                {assignable.length === 1 ? 'Envoyer WhatsApp' : `Envoyer WhatsApp (${assignable.length})`}
                              </button>
                            );
                          })()}
                          <button
                            onClick={() => setShowAssign(c)}
                            className="text-xs font-medium text-primary-600 hover:text-primary-700 flex items-center gap-1"
                          >
                            <Plus className="w-3 h-3" /> Ajouter
                          </button>
                        </div>
                      </div>
                      {count === 0 ? (
                        <p className="text-xs text-slate-400">Aucun client assigné pour le moment.</p>
                      ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                          {assignmentsFor(c.id).map(a => (
                            <div key={a.id} className="flex items-center gap-2 bg-slate-50 border border-slate-100 rounded-xl px-3 py-2">
                              <div className="flex-1 min-w-0">
                                <p className="text-sm text-slate-700 truncate">{a.clients?.name ?? '—'}</p>
                                <p className="text-xs text-slate-400 truncate">{a.clients?.commune ?? ''}</p>
                              </div>
                              {!a.used_at && a.clients?.whatsapp && (
                                <button
                                  onClick={() => openWhatsappForCoupon(a.clients!.whatsapp!, c)}
                                  className="text-green-500 hover:text-green-700 p-1 rounded-lg hover:bg-green-50 transition-colors"
                                  title={`Envoyer à ${a.clients?.name ?? ''}`}
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </button>
                              )}
                              {a.used_at ? (
                                <span className="text-xs font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">Utilisé</span>
                              ) : !a.clients?.whatsapp ? (
                                <span className="text-xs text-slate-300" title="Pas de numéro WhatsApp">—</span>
                              ) : (
                                <button
                                  onClick={async () => {
                                    if (!confirm(`Retirer le bon de ${a.clients?.name ?? 'ce client'} ?`)) return;
                                    const { error: e } = await supabase.from('discount_coupon_assignments').delete().eq('id', a.id);
                                    if (e) { setError(e.message); return; }
                                    flash('Assignation retirée');
                                    load();
                                  }}
                                  className="text-slate-300 hover:text-red-500 transition-colors"
                                  title="Retirer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                      {usedCount > 0 && (
                        <p className="text-xs text-slate-400 mt-3">{usedCount} client{usedCount > 1 ? 's ont' : ' a'} déjà utilisé ce bon.</p>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Toutes les assignations si aucun bon sélectionné */}
      {!selectedCouponId && assignments.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100">
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Assignations récentes ({assignments.length})
            </p>
          </div>
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {assignments.slice(0, 30).map(a => (
              <div key={a.id} className="px-4 py-2.5 flex items-center gap-3 text-sm">
                <Percent className="w-4 h-4 text-primary-500 flex-shrink-0" />
                <span className="font-mono text-xs text-slate-500">{a.discount_coupons?.code}</span>
                <span className="text-slate-700 flex-1 truncate">→ {a.clients?.name ?? '—'}</span>
                <span className="text-xs text-slate-400">{formatDate(a.assigned_at)}</span>
                {a.used_at
                  ? <span className="text-xs font-semibold text-emerald-600">Utilisé</span>
                  : <span className="text-xs text-slate-400">En attente</span>}
              </div>
            ))}
          </div>
        </div>
      )}

      {showForm && (
        <CouponForm
          editing={editing}
          onClose={() => setShowForm(false)}
          userId={user?.id ?? null}
          onSaved={() => { setShowForm(false); flash(editing ? 'Bon mis à jour' : 'Bon créé'); load(); }}
        />
      )}

      {showAssign && (
        <AssignModal
          coupon={showAssign}
          existing={assignmentsFor(showAssign.id)}
          onClose={() => setShowAssign(null)}
          onSaved={() => { setShowAssign(null); flash('Assignations enregistrées'); load(); }}
        />
      )}
    </div>
  );
}

// ─── Formulaire création/édition ──────────────────────────────────────────────

function CouponForm({
  editing, onClose, onSaved, userId,
}: {
  editing: DiscountCoupon | null;
  onClose: () => void;
  onSaved: () => void;
  userId: string | null;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const in30 = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
  const [code, setCode] = useState(editing?.code ?? generateCode());
  const [label, setLabel] = useState(editing?.label ?? '');
  const [percentage, setPercentage] = useState<number>(editing?.percentage ?? 10);
  const [validFrom, setValidFrom] = useState(editing?.valid_from ?? today);
  const [validUntil, setValidUntil] = useState(editing?.valid_until ?? in30);
  const [maxUses, setMaxUses] = useState<string>(editing?.max_uses != null ? String(editing.max_uses) : '');
  const [notes, setNotes] = useState(editing?.notes ?? '');
  const [active, setActive] = useState(editing?.active ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !label.trim()) { setError('Code et libellé sont obligatoires.'); return; }
    if (percentage <= 0 || percentage > 100) { setError('Le pourcentage doit être entre 1 et 100.'); return; }
    if (new Date(validUntil) < new Date(validFrom)) { setError('La date de fin doit être après la date de début.'); return; }
    if (!userId) { setError('Session invalide.'); return; }

    const payload: DiscountCouponInsert = {
      code: code.trim().toUpperCase(),
      label: label.trim(),
      percentage,
      valid_from: validFrom,
      valid_until: validUntil,
      max_uses: maxUses === '' ? null : Math.max(0, parseInt(maxUses, 10) || 0),
      notes: notes.trim() || null,
      active,
    };

    setSaving(true);
    let err: { message: string } | null = null;
    if (editing) {
      const r = await supabase.from('discount_coupons')
        .update({ ...payload, updated_at: new Date().toISOString() }).eq('id', editing.id);
      err = r.error;
    } else {
      const r = await supabase.from('discount_coupons').insert(payload);
      err = r.error;
    }
    setSaving(false);
    if (err) { setError(err.message); return; }
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Ticket className="w-5 h-5 text-primary-600" />
            {editing ? 'Modifier le bon' : 'Nouveau bon de réduction'}
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <form onSubmit={submit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Code *</label>
              <div className="flex gap-2">
                <input
                  value={code}
                  onChange={e => setCode(e.target.value)}
                  required
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-primary-500 uppercase"
                  placeholder="PROMO-XXXX"
                />
                <button
                  type="button"
                  onClick={() => setCode(generateCode())}
                  className="px-2.5 py-2 border border-slate-200 rounded-xl text-xs text-slate-500 hover:bg-slate-50 transition-colors"
                  title="Générer un code"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Pourcentage *</label>
              <div className="relative">
                <input
                  type="number" min={1} max={100} step={1}
                  value={percentage}
                  onChange={e => setPercentage(Number(e.target.value))}
                  required
                  className="w-full pr-8 px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
                <Percent className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Libellé *</label>
            <input
              value={label}
              onChange={e => setLabel(e.target.value)}
              required
              placeholder="Ex: Remise fin d'année"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Valable du *</label>
              <input
                type="date" value={validFrom}
                onChange={e => setValidFrom(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Jusqu'au *</label>
              <input
                type="date" value={validUntil}
                onChange={e => setValidUntil(e.target.value)}
                required
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Nombre max d'utilisations
            </label>
            <input
              type="number" min={0} step={1}
              value={maxUses}
              onChange={e => setMaxUses(e.target.value)}
              placeholder="Laisser vide = illimité"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
            <p className="text-xs text-slate-400 mt-1">Total toutes clients confondus. Vide = illimité.</p>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes</label>
            <textarea
              value={notes}
              onChange={e => setNotes(e.target.value)}
              rows={2}
              placeholder="Remarques internes..."
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
            />
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={active} onChange={e => setActive(e.target.checked)} className="rounded accent-primary-500" />
            <span className="text-sm text-slate-700">Bon actif</span>
          </label>

          {error && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-3 py-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}
        </form>

        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button
            type="button" onClick={onClose}
            className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors"
          >
            Annuler
          </button>
          <button
            onClick={submit} disabled={saving}
            className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
            {saving ? 'Enregistrement...' : (editing ? 'Mettre à jour' : 'Créer le bon')}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Modal d'assignation aux clients ──────────────────────────────────────────

function AssignModal({
  coupon, existing, onClose, onSaved,
}: {
  coupon: DiscountCoupon;
  existing: DiscountCouponAssignment[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('clients').select('id, name, phone, whatsapp, commune').order('name').limit(500)
      .then(({ data, error: e }) => {
        if (e) { setError(e.message); setLoading(false); return; }
        setClients((data ?? []) as ClientRow[]);
        setLoading(false);
      });
  }, []);

  const alreadyAssigned = new Set(existing.map(a => a.client_id));
  const filtered = clients.filter(c => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || (c.commune ?? '').toLowerCase().includes(q) || (c.phone ?? '').includes(q);
  });

  const toggle = (id: string) => setSelected(prev => {
    const s = new Set(prev);
    s.has(id) ? s.delete(id) : s.add(id);
    return s;
  });

  const submit = async () => {
    if (selected.size === 0) { onSaved(); return; }
    setSaving(true); setError(null);
    const rows = [...selected].filter(id => !alreadyAssigned.has(id)).map(client_id => ({
      coupon_id: coupon.id, client_id,
    }));
    if (rows.length === 0) { setSaving(false); onSaved(); return; }
    const { error: e } = await supabase.from('discount_coupon_assignments').insert(rows);
    setSaving(false);
    if (e) { setError(e.message); return; }
    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <div>
            <h3 className="font-semibold text-slate-800 flex items-center gap-2">
              <Users className="w-5 h-5 text-primary-600" />
              Assigner le bon
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              <span className="font-mono font-semibold text-slate-700">{coupon.code}</span>
              {' · '}
              <span className="text-primary-700 font-semibold">-{coupon.percentage}%</span>
              {' · '}{existing.length} déjà assigné{existing.length > 1 ? 's' : ''}
            </p>
          </div>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4 space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher un client..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {loading ? (
            <div className="flex justify-center py-8"><div className="w-5 h-5 border-2 border-primary-400 border-t-transparent rounded-full animate-spin" /></div>
          ) : filtered.length === 0 ? (
            <p className="text-center text-sm text-slate-400 py-8">Aucun client trouvé.</p>
          ) : (
            <div className="space-y-1.5 max-h-80 overflow-y-auto">
              {filtered.map(c => {
                const isAssigned = alreadyAssigned.has(c.id);
                const isChecked = isAssigned || selected.has(c.id);
                return (
                  <label
                    key={c.id}
                    className={`flex items-center gap-3 rounded-xl px-3 py-2.5 cursor-pointer transition-colors border ${
                      isChecked ? 'bg-primary-50 border-primary-200' : 'bg-slate-50 border-slate-100 hover:bg-slate-100'
                    } ${isAssigned ? 'opacity-70' : ''}`}
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      disabled={isAssigned}
                      onChange={() => toggle(c.id)}
                      className="rounded accent-primary-500"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800 truncate">{c.name}</p>
                      <p className="text-xs text-slate-400 truncate">{c.commune ?? '—'}{c.phone ? ` · ${c.phone}` : ''}</p>
                    </div>
                    {isAssigned && <span className="text-xs text-primary-600 font-semibold">Déjà assigné</span>}
                  </label>
                );
              })}
            </div>
          )}

          {error && (
            <div className="flex items-center gap-2 bg-red-50 text-red-700 border border-red-100 rounded-xl px-3 py-2 text-sm">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}
        </div>

        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button
            type="button" onClick={onClose}
            className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors"
          >
            Annuler
          </button>
          <button
            onClick={submit} disabled={saving || selected.size === 0}
            className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2"
          >
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            {saving ? 'Assignation...' : `Assigner${selected.size > 0 ? ` (${selected.size})` : ''}`}
          </button>
        </div>
      </div>
    </div>
  );
}
