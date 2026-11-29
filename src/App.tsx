import { useState } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import type { UserRole } from './hooks/useAuth';
import Auth from './components/Auth';
import Layout from './components/Layout';
import Dashboard from './components/Dashboard';
import ClientList from './components/ClientList';
import ClientForm from './components/ClientForm';
import ClientDetail from './components/ClientDetail';
import ClientMap from './components/ClientMap';
import CommercialList from './components/CommercialList';
import ProductList from './components/ProductList';
import OrderList from './components/OrderList';
import OrderForm from './components/OrderForm';
import OrderDetail from './components/OrderDetail';
import DeliveryList from './components/DeliveryList';
import LivreurList from './components/LivreurList';
import LivreurOrders from './components/LivreurOrders';
import StockList from './components/StockList';
import UserManagement from './components/UserManagement';
import WhatsappCampaign from './components/WhatsappCampaign';
import ProductionModule from './components/ProductionModule';
import MaintenanceModule from './components/MaintenanceModule';
import FneSettings from './components/FneSettings';
import CashModule from './components/CashModule';
import SpendingIntentions from './components/SpendingIntentions';
import SalesReport from './components/SalesReport';
import ActivityReport from './components/ActivityReport';
import FuelTracking from './components/FuelTracking';
import VehicleModule from './components/VehicleModule';
import DiscountCoupons from './components/DiscountCoupons';
import PWAInstallBanner from './components/PWAInstallBanner';

type Page = 'dashboard' | 'clients' | 'client-form' | 'client-detail' | 'client-map' | 'commercials' | 'products' | 'orders' | 'order-form' | 'order-detail' | 'deliveries' | 'livreurs' | 'livreur-orders' | 'stock' | 'users' | 'whatsapp-campaign' | 'production' | 'maintenance' | 'fne' | 'cash' | 'spending-intentions' | 'sales-report' | 'activity-report' | 'fuel-tracking' | 'discount-coupons' | 'vehicles';

const pageAccess: Record<Page, UserRole[]> = {
  dashboard:           ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier'],
  clients:             ['admin', 'commercial'],
  'client-form':       ['admin', 'commercial'],
  'client-detail':     ['admin', 'commercial'],
  'client-map':        ['admin', 'commercial'],
  commercials:         ['admin'],
  products:            ['admin', 'stock'],
  orders:              ['admin', 'commercial'],
  'order-form':        ['admin', 'commercial'],
  'order-detail':      ['admin', 'commercial'],
  deliveries:          ['admin', 'commercial', 'stock'],
  livreurs:            ['admin', 'commercial'],
  'livreur-orders':    ['livreur'],
  stock:               ['admin', 'stock', 'agent_production'],
  users:               ['admin'],
  'whatsapp-campaign': ['admin', 'commercial'],
  production:          ['admin', 'stock', 'technicien', 'agent_production'],
  maintenance:         ['admin', 'maintenancier'],
  fne:                 ['admin', 'commercial'],
  cash:                 ['admin', 'assistante_direction'],
  'spending-intentions': ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'livreur', 'assistante_direction'],
  'sales-report':        ['admin', 'assistante_direction', 'commercial'],
  'activity-report':     ['admin', 'assistante_direction'],
  'vehicles':            ['admin', 'assistante_direction'],
  'fuel-tracking':       ['admin', 'assistante_direction'],
  'discount-coupons':    ['admin'],
};

function AppContent() {
  const { user, role, loading } = useAuth();
  const [page, setPage] = useState<Page>('dashboard');
  const [pageData, setPageData] = useState<Record<string, string>>({});

  const activePage: Page = page === 'dashboard' && role === 'livreur' ? 'livreur-orders' : page;

  if (loading) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!user) return <Auth />;

  const handleNavigate = (newPage: string, data?: Record<string, string>) => {
    const p = newPage as Page;
    if (role && pageAccess[p]?.includes(role)) {
      setPage(p);
      setPageData(data ?? {});
    }
  };

  const canAccess = (p: Page) => role && pageAccess[p]?.includes(role);

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <Dashboard onNavigate={handleNavigate} />;
      case 'clients':
        return canAccess('clients') ? <ClientList onNavigate={handleNavigate} /> : null;
      case 'client-form':
        return canAccess('client-form') ? <ClientForm editId={pageData.id} onNavigate={handleNavigate} /> : null;
      case 'client-detail':
        return canAccess('client-detail') && pageData.id ? <ClientDetail clientId={pageData.id} onNavigate={handleNavigate} /> : null;
      case 'client-map':
        return canAccess('client-map') ? <ClientMap onNavigate={handleNavigate} /> : null;
      case 'commercials':
        return canAccess('commercials') ? <CommercialList onNavigate={handleNavigate} /> : null;
      case 'products':
        return canAccess('products') ? <ProductList /> : null;
      case 'orders':
        return canAccess('orders') ? <OrderList onNavigate={handleNavigate} /> : null;
      case 'order-form':
        return canAccess('order-form') ? <OrderForm onNavigate={handleNavigate} /> : null;
      case 'order-detail':
        return canAccess('order-detail') && pageData.id ? <OrderDetail orderId={pageData.id} onNavigate={handleNavigate} /> : null;
      case 'deliveries':
        return canAccess('deliveries') ? <DeliveryList onNavigate={handleNavigate} /> : null;
      case 'livreurs':
        return canAccess('livreurs') ? <LivreurList onNavigate={handleNavigate} /> : null;
      case 'livreur-orders':
        return canAccess('livreur-orders') ? <LivreurOrders /> : null;
      case 'stock':
        return canAccess('stock') ? <StockList /> : null;
      case 'production':
        return canAccess('production') ? <ProductionModule /> : null;
      case 'maintenance':
        return canAccess('maintenance') ? <MaintenanceModule /> : null;
      case 'fne':
        return canAccess('fne') ? <FneSettings /> : null;
      case 'cash':
        return canAccess('cash') ? <CashModule /> : null;
      case 'spending-intentions':
        return canAccess('spending-intentions') ? <SpendingIntentions /> : null;
      case 'sales-report':
        return canAccess('sales-report') ? <SalesReport /> : null;
      case 'activity-report':
        return canAccess('activity-report') ? <ActivityReport /> : null;
      case 'vehicles':
        return canAccess('vehicles') ? <VehicleModule /> : null;
      case 'fuel-tracking':
        return canAccess('fuel-tracking') ? <FuelTracking /> : null;
      case 'discount-coupons':
        return canAccess('discount-coupons') ? <DiscountCoupons /> : null;
      case 'users':
        return canAccess('users') ? <UserManagement /> : null;
      case 'whatsapp-campaign':
        return canAccess('whatsapp-campaign') ? <WhatsappCampaign onNavigate={handleNavigate} /> : null;
      default:
        return role === 'livreur' ? <LivreurOrders /> : <Dashboard onNavigate={handleNavigate} />;
    }
  };

  return (
    <Layout currentPage={activePage} onNavigate={handleNavigate}>
      <div key={activePage} className="h-full">{renderPage()}</div>
    </Layout>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <AppContent />
      <PWAInstallBanner />
    </AuthProvider>
  );
}
