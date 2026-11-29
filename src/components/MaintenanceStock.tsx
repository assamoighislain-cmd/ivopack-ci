import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Product, Stock, StockMovement } from '../lib/types';
import {
  Package, ArrowDownCircle, ArrowUpCircle, Plus, Search,
  History, X, Check, SlidersHorizontal, AlertTriangle, Wrench,
} from 'lucide-react';
import { getPackInfo, formatUnitsAsPacks, packsToUnits } from '../lib/packUtils';

interface StockRow {
  product: Product;
  stock: Stock | null;
}

interface Props {
  canEdit: boolean;
}

export default function MaintenanceStock({ canEdit }: Props) {
  const { user } = useAuth();
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');

  // Inline threshold editing
  const [editingThreshold, setEditingThreshold] = useState<string | null>(null);
  const [thresholdValue, setThresholdValue] = useState(10);

  // Movement modal
  const [showMovement, setShowMovement] = useState(false);
  const [movementProduct, setMovementProduct] = useState<string>('');
  const [movementType, setMovementType] = useState<'entry' | 'exit'>('entry');
  const [movementQty, setMovementQty] = useState(1);
  const [movementPackQty, setMovementPackQty] = useState(1);
  const [movementReason, setMovementReason] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add/edit product modal
  const [showProductForm, setShowProductForm] = useState(false);
  const [editProductId, setEditProductId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({ name: '', volume: '', unit_cost: '' });
  const [productSaving, setProductSaving] = useState(false);
  const [productError, setProductError] = useState<string | null>(null);

  // History modal
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const fetchStock = useCallback(async () => {
    setLoading(true);
    const [productsRes, stockRes] = await Promise.all([
      supabase.from('products').select('*').eq('category', 'piece_rechange').order('name'),
      supabase.from('stock').select('*'),
    ]);

    const products = (productsRes.data ?? []) as Product[];
    const stocks = (stockRes.data ?? []) as Stock[];

    setStockRows(products.map(p => ({
      product: p,
      stock: stocks.find(s => s.product_id === p.id) ?? null,
    })));
    setLoading(false);
  }, []);

  useEffect(() => { fetchStock(); }, [fetchStock]);

  const openMovement = (productId: string, type: 'entry' | 'exit') => {
    setMovementProduct(productId);
    setMovementType(type);
    setMovementQty(1);
    setMovementPackQty(1);
    setMovementReason('');
    setError(null);
    setShowMovement(true);
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !movementProduct) return;
    setSaving(true);
    setError(null);

    const existing = stockRows.find(r => r.product.id === movementProduct);
    const currentQty = existing?.stock?.quantity ?? 0;

    if (movementType === 'exit' && movementQty > currentQty) {
      const prod = stockRows.find(r => r.product.id === movementProduct)?.product;
      setError(`Stock insuffisant. Disponible: ${formatUnitsAsPacks(currentQty, prod)}`);
      setSaving(false);
      return;
    }

    const newQty = movementType === 'entry' ? currentQty + movementQty : currentQty - movementQty;

    const { error: stockError } = await supabase
      .from('stock')
      .upsert({
        user_id: user.id,
        product_id: movementProduct,
        quantity: newQty,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'product_id' });

    if (stockError) { setError(stockError.message); setSaving(false); return; }

    await supabase.from('stock_movements').insert({
      user_id: user.id,
      product_id: movementProduct,
      type: movementType,
      quantity: movementQty,
      reason: movementReason || null,
    });

    setShowMovement(false);
    fetchStock();
    setSaving(false);
  };

  const openHistory = async (product: Product) => {
    setHistoryProduct(product);
    setHistoryLoading(true);
    const { data } = await supabase
      .from('stock_movements')
      .select('*')
      .eq('product_id', product.id)
      .order('created_at', { ascending: false })
      .limit(100);
    if (data) setMovements(data as StockMovement[]);
    setHistoryLoading(false);
  };

  const openAddProduct = () => {
    setEditProductId(null);
    setProductForm({ name: '', volume: '', unit_cost: '' });
    setProductError(null);
    setShowProductForm(true);
  };

  const openEditProduct = (product: Product) => {
    setEditProductId(product.id);
    setProductForm({
      name: product.name,
      volume: product.volume,
      unit_cost: product.unit_cost != null ? String(product.unit_cost) : '',
    });
    setProductError(null);
    setShowProductForm(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (!productForm.name.trim()) { setProductError('Le nom est requis.'); return; }
    setProductSaving(true);
    setProductError(null);

    const payload = {
      name: productForm.name.trim(),
      volume: productForm.volume.trim() || 'N/A',
      unit_cost: productForm.unit_cost !== '' ? Number(productForm.unit_cost) : null,
      category: 'piece_rechange' as const,
      price: 0,
    };

    if (editProductId) {
      const { error } = await supabase.from('products').update(payload).eq('id', editProductId);
      if (error) { setProductError(error.message); setProductSaving(false); return; }
    } else {
      const { error } = await supabase.from('products').insert({ ...payload, user_id: user.id });
      if (error) { setProductError(error.message); setProductSaving(false); return; }
    }

    setShowProductForm(false);
    setProductSaving(false);
    fetchStock();
  };

  const saveThreshold = async (productId: string) => {
    await supabase.from('products').update({ stock_threshold: thresholdValue }).eq('id', productId);
    setStockRows(prev => prev.map(r =>
      r.product.id === productId ? { ...r, product: { ...r.product, stock_threshold: thresholdValue } } : r
    ));
    setEditingThreshold(null);
  };

  const filtered = stockRows.filter(r =>
    !search || r.product.name.toLowerCase().includes(search.toLowerCase()) || r.product.volume.toLowerCase().includes(search.toLowerCase())
  );

  const lowStock = stockRows.filter(r => (r.stock?.quantity ?? 0) <= (r.product.stock_threshold ?? 10) && (r.stock?.quantity ?? 0) > 0).length;
  const criticalStock = stockRows.filter(r => (r.stock?.quantity ?? 0) === 0).length;

  return (
    <div className="animate-fade-in">
      {/* Summary bar */}
      <div className="grid grid-cols-3 gap-3 mb-6">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <p className="text-xs text-slate-500 mb-1">Références</p>
          <p className="text-2xl font-bold text-slate-800">{stockRows.length}</p>
        </div>
        <div className={`rounded-xl border-2 p-4 ${lowStock > 0 ? 'bg-amber-50 border-amber-200' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-1.5 mb-1">
            <AlertTriangle className={`w-3.5 h-3.5 ${lowStock > 0 ? 'text-amber-500' : 'text-slate-300'}`} />
            <p className="text-xs text-slate-500">Stock bas</p>
          </div>
          <p className={`text-2xl font-bold ${lowStock > 0 ? 'text-amber-700' : 'text-slate-400'}`}>{lowStock}</p>
        </div>
        <div className={`rounded-xl border-2 p-4 ${criticalStock > 0 ? 'bg-red-50 border-red-200' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-1.5 mb-1">
            <AlertTriangle className={`w-3.5 h-3.5 ${criticalStock > 0 ? 'text-red-500' : 'text-slate-300'}`} />
            <p className="text-xs text-slate-500">Rupture</p>
          </div>
          <p className={`text-2xl font-bold ${criticalStock > 0 ? 'text-red-700' : 'text-slate-400'}`}>{criticalStock}</p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-5">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
          <input
            type="text"
            placeholder="Rechercher une pièce..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-transparent transition-all"
          />
        </div>
        {canEdit && (
          <button
            onClick={openAddProduct}
            className="flex items-center gap-2 px-4 py-2.5 bg-teal-600 text-white text-sm font-medium rounded-xl hover:bg-teal-700 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Nouvelle pièce
          </button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Wrench className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">
            {stockRows.length === 0 ? 'Aucune pièce de rechange enregistrée' : 'Aucun résultat'}
          </p>
          {canEdit && stockRows.length === 0 && (
            <button
              onClick={openAddProduct}
              className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-teal-600 text-white text-sm font-medium rounded-xl hover:bg-teal-700 transition-colors"
            >
              <Plus className="w-4 h-4" /> Ajouter une pièce
            </button>
          )}
        </div>
      ) : (
        <div className="grid gap-3">
          {filtered.map(({ product, stock }) => {
            const qty = stock?.quantity ?? 0;
            const threshold = product.stock_threshold ?? 10;
            const isLow = qty > 0 && qty <= threshold;
            const isCritical = qty === 0;
            const isEditingThis = editingThreshold === product.id;

            return (
              <div
                key={product.id}
                className={`bg-white rounded-xl border p-4 transition-all ${
                  isCritical ? 'border-red-300 bg-red-50/30' : isLow ? 'border-amber-300 bg-amber-50/20' : 'border-slate-200'
                }`}
              >
                <div className="flex items-center justify-between gap-4">
                  {/* Left: product info */}
                  <div
                    className="flex items-center gap-3 min-w-0 cursor-pointer group"
                    onClick={() => openHistory(product)}
                    title="Voir l'historique"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                      isCritical ? 'bg-red-100' : isLow ? 'bg-amber-100' : 'bg-teal-100'
                    }`}>
                      <Wrench className={`w-5 h-5 ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-teal-600'}`} />
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-800 truncate group-hover:text-teal-600 transition-colors">
                        {product.name}
                      </h3>
                      <div className="flex items-center gap-2 flex-wrap mt-0.5">
                        {product.volume && product.volume !== 'N/A' && (
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
                            {product.volume}
                          </span>
                        )}
                        {product.unit_cost != null && product.unit_cost > 0 && (
                          <span className="text-xs text-slate-400">
                            {product.unit_cost.toLocaleString('fr-FR')} FCFA/u
                          </span>
                        )}
                        <span className="text-xs text-slate-400 flex items-center gap-0.5 group-hover:text-teal-500 transition-colors">
                          <History className="w-3 h-3" /> Journal
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Right: qty + controls */}
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <div className="text-right">
                      <p className={`text-2xl font-bold leading-none ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                        {formatUnitsAsPacks(qty, product)}
                      </p>
                      <div className="flex items-center justify-end gap-1 mt-1">
                        {isEditingThis ? (
                          <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                            <input
                              type="number" min={0} value={thresholdValue} autoFocus
                              onChange={e => setThresholdValue(Number(e.target.value) || 0)}
                              onKeyDown={e => {
                                if (e.key === 'Enter') saveThreshold(product.id);
                                if (e.key === 'Escape') setEditingThreshold(null);
                              }}
                              className="w-14 text-xs text-center border border-teal-300 rounded-lg px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-teal-500"
                            />
                            <button onClick={() => saveThreshold(product.id)} className="text-green-600 hover:text-green-700">
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={() => setEditingThreshold(null)} className="text-slate-400 hover:text-slate-600">
                              <X className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => { setEditingThreshold(product.id); setThresholdValue(threshold); }}
                            className="text-xs text-slate-400 hover:text-slate-600 flex items-center gap-0.5 transition-colors"
                            title="Modifier le seuil d'alerte"
                          >
                            <SlidersHorizontal className="w-3 h-3" /> seuil: {threshold}
                          </button>
                        )}
                      </div>
                    </div>

                    {canEdit && (
                      <div className="flex flex-col gap-1">
                        <button
                          onClick={() => openMovement(product.id, 'entry')}
                          className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                          title="Entrée stock"
                        >
                          <ArrowDownCircle className="w-5 h-5" />
                        </button>
                        <button
                          onClick={() => openMovement(product.id, 'exit')}
                          disabled={qty === 0}
                          className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg transition-colors disabled:opacity-30"
                          title="Sortie stock"
                        >
                          <ArrowUpCircle className="w-5 h-5" />
                        </button>
                      </div>
                    )}

                    {canEdit && (
                      <button
                        onClick={() => openEditProduct(product)}
                        className="p-1.5 text-slate-400 hover:text-teal-600 hover:bg-teal-50 rounded-lg transition-colors"
                        title="Modifier la pièce"
                      >
                        <Package className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                {isCritical && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-red-600 bg-red-50 rounded-lg px-3 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    Rupture de stock — réapprovisionner
                  </div>
                )}
                {isLow && !isCritical && (
                  <div className="mt-3 flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 rounded-lg px-3 py-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 flex-shrink-0" />
                    Stock bas — {formatUnitsAsPacks(qty, product)} restant
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Movement modal */}
      {showMovement && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowMovement(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-800 mb-4">
              {movementType === 'entry' ? 'Entrée de stock' : 'Sortie de stock'}
            </h2>
            <form onSubmit={handleMovement} className="space-y-4">
              <div className="bg-slate-50 rounded-xl p-3 flex items-center gap-3">
                <Wrench className="w-5 h-5 text-teal-600" />
                <span className="text-sm font-medium text-slate-800">
                  {stockRows.find(r => r.product.id === movementProduct)?.product.name ?? 'Pièce'}
                </span>
                <span className="text-xs text-slate-500 ml-auto">
                  Stock: {formatUnitsAsPacks(stockRows.find(r => r.product.id === movementProduct)?.stock?.quantity ?? 0, stockRows.find(r => r.product.id === movementProduct)?.product)}
                </span>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Quantité *</label>
                {(() => {
                  const prod = stockRows.find(r => r.product.id === movementProduct)?.product;
                  const pi = getPackInfo(prod);
                  if (!pi) return (
                    <input
                      type="number" min={1} value={movementQty}
                      onChange={e => setMovementQty(Number(e.target.value) || 1)}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  );
                  return (
                    <div className="flex items-center gap-3">
                      <input
                        type="number" min={1} value={movementPackQty}
                        onChange={e => {
                          const v = Number(e.target.value) || 1;
                          setMovementPackQty(v);
                          setMovementQty(packsToUnits(v, prod));
                        }}
                        className="w-32 px-4 py-2.5 border border-slate-200 rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-teal-500"
                      />
                      <span className="text-sm text-slate-500">{pi.packLabel}{movementPackQty > 1 ? 's' : ''}</span>
                      <span className="text-xs text-slate-400 ml-auto">= {movementQty} {prod?.volume || 'u.'}</span>
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Motif</label>
                <input
                  type="text" value={movementReason}
                  onChange={e => setMovementReason(e.target.value)}
                  placeholder={movementType === 'entry' ? 'Réception, commande...' : 'Utilisation, casse...'}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}
              <div className="flex gap-3 pt-2">
                <button
                  type="submit" disabled={saving}
                  className={`flex-1 text-white font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 ${
                    movementType === 'entry' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  {movementType === 'entry' ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                  {movementType === 'entry' ? 'Ajouter au stock' : 'Retirer du stock'}
                </button>
                <button
                  type="button" onClick={() => setShowMovement(false)}
                  className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / edit product modal */}
      {showProductForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowProductForm(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-800 mb-5">
              {editProductId ? 'Modifier la pièce' : 'Nouvelle pièce de rechange'}
            </h2>
            <form onSubmit={handleSaveProduct} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Désignation *</label>
                <input
                  type="text" value={productForm.name} required autoFocus
                  onChange={e => setProductForm(p => ({ ...p, name: e.target.value }))}
                  placeholder="Ex: Roulement 6205, Joint torique..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Référence / Unité</label>
                <input
                  type="text" value={productForm.volume}
                  onChange={e => setProductForm(p => ({ ...p, volume: e.target.value }))}
                  placeholder="Ex: REF-001, pièce, litre..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Coût unitaire (FCFA)</label>
                <input
                  type="number" min={0} value={productForm.unit_cost}
                  onChange={e => setProductForm(p => ({ ...p, unit_cost: e.target.value }))}
                  placeholder="0"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-teal-500"
                />
              </div>
              {productError && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{productError}</div>}
              <div className="flex gap-3 pt-2">
                <button
                  type="submit" disabled={productSaving}
                  className="flex-1 bg-teal-600 text-white font-medium py-2.5 rounded-xl hover:bg-teal-700 transition-colors disabled:opacity-50"
                >
                  {editProductId ? 'Enregistrer' : 'Ajouter'}
                </button>
                <button
                  type="button" onClick={() => setShowProductForm(false)}
                  className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* History modal */}
      {historyProduct && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setHistoryProduct(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Journal des mouvements</h2>
                <p className="text-sm text-slate-500 mt-0.5">{historyProduct.name}</p>
              </div>
              <button onClick={() => setHistoryProduct(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {historyLoading ? (
              <div className="flex items-center justify-center py-14">
                <div className="w-8 h-8 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : movements.length === 0 ? (
              <p className="text-center text-slate-400 py-14 text-sm">Aucun mouvement enregistré</p>
            ) : (
              <div className="flex-1 overflow-y-auto px-6 py-4 space-y-2">
                {movements.map(m => (
                  <div key={m.id} className="flex items-center gap-3 p-3 bg-slate-50 rounded-xl">
                    <div className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
                      m.type === 'entry' ? 'bg-green-100' : 'bg-red-100'
                    }`}>
                      {m.type === 'entry'
                        ? <ArrowDownCircle className="w-4 h-4 text-green-600" />
                        : <ArrowUpCircle className="w-4 h-4 text-red-600" />
                      }
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-slate-800">
                        {m.type === 'entry' ? 'Entrée' : 'Sortie'}
                      </p>
                      {m.reason && <p className="text-xs text-slate-500 truncate">{m.reason}</p>}
                    </div>
                    <div className="text-right flex-shrink-0">
                      <p className={`text-sm font-bold ${m.type === 'entry' ? 'text-green-700' : 'text-red-700'}`}>
                        {m.type === 'entry' ? '+' : '-'}{formatUnitsAsPacks(m.quantity, historyProduct)}
                      </p>
                      <p className="text-xs text-slate-400">
                        {new Date(m.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: '2-digit' })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="px-6 pb-5 pt-3 border-t border-slate-100">
              <button
                onClick={() => setHistoryProduct(null)}
                className="w-full px-5 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
