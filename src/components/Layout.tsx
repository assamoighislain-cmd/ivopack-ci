import { useState } from 'react';
import type { ReactNode } from 'react';
import { useAuth, UserRole } from '../hooks/useAuth';
import { useCompanySettings } from '../hooks/useCompanySettings';
import { useDeliveryNotification } from '../hooks/useDeliveryNotification';
import { usePushNotification } from '../hooks/usePushNotification';
import { Package, Users, LayoutDashboard, LogOut, Menu, ShoppingBag, Briefcase, Box, Truck, Warehouse, UserCog, Map, Factory, Wrench, UserCheck, ShieldCheck, Wallet, FileText, BarChart3, FileBarChart, Fuel, Ticket, Car } from 'lucide-react';

type Page = 'dashboard' | 'clients' | 'client-form' | 'client-detail' | 'client-map' | 'commercials' | 'orders' | 'order-form' | 'order-detail' | 'products' | 'deliveries' | 'livreurs' | 'livreur-orders' | 'stock' | 'users' | 'whatsapp-campaign' | 'production' | 'maintenance' | 'fne' | 'cash' | 'spending-intentions' | 'sales-report' | 'activity-report' | 'fuel-tracking' | 'discount-coupons' | 'vehicles';

interface LayoutProps {
  children: ReactNode;
  currentPage: Page;
  onNavigate: (page: Page, data?: Record<string, string>) => void;
}

const roleLabels: Record<UserRole, { label: string; color: string }> = {
  admin:            { label: 'Admin',            color: 'bg-red-100 text-red-700' },
  commercial:       { label: 'Commercial',       color: 'bg-blue-100 text-blue-700' },
  stock:            { label: 'Stock',            color: 'bg-emerald-100 text-emerald-700' },
  viewer:           { label: 'Observateur',      color: 'bg-slate-100 text-slate-600' },
  technicien:       { label: 'Technicien',       color: 'bg-orange-100 text-orange-700' },
  agent_production: { label: 'Agent Production', color: 'bg-orange-100 text-orange-700' },
  maintenancier:    { label: 'Maintenancier',    color: 'bg-teal-100 text-teal-700' },
  livreur:          { label: 'Livreur',          color: 'bg-blue-100 text-blue-700' },
  assistante_direction: { label: 'Assistante Dir.', color: 'bg-purple-100 text-purple-700' },
};

interface NavItem {
  id: Page;
  label: string;
  icon: typeof Users;
  roles: UserRole[];
}

const navItems: NavItem[] = [
  { id: 'dashboard',      label: 'Tableau de bord',       icon: LayoutDashboard, roles: ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'assistante_direction'] },
  { id: 'clients',     label: 'Clients',                icon: Users,           roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'client-map',  label: 'Carte clients',          icon: Map,             roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'commercials', label: 'Commerciaux',            icon: Briefcase,       roles: ['admin', 'assistante_direction'] },
  { id: 'products',    label: 'Produits',               icon: Box,             roles: ['admin', 'stock', 'assistante_direction'] },
  { id: 'orders',      label: 'Commandes',              icon: ShoppingBag,     roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'deliveries',  label: 'A livrer',               icon: Truck,           roles: ['admin', 'commercial', 'stock', 'assistante_direction'] },
  { id: 'livreurs',    label: 'Livreurs',               icon: UserCheck,       roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'livreur-orders', label: 'Mes livraisons',     icon: Truck,           roles: ['livreur'] },
  { id: 'stock',       label: 'Stock',                  icon: Warehouse,       roles: ['admin', 'stock', 'agent_production', 'assistante_direction'] },
  { id: 'production',  label: 'Production',             icon: Factory,         roles: ['admin', 'stock', 'technicien', 'agent_production', 'assistante_direction'] },
  { id: 'maintenance', label: 'Maintenance',            icon: Wrench,          roles: ['admin', 'maintenancier', 'assistante_direction'] },
  { id: 'fne',          label: 'Facturation FNE',       icon: ShieldCheck,    roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'cash',         label: 'Caisse',                icon: Wallet,         roles: ['admin', 'assistante_direction'] },
  { id: 'spending-intentions', label: 'Intentions depenses', icon: FileText, roles: ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'livreur', 'assistante_direction'] },
  { id: 'sales-report',   label: 'Rapport commercial',       icon: BarChart3,      roles: ['admin', 'assistante_direction', 'commercial'] },
  { id: 'activity-report', label: 'Rapport d\'activite',     icon: FileBarChart,   roles: ['admin', 'assistante_direction'] },
  { id: 'vehicles',          label: 'Fiche véhicule',          icon: Car,              roles: ['admin', 'assistante_direction'] },
  { id: 'fuel-tracking',   label: 'Suivi carburant',         icon: Fuel,            roles: ['admin', 'assistante_direction'] },
  { id: 'discount-coupons', label: 'Bons de réduction',      icon: Ticket,          roles: ['admin'] },
  { id: 'users',       label: 'Utilisateurs',           icon: UserCog,         roles: ['admin', 'assistante_direction'] },
];

const pageLabels: Record<string, string> = {
  dashboard:          'Tableau de bord',
  clients:            'Clients',
  'client-form':      'Client',
  'client-detail':    'Client',
  'client-map':       'Carte clients',
  commercials:        'Commerciaux',
  products:           'Produits',
  orders:             'Commandes',
  'order-form':       'Commande',
  'order-detail':     'Commande',
  deliveries:         'A livrer',
  livreurs:           'Livreurs',
  'livreur-orders':   'Mes livraisons',
  stock:              'Stock',
  production:         'Production',
  maintenance:        'Maintenance',
  fne:                'Facturation FNE',
  cash:               'Caisse',
  'spending-intentions': 'Intentions de depenses',
  'sales-report':      'Rapport commercial',
  'activity-report':   'Rapport d\'activite',
  vehicles:           'Fiche véhicule',
  'fuel-tracking':     'Suivi carburant',
  'discount-coupons':  'Bons de réduction',
  users:              'Utilisateurs',
  'whatsapp-campaign':'WhatsApp groupe',
};

export default function Layout({ children, currentPage, onNavigate }: LayoutProps) {
  const { user, profile, role, signOut } = useAuth();
  const { logoUrl } = useCompanySettings();
  useDeliveryNotification();
  usePushNotification();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const handleNav = (page: Page) => {
    onNavigate(page);
    setSidebarOpen(false);
  };

  const visibleNav = navItems.filter(item => role && item.roles.includes(role));
  const rl = role ? roleLabels[role] : null;

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {sidebarOpen && (
        <div className="fixed inset-0 bg-black/40 z-30 lg:hidden" onClick={() => setSidebarOpen(false)} />
      )}

      <aside className={`fixed inset-y-0 left-0 z-40 w-64 bg-slate-900 transform transition-transform duration-200 ease-in-out lg:translate-x-0 lg:static lg:z-auto ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="flex flex-col h-full">
          <div className="px-6 py-5 flex items-center gap-3 border-b border-slate-800">
            {logoUrl ? (
              <div className="w-9 h-9 rounded-xl overflow-hidden bg-white flex items-center justify-center flex-shrink-0">
                <img src={logoUrl} alt="Logo" className="w-full h-full object-contain p-0.5" />
              </div>
            ) : (
              <div className="w-9 h-9 bg-primary-600 rounded-xl flex items-center justify-center">
                <Package className="w-5 h-5 text-white" />
              </div>
            )}
            <div>
              <h1 className="text-white font-bold text-lg tracking-tight leading-none">IVOPACK</h1>
              <p className="text-slate-400 text-xs mt-0.5">CRM</p>
            </div>
          </div>

          <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
            {visibleNav.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => handleNav(id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                  currentPage === id
                    ? 'bg-primary-600/20 text-primary-400'
                    : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="w-5 h-5 flex-shrink-0" />
                {label}
              </button>
            ))}
          </nav>

          <div className="px-3 pb-4 border-t border-slate-800 pt-4">
            <div className="px-3 mb-3 space-y-1">
              <p className="text-slate-300 text-sm font-medium truncate">{profile?.full_name || user?.email}</p>
              <p className="text-slate-500 text-xs truncate">{user?.email}</p>
              {rl && (
                <span className={`inline-block text-xs font-semibold px-2 py-0.5 rounded-full ${rl.color}`}>
                  {rl.label}
                </span>
              )}
            </div>
            <button
              onClick={signOut}
              className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-red-400 transition-all"
            >
              <LogOut className="w-5 h-5" />
              Deconnexion
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 lg:px-8 py-3 flex items-center gap-4 sticky top-0 z-20">
          <button
            onClick={() => setSidebarOpen(true)}
            className="lg:hidden p-2 -ml-2 text-slate-600 hover:bg-slate-100 rounded-xl transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>
          <h2 className="text-lg font-semibold text-slate-800 truncate">
            {pageLabels[currentPage] ?? 'IVOPACK'}
          </h2>
        </header>

        <main className="flex-1 overflow-auto p-4 lg:p-8">
          {children}
        </main>
      </div>
    </div>
  );
}
