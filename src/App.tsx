import { useEffect, useState } from 'react';
import { AppShell } from './components/AppShell';
import { ErrorBoundary } from './components/ErrorBoundary';
import { IvopackLogo } from './components/IvopackLogo';
import { LoginScreen } from './components/LoginScreen';
import { OfflineBanner } from './components/PWAInstallButton';
import { ErpProvider, useErp } from './context/ErpContext';
import { isSupabaseConfigured } from './supabase';
import { ClientMapPage } from './pages/ClientMapPage';
import { ClientsPage } from './pages/ClientsPage';
import { CommercialsPage } from './pages/CommercialsPage';
import { DashboardPage } from './pages/DashboardPage';
import { DeliveriesPage, LivreursPage } from './pages/DeliveriesAndLivreursPage';
import { DiscountCouponsPage, FuelTrackingPage, VehiclesPage } from './pages/FleetAndCouponsPage';
import { CashPage, FnePage, SpendingIntentionsPage } from './pages/FneAndFinancePage';
import { MaintenancePage } from './pages/MaintenancePage';
import { OrdersPage } from './pages/OrdersPage';
import { ProductionPage } from './pages/ProductionPage';
import { ProductsPage, StockPage } from './pages/ProductsAndStockPage';
import { ActivityReportPage, SalesReportPage, UsersAndSettingsPage } from './pages/ReportsAndUsersPage';
import { NAV_ITEMS, PageId } from './types';

function ErpWorkspace() {
  const { authReady, user, role } = useErp();
  const [currentPage, setCurrentPage] = useState<PageId>('dashboard');

  useEffect(() => {
    const allowed = NAV_ITEMS.filter((i) => i.roles.includes(role));
    if (allowed.length > 0 && !allowed.some((i) => i.id === currentPage)) {
      setCurrentPage(allowed[0].id);
    }
  }, [role, currentPage]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#F4F7FB] flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-sky-600 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="mt-3 text-sm font-medium text-slate-600">Chargement de IVOPACK CRM...</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <LoginScreen />;
  }

  const renderPage = () => {
    switch (currentPage) {
      case 'dashboard':
        return <DashboardPage onNavigate={setCurrentPage} />;
      case 'clients':
        return <ClientsPage />;
      case 'client-map':
        return <ClientMapPage />;
      case 'commercials':
        return <CommercialsPage />;
      case 'products':
        return <ProductsPage />;
      case 'orders':
        return <OrdersPage />;
      case 'deliveries':
        return <DeliveriesPage />;
      case 'livreurs':
        return <LivreursPage />;
      case 'livreur-orders':
        return <DeliveriesPage driverMode />;
      case 'stock':
        return <StockPage />;
      case 'production':
        return <ProductionPage />;
      case 'maintenance':
        return <MaintenancePage />;
      case 'fne':
        return <FnePage />;
      case 'cash':
        return <CashPage />;
      case 'spending-intentions':
        return <SpendingIntentionsPage />;
      case 'sales-report':
        return <SalesReportPage />;
      case 'activity-report':
        return <ActivityReportPage />;
      case 'vehicles':
        return <VehiclesPage />;
      case 'fuel-tracking':
        return <FuelTrackingPage />;
      case 'discount-coupons':
        return <DiscountCouponsPage />;
      case 'users':
        return <UsersAndSettingsPage />;
      default:
        return <DashboardPage onNavigate={setCurrentPage} />;
    }
  };

  return (
    <AppShell currentPage={currentPage} onNavigate={setCurrentPage}>
      {renderPage()}
    </AppShell>
  );
}

function MissingEnvScreen() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
      <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-5">
          <IvopackLogo size={40} />
          <div>
            <h1 className="font-display text-lg font-bold text-slate-900">IVOPACK CRM</h1>
            <p className="text-xs text-slate-500">Configuration de l'environnement requise</p>
          </div>
        </div>
        <p className="text-sm text-slate-700 leading-relaxed mb-4">
          Les variables d'environnement Supabase ne sont pas définies sur cet hébergement. Ajoutez les deux variables
          ci-dessous dans les paramètres de votre projet (ex. Vercel &rarr; Settings &rarr; Environment Variables), puis
          relancez un déploiement :
        </p>
        <div className="bg-slate-900 text-slate-100 rounded-xl p-4 font-mono text-xs space-y-1.5 mb-4 overflow-x-auto">
          <div>VITE_SUPABASE_URL</div>
          <div>VITE_SUPABASE_ANON_KEY</div>
        </div>
        <p className="text-xs text-slate-500">
          Ces valeurs se trouvent dans votre tableau de bord Supabase (Project Settings &rarr; API).
        </p>
      </div>
    </div>
  );
}

export default function App() {
  if (!isSupabaseConfigured) {
    return <MissingEnvScreen />;
  }

  return (
    <ErrorBoundary>
      <ErpProvider>
        <ErpWorkspace />
        <OfflineBanner />
      </ErpProvider>
    </ErrorBoundary>
  );
}
