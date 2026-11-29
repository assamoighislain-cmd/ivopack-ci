import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type {
  SpendingIntention,
  SpendingIntentionInsert,
  SpendingService,
  PaymentMethod,
  CashRegister,
  AccountingEntry,
} from '../lib/types';
import {
  FileText,
  Plus,
  X,
  Check,
  Clock,
  CheckCircle2,
  XCircle,
  Wallet,
  Filter,
} from 'lucide-react';

const SERVICE_LABELS: Record<SpendingService, string> = {
  production: 'Production',
  maintenance: 'Maintenance',
  stock: 'Stock',
  commercial: 'Commercial',
  logistics: 'Logistique',
  general: 'General',
};

const SERVICE_COLORS: Record<SpendingService, string> = {
  production: 'bg-orange-100 text-orange-700',
  maintenance: 'bg-blue-100 text-blue-700',
  stock: 'bg-amber-100 text-amber-700',
  commercial: 'bg-green-100 text-green-700',
  logistics: 'bg-cyan-100 text-cyan-700',
  general: 'bg-slate-100 text-slate-700',
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Especes',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Virement',
  cheque: 'Cheque',
  other: 'Autre',
};

const EXPENSE_CATEGORIES = [
  'Achat matieres',
  'Achat marchandises',
  'Salaires',
  'Electricite eau',
  'Maintenance',
  'Transport',
  'Frais generaux',
  'Taxes impots',
  'Autre',
];

const CATEGORY_ACCOUNT_MAP: Record<string, { code: string; name: string }> = {
  'Achat matieres': { code: '7000', name: 'Achats de matieres premieres' },
  'Achat marchandises': { code: '7010', name: 'Achats de marchandises' },
  'Salaires': { code: '7100', name: 'Salaires et charges sociales' },
  'Electricite eau': { code: '7200', name: 'Electricite et eau' },
  'Maintenance': { code: '7300', name: 'Maintenance et reparations' },
  'Transport': { code: '7400', name: 'Transport et livraison' },
  'Frais generaux': { code: '7500', name: 'Frais generaux' },
  'Taxes impots': { code: '7600', name: 'Taxes et impots' },
  'Autre': { code: '7500', name: 'Frais generaux' },
};

const fmtMoney = (n: number) => n.toLocaleString('fr-FR') + ' FCFA';
const fmtDate = (s: string) => new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export default function SpendingIntentions() {
  const { user, role } = useAuth();
  const [intentions, setIntentions] = useState<SpendingIntention[]>([]);
  const [submitters, setSubmitters] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [filter, setFilter] = useState<'all' | 'pending' | 'validated' | 'rejected'>('all');
  const [validating, setValidating] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);
  const [rejectionReason, setRejectionReason] = useState('');
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<SpendingIntention | null>(null);

  const canValidate = role === 'admin' || role === 'assistante_direction';
  const canDeleteAny = role === 'admin' || role === 'assistante_direction';

  const fetchIntentions = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const { data } = await supabase
      .from('spending_intentions')
      .select('*')
      .order('created_at', { ascending: false });
    if (data) {
      setIntentions(data as SpendingIntention[]);
      // Fetch submitter names for all unique user_ids
      const userIds = [...new Set((data as SpendingIntention[]).map((i) => i.user_id))];
      if (userIds.length > 0) {
        const { data: profiles } = await supabase
          .from('user_profiles')
          .select('id, full_name, email')
          .in('id', userIds);
        if (profiles) {
          const map: Record<string, string> = {};
          for (const p of profiles as { id: string; full_name: string | null; email: string }[]) {
            map[p.id] = p.full_name ?? p.email;
          }
          setSubmitters(map);
        }
      }
    }
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchIntentions();
  }, [fetchIntentions]);

  const addIntention = async (intent: SpendingIntentionInsert) => {
    if (!user) return;
    await supabase.from('spending_intentions').insert({ ...intent, user_id: user.id });
    setShowModal(false);
    fetchIntentions();
  };

  const validateIntention = async (intent: SpendingIntention) => {
    if (!user) return;
    setValidating(intent.id);
    setActionError(null);

    // 1. Find the open cash register
    const { data: regData } = await supabase
      .from('cash_registers')
      .select('*')
      .eq('user_id', intent.user_id)
      .eq('status', 'open')
      .order('opened_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    const register = regData as CashRegister | null;

    // 2. Create cash transaction (expense)
    const { data: txData, error: txError } = await supabase
      .from('cash_transactions')
      .insert({
        register_id: register?.id ?? null,
        user_id: intent.user_id,
        type: 'expense',
        category: intent.category,
        amount: intent.amount,
        payment_method: intent.payment_method,
        description: `Intention: ${intent.title}${intent.description ? ` — ${intent.description}` : ''}`,
        reference: `Intention ${intent.id.slice(0, 8)}`,
      })
      .select()
      .single();

    if (txError || !txData) {
      setActionError(`Erreur lors de la creation de la transaction: ${txError?.message ?? 'inconnue'}`);
      setValidating(null);
      return;
    }

    // 3. Generate accounting entries (double-entry)
    const acct = CATEGORY_ACCOUNT_MAP[intent.category] ?? CATEGORY_ACCOUNT_MAP['Autre'];
    const pmAccountCode = intent.payment_method === 'cash' ? '5000' : intent.payment_method === 'mobile_money' ? '5020' : intent.payment_method === 'bank_transfer' ? '5010' : '5000';
    const pmAccountName = intent.payment_method === 'cash' ? 'Caisse' : intent.payment_method === 'mobile_money' ? 'Mobile Money' : intent.payment_method === 'bank_transfer' ? 'Banque' : 'Caisse';
    const desc = `Intention: ${intent.title}`;
    const entriesToInsert: Omit<AccountingEntry, 'id' | 'user_id' | 'created_at'>[] = [
      { transaction_id: txData.id, account_code: acct.code, account_name: acct.name, debit: intent.amount, credit: 0, description: desc },
      { transaction_id: txData.id, account_code: pmAccountCode, account_name: pmAccountName, debit: 0, credit: intent.amount, description: desc },
    ];
    const { error: acctError } = await supabase.from('accounting_entries').insert(entriesToInsert.map((e) => ({ ...e, user_id: intent.user_id })));

    if (acctError) {
      setActionError(`Erreur lors de la creation des ecritures comptables: ${acctError.message}`);
      setValidating(null);
      return;
    }

    // 4. Update the intention: status = validated, link cash transaction
    const { error: updateError } = await supabase
      .from('spending_intentions')
      .update({
        status: 'validated',
        validated_by: user.id,
        validated_at: new Date().toISOString(),
        linked_cash_transaction_id: txData.id,
      })
      .eq('id', intent.id);

    if (updateError) {
      setActionError(`Erreur lors de la validation: ${updateError.message}`);
      setValidating(null);
      return;
    }

    setValidating(null);
    fetchIntentions();
  };

  const rejectIntention = async (intent: SpendingIntention) => {
    if (!user) return;
    setRejecting(intent.id);
    await supabase
      .from('spending_intentions')
      .update({
        status: 'rejected',
        validated_by: user.id,
        validated_at: new Date().toISOString(),
        rejection_reason: rejectionReason || null,
      })
      .eq('id', intent.id);
    setRejecting(null);
    setRejectionReason('');
    fetchIntentions();
  };

  const deleteIntention = async (id: string) => {
    const { error } = await supabase.from('spending_intentions').delete().eq('id', id);
    if (error) {
      setActionError(`Erreur lors de la suppression: ${error.message}`);
    } else {
      fetchIntentions();
    }
  };

  const filtered = filter === 'all' ? intentions : intentions.filter((i) => i.status === filter);

  const pendingCount = intentions.filter((i) => i.status === 'pending').length;
  const validatedCount = intentions.filter((i) => i.status === 'validated').length;
  const rejectedCount = intentions.filter((i) => i.status === 'rejected').length;
  const totalAmount = intentions.filter((i) => i.status === 'validated').reduce((s, i) => s + i.amount, 0);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-indigo-100 flex items-center justify-center">
          <FileText className="w-5 h-5 text-indigo-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Intentions de depenses</h1>
          <p className="text-slate-500 text-sm">Demandes de depenses de tous les services</p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center text-amber-600">
              <Clock className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{pendingCount}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">En attente</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-600">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{validatedCount}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Validees</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
              <XCircle className="w-5 h-5" />
            </div>
            <span className="text-xl font-bold text-slate-800">{rejectedCount}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Rejetees</p>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-5">
          <div className="flex items-center justify-between mb-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
              <Wallet className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold text-slate-800">{totalAmount > 0 ? fmtMoney(totalAmount) : '0'}</span>
          </div>
          <p className="text-sm text-slate-500 font-medium">Montant valide</p>
        </div>
      </div>

      {/* Filter + Add */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl">
          {(['all', 'pending', 'validated', 'rejected'] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                filter === f ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {f === 'all' && <Filter className="w-3.5 h-3.5" />}
              {f === 'all' ? 'Toutes' : f === 'pending' ? 'En attente' : f === 'validated' ? 'Validees' : 'Rejetees'}
            </button>
          ))}
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-indigo-600 text-white hover:bg-indigo-700 transition-colors"
        >
          <Plus className="w-4 h-4" /> Nouvelle intention
        </button>
      </div>

      {/* Error banner */}
      {actionError && (
        <div className="mb-4 flex items-center gap-2 bg-red-50 text-red-700 border border-red-200 rounded-xl px-4 py-3 text-sm">
          <XCircle className="w-4 h-4 flex-shrink-0" />
          {actionError}
          <button onClick={() => setActionError(null)} className="ml-auto text-red-400 hover:text-red-600">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-400 text-sm">Aucune intention de depense</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((intent) => {
            const isOwn = user?.id === intent.user_id;
            return (
              <div key={intent.id} className="bg-white rounded-2xl border border-slate-200 p-4 hover:shadow-md transition-shadow">
                <div className="flex items-start gap-3">
                  <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${SERVICE_COLORS[intent.service]}`}>
                    <FileText className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 mb-1">
                      <div className="min-w-0">
                        <h3 className="text-sm font-semibold text-slate-800 truncate">{intent.title}</h3>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${SERVICE_COLORS[intent.service]}`}>
                            {SERVICE_LABELS[intent.service]}
                          </span>
                          <span className="text-xs text-slate-500">{intent.category}</span>
                          <span className="text-xs text-slate-400">·</span>
                          <span className="text-xs text-slate-500">{PAYMENT_METHOD_LABELS[intent.payment_method]}</span>
                          {canValidate && submitters[intent.user_id] && (
                            <>
                              <span className="text-xs text-slate-400">·</span>
                              <span className="text-xs text-slate-600 font-medium">{submitters[intent.user_id]}</span>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className="text-base font-bold text-slate-800">{fmtMoney(intent.amount)}</p>
                      </div>
                    </div>
                    {intent.description && (
                      <p className="text-sm text-slate-500 mt-1 line-clamp-2">{intent.description}</p>
                    )}
                    <div className="flex items-center justify-between mt-2">
                      <div className="flex items-center gap-2">
                        {intent.status === 'pending' && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-100 text-amber-700">
                            <Clock className="w-3 h-3" /> En attente
                          </span>
                        )}
                        {intent.status === 'validated' && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-700">
                            <CheckCircle2 className="w-3 h-3" /> Validee — decaissement effectue
                          </span>
                        )}
                        {intent.status === 'rejected' && (
                          <span className="flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-red-100 text-red-700">
                            <XCircle className="w-3 h-3" /> Rejetee
                          </span>
                        )}
                        <span className="text-xs text-slate-400">{fmtDate(intent.created_at)}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        {intent.status === 'pending' && canValidate && (
                          <>
                            <button
                              onClick={() => validateIntention(intent)}
                              disabled={validating === intent.id}
                              className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-green-600 text-white hover:bg-green-700 transition-colors disabled:opacity-50"
                            >
                              {validating === intent.id ? (
                                <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                              Valider
                            </button>
                            {rejecting === intent.id ? (
                              <div className="flex items-center gap-1">
                                <input
                                  value={rejectionReason}
                                  onChange={(e) => setRejectionReason(e.target.value)}
                                  placeholder="Motif..."
                                  className="px-2 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-red-500 w-32"
                                />
                                <button
                                  onClick={() => rejectIntention(intent)}
                                  className="px-2 py-1.5 rounded-lg text-xs font-medium bg-red-600 text-white hover:bg-red-700 transition-colors"
                                >
                                  Confirmer
                                </button>
                                <button onClick={() => { setRejecting(null); setRejectionReason(''); }} className="text-slate-400 hover:text-slate-600">
                                  <X className="w-4 h-4" />
                                </button>
                              </div>
                            ) : (
                              <button
                                onClick={() => setRejecting(intent.id)}
                                className="flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-colors"
                              >
                                <X className="w-3.5 h-3.5" /> Rejeter
                              </button>
                            )}
                          </>
                        )}
                        {intent.status === 'rejected' && intent.rejection_reason && (
                          <span className="text-xs text-red-500 italic">Motif: {intent.rejection_reason}</span>
                        )}
                        {intent.status === 'pending' && isOwn && (
                          <button onClick={() => deleteIntention(intent.id)} className="text-slate-300 hover:text-red-500 transition-colors" title="Supprimer">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                        {canDeleteAny && intent.status !== 'pending' && (
                          <button onClick={() => setConfirmDelete(intent)} className="text-slate-300 hover:text-red-500 transition-colors" title="Supprimer">
                            <X className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center overflow-y-auto bg-black/40 p-4">
          <div className="bg-white rounded-2xl shadow-xl p-6 max-w-sm w-full my-auto animate-fade-in">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center">
                <XCircle className="w-5 h-5 text-red-600" />
              </div>
              <h3 className="text-base font-semibold text-slate-800">Supprimer l'intention</h3>
            </div>
            <p className="text-sm text-slate-600 mb-1">
              Voulez-vous vraiment supprimer l'intention <strong>{confirmDelete.title}</strong> ({fmtMoney(confirmDelete.amount)}) ?
            </p>
            {confirmDelete.status === 'validated' && (
              <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 mb-4">
                Cette intention a ete validee et un decaissement a ete enregistre. La suppression ne supprimera pas la transaction comptable associee.
              </p>
            )}
            {confirmDelete.status !== 'validated' && <div className="mb-4" />}
            <div className="flex gap-3 justify-end">
              <button onClick={() => setConfirmDelete(null)} className="px-4 py-2 rounded-lg text-sm font-medium text-slate-600 hover:bg-slate-100 transition-colors">Annuler</button>
              <button onClick={() => { deleteIntention(confirmDelete.id); setConfirmDelete(null); }} className="px-4 py-2 rounded-lg text-sm font-medium text-white bg-red-600 hover:bg-red-700 transition-colors">
                Supprimer
              </button>
            </div>
          </div>
        </div>
      )}

      {showModal && <IntentionModal onAdd={addIntention} onCancel={() => setShowModal(false)} />}
    </div>
  );
}

// ─── Intention Modal ──────────────────────────────────────────────────────────
function IntentionModal({ onAdd, onCancel }: { onAdd: (intent: SpendingIntentionInsert) => void; onCancel: () => void }) {
  const [service, setService] = useState<SpendingService>('general');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Frais generaux');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');

  const handleSubmit = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0 || !title.trim()) return;
    onAdd({ service, title: title.trim(), category, amount: amt, payment_method: paymentMethod, description: description || null });
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-800">Nouvelle intention de depense</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Service demandeur</label>
            <select value={service} onChange={(e) => setService(e.target.value as SpendingService)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm">
              {(Object.keys(SERVICE_LABELS) as SpendingService[]).map((s) => (
                <option key={s} value={s}>{SERVICE_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Objet de la depense</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm" placeholder="Ex: Achat pieces de rechange" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Categorie</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm">
                {EXPENSE_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Montant (FCFA)</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm" placeholder="0" />
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mode de paiement</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                <button key={pm} onClick={() => setPaymentMethod(pm)} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${paymentMethod === pm ? 'bg-indigo-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  {PAYMENT_METHOD_LABELS[pm]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description (optionnel)</label>
            <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-indigo-500 text-sm resize-none" placeholder="Details complementaires..." />
          </div>
          <button onClick={handleSubmit} className="w-full py-2.5 rounded-xl bg-indigo-600 text-white font-medium text-sm hover:bg-indigo-700 transition-colors">
            Soumettre l'intention
          </button>
        </div>
      </div>
    </div>
  );
}
