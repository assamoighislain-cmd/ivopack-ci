import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { useErp } from '../context/ErpContext';
import { Client } from '../types';
import { INPUT_CLS, PageHeader } from '../components/UiPrimitives';

const STATUS_COLORS: Record<Client['status'], string> = {
  active: '#16a34a',
  prospect: '#0284c7',
  inactive: '#64748b',
};

export function ClientMapPage() {
  const { clients, livreurs } = useErp();
  const mapRef = useRef<HTMLDivElement | null>(null);
  const leafletMapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);

  const [statusFilter, setStatusFilter] = useState<'all' | Client['status']>('all');
  const [communeFilter, setCommuneFilter] = useState('all');
  const [showLivreurs, setShowLivreurs] = useState(true);

  const communes = useMemo(
    () => Array.from(new Set(clients.map((c) => c.commune).filter(Boolean) as string[])).sort(),
    [clients]
  );

  const mappedClients = useMemo(
    () =>
      clients.filter((c) => {
        if (typeof c.latitude !== 'number' || typeof c.longitude !== 'number') return false;
        if (statusFilter !== 'all' && c.status !== statusFilter) return false;
        if (communeFilter !== 'all' && c.commune !== communeFilter) return false;
        return true;
      }),
    [clients, statusFilter, communeFilter]
  );

  useEffect(() => {
    if (!mapRef.current || leafletMapRef.current) return;
    const map = L.map(mapRef.current, { center: [5.335, -4.01], zoom: 12 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);
    layerGroupRef.current = L.layerGroup().addTo(map);
    leafletMapRef.current = map;

    return () => {
      map.remove();
      leafletMapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const group = layerGroupRef.current;
    if (!group) return;
    group.clearLayers();

    mappedClients.forEach((client) => {
      if (client.latitude === undefined || client.longitude === undefined) return;
      const color = STATUS_COLORS[client.status];
      const marker = L.circleMarker([client.latitude, client.longitude], {
        radius: 8,
        fillColor: color,
        color: '#ffffff',
        weight: 2,
        opacity: 1,
        fillOpacity: 0.92,
      });
      marker.bindPopup(
        `<div style="min-width:190px;font-family:DM Sans,sans-serif">
          <div style="font-weight:700;color:#0f172a;font-size:13px">${client.name}</div>
          <div style="color:#475569;font-size:12px;margin-top:2px">${client.commune || 'Abidjan'} · ${client.address || ''}</div>
          <div style="color:#0284c7;font-size:11px;margin-top:4px">${client.productsSold || ''}</div>
          <div style="color:#64748b;font-size:11px;margin-top:4px">Tél : ${client.phone || '—'} · Commercial : ${client.commercialName || '—'}</div>
        </div>`
      );
      marker.addTo(group);
    });

    if (showLivreurs) {
      livreurs.forEach((liv) => {
        if (typeof liv.latitude !== 'number' || typeof liv.longitude !== 'number') return;
        const marker = L.circleMarker([liv.latitude, liv.longitude], {
          radius: 9,
          fillColor: '#f59e0b',
          color: '#0f172a',
          weight: 2,
          opacity: 1,
          fillOpacity: 0.95,
        });
        marker.bindPopup(
          `<div style="min-width:170px;font-family:DM Sans,sans-serif">
            <div style="font-weight:700;color:#0f172a;font-size:13px">Livreur : ${liv.name}</div>
            <div style="color:#475569;font-size:12px;margin-top:2px">${liv.vehicle || ''}</div>
            <div style="color:#64748b;font-size:11px;margin-top:2px">Zone : ${liv.zone} · ${liv.phone || ''}</div>
          </div>`
        );
        marker.addTo(group);
      });
    }
  }, [mappedClients, livreurs, showLivreurs]);

  return (
    <div>
      <PageHeader
        title="Carte clients Abidjan"
        subtitle={`${mappedClients.length} clients géolocalisés · ${livreurs.filter((l) => l.active).length} livreurs actifs`}
      />

      <div className="bg-white border border-slate-200 rounded-xl p-4 mb-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | Client['status'])}
            className={`${INPUT_CLS} w-auto`}
          >
            <option value="all">Tous les statuts</option>
            <option value="active">Actifs</option>
            <option value="prospect">Prospects</option>
            <option value="inactive">Inactifs</option>
          </select>

          <select
            value={communeFilter}
            onChange={(e) => setCommuneFilter(e.target.value)}
            className={`${INPUT_CLS} w-auto`}
          >
            <option value="all">Toutes les communes</option>
            {communes.map((com) => (
              <option key={com} value={com}>
                {com}
              </option>
            ))}
          </select>

          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showLivreurs}
              onChange={(e) => setShowLivreurs(e.target.checked)}
              className="rounded border-slate-300 text-sky-600"
            />
            Afficher les livreurs
          </label>
        </div>

        <div className="flex items-center gap-4 text-xs text-slate-600">
          <span>Vert : Client actif</span>
          <span>·</span>
          <span>Bleu : Prospect</span>
          <span>·</span>
          <span>Gris : Inactif</span>
          <span>·</span>
          <span>Ambre : Livreur</span>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div ref={mapRef} className="w-full h-[540px]" />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col max-h-[540px]">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Points sur la carte ({mappedClients.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-100 overflow-y-auto flex-1">
            {mappedClients.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  if (leafletMapRef.current && c.latitude !== undefined && c.longitude !== undefined) {
                    leafletMapRef.current.setView([c.latitude, c.longitude], 15, { animate: true });
                  }
                }}
                className="w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <p className="text-sm font-medium text-slate-900">{c.name}</p>
                <p className="text-xs text-slate-500 mt-0.5">
                  {c.commune || 'Abidjan'} · {c.commercialName || 'Non assigné'}
                </p>
              </button>
            ))}
            {mappedClients.length === 0 && (
              <p className="p-6 text-sm text-slate-500 text-center">Aucun client avec coordonnées GPS.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
