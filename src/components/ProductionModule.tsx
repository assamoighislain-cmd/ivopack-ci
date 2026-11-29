import { useState } from 'react';
import { useAuth } from '../hooks/useAuth';
import { Factory, BarChart3, Inbox, Layers, Settings2, LayoutDashboard } from 'lucide-react';
import ProductionDashboard from './ProductionDashboard';
import ProductionKanban from './ProductionKanban';
import ProductionReports from './ProductionReports';
import ProductionStockEntries from './ProductionStockEntries';
import MaterialRequestsTab from './MaterialRequestsTab';
import StopTypesManager from './StopTypesManager';
import ElectricityPeriodSettings from './ElectricityPeriodSettings';

type Tab = 'tableau-de-bord' | 'atelier' | 'rapports' | 'approvisionnement' | 'parametres';

export default function ProductionModule() {
  const { user, role } = useAuth();
  const [tab, setTab] = useState<Tab>('tableau-de-bord');

  const canManageOF = role === 'admin';
  const canReport = role === 'admin' || role === 'technicien';
  const canRequestMaterial = role === 'admin' || role === 'technicien' || role === 'stock' || role === 'agent_production';
  const canManageStock = role === 'admin' || role === 'assistante_direction' || role === 'stock';
  const canConfigure = role === 'admin' || role === 'assistante_direction' || role === 'technicien';

  const tabs: { id: Tab; label: string; icon: typeof Factory }[] = [
    { id: 'tableau-de-bord',  label: 'Tableau de bord',  icon: LayoutDashboard },
    { id: 'atelier',          label: 'Atelier',          icon: Layers },
    { id: 'rapports',         label: 'Rapports',         icon: BarChart3 },
    { id: 'approvisionnement',label: 'Approvisionnement',icon: Inbox },
    ...(canConfigure ? [{ id: 'parametres' as Tab, label: 'Paramètres', icon: Settings2 }] : []),
  ];

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center">
          <Factory className="w-5 h-5 text-orange-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Gestion de la Production</h1>
          <p className="text-slate-500 text-sm">Plan de fabrication, rapports et approvisionnement</p>
        </div>
      </div>

      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'tableau-de-bord' && (
        <ProductionDashboard onNavigateTab={(t) => setTab(t as Tab)} />
      )}

      {tab === 'atelier' && (
        <ProductionKanban
          canManageOF={canManageOF}
          canReport={canReport}
          userId={user?.id ?? ''}
          onReportClick={() => setTab('rapports')}
        />
      )}

      {tab === 'rapports' && (
        <ProductionReports canReport={canReport} userId={user?.id ?? ''} />
      )}

      {tab === 'approvisionnement' && (
        <div className="space-y-8">
          <section>
            <h2 className="text-base font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <span className="w-2 h-2 bg-amber-500 rounded-full" />
              Demandes de matières
            </h2>
            <MaterialRequestsTab
              canRequestMaterial={canRequestMaterial}
              canManageStock={canManageStock}
              userId={user?.id ?? ''}
            />
          </section>
          <div className="border-t border-slate-200" />
          <section>
            <h2 className="text-base font-semibold text-slate-700 mb-4 flex items-center gap-2">
              <span className="w-2 h-2 bg-green-500 rounded-full" />
              Entrées en stock (produits finis)
            </h2>
            <ProductionStockEntries userId={user?.id ?? ''} />
          </section>
        </div>
      )}

      {tab === 'parametres' && (
        <div className="max-w-2xl space-y-6">
          <StopTypesManager userId={user?.id ?? ''} />
          <ElectricityPeriodSettings userId={user?.id ?? ''} />
        </div>
      )}
    </div>
  );
}
