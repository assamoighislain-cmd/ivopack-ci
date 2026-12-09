import React, { useState } from 'react';
import {
  Activity,
  BarChart3,
  Briefcase,
  Car,
  ClipboardList,
  Database,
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

export function AppShell({ currentPage, onNavigate, children }: AppShellProps) {
  const {
    profile,
    role,
    settings,
    loadingData,
    seeding,
    refreshAll,
    runDemoSeed,
    signOut,
    toasts,
    dismissToast,
  } = useErp();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(role));
  const currentItem = NAV_ITEMS.find((item) => item.id === currentPage);
  const roleInfo = ROLE_META[role];
  const needsDemoSeed = role === 'admin' && !loadingData && (!settings || !settings.demoSeeded);

  const handleNav = (id: PageId) => {
    onNavigate(id);
    setSidebarOpen(false);
  };

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-950/50 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      <aside
        className={`no-print fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 text-slate-200 flex flex-col transform transition-transform duration-200 lg:translate-x-0 lg:static lg:z-auto shrink-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-800 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <IvopackLogo size={34} />
            <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              {settings?.companyName || 'IVOPACK CRM'}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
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
                <p className="px-3 mb-1.5 text-[11px] font-medium text-slate-500 tracking-wide">{group}</p>
                <div className="space-y-0.5">
                  {groupItems.map((item) => {
                    const Icon = PAGE_ICONS[item.id];
                    const active = currentPage === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-sky-600 text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <Icon className="w-4 h-4 shrink-0" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-medium text-white truncate">{profile?.fullName || 'Utilisateur'}</p>
              <p className="text-xs text-slate-400 truncate">
                {roleInfo.label} · {profile?.email}
              </p>
            </div>
            <button
              type="button"
              onClick={() => void signOut()}
              className="p-2 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition-colors shrink-0 cursor-pointer"
              title="Se déconnecter"
              aria-label="Se déconnecter"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-16 bg-white border-b border-slate-200 px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-20">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-lg"
              aria-label="Ouvrir le menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 hidden sm:inline whitespace-nowrap">IVOPACK CI</span>
              <span className="text-slate-300 hidden sm:inline">/</span>
              <h1 className="font-display text-base font-semibold text-slate-900 truncate">
                {currentItem?.label || 'Tableau de bord'}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => void refreshAll()}
              disabled={loadingData}
              className="inline-flex items-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingData ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Actualiser</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>

      {toasts.length > 0 && (
        <div className="no-print fixed bottom-5 right-5 z-50 space-y-2 max-w-sm w-full">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-center justify-between gap-3 px-4 py-3 rounded-lg border text-sm shadow-sm ${
                t.tone === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : t.tone === 'info'
                    ? 'bg-sky-50 border-sky-200 text-sky-900'
                    : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <span>{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="text-current opacity-60 hover:opacity-100 cursor-pointer"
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
