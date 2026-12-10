import React from 'react';
import { X } from 'lucide-react';

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-7">
      <div className="min-w-0">
        <h2 className="font-display text-2xl sm:text-[27px] font-bold tracking-[-0.025em] text-slate-900 leading-tight">
          {title}
        </h2>
        {subtitle && <p className="text-sm text-slate-500 mt-1.5 leading-relaxed">{subtitle}</p>}
      </div>
      {actions && <div className="flex items-center gap-2.5 flex-wrap shrink-0">{actions}</div>}
    </div>
  );
}

export function KpiRow({
  items,
}: {
  items: { label: string; value: string; note?: string; tone?: 'default' | 'positive' | 'warning' | 'danger' }[];
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 mb-7">
      {items.map((item) => {
        const valueColor =
          item.tone === 'positive'
            ? 'text-emerald-700'
            : item.tone === 'warning'
              ? 'text-amber-700'
              : item.tone === 'danger'
                ? 'text-rose-700'
                : 'text-slate-900';
        return (
          <div
            key={item.label}
            className="bg-white border border-slate-200/80 rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] hover:border-slate-300/90 hover:shadow-[0_4px_14px_rgba(15,23,42,0.06)] transition-all duration-150"
          >
            <p className="text-xs font-semibold text-slate-500 tracking-[0.01em]">{item.label}</p>
            <p
              className={`mt-2.5 font-mono text-2xl sm:text-[26px] font-semibold tracking-[-0.02em] leading-none tabular-nums ${valueColor}`}
            >
              {item.value}
            </p>
            {item.note && <p className="mt-2.5 text-xs text-slate-500 leading-snug">{item.note}</p>}
          </div>
        );
      })}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200/80 rounded-2xl p-10 text-center shadow-[0_1px_3px_rgba(15,23,42,0.03)]">
      <h3 className="font-display text-base font-semibold text-slate-900">{title}</h3>
      <p className="text-sm text-slate-500 mt-1.5 max-w-md mx-auto leading-relaxed">{description}</p>
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}

export function Modal({
  open,
  onClose,
  title,
  maxWidth = 'max-w-2xl',
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  maxWidth?: string;
  children: React.ReactNode;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/45 backdrop-blur-[2px]">
      <div
        className={`bg-white border border-slate-200/90 rounded-2xl shadow-[0_24px_60px_rgba(15,23,42,0.22)] w-full ${maxWidth} max-h-[90vh] flex flex-col overflow-hidden animate-[modalIn_160ms_ease-out]`}
      >
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50/60 flex items-center justify-between gap-4 shrink-0">
          <h3 className="font-display text-lg font-semibold text-slate-900">{title}</h3>
          <button
            type="button"
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 rounded-xl transition-colors cursor-pointer"
            aria-label="Fermer la fenêtre"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-6 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}

export function Field({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="block text-xs font-semibold text-slate-700 mb-1.5 tracking-[0.005em]">
        {label}
        {required && <span className="text-rose-600 ml-0.5">*</span>}
      </span>
      {children}
    </label>
  );
}

export const INPUT_CLS =
  'w-full px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-slate-200/95 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.03)] hover:border-slate-300 focus:outline-none focus:ring-4 focus:ring-sky-500/12 focus:border-sky-500 transition-all duration-150';

export const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13.5px] font-semibold tracking-[-0.01em] text-white bg-gradient-to-b from-sky-500 to-sky-600 hover:from-sky-500 hover:to-sky-700 active:scale-[0.985] disabled:opacity-55 disabled:pointer-events-none rounded-xl shadow-[0_1px_2px_rgba(2,132,199,0.28),inset_0_1px_0_rgba(255,255,255,0.22)] hover:shadow-[0_4px_12px_rgba(2,132,199,0.28),inset_0_1px_0_rgba(255,255,255,0.25)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 focus-visible:ring-offset-1 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer';

export const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 px-4 py-2.5 text-[13.5px] font-semibold tracking-[-0.01em] text-slate-700 bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50/90 hover:text-slate-900 active:scale-[0.985] disabled:opacity-55 disabled:pointer-events-none rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:shadow-[0_2px_6px_rgba(15,23,42,0.06)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/30 focus-visible:ring-offset-1 transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer';
