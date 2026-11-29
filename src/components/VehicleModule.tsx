import { useEffect, useState, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import {
  Car,
  Plus,
  X,
  Edit3,
  Save,
  Trash2,
  AlertTriangle,
  Wrench,
  ShieldCheck,
  Gauge,
  Calendar,
  Search,
  History,
} from 'lucide-react';

interface Vehicle {
  id: string;
  name: string;
  plate_number: string | null;
  brand: string | null;
  model: string | null;
  year: number | null;
  color: string | null;
  fuel_type: string | null;
  mileage: number | null;
  insurance_expiry: string | null;
  inspection_expiry: string | null;
  oil_change_date: string | null;
  oil_change_mileage: number | null;
  oil_change_interval_km: number | null;
  notes: string | null;
  status: string;
  created_at: string;
}

interface MaintenanceRecord {
  id: string;
  vehicle_id: string;
  type: string;
  title: string;
  description: string | null;
  cost: number | null;
  date: string;
  mileage: number | null;
  status: string;
  created_at: string;
}

type Tab = 'list' | 'alerts';

const MAINT_TYPES: { value: string; label: string; icon: typeof Wrench }[] = [
  { value: 'breakdown', label: 'Panne', icon: Wrench },
  { value: 'insurance', label: 'Assurance', icon: ShieldCheck },
  { value: 'inspection', label: 'Visite technique', icon: Gauge },
  { value: 'oil_change', label: 'Vidange', icon: Gauge },
  { value: 'other', label: 'Autre', icon: Wrench },
];

const ALERT_DAYS = 30;

function daysUntil(dateStr: string | null): number | null {
  if (!dateStr) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const d = new Date(dateStr + 'T00:00:00');
  return Math.round((d.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr + (dateStr.length === 10 ? 'T00:00:00' : ''));
  return d.toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit', year: 'numeric' });
}

function fmtMoney(n: number | null): string {
  if (n == null) return '-';
  return Math.round(n).toLocaleString('fr-FR') + ' FCFA';
}

export default function VehicleModule() {
  const [tab, setTab] = useState<Tab>('list');
  const [loading, setLoading] = useState(true);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [maintenance, setMaintenance] = useState<MaintenanceRecord[]>([]);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);

  const fetchAll = useCallback(async () => {
    const [vRes, mRes] = await Promise.all([
      supabase.from('vehicles').select('*').order('created_at', { ascending: false }),
      supabase.from('vehicle_maintenance').select('*').order('date', { ascending: false }),
    ]);
    if (vRes.data) setVehicles(vRes.data as Vehicle[]);
    if (mRes.data) setMaintenance(mRes.data as MaintenanceRecord[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const alerts = useMemo(() => {
    const list: { vehicle: Vehicle; type: string; label: string; days: number; severity: 'critical' | 'warning' }[] = [];
    for (const v of vehicles) {
      if (v.status !== 'active') continue;
      const insDays = daysUntil(v.insurance_expiry);
      if (insDays != null && insDays <= ALERT_DAYS) {
        list.push({ vehicle: v, type: 'insurance', label: 'Assurance', days: insDays, severity: insDays <= 0 ? 'critical' : 'warning' });
      }
      const inspDays = daysUntil(v.inspection_expiry);
      if (inspDays != null && inspDays <= ALERT_DAYS) {
        list.push({ vehicle: v, type: 'inspection', label: 'Visite technique', days: inspDays, severity: inspDays <= 0 ? 'critical' : 'warning' });
      }
      // Oil change alert: by mileage interval or by date (6 months)
      if (v.oil_change_mileage != null && v.mileage != null && v.oil_change_interval_km) {
        const kmSince = v.mileage - v.oil_change_mileage;
        if (kmSince >= v.oil_change_interval_km) {
          list.push({ vehicle: v, type: 'oil_change', label: 'Vidange', days: -Math.floor(kmSince / 1000), severity: 'critical' });
        } else if (kmSince >= v.oil_change_interval_km - 1000) {
          list.push({ vehicle: v, type: 'oil_change', label: 'Vidange', days: Math.floor((v.oil_change_interval_km - kmSince) / 1000), severity: 'warning' });
        }
      }
      // Pending maintenance records
      const pending = maintenance.filter(m => m.vehicle_id === v.id && m.status === 'pending');
      for (const p of pending) {
        const mt = MAINT_TYPES.find(t => t.value === p.type);
        list.push({ vehicle: v, type: p.type, label: mt?.label ?? 'Maintenance', days: 0, severity: 'warning' });
      }
    }
    return list.sort((a, b) => a.days - b.days);
  }, [vehicles, maintenance]);

  const filteredVehicles = useMemo(() => {
    if (!search.trim()) return vehicles;
    const q = search.toLowerCase();
    return vehicles.filter(v =>
      v.name.toLowerCase().includes(q) ||
      (v.plate_number?.toLowerCase().includes(q) ?? false) ||
      (v.brand?.toLowerCase().includes(q) ?? false) ||
      (v.model?.toLowerCase().includes(q) ?? false)
    );
  }, [vehicles, search]);

  const handleSave = async (data: Partial<Vehicle>) => {
    if (editingVehicle) {
      await supabase.from('vehicles').update({ ...data, updated_at: new Date().toISOString() }).eq('id', editingVehicle.id);
    } else {
      await supabase.from('vehicles').insert(data);
    }
    setShowForm(false);
    setEditingVehicle(null);
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce véhicule et tout son historique ?')) return;
    await supabase.from('vehicles').delete().eq('id', id);
    setDetailVehicle(null);
    fetchAll();
  };

  const addMaintenance = async (vehicleId: string, rec: Partial<MaintenanceRecord>) => {
    await supabase.from('vehicle_maintenance').insert({ ...rec, vehicle_id: vehicleId });
    // If oil change, update vehicle oil change fields
    if (rec.type === 'oil_change' && rec.mileage != null) {
      await supabase.from('vehicles').update({
        oil_change_date: rec.date,
        oil_change_mileage: rec.mileage,
        mileage: rec.mileage,
        updated_at: new Date().toISOString(),
      }).eq('id', vehicleId);
    }
    fetchAll();
  };

  const updateMaintenance = async (id: string, patch: Partial<MaintenanceRecord>) => {
    await supabase.from('vehicle_maintenance').update(patch).eq('id', id);
    fetchAll();
  };

  const deleteMaintenance = async (id: string) => {
    await supabase.from('vehicle_maintenance').delete().eq('id', id);
    fetchAll();
  };

  const tabs: { id: Tab; label: string; icon: typeof Car; badge?: number }[] = [
    { id: 'list', label: 'Véhicules', icon: Car },
    { id: 'alerts', label: 'Alertes', icon: AlertTriangle, badge: alerts.length },
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-teal-100 flex items-center justify-center">
          <Car className="w-5 h-5 text-teal-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Fiche véhicule</h1>
          <p className="text-slate-500 text-sm">Suivi du parc, pannes et alertes d'entretien</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 bg-slate-100 p-1 rounded-xl mb-6 w-fit">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <t.icon className="w-4 h-4" />
            {t.label}
            {t.badge ? (
              <span className={`ml-1 text-xs font-bold px-1.5 py-0.5 rounded-full ${
                t.badge > 0 ? 'bg-red-100 text-red-600' : ''
              }`}>{t.badge}</span>
            ) : null}
          </button>
        ))}
      </div>

      {/* ─── List tab ─── */}
      {tab === 'list' && (
        <div className="space-y-4">
          {detailVehicle ? (
            <VehicleDetail
              vehicle={detailVehicle}
              maintenance={maintenance.filter(m => m.vehicle_id === detailVehicle.id)}
              onBack={() => setDetailVehicle(null)}
              onEdit={() => { setEditingVehicle(detailVehicle); setShowForm(true); setDetailVehicle(null); }}
              onDelete={() => handleDelete(detailVehicle.id)}
              onAddMaintenance={(rec) => addMaintenance(detailVehicle.id, rec)}
              onUpdateMaintenance={(id, patch) => updateMaintenance(id, patch)}
              onDeleteMaintenance={(id) => deleteMaintenance(id)}
            />
          ) : showForm ? (
            <VehicleForm
              vehicle={editingVehicle}
              onSave={handleSave}
              onCancel={() => { setShowForm(false); setEditingVehicle(null); }}
            />
          ) : (
            <>
              <div className="flex items-center gap-3">
                <div className="relative flex-1 max-w-sm">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Rechercher un véhicule..."
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                  />
                </div>
                <button
                  onClick={() => { setEditingVehicle(null); setShowForm(true); }}
                  className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-sm font-medium hover:bg-teal-700 transition-colors"
                >
                  <Plus className="w-4 h-4" />
                  Ajouter
                </button>
              </div>

              {filteredVehicles.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
                  <Car className="w-10 h-10 text-slate-300 mx-auto mb-3" />
                  <p className="text-slate-400 text-sm">Aucun véhicule enregistré</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {filteredVehicles.map(v => {
                    const vAlerts = alerts.filter(a => a.vehicle.id === v.id);
                    return (
                      <button
                        key={v.id}
                        onClick={() => setDetailVehicle(v)}
                        className="bg-white rounded-2xl border border-slate-200 p-5 text-left hover:shadow-md hover:border-teal-200 transition-all"
                      >
                        <div className="flex items-start justify-between mb-3">
                          <div className="flex items-center gap-3">
                            <div className="w-11 h-11 rounded-xl bg-teal-50 flex items-center justify-center text-teal-600">
                              <Car className="w-5 h-5" />
                            </div>
                            <div>
                              <h3 className="font-semibold text-slate-800">{v.name}</h3>
                            </div>
                          </div>
                          {vAlerts.length > 0 && (
                            <span className="flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-600">
                              <AlertTriangle className="w-3 h-3" />
                              {vAlerts.length}
                            </span>
                          )}
                        </div>
                        <div className="space-y-1 text-sm text-slate-500">
                          {v.plate_number && <p>Immat: <span className="font-medium text-slate-700">{v.plate_number}</span></p>}
                          {v.brand && <p>{v.brand}{v.model ? ` ${v.model}` : ''}{v.year ? ` (${v.year})` : ''}</p>}
                          {v.mileage != null && <p>Kilométrage: <span className="font-medium text-slate-700">{v.mileage.toLocaleString('fr-FR')} km</span></p>}
                        </div>
                        {v.status === 'inactive' && (
                          <span className="inline-block mt-3 text-xs font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-500">Inactif</span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {/* ─── Alerts tab ─── */}
      {tab === 'alerts' && (
        <div className="space-y-4">
          {alerts.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <ShieldCheck className="w-10 h-10 text-green-300 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">Aucune alerte — tout est à jour</p>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {alerts.map((a, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl border p-4 flex items-center gap-3 ${
                      a.severity === 'critical'
                        ? 'bg-red-50 border-red-200'
                        : 'bg-amber-50 border-amber-200'
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      a.severity === 'critical' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
                    }`}>
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-slate-800 text-sm">{a.vehicle.name}</p>
                      <p className="text-sm text-slate-600">{a.label}</p>
                      <p className={`text-xs font-medium ${a.severity === 'critical' ? 'text-red-600' : 'text-amber-600'}`}>
                        {a.days <= 0
                          ? a.type === 'oil_change'
                            ? `Dépassée de ${Math.abs(a.days)}k km`
                            : `Expirée depuis ${Math.abs(a.days)} jour(s)`
                          : a.type === 'oil_change'
                            ? `Dans ${a.days}k km`
                            : `Dans ${a.days} jour(s)`}
                      </p>
                    </div>
                    <button
                      onClick={() => { setDetailVehicle(a.vehicle); setTab('list'); }}
                      className="text-xs font-medium text-teal-600 hover:text-teal-700 flex-shrink-0"
                    >
                      Voir
                    </button>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Vehicle Form ──────────────────────────────────────────────────────────────
function VehicleForm({
  vehicle,
  onSave,
  onCancel,
}: {
  vehicle: Vehicle | null;
  onSave: (data: Partial<Vehicle>) => void;
  onCancel: () => void;
}) {
  const [form, setForm] = useState({
    name: vehicle?.name ?? '',
    plate_number: vehicle?.plate_number ?? '',
    brand: vehicle?.brand ?? '',
    model: vehicle?.model ?? '',
    year: vehicle?.year?.toString() ?? '',
    color: vehicle?.color ?? '',
    fuel_type: vehicle?.fuel_type ?? '',
    mileage: vehicle?.mileage?.toString() ?? '',
    insurance_expiry: vehicle?.insurance_expiry ?? '',
    inspection_expiry: vehicle?.inspection_expiry ?? '',
    oil_change_date: vehicle?.oil_change_date ?? '',
    oil_change_mileage: vehicle?.oil_change_mileage?.toString() ?? '',
    oil_change_interval_km: vehicle?.oil_change_interval_km?.toString() ?? '10000',
    notes: vehicle?.notes ?? '',
    status: vehicle?.status ?? 'active',
  });

  const set = (k: keyof typeof form, v: string) => setForm(prev => ({ ...prev, [k]: v }));

  const handleSubmit = () => {
    if (!form.name.trim()) return;
    onSave({
      name: form.name.trim(),
      plate_number: form.plate_number || null,
      brand: form.brand || null,
      model: form.model || null,
      year: form.year ? parseInt(form.year) : null,
      color: form.color || null,
      fuel_type: form.fuel_type || null,
      mileage: form.mileage ? parseInt(form.mileage) : null,
      insurance_expiry: form.insurance_expiry || null,
      inspection_expiry: form.inspection_expiry || null,
      oil_change_date: form.oil_change_date || null,
      oil_change_mileage: form.oil_change_mileage ? parseInt(form.oil_change_mileage) : null,
      oil_change_interval_km: form.oil_change_interval_km ? parseInt(form.oil_change_interval_km) : 10000,
      notes: form.notes || null,
      status: form.status,
    });
  };

  return (
    <div className="max-w-2xl bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-slate-800">{vehicle ? 'Modifier le véhicule' : 'Nouveau véhicule'}</h3>
        <button onClick={onCancel} className="p-2 rounded-lg text-slate-400 hover:bg-slate-100">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="Nom / Désignation *" >
          <input value={form.name} onChange={e => set('name', e.target.value)}
            className={inputCls} placeholder="Camion 01" />
        </Field>
        <Field label="Immatriculation">
          <input value={form.plate_number} onChange={e => set('plate_number', e.target.value)}
            className={inputCls} placeholder="AB-123-CD" />
        </Field>
        <Field label="Marque">
          <input value={form.brand} onChange={e => set('brand', e.target.value)}
            className={inputCls} placeholder="Renault" />
        </Field>
        <Field label="Modèle">
          <input value={form.model} onChange={e => set('model', e.target.value)}
            className={inputCls} placeholder="Master" />
        </Field>
        <Field label="Année">
          <input type="number" value={form.year} onChange={e => set('year', e.target.value)}
            className={inputCls} placeholder="2020" />
        </Field>
        <Field label="Couleur">
          <input value={form.color} onChange={e => set('color', e.target.value)}
            className={inputCls} placeholder="Blanc" />
        </Field>
        <Field label="Carburant">
          <input value={form.fuel_type} onChange={e => set('fuel_type', e.target.value)}
            className={inputCls} placeholder="Diesel" />
        </Field>
        <Field label="Kilométrage actuel">
          <input type="number" value={form.mileage} onChange={e => set('mileage', e.target.value)}
            className={inputCls} placeholder="125000" />
        </Field>
      </div>

      <div className="border-t border-slate-100 pt-4">
        <h4 className="text-sm font-semibold text-slate-700 mb-3">Échéances & entretien</h4>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Field label="Expiration assurance">
            <input type="date" value={form.insurance_expiry} onChange={e => set('insurance_expiry', e.target.value)}
              className={inputCls} />
          </Field>
          <Field label="Expiration visite technique">
            <input type="date" value={form.inspection_expiry} onChange={e => set('inspection_expiry', e.target.value)}
              className={inputCls} />
          </Field>
          <Field label="Dernière vidange (date)">
            <input type="date" value={form.oil_change_date} onChange={e => set('oil_change_date', e.target.value)}
              className={inputCls} />
          </Field>
          <Field label="Km à la dernière vidange">
            <input type="number" value={form.oil_change_mileage} onChange={e => set('oil_change_mileage', e.target.value)}
              className={inputCls} placeholder="120000" />
          </Field>
          <Field label="Intervalle vidange (km)">
            <input type="number" value={form.oil_change_interval_km} onChange={e => set('oil_change_interval_km', e.target.value)}
              className={inputCls} placeholder="10000" />
          </Field>
          <Field label="Statut">
            <select value={form.status} onChange={e => set('status', e.target.value)} className={inputCls}>
              <option value="active">Actif</option>
              <option value="inactive">Inactif</option>
            </select>
          </Field>
        </div>
      </div>

      <Field label="Notes">
        <textarea value={form.notes} onChange={e => set('notes', e.target.value)}
          className={inputCls + ' min-h-[80px]'} placeholder="Remarques diverses..." />
      </Field>

      <div className="flex items-center gap-3">
        <button onClick={handleSubmit}
          className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-teal-600 text-white font-medium text-sm hover:bg-teal-700 transition-colors">
          <Save className="w-4 h-4" />
          Enregistrer
        </button>
        <button onClick={onCancel}
          className="px-5 py-2.5 rounded-xl bg-slate-100 text-slate-600 font-medium text-sm hover:bg-slate-200 transition-colors">
          Annuler
        </button>
      </div>
    </div>
  );
}

// ─── Vehicle Detail ────────────────────────────────────────────────────────────
function VehicleDetail({
  vehicle,
  maintenance,
  onBack,
  onEdit,
  onDelete,
  onAddMaintenance,
  onUpdateMaintenance,
  onDeleteMaintenance,
}: {
  vehicle: Vehicle;
  maintenance: MaintenanceRecord[];
  onBack: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onAddMaintenance: (rec: Partial<MaintenanceRecord>) => void;
  onUpdateMaintenance: (id: string, patch: Partial<MaintenanceRecord>) => void;
  onDeleteMaintenance: (id: string) => void;
}) {
  const [showMtnForm, setShowMtnForm] = useState(false);

  const insDays = daysUntil(vehicle.insurance_expiry);
  const inspDays = daysUntil(vehicle.inspection_expiry);
  const kmSinceOil = vehicle.mileage != null && vehicle.oil_change_mileage != null
    ? vehicle.mileage - vehicle.oil_change_mileage : null;

  return (
    <div className="space-y-4">
      {/* Top bar */}
      <div className="flex items-center justify-between">
        <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
          <X className="w-4 h-4" /> Retour
        </button>
        <div className="flex items-center gap-2">
          <button onClick={onEdit} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 text-slate-600 text-sm hover:bg-slate-200">
            <Edit3 className="w-3.5 h-3.5" /> Modifier
          </button>
          <button onClick={onDelete} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-sm hover:bg-red-100">
            <Trash2 className="w-3.5 h-3.5" /> Supprimer
          </button>
        </div>
      </div>

      {/* Vehicle header */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-4 mb-5">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 flex items-center justify-center text-teal-600">
            <Car className="w-7 h-7" />
          </div>
          <div className="flex-1">
            <h2 className="text-xl font-bold text-slate-800">{vehicle.name}</h2>
            <p className="text-sm text-slate-500">
              {[vehicle.brand, vehicle.model, vehicle.year && `(${vehicle.year})`].filter(Boolean).join(' ')}
              {vehicle.plate_number && ` · ${vehicle.plate_number}`}
            </p>
          </div>
          {vehicle.status === 'inactive' && (
            <span className="text-xs font-medium px-2 py-1 rounded-full bg-slate-100 text-slate-500">Inactif</span>
          )}
        </div>

        {/* Info grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <InfoCard label="Kilométrage" value={vehicle.mileage != null ? vehicle.mileage.toLocaleString('fr-FR') + ' km' : '-'} />
          <InfoCard label="Carburant" value={vehicle.fuel_type ?? '-'} />
          <InfoCard label="Couleur" value={vehicle.color ?? '-'} />
          <InfoCard label="Immatriculation" value={vehicle.plate_number ?? '-'} />
        </div>

        {vehicle.notes && (
          <div className="mt-4 bg-slate-50 rounded-xl p-3 text-sm text-slate-600">{vehicle.notes}</div>
        )}
      </div>

      {/* Alert cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <AlertCard
          icon={ShieldCheck}
          label="Assurance"
          date={vehicle.insurance_expiry}
          days={insDays}
        />
        <AlertCard
          icon={Gauge}
          label="Visite technique"
          date={vehicle.inspection_expiry}
          days={inspDays}
        />
        <AlertCard
          icon={Wrench}
          label="Vidange"
          date={vehicle.oil_change_date}
          extra={kmSinceOil != null && vehicle.oil_change_interval_km
            ? `${kmSinceOil.toLocaleString('fr-FR')} / ${vehicle.oil_change_interval_km.toLocaleString('fr-FR')} km`
            : null}
          days={kmSinceOil != null && vehicle.oil_change_interval_km
            ? vehicle.oil_change_interval_km - kmSinceOil
            : null}
          isKmAlert
        />
      </div>

      {/* Maintenance history */}
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <History className="w-5 h-5 text-slate-600" />
            <h3 className="font-semibold text-slate-800">Historique des pannes & entretiens</h3>
          </div>
          <button
            onClick={() => setShowMtnForm(!showMtnForm)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700"
          >
            <Plus className="w-4 h-4" /> Ajouter
          </button>
        </div>

        {showMtnForm && (
          <MaintenanceForm
            onSave={(rec) => { onAddMaintenance(rec); setShowMtnForm(false); }}
            onCancel={() => setShowMtnForm(false)}
            defaultMileage={vehicle.mileage}
          />
        )}

        {maintenance.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">Aucun enregistrement</p>
        ) : (
          <div className="space-y-2">
            {maintenance.map(m => {
              const mt = MAINT_TYPES.find(t => t.value === m.type);
              const Icon = mt?.icon ?? Wrench;
              return (
                <div key={m.id} className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 hover:bg-slate-100 transition-colors">
                  <div className="w-9 h-9 rounded-lg bg-white flex items-center justify-center text-slate-600 flex-shrink-0">
                    <Icon className="w-4 h-4" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-medium text-slate-800 text-sm">{m.title}</p>
                      <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                        m.type === 'breakdown' ? 'bg-red-100 text-red-600' :
                        m.type === 'insurance' ? 'bg-blue-100 text-blue-600' :
                        m.type === 'inspection' ? 'bg-purple-100 text-purple-600' :
                        m.type === 'oil_change' ? 'bg-amber-100 text-amber-600' :
                        'bg-slate-100 text-slate-600'
                      }`}>{mt?.label ?? m.type}</span>
                      {m.status === 'pending' && (
                        <span className="text-xs px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-600">En attente</span>
                      )}
                    </div>
                    {m.description && <p className="text-sm text-slate-500 mt-0.5">{m.description}</p>}
                    <div className="flex items-center gap-3 mt-1 text-xs text-slate-400">
                      <span className="flex items-center gap-1"><Calendar className="w-3 h-3" /> {formatDate(m.date)}</span>
                      {m.mileage != null && <span>{m.mileage.toLocaleString('fr-FR')} km</span>}
                      {m.cost != null && <span className="font-medium text-slate-600">{fmtMoney(m.cost)}</span>}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 flex-shrink-0">
                    <button
                      onClick={() => onUpdateMaintenance(m.id, { status: m.status === 'pending' ? 'done' : 'pending' })}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-white hover:text-slate-600"
                      title={m.status === 'pending' ? 'Marquer fait' : 'Marquer en attente'}
                    >
                      <Gauge className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => onDeleteMaintenance(m.id)}
                      className="p-1.5 rounded-lg text-slate-400 hover:bg-white hover:text-red-500"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Maintenance Form ──────────────────────────────────────────────────────────
function MaintenanceForm({
  onSave,
  onCancel,
  defaultMileage,
}: {
  onSave: (rec: Partial<MaintenanceRecord>) => void;
  onCancel: () => void;
  defaultMileage: number | null;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    type: 'breakdown',
    title: '',
    description: '',
    cost: '',
    date: today,
    mileage: defaultMileage?.toString() ?? '',
    status: 'done' as string,
  });

  const set = (k: keyof typeof form, v: string) => setForm(prev => ({ ...prev, [k]: v }));

  const handleSubmit = () => {
    if (!form.title.trim()) return;
    onSave({
      type: form.type,
      title: form.title.trim(),
      description: form.description || null,
      cost: form.cost ? parseFloat(form.cost) : null,
      date: form.date,
      mileage: form.mileage ? parseInt(form.mileage) : null,
      status: form.status,
    });
  };

  return (
    <div className="bg-slate-50 rounded-xl p-4 mb-4 space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <Field label="Type">
          <select value={form.type} onChange={e => set('type', e.target.value)} className={inputCls}>
            {MAINT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Statut">
          <select value={form.status} onChange={e => set('status', e.target.value)} className={inputCls}>
            <option value="done">Terminé</option>
            <option value="pending">En attente</option>
          </select>
        </Field>
        <Field label="Titre *">
          <input value={form.title} onChange={e => set('title', e.target.value)}
            className={inputCls} placeholder="Réparation moteur..." />
        </Field>
        <Field label="Date *">
          <input type="date" value={form.date} onChange={e => set('date', e.target.value)}
            className={inputCls} />
        </Field>
        <Field label="Kilométrage">
          <input type="number" value={form.mileage} onChange={e => set('mileage', e.target.value)}
            className={inputCls} placeholder="125000" />
        </Field>
        <Field label="Coût (FCFA)">
          <input type="number" value={form.cost} onChange={e => set('cost', e.target.value)}
            className={inputCls} placeholder="50000" />
        </Field>
      </div>
      <Field label="Description">
        <textarea value={form.description} onChange={e => set('description', e.target.value)}
          className={inputCls + ' min-h-[60px]'} placeholder="Détails de l'intervention..." />
      </Field>
      <div className="flex items-center gap-2">
        <button onClick={handleSubmit}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 text-white text-sm font-medium hover:bg-teal-700">
          <Save className="w-4 h-4" /> Enregistrer
        </button>
        <button onClick={onCancel}
          className="px-4 py-2 rounded-lg bg-white text-slate-600 text-sm hover:bg-slate-100">
          Annuler
        </button>
      </div>
    </div>
  );
}

// ─── Small UI helpers ──────────────────────────────────────────────────────────
const inputCls = 'w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500';

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-700 mb-1">{label}</label>
      {children}
    </div>
  );
}

function InfoCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-slate-50 rounded-xl p-3">
      <p className="text-xs text-slate-500 font-medium">{label}</p>
      <p className="text-base font-semibold text-slate-800 mt-0.5">{value}</p>
    </div>
  );
}

function AlertCard({
  icon: Icon,
  label,
  date,
  days,
  extra,
  isKmAlert,
}: {
  icon: typeof ShieldCheck;
  label: string;
  date: string | null;
  days: number | null;
  extra?: string | null;
  isKmAlert?: boolean;
}) {
  const isCritical = days != null && days <= 0;
  const isWarning = days != null && days > 0 && days <= ALERT_DAYS;
  const color = isCritical ? 'red' : isWarning ? 'amber' : 'green';

  return (
    <div className={`rounded-2xl border p-4 ${
      color === 'red' ? 'bg-red-50 border-red-200' :
      color === 'amber' ? 'bg-amber-50 border-amber-200' :
      'bg-green-50 border-green-200'
    }`}>
      <div className="flex items-center gap-2 mb-2">
        <Icon className={`w-4 h-4 ${
          color === 'red' ? 'text-red-600' :
          color === 'amber' ? 'text-amber-600' : 'text-green-600'
        }`} />
        <span className="text-sm font-semibold text-slate-700">{label}</span>
      </div>
      <p className="text-sm text-slate-600">{date ? formatDate(date) : 'Non renseigné'}</p>
      {extra && <p className="text-xs text-slate-500 mt-0.5">{extra}</p>}
      {days != null && (
        <p className={`text-xs font-medium mt-1 ${
          color === 'red' ? 'text-red-600' :
          color === 'amber' ? 'text-amber-600' : 'text-green-600'
        }`}>
          {isKmAlert
            ? (days <= 0 ? `Dépassé de ${Math.abs(days).toLocaleString('fr-FR')} km` : `${days.toLocaleString('fr-FR')} km restants`)
            : (days <= 0 ? `Expiré depuis ${Math.abs(days)} jour(s)` : `${days} jour(s) restants`)
          }
        </p>
      )}
    </div>
  );
}
