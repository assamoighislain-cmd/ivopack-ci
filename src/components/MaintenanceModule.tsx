import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../hooks/useAuth';
import { supabase } from '../lib/supabase';
import { Wrench, Package, ClipboardCheck, CheckCircle2, AlertTriangle, XCircle, Clock, Boxes } from 'lucide-react';
import MaintenanceEquipment from './MaintenanceEquipment';
import MaintenanceOrders from './MaintenanceOrders';
import MaintenanceStock from './MaintenanceStock';

type Tab = 'interventions' | 'equipements' | 'stock';

interface DashboardStats {
  totalEquipment: number;
  operational: number;
  broken: number;
  maintenance: number;
  pendingOrders: number;
  inProgressOrders: number;
  completedThisMonth: number;
  criticalOrders: number;
}

export default function MaintenanceModule() {
  const { user, role } = useAuth();
  const [tab, setTab] = useState<Tab>('interventions');
  const [stats, setStats] = useState<DashboardStats | null>(null);

  const canEdit = role === 'admin' || role === 'assistante_direction' || role === 'maintenancier';

  const fetchStats = useCallback(async () => {
    const firstOfMonth = new Date();
    firstOfMonth.setDate(1);
    firstOfMonth.setHours(0, 0, 0, 0);

    const [eqRes, ordRes] = await Promise.all([
      supabase.from('equipment').select('status'),
      supabase.from('maintenance_orders').select('status, priority, completed_date'),
    ]);

    const eq = (eqRes.data ?? []) as { status: string }[];
    const ord = (ordRes.data ?? []) as { status: string; priority: string; completed_date: string | null }[];

    setStats({
      totalEquipment: eq.length,
      operational:    eq.filter(e => e.status === 'operational').length,
      broken:         eq.filter(e => e.status === 'broken').length,
      maintenance:    eq.filter(e => e.status === 'maintenance').length,
      pendingOrders:  ord.filter(o => o.status === 'pending').length,
      inProgressOrders: ord.filter(o => o.status === 'in_progress').length,
      completedThisMonth: ord.filter(o =>
        o.status === 'completed' &&
        o.completed_date &&
        new Date(o.completed_date) >= firstOfMonth
      ).length,
      criticalOrders: ord.filter(o => o.priority === 'critical' && o.status !== 'completed' && o.status !== 'cancelled').length,
    });
  }, []);

  useEffect(() => { fetchStats(); }, [fetchStats]);

  const tabs: { id: Tab; label: string; icon: typeof Wrench }[] = [
    { id: 'interventions', label: 'Interventions',     icon: ClipboardCheck },
    { id: 'equipements',   label: 'Équipements',       icon: Package },
    { id: 'stock',         label: 'Pièces de rechange', icon: Boxes },
  ];

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
          <Wrench className="w-5 h-5 text-teal-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Gestion de la Maintenance</h1>
          <p className="text-slate-500 text-sm">Équipements, interventions et pièces de rechange</p>
        </div>
      </div>

      {/* Dashboard KPIs */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 mb-2">
              <Package className="w-4 h-4 text-slate-500" />
              <p className="text-xs text-slate-500">Équipements</p>
            </div>
            <p className="text-2xl font-bold text-slate-800">{stats.totalEquipment}</p>
            <div className="flex gap-2 mt-1">
              <span className="text-xs text-green-600">{stats.operational} ok</span>
              {stats.maintenance > 0 && <span className="text-xs text-amber-600">{stats.maintenance} maint.</span>}
              {stats.broken > 0 && <span className="text-xs text-red-600">{stats.broken} panne</span>}
            </div>
          </div>
          <div className={`rounded-xl border-2 p-4 ${stats.criticalOrders > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className={`w-4 h-4 ${stats.criticalOrders > 0 ? 'text-red-600' : 'text-slate-400'}`} />
              <p className="text-xs text-slate-500">Critiques</p>
            </div>
            <p className={`text-2xl font-bold ${stats.criticalOrders > 0 ? 'text-red-700' : 'text-slate-400'}`}>
              {stats.criticalOrders}
            </p>
            <p className="text-xs text-slate-400">en attente</p>
          </div>
          <div className={`rounded-xl border-2 p-4 ${stats.pendingOrders + stats.inProgressOrders > 0 ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center gap-2 mb-2">
              <Clock className="w-4 h-4 text-blue-500" />
              <p className="text-xs text-slate-500">Actives</p>
            </div>
            <p className="text-2xl font-bold text-blue-700">{stats.pendingOrders + stats.inProgressOrders}</p>
            <div className="flex gap-2 mt-1">
              <span className="text-xs text-slate-500">{stats.pendingOrders} att.</span>
              <span className="text-xs text-blue-600">{stats.inProgressOrders} cours</span>
            </div>
          </div>
          <div className="bg-green-50 rounded-xl border border-green-200 p-4">
            <div className="flex items-center gap-2 mb-2">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <p className="text-xs text-slate-500">Terminées / mois</p>
            </div>
            <p className="text-2xl font-bold text-green-700">{stats.completedThisMonth}</p>
            <p className="text-xs text-slate-400">ce mois-ci</p>
          </div>
        </div>
      )}

      {/* Tabs */}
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

      {tab === 'interventions' && (
        <MaintenanceOrders canEdit={canEdit} userId={user?.id ?? ''} />
      )}
      {tab === 'equipements' && (
        <MaintenanceEquipment canEdit={canEdit} userId={user?.id ?? ''} />
      )}
      {tab === 'stock' && (
        <MaintenanceStock canEdit={canEdit} />
      )}
    </div>
  );
}
