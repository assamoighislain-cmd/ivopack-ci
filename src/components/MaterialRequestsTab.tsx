import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type {
  MaterialRequest, MaterialRequestStatus, ProductionOrder, ProductionOrderMaterial,
} from '../lib/types';
import {
  PackageSearch, AlertTriangle, RefreshCw, Check, CheckCircle2, XCircle, X,
  FileText, Plus, Send, Truck, AlertCircle,
} from 'lucide-react';
import { unitsToPacks } from '../lib/packUtils';

const REQUEST_STATUS: Record<MaterialRequestStatus, { label: string; color: string; bg: string }> = {
  pending:   { label: 'En attente', color: 'text-amber-700', bg: 'bg-amber-100' },
  approved:  { label: 'Approuvé',   color: 'text-blue-700',  bg: 'bg-blue-100' },
  fulfilled: { label: 'Fourni',     color: 'text-green-700', bg: 'bg-green-100' },
  rejected:  { label: 'Refusé',     color: 'text-red-700',   bg: 'bg-red-100' },
};

export default function MaterialRequestsTab({ canRequestMaterial, canManageStock, userId }: {
  canRequestMaterial: boolean; canManageStock: boolean; userId: string;
}) {
  const [requests, setRequests] = useState<MaterialRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<MaterialRequestStatus | 'all'>('all');
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [responseNotes, setResponseNotes] = useState('');
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [fulfillRequest, setFulfillRequest] = useState<MaterialRequest | null>(null);

  const fetchRequests = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('material_requests')
      .select('*, production_orders(reference, title), products(name, volume, bottles_per_pack, units_per_packaging, packaging_label, category), delivery_slips(reference)')
      .order('created_at', { ascending: false });
    if (data) setRequests(data as MaterialRequest[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchRequests(); }, [fetchRequests]);

  const updateStatus = async (id: string, status: MaterialRequestStatus) => {
    await supabase.from('material_requests').update({
      status, response_notes: responseNotes || null, updated_at: new Date().toISOString(),
    }).eq('id', id);
    setRequests(prev => prev.map(r => r.id === id ? { ...r, status, response_notes: responseNotes || null } : r));
    setRespondingId(null); setResponseNotes('');
  };

  const filtered = statusFilter === 'all' ? requests : requests.filter(r => r.status === statusFilter);
  const pendingCount = requests.filter(r => r.status === 'pending').length;

  return (
    <>
      <div className="flex items-center justify-between gap-3 mb-6 flex-wrap">
        <div className="flex items-center gap-3 flex-wrap">
          <select value={statusFilter} onChange={e => setStatusFilter(e.target.value as MaterialRequestStatus | 'all')}
            className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500">
            <option value="all">Tous les statuts</option>
            {(Object.entries(REQUEST_STATUS) as [MaterialRequestStatus, typeof REQUEST_STATUS[MaterialRequestStatus]][]).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          {pendingCount > 0 && (
            <span className="flex items-center gap-1.5 text-xs font-medium text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-xl">
              <AlertTriangle className="w-3.5 h-3.5" /> {pendingCount} en attente
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button onClick={fetchRequests} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
            <RefreshCw className="w-4 h-4" />
          </button>
          {canRequestMaterial && (
            <button onClick={() => setShowSubmitModal(true)}
              className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl text-sm font-medium transition-colors">
              <Plus className="w-4 h-4" /> Soumettre un besoin
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <PackageSearch className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun besoin de stock</p>
          {canRequestMaterial && (
            <button onClick={() => setShowSubmitModal(true)}
              className="mt-4 flex items-center gap-2 mx-auto bg-amber-50 hover:bg-amber-100 text-amber-700 px-4 py-2 rounded-xl text-sm font-medium transition-colors">
              <Send className="w-4 h-4" /> Soumettre votre premier besoin
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map(req => {
            const st = REQUEST_STATUS[req.status];
            return (
              <div key={req.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap mb-1">
                      <span className="font-mono text-xs text-orange-700 bg-orange-50 px-2 py-0.5 rounded">
                        {req.production_orders?.reference ?? '-'}
                      </span>
                      <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${st.bg} ${st.color}`}>{st.label}</span>
                      {req.delivery_slips?.reference && (
                        <span className="flex items-center gap-1 text-xs font-medium text-primary-700 bg-primary-50 px-2 py-0.5 rounded-full">
                          <FileText className="w-3 h-3" /> {req.delivery_slips.reference}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500">{req.production_orders?.title}</p>
                  </div>
                  <span className="text-xs text-slate-400 flex-shrink-0">{new Date(req.created_at).toLocaleDateString('fr-FR')}</span>
                </div>

                <div className="flex items-center gap-4 bg-slate-50 rounded-xl px-4 py-3 mb-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-semibold text-slate-800">{req.material_name}</p>
                    {req.notes && <p className="text-xs text-slate-500 mt-0.5">{req.notes}</p>}
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-lg font-bold text-slate-800">{unitsToPacks(req.quantity_needed, req.products)}</p>
                    <p className="text-xs text-slate-500">{req.unit}</p>
                  </div>
                </div>

                {req.response_notes && (
                  <div className="bg-blue-50 border border-blue-100 rounded-xl px-3 py-2 mb-3">
                    <p className="text-xs text-blue-700">{req.response_notes}</p>
                  </div>
                )}

                {/* Stock manager actions */}
                {canManageStock && req.status === 'pending' && (
                  <div className="space-y-3">
                    {respondingId === req.id && (
                      <textarea value={responseNotes} onChange={e => setResponseNotes(e.target.value)} rows={2}
                        placeholder="Notes de réponse (optionnel)..."
                        className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none" />
                    )}
                    <div className="flex gap-2 flex-wrap">
                      {respondingId !== req.id ? (
                        <>
                          <button onClick={() => setFulfillRequest(req)}
                            className="flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg transition-colors">
                            <Truck className="w-3.5 h-3.5" /> Livrer (créer BS)
                          </button>
                          <button onClick={() => { setRespondingId(req.id); setResponseNotes(''); }}
                            className="flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                            <Check className="w-3.5 h-3.5" /> Approuver
                          </button>
                          <button onClick={() => { setRespondingId(req.id); setResponseNotes(''); }}
                            className="flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors">
                            <XCircle className="w-3.5 h-3.5" /> Refuser
                          </button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => updateStatus(req.id, 'approved')}
                            className="flex items-center gap-1.5 text-xs font-medium text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors">
                            <Check className="w-3.5 h-3.5" /> Confirmer approbation
                          </button>
                          <button onClick={() => updateStatus(req.id, 'rejected')}
                            className="flex items-center gap-1.5 text-xs font-medium text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-lg transition-colors">
                            <XCircle className="w-3.5 h-3.5" /> Confirmer refus
                          </button>
                          <button onClick={() => setRespondingId(null)} className="text-xs text-slate-400 px-2 py-1.5">
                            <X className="w-3 h-3" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                {canManageStock && req.status === 'approved' && (
                  <div className="mt-2">
                    <button onClick={() => setFulfillRequest(req)}
                      className="flex items-center gap-1.5 text-xs font-medium text-green-700 bg-green-50 hover:bg-green-100 px-3 py-1.5 rounded-lg transition-colors">
                      <Truck className="w-3.5 h-3.5" /> Livrer (créer BS)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {showSubmitModal && (
        <SubmitRequestModal
          userId={userId}
          onSaved={() => { setShowSubmitModal(false); fetchRequests(); }}
          onClose={() => setShowSubmitModal(false)}
        />
      )}

      {fulfillRequest && (
        <FulfillModal
          request={fulfillRequest}
          userId={userId}
          onSaved={() => { setFulfillRequest(null); fetchRequests(); }}
          onClose={() => setFulfillRequest(null)}
        />
      )}
    </>
  );
}

// ─── Fulfill modal — creates Bon de sortie + deducts stock ────────────────────

function FulfillModal({ request, userId, onSaved, onClose }: {
  request: MaterialRequest;
  userId: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [currentStock, setCurrentStock] = useState<number | null>(null);
  const [qty, setQty] = useState(request.quantity_needed);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (request.product_id) {
      supabase.from('stock').select('quantity').eq('product_id', request.product_id).maybeSingle()
        .then(({ data }) => setCurrentStock((data as { quantity: number } | null)?.quantity ?? 0));
    }
  }, [request.product_id]);

  const linkedToStock = !!request.product_id;
  const stockInsufficient = linkedToStock && currentStock !== null && qty > currentStock;

  const handleConfirm = async () => {
    setSaving(true); setError(null);

    // 1. Create the delivery slip
    const { data: slip, error: slipErr } = await supabase
      .from('delivery_slips')
      .insert({
        user_id: userId,
        reference: '',
        destination: `Production — ${request.production_orders?.reference ?? ''}`,
        motif: 'Sortie matières production',
        notes: notes || null,
      })
      .select()
      .single();

    if (slipErr || !slip) {
      setError(slipErr?.message ?? 'Erreur lors de la création du bon de sortie');
      setSaving(false);
      return;
    }

    const slipId = (slip as { id: string }).id;

    // 2. Insert delivery slip item
    const { error: itemErr } = await supabase.from('delivery_slip_items').insert({
      slip_id: slipId,
      product_id: request.product_id ?? null,
      product_name: request.material_name,
      volume: request.unit,
      quantity: qty,
    });

    if (itemErr) {
      await supabase.from('delivery_slips').delete().eq('id', slipId);
      setError(`Erreur lors de l'ajout de l'article: ${itemErr.message}`);
      setSaving(false);
      return;
    }

    // 3. Deduct stock if product is linked to catalog
    if (linkedToStock && request.product_id) {
      const newQty = Math.max(0, (currentStock ?? 0) - qty);
      await supabase.from('stock').upsert(
        { user_id: userId, product_id: request.product_id, quantity: newQty, updated_at: new Date().toISOString() },
        { onConflict: 'product_id' }
      );
      await supabase.from('stock_movements').insert({
        user_id: userId,
        product_id: request.product_id,
        type: 'exit',
        quantity: qty,
        reason: `Sortie production — ${request.production_orders?.reference ?? ''}`,
        slip_id: slipId,
      });
    }

    // 4. Reload the slip to get the auto-generated reference
    const { data: slipFull } = await supabase
      .from('delivery_slips')
      .select('reference')
      .eq('id', slipId)
      .single();

    const bsRef = (slipFull as { reference: string } | null)?.reference ?? slipId;

    // 5. Update the material request
    await supabase.from('material_requests').update({
      status: 'fulfilled',
      delivery_slip_id: slipId,
      response_notes: `Livré — ${bsRef}${notes ? '. ' + notes : ''}`,
      updated_at: new Date().toISOString(),
    }).eq('id', request.id);

    onSaved();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-md flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Truck className="w-5 h-5 text-green-600" /> Livrer la matière
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="px-6 py-5 space-y-4">
          {/* Request info */}
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-amber-600 font-mono mb-0.5">{request.production_orders?.reference}</p>
                <p className="text-sm font-semibold text-slate-800">{request.material_name}</p>
                <p className="text-xs text-slate-500">Demandé : {unitsToPacks(request.quantity_needed, request.products)}</p>
              </div>
              {linkedToStock && currentStock !== null && (
                <div className="text-right">
                  <p className="text-xs text-slate-400">Stock actuel</p>
                  <p className={`text-lg font-bold ${currentStock < request.quantity_needed ? 'text-red-600' : 'text-green-700'}`}>
                    {unitsToPacks(currentStock, request.products)}
                  </p>
                  <p className="text-xs text-slate-400">{request.unit}</p>
                </div>
              )}
            </div>
          </div>

          {/* No catalog link warning */}
          {!linkedToStock && (
            <div className="bg-orange-50 border border-orange-200 rounded-xl px-4 py-3 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-orange-500 flex-shrink-0 mt-0.5" />
              <p className="text-xs text-orange-700">
                Cette matière n'est pas liée au catalogue produits. Le bon de sortie sera créé mais <strong>le stock ne sera pas déduit automatiquement</strong>.
              </p>
            </div>
          )}

          {/* Quantity input */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Quantité livrée</label>
            <div className="flex items-center gap-3">
              <input type="number" min={0.01} step={0.01} value={qty}
                onChange={e => setQty(Math.max(0.01, Number(e.target.value)))}
                className={`w-32 px-3 py-2.5 border rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-green-500 ${
                  stockInsufficient ? 'border-red-400 bg-red-50' : 'border-slate-200'
                }`} />
              <span className="text-sm text-slate-500">{request.unit}</span>
            </div>
            {stockInsufficient && (
              <p className="text-xs text-red-600 mt-1 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" />
                Quantité demandée supérieure au stock disponible ({unitsToPacks(currentStock, request.products)} {request.unit})
              </p>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Notes de livraison</label>
            <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
              placeholder="Observations, conditions de livraison..."
              className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-green-500 resize-none" />
          </div>

          {/* Info */}
          <div className="bg-green-50 border border-green-200 rounded-xl px-4 py-3">
            <p className="text-xs text-green-700 flex items-start gap-1.5">
              <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0 mt-0.5" />
              Un <strong>Bon de sortie</strong> sera automatiquement généré et{linkedToStock ? ' le stock sera déduit.' : ' cette livraison sera tracée.'}
            </p>
          </div>

          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertCircle className="w-4 h-4" />{error}
            </div>
          )}
        </div>

        <div className="px-6 pb-5 pt-2 border-t border-slate-100 flex gap-3">
          <button type="button" onClick={handleConfirm} disabled={saving}
            className="flex-1 bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2">
            <Truck className="w-4 h-4" />
            {saving ? 'Traitement...' : 'Confirmer la livraison'}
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

// ─── Submit request modal ─────────────────────────────────────────────────────

type CatalogProduct = {
  id: string; name: string; volume: string;
  units_per_packaging?: number | null;
  packaging_label?: string | null;
};

function packagingHint(qty: number, unitsPerPkg: number, label: string): string {
  const full = Math.floor(qty / unitsPerPkg);
  const rem = qty % unitsPerPkg;
  if (rem === 0) return `${full} ${label}${full > 1 ? 's' : ''}`;
  return `${full} ${label}${full > 1 ? 's' : ''} + ${rem} u. → ${full + 1} ${label}${full + 1 > 1 ? 's' : ''} ↑`;
}

function convertToPackaging(qty: number, unitsPerPkg: number): number {
  return Math.ceil(qty / unitsPerPkg);
}

function SubmitRequestModal({ userId, onSaved, onClose }: {
  userId: string;
  onSaved: () => void;
  onClose: () => void;
}) {
  type CatalogEntry = { key: string; product_id: string; name: string; qty: number; unit: string; rawQty?: number; rawUnit?: string };

  const [orders, setOrders] = useState<ProductionOrder[]>([]);
  const [selectedOrderId, setSelectedOrderId] = useState('');
  const [ofMaterials, setOfMaterials] = useState<ProductionOrderMaterial[]>([]);
  const [loadingMats, setLoadingMats] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);
  const [entries, setEntries] = useState<CatalogEntry[]>([]);
  const [addProductId, setAddProductId] = useState('');
  const [addQty, setAddQty] = useState(1);
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedCatalogProduct = catalogProducts.find(p => p.id === addProductId);
  const addHint = selectedCatalogProduct?.units_per_packaging && selectedCatalogProduct?.packaging_label
    ? packagingHint(addQty, selectedCatalogProduct.units_per_packaging, selectedCatalogProduct.packaging_label)
    : null;

  useEffect(() => {
    Promise.all([
      supabase.from('production_orders').select('id, reference, title, quantity_planned')
        .in('status', ['draft', 'in_progress']).order('created_at', { ascending: false }),
      supabase.from('products').select('id, name, volume, units_per_packaging, packaging_label')
        .neq('category', 'produit_fini').order('name'),
    ]).then(([oRes, pRes]) => {
      setOrders((oRes.data ?? []) as ProductionOrder[]);
      setCatalogProducts((pRes.data ?? []) as CatalogProduct[]);
    });
  }, []);

  useEffect(() => {
    if (!selectedOrderId) { setOfMaterials([]); setSelected(new Set()); return; }
    setLoadingMats(true);
    supabase.from('production_order_materials').select('*, products(*)')
      .eq('order_id', selectedOrderId)
      .then(({ data }) => {
        const mats = (data ?? []) as ProductionOrderMaterial[];
        setOfMaterials(mats);
        setSelected(new Set(mats.map(m => m.id)));
        const initQty: Record<string, number> = {};
        mats.forEach(m => { initQty[m.id] = m.quantity_needed; });
        setQuantities(initQty);
        setLoadingMats(false);
      });
  }, [selectedOrderId]);

  const toggleMat = (id: string) =>
    setSelected(prev => { const s = new Set(prev); s.has(id) ? s.delete(id) : s.add(id); return s; });

  const addEntry = () => {
    if (!addProductId) return;
    const p = catalogProducts.find(cp => cp.id === addProductId);
    if (!p) return;
    if (entries.some(e => e.product_id === addProductId)) return;
    const rawUnit = p.volume || 'unité';
    let finalQty = addQty;
    let finalUnit = rawUnit;
    if (p.units_per_packaging && p.packaging_label) {
      finalQty = convertToPackaging(addQty, p.units_per_packaging);
      finalUnit = p.packaging_label;
    }
    setEntries(prev => [...prev, {
      key: crypto.randomUUID(), product_id: p.id, name: p.name,
      qty: finalQty, unit: finalUnit,
      rawQty: addQty, rawUnit,
    }]);
    setAddProductId(''); setAddQty(1);
  };

  const ofSelected = ofMaterials.filter(m => selected.has(m.id));
  const totalItems = ofSelected.length + entries.length;
  const selectedOrder = orders.find(o => o.id === selectedOrderId);

  const handleSubmit = async () => {
    if (!selectedOrderId) { setError('Sélectionnez un ordre de fabrication'); return; }
    if (!totalItems) { setError('Ajoutez au moins une matière à demander'); return; }
    setSaving(true); setError(null);

    const { error: err } = await supabase.from('material_requests').insert([
      ...ofSelected.map(m => {
        const rawQty = quantities[m.id] ?? m.quantity_needed;
        const prod = m.products as { units_per_packaging?: number | null; packaging_label?: string | null } | null | undefined;
        const hasPkg = prod?.units_per_packaging && prod?.packaging_label;
        return {
          user_id: userId, order_id: selectedOrderId,
          product_id: m.product_id ?? null,
          material_name: m.material_name,
          quantity_needed: hasPkg ? convertToPackaging(rawQty, prod!.units_per_packaging!) : rawQty,
          unit: hasPkg ? prod!.packaging_label! : m.unit,
          notes: notes || null,
        };
      }),
      ...entries.map(e => ({
        user_id: userId, order_id: selectedOrderId,
        product_id: e.product_id,
        material_name: e.name,
        quantity_needed: e.qty,
        unit: e.unit, notes: notes || null,
      })),
    ]);

    if (err) { setError(err.message); setSaving(false); return; }
    onSaved();
  };

  const addableProducts = catalogProducts.filter(p =>
    !entries.some(e => e.product_id === p.id) &&
    !ofMaterials.some(m => m.product_id === p.id)
  );

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
          <h3 className="font-semibold text-slate-800 flex items-center gap-2">
            <Send className="w-5 h-5 text-amber-600" /> Soumettre un besoin au stock
          </h3>
          <button onClick={onClose}><X className="w-5 h-5 text-slate-400" /></button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
          {/* OF selector */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">Ordre de fabrication *</label>
            <select value={selectedOrderId} onChange={e => setSelectedOrderId(e.target.value)}
              className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-amber-500">
              <option value="">Sélectionner un OF...</option>
              {orders.map(o => (
                <option key={o.id} value={o.id}>{o.reference} — {o.title}</option>
              ))}
            </select>
            {orders.length === 0 && (
              <p className="text-xs text-slate-400 mt-1">Aucun OF en cours ou brouillon trouvé.</p>
            )}
          </div>

          {selectedOrderId && (
            <>
              {loadingMats ? (
                <div className="flex justify-center py-4">
                  <div className="w-5 h-5 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                </div>
              ) : ofMaterials.length > 0 && (
                <div>
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">Matières définies sur l'OF</p>
                  <div className="space-y-1.5">
                    {ofMaterials.map(m => {
                      const prod = m.products as { units_per_packaging?: number | null; packaging_label?: string | null } | null | undefined;
                      const hasPkg = prod?.units_per_packaging && prod?.packaging_label;
                      const rawQty = quantities[m.id] ?? m.quantity_needed;
                      const hint = hasPkg ? packagingHint(rawQty, prod!.units_per_packaging!, prod!.packaging_label!) : null;
                      return (
                      <label key={m.id} className={`flex flex-col rounded-xl px-3 py-2.5 cursor-pointer transition-colors ${
                        selected.has(m.id) ? 'bg-amber-50 border border-amber-200' : 'bg-slate-50 border border-slate-200 opacity-60'
                      }`}>
                        <div className="flex items-center gap-3">
                          <input type="checkbox" checked={selected.has(m.id)} onChange={() => toggleMat(m.id)}
                            className="rounded accent-amber-500" />
                          <span className="text-sm font-medium text-slate-800 flex-1">{m.material_name}</span>
                          <input
                            type="number" min={0.01} step={0.01}
                            value={quantities[m.id] ?? m.quantity_needed}
                            onChange={e => setQuantities(q => ({ ...q, [m.id]: parseFloat(e.target.value) || m.quantity_needed }))}
                            onClick={e => e.stopPropagation()}
                            disabled={!selected.has(m.id)}
                            className="w-20 px-2 py-1 border border-slate-200 rounded-lg text-sm text-center focus:outline-none focus:ring-2 focus:ring-amber-500 disabled:opacity-40"
                          />
                          <span className="text-xs text-slate-500 w-10 flex-shrink-0">{m.unit}</span>
                        </div>
                        {hint && selected.has(m.id) && (
                          <p className="text-xs text-amber-700 mt-1.5 ml-6 flex items-center gap-1">
                            <span className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">{hint}</span>
                          </p>
                        )}
                      </label>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Additional catalog items */}
              <div>
                <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2">
                  {ofMaterials.length > 0 ? 'Ajouter un article du catalogue' : 'Articles à demander'}
                </p>
                {entries.length > 0 && (
                  <div className="space-y-1.5 mb-3">
                    {entries.map(e => (
                      <div key={e.key} className="flex items-center gap-2 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                        <div className="flex-1 min-w-0">
                          <span className="text-sm text-slate-700">{e.name}</span>
                          {e.rawQty !== undefined && e.rawUnit && e.rawUnit !== e.unit && (
                            <p className="text-xs text-slate-400">{e.rawQty} {e.rawUnit}</p>
                          )}
                        </div>
                        <span className="text-sm font-bold text-amber-700 flex-shrink-0">{e.qty} {e.unit}</span>
                        <button type="button" onClick={() => setEntries(p => p.filter(x => x.key !== e.key))}
                          className="text-slate-300 hover:text-red-500 transition-colors">
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                <div className="flex gap-2">
                  <select value={addProductId} onChange={e => {
                    setAddProductId(e.target.value);
                    if (e.target.value) setAddQty(1);
                  }}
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
                {addHint && addProductId && (
                  <p className="text-xs text-amber-700 mt-1.5 flex items-center gap-1">
                    <span className="font-mono bg-amber-100 px-1.5 py-0.5 rounded">{addHint}</span>
                  </p>
                )}
              </div>

              {selectedOrder && totalItems > 0 && (
                <div className="bg-orange-50 border border-orange-100 rounded-xl px-4 py-3 text-xs text-orange-700">
                  {totalItems} matière{totalItems > 1 ? 's' : ''} pour l'OF{' '}
                  <span className="font-mono font-semibold">{selectedOrder.reference}</span>{' '}
                  seront envoyées au gestionnaire de stock.
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Précisions / urgence</label>
                <textarea value={notes} onChange={e => setNotes(e.target.value)} rows={2}
                  placeholder="Ex: Besoin urgent pour lundi..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 resize-none" />
              </div>
            </>
          )}

          {error && (
            <div className="bg-red-50 text-red-700 text-xs rounded-xl p-3 border border-red-100 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4" />{error}
            </div>
          )}
        </div>

        <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3">
          <button type="button" onClick={handleSubmit} disabled={saving}
            className="flex-1 bg-amber-600 hover:bg-amber-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50 flex items-center justify-center gap-2">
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
