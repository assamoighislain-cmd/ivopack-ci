import {
  CashRegister,
  CashTransaction,
  Order,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductionStatus,
} from '../types';

export interface ProductSalesRow {
  id: string;
  name: string;
  qty: number;
  ca: number;
}

export function aggregateProductsByRevenue(
  products: Product[],
  orders: Order[],
  options?: { onlyCatalogProducts?: boolean }
): ProductSalesRow[] {
  const byId = new Map<string, ProductSalesRow>();
  const idByNormName = new Map<string, string>();

  products.forEach((p) => {
    const label = `${p.name} ${p.volume || ''}`.trim() || p.name;
    byId.set(p.id, { id: p.id, name: label, qty: 0, ca: 0 });
    idByNormName.set(label.toLowerCase(), p.id);
  });

  orders.forEach((o) => {
    o.items.forEach((it) => {
      const label = `${it.productName} ${it.volume || ''}`.trim() || 'Produit';
      const norm = label.toLowerCase();
      let target = it.productId ? byId.get(it.productId) : undefined;
      if (!target) {
        const matchedId = idByNormName.get(norm);
        if (matchedId) target = byId.get(matchedId);
      }
      if (!target) {
        if (options?.onlyCatalogProducts) return;
        const key = it.productId || `item_${norm}`;
        target = { id: key, name: label, qty: 0, ca: 0 };
        byId.set(key, target);
        idByNormName.set(norm, key);
      }
      target.qty += it.quantity || 0;
      target.ca += it.lineTotal || 0;
    });
  });

  return Array.from(byId.values()).sort(
    (a, b) => b.ca - a.ca || b.qty - a.qty || a.name.localeCompare(b.name, 'fr')
  );
}

export interface TreasurySummary {
  balance: number;
  openingBalance: number;
  totalIn: number;
  totalOut: number;
  openCount: number;
  closedCount: number;
}

export function computeTreasurySummary(
  cashRegisters: CashRegister[],
  cashTransactions: CashTransaction[]
): TreasurySummary {
  const openRegisters = cashRegisters.filter((r) => r.status === 'open');
  const closedRegisters = cashRegisters.filter((r) => r.status === 'closed');
  const allRegIds = new Set(cashRegisters.map((r) => r.id));

  const sumTx = (txs: CashTransaction[]) => {
    let totalIn = 0;
    let totalOut = 0;
    for (const t of txs) {
      if (t.type === 'income') totalIn += t.amount || 0;
      else totalOut += t.amount || 0;
    }
    return { totalIn, totalOut };
  };

  // Transactions not attached to any known cash register (general treasury entries)
  const orphanTx = cashTransactions.filter((t) => !t.registerId || !allRegIds.has(t.registerId));

  if (openRegisters.length > 0) {
    const openIds = new Set(openRegisters.map((r) => r.id));
    const activeTx = [
      ...cashTransactions.filter((t) => openIds.has(t.registerId)),
      ...orphanTx,
    ];
    const openingBalance = openRegisters.reduce((s, r) => s + (r.openingBalance || 0), 0);
    const { totalIn, totalOut } = sumTx(activeTx);
    return {
      balance: openingBalance + totalIn - totalOut,
      openingBalance,
      totalIn,
      totalOut,
      openCount: openRegisters.length,
      closedCount: closedRegisters.length,
    };
  }

  if (closedRegisters.length > 0) {
    // All registers are closed: reflect the most recently closed register's closing balance
    const sorted = [...closedRegisters].sort((a, b) => {
      const da = parseEntityDate(a.closedAt || a.openedAt || a.createdAt)?.getTime() || 0;
      const db = parseEntityDate(b.closedAt || b.openedAt || b.createdAt)?.getTime() || 0;
      return db - da;
    });
    const latest = sorted[0];
    const latestTx = cashTransactions.filter((t) => t.registerId === latest.id);
    const { totalIn, totalOut } = sumTx(latestTx);
    const computedLatest = (latest.openingBalance || 0) + totalIn - totalOut;
    const balance = latest.closingBalance !== undefined ? latest.closingBalance : computedLatest;
    return {
      balance,
      openingBalance: latest.openingBalance || 0,
      totalIn,
      totalOut,
      openCount: 0,
      closedCount: closedRegisters.length,
    };
  }

  // No registers exist yet: fall back to net transactions
  const { totalIn, totalOut } = sumTx(cashTransactions);
  return {
    balance: totalIn - totalOut,
    openingBalance: 0,
    totalIn,
    totalOut,
    openCount: 0,
    closedCount: 0,
  };
}

export function formatFcfa(amount: number | undefined | null): string {
  const val = Number.isFinite(Number(amount)) ? Math.round(Number(amount)) : 0;
  return `${val.toLocaleString('fr-FR')} FCFA`;
}

export function formatNumber(value: number | undefined | null): string {
  const val = Number.isFinite(Number(value)) ? Number(value) : 0;
  return val.toLocaleString('fr-FR');
}

export function parseEntityDate(input?: unknown): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (!trimmed) return null;
    const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (dateOnlyMatch) {
      const y = Number(dateOnlyMatch[1]);
      const m = Number(dateOnlyMatch[2]);
      const d = Number(dateOnlyMatch[3]);
      return new Date(y, m - 1, d);
    }
    const parsed = new Date(trimmed);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  if (
    typeof input === 'object' &&
    input !== null &&
    'toDate' in input &&
    typeof (input as { toDate: () => Date }).toDate === 'function'
  ) {
    const d = (input as { toDate: () => Date }).toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatDateFr(input?: unknown): string {
  const date = parseEntityDate(input);
  if (!date) return '—';
  return date.toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function toLocalDateIso(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getMonthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export function formatMonthLabelFr(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

export function todayIso(): string {
  return toLocalDateIso(new Date());
}

export function clampStr(val: string | undefined, max: number): string {
  return (val ?? '').trim().slice(0, max);
}

export function cleanRecord<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined && value !== null && value !== '') {
      result[key] = value;
    }
  }
  return result as Partial<T>;
}

export function generateDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36);
  return `${prefix}_${ts}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export const PRODUCT_CATEGORY_LABELS: Record<ProductCategory, { label: string; color: string }> = {
  produit_fini: { label: 'Produit fini', color: 'text-sky-700' },
  matiere_premiere: { label: 'Matière première', color: 'text-amber-700' },
  emballage: { label: 'Emballage', color: 'text-emerald-700' },
  piece_rechange: { label: 'Pièce de rechange', color: 'text-indigo-700' },
  autre: { label: 'Autre', color: 'text-slate-600' },
};

export const ORDER_STATUS_META: Record<OrderStatus, { label: string; color: string }> = {
  pending: { label: 'En attente', color: 'text-slate-600' },
  confirmed: { label: 'Confirmée', color: 'text-sky-700' },
  preparing: { label: 'En préparation', color: 'text-amber-700' },
  delivering: { label: 'En livraison', color: 'text-indigo-700' },
  delivered: { label: 'Livrée', color: 'text-emerald-700' },
  cancelled: { label: 'Annulée', color: 'text-rose-700' },
};

export const PRODUCTION_STATUS_META: Record<ProductionStatus, { label: string; color: string }> = {
  planned: { label: 'Planifié', color: 'text-slate-600' },
  in_progress: { label: 'En cours', color: 'text-sky-700' },
  completed: { label: 'Terminé', color: 'text-emerald-700' },
  cancelled: { label: 'Annulé', color: 'text-rose-700' },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Espèces',
  bank_transfer: 'Virement bancaire',
  mobile_money: 'Mobile Money (Wave / OM)',
  check: 'Chèque',
};

export function downloadCsv(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (cell: string | number) => {
    const str = String(cell ?? '').replace(/"/g, '""');
    return `"${str}"`;
  };
  const csv = [headers.map(escapeCell).join(';'), ...rows.map((r) => r.map(escapeCell).join(';'))].join('\n');
  const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
