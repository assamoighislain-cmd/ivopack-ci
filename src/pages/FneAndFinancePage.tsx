import React, { useState } from 'react';
import { Check, Download, FileCheck2, Plus, Printer, X } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { FneInvoice, PaymentMethod, SpendingIntention } from '../types';
import {
  clampStr,
  computeTreasurySummary,
  downloadCsv,
  formatDateFr,
  formatFcfa,
  formatNumber,
  PAYMENT_METHOD_LABELS,
} from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  KpiRow,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

const ACCOUNTING_CATEGORIES = [
  { label: 'Vente clients', code: '701', type: 'income' as const },
  { label: 'Apport / Autre produit', code: '758', type: 'income' as const },
  { label: 'Achat matières premières (PET)', code: '601', type: 'expense' as const },
  { label: 'Carburant & Logistique', code: '605', type: 'expense' as const },
  { label: 'Électricité & Eau (CIE/SODECI)', code: '6051', type: 'expense' as const },
  { label: 'Maintenance & Pièces', code: '624', type: 'expense' as const },
  { label: 'Frais généraux & Administration', code: '628', type: 'expense' as const },
  { label: 'Taxes & Impôts DGI', code: '641', type: 'expense' as const },
];

export function FnePage() {
  const { fneInvoices, orders, settings, createEntity, updateEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<FneInvoice | null>(null);
  const [saving, setSaving] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [clientNcc, setClientNcc] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Virement bancaire');
  const [tvaRate, setTvaRate] = useState('18');

  const uncertifiedOrders = orders.filter((o) => !o.fneCertified && o.status !== 'cancelled');

  const handleEmitFne = async (e: React.FormEvent) => {
    e.preventDefault();
    const order = orders.find((o) => o.id === orderId);
    if (!order) {
      notify('Sélectionnez une commande à facturer.', 'info');
      return;
    }
    setSaving(true);
    try {
      const rate = Math.max(0, Math.min(100, Number(tvaRate) || 18));
      const totalTtc = order.total;
      const totalHt = Math.round(totalTtc / (1 + rate / 100));
      const tvaAmount = totalTtc - totalHt;
      const seq = String(fneInvoices.length + 143).padStart(6, '0');
      const fneReference = `FNE-CI-${new Date().getFullYear()}-${seq}`;
      const verificationCode = `DGI-FNE-${Math.random().toString(36).slice(2, 7).toUpperCase()}-IVOPACK`;

      await createEntity('fne_invoices', {
        fneReference,
        orderId: order.id,
        orderReference: order.reference,
        clientId: order.clientId,
        clientName: order.clientName,
        clientNcc: clampStr(clientNcc, 60),
        paymentMethod: clampStr(paymentMethod, 40),
        items: order.items.slice(0, 30),
        totalHt,
        tvaRate: rate,
        tvaAmount,
        totalTtc,
        status: 'certified',
        environment: settings?.fneEnvironment || 'sandbox',
        pointOfSale: settings?.fnePointOfSale || 'Abidjan-Yopougon',
        verificationCode,
      });

      await updateEntity('orders', order.id, { fneCertified: true });
      notify(`Facture normalisée ${fneReference} certifiée.`, 'success');
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur certification FNE.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Facturation Normalisée FNE"
        subtitle={`DGI Côte d'Ivoire · Point de vente : ${settings?.fnePointOfSale || 'Abidjan-Yopougon'} · Environnement : ${
          settings?.fneEnvironment === 'production' ? 'Production' : 'Sandbox'
        }`}
        actions={
          <button
            type="button"
            onClick={() => {
              setOrderId(uncertifiedOrders[0]?.id || orders[0]?.id || '');
              setClientNcc('');
              setOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <FileCheck2 className="w-4 h-4" />
            Émettre facture FNE
          </button>
        }
      />

      <KpiRow
        items={[
          { label: 'Factures émises', value: String(fneInvoices.length) },
          {
            label: 'Total facturé TTC',
            value: formatFcfa(fneInvoices.filter((f) => f.status !== 'cancelled').reduce((s, f) => s + f.totalTtc, 0)),
            tone: 'positive',
          },
          {
            label: 'TVA collectée (18%)',
            value: formatFcfa(fneInvoices.filter((f) => f.status !== 'cancelled').reduce((s, f) => s + f.tvaAmount, 0)),
          },
          { label: 'Commandes à certifier', value: String(uncertifiedOrders.length), tone: uncertifiedOrders.length > 0 ? 'warning' : 'default' },
        ]}
      />

      {fneInvoices.length === 0 ? (
        <EmptyState
          title="Aucune facture FNE émise"
          description="Transformez vos commandes clients en factures normalisées électroniques conformes DGI Côte d'Ivoire."
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Référence FNE</th>
                  <th className="px-5 py-3">Client / NCC</th>
                  <th className="px-5 py-3">Commande</th>
                  <th className="px-5 py-3 text-right">Montant HT</th>
                  <th className="px-5 py-3 text-right">TVA</th>
                  <th className="px-5 py-3 text-right">Total TTC</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {fneInvoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/70">
                    <td className="px-5 py-3.5">
                      <p className="font-mono text-xs font-semibold text-slate-900">{inv.fneReference}</p>
                      <p className="text-[11px] text-emerald-700 font-medium">
                        {inv.status === 'certified' ? 'Certifiée' : inv.status === 'draft' ? 'Brouillon' : 'Annulée'} ·{' '}
                        {inv.environment}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-slate-900">{inv.clientName}</p>
                      <p className="text-xs font-mono text-slate-500">{inv.clientNcc || 'NCC non renseigné'}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-slate-600">{inv.orderReference || '—'}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700">{formatFcfa(inv.totalHt)}</td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-600">{formatFcfa(inv.tvaAmount)}</td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-slate-900">
                      {formatFcfa(inv.totalTtc)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPreview(inv)}
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-700 hover:underline cursor-pointer"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        Aperçu
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Émettre une facture normalisée FNE" maxWidth="max-w-lg">
        <form onSubmit={handleEmitFne} className="space-y-4">
          <Field label="Commande source" required>
            <select required value={orderId} onChange={(e) => setOrderId(e.target.value)} className={INPUT_CLS}>
              <option value="">Sélectionner une commande</option>
              {orders
                .filter((o) => o.status !== 'cancelled')
                .map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.reference} — {o.clientName} ({formatFcfa(o.total)}) {o.fneCertified ? '[Déjà certifiée]' : ''}
                  </option>
                ))}
            </select>
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="NCC Client (Compte Contribuable)">
              <input
                type="text"
                value={clientNcc}
                onChange={(e) => setClientNcc(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
                placeholder="CI-ABJ-2024-B-00001"
              />
            </Field>
            <Field label="Taux TVA (%)">
              <input
                type="number"
                min={0}
                max={100}
                value={tvaRate}
                onChange={(e) => setTvaRate(e.target.value)}
                className={`${INPUT_CLS} font-mono`}
              />
            </Field>
          </div>
          <Field label="Mode de règlement">
            <select value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={INPUT_CLS}>
              <option value="Virement bancaire">Virement bancaire</option>
              <option value="Espèces">Espèces</option>
              <option value="Mobile Money">Mobile Money (Wave / Orange Money)</option>
              <option value="Chèque">Chèque</option>
            </select>
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Certification...' : 'Certifier FNE'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={Boolean(preview)} onClose={() => setPreview(null)} title={`Facture FNE · ${preview?.fneReference || ''}`}>
        {preview && (
          <div className="space-y-5">
            <div className="flex items-start justify-between border-b border-slate-200 pb-4">
              <div>
                <p className="font-display text-lg font-bold text-slate-900">
                  {settings?.fneEstablishment || settings?.companyName || 'IVOPACK CI'}
                </p>
                <p className="text-xs text-slate-500">{settings?.address || 'Zone Industrielle de Yopougon, Abidjan'}</p>
                <p className="text-xs text-slate-500">Point de vente : {preview.pointOfSale || 'Abidjan-Yopougon'}</p>
              </div>
              <div className="text-right text-xs">
                <p className="font-mono font-bold text-slate-900">{preview.fneReference}</p>
                <p className="font-mono text-emerald-700 mt-0.5">Code DGI : {preview.verificationCode}</p>
                <p className="text-slate-500 mt-0.5">Émise le {formatDateFr(preview.createdAt)}</p>
              </div>
            </div>

            <div className="text-sm">
              <p className="text-xs text-slate-500">Facturé à</p>
              <p className="font-semibold text-slate-900">{preview.clientName}</p>
              {preview.clientNcc && <p className="text-xs font-mono text-slate-600">NCC : {preview.clientNcc}</p>}
            </div>

            <table className="w-full text-sm border border-slate-200 rounded-lg overflow-hidden">
              <thead>
                <tr className="bg-slate-50 text-left text-xs text-slate-500 border-b border-slate-200">
                  <th className="px-4 py-2.5">Article</th>
                  <th className="px-4 py-2.5 text-right">Qté</th>
                  <th className="px-4 py-2.5 text-right">PU</th>
                  <th className="px-4 py-2.5 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {preview.items.map((it, i) => (
                  <tr key={i}>
                    <td className="px-4 py-2.5 text-slate-900">{it.productName}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(it.quantity)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatFcfa(it.unitPrice)}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatFcfa(it.lineTotal)}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="flex flex-col items-end space-y-1 text-sm">
              <p className="text-slate-600">Total HT : <span className="font-mono text-slate-900">{formatFcfa(preview.totalHt)}</span></p>
              <p className="text-slate-600">TVA ({preview.tvaRate}%) : <span className="font-mono text-slate-900">{formatFcfa(preview.tvaAmount)}</span></p>
              <p className="text-base font-bold text-slate-900">Net à payer TTC : <span className="font-mono text-sky-700">{formatFcfa(preview.totalTtc)}</span></p>
            </div>

            <p className="text-xs text-slate-500 border-t border-slate-200 pt-3">
              {settings?.fneCommercialMessage || 'Merci pour votre confiance — IVOPACK CI'} ·{' '}
              {settings?.fneFooter || 'IVOPACK CI — Emballages & Bouteilles PET'}
            </p>

            <div className="no-print flex justify-end gap-2.5">
              <button type="button" onClick={() => setPreview(null)} className={BTN_SECONDARY}>Fermer</button>
              <button type="button" onClick={() => window.print()} className={BTN_PRIMARY}>
                <Printer className="w-4 h-4" />
                Imprimer la facture
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

export function CashPage() {
  const { cashRegisters, cashTransactions, createEntity, notify } = useErp();
  const [txOpen, setTxOpen] = useState(false);
  const [regOpen, setRegOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [typeFilter, setTypeFilter] = useState<'all' | 'income' | 'expense'>('all');

  const [regForm, setRegForm] = useState({ name: 'Caisse Secondaire Atelier', openingBalance: '500000' });
  const [txForm, setTxForm] = useState({
    registerId: '',
    type: 'income' as 'income' | 'expense',
    category: 'Vente clients',
    accountCode: '701',
    amount: '',
    paymentMethod: 'cash' as PaymentMethod,
    description: '',
    reference: '',
  });

  const treasury = computeTreasurySummary(cashRegisters, cashTransactions);
  const openingTotal = treasury.openingBalance;
  const totalIn = treasury.totalIn;
  const totalOut = treasury.totalOut;
  const balance = treasury.balance;
  const defaultRegister = cashRegisters.find((r) => r.status === 'open') || cashRegisters[0];

  const filtered = cashTransactions.filter((t) => typeFilter === 'all' || t.type === typeFilter);

  const handleCreateReg = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEntity('cash_registers', {
        name: clampStr(regForm.name, 120),
        openingBalance: Number(regForm.openingBalance) || 0,
        status: 'open',
      });
      notify('Nouvelle caisse ouverte.', 'success');
      setRegOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur création caisse.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreateTx = async (e: React.FormEvent) => {
    e.preventDefault();
    const reg = cashRegisters.find((r) => r.id === txForm.registerId) || defaultRegister;
    if (!reg) {
      notify('Ouvrez d’abord une caisse.', 'info');
      return;
    }
    setSaving(true);
    try {
      const seq = String(cashTransactions.length + 1).padStart(3, '0');
      await createEntity('cash_transactions', {
        registerId: reg.id,
        registerName: reg.name,
        type: txForm.type,
        category: clampStr(txForm.category, 100),
        accountCode: clampStr(txForm.accountCode, 20),
        amount: Math.max(1, Number(txForm.amount) || 0),
        paymentMethod: txForm.paymentMethod,
        description: clampStr(txForm.description, 300),
        reference:
          clampStr(txForm.reference, 80) ||
          `${txForm.type === 'income' ? 'ENC' : 'DEC'}-${new Date().getFullYear()}-${seq}`,
      });
      notify('Opération de caisse enregistrée.', 'success');
      setTxOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur écriture caisse.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    downloadCsv(
      'ivopack-journal-caisse.csv',
      ['Référence', 'Type', 'Compte', 'Catégorie', 'Mode', 'Description', 'Montant FCFA'],
      filtered.map((t) => [
        t.reference || '',
        t.type === 'income' ? 'Encaissement' : 'Décaissement',
        t.accountCode || '',
        t.category,
        PAYMENT_METHOD_LABELS[t.paymentMethod],
        t.description || '',
        t.type === 'income' ? t.amount : -t.amount,
      ])
    );
  };

  return (
    <div>
      <PageHeader
        title="Caisse & Trésorerie"
        subtitle={`${cashRegisters.length} caisse(s) · Plan comptable SYSCOHADA`}
        actions={
          <>
            <button type="button" onClick={exportCsv} className={BTN_SECONDARY}>
              <Download className="w-4 h-4" />
              Exporter CSV
            </button>
            <button type="button" onClick={() => setRegOpen(true)} className={BTN_SECONDARY}>
              Nouvelle caisse
            </button>
            <button
              type="button"
              onClick={() => {
                setTxForm({
                  registerId: defaultRegister?.id || '',
                  type: 'income',
                  category: 'Vente clients',
                  accountCode: '701',
                  amount: '',
                  paymentMethod: 'cash',
                  description: '',
                  reference: '',
                });
                setTxOpen(true);
              }}
              className={BTN_PRIMARY}
            >
              <Plus className="w-4 h-4" />
              Nouvelle opération
            </button>
          </>
        }
      />

      <KpiRow
        items={[
          { label: 'Solde net disponible', value: formatFcfa(balance), tone: balance >= 0 ? 'positive' : 'danger' },
          { label: "Fonds d'ouverture", value: formatFcfa(openingTotal) },
          { label: 'Total encaissements', value: formatFcfa(totalIn), tone: 'positive' },
          { label: 'Total décaissements', value: formatFcfa(totalOut), tone: 'warning' },
        ]}
      />

      <div className="mb-4 flex items-center gap-1 p-1 bg-slate-100 rounded-lg w-fit">
        {(['all', 'income', 'expense'] as const).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => setTypeFilter(t)}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
              typeFilter === t ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            {t === 'all' ? 'Toutes les écritures' : t === 'income' ? 'Encaissements' : 'Décaissements'}
          </button>
        ))}
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                <th className="px-5 py-3">Réf. & Date</th>
                <th className="px-5 py-3">Compte / Catégorie</th>
                <th className="px-5 py-3">Libellé</th>
                <th className="px-5 py-3">Mode règlement</th>
                <th className="px-5 py-3 text-right">Montant</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((tx) => (
                <tr key={tx.id} className="hover:bg-slate-50/70">
                  <td className="px-5 py-3.5">
                    <p className="font-mono text-xs font-semibold text-slate-900">{tx.reference || '—'}</p>
                    <p className="text-xs text-slate-500">{formatDateFr(tx.createdAt)}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <p className="font-medium text-slate-900">{tx.category}</p>
                    <p className="text-xs font-mono text-slate-500">Compte {tx.accountCode || '571'}</p>
                  </td>
                  <td className="px-5 py-3.5 text-slate-700">{tx.description || '—'}</td>
                  <td className="px-5 py-3.5 text-xs text-slate-600">{PAYMENT_METHOD_LABELS[tx.paymentMethod]}</td>
                  <td
                    className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums ${
                      tx.type === 'income' ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {tx.type === 'income' ? '+' : '-'}
                    {formatFcfa(tx.amount)}
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="px-5 py-8 text-center text-slate-500">
                    Aucune opération enregistrée.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal open={regOpen} onClose={() => setRegOpen(false)} title="Ouvrir une caisse" maxWidth="max-w-md">
        <form onSubmit={handleCreateReg} className="space-y-4">
          <Field label="Nom de la caisse" required>
            <input type="text" required value={regForm.name} onChange={(e) => setRegForm({ ...regForm, name: e.target.value })} className={INPUT_CLS} />
          </Field>
          <Field label="Solde d'ouverture (FCFA)" required>
            <input type="number" required value={regForm.openingBalance} onChange={(e) => setRegForm({ ...regForm, openingBalance: e.target.value })} className={`${INPUT_CLS} font-mono`} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setRegOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Création...' : 'Ouvrir'}</button>
          </div>
        </form>
      </Modal>

      <Modal open={txOpen} onClose={() => setTxOpen(false)} title="Nouvelle opération de caisse" maxWidth="max-w-lg">
        <form onSubmit={handleCreateTx} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Caisse" required>
              <select value={txForm.registerId} onChange={(e) => setTxForm({ ...txForm, registerId: e.target.value })} className={INPUT_CLS}>
                {cashRegisters.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Sens de l'opération">
              <select
                value={txForm.type}
                onChange={(e) => {
                  const nextType = e.target.value as 'income' | 'expense';
                  const defaultCat = ACCOUNTING_CATEGORIES.find((c) => c.type === nextType)!;
                  setTxForm({ ...txForm, type: nextType, category: defaultCat.label, accountCode: defaultCat.code });
                }}
                className={INPUT_CLS}
              >
                <option value="income">Encaissement (+)</option>
                <option value="expense">Décaissement (-)</option>
              </select>
            </Field>
            <Field label="Catégorie comptable">
              <select
                value={txForm.category}
                onChange={(e) => {
                  const found = ACCOUNTING_CATEGORIES.find((c) => c.label === e.target.value);
                  setTxForm({ ...txForm, category: e.target.value, accountCode: found?.code || '571' });
                }}
                className={INPUT_CLS}
              >
                {ACCOUNTING_CATEGORIES.filter((c) => c.type === txForm.type).map((c) => (
                  <option key={c.code} value={c.label}>
                    {c.code} — {c.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Montant (FCFA)" required>
              <input type="number" min={1} required value={txForm.amount} onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Mode de règlement">
              <select value={txForm.paymentMethod} onChange={(e) => setTxForm({ ...txForm, paymentMethod: e.target.value as PaymentMethod })} className={INPUT_CLS}>
                {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Référence pièce">
              <input type="text" value={txForm.reference} onChange={(e) => setTxForm({ ...txForm, reference: e.target.value })} className={`${INPUT_CLS} font-mono`} placeholder="Auto-générée" />
            </Field>
          </div>
          <Field label="Libellé / Justification" required>
            <input type="text" required value={txForm.description} onChange={(e) => setTxForm({ ...txForm, description: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setTxOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Validation...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function SpendingIntentionsPage() {
  const { spendingIntentions, cashRegisters, role, profile, createEntity, updateEntity, notify } = useErp();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    service: 'Maintenance',
    title: '',
    category: 'Maintenance',
    amount: '',
    paymentMethod: 'cash' as PaymentMethod,
    description: '',
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await createEntity('spending_intentions', {
        service: clampStr(form.service, 60),
        title: clampStr(form.title, 160),
        category: clampStr(form.category, 100),
        amount: Math.max(1, Number(form.amount) || 0),
        paymentMethod: form.paymentMethod,
        description: clampStr(form.description, 500),
        status: 'pending',
        requesterName: profile?.fullName || 'Collaborateur',
      });
      notify('Intention de dépense soumise à la Direction.', 'success');
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur soumission.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDecision = async (item: SpendingIntention, decision: 'approved' | 'rejected') => {
    try {
      await updateEntity('spending_intentions', item.id, {
        status: decision,
        validatedBy: profile?.fullName || 'Direction IVOPACK',
        rejectionReason: decision === 'rejected' ? 'Reporté par la Direction' : '',
      });

      if (decision === 'approved' && cashRegisters.length > 0) {
        const mainReg = cashRegisters.find((r) => r.status === 'open') || cashRegisters[0];
        await createEntity('cash_transactions', {
          registerId: mainReg.id,
          registerName: mainReg.name,
          type: 'expense',
          category: item.category || item.service,
          accountCode: '628',
          amount: item.amount,
          paymentMethod: item.paymentMethod,
          description: `Dépense validée : ${item.title}`,
          reference: `DEC-INT-${item.id.slice(-4).toUpperCase()}`,
        });
      }

      notify(
        decision === 'approved'
          ? 'Dépense approuvée et imputée en caisse.'
          : 'Intention de dépense rejetée.',
        decision === 'approved' ? 'success' : 'info'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Action refusée.', 'error');
    }
  };

  const pendingTotal = spendingIntentions
    .filter((s) => s.status === 'pending')
    .reduce((sum, s) => sum + s.amount, 0);

  return (
    <div>
      <PageHeader
        title="Intentions de dépenses"
        subtitle="Demandes d'engagement budgétaire par service et circuit de validation Direction"
        actions={
          <button
            type="button"
            onClick={() => {
              setForm({
                service: 'Maintenance',
                title: '',
                category: 'Maintenance',
                amount: '',
                paymentMethod: 'cash',
                description: '',
              });
              setOpen(true);
            }}
            className={BTN_PRIMARY}
          >
            <Plus className="w-4 h-4" />
            Soumettre une demande
          </button>
        }
      />

      <KpiRow
        items={[
          { label: 'Demandes en attente', value: String(spendingIntentions.filter((s) => s.status === 'pending').length), tone: 'warning' },
          { label: 'Montant en attente', value: formatFcfa(pendingTotal) },
          { label: 'Approuvées', value: String(spendingIntentions.filter((s) => s.status === 'approved').length), tone: 'positive' },
          { label: 'Rejetées', value: String(spendingIntentions.filter((s) => s.status === 'rejected').length) },
        ]}
      />

      {spendingIntentions.length === 0 ? (
        <EmptyState
          title="Aucune intention de dépense"
          description="Soumettez une demande d'achat ou de frais opérationnels pour validation par la Direction."
        />
      ) : (
        <div className="space-y-3">
          {spendingIntentions.map((item) => (
            <div
              key={item.id}
              className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">{item.service}</span>
                  <span>·</span>
                  <span>Demandeur : {item.requesterName || 'Équipe'}</span>
                  <span>·</span>
                  <span>{PAYMENT_METHOD_LABELS[item.paymentMethod]}</span>
                  <span>·</span>
                  <span
                    className={`font-semibold ${
                      item.status === 'approved'
                        ? 'text-emerald-700'
                        : item.status === 'rejected'
                          ? 'text-rose-700'
                          : 'text-amber-700'
                    }`}
                  >
                    {item.status === 'approved' ? 'Approuvée' : item.status === 'rejected' ? 'Rejetée' : 'En attente'}
                  </span>
                </div>
                <p className="text-base font-semibold text-slate-900 mt-1">{item.title}</p>
                {item.description && <p className="text-xs text-slate-600 mt-0.5">{item.description}</p>}
              </div>

              <div className="flex items-center gap-4 shrink-0">
                <p className="font-mono text-base font-bold text-slate-900 tabular-nums">{formatFcfa(item.amount)}</p>
                {role === 'admin' && item.status === 'pending' && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleDecision(item, 'rejected')}
                      className={BTN_SECONDARY}
                    >
                      <X className="w-4 h-4 text-rose-600" />
                      Rejeter
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDecision(item, 'approved')}
                      className={BTN_PRIMARY}
                    >
                      <Check className="w-4 h-4" />
                      Approuver
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Nouvelle intention de dépense" maxWidth="max-w-lg">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Service demandeur">
              <select value={form.service} onChange={(e) => setForm({ ...form, service: e.target.value })} className={INPUT_CLS}>
                <option value="Maintenance">Maintenance</option>
                <option value="Production">Production</option>
                <option value="Logistique">Logistique</option>
                <option value="Commercial">Commercial</option>
                <option value="Stock">Stock</option>
                <option value="Direction">Direction</option>
              </select>
            </Field>
            <Field label="Montant estimé (FCFA)" required>
              <input type="number" min={1} required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Objet de la dépense" required>
            <input type="text" required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className={INPUT_CLS} />
          </Field>
          <Field label="Mode de règlement souhaité">
            <select value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value as PaymentMethod })} className={INPUT_CLS}>
              {Object.entries(PAYMENT_METHOD_LABELS).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Justification">
            <textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={INPUT_CLS} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Envoi...' : 'Soumettre'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
