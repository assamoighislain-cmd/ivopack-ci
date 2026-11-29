import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type {
  MaintenanceOrder, MaintenanceOrderStatus, MaintenanceOrderType,
  MaintenanceOrderPriority, Equipment, Product, MaintenancePartUsed,
} from '../lib/types';
import {
  Plus, X, AlertCircle, Trash2, Wrench, Clock, PlayCircle,
  CheckCircle2, XCircle, AlertTriangle, ChevronDown, ChevronUp,
  FlaskConical, Calendar, Timer,
} from 'lucide-react';
import { getPackInfo, formatUnitsAsPacks, packsToUnits } from '../lib/packUtils';

function genRef() {
  const d = new Date();
  return `INT-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 9000) + 1000)}`;
}

const TYPE_META: Record<MaintenanceOrderType, { label: string; color: string; bg: string }> = {
  preventive: { label: 'Préventive', color: 'text-blue-700',   bg: 'bg-blue-100' },
  corrective:  { label: 'Corrective', color: 'text-amber-700', bg: 'bg-amber-100' },
  urgent:      { label: 'Urgente',    color: 'text-red-700',   bg: 'bg-red-100' },
};

const PRIORITY_META: Record<MaintenanceOrderPriority, { label: string; color: string; dot: string }> = {
  low:      { label: 'Faible',    color: 'text-slate-500', dot: 'bg-slate-400' },
  medium:   { label: 'Moyenne',   color: 'text-amber-600', dot: 'bg-amber-400' },
  high:     { label: 'Haute',     color: 'text-orange-600',dot: 'bg-orange-500' },
  critical: { label: 'Critique',  color: 'text-red-700',   dot: 'bg-red-600' },
};

const STATUS_META: Record<MaintenanceOrderStatus, { label: string; color: string; bg: string; icon: typeof Clock }> = {
  pending:    { label: 'En attente',  color: 'text-slate-600', bg: 'bg-slate-100', icon: Clock },
  in_progress:{ label: 'En cours',   color: 'text-blue-700',  bg: 'bg-blue-100',  icon: PlayCircle },
  completed:  { label: 'Terminé',    color: 'text-green-700', bg: 'bg-green-100', icon: CheckCircle2 },
  cancelled:  { label: 'Annulé',     color: 'text-red-700',   bg: 'bg-red-100',   icon: XCircle },
};

export default function MaintenanceOrders({ canEdit, userId }: { canEdit: boolean; userId: string }) {
  const [orders, setOrders] = useState<MaintenanceOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editOrder, setEditOrder] = useState<MaintenanceOrder | null>(null);
  const [closingOrder, setClosingOrder] = useState<MaintenanceOrder | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<MaintenanceOrderStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<MaintenanceOrderType | 'all'>('all');

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('maintenance_orders')
      .select('*, equipment(*), maintenance_parts_used(*, products(name, volume))')
      .order('created_at', { ascending: false });
    if (data) setOrders(data as MaintenanceOrder[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchOrders(); }, [fetchOrders]);

  const updateStatus = async (id: string, status: MaintenanceOrderStatus) => {
    await supabase.from('maintenance_orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o));
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cette intervention ?')) return;
    await supabase.from('maintenance_orders').delete().eq('id', id);
    setOrders(prev => prev.filter(o => o.id !== id));
  };

  const filtered = orders.filter(o =>
    (statusFilter === 'all' || o.status === statusFilter) &&
    (typeFilter === 'all' || o.type === typeFilter)
  );

  const kpis = {
    total:      orders.length,
    pending:    orders.filter(o => o.status === 'pending').length,
    inProgress: orders.filter(o => o.status === 'in_progress').length,
    done:       orders.filter(o => o.status === 'completed').length,
    critical:   orders.filter(o => o.priority === 'critical' && o.status !== 'completed' && o.status !== 'cancelled').length,
  };

  return (
    <>
      {/* KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-6">
        {[
          { label: 'Total',       value: kpis.total,      color: 'text-slate-700' },
          { label: 'En attente',  value: kpis.pending,    color: kpis.pending > 0 ? 'text-amber-700' : 'text-slate-400' },
          { label: 'En cours',    value: kpis.inProgress, color: kpis.inProgress > 0 ? 'text-blue-700' : 'text-slate-400' },
          { label: 'Terminées',   value: kpis.done,       color: 'text-green-700' },
          { label: 'Critiques',   value: kpis.critical,   color: kpis.critical > 0 ? 'text-red-700' : 'text-slate-400' },
        ].map(({ label, value, color }) => (
          <div key={label} className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs text-slate-500 mb-1">{label}</p>
            <p className={`text-2xl font-bold ${color}`}>{value}</p>
          </div>
        ))}
      </div>

      {/* Filters + action */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as MaintenanceOrderStatus | 'all')}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
          <option value="all">Tous les statuts</option>
          {(Object.entries(STATUS_META) as [MaintenanceOrderStatus, typeof STATUS_META[MaintenanceOrderStatus]][]).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <select value={typeFilter} onChange={e => setTypeFilter(e.target.value as MaintenanceOrderType | 'all')}
          className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
          <option value="all">Tous les types</option>
          {(Object.entries(TYPE_META) as [MaintenanceOrderType, typeof TYPE_META[MaintenanceOrderType]][]).map(([k, v]) => (
            <option key={k} value={k}>{v.label}</option>
          ))}
        </select>
        <div className="sm:ml-auto">
          {canEdit && (
            <button onClick={() => { setEditOrder(null); setShowForm(true); }}
              className="flex items-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Nouvelle intervention
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-teal-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Wrench className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucune intervention</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(order => {
            const st = STATUS_META[order.status];
            const StIcon = st.icon;
            const tm = TYPE_META[order.type];
            const pm = PRIORITY_META[order.priority];
            const isExpanded = expandedId === order.id;
            const parts = order.maintenance_parts_used ?? [];

            return (
              <div key={order.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="p-5">
                  <div className="flex items-start justify-between gap-4 mb-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap mb-1">
                        <span className="font-mono text-xs text-teal-700 bg-teal-50 px-2 py-0.5 rounded">{order.reference}</span>
                        <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${tm.bg} ${tm.color}`}>{tm.label}</span>
                        <span className={`inline-flex items-center gap-1.5 text-xs font-medium px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>
                          <StIcon className="w-3 h-3" />{st.label}
                        </span>
                        <span className="flex items-center gap-1 text-xs text-slate-500">
                          <span className={`w-2 h-2 rounded-full ${pm.dot}`} />
                          <span className={pm.color}>{pm.label}</span>
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-800">{order.title}</p>
                      {order.equipment && (
                        <p className="text-xs text-slate-500 mt-0.5 flex items-center gap-1">
                          <Wrench className="w-3 h-3" /> {order.equipment.name}
                          {order.equipment.reference && ` — ${order.equipment.reference}`}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 flex-shrink-0">
                      <span className="text-xs text-slate-400">{new Date(order.created_at).toLocaleDateString('fr-FR')}</span>
                      {canEdit && (
                        <>
                          <button onClick={() => { setEditOrder(order); setShowForm(true); }}
                            className="p-1.5 text-slate-300 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors">
                            <AlertCircle className="w-4 h-4" style={{ display: 'none' }} />
                          </button>
                          <button onClick={() => handleDelete(order.id)}
                            className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* Dates */}
                  <div className="flex gap-4 mb-3 text-xs text-slate-500">
                    {order.planned_date && (
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        Planifiée: {new Date(order.planned_date).toLocaleDateString('fr-FR')}
                      </span>
                    )}
                    {order.completed_date && (
                      <span className="flex items-center gap-1 text-green-600">
                        <CheckCircle2 className="w-3 h-3" />
                        Terminée: {new Date(order.completed_date).toLocaleDateString('fr-FR')}
                      </span>
                    )}
                    {order.duration_hours && (
                      <span className="flex items-center gap-1">
                        <Timer className="w-3 h-3" />
                        {order.duration_hours}h
                      </span>
                    )}
                  </div>

                  {order.description && (
                    <p className="text-xs text-slate-500 mb-3 bg-slate-50 rounded-xl px-3 py-2">{order.description}</p>
                  )}

                  {/* Actions */}
                  {canEdit && order.status !== 'cancelled' && order.status !== 'completed' && (
                    <div className="flex gap-1.5 mb-3">
                      {order.status === 'pending' && (
                        <button onClick={() => updateStatus(order.id, 'in_progress')}
                          className="flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 rounded-lg transition-colors">
                          <PlayCircle className="w-3 h-3" /> Démarrer
                        </button>
                      )}
                      {order.status === 'in_progress' && (
                        <button onClick={() => setClosingOrder(order)}
                          className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-2.5 py-1.5 rounded-lg transition-colors">
                          <CheckCircle2 className="w-3 h-3" /> Clôturer
                        </button>
                      )}
                      <button onClick={() => updateStatus(order.id, 'cancelled')}
                        className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg transition-colors">
                        <XCircle className="w-3 h-3" /> Annuler
                      </button>
                    </div>
                  )}

                  {/* Expand toggle */}
                  <button onClick={() => setExpandedId(isExpanded ? null : order.id)}
                    className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-700 bg-slate-50 hover:bg-slate-100 py-1.5 rounded-xl transition-colors">
                    {isExpanded ? <><ChevronUp className="w-3.5 h-3.5" /> Masquer</> : <><ChevronDown className="w-3.5 h-3.5" /> Pièces utilisées {parts.length > 0 ? `(${parts.length})` : ''}</>}
                  </button>
                </div>

                {/* Parts detail */}
                {isExpanded && (
                  <div className="px-5 pb-5">
                    <div className="pt-3 border-t border-slate-100">
                      <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                        <FlaskConical className="w-3.5 h-3.5 text-teal-500" /> Pièces de rechange utilisées
                      </p>
                      {parts.length === 0 ? (
                        <p className="text-xs text-slate-400 italic">Aucune pièce enregistrée</p>
                      ) : (
                        <div className="space-y-1.5">
                          {parts.map(p => (
                            <div key={p.id} className="flex items-center justify-between bg-teal-50 rounded-xl px-4 py-2.5">
                              <div className="flex items-center gap-2">
                                <FlaskConical className="w-3.5 h-3.5 text-teal-500" />
                                <span className="text-sm font-medium text-slate-700">{p.part_name}</span>
                                {p.products?.volume && <span className="text-xs text-slate-400">{p.products.volume}</span>}
                              </div>
                              <span className="text-sm font-bold text-teal-700">-{formatUnitsAsPacks(p.quantity_used, p.products as unknown as Product | undefined)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                      {order.notes && (
                        <p className="text-xs text-slate-500 mt-3 italic bg-slate-50 rounded-xl px-3 py-2">{order.notes}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <OrderFormModal
          order={editOrder}
          userId={userId}
          onSave={() => { setShowForm(false); fetchOrders(); }}
          onClose={() => setShowForm(false)}
        />
      )}

      {closingOrder && (
        <CloseOrderModal
          order={closingOrder}
          userId={userId}
          onSave={() => { setClosingOrder(null); fetchOrders(); }}
          onClose={() => setClosingOrder(null)}
        />
      )}
    </>
  );
}

// ─── Create / Edit order modal ────────────────────────────────────────────────

function OrderFormModal({ order, userId, onSave, onClose }: {
  order: MaintenanceOrder | null;
  userId: string;
  onSave: () => void;
  onClose: () => void;
}) {
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [form, setForm] = useState({
    reference:    order?.reference ?? genRef(),
    title:        order?.title ?? '',
    equipment_id: order?.equipment_id ?? '',
    type:         (order?.type ?? 'corrective') as MaintenanceOrderType,
    priority:     (order?.priority ?? 'medium') as MaintenanceOrderPriority,
    description:  order?.description ?? '',
    planned_date: order?.planned_date ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.from('equipment').select('*').order('name')
      .then(({ data }) => setEquipment((data ?? []) as Equipment[]));
  }, []);

  const set = (field: string, value: string) => setForm(f => ({ ...f, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) { setError('Le titre est requis'); return; }
    if (!form.equipment_id) { setError('Sélectionnez un équipement'); return; }
    setSaving(true); setError(null);

    const payload = {
      reference:    form.reference,
      title:        form.title.trim(),
      equipment_id: form.equipment_id,
      type:         form.type,
      priority:     form.priority,
      description:  form.description.trim() || null,
      planned_date: form.planned_date || null,
      updated_at:   new Date().toISOString(),
    };

    const { error: err } = order
      ? await supabase.from('maintenance_orders').update(payload).eq('id', order.id)
      : await supabase.from('maintenance_orders').insert({ ...payload, user_id: userId, status: 'pending' });

    if (err) { setError(err.message); setSaving(false); return; }
    onSave();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-teal-600" />
            {order ? "Modifier l'intervention" : 'Nouvelle intervention'}
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Référence</label>
              <input value={form.reference} onChange={e => set('reference', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Date planifiée</label>
              <input type="date" value={form.planned_date} onChange={e => set('planned_date', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Équipement *</label>
            <select value={form.equipment_id} onChange={e => set('equipment_id', e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
              <option value="">Sélectionner un équipement...</option>
              {equipment.map(e => (
                <option key={e.id} value={e.id}>{e.name}{e.reference ? ` (${e.reference})` : ''}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Titre *</label>
            <input value={form.title} onChange={e => set('title', e.target.value)} placeholder="Ex: Remplacement courroie..."
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Type</label>
              <select value={form.type} onChange={e => set('type', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                {Object.entries(TYPE_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Priorité</label>
              <select value={form.priority} onChange={e => set('priority', e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                {Object.entries(PRIORITY_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Description</label>
            <textarea value={form.description} onChange={e => set('description', e.target.value)} rows={3}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
              placeholder="Décrivez le problème ou la tâche..." />
          </div>
          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}
        </form>
        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50">
            {saving ? 'Enregistrement...' : (order ? 'Enregistrer' : 'Créer')}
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

// ─── Close order modal ────────────────────────────────────────────────────────

type PartLine = { key: string; product_id: string; part_name: string; unit: string; quantity_used: number };

function CloseOrderModal({ order, userId, onSave, onClose }: {
  order: MaintenanceOrder;
  userId: string;
  onSave: () => void;
  onClose: () => void;
}) {
  const [spareProducts, setSpareProducts] = useState<Product[]>([]);
  const [stocks, setStocks] = useState<Record<string, number>>({});
  const [duration, setDuration] = useState('');
  const [notes, setNotes] = useState('');
  const [equipmentStatus, setEquipmentStatus] = useState('operational');
  const [parts, setParts] = useState<PartLine[]>([]);
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [addPackQty, setAddPackQty] = useState(1);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from('products').select('*').eq('category', 'piece_rechange').order('name'),
      supabase.from('stock').select('product_id, quantity'),
    ]).then(([pRes, sRes]) => {
      setSpareProducts((pRes.data ?? []) as Product[]);
      const m: Record<string, number> = {};
      (sRes.data ?? []).forEach((s: { product_id: string; quantity: number }) => { m[s.product_id] = s.quantity; });
      setStocks(m);
    });
  }, []);

  const addPart = () => {
    if (!addProductId) return;
    const p = spareProducts.find(sp => sp.id === addProductId);
    if (!p) return;
    setParts(prev => [...prev, {
      key: crypto.randomUUID(),
      product_id: addProductId,
      part_name: p.name,
      unit: p.volume || 'unité',
      quantity_used: addQty,
    }]);
    setAddProductId('');
    setAddQty(1);
    setAddPackQty(1);
  };

  const removePart = (key: string) => setParts(prev => prev.filter(p => p.key !== key));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true); setError(null);

    // 1. Close the order
    const { error: oErr } = await supabase.from('maintenance_orders').update({
      status: 'completed',
      completed_date: new Date().toISOString().split('T')[0],
      duration_hours: duration ? parseFloat(duration) : null,
      notes: notes || null,
      updated_at: new Date().toISOString(),
    }).eq('id', order.id);
    if (oErr) { setError(oErr.message); setSaving(false); return; }

    // 2. Update equipment status
    if (order.equipment_id) {
      await supabase.from('equipment').update({
        status: equipmentStatus,
        last_maintenance_date: new Date().toISOString().split('T')[0],
        updated_at: new Date().toISOString(),
      }).eq('id', order.equipment_id);
    }

    // 3. Insert parts used + consume stock
    for (const part of parts) {
      await supabase.from('maintenance_parts_used').insert({
        order_id: order.id,
        product_id: part.product_id,
        part_name: part.part_name,
        quantity_used: part.quantity_used,
        unit: part.unit,
      });
      const current = stocks[part.product_id] ?? 0;
      const newQty = Math.max(0, current - part.quantity_used);
      await supabase.from('stock').upsert(
        { user_id: userId, product_id: part.product_id, quantity: newQty, updated_at: new Date().toISOString() },
        { onConflict: 'product_id' }
      );
      await supabase.from('stock_movements').insert({
        user_id: userId,
        product_id: part.product_id,
        type: 'exit',
        quantity: part.quantity_used,
        reason: `Maintenance ${order.reference}`,
      });
    }

    onSave();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-green-600" /> Clôturer l'intervention
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          <div className="bg-teal-50 border border-teal-200 rounded-xl px-4 py-3">
            <p className="text-xs font-mono text-teal-700">{order.reference}</p>
            <p className="text-sm font-semibold text-slate-800">{order.title}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5 flex items-center gap-1">
                <Timer className="w-3.5 h-3.5" /> Durée (heures)
              </label>
              <input type="number" min={0} step={0.5} value={duration} onChange={e => setDuration(e.target.value)}
                placeholder="Ex: 2.5"
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500" />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Statut équipement après</label>
              <select value={equipmentStatus} onChange={e => setEquipmentStatus(e.target.value)}
                className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="operational">Opérationnel</option>
                <option value="maintenance">En maintenance</option>
                <option value="broken">En panne</option>
              </select>
            </div>
          </div>

          {/* Parts used */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-2 flex items-center gap-1.5">
              <FlaskConical className="w-3.5 h-3.5 text-teal-500" /> Pièces de rechange utilisées
            </label>
            {parts.length > 0 && (
              <div className="space-y-1.5 mb-3">
                {parts.map(p => (
                  <div key={p.key} className="flex items-center gap-3 bg-teal-50 rounded-xl px-3 py-2">
                    <span className="text-sm text-slate-700 flex-1">{p.part_name}</span>
                    <span className="text-sm font-bold text-teal-700">{formatUnitsAsPacks(p.quantity_used, spareProducts.find(sp => sp.id === p.product_id))}</span>
                    <button type="button" onClick={() => removePart(p.key)} className="text-slate-300 hover:text-red-500">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <select value={addProductId} onChange={e => {
                setAddProductId(e.target.value);
                setAddPackQty(1);
                const p = spareProducts.find(sp => sp.id === e.target.value);
                setAddQty(p ? packsToUnits(1, p) : 1);
              }}
                className="flex-1 px-3 py-1.5 border border-slate-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-500">
                <option value="">Sélectionner une pièce...</option>
                {spareProducts.map(p => (
                  <option key={p.id} value={p.id}>{p.name} (dispo: {formatUnitsAsPacks(stocks[p.id] ?? 0, p)})</option>
                ))}
              </select>
              {(() => {
                const p = spareProducts.find(sp => sp.id === addProductId);
                const pi = getPackInfo(p);
                if (!pi) return (
                  <input type="number" min={1} step={0.01} value={addQty} onChange={e => setAddQty(Number(e.target.value))}
                    className="w-16 px-2 py-1.5 border border-slate-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-500" />
                );
                return (
                  <div className="flex items-center gap-1">
                    <input type="number" min={1} value={addPackQty} onChange={e => {
                      const v = Number(e.target.value) || 1;
                      setAddPackQty(v);
                      setAddQty(packsToUnits(v, p));
                    }}
                      className="w-14 px-2 py-1.5 border border-slate-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-500" />
                    <span className="text-xs text-slate-500 flex-shrink-0">{pi.packLabel}{addPackQty > 1 ? 's' : ''}</span>
                  </div>
                );
              })()}
              <button type="button" onClick={addPart} disabled={!addProductId}
                className="bg-teal-600 text-white px-3 py-1.5 rounded-lg text-xs hover:bg-teal-700 transition-colors disabled:opacity-50">
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes de clôture</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 resize-none"
              placeholder="Résultat, observations..." />
          </div>

          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}
        </form>
        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50">
            {saving ? 'Clôture...' : 'Clôturer l\'intervention'}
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
