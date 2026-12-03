import { useEffect, useRef, useState, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Order, OrderItem } from '../lib/types';
import {
  Truck, MapPin, Phone, Package, CheckCircle, Clock, ClipboardCheck,
  AlertCircle, Navigation, X, ExternalLink, Crosshair, Locate, Radio, Edit3, Check, RotateCcw,
} from 'lucide-react';

type StatusFilter = 'all' | 'confirmed' | 'collected' | 'delivering' | 'delivered';

const STATUS_LABELS: Record<string, { label: string; color: string; bg: string }> = {
  confirmed:  { label: 'A collecter', color: 'text-blue-700',   bg: 'bg-blue-100' },
  collected:  { label: 'Collectee',   color: 'text-indigo-700',  bg: 'bg-indigo-100' },
  delivering: { label: 'En cours',    color: 'text-amber-700',  bg: 'bg-amber-100' },
  delivered:  { label: 'Livree',      color: 'text-green-700',  bg: 'bg-green-100' },
  pending:    { label: 'En attente',  color: 'text-slate-600',  bg: 'bg-slate-100' },
  cancelled:  { label: 'Annulee',     color: 'text-red-600',    bg: 'bg-red-100' },
};

function haversineDistance(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => d * (Math.PI / 180);
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function LivreurOrders() {
  const { myLivreurId } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('confirmed');
  const [marking, setMarking] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [mapOrder, setMapOrder] = useState<Order | null>(null);

  const fetchOrders = useCallback(async () => {
    if (!myLivreurId) { setOrders([]); setLoading(false); return; }
    setLoading(true);
    const { data } = await supabase
      .from('orders')
      .select(`
        id, client_id, livreur_id, status, total, notes, created_at, updated_at,
        clients(name, address, commune, phone, whatsapp, latitude, longitude),
        order_items(id, product_name, volume, quantity, unit_price, subtotal, products(category))
      `)
      .eq('livreur_id', myLivreurId)
      .order('created_at', { ascending: false });
    setOrders((data ?? []) as unknown as Order[]);
    setLoading(false);
  }, [myLivreurId]);

  const [tracking, setTracking] = useState(false);
  const lastUploadRef = useRef(0);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  // GPS tracking — sends position to livreur_locations every 30s
  useEffect(() => {
    if (!myLivreurId || !navigator.geolocation) return;
    const watchId = navigator.geolocation.watchPosition(
      pos => {
        setTracking(true);
        const now = Date.now();
        if (now - lastUploadRef.current < 30_000) return;
        lastUploadRef.current = now;
        supabase.from('livreur_locations').upsert({
          livreur_id: myLivreurId,
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy ?? null,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'livreur_id' });
      },
      () => setTracking(false),
      { enableHighAccuracy: true }
    );
    return () => { navigator.geolocation.clearWatch(watchId); setTracking(false); };
  }, [myLivreurId]);

  const markDelivered = async (orderId: string) => {
    setMarking(orderId);
    setError(null);
    const { error: err } = await supabase
      .from('orders')
      .update({ status: 'delivered', updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (err) {
      setError(err.message);
    } else {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'delivered' } : o));
    }
    setMarking(null);
  };

  const markCollected = async (orderId: string) => {
    setMarking(orderId);
    setError(null);
    const { error: err } = await supabase
      .from('orders')
      .update({ status: 'collected', updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (err) {
      setError(err.message);
    } else {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'collected' } : o));
    }
    setMarking(null);
  };

  const markDelivering = async (orderId: string) => {
    setMarking(orderId);
    setError(null);
    const { error: err } = await supabase
      .from('orders')
      .update({ status: 'delivering', updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (err) {
      setError(err.message);
    } else {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'delivering' } : o));
    }
    setMarking(null);
  };

  const revertToConfirmed = async (orderId: string) => {
    setMarking(orderId);
    setError(null);
    const { error: err } = await supabase
      .from('orders')
      .update({ status: 'confirmed', updated_at: new Date().toISOString() })
      .eq('id', orderId);
    if (err) {
      setError(err.message);
    } else {
      setOrders(prev => prev.map(o => o.id === orderId ? { ...o, status: 'confirmed' } : o));
    }
    setMarking(null);
  };

  const filtered = statusFilter === 'all'
    ? orders
    : orders.filter(o => o.status === statusFilter);

  const pendingCount = orders.filter(o => o.status === 'confirmed' || o.status === 'collected' || o.status === 'delivering').length;
  const deliveredCount = orders.filter(o => o.status === 'delivered').length;

  if (!myLivreurId) {
    return (
      <div className="animate-fade-in flex flex-col items-center justify-center py-20 text-center px-4">
        <div className="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-4">
          <AlertCircle className="w-8 h-8 text-amber-600" />
        </div>
        <h2 className="text-lg font-semibold text-slate-800 mb-2">Compte non associe</h2>
        <p className="text-slate-500 text-sm max-w-sm">
          Votre compte n'est pas encore lie a un livreur. Contactez l'administrateur pour associer votre compte.
        </p>
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
          <Truck className="w-6 h-6 text-blue-600" />
          Mes livraisons
        </h1>
        <div className="flex items-center gap-3 mt-1">
          <p className="text-slate-500 text-sm">
            {pendingCount} en cours &nbsp;·&nbsp;
            <span className="text-green-600">{deliveredCount} livree{deliveredCount > 1 ? 's' : ''}</span>
          </p>
          {myLivreurId && (
            <span className={`flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
              tracking ? 'bg-green-100 text-green-700' : 'bg-slate-100 text-slate-400'
            }`}>
              <Radio className="w-3 h-3" />
              {tracking ? 'GPS actif' : 'GPS inactif'}
            </span>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Status filter tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit overflow-x-auto">
        {([
          { key: 'all',       label: 'Toutes' },
          { key: 'confirmed', label: 'A collecter' },
          { key: 'collected', label: 'Collectees' },
          { key: 'delivering',label: 'En cours' },
          { key: 'delivered', label: 'Livrees' },
        ] as { key: StatusFilter; label: string }[]).map(({ key, label }) => (
          <button
            key={key}
            onClick={() => setStatusFilter(key)}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${statusFilter === key ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
          >
            {label}
            {key !== 'all' && (
              <span className="ml-1.5 text-xs">
                {key === 'confirmed' && orders.filter(o => o.status === 'confirmed').length > 0 && (
                  <span className="bg-blue-500 text-white rounded-full px-1.5 py-0.5">
                    {orders.filter(o => o.status === 'confirmed').length}
                  </span>
                )}
                {key === 'collected' && orders.filter(o => o.status === 'collected').length > 0 && (
                  <span className="bg-indigo-500 text-white rounded-full px-1.5 py-0.5">
                    {orders.filter(o => o.status === 'collected').length}
                  </span>
                )}
                {key === 'delivering' && orders.filter(o => o.status === 'delivering').length > 0 && (
                  <span className="bg-amber-500 text-white rounded-full px-1.5 py-0.5">
                    {orders.filter(o => o.status === 'delivering').length}
                  </span>
                )}
              </span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-blue-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucune commande</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Client</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Telephone</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Adresse</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Date</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Montant</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Statut</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(order => {
                  const st = STATUS_LABELS[order.status] ?? STATUS_LABELS.pending;
                  const isMarking = marking === order.id;
                  const clientLat = (order.clients as any)?.latitude as number | null;
                  const clientLng = (order.clients as any)?.longitude as number | null;
                  const hasCoords = clientLat != null && clientLng != null;
                  const phone = order.clients?.whatsapp || order.clients?.phone || '';
                  const address = [order.clients?.address, order.clients?.commune].filter(Boolean).join(', ');

                  return (
                    <tr
                      key={order.id}
                      className={`border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors ${
                        order.status === 'delivered' ? 'opacity-70' : ''
                      }`}
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2">
                          <Package className="w-4 h-4 text-slate-400 flex-shrink-0" />
                          <span className="text-sm font-semibold text-slate-800">{order.clients?.name ?? '—'}</span>
                        </div>
                        {order.order_items && order.order_items.length > 0 && (() => {
                          const cat = (i: OrderItem) => ((i as unknown as { products?: { category?: string } | null }).products?.category);
                          const productItems = order.order_items.filter(i => cat(i) !== 'autre');
                          const fermetureItems = order.order_items.filter(i => cat(i) === 'autre');
                          return (
                            <div className="text-xs text-slate-400 mt-1 ml-6 space-y-0.5">
                              {productItems.length > 0 && (
                                <p>{productItems.map(i => `${i.product_name} x${i.quantity}`).join(' · ')}</p>
                              )}
                              {fermetureItems.length > 0 && (
                                <p className="text-amber-600">
                                  Fermetures : {fermetureItems.map(i => `${i.product_name} x${i.quantity}`).join(' · ')}
                                </p>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-4 py-3">
                        {phone ? (
                          <a
                            href={`tel:${phone}`}
                            className="text-sm text-blue-600 hover:text-blue-800 flex items-center gap-1.5"
                          >
                            <Phone className="w-3.5 h-3.5 flex-shrink-0" />
                            {phone}
                          </a>
                        ) : (
                          <span className="text-sm text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {address ? (
                          <span className="text-sm text-slate-600 flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0 mt-0.5" />
                            {address}
                          </span>
                        ) : (
                          <span className="text-sm text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {new Date(order.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-sm font-bold text-slate-700">
                          {order.total.toLocaleString('fr-FR')} FCFA
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => setMapOrder(order)}
                            className={`flex items-center gap-1 text-xs font-medium px-2.5 py-1.5 rounded-lg transition-colors ${
                              hasCoords
                                ? 'bg-blue-600 hover:bg-blue-700 text-white'
                                : 'bg-slate-100 hover:bg-slate-200 text-slate-500'
                            }`}
                            title={hasCoords ? 'Voir sur la carte' : 'Coordonnees client non renseignees'}
                          >
                            <Navigation className="w-3 h-3" />
                          </button>

                          {order.status === 'confirmed' && (
                            <button
                              onClick={() => markCollected(order.id)}
                              disabled={isMarking}
                              className="flex items-center gap-1 text-xs font-medium bg-indigo-600 hover:bg-indigo-700 text-white px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                              title="Commande collectee"
                            >
                              {isMarking
                                ? <div className="w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin" />
                                : <ClipboardCheck className="w-3 h-3" />
                              }
                            </button>
                          )}
                          {order.status === 'collected' && (
                            <button
                              onClick={() => markDelivering(order.id)}
                              disabled={isMarking}
                              className="flex items-center gap-1 text-xs font-medium bg-amber-100 hover:bg-amber-200 text-amber-800 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                              title="En route"
                            >
                              <Truck className="w-3 h-3" />
                            </button>
                          )}
                          {(order.status === 'collected' || order.status === 'delivering') && (
                            <button
                              onClick={() => markDelivered(order.id)}
                              disabled={isMarking}
                              className="flex items-center gap-1 text-xs font-medium bg-green-600 hover:bg-green-700 text-white px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                              title="Commande livree"
                            >
                              {isMarking
                                ? <div className="w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin" />
                                : <CheckCircle className="w-3 h-3" />
                              }
                            </button>
                          )}
                          {order.status === 'delivered' && (
                            <button
                              onClick={() => revertToConfirmed(order.id)}
                              disabled={isMarking}
                              className="flex items-center gap-1 text-xs font-medium bg-slate-100 hover:bg-slate-200 text-slate-600 px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50"
                              title="Remettre en collecte"
                            >
                              {isMarking
                                ? <div className="w-3 h-3 border border-slate-400 border-t-slate-600 rounded-full animate-spin" />
                                : <RotateCcw className="w-3 h-3" />
                              }
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {mapOrder && (
        <DeliveryMapModal
          order={mapOrder}
          onClose={() => setMapOrder(null)}
          onGpsUpdated={(clientId, lat, lng) => {
            setOrders(prev => prev.map(o =>
              o.client_id === clientId
                ? { ...o, clients: { ...(o.clients as object), latitude: lat, longitude: lng } as typeof o.clients }
                : o
            ));
            setMapOrder(prev => prev
              ? { ...prev, clients: { ...(prev.clients as object), latitude: lat, longitude: lng } as typeof prev.clients }
              : null
            );
          }}
        />
      )}
    </div>
  );
}

// ─── Delivery Map Modal ───────────────────────────────────────────────────────

function makeClientIcon(color = '#ef4444') {
  return L.divIcon({
    className: '',
    html: `<div style="width:28px;height:28px;background:${color};border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:2px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.35)"></div>`,
    iconSize: [28, 28], iconAnchor: [14, 28], popupAnchor: [0, -30],
  });
}

function DeliveryMapModal({
  order, onClose, onGpsUpdated,
}: {
  order: Order;
  onClose: () => void;
  onGpsUpdated?: (clientId: string, lat: number, lng: number) => void;
}) {
  const mapContainerRef   = useRef<HTMLDivElement>(null);
  const mapInstanceRef    = useRef<L.Map | null>(null);
  const myMarkerRef       = useRef<L.Marker | null>(null);
  const polylineRef       = useRef<L.Polyline | null>(null);
  const clientMarkerRef   = useRef<L.Marker | null>(null);
  const pendingMarkerRef  = useRef<L.Marker | null>(null);

  const [myPos,     setMyPos]     = useState<{ lat: number; lng: number } | null>(null);
  const [geoError,  setGeoError]  = useState<string | null>(null);
  const [locating,  setLocating]  = useState(true);
  const [distance,  setDistance]  = useState<number | null>(null);

  // Local copy of client GPS (can be updated by this modal)
  const [clientPos, setClientPos] = useState<{ lat: number; lng: number } | null>(() => {
    const lat = (order.clients as any)?.latitude as number | null;
    const lng = (order.clients as any)?.longitude as number | null;
    return lat != null && lng != null ? { lat, lng } : null;
  });

  // GPS edit state
  const [editingGps,   setEditingGps]   = useState(false);
  const [pendingPos,   setPendingPos]   = useState<{ lat: number; lng: number } | null>(null);
  const [saving,       setSaving]       = useState(false);
  const [saveError,    setSaveError]    = useState<string | null>(null);
  const [saveSuccess,  setSaveSuccess]  = useState(false);

  // Geolocation
  const requestLocation = useCallback(() => {
    setLocating(true); setGeoError(null);
    if (!navigator.geolocation) {
      setGeoError("Géolocalisation non supportée."); setLocating(false); return;
    }
    const onLowErr = () => { setGeoError("Impossible d'obtenir votre position."); setLocating(false); };

    const onHighErr = () => {
      navigator.geolocation.getCurrentPosition(
        pos => { setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
        onLowErr,
        { enableHighAccuracy: false, timeout: 20000, maximumAge: 300000 }
      );
    };

    navigator.geolocation.getCurrentPosition(
      pos => { setMyPos({ lat: pos.coords.latitude, lng: pos.coords.longitude }); setLocating(false); },
      onHighErr,
      { enableHighAccuracy: true, timeout: 30000, maximumAge: 60000 }
    );
  }, []);
  useEffect(() => { requestLocation(); }, [requestLocation]);

  // Initialize map
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;
    const center: [number, number] = clientPos ? [clientPos.lat, clientPos.lng] : [5.35, -4.0];
    const map = L.map(mapContainerRef.current, { center, zoom: clientPos ? 14 : 10 });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '&copy; OpenStreetMap', maxZoom: 19 }).addTo(map);
    mapInstanceRef.current = map;
    return () => { map.remove(); mapInstanceRef.current = null; };
  }, []);

  // Client marker — synced to clientPos
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!clientPos) {
      clientMarkerRef.current?.remove(); clientMarkerRef.current = null; return;
    }
    if (clientMarkerRef.current) {
      clientMarkerRef.current.setLatLng([clientPos.lat, clientPos.lng]);
    } else {
      clientMarkerRef.current = L.marker([clientPos.lat, clientPos.lng], { icon: makeClientIcon() })
        .addTo(map)
        .bindPopup(
          `<div style="font-size:13px;font-weight:600">${order.clients?.name ?? 'Client'}</div>` +
          (order.clients?.address ? `<div style="font-size:12px;color:#64748b;margin-top:2px">${order.clients.address}</div>` : '')
        );
    }
  }, [clientPos]);

  // My position marker + distance line
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!myPos || !map) return;
    myMarkerRef.current?.remove(); myMarkerRef.current = null;
    polylineRef.current?.remove(); polylineRef.current = null;

    myMarkerRef.current = L.marker([myPos.lat, myPos.lng], {
      icon: L.divIcon({
        className: '',
        html: `<div style="width:18px;height:18px;background:#2563eb;border-radius:50%;border:3px solid white;box-shadow:0 0 0 4px rgba(37,99,235,0.25)"></div>`,
        iconSize: [18, 18], iconAnchor: [9, 9], popupAnchor: [0, -12],
      }),
    }).addTo(map).bindPopup('<div style="font-size:13px;font-weight:600">Vous</div>');

    if (clientPos) {
      polylineRef.current = L.polyline(
        [[myPos.lat, myPos.lng], [clientPos.lat, clientPos.lng]],
        { color: '#2563eb', dashArray: '10 7', weight: 2.5, opacity: 0.7 }
      ).addTo(map);
      map.fitBounds([[myPos.lat, myPos.lng], [clientPos.lat, clientPos.lng]], { padding: [50, 50], maxZoom: 16 });
      setDistance(haversineDistance(myPos.lat, myPos.lng, clientPos.lat, clientPos.lng));
    } else {
      map.setView([myPos.lat, myPos.lng], 15);
    }
  }, [myPos]);

  // Map click handler for GPS edit mode
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!editingGps) {
      try { map.getContainer().style.cursor = ''; } catch (_) { /* ignore */ }
      return;
    }
    map.getContainer().style.cursor = 'crosshair';
    const onClick = (e: L.LeafletMouseEvent) => {
      setPendingPos({ lat: e.latlng.lat, lng: e.latlng.lng });
    };
    map.on('click', onClick);
    return () => {
      map.off('click', onClick);
      try { map.getContainer().style.cursor = ''; } catch (_) { /* ignore */ }
    };
  }, [editingGps]);

  // Pending marker (orange, no drag — just tap to reposition)
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (!pendingPos) {
      pendingMarkerRef.current?.remove(); pendingMarkerRef.current = null; return;
    }
    const icon = L.divIcon({
      className: '',
      html: `<div style="width:32px;height:32px;background:#f59e0b;border-radius:50% 50% 50% 0;transform:rotate(-45deg);border:3px solid white;box-shadow:0 3px 8px rgba(0,0,0,0.4)"></div>`,
      iconSize: [32, 32], iconAnchor: [16, 32],
    });
    if (pendingMarkerRef.current) {
      pendingMarkerRef.current.setLatLng([pendingPos.lat, pendingPos.lng]);
    } else {
      pendingMarkerRef.current = L.marker([pendingPos.lat, pendingPos.lng], { icon }).addTo(map);
    }
    map.panTo([pendingPos.lat, pendingPos.lng]);
  }, [pendingPos]);

  // --- Actions ---

  const startEdit = () => {
    setSaveError(null); setSaveSuccess(false);
    setEditingGps(true);
    // If client has coords, pre-center map there
    if (clientPos) mapInstanceRef.current?.setView([clientPos.lat, clientPos.lng], 16);
    else if (myPos) mapInstanceRef.current?.setView([myPos.lat, myPos.lng], 16);
  };

  const cancelEdit = () => {
    setEditingGps(false);
    setPendingPos(null);
    pendingMarkerRef.current?.remove(); pendingMarkerRef.current = null;
  };

  const useCurrentGps = () => {
    if (!myPos) return;
    setPendingPos({ ...myPos });
  };

  const saveGps = async () => {
    if (!pendingPos) return;
    setSaving(true); setSaveError(null);
    const { error } = await supabase.rpc('set_client_gps', {
      p_client_id: order.client_id,
      p_lat: pendingPos.lat,
      p_lng: pendingPos.lng,
    });
    if (error) {
      setSaveError(error.message);
    } else {
      setClientPos({ ...pendingPos });
      setSaveSuccess(true);
      onGpsUpdated?.(order.client_id, pendingPos.lat, pendingPos.lng);
      setEditingGps(false);
      setPendingPos(null);
      pendingMarkerRef.current?.remove(); pendingMarkerRef.current = null;
      setTimeout(() => setSaveSuccess(false), 3000);
    }
    setSaving(false);
  };

  const googleMapsUrl = myPos && clientPos
    ? `https://www.google.com/maps/dir/?api=1&origin=${myPos.lat},${myPos.lng}&destination=${clientPos.lat},${clientPos.lng}&travelmode=driving`
    : clientPos
      ? `https://www.google.com/maps/search/?api=1&query=${clientPos.lat},${clientPos.lng}`
      : null;
  const wazeUrl = clientPos
    ? `https://waze.com/ul?ll=${clientPos.lat},${clientPos.lng}&navigate=yes`
    : null;

  return (
    <div className="fixed inset-0 bg-black/50 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={onClose}>
      <div className="bg-white w-full sm:rounded-2xl sm:max-w-lg overflow-hidden shadow-2xl flex flex-col max-h-[95vh]" onClick={e => e.stopPropagation()}>

        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 flex-shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 bg-blue-100 rounded-xl flex items-center justify-center">
              <Navigation className="w-4 h-4 text-blue-600" />
            </div>
            <div>
              <h3 className="font-semibold text-slate-800 text-sm">{order.clients?.name ?? 'Client'}</h3>
              <p className="text-xs text-slate-400">{order.clients?.address ?? order.clients?.commune ?? 'Adresse non renseignée'}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Map */}
        <div className="relative flex-shrink-0">
          <div ref={mapContainerRef} style={{ height: '280px', width: '100%' }} />

          {/* No coords overlay (only when not in edit mode) */}
          {!clientPos && !editingGps && (
            <div className="absolute inset-0 bg-slate-50/95 flex flex-col items-center justify-center gap-2 text-center px-6">
              <MapPin className="w-10 h-10 text-slate-300" />
              <p className="text-sm font-medium text-slate-600">Position GPS non définie</p>
              <p className="text-xs text-slate-400">Appuyez sur "Définir la position" pour la placer sur la carte.</p>
            </div>
          )}

          {/* Edit mode instruction overlay */}
          {editingGps && !pendingPos && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 bg-amber-500 text-white text-xs font-semibold px-4 py-2 rounded-full shadow-lg z-[1000] flex items-center gap-2 whitespace-nowrap">
              <MapPin className="w-3.5 h-3.5" />
              Appuyez sur la carte pour placer la position
            </div>
          )}

          {/* Pending confirm/cancel bar */}
          {editingGps && pendingPos && (
            <div className="absolute bottom-3 inset-x-3 bg-white rounded-xl shadow-lg border border-amber-200 px-3 py-2.5 z-[1000] flex items-center gap-2">
              <div className="w-3 h-3 rounded-full bg-amber-400 flex-shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-xs font-semibold text-slate-700">Nouvelle position sélectionnée</p>
                <p className="text-xs text-slate-400 truncate">{pendingPos.lat.toFixed(6)}, {pendingPos.lng.toFixed(6)}</p>
              </div>
              <div className="flex gap-1.5 flex-shrink-0">
                <button onClick={cancelEdit} className="px-2.5 py-1.5 text-xs bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors">
                  Annuler
                </button>
                <button
                  onClick={saveGps}
                  disabled={saving}
                  className="px-2.5 py-1.5 text-xs bg-amber-500 hover:bg-amber-600 text-white rounded-lg transition-colors disabled:opacity-60 flex items-center gap-1"
                >
                  {saving ? <div className="w-3 h-3 border border-white/40 border-t-white rounded-full animate-spin" /> : <Check className="w-3 h-3" />}
                  Confirmer
                </button>
              </div>
            </div>
          )}

          {/* Locating indicator */}
          {locating && !editingGps && (
            <div className="absolute bottom-3 left-1/2 -translate-x-1/2 bg-white/90 backdrop-blur-sm px-3 py-1.5 rounded-full shadow text-xs text-slate-600 flex items-center gap-1.5">
              <Locate className="w-3.5 h-3.5 text-blue-500 animate-pulse" />
              Localisation en cours...
            </div>
          )}
        </div>

        {/* Info / Distance bar */}
        {!editingGps && (
          <div className="px-5 py-3 bg-slate-50 border-t border-slate-100 flex-shrink-0">
            {saveSuccess && (
              <p className="text-xs text-green-700 flex items-center gap-1.5 font-medium">
                <CheckCircle className="w-3.5 h-3.5" />
                Position GPS enregistrée avec succès
              </p>
            )}
            {geoError && !saveSuccess && (
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
                <div className="flex-1">
                  <p className="text-xs text-slate-600">{geoError}</p>
                  <button onClick={requestLocation} className="text-xs text-blue-600 hover:text-blue-800 font-medium mt-0.5">Réessayer</button>
                </div>
              </div>
            )}
            {!geoError && !saveSuccess && distance != null && (
              <div className="flex items-center gap-3">
                <Crosshair className="w-4 h-4 text-blue-600 flex-shrink-0" />
                <div>
                  <p className="text-xs text-slate-400">Distance à vol d'oiseau</p>
                  <p className="text-base font-bold text-slate-800">
                    {distance < 1 ? `${Math.round(distance * 1000)} m` : `${distance.toFixed(1)} km`}
                  </p>
                </div>
              </div>
            )}
            {!geoError && !saveSuccess && distance == null && clientPos && !locating && (
              <p className="text-xs text-slate-400 flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5" />
                Position client affichée — activez la localisation pour voir la distance
              </p>
            )}
          </div>
        )}

        {/* Edit mode controls */}
        {editingGps && (
          <div className="px-5 py-3 bg-amber-50 border-t border-amber-200 flex-shrink-0 space-y-2">
            <p className="text-xs font-semibold text-amber-800 flex items-center gap-1.5">
              <Edit3 className="w-3.5 h-3.5" />
              Mode édition — définissez la position du client
            </p>
            {myPos && (
              <button
                onClick={useCurrentGps}
                className="w-full flex items-center gap-2 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white px-3 py-2 rounded-xl transition-colors"
              >
                <Locate className="w-3.5 h-3.5" />
                Utiliser ma position GPS actuelle
              </button>
            )}
            {saveError && (
              <p className="text-xs text-red-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" />{saveError}
              </p>
            )}
            <button onClick={cancelEdit} className="w-full text-xs text-amber-700 hover:text-amber-900 py-1 transition-colors">
              Annuler l'édition
            </button>
          </div>
        )}

        {/* Bottom actions */}
        {!editingGps && (
          <div className="px-5 py-4 flex flex-col gap-2.5 flex-shrink-0">
            {/* GPS update button */}
            <button
              onClick={startEdit}
              className={`w-full flex items-center justify-center gap-2 text-sm font-medium py-2 rounded-xl transition-colors border ${
                clientPos
                  ? 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  : 'border-amber-300 bg-amber-50 text-amber-700 hover:bg-amber-100'
              }`}
            >
              <Edit3 className="w-4 h-4" />
              {clientPos ? 'Modifier la position GPS du client' : 'Définir la position GPS du client'}
            </button>

            {/* Navigation buttons */}
            <div className="flex gap-2.5">
              {googleMapsUrl && (
                <a href={googleMapsUrl} target="_blank" rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 text-white text-sm font-medium py-2.5 rounded-xl transition-colors">
                  <ExternalLink className="w-4 h-4" /> Google Maps
                </a>
              )}
              {wazeUrl && (
                <a href={wazeUrl} target="_blank" rel="noopener noreferrer"
                  className="flex-1 flex items-center justify-center gap-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-medium py-2.5 rounded-xl transition-colors">
                  <Navigation className="w-4 h-4" /> Waze
                </a>
              )}
              {!clientPos && (
                <p className="flex-1 text-center text-xs text-slate-400 self-center">
                  Définissez la position pour naviguer
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
