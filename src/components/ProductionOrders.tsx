import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type {
  ProductionOrder, ProductionOrderMaterial, ProductionOrderProduct,
  ProductionOrderStatus, Product,
} from '../lib/types';
import {
  Plus, Search, X, AlertCircle, Edit3, Trash2, PackageSearch,
  ClipboardList, Clock, PlayCircle, CheckCircle2, XCircle,
  ArrowRight, Box, AlertTriangle, CheckCircle, Send,
} from 'lucide-react';
import { unitsToPacks } from '../lib/packUtils';

export const ORDER_STATUS: Record<ProductionOrderStatus, { label: string; color: string; bg: string; icon: typeof Clock }> = {
  draft:       { label: 'Brouillon',  color: 'text-slate-600', bg: 'bg-slate-100', icon: Clock },
  in_progress: { label: 'En cours',   color: 'text-blue-700',  bg: 'bg-blue-100',  icon: PlayCircle },
  completed:   { label: 'Terminé',    color: 'text-green-700', bg: 'bg-green-100', icon: CheckCircle2 },
  cancelled:   { label: 'Annulé',     color: 'text-red-700',   bg: 'bg-red-100',   icon: XCircle },
};

function genRef() {
  const d = new Date();
  return `OF-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
}

export default function ProductionOrders({ canEdit, userId }: { canEdit: boolean; userId: string }) {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProductionOrderStatus | 'all'>('all');
  const [showForm, setShowForm] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<ProductionOrder | null>(null);
  const [showMaterials, setShowMaterials] = useState<string | null>(null);
  const [startWarning, setStartWarning] = useState<{ order: ProductionOrder; missing: string[] } | null>(null);

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('production_orders')
      .select('*, production_order_products(*, products(*)), production_order_materials(*, products(*))')
      .order('created_at', { ascending: false });
    if (data) setOrders(data as ProductionOrder[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const doUpdateStatus = async (id: string, status: ProductionOrderStatus) => {
    await supabase.from('production_orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o));
    setStartWarning(null);
  };

  const handleStartClick = async (order: ProductionOrder) => {
    const mats = order.production_order_materials?.filter(m => m.product_id) ?? [];
    if (!mats.length) { doUpdateStatus(order.id, 'in_progress'); return; }

    const { data: stocks } = await supabase
      .from('stock').select('product_id, quantity').in('product_id', mats.map(m => m.product_id!));
    const stockMap: Record<string, number> = {};
    (stocks ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });

    const missing = mats
      .filter(m => (stockMap[m.product_id!] ?? 0) < m.quantity_needed)
      .map(m => `${m.material_name} — besoin: ${m.quantity_needed} ${m.unit}, dispo: ${stockMap[m.product_id!] ?? 0}`);

    if (missing.length) setStartWarning({ order, missing });
    else doUpdateStatus(order.id, 'in_progress');
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet ordre de fabrication ?')) return;
    await supabase.from('production_orders').delete().eq('id', id);
    setOrders(prev => prev.filter(o => o.id !== id));
  };

  const filtered = orders.filter(o => {
    const q = search.toLowerCase();
    const prods = (o.production_order_products ?? []).map(p => p.product_name.toLowerCase()).join(' ');
    return (!search || o.reference.toLowerCase().includes(q) || o.title.toLowerCase().includes(q) || prods.includes(q))
      && (statusFilter === 'all' || o.status === statusFilter);
  });

  return (
    <>
      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Référence, titre ou produit..."
            className="w-full pl-10 pr-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white" />
        </div>
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as ProductionOrderStatus | 'all')}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500">
          <option value="all">Tous les statuts</option>
          {(Object.entries(ORDER_STATUS) as [ProductionOrderStatus, typeof ORDER_STATUS[ProductionOrderStatus]][]).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        {canEdit && (
          <button onClick={() => { setSelectedOrder(null); setShowForm(true); }}
            className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors flex-shrink-0">
            <Plus className="w-4 h-4" /> Nouvel OF
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <ClipboardList className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun ordre de fabrication</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => {
            const st = ORDER_STATUS[order.status];
            const StIcon = st.icon;
            const progress = order.quantity_planned > 0
              ? Math.min(100, Math.round((order.quantity_produced / order.quantity_planned) * 100)) : 0;
            const prods = order.production_order_products ?? [];
            return (
              <div key={order.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-orange-50 flex items-center justify-center flex-shrink-0">
                      <ClipboardList className="w-5 h-5 text-orange-600" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-mono text-xs font-semibold text-orange-700 bg-orange-50 px-2 py-0.5 rounded">{order.reference}</span>
                        <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>
                          <StIcon className="w-3 h-3" />{st.label}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-800 mt-0.5">{order.title}</p>
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1 flex-shrink-0">
                      <button onClick={() => setShowMaterials(showMaterials === order.id ? null : order.id)}
                        className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors" title="Matières">
                        <PackageSearch className="w-4 h-4" />
                      </button>
                      <button onClick={() => { setSelectedOrder(order); setShowForm(true); }}
                        className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors">
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button onClick={() => handleDelete(order.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors">
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {prods.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Produits à fabriquer</p>
                    <div className="grid gap-1.5">
                      {prods.map(p => (
                        <div key={p.id} className="flex items-center justify-between bg-primary-50 rounded-xl px-4 py-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <Box className="w-3.5 h-3.5 text-primary-500 flex-shrink-0" />
                            <span className="text-sm font-medium text-slate-800 truncate">{p.product_name}</span>
                            {p.volume && <span className="text-xs text-slate-400 flex-shrink-0">{p.volume}</span>}
                          </div>
                          <span className="text-sm font-bold text-primary-700 flex-shrink-0 ml-4">{unitsToPacks(p.quantity_planned, p.products)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-3">
                  {[
                    { label: 'Planifié', value: unitsToPacks(order.quantity_planned, prods[0]?.products), color: 'text-slate-800' },
                    { label: 'Produit',  value: unitsToPacks(order.quantity_produced, prods[0]?.products), color: 'text-green-700' },
                    ...(order.planned_start ? [{ label: 'Début',     value: new Date(order.planned_start).toLocaleDateString('fr-FR'), color: 'text-slate-700' }] : []),
                    ...(order.planned_end   ? [{ label: 'Fin prévue',value: new Date(order.planned_end).toLocaleDateString('fr-FR'),   color: 'text-slate-700' }] : []),
                  ].map(({ label, value, color }) => (
                    <div key={label} className="bg-slate-50 rounded-xl p-3">
                      <p className="text-xs text-slate-500 mb-0.5">{label}</p>
                      <p className={`text-lg font-bold ${color}`}>{value}</p>
                    </div>
                  ))}
                </div>

                <div className="mb-3">
                  <div className="flex justify-between text-xs text-slate-500 mb-1">
                    <span>Avancement</span><span className="font-semibold">{progress}%</span>
                  </div>
                  <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div className={`h-full rounded-full transition-all ${progress >= 100 ? 'bg-green-500' : 'bg-orange-500'}`}
                      style={{ width: `${progress}%` }} />
                  </div>
                </div>

                {canEdit && order.status !== 'cancelled' && (
                  <div className="flex gap-2 flex-wrap">
                    {order.status === 'draft' && (
                      <button onClick={() => handleStartClick(order)}
                        className="flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                        <PlayCircle className="w-3.5 h-3.5" /> Démarrer
                      </button>
                    )}
                    {order.status === 'in_progress' && (
                      <button onClick={() => doUpdateStatus(order.id, 'completed')}
                        className="flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg transition-colors">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Terminer
                      </button>
                    )}
                    {(order.status === 'draft' || order.status === 'in_progress') && (
                      <button onClick={() => doUpdateStatus(order.id, 'cancelled')}
                        className="flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors">
                        <XCircle className="w-3.5 h-3.5" /> Annuler
                      </button>
                    )}
                  </div>
                )}

                {showMaterials === order.id && (
                  <MaterialsPanel order={order} canEdit={canEdit} userId={userId} onRefresh={fetchOrders} />
                )}
              </div>
            );
          })}
        </div>
      )}

      {startWarning && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setStartWarning(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="font-semibold text-slate-800">Stock insuffisant</h3>
            </div>
            <p className="text-sm text-slate-600 mb-3">Les matières suivantes sont insuffisantes :</p>
            <ul className="space-y-1.5 mb-5">
              {startWarning.missing.map((m, i) => (
                <li key={i} className="text-xs text-red-700 bg-red-50 px-3 py-2 rounded-lg">{m}</li>
              ))}
            </ul>
            <div className="flex gap-3">
              <button onClick={() => doUpdateStatus(startWarning.order.id, 'in_progress')}
                className="flex-1 bg-amber-500 hover:bg-amber-600 text-white font-medium py-2.5 rounded-xl text-sm transition-colors">
                Forcer le démarrage
              </button>
              <button onClick={() => setStartWarning(null)}
                className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors">
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {showForm && (
        <OrderFormModal order={selectedOrder} userId={userId}
          onSave={() => { setShowForm(false); fetchOrders(); }}
          onClose={() => setShowForm(false)} />
      )}
    </>
  );
}

// ─── Materials panel ──────────────────────────────────────────────────────────

function MaterialsPanel({ order, canEdit, userId, onRefresh }: {
  order: ProductionOrder; canEdit: boolean; userId: string; onRefresh: () => void;
}) {
  const [materials, setMaterials] = useState<ProductionOrderMaterial[]>(order.production_order_materials ?? []);
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [stocks, setStocks] = useState<Record<string, number>>({});
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addUnit, setAddUnit] = useState('unité');
  const [saving, setSaving] = useState(false);
  const [showReq, setShowReq] = useState(false);

  useEffect(() => {
    Promise.all([
      supabase.from('products').select('*').neq('category', 'produit_fini').order('name'),
      supabase.from('stock').select('product_id, quantity'),
    ]).then(([pRes, sRes]) => {
      setCatalogProducts((pRes.data ?? []) as Product[]);
      const m: Record<string, number> = {};
      (sRes.data ?? []).forEach((s: { product_id: string; quantity: number }) => { m[s.product_id] = s.quantity; });
      setStocks(m);
    });
  }, []);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addProductId) return;
    const p = catalogProducts.find(cp => cp.id === addProductId);
    if (!p) return;
    setSaving(true);
    const { data } = await supabase.from('production_order_materials')
      .insert({ order_id: order.id, product_id: addProductId, material_name: p.name, quantity_needed: addQty, unit: addUnit })
      .select().single();
    if (data) setMaterials(prev => [...prev, { ...(data as ProductionOrderMaterial), products: p }]);
    setAddProductId(''); setAddQty(1); setAddUnit('unité');
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    await supabase.from('production_order_materials').delete().eq('id', id);
    setMaterials(prev => prev.filter(m => m.id !== id));
  };

  const getStatus = (m: ProductionOrderMaterial) => {
    if (!m.product_id) return 'unknown';
    const qty = stocks[m.product_id] ?? 0;
    if (qty >= m.quantity_needed) return 'ok';
    if (qty > 0) return 'low';
    return 'none';
  };

  return (
    <div className="mt-4 pt-4 border-t border-slate-100">
      <div className="flex items-center justify-between mb-3">
        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Matières nécessaires</p>
        {canEdit && materials.length > 0 && (
          <button onClick={() => setShowReq(true)}
            className="flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 px-2.5 py-1 rounded-lg transition-colors">
            <ArrowRight className="w-3 h-3" /> Envoyer besoin au stock
          </button>
        )}
      </div>

      {materials.length === 0
        ? <p className="text-xs text-slate-400 mb-3">Aucune matière ajoutée</p>
        : (
          <div className="space-y-1.5 mb-3">
            {materials.map(m => {
              const status = getStatus(m);
              const stockQty = m.product_id ? (stocks[m.product_id] ?? 0) : null;
              const bgColors: Record<string, string> = { ok: 'bg-green-50', low: 'bg-amber-50', none: 'bg-red-50', unknown: 'bg-slate-50' };
              const badgeColors: Record<string, string> = { ok: 'text-green-700 bg-green-100', low: 'text-amber-700 bg-amber-100', none: 'text-red-700 bg-red-100', unknown: '' };
              return (
                <div key={m.id} className={`flex items-center gap-3 rounded-xl px-3 py-2 ${bgColors[status]}`}>
                  {status === 'ok' && <CheckCircle className="w-4 h-4 text-green-500 flex-shrink-0" />}
                  {status === 'low' && <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0" />}
                  {status === 'none' && <XCircle className="w-4 h-4 text-red-500 flex-shrink-0" />}
                  <span className="text-sm text-slate-700 flex-1">{m.material_name}</span>
                  <span className="text-sm font-semibold text-slate-800">{unitsToPacks(m.quantity_needed, m.products)} {m.products ? '' : m.unit}</span>
                  {canEdit && (
                    <button onClick={() => handleDelete(m.id)} className="text-slate-300 hover:text-red-500 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )
      }

      {canEdit && (
        <form onSubmit={handleAdd} className="flex gap-2">
          <select value={addProductId} onChange={e => {
            setAddProductId(e.target.value);
            const p = catalogProducts.find(cp => cp.id === e.target.value);
            if (p) setAddUnit(p.volume || 'unité');
          }}
            className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-primary-500">
            <option value="">Sélectionner une matière...</option>
            {catalogProducts.map(p => (
              <option key={p.id} value={p.id}>{p.name} — {p.volume} (dispo: {stocks[p.id] ?? 0})</option>
            ))}
          </select>
          <input type="number" min={0.01} step={0.01} value={addQty} onChange={e => setAddQty(Number(e.target.value))}
            className="w-16 px-2 py-1.5 border border-slate-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-primary-500" />
          <input value={addUnit} onChange={e => setAddUnit(e.target.value)}
            className="w-16 px-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary-500" />
          <button type="submit" disabled={saving || !addProductId}
            className="bg-slate-700 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-slate-800 transition-colors disabled:opacity-50">
            <Plus className="w-3.5 h-3.5" />
          </button>
        </form>
      )}

      {showReq && (
        <SendRequestModal order={order} materials={materials} userId={userId}
          onClose={() => setShowReq(false)} onSaved={() => { setShowReq(false); onRefresh(); }} />
      )}
    </div>
  );
}

// ─── Send material request ────────────────────────────────────────────────────

type CatalogEntry = { key: string; product_id: string; name: string; qty: number; unit: string };

export function SendRequestModal({ order, materials, userId, onClose, onSaved }: {
  order: ProductionOrder; materials: ProductionOrderMaterial[];
  userId: string; onClose: () => void; onSaved: () => void;
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set(materials.map(m => m.id)));
  const [catalogProducts, setCatalogProducts] = useState<Product[]>([]);
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('products').select('*')
      .neq('category', 'produit_fini')
      .order('name')
      .then(({ data }) => setCatalogProducts((data ?? []) as Product[]));
  }, []);

  const toggle = (id: string) =>
    setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const addEntry = () => {
    if (!addProductId) return;
    const p = catalogProducts.find(cp => cp.id === addProductId);
    if (!p) return;
    if (entries.some(e => e.product_id === addProductId)) return;
    setEntries(prev => [...prev, { key: crypto.randomUUID(), product_id: p.id, name: p.name, qty: addQty, unit: p.volume || 'unité' }]);
    setAddProductId(''); setAddQty(1);
  };

  const handleSend = async () => {
    const ofItems = materials.filter(m => selected.has(m.id));
    if (!ofItems.length && !entries.length) {
      setError('Ajoutez au moins une matière à demander');
      return;
    }
    setSaving(true); setError(null);
    const rows = [
      ...ofItems.map(m => ({
        user_id: userId, order_id: order.id, product_id: m.product_id ?? null,
        material_name: m.material_name, quantity_needed: m.quantity_needed, unit: m.unit,
        notes: notes || null,
      })),
      ...entries.map(e => ({
        user_id: userId, order_id: order.id, product_id: e.product_id,
        material_name: e.name, quantity_needed: e.qty, unit: e.unit,
        notes: notes || null,
      })),
    ];
    const { error: err } = await supabase.from('material_requests').insert(rows);
    if (err) { setError(err.message); setSaving(false); return; }
    onSaved();
  };

  const totalItems = materials.filter(m => selected.has(m.id)).length + entries.length;

  const addableProducts = catalogProducts.filter(p =>
    !entries.some(e => e.product_id === p.id) &&
    !materials.some(m => m.product_id === p.id)
  );

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <PackageSearch className="w-5 h-5 text-amber-600" /> Demande au gestionnaire de stock
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="bg-orange-50 border border-orange-100 rounded-xl px-3 py-2">
            <p className="text-xs text-orange-700">OF : <span className="font-mono font-semibold">{order.reference}</span> — {order.title}</p>
          </div>

          {/* OF catalog materials */}
          {materials.length > 0 && (
            <div>
              <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Matières de l'OF</p>
              <div className="space-y-1.5">
                {materials.map(m => (
                  <label key={m.id} className={`flex items-center gap-3 px-3 py-2.5 rounded-xl cursor-pointer transition-colors ${
                    selected.has(m.id) ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50 border border-slate-200 opacity-60'
                  }`}>
                    <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggle(m.id)} className="rounded accent-amber-500" />
                    <span className="text-sm text-slate-700 flex-1">{m.material_name}</span>
                    <span className="text-sm font-semibold text-slate-800">{unitsToPacks(m.quantity_needed, m.products)}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Additional catalog items */}
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
              {materials.length > 0 ? 'Ajouter un article du catalogue' : 'Articles à demander'}
            </p>
            {entries.length > 0 && (
              <div className="space-y-1.5 mb-3">
                {entries.map(e => (
                  <div key={e.key} className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    <span className="text-sm text-slate-700 flex-1">{e.name}</span>
                    <span className="text-sm font-bold text-amber-700">{e.qty} {e.unit}</span>
                    <button type="button" onClick={() => setEntries(p => p.filter(x => x.key !== e.key))}
                      className="text-slate-300 hover:text-red-500 transition-colors">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <select value={addProductId} onChange={e => { setAddProductId(e.target.value); setAddQty(1); }}
                className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
                <option value="">Choisir un article...</option>
                {addableProducts.map(p => (
                  <option key={p.id} value={p.id}>{p.name}{p.volume ? ` — ${p.volume}` : ''}</option>
                ))}
              </select>
              <input type="number" min={0.01} step={0.01} value={addQty} onChange={e => setAddQty(Number(e.target.value))}
                className="w-16 px-2 py-2 border border-slate-200 rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-amber-500" />
              <button type="button" onClick={addEntry} disabled={!addProductId}
                className="bg-amber-600 text-white px-3 py-2 rounded-xl hover:bg-amber-700 transition-colors disabled:opacity-40">
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Notes */}
          <div>
            <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Précisions / urgence</p>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none"
              placeholder="Ex: Besoin urgent pour lundi..." />
          </div>

          {error && <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100">{error}</div>}
        </div>

        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button type="button" onClick={handleSend} disabled={saving}
            className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
            <Send className="w-4 h-4" />
            {saving ? 'Envoi...' : `Envoyer${totalItems > 0 ? ` (${totalItems})` : ''}`}
          </button>
          <button type="button" onClick={onClose}
            className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Order form modal ─────────────────────────────────────────────────────────

interface ProductLine {
  key: string;
  product_id: string;
  product_name: string;
  volume: string;
  quantity_planned: number; // toujours en bouteilles
  packs_ordered: number; // nombre de packs (si conditionnement défini)
  bottles_per_pack: number | null;
  preform_product_id: string | null;
  preform_name: string;
}

interface BomEntry {
  material_id: string;
  material_name: string;
  qty_per_unit: number;
  unit: string;
}

export function OrderFormModal({ order, userId, onSave, onClose }: {
  order: ProductionOrder | null; userId: string; onSave: () => void; onClose: () => void;
}) {
  const [finishedProducts, setFinishedProducts] = useState<Product[]>([]);
  const [productBom, setProductBom] = useState<Record<string, BomEntry[]>>({});
  const [form, setForm] = useState({
    reference: order?.reference ?? genRef(), title: order?.title ?? '',
    planned_start: order?.planned_start ?? '', planned_end: order?.planned_end ?? '',
    notes: order?.notes ?? '',
  });
  const [productLines, setProductLines] = useState<ProductLine[]>(() =>
    (order?.production_order_products ?? []).map(p => ({
      key: p.id,
      product_id: p.product_id ?? '',
      product_name: p.product_name,
      volume: p.volume,
      quantity_planned: p.quantity_planned,
      packs_ordered: p.packs_ordered ?? 0,
      bottles_per_pack: p.products?.bottles_per_pack ?? null,
      preform_product_id: p.products?.preform_product_id ?? null,
      preform_name: '',
    }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Preform summary: aggregate by preform_product_id across all lines
  const preformMap = new Map<string, { name: string; qty: number }>();
  for (const line of productLines) {
    if (line.preform_product_id && line.quantity_planned > 0) {
      const existing = preformMap.get(line.preform_product_id);
      preformMap.set(line.preform_product_id, {
        name: existing?.name ?? line.preform_name,
        qty: (existing?.qty ?? 0) + line.quantity_planned,
      });
    }
  }
  const preformLines = Array.from(preformMap.entries());
  const allPreformIds = [...new Set(productLines.map(l => l.preform_product_id).filter(Boolean))] as string[];

  useEffect(() => {
    supabase.from('products').select('*').eq('category', 'produit_fini').order('name')
      .then(({ data }) => setFinishedProducts((data ?? []) as Product[]));
  }, []);

  // Resolve preform names whenever allPreformIds changes
  useEffect(() => {
    if (!allPreformIds.length) return;
    supabase.from('products').select('id, name').in('id', allPreformIds).then(({ data }) => {
      if (!data) return;
      const nameMap = new Map((data as { id: string; name: string }[]).map(p => [p.id, p.name]));
      setProductLines(prev => prev.map(l =>
        l.preform_product_id && nameMap.has(l.preform_product_id)
          ? { ...l, preform_name: nameMap.get(l.preform_product_id)! }
          : l
      ));
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allPreformIds.join(',')]);

  // Fetch BOM for each product in the order lines
  const productLineIds = [...new Set(productLines.map(l => l.product_id).filter(Boolean))];
  useEffect(() => {
    if (!productLineIds.length) { setProductBom({}); return; }
    supabase.from('product_bom')
      .select('product_id, material_id, quantity_per_unit, unit, materials:material_id(name)')
      .eq('bom_type', 'production')
      .in('product_id', productLineIds)
      .then(({ data }) => {
        const map: Record<string, BomEntry[]> = {};
        for (const e of (data ?? []) as any[]) {
          if (!map[e.product_id]) map[e.product_id] = [];
          map[e.product_id].push({
            material_id: e.material_id,
            material_name: (e.materials as any)?.name ?? e.material_id,
            qty_per_unit: e.quantity_per_unit,
            unit: e.unit,
          });
        }
        setProductBom(map);
      });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productLineIds.join(',')]);

  const addLine = () => setProductLines(prev => [...prev, { key: crypto.randomUUID(), product_id: '', product_name: '', volume: '', quantity_planned: 1, packs_ordered: 0, bottles_per_pack: null, preform_product_id: null, preform_name: '' }]);
  const removeLine = (key: string) => setProductLines(prev => prev.filter(l => l.key !== key));
  const updateLine = (key: string, field: keyof ProductLine, value: string | number | null) => {
    setProductLines(prev => prev.map(l => {
      if (l.key !== key) return l;
      if (field === 'product_id' && typeof value === 'string') {
        const p = finishedProducts.find(fp => fp.id === value);
        return {
          ...l,
          product_id: value,
          product_name: p?.name ?? '',
          volume: p?.volume ?? '',
          bottles_per_pack: p?.bottles_per_pack ?? null,
          preform_product_id: p?.preform_product_id ?? null,
          preform_name: '',
          packs_ordered: 0,
          quantity_planned: 1,
        };
      }
      if (field === 'packs_ordered' && typeof value === 'number') {
        const bpp = l.bottles_per_pack ?? 1;
        return { ...l, packs_ordered: value, quantity_planned: value * bpp };
      }
      return { ...l, [field]: value };
    }));
  };

  // Aggregate BOM across all product lines for display + order creation
  const bomSummary = new Map<string, { name: string; qty: number; unit: string }>();
  for (const line of productLines) {
    if (!line.product_id || !line.quantity_planned) continue;
    for (const b of (productBom[line.product_id] ?? [])) {
      const total = b.qty_per_unit * line.quantity_planned;
      const existing = bomSummary.get(b.material_id);
      if (existing) existing.qty += total;
      else bomSummary.set(b.material_id, { name: b.material_name, qty: total, unit: b.unit });
    }
  }
  const bomLines = Array.from(bomSummary.entries());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Le titre est requis'); return; }
    if (!productLines.length) { setError('Ajoutez au moins un produit à fabriquer'); return; }
    if (productLines.some(l => !l.product_id)) { setError('Sélectionnez un produit pour chaque ligne'); return; }
    setSaving(true);
    const totalQty = productLines.reduce((s, l) => s + l.quantity_planned, 0);

    const buildProductRows = (orderId: string) =>
      productLines.map(l => ({
        order_id: orderId,
        product_id: l.product_id,
        product_name: l.product_name,
        volume: l.volume,
        quantity_planned: l.quantity_planned,
        packs_ordered: l.bottles_per_pack ? l.packs_ordered : null,
      }));

    const buildPreformRows = (orderId: string) =>
      Array.from(
        productLines
          .filter(l => l.preform_product_id && l.quantity_planned > 0)
          .reduce((map, l) => {
            const id = l.preform_product_id!;
            map.set(id, (map.get(id) ?? 0) + l.quantity_planned);
            return map;
          }, new Map<string, number>())
          .entries()
      ).map(([productId, qty]) => {
        const preformProduct = finishedProducts.find(p => p.id === productId);
        return {
          order_id: orderId,
          product_id: productId,
          material_name: preformProduct?.name ?? 'Préforme',
          quantity_needed: qty,
          unit: 'u.',
        };
      });

    // BOM rows: qty_per_unit × quantity_planned, aggregated across all lines
    const buildBomMaterialRows = (orderId: string) =>
      Array.from(bomSummary.entries()).map(([materialId, { name, qty, unit }]) => ({
        order_id: orderId,
        product_id: materialId,
        material_name: name,
        quantity_needed: qty,
        unit,
      }));

    // Combined: BOM takes precedence; preforms not covered by BOM are added separately
    const buildAllMaterialRows = (orderId: string) => {
      const bomRows = buildBomMaterialRows(orderId);
      const bomIds = new Set(bomRows.map(r => r.product_id));
      const preformRows = buildPreformRows(orderId).filter(r => !bomIds.has(r.product_id));
      return [...bomRows, ...preformRows];
    };

    if (order) {
      const { error: err } = await supabase.from('production_orders').update({
        reference: form.reference, title: form.title, quantity_planned: totalQty,
        planned_start: form.planned_start || null, planned_end: form.planned_end || null,
        notes: form.notes || null, updated_at: new Date().toISOString(),
      }).eq('id', order.id);
      if (err) { setError(err.message); setSaving(false); return; }
      await supabase.from('production_order_products').delete().eq('order_id', order.id);
      const { error: pErr } = await supabase.from('production_order_products').insert(buildProductRows(order.id));
      if (pErr) { setError(pErr.message); setSaving(false); return; }
      // Remove all auto-generated materials (preforms + BOM) then re-insert
      const bomMaterialIds = Array.from(bomSummary.keys());
      const preformIds = productLines.map(l => l.preform_product_id).filter(Boolean) as string[];
      const allAutoIds = [...new Set([...preformIds, ...bomMaterialIds])];
      if (allAutoIds.length) {
        await supabase.from('production_order_materials').delete()
          .eq('order_id', order.id).in('product_id', allAutoIds);
      }
      const allMaterialRows = buildAllMaterialRows(order.id);
      if (allMaterialRows.length) await supabase.from('production_order_materials').insert(allMaterialRows);
    } else {
      const { data: newOrder, error: err } = await supabase.from('production_orders').insert({
        user_id: userId, reference: form.reference, title: form.title, quantity_planned: totalQty,
        status: 'draft', planned_start: form.planned_start || null, planned_end: form.planned_end || null,
        notes: form.notes || null,
      }).select().single();
      if (err || !newOrder) { setError(err?.message ?? 'Erreur'); setSaving(false); return; }
      const orderId = (newOrder as ProductionOrder).id;
      const { error: pErr } = await supabase.from('production_order_products').insert(buildProductRows(orderId));
      if (pErr) { setError(pErr.message); setSaving(false); return; }
      const allMaterialRows = buildAllMaterialRows(orderId);
      if (allMaterialRows.length) await supabase.from('production_order_materials').insert(allMaterialRows);
    }
    onSave();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800">{order ? "Modifier l'ordre" : 'Nouvel ordre de fabrication'}</h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400 hover:text-slate-600" /></button>
        </div>
        <form className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Référence</label>
              <input value={form.reference} onChange={e => setForm(f => ({ ...f, reference: e.target.value }))}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 font-mono" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Titre *</label>
              <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} placeholder="Ex: Lot Juin 2026"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Date de début</label>
              <input type="date" value={form.planned_start} onChange={e => setForm(f => ({ ...f, planned_start: e.target.value }))}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Date de fin prévue</label>
              <input type="date" value={form.planned_end} onChange={e => setForm(f => ({ ...f, planned_end: e.target.value }))}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500" />
            </div>
          </div>
          <div>
            <div className="flex items-center justify-between mb-3">
              <label className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Produits finis à réaliser *</label>
              <button type="button" onClick={addLine}
                className="flex items-center gap-1.5 text-xs font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 px-3 py-1.5 rounded-lg transition-colors">
                <Plus className="w-3.5 h-3.5" /> Ajouter
              </button>
            </div>
            {productLines.length === 0 ? (
              <div className="border-2 border-dashed border-slate-200 rounded-xl py-8 text-center">
                <Box className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm text-slate-400">Aucun produit ajouté</p>
                <button type="button" onClick={addLine} className="mt-2 text-xs text-primary-600 hover:text-primary-700 font-medium">
                  + Ajouter un produit fini
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {productLines.map((line, idx) => (
                  <div key={line.key} className="bg-slate-50 rounded-xl p-3 space-y-2">
                    <div className="flex items-center gap-3">
                      <span className="text-xs font-semibold text-slate-400 w-4">{idx + 1}</span>
                      <select value={line.product_id} onChange={e => updateLine(line.key, 'product_id', e.target.value)}
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500">
                        <option value="">Sélectionner un produit fini...</option>
                        {finishedProducts.map(p => <option key={p.id} value={p.id}>{p.name} — {p.volume}</option>)}
                      </select>
                      <button type="button" onClick={() => removeLine(line.key)} className="text-slate-300 hover:text-red-500 transition-colors flex-shrink-0">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    {line.product_id && (
                      <div className="flex items-center gap-2 pl-7">
                        {line.bottles_per_pack ? (
                          <>
                            <input type="number" min={1} value={line.packs_ordered || ''}
                              onChange={e => updateLine(line.key, 'packs_ordered', Number(e.target.value) || 0)}
                              placeholder="0"
                              className="w-20 px-2 py-1.5 border border-primary-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-500 font-semibold text-primary-800 bg-primary-50" />
                            <span className="text-xs text-primary-700 font-medium">packs</span>
                            <span className="text-xs text-slate-400">×{line.bottles_per_pack} =</span>
                            <span className="text-sm font-bold text-slate-700">{line.quantity_planned} btl</span>
                          </>
                        ) : (
                          <>
                            <input type="number" min={1} value={line.quantity_planned}
                              onChange={e => updateLine(line.key, 'quantity_planned', Number(e.target.value) || 1)}
                              className="w-20 px-2 py-1.5 border border-slate-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-500" />
                            <span className="text-xs text-slate-500">u.</span>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div className="flex items-center justify-end pr-2 gap-3">
                  <span className="text-xs text-slate-500">Total :</span>
                  <span className="text-sm font-bold text-slate-800">{(() => {
                    const total = productLines.reduce((s, l) => s + l.quantity_planned, 0);
                    const totalPacks = productLines.reduce((s, l) => {
                      if (l.bottles_per_pack && l.bottles_per_pack > 0) {
                        return s + (l.packs_ordered || Math.floor(l.quantity_planned / l.bottles_per_pack));
                      }
                      return s;
                    }, 0);
                    const hasPacks = productLines.some(l => l.bottles_per_pack && l.bottles_per_pack > 0);
                    if (hasPacks) {
                      return `${totalPacks} packs (${total} btl)`;
                    }
                    return `${total} u.`;
                  })()}</span>
                </div>
              </div>
            )}
          </div>
          {/* Preforms summary */}
          {preformLines.length > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-amber-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5" /> Préformes calculées automatiquement
              </p>
              <div className="space-y-1">
                {preformLines.map(([id, { name, qty }]) => (
                  <div key={id} className="flex items-center justify-between text-sm">
                    <span className="text-amber-700">{name || 'Préforme'}</span>
                    <span className="font-bold text-amber-900">{qty} u.</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-amber-600 mt-2">Seront ajoutées aux matières premières de l'OF à la création.</p>
            </div>
          )}

          {/* BOM summary */}
          {bomLines.length > 0 && (
            <div className="bg-teal-50 border border-teal-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-teal-800 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                <Box className="w-3.5 h-3.5" /> Nomenclature — matières & emballages
              </p>
              <div className="space-y-1">
                {bomLines.map(([id, { name, qty, unit }]) => (
                  <div key={id} className="flex items-center justify-between text-sm">
                    <span className="text-teal-700">{name}</span>
                    <span className="font-bold text-teal-900">{qty % 1 === 0 ? qty : qty.toFixed(3)} {unit}</span>
                  </div>
                ))}
              </div>
              <p className="text-xs text-teal-600 mt-2">Déduites automatiquement du stock à la création de l'OF.</p>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes</label>
            <textarea value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
          </div>
          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />{error}
            </div>
          )}
        </form>
        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-orange-600 hover:bg-orange-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50">
            {saving ? 'Enregistrement...' : (order ? 'Enregistrer' : "Créer l'ordre")}
          </button>
          <button type="button" onClick={onClose}
            className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors">
            Annuler
          </button>
        </div>
      </div>
    </div>
  );
}
