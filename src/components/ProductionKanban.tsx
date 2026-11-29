import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { ProductionOrder, ProductionOrderStatus } from '../lib/types';
import { OrderFormModal, SendRequestModal } from './ProductionOrders';
import {
  Plus, Edit3, Trash2, PlayCircle, CheckCircle2,
  XCircle, Box, AlertTriangle, CheckCircle, BarChart3, ChevronDown,
  PackageSearch,
} from 'lucide-react';
import { unitsToPacks } from '../lib/packUtils';

const COLUMNS: { status: ProductionOrderStatus; label: string; color: string; headerBg: string; dotColor: string }[] = [
  { status: 'draft',       label: 'Brouillon',  color: 'text-slate-600', headerBg: 'bg-slate-100', dotColor: 'bg-slate-400' },
  { status: 'in_progress', label: 'En cours',   color: 'text-blue-700',  headerBg: 'bg-blue-100',  dotColor: 'bg-blue-500' },
  { status: 'completed',   label: 'Terminé',    color: 'text-green-700', headerBg: 'bg-green-100', dotColor: 'bg-green-500' },
];

export default function ProductionKanban({
  canManageOF, canReport, userId, onReportClick,
}: {
  canManageOF: boolean;
  canReport: boolean;
  userId: string;
  onReportClick: () => void;
}) {
  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editOrder, setEditOrder] = useState<ProductionOrder | null>(null);
  const [sendRequestOrder, setSendRequestOrder] = useState<ProductionOrder | null>(null);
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

  const updateStatus = async (id: string, status: ProductionOrderStatus) => {
    await supabase.from('production_orders').update({ status, updated_at: new Date().toISOString() }).eq('id', id);
    setOrders(prev => prev.map(o => o.id === id ? { ...o, status } : o));
    setStartWarning(null);
  };

  const handleStartClick = async (order: ProductionOrder) => {
    const mats = order.production_order_materials?.filter(m => m.product_id) ?? [];
    if (!mats.length) { updateStatus(order.id, 'in_progress'); return; }
    const { data: stocks } = await supabase.from('stock').select('product_id, quantity').in('product_id', mats.map(m => m.product_id!));
    const stockMap: Record<string, number> = {};
    (stocks ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });
    const missing = mats
      .filter(m => (stockMap[m.product_id!] ?? 0) < m.quantity_needed)
      .map(m => `${m.material_name} — besoin: ${m.quantity_needed}, dispo: ${stockMap[m.product_id!] ?? 0}`);
    if (missing.length) setStartWarning({ order, missing });
    else updateStatus(order.id, 'in_progress');
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer cet ordre de fabrication ?')) return;
    await supabase.from('production_orders').delete().eq('id', id);
    setOrders(prev => prev.filter(o => o.id !== id));
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const cancelled = orders.filter(o => o.status === 'cancelled');

  return (
    <>
      <div className="flex items-center justify-between mb-5">
        <p className="text-sm text-slate-500">{orders.length} ordre{orders.length > 1 ? 's' : ''} de fabrication</p>
        {canManageOF && (
          <button onClick={() => { setEditOrder(null); setShowForm(true); }}
            className="flex items-center gap-2 bg-orange-600 hover:bg-orange-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors">
            <Plus className="w-4 h-4" /> Nouvel OF
          </button>
        )}
      </div>

      {/* Kanban board */}
      <div className="flex gap-4 overflow-x-auto pb-4 -mx-1 px-1">
        {COLUMNS.map(col => {
          const colOrders = orders.filter(o => o.status === col.status);
          return (
            <div key={col.status} className="flex-shrink-0 w-72 sm:w-80 flex flex-col gap-3">
              <div className={`flex items-center justify-between px-3 py-2 rounded-xl ${col.headerBg}`}>
                <div className="flex items-center gap-2">
                  <div className={`w-2 h-2 rounded-full ${col.dotColor}`} />
                  <span className={`text-sm font-semibold ${col.color}`}>{col.label}</span>
                </div>
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full bg-white/70 ${col.color}`}>
                  {colOrders.length}
                </span>
              </div>

              {colOrders.length === 0 ? (
                <div className="border-2 border-dashed border-slate-200 rounded-2xl py-10 text-center">
                  <p className="text-xs text-slate-400">Aucun OF</p>
                </div>
              ) : (
                colOrders.map(order => (
                  <KanbanCard
                    key={order.id}
                    order={order}
                    canManageOF={canManageOF}
                    canReport={canReport}
                    onEdit={() => { setEditOrder(order); setShowForm(true); }}
                    onDelete={() => handleDelete(order.id)}
                    onStart={() => handleStartClick(order)}
                    onComplete={() => updateStatus(order.id, 'completed')}
                    onCancel={() => updateStatus(order.id, 'cancelled')}
                    onReport={onReportClick}
                    onSendRequest={() => setSendRequestOrder(order)}
                  />
                ))
              )}
            </div>
          );
        })}
      </div>

      {cancelled.length > 0 && (
        <CancelledSection orders={cancelled} canManageOF={canManageOF} onDelete={handleDelete} />
      )}

      {/* Low stock warning */}
      {startWarning && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setStartWarning(null)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="w-5 h-5 text-amber-600" />
              </div>
              <h3 className="font-semibold text-slate-800">Stock insuffisant</h3>
            </div>
            <p className="text-sm text-slate-600 mb-3">Matières insuffisantes :</p>
            <ul className="space-y-1.5 mb-5">
              {startWarning.missing.map((m, i) => (
                <li key={i} className="text-xs text-red-700 bg-red-50 px-3 py-2 rounded-lg">{m}</li>
              ))}
            </ul>
            <div className="flex gap-3">
              <button onClick={() => updateStatus(startWarning.order.id, 'in_progress')}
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
        <OrderFormModal
          order={editOrder}
          userId={userId}
          onSave={() => { setShowForm(false); fetchOrders(); }}
          onClose={() => setShowForm(false)}
        />
      )}

      {sendRequestOrder && (
        <SendRequestModal
          order={sendRequestOrder}
          materials={sendRequestOrder.production_order_materials ?? []}
          userId={userId}
          onClose={() => setSendRequestOrder(null)}
          onSaved={() => setSendRequestOrder(null)}
        />
      )}
    </>
  );
}

// ─── Kanban card ──────────────────────────────────────────────────────────────

function KanbanCard({
  order, canManageOF, canReport, onEdit, onDelete, onStart, onComplete, onCancel, onReport, onSendRequest,
}: {
  order: ProductionOrder;
  canManageOF: boolean;
  canReport: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onStart: () => void;
  onComplete: () => void;
  onCancel: () => void;
  onReport: () => void;
  onSendRequest: () => void;
}) {
  const prods = order.production_order_products ?? [];
  const mats  = order.production_order_materials ?? [];
  const progress = order.quantity_planned > 0
    ? Math.min(100, Math.round((order.quantity_produced / order.quantity_planned) * 100))
    : 0;
  const hasMaterials = mats.length > 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 hover:shadow-md transition-shadow">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 mb-3">
        <div className="min-w-0">
          <span className="font-mono text-xs text-orange-700 bg-orange-50 px-2 py-0.5 rounded block mb-1 truncate">
            {order.reference}
          </span>
          <p className="text-sm font-semibold text-slate-800 leading-tight">{order.title}</p>
        </div>
        {canManageOF && (
          <div className="flex gap-1 flex-shrink-0">
            <button onClick={onEdit} className="p-1.5 text-slate-300 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors">
              <Edit3 className="w-3.5 h-3.5" />
            </button>
            <button onClick={onDelete} className="p-1.5 text-slate-300 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Products */}
      {prods.length > 0 && (
        <div className="mb-3 space-y-1">
          {prods.slice(0, 2).map(p => (
            <div key={p.id} className="flex items-center gap-1.5 bg-primary-50 rounded-lg px-2.5 py-1.5">
              <Box className="w-3 h-3 text-primary-500 flex-shrink-0" />
              <span className="text-xs font-medium text-slate-700 truncate flex-1">{p.product_name}</span>
              <span className="text-xs font-bold text-primary-700 flex-shrink-0">{unitsToPacks(p.quantity_planned, p.products)}</span>
            </div>
          ))}
          {prods.length > 2 && (
            <p className="text-xs text-slate-400 pl-1">+{prods.length - 2} produit{prods.length - 2 > 1 ? 's' : ''}</p>
          )}
        </div>
      )}

      {/* Progress */}
      <div className="mb-3">
        <div className="flex justify-between text-xs text-slate-500 mb-1">
          <span>{unitsToPacks(order.quantity_produced, order.production_order_products?.[0]?.products)} / {unitsToPacks(order.quantity_planned, order.production_order_products?.[0]?.products)}</span>
          <span className="font-semibold">{progress}%</span>
        </div>
        <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${progress >= 100 ? 'bg-green-500' : 'bg-orange-500'}`}
            style={{ width: `${progress}%` }} />
        </div>
      </div>

      {/* Materials indicator */}
      {hasMaterials ? (
        <div className="flex items-center justify-between mb-3 bg-amber-50 rounded-xl px-3 py-2">
          <span className="text-xs text-amber-700 flex items-center gap-1.5">
            <PackageSearch className="w-3.5 h-3.5" />
            {mats.length} matière{mats.length > 1 ? 's' : ''} nécessaire{mats.length > 1 ? 's' : ''}
          </span>
          {canReport && order.status !== 'completed' && order.status !== 'cancelled' && (
            <button onClick={onSendRequest}
              className="text-xs font-medium text-amber-700 hover:text-amber-900 underline underline-offset-2">
              Soumettre
            </button>
          )}
        </div>
      ) : canReport && order.status !== 'completed' && order.status !== 'cancelled' ? (
        <button onClick={onSendRequest}
          className="w-full flex items-center justify-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-xl px-3 py-2 mb-3 transition-colors">
          <PackageSearch className="w-3.5 h-3.5" /> Soumettre un besoin matière
        </button>
      ) : null}

      {/* Dates */}
      {(order.planned_start || order.planned_end) && (
        <div className="flex gap-2 mb-3 text-xs text-slate-400">
          {order.planned_start && <span>{new Date(order.planned_start).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</span>}
          {order.planned_start && order.planned_end && <span>→</span>}
          {order.planned_end && <span>{new Date(order.planned_end).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}</span>}
        </div>
      )}

      {/* Actions */}
      {canReport && order.status !== 'cancelled' && order.status !== 'completed' && (
        <div className="flex gap-1.5 flex-wrap pt-2 border-t border-slate-100">
          {order.status === 'draft' && (
            <button onClick={onStart}
              className="flex items-center gap-1 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-2.5 py-1.5 rounded-lg transition-colors">
              <PlayCircle className="w-3 h-3" /> Démarrer
            </button>
          )}
          {order.status === 'in_progress' && (
            <>
              <button onClick={onReport}
                className="flex items-center gap-1 text-xs font-medium text-orange-700 bg-orange-50 hover:bg-orange-100 px-2.5 py-1.5 rounded-lg transition-colors">
                <BarChart3 className="w-3 h-3" /> Rapport
              </button>
              <button onClick={onComplete}
                className="flex items-center gap-1 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-2.5 py-1.5 rounded-lg transition-colors">
                <CheckCircle2 className="w-3 h-3" /> Terminer
              </button>
            </>
          )}
          <button onClick={onCancel}
            className="flex items-center gap-1 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-lg transition-colors">
            <XCircle className="w-3 h-3" /> Annuler
          </button>
        </div>
      )}
    </div>
  );
}

// ─── Cancelled section ────────────────────────────────────────────────────────

function CancelledSection({ orders, canManageOF, onDelete }: {
  orders: ProductionOrder[];
  canManageOF: boolean;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-6">
      <button onClick={() => setOpen(v => !v)}
        className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-3">
        <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
        <XCircle className="w-4 h-4 text-red-400" />
        Annulés ({orders.length})
      </button>
      {open && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {orders.map(order => (
            <div key={order.id} className="bg-white rounded-2xl border border-slate-200 p-4 opacity-60">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="font-mono text-xs text-slate-500 bg-slate-100 px-2 py-0.5 rounded">{order.reference}</span>
                  <p className="text-sm font-medium text-slate-600 mt-1">{order.title}</p>
                </div>
                {canManageOF && (
                  <button onClick={() => onDelete(order.id)} className="p-1.5 text-slate-300 hover:text-red-500 rounded-lg transition-colors">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export { CheckCircle };
