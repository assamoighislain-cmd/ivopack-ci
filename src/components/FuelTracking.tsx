import { useEffect, useState, useMemo, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import { useCompanySettings } from '../hooks/useCompanySettings';
import type { Order, Livreur } from '../lib/types';
import {
  Fuel,
  MapPin,
  Settings,
  Truck,
  TrendingDown,
  Route,
  Gauge,
  Save,
  X,
  Edit3,
  Navigation,
  AlertTriangle,
} from 'lucide-react';

// Haversine distance in km between two GPS points
function haversineKm(
  lat1: number, lng1: number,
  lat2: number, lng2: number,
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// Road distance estimate: straight-line * 1.4 (urban road network factor)
function roadKm(straightKm: number): number {
  return straightKm * 1.4;
}

const fmtKm = (n: number) => n.toFixed(1) + ' km';
const fmtMoney = (n: number) => Math.round(n).toLocaleString('fr-FR') + ' FCFA';
const fmtLiters = (n: number) => n.toFixed(1) + ' L';

type Tab = 'summary' | 'per-livreur' | 'settings';

export default function FuelTracking() {
  const { user } = useAuth();
  const { factoryLatitude, factoryLongitude, fuelPricePerLiter, updateSettings } = useCompanySettings();
  const [tab, setTab] = useState<Tab>('summary');
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [livreurs, setLivreurs] = useState<Livreur[]>([]);
  const [editingLivreurId, setEditingLivreurId] = useState<string | null>(null);
  const [editFuelRate, setEditFuelRate] = useState('');

  const fetchAll = useCallback(async () => {
    if (!user) return;
    const [ordersRes, livRes] = await Promise.all([
      supabase
        .from('orders')
        .select('id, status, livreur_id, total, created_at, updated_at, clients(name, latitude, longitude)')
        .in('status', ['confirmed', 'collected', 'delivering', 'delivered'])
        .order('created_at', { ascending: false }),
      supabase.from('livreurs').select('*').order('name'),
    ]);
    if (ordersRes.data) setOrders(ordersRes.data as unknown as Order[]);
    if (livRes.data) setLivreurs(livRes.data as unknown as Livreur[]);
    setLoading(false);
  }, [user]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const hasFactoryGPS = factoryLatitude != null && factoryLongitude != null;

  // Compute per-order distances
  const ordersWithDistance = useMemo(() => {
    if (!hasFactoryGPS) return [];
    return orders.map((o) => {
      const clientLat = (o.clients as Record<string, unknown> | null)?.latitude as number | null;
      const clientLng = (o.clients as Record<string, unknown> | null)?.longitude as number | null;
      let distanceKm: number | null = null;
      if (clientLat != null && clientLng != null) {
        const straight = haversineKm(factoryLatitude!, factoryLongitude!, clientLat, clientLng);
        distanceKm = roadKm(straight);
      }
      return { ...o, distanceKm, clientLat, clientLng };
    });
  }, [orders, factoryLatitude, factoryLongitude, hasFactoryGPS]);

  // Per-livreur aggregation
  const livreurStats = useMemo(() => {
    const map = new Map<string, {
      livreur: Livreur;
      deliveries: number;
      deliveredCount: number;
      totalDistance: number;
      estimatedFuel: number;
      estimatedCost: number;
      missingGps: number;
    }>();

    for (const l of livreurs) {
      map.set(l.id, {
        livreur: l,
        deliveries: 0,
        deliveredCount: 0,
        totalDistance: 0,
        estimatedFuel: 0,
        estimatedCost: 0,
        missingGps: 0,
      });
    }

    for (const o of ordersWithDistance) {
      if (!o.livreur_id) continue;
      const stat = map.get(o.livreur_id);
      if (!stat) continue;
      stat.deliveries++;
      if (o.status === 'delivered') stat.deliveredCount++;
      if (o.distanceKm != null) {
        stat.totalDistance += o.distanceKm;
        const rate = stat.livreur.fuel_consumption_km ?? 7;
        const fuel = (o.distanceKm * rate) / 100;
        stat.estimatedFuel += fuel;
        stat.estimatedCost += fuel * fuelPricePerLiter;
      } else {
        stat.missingGps++;
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalDistance - a.totalDistance);
  }, [ordersWithDistance, livreurs, fuelPricePerLiter]);

  // Global totals
  const totals = useMemo(() => {
    let totalDistance = 0;
    let totalFuel = 0;
    let totalCost = 0;
    let deliveredWithGps = 0;
    let missingGps = 0;
    for (const s of livreurStats) {
      totalDistance += s.totalDistance;
      totalFuel += s.estimatedFuel;
      totalCost += s.estimatedCost;
      deliveredWithGps += s.deliveredCount;
      missingGps += s.missingGps;
    }
    return { totalDistance, totalFuel, totalCost, deliveredWithGps, missingGps };
  }, [livreurStats]);

  const saveLivreurFuelRate = async (livreurId: string) => {
    const rate = parseFloat(editFuelRate);
    if (isNaN(rate) || rate <= 0) return;
    await supabase.from('livreurs').update({ fuel_consumption_km: rate }).eq('id', livreurId);
    setEditingLivreurId(null);
    fetchAll();
  };

  const tabs: { id: Tab; label: string; icon: typeof Fuel }[] = [
    { id: 'summary', label: 'Synthese', icon: Gauge },
    { id: 'per-livreur', label: 'Par livreur', icon: Truck },
    { id: 'settings', label: 'Parametres', icon: Settings },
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
      {/* Header */}
      <div className="flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-orange-100 flex items-center justify-center">
          <Fuel className="w-5 h-5 text-orange-600" />
        </div>
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Suivi carburant</h1>
          <p className="text-slate-500 text-sm">Distances parcourues et consommation estimee par livreur</p>
        </div>
      </div>

      {/* Factory not configured warning */}
      {!hasFactoryGPS && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-6 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 flex-shrink-0 mt-0.5" />
          <div className="flex-1">
            <p className="text-sm font-medium text-amber-800">Position de l'usine non configuree</p>
            <p className="text-xs text-amber-700 mt-1">
              Pour calculer les distances, vous devez definir les coordonnees GPS de l'usine (point de depart).
              Allez dans l'onglet « Parametres » pour les definir.
            </p>
            <button
              onClick={() => setTab('settings')}
              className="mt-2 text-xs font-medium text-amber-700 hover:text-amber-900 underline"
            >
              Configurer maintenant
            </button>
          </div>
        </div>
      )}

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
          </button>
        ))}
      </div>

      {/* ─── Summary tab ─── */}
      {tab === 'summary' && (
        <div className="space-y-4">
          {/* KPI cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-gradient-to-br from-orange-500 to-orange-600 rounded-2xl p-5 text-white shadow-lg shadow-orange-500/20">
              <div className="flex items-center justify-between mb-3">
                <Route className="w-8 h-8 opacity-80" />
                <Navigation className="w-5 h-5 opacity-60" />
              </div>
              <p className="text-orange-100 text-sm font-medium">Distance totale</p>
              <p className="text-2xl font-bold mt-1">{fmtKm(totals.totalDistance)}</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center text-orange-600">
                  <Fuel className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{fmtLiters(totals.totalFuel)}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Carburant estime</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-red-50 flex items-center justify-center text-red-600">
                  <TrendingDown className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{fmtMoney(totals.totalCost)}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Cout carburant estime</p>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex items-center justify-between mb-3">
                <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center text-blue-600">
                  <Truck className="w-5 h-5" />
                </div>
                <span className="text-xl font-bold text-slate-800">{totals.deliveredWithGps}</span>
              </div>
              <p className="text-sm text-slate-500 font-medium">Livraisons avec GPS</p>
            </div>
          </div>

          {/* Missing GPS notice */}
          {totals.missingGps > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-sm text-amber-700 flex items-center gap-2">
              <MapPin className="w-4 h-4 flex-shrink-0" />
              {totals.missingGps} commande(s) sans coordonnees GPS client — distance non calculee.
              Les livreurs peuvent definir la position GPS des clients depuis l'ecran de livraison.
            </div>
          )}

          {/* Top distances table */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Distances par livreur</h3>
            {livreurStats.filter(s => s.deliveries > 0).length === 0 ? (
              <p className="text-sm text-slate-400 py-6 text-center">Aucune livraison sur la periode</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500 text-xs">
                      <th className="text-left px-3 py-2 font-medium">Livreur</th>
                      <th className="text-right px-3 py-2 font-medium">Livraisons</th>
                      <th className="text-right px-3 py-2 font-medium">Distance</th>
                      <th className="text-right px-3 py-2 font-medium">Carburant</th>
                      <th className="text-right px-3 py-2 font-medium">Cout estime</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-50">
                    {livreurStats.filter(s => s.deliveries > 0).map((s) => (
                      <tr key={s.livreur.id} className="hover:bg-slate-50 transition-colors">
                        <td className="px-3 py-2.5 font-medium text-slate-700">{s.livreur.name}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{s.deliveries}</td>
                        <td className="px-3 py-2.5 text-right font-medium text-slate-700">{fmtKm(s.totalDistance)}</td>
                        <td className="px-3 py-2.5 text-right text-slate-600">{fmtLiters(s.estimatedFuel)}</td>
                        <td className="px-3 py-2.5 text-right font-medium text-orange-600">{fmtMoney(s.estimatedCost)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ─── Per-livreur tab ─── */}
      {tab === 'per-livreur' && (
        <div className="space-y-4">
          {livreurStats.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center">
              <Truck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-400 text-sm">Aucun livreur enregistre</p>
            </div>
          ) : (
            livreurStats.map((s) => (
              <div key={s.livreur.id} className="bg-white rounded-2xl border border-slate-200 p-5">
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-100 flex items-center justify-center text-slate-600">
                      <Truck className="w-5 h-5" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-800">{s.livreur.name}</h3>
                      <p className="text-xs text-slate-500">{s.livreur.vehicle || 'Vehicule non precise'} · {s.livreur.zone || 'Zone non definie'}</p>
                    </div>
                  </div>
                  {editingLivreurId === s.livreur.id ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.1"
                        value={editFuelRate}
                        onChange={(e) => setEditFuelRate(e.target.value)}
                        className="w-24 px-2 py-1 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                        placeholder="L/100km"
                      />
                      <button onClick={() => saveLivreurFuelRate(s.livreur.id)} className="p-1.5 rounded-lg bg-orange-600 text-white hover:bg-orange-700 transition-colors">
                        <Save className="w-4 h-4" />
                      </button>
                      <button onClick={() => setEditingLivreurId(null)} className="p-1.5 rounded-lg bg-slate-100 text-slate-500 hover:bg-slate-200 transition-colors">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingLivreurId(s.livreur.id);
                        setEditFuelRate(s.livreur.fuel_consumption_km?.toString() ?? '');
                      }}
                      className="flex items-center gap-1 text-xs text-slate-500 hover:text-orange-600 transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      {s.livreur.fuel_consumption_km ? `${s.livreur.fuel_consumption_km} L/100km` : 'Definir conso.'}
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500 font-medium">Livraisons</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">{s.deliveries}</p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500 font-medium">Distance totale</p>
                    <p className="text-lg font-bold text-slate-800 mt-0.5">{fmtKm(s.totalDistance)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500 font-medium">Carburant estime</p>
                    <p className="text-lg font-bold text-orange-600 mt-0.5">{fmtLiters(s.estimatedFuel)}</p>
                  </div>
                  <div className="bg-slate-50 rounded-xl p-3">
                    <p className="text-xs text-slate-500 font-medium">Cout estime</p>
                    <p className="text-lg font-bold text-red-600 mt-0.5">{fmtMoney(s.estimatedCost)}</p>
                  </div>
                </div>

                {/* Distance detail per order */}
                {ordersWithDistance.filter(o => o.livreur_id === s.livreur.id).length > 0 && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-slate-400 text-xs">
                          <th className="text-left px-3 py-2 font-medium">Client</th>
                          <th className="text-left px-3 py-2 font-medium">Statut</th>
                          <th className="text-right px-3 py-2 font-medium">Distance</th>
                          <th className="text-right px-3 py-2 font-medium">Carburant</th>
                          <th className="text-right px-3 py-2 font-medium">Cout</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-50">
                        {ordersWithDistance
                          .filter(o => o.livreur_id === s.livreur.id)
                          .slice(0, 8)
                          .map((o) => {
                            const rate = s.livreur.fuel_consumption_km ?? 7;
                            const fuel = o.distanceKm != null ? (o.distanceKm * rate) / 100 : null;
                            const cost = fuel != null ? fuel * fuelPricePerLiter : null;
                            return (
                              <tr key={o.id} className="hover:bg-slate-50 transition-colors">
                                <td className="px-3 py-2 font-medium text-slate-700">
                                  {(o.clients as Record<string, unknown> | null)?.name as string ?? 'N/A'}
                                </td>
                                <td className="px-3 py-2">
                                  <StatusBadge status={o.status} />
                                </td>
                                <td className="px-3 py-2 text-right text-slate-600">
                                  {o.distanceKm != null ? fmtKm(o.distanceKm) : <span className="text-amber-500 text-xs">GPS manquant</span>}
                                </td>
                                <td className="px-3 py-2 text-right text-slate-600">{fuel != null ? fmtLiters(fuel) : '-'}</td>
                                <td className="px-3 py-2 text-right text-orange-600 font-medium">{cost != null ? fmtMoney(cost) : '-'}</td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* ─── Settings tab ─── */}
      {tab === 'settings' && (
        <FactorySettings
          factoryLatitude={factoryLatitude}
          factoryLongitude={factoryLongitude}
          fuelPricePerLiter={fuelPricePerLiter}
          onSave={updateSettings}
        />
      )}
    </div>
  );
}

// ─── Status Badge ───────────────────────────────────────────────────────────────
function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { label: string; cls: string }> = {
    confirmed: { label: 'Confirmee', cls: 'bg-blue-100 text-blue-700' },
    collected: { label: 'Collectee', cls: 'bg-cyan-100 text-cyan-700' },
    delivering: { label: 'En cours', cls: 'bg-amber-100 text-amber-700' },
    delivered: { label: 'Livree', cls: 'bg-green-100 text-green-700' },
    cancelled: { label: 'Annulee', cls: 'bg-red-100 text-red-700' },
    pending: { label: 'En attente', cls: 'bg-slate-100 text-slate-600' },
  };
  const s = map[status] ?? map.pending;
  return <span className={`inline-block text-xs font-medium px-2 py-0.5 rounded-full ${s.cls}`}>{s.label}</span>;
}

// ─── Factory Settings ───────────────────────────────────────────────────────────
function FactorySettings({
  factoryLatitude,
  factoryLongitude,
  fuelPricePerLiter,
  onSave,
}: {
  factoryLatitude: number | null;
  factoryLongitude: number | null;
  fuelPricePerLiter: number;
  onSave: (patch: { factoryLatitude?: number | null; factoryLongitude?: number | null; fuelPricePerLiter?: number }) => Promise<void>;
}) {
  const [lat, setLat] = useState(factoryLatitude?.toString() ?? '');
  const [lng, setLng] = useState(factoryLongitude?.toString() ?? '');
  const [price, setPrice] = useState(fuelPricePerLiter.toString());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [gettingGps, setGettingGps] = useState(false);

  // Sync when props change (e.g. after load)
  useEffect(() => {
    setLat(factoryLatitude?.toString() ?? '');
    setLng(factoryLongitude?.toString() ?? '');
    setPrice(fuelPricePerLiter.toString());
  }, [factoryLatitude, factoryLongitude, fuelPricePerLiter]);

  const useMyGps = () => {
    setGettingGps(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(6));
        setLng(pos.coords.longitude.toFixed(6));
        setGettingGps(false);
      },
      () => setGettingGps(false),
      { enableHighAccuracy: true },
    );
  };

  const handleSave = async () => {
    setSaving(true);
    await onSave({
      factoryLatitude: lat ? parseFloat(lat) : null,
      factoryLongitude: lng ? parseFloat(lng) : null,
      fuelPricePerLiter: price ? parseInt(price) : 1000,
    });
    setSaving(false);
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <div className="max-w-xl space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <MapPin className="w-5 h-5 text-orange-600" />
          <h3 className="font-semibold text-slate-800">Position de l'usine</h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          Definissez les coordonnees GPS de l'usine. C'est le point de depart utilise pour calculer la distance
          vers chaque client.
        </p>

        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Latitude</label>
              <input
                type="number"
                step="any"
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                placeholder="5.3598"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1">Longitude</label>
              <input
                type="number"
                step="any"
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                placeholder="-4.0083"
              />
            </div>
          </div>
          <button
            onClick={useMyGps}
            disabled={gettingGps}
            className="flex items-center gap-1.5 text-sm text-orange-600 hover:text-orange-700 font-medium disabled:opacity-50"
          >
            <Navigation className="w-4 h-4" />
            {gettingGps ? 'Acquisition GPS...' : 'Utiliser ma position GPS actuelle'}
          </button>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-6">
        <div className="flex items-center gap-2 mb-4">
          <Fuel className="w-5 h-5 text-orange-600" />
          <h3 className="font-semibold text-slate-800">Prix du carburant</h3>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          Prix du litre de carburant (FCFA), utilise pour estimer le cout par livraison.
        </p>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">Prix par litre (FCFA)</label>
          <input
            type="number"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            placeholder="1000"
          />
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          onClick={handleSave}
          disabled={saving}
          className="flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-orange-600 text-white font-medium text-sm hover:bg-orange-700 transition-colors disabled:opacity-50"
        >
          <Save className="w-4 h-4" />
          {saving ? 'Enregistrement...' : 'Enregistrer'}
        </button>
        {saved && (
          <span className="text-sm text-green-600 font-medium">Parametres enregistres</span>
        )}
      </div>
    </div>
  );
}
