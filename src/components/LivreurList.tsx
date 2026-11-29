import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../lib/supabase';
import type { Livreur, Order } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import {
  Truck, Plus, Edit2, Trash2, Check, X, Phone, MapPin, Car,
  MessageCircle, Package, ChevronDown, ChevronUp, AlertCircle, User, PhoneCall, Link, Unlink, UserCheck,
  Radio, RefreshCw, Calendar,
} from 'lucide-react';

// ─── helpers ──────────────────────────────────────────────────────────────────

function normalizeWhatsapp(raw: string): string {
  let n = raw.replace(/\D/g, '');
  if (n.startsWith('00225')) n = '225' + n.slice(5);
  if (n.startsWith('0') && n.length === 10) n = '225' + n.slice(1);
  if (!n.startsWith('225') && n.length === 9) n = '225' + n;
  return n;
}

function buildBonDelivraison(livreur: Livreur, orders: Order[]): string {
  const date = new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
  let msg = `*BON DE LIVRAISON — ${date}*\n`;
  msg += `━━━━━━━━━━━━━━━━━\n`;
  msg += `Livreur : *${livreur.name}*\n`;
  if (livreur.vehicle) msg += `Véhicule : ${livreur.vehicle}\n`;
  if (livreur.zone) msg += `Zone : ${livreur.zone}\n`;
  msg += `━━━━━━━━━━━━━━━━━\n\n`;
  msg += `*${orders.length} commande(s) à livrer :*\n\n`;

  orders.forEach((o, i) => {
    msg += `${i + 1}. *${o.clients?.name ?? '—'}*\n`;
    if (o.clients?.address || o.clients?.commune) {
      msg += `   📍 ${[o.clients?.address, o.clients?.commune].filter(Boolean).join(', ')}\n`;
    }
    const contact = o.clients?.whatsapp || o.clients?.phone;
    if (contact) msg += `   📞 ${contact}\n`;
    if (o.order_items?.length) {
      o.order_items.forEach(item => {
        msg += `   • ${item.product_name}${item.volume ? ` (${item.volume})` : ''} × ${item.quantity}\n`;
      });
    }
    msg += `   💰 ${o.total.toLocaleString('fr-FR')} FCFA\n\n`;
  });

  msg += `━━━━━━━━━━━━━━━━━\n`;
  msg += `Total : *${orders.reduce((s, o) => s + o.total, 0).toLocaleString('fr-FR')} FCFA*\n`;
  const deliveryDates = orders.map(o => o.delivery_date).filter(Boolean) as string[];
  if (deliveryDates.length > 0) {
    const dates = Array.from(new Set(deliveryDates.map(d => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }))));
    msg += `Livraison prevue : ${dates.join(', ')}\n`;
  }
  msg += `\nBonne route ! 🚚`;
  return msg;
}

// ─── Live tracking map ────────────────────────────────────────────────────────

type LivreurLocation = {
  livreur_id: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  updated_at: string;
};

const LIVREUR_COLORS = ['#2563eb', '#059669', '#d97706', '#dc2626', '#7c3aed', '#0891b2', '#be185d', '#92400e'];

function locationFreshness(updatedAt: string): 'fresh' | 'recent' | 'stale' {
  const ageMs = Date.now() - new Date(updatedAt).getTime();
  if (ageMs < 2 * 60 * 1000) return 'fresh';
  if (ageMs < 10 * 60 * 1000) return 'recent';
  return 'stale';
}

function freshnessColor(f: 'fresh' | 'recent' | 'stale'): string {
  return f === 'fresh' ? '#16a34a' : f === 'recent' ? '#d97706' : '#94a3b8';
}

function timeAgo(dateStr: string): string {
  const secs = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (secs < 60) return `il y a ${secs}s`;
  if (secs < 3600) return `il y a ${Math.floor(secs / 60)}min`;
  return `il y a ${Math.floor(secs / 3600)}h`;
}

function LiveTrackingMapModal({
  livreurs, orders, onClose,
}: {
  livreurs: Livreur[];
  orders: Order[];
  onClose: () => void;
}) {
  const mapContainerRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<Map<string, L.Marker>>(new Map());
  const clientMarkersRef = useRef<L.Marker[]>([]);

  const [locations, setLocations] = useState<LivreurLocation[]>([]);
  const [lastRefresh, setLastRefresh] = useState<Date>(new Date());
  const [, forceRender] = useState(0);

  const livreurById = Object.fromEntries(livreurs.map(l => [l.id, l]));
  const colorByLivreurId = Object.fromEntries(
    livreurs.map((l, i) => [l.id, LIVREUR_COLORS[i % LIVREUR_COLORS.length]])
  );

  const fetchLocations = useCallback(async () => {
    const { data } = await supabase.from('livreur_locations').select('*');
    setLocations((data ?? []) as LivreurLocation[]);
    setLastRefresh(new Date());
  }, []);

  useEffect(() => { fetchLocations(); }, [fetchLocations]);

  // Refresh "time ago" labels every 30s
  useEffect(() => {
    const id = setInterval(() => forceRender(n => n + 1), 30_000);
    return () => clearInterval(id);
  }, []);

  // Initialize map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const map = L.map(mapContainerRef.current, { center: [5.35, -4.0], zoom: 11 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap', maxZoom: 19,
    }).addTo(map);
    mapInstanceRef.current = map;
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  // Sync livreur markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    const activeIds = new Set<string>();

    for (const loc of locations) {
      activeIds.add(loc.livreur_id);
      const livreur = livreurById[loc.livreur_id];
      if (!livreur) continue;

      const freshness = locationFreshness(loc.updated_at);
      const color = colorByLivreurId[loc.livreur_id] ?? '#2563eb';
      const borderColor = freshnessColor(freshness);
      const shortName = livreur.name.split(' ')[0];

      const icon = L.divIcon({
        className: '',
        html: `
          <div style="display:flex;flex-direction:column;align-items:center;gap:3px">
            <div style="position:relative;width:40px;height:40px">
              ${freshness === 'fresh' ? `<div style="position:absolute;inset:-4px;border-radius:50%;background:${color};opacity:0.25;animation:pulse 2s ease-out infinite"></div>` : ''}
              <div style="
                position:relative;width:40px;height:40px;background:${color};border-radius:50%;
                border:3px solid ${borderColor};
                box-shadow:0 0 0 3px ${color}35,0 3px 10px rgba(0,0,0,0.35);
                display:flex;align-items:center;justify-content:center;
                font-size:18px;
              ">🚚</div>
            </div>
            <div style="
              background:${color};color:white;font-size:10px;font-weight:700;
              padding:1px 8px;border-radius:10px;white-space:nowrap;
              box-shadow:0 1px 4px rgba(0,0,0,0.25);
            ">${shortName}</div>
          </div>`,
        iconSize: [40, 60],
        iconAnchor: [20, 40],
        popupAnchor: [0, -44],
      });

      const popup = `
        <div style="font-size:13px;min-width:160px">
          <div style="font-weight:700;margin-bottom:4px">${livreur.name}</div>
          ${livreur.vehicle ? `<div style="color:#64748b;margin-bottom:2px">🚗 ${livreur.vehicle}</div>` : ''}
          ${livreur.zone ? `<div style="color:#64748b;margin-bottom:2px">📍 ${livreur.zone}</div>` : ''}
          <div style="margin-top:6px;padding-top:6px;border-top:1px solid #e2e8f0">
            <span style="
              background:${borderColor};color:white;font-size:11px;
              padding:2px 8px;border-radius:10px;
            ">${freshness === 'fresh' ? 'En direct' : freshness === 'recent' ? 'Récent' : 'Hors ligne'}</span>
            <span style="color:#94a3b8;font-size:11px;margin-left:6px">${timeAgo(loc.updated_at)}</span>
          </div>
          ${loc.accuracy ? `<div style="color:#94a3b8;font-size:11px;margin-top:3px">Précision: ${Math.round(loc.accuracy)}m</div>` : ''}
        </div>`;

      const existing = markersRef.current.get(loc.livreur_id);
      if (existing) {
        existing.setLatLng([loc.latitude, loc.longitude]);
        existing.setIcon(icon);
        existing.getPopup()?.setContent(popup);
      } else {
        const m = L.marker([loc.latitude, loc.longitude], { icon })
          .addTo(map)
          .bindPopup(popup);
        markersRef.current.set(loc.livreur_id, m);
      }
    }

    // Remove markers for livreurs with no location
    for (const [id, marker] of markersRef.current.entries()) {
      if (!activeIds.has(id)) {
        marker.remove();
        markersRef.current.delete(id);
      }
    }

    // Fit bounds if we have markers
    if (locations.length > 0) {
      const bounds = L.latLngBounds(locations.map(l => [l.latitude, l.longitude] as [number, number]));
      map.fitBounds(bounds, { padding: [60, 60], maxZoom: 14 });
    }
  }, [locations]);

  // Client delivery markers
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    clientMarkersRef.current.forEach(m => m.remove());
    clientMarkersRef.current = [];

    for (const order of orders) {
      const lat = (order.clients as any)?.latitude as number | null;
      const lng = (order.clients as any)?.longitude as number | null;
      if (lat == null || lng == null) continue;

      const color = order.livreur_id ? (colorByLivreurId[order.livreur_id] ?? '#64748b') : '#64748b';
      const icon = L.divIcon({
        className: '',
        html: `<div style="
          width:18px;height:18px;background:${color};border-radius:50% 50% 50% 0;
          transform:rotate(-45deg);border:2.5px solid white;opacity:0.85;
          box-shadow:0 0 0 2px ${color}40,0 2px 5px rgba(0,0,0,0.3)"></div>`,
        iconSize: [18, 18], iconAnchor: [9, 18], popupAnchor: [0, -18],
      });
      const popup = `<div style="font-size:12px"><strong>${order.clients?.name ?? '—'}</strong>` +
        (order.clients?.address ? `<br><span style="color:#64748b">${order.clients.address}</span>` : '') + `</div>`;
      const m = L.marker([lat, lng], { icon }).addTo(map).bindPopup(popup);
      clientMarkersRef.current.push(m);
    }
  }, [orders, locations]);

  // Realtime subscription
  useEffect(() => {
    const channel = supabase
      .channel('livreur-locations-live')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'livreur_locations' }, payload => {
        if (payload.eventType === 'INSERT' || payload.eventType === 'UPDATE') {
          const row = payload.new as LivreurLocation;
          setLocations(prev => {
            const idx = prev.findIndex(l => l.livreur_id === row.livreur_id);
            if (idx >= 0) {
              const next = [...prev];
              next[idx] = row;
              return next;
            }
            return [...prev, row];
          });
        }
        if (payload.eventType === 'DELETE') {
          setLocations(prev => prev.filter(l => l.livreur_id !== (payload.old as LivreurLocation).livreur_id));
        }
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const activeLocations = locations.filter(l => locationFreshness(l.updated_at) !== 'stale');

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-white">
      {/* Header */}
      <div className="flex items-center justify-between px-5 py-3 bg-slate-900 text-white flex-shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-blue-500 rounded-xl flex items-center justify-center">
            <Radio className="w-4 h-4" />
          </div>
          <div>
            <h2 className="font-semibold text-sm">Suivi GPS en temps réel</h2>
            <p className="text-slate-400 text-xs">
              {activeLocations.length}/{livreurs.length} livreurs actifs &nbsp;·&nbsp;
              Mis à jour {timeAgo(lastRefresh.toISOString())}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchLocations}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          <button onClick={onClose}
            className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Map */}
      <div className="flex-1 relative">
        <div ref={mapContainerRef} className="absolute inset-0" />

        {/* Legend */}
        <div className="absolute top-3 right-3 z-[1000] bg-white/95 backdrop-blur-sm rounded-xl shadow-lg px-3 py-2.5 space-y-1.5 text-xs">
          <p className="font-semibold text-slate-700 mb-2">Légende</p>
          {[
            { color: '#16a34a', label: 'En direct (< 2 min)' },
            { color: '#d97706', label: 'Récent (< 10 min)' },
            { color: '#94a3b8', label: 'Hors ligne' },
          ].map(({ color, label }) => (
            <div key={label} className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ background: color }} />
              <span className="text-slate-600">{label}</span>
            </div>
          ))}
          <div className="border-t border-slate-100 mt-2 pt-2">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full flex-shrink-0 bg-slate-400 opacity-60" />
              <span className="text-slate-500">Destination client</span>
            </div>
          </div>
        </div>

        {/* Livreur status chips */}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-[1000] flex flex-wrap gap-1.5 justify-center px-4 max-w-lg">
          {livreurs.map((l, i) => {
            const loc = locations.find(x => x.livreur_id === l.id);
            const freshness = loc ? locationFreshness(loc.updated_at) : null;
            const dotColor = freshness === 'fresh' ? '#16a34a' : freshness === 'recent' ? '#d97706' : '#94a3b8';
            return (
              <button
                key={l.id}
                onClick={() => {
                  if (!loc || !mapInstanceRef.current) return;
                  mapInstanceRef.current.setView([loc.latitude, loc.longitude], 15);
                  markersRef.current.get(l.id)?.openPopup();
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium shadow-md transition-all ${
                  loc ? 'bg-white text-slate-700 hover:bg-slate-50' : 'bg-white/60 text-slate-400'
                }`}
                style={{ borderLeft: `3px solid ${LIVREUR_COLORS[i % LIVREUR_COLORS.length]}` }}
              >
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: dotColor }} />
                {l.name.split(' ')[0]}
                {loc && <span className="text-slate-400 font-normal">{timeAgo(loc.updated_at)}</span>}
                {!loc && <span className="text-slate-300 font-normal">aucune position</span>}
              </button>
            );
          })}
        </div>

        {livreurs.length === 0 && (
          <div className="absolute inset-0 flex items-center justify-center z-[999]">
            <div className="bg-white rounded-2xl shadow-lg px-6 py-8 text-center">
              <Truck className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 text-sm font-medium">Aucun livreur enregistré</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Livreur form ─────────────────────────────────────────────────────────────

interface FormState {
  name: string; phone: string; whatsapp: string;
  vehicle: string; zone: string; notes: string;
}

function emptyForm(): FormState {
  return { name: '', phone: '', whatsapp: '', vehicle: '', zone: '', notes: '' };
}

function livreurToForm(l: Livreur): FormState {
  return { name: l.name, phone: l.phone, whatsapp: l.whatsapp, vehicle: l.vehicle, zone: l.zone, notes: l.notes ?? '' };
}

function LivreurFormModal({ initial, onSave, onClose }: {
  initial?: Livreur;
  onSave: (data: FormState) => Promise<void>;
  onClose: () => void;
}) {
  const [form, setForm] = useState<FormState>(initial ? livreurToForm(initial) : emptyForm());
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = (k: keyof FormState, v: string) => setForm(f => ({ ...f, [k]: v }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) { setError('Le nom est requis'); return; }
    setSaving(true); setError(null);
    try { await onSave(form); onClose(); }
    catch (err: unknown) { setError(err instanceof Error ? err.message : 'Erreur'); }
    finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-md">
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 rounded-xl flex items-center justify-center">
              <Truck className="w-4 h-4 text-blue-600" />
            </div>
            <h2 className="text-base font-semibold text-slate-800">
              {initial ? 'Modifier le livreur' : 'Nouveau livreur'}
            </h2>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-center gap-2 text-sm text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Nom complet *</label>
            <input type="text" required value={form.name} onChange={e => set('name', e.target.value)}
              placeholder="Ex : Koné Ibrahim"
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Téléphone</label>
              <input type="tel" value={form.phone} onChange={e => set('phone', e.target.value)}
                placeholder="07 XX XX XX XX"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">WhatsApp</label>
              <input type="tel" value={form.whatsapp} onChange={e => set('whatsapp', e.target.value)}
                placeholder="07 XX XX XX XX"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Véhicule</label>
              <input type="text" value={form.vehicle} onChange={e => set('vehicle', e.target.value)}
                placeholder="Ex : Camion BJ-1234"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Zone</label>
              <input type="text" value={form.zone} onChange={e => set('zone', e.target.value)}
                placeholder="Ex : Abidjan Nord"
                className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Notes</label>
            <textarea rows={2} value={form.notes} onChange={e => set('notes', e.target.value)}
              placeholder="Informations complémentaires..."
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-400 resize-none" />
          </div>

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors">
              Annuler
            </button>
            <button type="submit" disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition-colors disabled:opacity-60 flex items-center justify-center gap-2">
              {saving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Check className="w-4 h-4" />}
              {initial ? 'Enregistrer' : 'Créer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Assign livreur modal ─────────────────────────────────────────────────────

function AssignModal({ order, livreurs, onAssign, onClose }: {
  order: Order;
  livreurs: Livreur[];
  onAssign: (orderId: string, livreurId: string | null) => Promise<void>;
  onClose: () => void;
}) {
  const [selected, setSelected] = useState<string | null>(order.livreur_id ?? null);
  const [saving, setSaving] = useState(false);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-slate-800">Assigner un livreur</h2>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"><X className="w-4 h-4" /></button>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 mb-3">Commande · <span className="font-semibold text-slate-700">{order.clients?.name}</span></p>
          <div className="space-y-1.5 max-h-64 overflow-y-auto mb-4">
            <button
              onClick={() => setSelected(null)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${selected === null ? 'bg-blue-50 border border-blue-200 text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}>
              <User className="w-4 h-4" />
              <span className="font-medium">Aucun livreur</span>
            </button>
            {livreurs.filter(l => l.active).map(l => (
              <button key={l.id}
                onClick={() => setSelected(l.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${selected === l.id ? 'bg-blue-50 border border-blue-200 text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}>
                <Truck className="w-4 h-4 flex-shrink-0" />
                <div className="text-left">
                  <p className="font-medium">{l.name}</p>
                  {(l.zone || l.vehicle) && <p className="text-xs opacity-70">{[l.zone, l.vehicle].filter(Boolean).join(' · ')}</p>}
                </div>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors">Annuler</button>
            <button
              onClick={async () => { setSaving(true); await onAssign(order.id, selected); setSaving(false); onClose(); }}
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-60">
              {saving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Check className="w-4 h-4" />}
              Confirmer
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── WhatsApp bon de livraison panel ─────────────────────────────────────────

function BonLivraisonPanel({ livreur, orders, onClose }: {
  livreur: Livreur;
  orders: Order[];
  onClose: () => void;
}) {
  const message = buildBonDelivraison(livreur, orders);
  const waBased = normalizeWhatsapp(livreur.whatsapp || livreur.phone);
  const url = `https://wa.me/${waBased}?text=${encodeURIComponent(message)}`;

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between p-5 border-b border-slate-200 flex-shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-green-100 rounded-xl flex items-center justify-center">
              <MessageCircle className="w-4 h-4 text-green-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">Bon de livraison</h2>
              <p className="text-xs text-slate-500">{livreur.name} · {orders.length} commande(s)</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* Commandes summary */}
          <div className="space-y-2">
            {orders.map(o => (
              <div key={o.id} className="bg-slate-50 rounded-xl p-3 border border-slate-100">
                <div className="flex items-center justify-between mb-1.5">
                  <p className="text-sm font-semibold text-slate-800">{o.clients?.name}</p>
                  <span className="text-xs font-bold text-blue-700">{o.total.toLocaleString('fr-FR')} FCFA</span>
                </div>
                {(o.clients?.address || o.clients?.commune) && (
                  <p className="text-xs text-slate-400 flex items-center gap-1 mb-1.5">
                    <MapPin className="w-3 h-3" />
                    {[o.clients?.address, o.clients?.commune].filter(Boolean).join(', ')}
                  </p>
                )}
                {(o.clients?.whatsapp || o.clients?.phone) && (
                  <p className="text-xs text-slate-400 flex items-center gap-1 mb-1.5">
                    <PhoneCall className="w-3 h-3" />
                    {o.clients?.whatsapp || o.clients?.phone}
                  </p>
                )}
                {o.order_items && o.order_items.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {o.order_items.map(it => (
                      <span key={it.id} className="text-xs bg-white border border-slate-200 px-2 py-0.5 rounded-full text-slate-600">
                        {it.product_name}{it.volume ? ` ${it.volume}` : ''} ×{it.quantity}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          {/* Message preview */}
          <div>
            <p className="text-xs font-medium text-slate-500 mb-1.5">Aperçu du message</p>
            <pre className="text-xs text-slate-700 bg-green-50 border border-green-100 rounded-xl p-3 whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
              {message}
            </pre>
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 flex-shrink-0">
          {(!livreur.whatsapp && !livreur.phone) ? (
            <p className="text-xs text-red-500 text-center mb-2">Aucun numéro WhatsApp configuré pour ce livreur</p>
          ) : null}
          <a href={url} target="_blank" rel="noopener noreferrer"
            onClick={onClose}
            className={`w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-sm font-semibold transition-colors ${(!livreur.whatsapp && !livreur.phone) ? 'bg-slate-100 text-slate-400 pointer-events-none' : 'bg-green-500 hover:bg-green-600 text-white'}`}>
            <MessageCircle className="w-4 h-4" />
            Envoyer via WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
}

// ─── Link account modal ───────────────────────────────────────────────────────

interface UserOption { id: string; email: string; full_name: string | null; }

function LinkAccountModal({ livreur, onLink, onClose }: {
  livreur: Livreur;
  onLink: (livreurId: string, authUserId: string | null) => Promise<string | null>;
  onClose: () => void;
}) {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [selected, setSelected] = useState<string | null>(livreur.auth_user_id ?? null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase
      .from('user_profiles')
      .select('id, email, full_name')
      .eq('role', 'livreur')
      .then(({ data }) => setUsers((data ?? []) as UserOption[]));
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-100 rounded-xl flex items-center justify-center">
              <Link className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-slate-800">Lier un compte</h2>
              <p className="text-xs text-slate-500">{livreur.name}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-4">
          <p className="text-xs text-slate-500 mb-3">
            Associez un compte utilisateur avec le role <strong>Livreur</strong> pour qu'il puisse voir ses commandes depuis l'application.
          </p>
          <div className="space-y-1.5 max-h-56 overflow-y-auto mb-4">
            <button
              onClick={() => setSelected(null)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${selected === null ? 'bg-blue-50 border border-blue-200 text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}
            >
              <Unlink className="w-4 h-4" />
              <span className="font-medium">Aucun compte lie</span>
            </button>
            {users.length === 0 && (
              <p className="text-xs text-slate-400 text-center py-4">
                Aucun utilisateur avec le role Livreur.<br />Creez d'abord un utilisateur avec ce role.
              </p>
            )}
            {users.map(u => (
              <button
                key={u.id}
                onClick={() => setSelected(u.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm transition-colors ${selected === u.id ? 'bg-blue-50 border border-blue-200 text-blue-700' : 'hover:bg-slate-50 text-slate-600'}`}
              >
                <User className="w-4 h-4 flex-shrink-0" />
                <div className="text-left">
                  <p className="font-medium">{u.full_name || u.email}</p>
                  {u.full_name && <p className="text-xs opacity-70">{u.email}</p>}
                </div>
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="flex-1 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-sm font-medium transition-colors">Annuler</button>
            <button
              onClick={async () => {
                setSaving(true);
                setError(null);
                const err = await onLink(livreur.id, selected);
                setSaving(false);
                if (err) { setError(err); } else { onClose(); }
              }}
              disabled={saving}
              className="flex-1 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {saving ? <div className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" /> : <Check className="w-4 h-4" />}
              Confirmer
            </button>
          </div>
          {error && (
            <p className="mt-2 text-xs text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />{error}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

interface Props { onNavigate: (page: string, data?: Record<string, string>) => void; }

export default function LivreurList({ onNavigate: _onNavigate }: Props) {
  const { role } = useAuth();
  const isAdmin = role === 'admin' || role === 'assistante_direction';
  const [livreurs, setLivreurs] = useState<Livreur[]>([]);
  const [linkedProfiles, setLinkedProfiles] = useState<Record<string, { full_name: string | null; email: string }>>({});
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editLivreur, setEditLivreur] = useState<Livreur | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [assignOrder, setAssignOrder] = useState<Order | null>(null);
  const [bonPanel, setBonPanel] = useState<Livreur | null>(null);
  const [linkLivreur, setLinkLivreur] = useState<Livreur | null>(null);
  const [showLiveMap, setShowLiveMap] = useState(false);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    const [livrRes, ordRes] = await Promise.all([
      supabase.from('livreurs').select('*').order('name'),
      supabase.from('orders')
        .select(`id, client_id, commercial_id, livreur_id, status, total, notes, delivery_date, created_at, updated_at,
          clients(name, address, commune, phone, whatsapp, latitude, longitude),
          livreurs(name, phone, whatsapp),
          order_items(id, product_name, volume, quantity, unit_price, subtotal)`)
        .in('status', ['confirmed', 'delivering'])
        .order('created_at', { ascending: false }),
    ]);
    const fetchedLivreurs = (livrRes.data ?? []) as Livreur[];
    setLivreurs(fetchedLivreurs);
    setOrders((ordRes.data ?? []) as unknown as Order[]);

    // Fetch linked user profiles
    const authIds = fetchedLivreurs.map(l => l.auth_user_id).filter(Boolean) as string[];
    if (authIds.length > 0) {
      const { data: profiles } = await supabase
        .from('user_profiles')
        .select('id, full_name, email')
        .in('id', authIds);
      const map: Record<string, { full_name: string | null; email: string }> = {};
      (profiles ?? []).forEach((p: { id: string; full_name: string | null; email: string }) => { map[p.id] = p; });
      setLinkedProfiles(map);
    } else {
      setLinkedProfiles({});
    }

    setLoading(false);
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  const handleSave = async (form: FormState, id?: string) => {
    const base = { name: form.name, phone: form.phone, whatsapp: form.whatsapp, vehicle: form.vehicle, zone: form.zone, notes: form.notes || null, active: true, updated_at: new Date().toISOString() };
    if (id) {
      await supabase.from('livreurs').update(base).eq('id', id);
    } else {
      const { data: { user } } = await supabase.auth.getUser();
      await supabase.from('livreurs').insert({ ...base, user_id: user!.id });
    }
    fetchAll();
  };

  const handleToggleActive = async (l: Livreur) => {
    await supabase.from('livreurs').update({ active: !l.active, updated_at: new Date().toISOString() }).eq('id', l.id);
    fetchAll();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce livreur ? Les commandes associées seront désassignées.')) return;
    await supabase.from('livreurs').delete().eq('id', id);
    fetchAll();
  };

  const handleLinkAccount = async (livreurId: string, authUserId: string | null): Promise<string | null> => {
    const { error } = await supabase
      .from('livreurs')
      .update({ auth_user_id: authUserId, updated_at: new Date().toISOString() })
      .eq('id', livreurId);
    if (error) {
      if (error.message.includes('unique')) return 'Ce compte est deja lie a un autre livreur.';
      return error.message;
    }
    fetchAll();
    return null;
  };

  const handleAssign = async (orderId: string, livreurId: string | null) => {
    const { error } = await supabase
      .from('orders')
      .update({ livreur_id: livreurId, updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (error) {
      alert(`Erreur lors de l'assignation : ${error.message}`);
      return;
    }
    fetchAll();
  };

  const unassigned = orders.filter(o => !o.livreur_id);
  const byLivreur = livreurs.map(l => ({
    livreur: l,
    orders: orders.filter(o => o.livreur_id === l.id),
  }));

  return (
    <>
      <div className="animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center flex-shrink-0">
              <Truck className="w-5 h-5 text-blue-600" />
            </div>
            <div className="min-w-0">
              <h1 className="text-xl sm:text-2xl font-bold text-slate-800">Livreurs</h1>
              <p className="text-slate-500 text-xs sm:text-sm hidden sm:block">Gestion des livreurs et bons de livraison</p>
            </div>
          </div>
          <button onClick={() => setShowLiveMap(true)}
            className="flex items-center gap-2 bg-slate-700 hover:bg-slate-800 text-white px-3 sm:px-4 py-2.5 rounded-xl text-sm font-medium transition-colors flex-shrink-0">
            <Radio className="w-4 h-4" /> <span className="hidden sm:inline">Carte GPS</span>
          </button>
          {isAdmin && (
            <button onClick={() => setShowForm(true)}
              className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-3 sm:px-4 py-2.5 rounded-xl text-sm font-medium transition-colors flex-shrink-0">
              <Plus className="w-4 h-4" /> <span className="hidden sm:inline">Nouveau livreur</span><span className="sm:hidden">Ajouter</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
          </div>
        ) : (
          <div className="space-y-6">

            {/* Unassigned orders */}
            {unassigned.length > 0 && (
              <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5">
                <div className="flex items-center gap-2 mb-3">
                  <AlertCircle className="w-4 h-4 text-amber-600" />
                  <h2 className="text-sm font-semibold text-amber-800">
                    {unassigned.length} commande(s) sans livreur assigné
                  </h2>
                </div>
                <div className="space-y-2">
                  {unassigned.map(o => (
                    <div key={o.id} className="bg-white rounded-xl px-3 py-3 border border-amber-100">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-slate-800 truncate">{o.clients?.name}</p>
                          {(o.clients?.address || o.clients?.commune) && (
                            <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5 truncate">
                              <MapPin className="w-3 h-3 flex-shrink-0" />
                              {[o.clients?.address, o.clients?.commune].filter(Boolean).join(', ')}
                            </p>
                          )}
                        </div>
                        {isAdmin && (
                          <button onClick={() => setAssignOrder(o)}
                            className="flex items-center gap-1 text-xs font-medium bg-amber-100 hover:bg-amber-200 text-amber-800 px-2.5 py-1.5 rounded-lg transition-colors flex-shrink-0">
                            <Truck className="w-3 h-3" /> Assigner
                          </button>
                        )}
                      </div>
                      <p className="text-xs font-bold text-slate-600 mt-1.5">{o.total.toLocaleString('fr-FR')} FCFA</p>
                      {o.delivery_date && (
                        <p className="text-xs text-blue-600 font-medium flex items-center gap-1 mt-0.5">
                          <Calendar className="w-3 h-3" /> Liv. {new Date(o.delivery_date).toLocaleDateString('fr-FR')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Livreurs list */}
            {livreurs.length === 0 ? (
              <div className="text-center py-20">
                <Truck className="w-12 h-12 text-slate-300 mx-auto mb-3" />
                <p className="text-slate-500 text-sm">Aucun livreur enregistré</p>
                <p className="text-slate-400 text-xs mt-1">Créez votre premier livreur pour commencer</p>
              </div>
            ) : (
              <div className="space-y-3">
                {byLivreur.map(({ livreur: l, orders: lOrders }) => {
                  const isExpanded = expandedId === l.id;
                  const totalFCFA = lOrders.reduce((s, o) => s + o.total, 0);
                  const linkedProfile = l.auth_user_id ? linkedProfiles[l.auth_user_id] : null;

                  return (
                    <div key={l.id} className={`bg-white rounded-2xl border shadow-sm overflow-hidden transition-all ${l.active ? 'border-slate-200' : 'border-slate-100 opacity-60'}`}>
                      <div className="p-4 sm:p-5">
                        {/* Row 1 : avatar + nom + actions icônes */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${l.active ? 'bg-blue-100' : 'bg-slate-100'}`}>
                              <Truck className={`w-5 h-5 ${l.active ? 'text-blue-600' : 'text-slate-400'}`} />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-semibold text-slate-800 truncate">{l.name}</p>
                                {!l.active && (
                                  <span className="text-xs bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full flex-shrink-0">Inactif</span>
                                )}
                              </div>
                              <div className="flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                                {l.phone && (
                                  <span className="text-xs text-slate-400 flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> {l.phone}
                                  </span>
                                )}
                                {l.vehicle && (
                                  <span className="text-xs text-slate-400 flex items-center gap-1">
                                    <Car className="w-3 h-3" /> {l.vehicle}
                                  </span>
                                )}
                                {l.zone && (
                                  <span className="text-xs text-slate-400 flex items-center gap-1">
                                    <MapPin className="w-3 h-3" /> {l.zone}
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          {/* Action icons */}
                          <div className="flex items-center gap-1 flex-shrink-0">
                            <span className="text-xs font-bold text-slate-600 mr-1">{lOrders.length}</span>
                            {isAdmin && (
                              <button onClick={() => setEditLivreur(l)}
                                className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                title="Modifier">
                                <Edit2 className="w-4 h-4" />
                              </button>
                            )}
                            {isAdmin && (
                              <button onClick={() => handleToggleActive(l)}
                                className={`p-1.5 rounded-lg transition-colors ${l.active ? 'text-slate-400 hover:text-amber-600 hover:bg-amber-50' : 'text-slate-300 hover:text-green-600 hover:bg-green-50'}`}
                                title={l.active ? 'Désactiver' : 'Activer'}>
                                {l.active ? <X className="w-4 h-4" /> : <Check className="w-4 h-4" />}
                              </button>
                            )}
                            {isAdmin && (
                              <button onClick={() => handleDelete(l.id)}
                                className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Supprimer">
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Account link row */}
                        <div className={`mt-3 flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl border ${linkedProfile ? 'bg-green-50 border-green-200' : 'bg-slate-50 border-slate-200 border-dashed'}`}>
                          <div className="flex items-center gap-2 min-w-0">
                            {linkedProfile ? (
                              <>
                                <div className="w-7 h-7 rounded-lg bg-green-100 flex items-center justify-center flex-shrink-0">
                                  <UserCheck className="w-3.5 h-3.5 text-green-600" />
                                </div>
                                <div className="min-w-0">
                                  <p className="text-xs font-semibold text-green-800 truncate">
                                    {linkedProfile.full_name || linkedProfile.email}
                                  </p>
                                  {linkedProfile.full_name && (
                                    <p className="text-xs text-green-600 truncate">{linkedProfile.email}</p>
                                  )}
                                </div>
                              </>
                            ) : (
                              <>
                                <div className="w-7 h-7 rounded-lg bg-slate-200 flex items-center justify-center flex-shrink-0">
                                  <User className="w-3.5 h-3.5 text-slate-400" />
                                </div>
                                <p className="text-xs text-slate-500 italic">Aucun compte application lie</p>
                              </>
                            )}
                          </div>
                          {isAdmin ? (
                            <button
                              onClick={() => setLinkLivreur(l)}
                              className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors flex-shrink-0 ${
                                linkedProfile
                                  ? 'bg-green-100 hover:bg-green-200 text-green-700'
                                  : 'bg-blue-600 hover:bg-blue-700 text-white'
                              }`}
                            >
                              <Link className="w-3 h-3" />
                              {linkedProfile ? 'Changer' : 'Lier un compte'}
                            </button>
                          ) : linkedProfile ? (
                            <span className="text-xs text-green-700 flex items-center gap-1.5 flex-shrink-0">
                              <UserCheck className="w-3 h-3" />
                              {linkedProfile.full_name || linkedProfile.email}
                            </span>
                          ) : null}
                        </div>

                        {/* Row 2 : commandes + bon de livraison */}
                        {lOrders.length > 0 && (
                          <div className="mt-3 space-y-2">
                            <button
                              onClick={() => setBonPanel(l)}
                              className="w-full flex items-center justify-center gap-1.5 text-xs font-semibold bg-green-500 hover:bg-green-600 text-white px-3 py-2 rounded-xl transition-colors">
                              <MessageCircle className="w-3.5 h-3.5" />
                              Bon de livraison
                            </button>

                            <div className="flex items-center gap-2">
                              <div className="flex-1 bg-blue-50 rounded-xl px-3 py-2 flex items-center justify-between min-w-0">
                                <span className="text-xs text-blue-700 flex items-center gap-1.5 truncate">
                                  <Package className="w-3.5 h-3.5 flex-shrink-0" />
                                  {lOrders.length} commande{lOrders.length > 1 ? 's' : ''} assignée{lOrders.length > 1 ? 's' : ''}
                                </span>
                                <span className="text-xs font-bold text-blue-800 flex-shrink-0 ml-2">{totalFCFA.toLocaleString('fr-FR')} FCFA</span>
                              </div>
                              <button onClick={() => setExpandedId(isExpanded ? null : l.id)}
                                className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 px-2.5 py-2 rounded-xl transition-colors flex-shrink-0">
                                {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                <span className="hidden sm:inline">{isExpanded ? 'Masquer' : 'Voir'}</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Expanded orders */}
                      {isExpanded && lOrders.length > 0 && (
                        <div className="border-t border-slate-100 px-5 pb-5 pt-3 space-y-2">
                          {lOrders.map(o => (
                            <div key={o.id} className="flex items-start justify-between gap-3 bg-slate-50 rounded-xl p-3 border border-slate-100">
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-800">{o.clients?.name}</p>
                                {(o.clients?.address || o.clients?.commune) && (
                                  <p className="text-xs text-slate-400 flex items-center gap-1 mt-0.5">
                                    <MapPin className="w-3 h-3" />
                                    {[o.clients?.address, o.clients?.commune].filter(Boolean).join(', ')}
                                  </p>
                                )}
                                {o.order_items && o.order_items.length > 0 && (
                                  <div className="flex flex-wrap gap-1 mt-1.5">
                                    {o.order_items.map(it => (
                                      <span key={it.id} className="text-xs bg-white border border-slate-200 px-1.5 py-0.5 rounded-full text-slate-500">
                                        {it.product_name}{it.volume ? ` ${it.volume}` : ''} ×{it.quantity}
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <span className="text-sm font-bold text-slate-700">{o.total.toLocaleString('fr-FR')} FCFA</span>
                                {o.delivery_date && (
                                  <span className="text-xs text-blue-600 font-medium flex items-center gap-1 mt-0.5">
                                    <Calendar className="w-3 h-3" /> {new Date(o.delivery_date).toLocaleDateString('fr-FR')}
                                  </span>
                                )}
                                {isAdmin && (
                                  <button onClick={() => setAssignOrder(o)}
                                    className="p-1.5 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors" title="Réassigner">
                                    <Truck className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Form modal */}
      {(showForm || editLivreur) && (
        <LivreurFormModal
          initial={editLivreur ?? undefined}
          onSave={form => handleSave(form, editLivreur?.id)}
          onClose={() => { setShowForm(false); setEditLivreur(null); }}
        />
      )}

      {/* Assign modal */}
      {assignOrder && (
        <AssignModal
          order={assignOrder}
          livreurs={livreurs}
          onAssign={handleAssign}
          onClose={() => setAssignOrder(null)}
        />
      )}

      {/* WhatsApp bon de livraison */}
      {bonPanel && (
        <BonLivraisonPanel
          livreur={bonPanel}
          orders={orders.filter(o => o.livreur_id === bonPanel.id)}
          onClose={() => setBonPanel(null)}
        />
      )}

      {/* Link account modal */}
      {linkLivreur && (
        <LinkAccountModal
          livreur={linkLivreur}
          onLink={handleLinkAccount}
          onClose={() => setLinkLivreur(null)}
        />
      )}

      {/* Live GPS tracking map */}
      {showLiveMap && (
        <LiveTrackingMapModal
          livreurs={livreurs}
          orders={orders}
          onClose={() => setShowLiveMap(false)}
        />
      )}
    </>
  );
}
