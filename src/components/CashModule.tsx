import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type {
  CashRegister,
  CashRegisterInsert,
  CashTransaction,
  CashTransactionInsert,
  CashTransactionType,
  PaymentMethod,
  AccountingAccount,
  AccountingAccountInsert,
  AccountingEntry,
} from '../lib/types';
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  BookOpen,
  LayoutDashboard,
  Plus,
  X,
  TrendingUp,
  TrendingDown,
  Scale,
  Printer,
} from 'lucide-react';

type Tab = 'tableau-de-bord' | 'operations' | 'journal' | 'plan-comptable';

// ─── Category → Account mapping ──────────────────────────────────────────────
const CATEGORY_ACCOUNT_MAP: Record<string, { code: string; name: string }> = {
  'Vente produits': { code: '6000', name: 'Ventes de produits finis' },
  'Vente marchandises': { code: '6010', name: 'Ventes de marchandises' },
  'Achat matieres': { code: '7000', name: 'Achats de matieres premieres' },
  'Achat marchandises': { code: '7010', name: 'Achats de marchandises' },
  'Salaires': { code: '7100', name: 'Salaires et charges sociales' },
  'Electricite eau': { code: '7200', name: 'Electricite et eau' },
  'Maintenance': { code: '7300', name: 'Maintenance et reparations' },
  'Transport': { code: '7400', name: 'Transport et livraison' },
  'Frais generaux': { code: '7500', name: 'Frais generaux' },
  'Taxes impots': { code: '7600', name: 'Taxes et impots' },
  'Apport capital': { code: '1000', name: 'Capital' },
  'Transfert': { code: '5000', name: 'Caisse' },
  'Autre': { code: '7500', name: 'Frais generaux' },
};

const INCOME_CATEGORIES = ['Vente produits', 'Vente marchandises', 'Apport capital', 'Transfert', 'Autre'];
const EXPENSE_CATEGORIES = ['Achat matieres', 'Achat marchandises', 'Salaires', 'Electricite eau', 'Maintenance', 'Transport', 'Frais generaux', 'Taxes impots', 'Autre'];

const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Especes',
  mobile_money: 'Mobile Money',
  bank_transfer: 'Virement',
  cheque: 'Cheque',
  other: 'Autre',
};

const TYPE_LABELS: Record<CashTransactionType, string> = {
  income: 'Encaissement',
  expense: 'Decaissement',
  transfer_in: 'Transfert recu',
  transfer_out: 'Transfert emis',
};

const DEFAULT_ACCOUNTS: AccountingAccountInsert[] = [
  { code: '1000', name: 'Capital', type: 'equity', parent_code: null },
  { code: '1010', name: 'Reserves', type: 'equity', parent_code: '1000' },
  { code: '4000', name: 'Clients (creances)', type: 'asset', parent_code: null },
  { code: '4010', name: 'Clients - Ventes', type: 'asset', parent_code: '4000' },
  { code: '5000', name: 'Caisse', type: 'asset', parent_code: null },
  { code: '5010', name: 'Banque', type: 'asset', parent_code: '5000' },
  { code: '5020', name: 'Mobile Money', type: 'asset', parent_code: '5000' },
  { code: '6000', name: 'Ventes de produits finis', type: 'revenue', parent_code: null },
  { code: '6010', name: 'Ventes de marchandises', type: 'revenue', parent_code: '6000' },
  { code: '7000', name: 'Achats de matieres premieres', type: 'expense', parent_code: null },
  { code: '7010', name: 'Achats de marchandises', type: 'expense', parent_code: '7000' },
  { code: '7100', name: 'Salaires et charges sociales', type: 'expense', parent_code: null },
  { code: '7200', name: 'Electricite et eau', type: 'expense', parent_code: null },
  { code: '7300', name: 'Maintenance et reparations', type: 'expense', parent_code: null },
  { code: '7400', name: 'Transport et livraison', type: 'expense', parent_code: null },
  { code: '7500', name: 'Frais generaux', type: 'expense', parent_code: null },
  { code: '7600', name: 'Taxes et impots', type: 'expense', parent_code: null },
];

const fmtMoney = (n: number) => n.toLocaleString('fr-FR') + ' FCFA';
const fmtDate = (s: string) => new Date(s).toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' });

export default function CashModule() {
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>('tableau-de-bord');
  const [register, setRegister] = useState<CashRegister | null>(null);
  const [transactions, setTransactions] = useState<CashTransaction[]>([]);
  const [entries, setEntries] = useState<AccountingEntry[]>([]);
  const [accounts, setAccounts] = useState<AccountingAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [showTxModal, setShowTxModal] = useState(false);
  const [showOpenModal, setShowOpenModal] = useState(false);

  const ensureDefaultAccounts = useCallback(async () => {
    if (!user) return;
    const { data: existing } = await supabase.from('accounting_accounts').select('code').eq('user_id', user.id);
    if (existing && existing.length > 0) return;
    const rows = DEFAULT_ACCOUNTS.map((a) => ({ ...a, user_id: user.id }));
    await supabase.from('accounting_accounts').insert(rows);
  }, [user]);

  const fetchAll = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const [regRes, txRes, entriesRes, accRes] = await Promise.all([
      supabase.from('cash_registers').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('cash_transactions').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('accounting_entries').select('*').eq('user_id', user.id).order('created_at', { ascending: false }),
      supabase.from('accounting_accounts').select('*').eq('user_id', user.id).order('code'),
    ]);
    if (regRes.data) setRegister((regRes.data as CashRegister[])[0] ?? null);
    if (txRes.data) setTransactions(txRes.data as CashTransaction[]);
    if (entriesRes.data) setEntries(entriesRes.data as AccountingEntry[]);
    if (accRes.data) setAccounts(accRes.data as AccountingAccount[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    ensureDefaultAccounts().then(() => fetchAll());
  }, [ensureDefaultAccounts, fetchAll]);

  // Compute current balance
  const balance = register
    ? register.opening_balance + transactions
        .filter((t) => t.register_id === register.id)
        .reduce((sum, t) => sum + (t.type === 'income' || t.type === 'transfer_in' ? t.amount : -t.amount), 0)
    : 0;

  const totalIncome = transactions.filter((t) => t.type === 'income' || t.type === 'transfer_in').reduce((s, t) => s + t.amount, 0);
  const totalExpense = transactions.filter((t) => t.type === 'expense' || t.type === 'transfer_out').reduce((s, t) => s + t.amount, 0);

  const openRegister = async (openingBalance: number, name: string) => {
    if (!user) return;
    const insert: CashRegisterInsert = { name, opening_balance: openingBalance, status: 'open', opened_at: new Date().toISOString() };
    const { data } = await supabase.from('cash_registers').insert({ ...insert, user_id: user.id }).select().single();
    if (data) {
      setRegister(data as CashRegister);
      setShowOpenModal(false);
      fetchAll();
    }
  };

  const closeRegister = async () => {
    if (!register || !user) return;
    await supabase.from('cash_registers').update({ status: 'closed', closed_at: new Date().toISOString(), closing_balance: balance }).eq('id', register.id);
    fetchAll();
  };

  const addTransaction = async (tx: Omit<CashTransactionInsert, 'register_id'> & { register_id?: string }) => {
    if (!user || !register) return;
    const fullTx: CashTransactionInsert = { ...tx, register_id: tx.register_id ?? register.id };
    const { data, error } = await supabase.from('cash_transactions').insert({ ...fullTx, user_id: user.id }).select().single();
    if (error || !data) return;
    // Generate accounting entries (double-entry)
    const acct = CATEGORY_ACCOUNT_MAP[tx.category] ?? CATEGORY_ACCOUNT_MAP['Autre'];
    const isIncome = tx.type === 'income' || tx.type === 'transfer_in';
    // Payment method account
    const pmAccountCode = tx.payment_method === 'cash' ? '5000' : tx.payment_method === 'mobile_money' ? '5020' : tx.payment_method === 'bank_transfer' ? '5010' : '5000';
    const pmAccountName = tx.payment_method === 'cash' ? 'Caisse' : tx.payment_method === 'mobile_money' ? 'Mobile Money' : tx.payment_method === 'bank_transfer' ? 'Banque' : 'Caisse';
    const entriesToInsert: Omit<AccountingEntry, 'id' | 'user_id' | 'created_at'>[] = isIncome
      ? [
          { transaction_id: data.id, account_code: pmAccountCode, account_name: pmAccountName, debit: tx.amount, credit: 0, description: tx.description },
          { transaction_id: data.id, account_code: acct.code, account_name: acct.name, debit: 0, credit: tx.amount, description: tx.description },
        ]
      : [
          { transaction_id: data.id, account_code: acct.code, account_name: acct.name, debit: tx.amount, credit: 0, description: tx.description },
          { transaction_id: data.id, account_code: pmAccountCode, account_name: pmAccountName, debit: 0, credit: tx.amount, description: tx.description },
        ];
    await supabase.from('accounting_entries').insert(entriesToInsert.map((e) => ({ ...e, user_id: user.id })));
    setShowTxModal(false);
    fetchAll();
  };

  const deleteTransaction = async (id: string) => {
    await supabase.from('cash_transactions').delete().eq('id', id);
    fetchAll();
  };

  const addAccount = async (acc: AccountingAccountInsert) => {
    if (!user) return;
    await supabase.from('accounting_accounts').insert({ ...acc, user_id: user.id });
    fetchAll();
  };

  const deleteAccount = async (id: string) => {
    await supabase.from('accounting_accounts').delete().eq('id', id);
    fetchAll();
  };

  const tabs: { id: Tab; label: string; icon: typeof Wallet }[] = [
    { id: 'tableau-de-bord', label: 'Tableau de bord', icon: LayoutDashboard },
    { id: 'operations', label: 'Operations', icon: Wallet },
    { id: 'journal', label: 'Journal comptable', icon: BookOpen },
    { id: 'plan-comptable', label: 'Plan comptable', icon: Scale },
  ];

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
        <div className="w-10 h-10 rounded-xl bg-emerald-100 flex items-center justify-center">
          <Wallet className="w-5 h-5 text-emerald-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Operation de Caisse</h1>
          <p className="text-slate-500 text-sm">Encaissements, decaissements et comptabilite</p>
        </div>
      </div>

      {/* Register status bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          <div className={`w-3 h-3 rounded-full ${register?.status === 'open' ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
          <div>
            <p className="text-sm font-semibold text-slate-700">{register?.name ?? 'Aucune caisse ouverte'}</p>
            <p className="text-xs text-slate-500">
              {register ? `Ouverte le ${fmtDate(register.opened_at)}` : 'Ouvrez une caisse pour commencer'}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-right">
            <p className="text-xs text-slate-500">Solde actuel</p>
            <p className="text-lg font-bold text-slate-800">{fmtMoney(balance)}</p>
          </div>
          {register?.status === 'open' ? (
            <button onClick={closeRegister} className="px-4 py-2 rounded-xl text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 transition-colors">
              Fermer la caisse
            </button>
          ) : (
            <button onClick={() => setShowOpenModal(true)} className="px-4 py-2 rounded-xl text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
              Ouvrir la caisse
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit overflow-x-auto">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
              tab === id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {/* ─── Tableau de bord ─── */}
      {tab === 'tableau-de-bord' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-green-50 flex items-center justify-center text-green-600">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{transactions.filter((t) => t.type === 'income' || t.type === 'transfer_in').length}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Total encaissements</p>
              <p className="text-lg font-bold text-green-600 mt-1">{fmtMoney(totalIncome)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{transactions.filter((t) => t.type === 'expense' || t.type === 'transfer_out').length}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Total decaissements</p>
              <p className="text-lg font-bold text-red-600 mt-1">{fmtMoney(totalExpense)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-primary-50 flex items-center justify-center text-primary-600">
                  <Wallet className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{transactions.length}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Solde net</p>
              <p className={`text-lg font-bold mt-1 ${balance >= 0 ? 'text-slate-800' : 'text-red-600'}`}>{fmtMoney(balance)}</p>
            </div>
          </div>

          {/* Recent transactions */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-semibold text-slate-800">Operations recentes</h2>
              {register?.status === 'open' && (
                <button onClick={() => setShowTxModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
                  <Plus className="w-4 h-4" /> Nouvelle operation
                </button>
              )}
            </div>
            {transactions.length === 0 ? (
              <p className="text-center text-slate-400 text-sm py-8">Aucune operation de caisse encore</p>
            ) : (
              <div className="space-y-2">
                {transactions.slice(0, 8).map((tx) => {
                  const isIncome = tx.type === 'income' || tx.type === 'transfer_in';
                  return (
                    <div key={tx.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors">
                      <div className={`w-9 h-9 rounded-xl flex items-center justify-center flex-shrink-0 ${isIncome ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                        {isIncome ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-slate-800 truncate">{tx.category}</p>
                        <p className="text-xs text-slate-500 truncate">{tx.description ?? PAYMENT_METHOD_LABELS[tx.payment_method]}</p>
                      </div>
                      <div className="text-right flex-shrink-0">
                        <p className={`text-sm font-semibold ${isIncome ? 'text-green-600' : 'text-red-600'}`}>
                          {isIncome ? '+' : '-'}{fmtMoney(tx.amount)}
                        </p>
                        <p className="text-xs text-slate-400">{fmtDate(tx.created_at)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Operations ─── */}
      {tab === 'operations' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-slate-800">Toutes les operations</h2>
            {register?.status === 'open' && (
              <button onClick={() => setShowTxModal(true)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
                <Plus className="w-4 h-4" /> Nouvelle operation
              </button>
            )}
          </div>
          {transactions.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Wallet className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">Aucune operation de caisse. {register?.status !== 'open' && 'Ouvrez une caisse pour commencer.'}</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Date</th>
                      <th className="text-left px-4 py-3 font-medium">Type</th>
                      <th className="text-left px-4 py-3 font-medium">Categorie</th>
                      <th className="text-left px-4 py-3 font-medium">Paiement</th>
                      <th className="text-left px-4 py-3 font-medium">Description</th>
                      <th className="text-right px-4 py-3 font-medium">Montant</th>
                      <th className="px-4 py-3"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {transactions.map((tx) => {
                      const isIncome = tx.type === 'income' || tx.type === 'transfer_in';
                      return (
                        <tr key={tx.id} className="hover:bg-slate-50 transition-colors">
                          <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(tx.created_at)}</td>
                          <td className="px-4 py-3">
                            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${isIncome ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                              {TYPE_LABELS[tx.type]}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-slate-700 font-medium">{tx.category}</td>
                          <td className="px-4 py-3 text-slate-500">{PAYMENT_METHOD_LABELS[tx.payment_method]}</td>
                          <td className="px-4 py-3 text-slate-500 max-w-xs truncate">{tx.description ?? '-'}</td>
                          <td className={`px-4 py-3 text-right font-semibold ${isIncome ? 'text-green-600' : 'text-red-600'}`}>
                            {isIncome ? '+' : '-'}{fmtMoney(tx.amount)}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <button onClick={() => deleteTransaction(tx.id)} className="text-slate-300 hover:text-red-500 transition-colors">
                              <X className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Journal comptable ─── */}
      {tab === 'journal' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-800">Journal comptable</h2>
              <p className="text-sm text-slate-500">Ecritures comptables generees automatiquement par les operations de caisse</p>
            </div>
            <button onClick={() => window.print()} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-slate-100 text-slate-600 hover:bg-slate-200 transition-colors">
              <Printer className="w-4 h-4" /> Imprimer
            </button>
          </div>
          {entries.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">Aucune ecriture comptable encore</p>
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
                    <tr>
                      <th className="text-left px-4 py-3 font-medium">Date</th>
                      <th className="text-left px-4 py-3 font-medium">Compte</th>
                      <th className="text-left px-4 py-3 font-medium">Libelle</th>
                      <th className="text-right px-4 py-3 font-medium">Debit</th>
                      <th className="text-right px-4 py-3 font-medium">Credit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {entries.map((e) => (
                      <tr key={e.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{fmtDate(e.created_at)}</td>
                        <td className="px-4 py-3 font-mono text-xs text-slate-700">{e.account_code}</td>
                        <td className="px-4 py-3 text-slate-700">{e.account_name}{e.description ? ` — ${e.description}` : ''}</td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700">{e.debit > 0 ? fmtMoney(e.debit) : '-'}</td>
                        <td className="px-4 py-3 text-right font-medium text-slate-700">{e.credit > 0 ? fmtMoney(e.credit) : '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="bg-slate-50 font-semibold text-slate-800">
                    <tr>
                      <td colSpan={3} className="px-4 py-3 text-right">Totaux</td>
                      <td className="px-4 py-3 text-right">{fmtMoney(entries.reduce((s, e) => s + e.debit, 0))}</td>
                      <td className="px-4 py-3 text-right">{fmtMoney(entries.reduce((s, e) => s + e.credit, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ─── Plan comptable ─── */}
      {tab === 'plan-comptable' && (
        <ChartOfAccounts accounts={accounts} onAdd={addAccount} onDelete={deleteAccount} />
      )}

      {/* ─── Modals ─── */}
      {showOpenModal && <OpenRegisterModal onOpen={openRegister} onCancel={() => setShowOpenModal(false)} />}
      {showTxModal && register && <TransactionModal onAdd={addTransaction} onCancel={() => setShowTxModal(false)} />}
    </div>
  );
}

// ─── Open Register Modal ──────────────────────────────────────────────────────
function OpenRegisterModal({ onOpen, onCancel }: { onOpen: (balance: number, name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState('Caisse principale');
  const [balance, setBalance] = useState('0');

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl shadow-xl max-w-md w-full p-6" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-800">Ouvrir la caisse</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Nom de la caisse</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" />
          </div>
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Solde d'ouverture (FCFA)</label>
            <input type="number" value={balance} onChange={(e) => setBalance(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" />
          </div>
          <button onClick={() => onOpen(parseFloat(balance) || 0, name)} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-medium text-sm hover:bg-emerald-700 transition-colors">
            Ouvrir la caisse
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Transaction Modal ────────────────────────────────────────────────────────
function TransactionModal({ onAdd, onCancel }: { onAdd: (tx: Omit<CashTransactionInsert, 'register_id'>) => void; onCancel: () => void }) {
  const [type, setType] = useState<CashTransactionType>('income');
  const [category, setCategory] = useState('Vente produits');
  const [amount, setAmount] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [description, setDescription] = useState('');
  const [reference, setReference] = useState('');

  const categories = type === 'income' || type === 'transfer_in' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  const handleSubmit = () => {
    const amt = parseFloat(amount);
    if (!amt || amt <= 0) return;
    onAdd({
      type,
      category,
      amount: amt,
      payment_method: paymentMethod,
      description: description || null,
      reference: reference || null,
      linked_order_id: null,
      linked_delivery_slip_id: null,
      linked_production_report_id: null,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onCancel}>
      <div className="bg-white rounded-2xl shadow-xl max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold text-slate-800">Nouvelle operation de caisse</h3>
          <button onClick={onCancel} className="text-slate-400 hover:text-slate-600"><X className="w-5 h-5" /></button>
        </div>
        <div className="space-y-4">
          {/* Type selector */}
          <div className="grid grid-cols-2 gap-2">
            <button onClick={() => { setType('income'); setCategory('Vente produits'); }} className={`flex items-center gap-2 px-4 py-3 rounded-xl border-2 transition-all ${type === 'income' ? 'border-green-500 bg-green-50 text-green-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
              <ArrowDownCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Encaissement</span>
            </button>
            <button onClick={() => { setType('expense'); setCategory('Achat matieres'); }} className={`flex items-center gap-2 px-4 py-3 rounded-xl border-2 transition-all ${type === 'expense' ? 'border-red-500 bg-red-50 text-red-700' : 'border-slate-200 text-slate-500 hover:border-slate-300'}`}>
              <ArrowUpCircle className="w-5 h-5" />
              <span className="text-sm font-medium">Decaissement</span>
            </button>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Categorie</label>
              <select value={category} onChange={(e) => setCategory(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm">
                {categories.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Montant (FCFA)</label>
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" placeholder="0" />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Mode de paiement</label>
            <div className="flex flex-wrap gap-2">
              {(Object.keys(PAYMENT_METHOD_LABELS) as PaymentMethod[]).map((pm) => (
                <button key={pm} onClick={() => setPaymentMethod(pm)} className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${paymentMethod === pm ? 'bg-emerald-600 text-white' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}>
                  {PAYMENT_METHOD_LABELS[pm]}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Description (optionnel)</label>
            <input value={description} onChange={(e) => setDescription(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" placeholder="Note..." />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1">Reference (optionnel)</label>
            <input value={reference} onChange={(e) => setReference(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" placeholder="N° facture, bon..." />
          </div>

          <button onClick={handleSubmit} className="w-full py-2.5 rounded-xl bg-emerald-600 text-white font-medium text-sm hover:bg-emerald-700 transition-colors">
            Enregistrer l'operation
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Chart of Accounts ────────────────────────────────────────────────────────
function ChartOfAccounts({ accounts, onAdd, onDelete }: { accounts: AccountingAccount[]; onAdd: (acc: AccountingAccountInsert) => void; onDelete: (id: string) => void }) {
  const [showForm, setShowForm] = useState(false);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [type, setType] = useState<AccountingAccount['type']>('expense');
  const [parentCode, setParentCode] = useState('');

  const typeLabels: Record<AccountingAccount['type'], string> = {
    asset: 'Actif',
    liability: 'Passif',
    equity: 'Capitaux',
    revenue: 'Produits',
    expense: 'Charges',
  };

  const typeColors: Record<AccountingAccount['type'], string> = {
    asset: 'bg-blue-100 text-blue-700',
    liability: 'bg-amber-100 text-amber-700',
    equity: 'bg-purple-100 text-purple-700',
    revenue: 'bg-green-100 text-green-700',
    expense: 'bg-red-100 text-red-700',
  };

  const handleSubmit = () => {
    if (!code || !name) return;
    onAdd({ code, name, type, parent_code: parentCode || null });
    setCode(''); setName(''); setParentCode(''); setType('expense'); setShowForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-semibold text-slate-800">Plan comptable</h2>
          <p className="text-sm text-slate-500">Comptes utilises pour les ecritures comptables</p>
        </div>
        <button onClick={() => setShowForm(!showForm)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-medium bg-emerald-600 text-white hover:bg-emerald-700 transition-colors">
          <Plus className="w-4 h-4" /> Nouveau compte
        </button>
      </div>

      {showForm && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Code</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" placeholder="8000" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nom</label>
            <input value={name} onChange={(e) => setName(e.target.value)} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm" placeholder="Nom du compte" />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as AccountingAccount['type'])} className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-sm">
              {(Object.keys(typeLabels) as AccountingAccount['type'][]).map((t) => <option key={t} value={t}>{typeLabels[t]}</option>)}
            </select>
          </div>
          <button onClick={handleSubmit} className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-medium text-sm hover:bg-emerald-700 transition-colors">
            Ajouter
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-medium">Code</th>
                <th className="text-left px-4 py-3 font-medium">Nom</th>
                <th className="text-left px-4 py-3 font-medium">Type</th>
                <th className="text-left px-4 py-3 font-medium">Compte parent</th>
                <th className="px-4 py-3"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {accounts.map((a) => (
                <tr key={a.id} className="hover:bg-slate-50 transition-colors">
                  <td className="px-4 py-3 font-mono text-xs text-slate-700">{a.code}</td>
                  <td className="px-4 py-3 text-slate-700 font-medium">{a.name}</td>
                  <td className="px-4 py-3"><span className={`px-2 py-0.5 rounded-full text-xs font-medium ${typeColors[a.type]}`}>{typeLabels[a.type]}</span></td>
                  <td className="px-4 py-3 text-slate-500 font-mono text-xs">{a.parent_code ?? '-'}</td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => onDelete(a.id)} className="text-slate-300 hover:text-red-500 transition-colors"><X className="w-4 h-4" /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
