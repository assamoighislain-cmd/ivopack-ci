import { useEffect, useRef, useState, useCallback, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import type { Client, Commercial } from '../lib/types';
import { MapPin, Users, Filter, X, Building2, Phone, Eye } from 'lucide-react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// Fix leaflet default icon paths broken by bundlers
delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

interface Props {
  onNavigate: (page: string, data?: Record<string, string>) => void;
}

const STATUS_COLORS: Record<string, string> = {
  active: '#16a34a',
  prospect: '#f59e0b',
  inactive: '#ef4444',
};

const STATUS_LABELS: Record<string, string> = {
  active: 'Actif',
  prospect: 'Prospect',
  inactive: 'Inactif',
};

const ZONE_PALETTE = [
  '#0ea5e9', '#f59e0b', '#ec4899', '#f97316', '#14b8a6',
  '#84cc16', '#ef4444', '#6366f1', '#a16207', '#0891b2',
];

function makeIcon(color: string, isApprox = false) {
  const ring = isApprox ? 'border:2px dashed rgba(255,255,255,0.9)' : 'border:2.5px solid white';
  return L.divIcon({
    className: '',
    html: `<div style="position:relative;width:24px;height:24px">
      <div style="position:absolute;inset:0;border-radius:50%;background:${color};${ring};box-shadow:0 0 0 3px ${color}40,0 2px 6px rgba(0,0,0,0.35);opacity:${isApprox ? 0.75 : 1}"></div>
      <div style="position:absolute;inset:0;border-radius:50%;background:radial-gradient(circle at 35% 30%,rgba(255,255,255,0.45),transparent 60%)"></div>
    </div>`,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

// Approximate coordinates for common communes in Abidjan area
const COMMUNE_COORDS: Record<string, [number, number]> = {
  'COCODY': [5.3491, -4.0156],
  'Cocody': [5.3491, -4.0156],
  'BINGERVILLE': [5.3494, -3.8681],
  'Bingerville': [5.3494, -3.8681],
  'YOPOUGON': [5.3397, -4.0828],
  'ADJAME': [5.3397, -4.0276],
  'ABOBO': [5.4147, -4.0167],
  'TREICHVILLE': [5.2914, -4.0125],
  'KOUMASSI': [5.2986, -4.0358],
  'PORT-BOUET': [5.2653, -3.9842],
  'MARCORY': [5.2986, -4.0189],
  'PLATEAU': [5.3224, -4.0181],
  'ATTECOUBE': [5.3528, -4.0569],
  'AKOUEDO': [5.3520, -3.8800],
  'DAOUKRO': [6.9086, -3.4731],
  'GRAND BASSAM': [5.1997, -3.7336],
};

function getCommuneCoords(commune: string | null): [number, number] | null {
  if (!commune) return null;
  const key = commune.trim().toUpperCase();
  for (const [k, v] of Object.entries(COMMUNE_COORDS)) {
    if (k.toUpperCase() === key) return v;
  }
  return null;
}

// Deterministic offset based on client id hash, so markers don't stack at the exact same point
// Uses a spiral distribution so markers spread out in a wider area
function hashOffset(id: string): [number, number] {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  const angle = (h & 0x3ff) / 1024 * 2 * Math.PI;
  const radius = 0.003 + ((h >> 10) & 0x3ff) / 1024 * 0.025;
  return [Math.sin(angle) * radius, Math.cos(angle) * radius];
}

export default function ClientMap({ onNavigate }: Props) {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.Marker[]>([]);

  const [clients, setClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [loading, setLoading] = useState(true);
  const [colorMode, setColorMode] = useState<'status' | 'zone'>('zone');
  const [filterCommercial, setFilterCommercial] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [{ data: clientData }, { data: commData }] = await Promise.all([
      supabase.from('clients').select('*, commercials(name,zone)').order('name'),
      supabase.from('commercials').select('*').order('name'),
    ]);
    if (clientData) setClients(clientData as Client[]);
    if (commData) setCommercials(commData as Commercial[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Assign a stable color per zone/commercial
  const zoneColorMap = useRef<Map<string, string>>(new Map());
  const getZoneColor = (key: string) => {
    if (!zoneColorMap.current.has(key)) {
      zoneColorMap.current.set(key, ZONE_PALETTE[zoneColorMap.current.size % ZONE_PALETTE.length]);
    }
    return zoneColorMap.current.get(key)!;
  };

  const filteredClients = useMemo(() => clients.filter(c => {
    if (filterCommercial !== 'all' && c.commercial_id !== filterCommercial) return false;
    if (filterStatus !== 'all' && c.status !== filterStatus) return false;
    return true;
  }), [clients, filterCommercial, filterStatus]);

  const mappableClients = useMemo(() => filteredClients.map(c => {
    // Validate GPS coordinates are within reasonable range for Ivory Coast
    const hasValidGps = c.latitude != null && c.longitude != null
      && c.latitude >= 4 && c.latitude <= 8
      && c.longitude >= -9 && c.longitude <= -2;
    if (hasValidGps) {
      return { client: c, lat: c.latitude!, lng: c.longitude!, approx: false };
    }
    const communeCoords = getCommuneCoords(c.commune);
    if (communeCoords) {
      const [dLat, dLng] = hashOffset(c.id);
      return { client: c, lat: communeCoords[0] + dLat, lng: communeCoords[1] + dLng, approx: true };
    }
    return null;
  }).filter((x): x is { client: Client; lat: number; lng: number; approx: boolean } => x !== null), [filteredClients]);
  const unmappedCount = filteredClients.length - mappableClients.length;

  // Initialize map
  useEffect(() => {
    if (!mapRef.current || mapInstanceRef.current) return;
    const map = L.map(mapRef.current, {
      center: [5.35, -4.0],
      zoom: 10,
      zoomControl: true,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);
    mapInstanceRef.current = map;
    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, []);

  // Update markers when data/filters change
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];

    mappableClients.forEach(({ client, lat, lng, approx }) => {
      let color: string;
      if (colorMode === 'status') {
        color = STATUS_COLORS[client.status] ?? '#64748b';
      } else {
        const zone = (client.commercials as unknown as { zone?: string; name?: string } | null)?.zone
          || (client.commercials as unknown as { name?: string } | null)?.name
          || 'Sans zone';
        color = getZoneColor(zone);
      }

      const marker = L.marker([lat, lng], { icon: makeIcon(color, approx) });
      const statusLabel = STATUS_LABELS[client.status] ?? client.status;
      const commName = (client.commercials as unknown as { name?: string } | null)?.name ?? '';
      const commZone = (client.commercials as unknown as { zone?: string } | null)?.zone ?? '';

      marker.bindPopup(
        `<div style="min-width:180px;font-family:sans-serif">
          <p style="font-weight:600;font-size:14px;margin:0 0 4px">${client.name}</p>
          ${client.company ? `<p style="font-size:12px;color:#64748b;margin:0 0 2px">${client.company}</p>` : ''}
          ${client.address ? `<p style="font-size:12px;color:#64748b;margin:0 0 2px">📍 ${client.address}${client.commune ? `, ${client.commune}` : ''}</p>` : ''}
          ${client.phone ? `<p style="font-size:12px;color:#64748b;margin:0 0 2px">📞 ${client.phone}</p>` : ''}
          ${commName ? `<p style="font-size:12px;color:#64748b;margin:0 0 6px">👤 ${commName}${commZone ? ` — ${commZone}` : ''}</p>` : ''}
          <span style="display:inline-block;padding:2px 8px;border-radius:9999px;font-size:11px;font-weight:600;background:${STATUS_COLORS[client.status]}22;color:${STATUS_COLORS[client.status]}">${statusLabel}</span>
          ${approx ? '<p style="font-size:10px;color:#94a3b8;margin:4px 0 0;font-style:italic">Position approximative (commune)</p>' : ''}
        </div>`,
        { maxWidth: 260 }
      );

      marker.on('click', () => setSelectedClient(client));
      marker.addTo(map);
      markersRef.current.push(marker);
    });

    if (mappableClients.length > 0 && markersRef.current.length > 0) {
      const group = L.featureGroup(markersRef.current);
      const bounds = group.getBounds().pad(0.15);
      // Avoid zooming in too far when markers are concentrated in a small area
      const zoom = map.getBoundsZoom(bounds);
      if (zoom > 16) {
        map.setView(bounds.getCenter(), 14);
      } else {
        map.fitBounds(bounds);
      }
    }
  }, [mappableClients, colorMode, getZoneColor]);

  // Legend data
  const legendItems = colorMode === 'status'
    ? Object.entries(STATUS_LABELS).map(([k, v]) => ({ label: v, color: STATUS_COLORS[k] }))
    : (() => {
        const zones = new Map<string, string>();
        mappableClients.forEach(({ client: c }) => {
          const zone = (c.commercials as unknown as { zone?: string; name?: string } | null)?.zone
            || (c.commercials as unknown as { name?: string } | null)?.name
            || 'Sans zone';
          if (!zones.has(zone)) zones.set(zone, getZoneColor(zone));
        });
        return Array.from(zones.entries()).map(([label, color]) => ({ label, color }));
      })();

  return (
    <div className="animate-fade-in flex flex-col h-full" style={{ minHeight: 'calc(100vh - 120px)' }}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Carte des clients</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {mappableClients.length} client{mappableClients.length !== 1 ? 's' : ''} sur la carte
            {unmappedCount > 0 && <span className="text-amber-500"> · {unmappedCount} sans commune ni coordonnees</span>}
            {filteredClients.length > 0 && filteredClients.length === mappableClients.length && (
              <span className="text-slate-400"> · sur {filteredClients.length} au total</span>
            )}
          </p>
        </div>
        <button
          onClick={() => onNavigate('clients')}
          className="inline-flex items-center gap-2 border border-slate-200 hover:border-slate-300 bg-white text-slate-700 font-medium px-4 py-2.5 rounded-xl transition-colors text-sm"
        >
          <Users className="w-4 h-4" />
          Vue liste
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-3 mb-4">
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <Filter className="w-3.5 h-3.5 text-slate-400" />
          <select
            value={filterCommercial}
            onChange={e => setFilterCommercial(e.target.value)}
            className="text-sm text-slate-700 bg-transparent focus:outline-none pr-1"
          >
            <option value="all">Tous les commerciaux</option>
            {commercials.map(c => (
              <option key={c.id} value={c.id}>{c.name}{c.zone ? ` (${c.zone})` : ''}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl px-3 py-2">
          <select
            value={filterStatus}
            onChange={e => setFilterStatus(e.target.value)}
            className="text-sm text-slate-700 bg-transparent focus:outline-none pr-1"
          >
            <option value="all">Tous les statuts</option>
            <option value="active">Actifs</option>
            <option value="prospect">Prospects</option>
            <option value="inactive">Inactifs</option>
          </select>
        </div>
        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
          <button
            onClick={() => setColorMode('zone')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${colorMode === 'zone' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Par zone
          </button>
          <button
            onClick={() => setColorMode('status')}
            className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors ${colorMode === 'status' ? 'bg-primary-600 text-white' : 'text-slate-600 hover:bg-slate-50'}`}
          >
            Par statut
          </button>
        </div>
      </div>

      <div className="flex gap-4 flex-1">
        {/* Map */}
        <div className="flex-1 relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm" style={{ minHeight: 500 }}>
          {loading && (
            <div className="absolute inset-0 bg-white/80 z-[1000] flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
            </div>
          )}
          <div ref={mapRef} className="w-full h-full" style={{ minHeight: 500 }} />

          {/* Legend */}
          {legendItems.length > 0 && (
            <div className="absolute bottom-4 left-4 bg-white rounded-xl border border-slate-200 shadow-md p-3 z-[999] max-w-[180px]">
              <p className="text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wide">
                {colorMode === 'zone' ? 'Zones' : 'Statuts'}
              </p>
              <div className="space-y-1.5">
                {legendItems.map(item => (
                  <div key={item.label} className="flex items-center gap-2">
                    <div className="w-3 h-3 rounded-full flex-shrink-0 border border-white shadow-sm" style={{ background: item.color }} />
                    <span className="text-xs text-slate-600 truncate">{item.label}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Client detail panel */}
        {selectedClient && (
          <div className="w-72 flex-shrink-0 bg-white border border-slate-200 rounded-2xl shadow-sm p-5 self-start">
            <div className="flex items-start justify-between mb-4">
              <div className="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center text-primary-700 font-semibold text-sm flex-shrink-0">
                {selectedClient.name.charAt(0).toUpperCase()}
              </div>
              <button onClick={() => setSelectedClient(null)} className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors">
                <X className="w-4 h-4" />
              </button>
            </div>
            <h3 className="font-bold text-slate-800 text-base mb-1">{selectedClient.name}</h3>
            <span className={`inline-block px-2 py-0.5 rounded-full text-xs font-medium mb-3 ${
              selectedClient.status === 'active' ? 'bg-green-100 text-green-700' :
              selectedClient.status === 'prospect' ? 'bg-amber-100 text-amber-700' :
              'bg-red-100 text-red-700'
            }`}>
              {STATUS_LABELS[selectedClient.status]}
            </span>
            <div className="space-y-2 text-sm text-slate-600">
              {selectedClient.company && (
                <div className="flex items-center gap-2"><Building2 className="w-4 h-4 text-slate-400 flex-shrink-0" />{selectedClient.company}</div>
              )}
              {selectedClient.phone && (
                <div className="flex items-center gap-2"><Phone className="w-4 h-4 text-slate-400 flex-shrink-0" />{selectedClient.phone}</div>
              )}
              {(selectedClient.address || selectedClient.commune) && (
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-slate-400 flex-shrink-0 mt-0.5" />
                  <span>{[selectedClient.address, selectedClient.commune].filter(Boolean).join(', ')}</span>
                </div>
              )}
              {(selectedClient.commercials as unknown as { name?: string; zone?: string } | null)?.name && (
                <div className="flex items-center gap-2 pt-1 border-t border-slate-100">
                  <Users className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  <div>
                    <p className="font-medium text-slate-700">{(selectedClient.commercials as unknown as { name: string }).name}</p>
                    {(selectedClient.commercials as unknown as { zone?: string }).zone && (
                      <p className="text-xs text-slate-400">{(selectedClient.commercials as unknown as { zone: string }).zone}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button
              onClick={() => onNavigate('client-detail', { id: selectedClient.id })}
              className="mt-4 w-full flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white text-sm font-medium py-2.5 rounded-xl transition-colors"
            >
              <Eye className="w-4 h-4" />
              Voir la fiche
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
