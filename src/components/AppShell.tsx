import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Car,
  ClipboardList,
  Factory,
  FileCheck2,
  Fuel,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Receipt,
  RefreshCw,
  ShoppingCart,
  Tag,
  Truck,
  UserCheck,
  Users,
  Wallet,
  Warehouse,
  Wrench,
  X,
} from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { NAV_ITEMS, PageId, ROLE_META } from '../types';
import { IvopackLogo } from './IvopackLogo';
import { PWAInstallButton } from './PWAInstallButton';

const PAGE_ICONS: Record<PageId, React.ComponentType<{ className?: string }>> = {
  dashboard: LayoutDashboard,
  clients: Users,
  'client-map': MapPin,
  commercials: Briefcase,
  products: Package,
  orders: ShoppingCart,
  deliveries: Truck,
  livreurs: UserCheck,
  'livreur-orders': ClipboardList,
  stock: Warehouse,
  production: Factory,
  maintenance: Wrench,
  fne: FileCheck2,
  cash: Wallet,
  'spending-intentions': Receipt,
  'sales-report': BarChart3,
  'activity-report': Activity,
  vehicles: Car,
  'fuel-tracking': Fuel,
  'discount-coupons': Tag,
  users: Users,
};

const GROUPS = ['Pilotage', 'Commercial', 'Logistique', 'Industriel', 'Finance', 'Flotte & Admin'] as const;

interface AppShellProps {
  currentPage: PageId;
  onNavigate: (page: PageId) => void;
  children: React.ReactNode;
}

function getInitials(name?: string, email?: string): string {
  const source = (name || email || 'IP').trim();
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return source.slice(0, 2).toUpperCase();
}

export function AppShell({ currentPage, onNavigate, children }: AppShellProps) {
  const {
    profile,
    role,
    settings,
    loadingData,
    refreshAll,
    signOut,
    toasts,
    dismissToast,
  } = useErp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const currentItem = NAV_ITEMS.find((item) => item.id === currentPage);
  const roleInfo = ROLE_META[role];
  const initials = getInitials(profile?.fullName, profile?.email);

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F4F7FB] flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 backdrop-blur-[2px] z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-[#0B1220] text-slate-200 border-r border-white/[0.06] flex flex-col transform transition-transform duration-200 lg:translate-x-0 lg:static lg:z-auto shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-white/[0.07] shrink-0">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-3 text-left group cursor-pointer"
          >
            <IvopackLogo size={34} />
            <div className="min-w-0">
              <span className="block font-display text-[15.5px] font-bold tracking-[-0.02em] text-white whitespace-nowrap group-hover:text-sky-200 transition-colors">
                {settings?.companyName || 'IVOPACK CRM'}
              </span>
              <span className="block text-[10.5px] font-medium text-slate-400 tracking-wide">
                Abidjan · ERP
              </span>
            </div>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white hover:bg-white/[0.08] rounded-lg"
            aria-label="Fermer le menu"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Navigation principale">
          {GROUPS.map((group) => {
            const groupItems = visibleItems.filter((item) => item.group === group);
            if (groupItems.length === 0) return null;
            return (
              <div key={group}>
                <p className="px-3 mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-slate-500">
                  {group}
                </p>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = PAGE_ICONS[item.id];
                    const active = currentPage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13.5px] font-medium transition-all duration-150 whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-gradient-to-r from-sky-500 to-sky-600 text-white shadow-[0_2px_10px_rgba(2,132,199,0.34)]'
                            : 'text-slate-300/90 hover:bg-white/[0.06] hover:text-white'
                        }`}
                      >
                        <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-slate-400'}`} />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-3.5 border-t border-white/[0.07] shrink-0">
          <div className="flex items-center justify-between gap-2.5 bg-white/[0.04] border border-white/[0.06] rounded-xl p-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-lg bg-sky-500/15 border border-sky-400/25 text-sky-300 font-display font-bold text-xs flex items-center justify-center shrink-0">
                {initials}
              </div>
              <div className="min-w-0">
                <p className="text-[13px] font-semibold text-white truncate">{profile?.fullName || 'Utilisateur'}</p>
                <p className="text-[11px] text-slate-400 truncate">
                  {roleInfo.label}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="p-2 text-slate-400 hover:text-white hover:bg-white/[0.09] rounded-lg transition-colors shrink-0 cursor-pointer"
              title="Se déconnecter"
              aria-label="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white/85 backdrop-blur-md border-b border-slate-200/80 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-xl"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 font-medium hidden sm:inline whitespace-nowrap">
                {settings?.companyName || 'IVOPACK CI'}
              </span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display text-[15.5px] font-semibold text-slate-900 truncate">
                {currentItem?.label || 'Tableau de bord'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <PWAInstallButton variant="header" />
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loadingData}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/90 hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 active:scale-[0.985] disabled:opacity-55 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin text-sky-600' : 'text-slate-500'}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {toasts.length > 0 && (
        <div className="no-print fixed bottom-5 right-5 z-50 space-y-2.5 max-w-sm w-full">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center justify-between gap-3 px-4 py-3.5 rounded-xl border text-sm font-medium shadow-lg backdrop-blur-sm animate-[toastIn_180ms_ease-out] ${
                t.tone === 'error'
                  ? 'bg-rose-50/95 border-rose-200 text-rose-900'
                  : t.tone === 'info'
                    ? 'bg-sky-50/95 border-sky-200 text-sky-900'
                    : 'bg-emerald-50/95 border-emerald-200 text-emerald-900'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-current opacity-60 hover:opacity-100 p-0.5 rounded-md cursor-pointer"
                aria-label="Fermer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
