import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Product, Stock, StockMovement, ProductCategory, ProductCategoryConfig } from '../lib/types';
import { Package, ArrowDownCircle, ArrowUpCircle, Plus, Search, History, X, FileText, Check, SlidersHorizontal, BookOpen } from 'lucide-react';
import { getPackInfo, unitsToPacks, packsToUnits, packLabelFor } from '../lib/packUtils';
import BonsDeSortieTab from './BonsDeSortieTab';
import BonsEntreeTab from './BonsEntreeTab';
import InventaireTab from './InventaireTab';

interface StockRow {
  product: Product;
  stock: Stock | null;
}

interface JournalEntry {
  id: string;
  product: Product;
  type: 'entry' | 'exit';
  quantity: number;
  reason: string | null;
  slip_ref: string | null;
  created_at: string;
}

type Tab = 'stock' | 'journal' | 'entrees' | 'sorties' | 'inventaire';

export default function StockList() {
  const { user, role } = useAuth();
  const isReadOnly = role === 'agent_production';
  const [activeTab, setActiveTab] = useState<Tab>('stock');
  const [stockRows, setStockRows] = useState<StockRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'all'>('all');
  const [categories, setCategories] = useState<ProductCategoryConfig[]>([]);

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

  // Per-product history modal
  const [historyProduct, setHistoryProduct] = useState<Product | null>(null);
  const [movements, setMovements] = useState<StockMovement[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Journal tab data
  const [journalEntries, setJournalEntries] = useState<JournalEntry[]>([]);
  const [journalLoading, setJournalLoading] = useState(false);
  const [journalSearch, setJournalSearch] = useState('');
  const [journalCategoryFilter, setJournalCategoryFilter] = useState<ProductCategory | 'all'>('all');
  const [journalTypeFilter, setJournalTypeFilter] = useState<'all' | 'entry' | 'exit'>('all');
  const [journalDateFilter, setJournalDateFilter] = useState('');

  const fetchJournal = useCallback(async () => {
    setJournalLoading(true);
    const [productsRes, movementsRes] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('stock_movements')
        .select('id, product_id, type, quantity, reason, created_at, delivery_slips(reference), entry_slips(reference)')
        .order('created_at', { ascending: false }),
    ]);
    const products = (productsRes.data ?? []) as Product[];
    const productMap: Record<string, Product> = {};
    products.forEach(p => { productMap[p.id] = p; });

    const movements = (movementsRes.data ?? []) as unknown as (StockMovement & {
      delivery_slips?: { reference: string } | null;
      entry_slips?: { reference: string } | null;
    })[];

    const entries: JournalEntry[] = movements
      .filter(m => m.product_id && productMap[m.product_id])
      .map(m => ({
        id: m.id,
        product: productMap[m.product_id],
        type: m.type,
        quantity: m.quantity,
        reason: m.reason,
        slip_ref: (m.delivery_slips as unknown as { reference: string } | null)?.reference
          ?? (m.entry_slips as unknown as { reference: string } | null)?.reference
          ?? null,
        created_at: m.created_at,
      }));
    setJournalEntries(entries);
    setJournalLoading(false);
  }, []);

  const fetchStock = useCallback(async () => {
    setLoading(true);
    const [productsRes, stockRes, catRes] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('stock').select('*, products(*)'),
      supabase.from('product_categories').select('*').order('sort_order'),
    ]);
    if (catRes.data) setCategories(catRes.data as ProductCategoryConfig[]);

    const products = (productsRes.data ?? []) as Product[];
    const stocks = (stockRes.data ?? []) as Stock[];

    setStockRows(products.map(p => ({
      product: p,
      stock: stocks.find(s => s.product_id === p.id) ?? null,
    })));
    setLoading(false);
  }, []);

  useEffect(() => { fetchStock(); }, [fetchStock]);
  useEffect(() => { if (activeTab === 'journal') fetchJournal(); }, [activeTab, fetchJournal]);

  const openMovement = (productId: string, type: 'entry' | 'exit') => {
    setMovementProduct(productId);
    setMovementType(type);
    setMovementPackQty(1);
    const prod = stockRows.find(r => r.product.id === productId)?.product;
    setMovementQty(packsToUnits(1, prod));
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
      setError(`Stock insuffisant. Disponible: ${currentQty}`);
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

    if (stockError) {
      setError(stockError.message);
      setSaving(false);
      return;
    }

    const { error: moveError } = await supabase.from('stock_movements').insert({
      user_id: user.id,
      product_id: movementProduct,
      type: movementType,
      quantity: movementQty,
      reason: movementReason || null,
    });

    if (moveError) {
      setError(moveError.message);
      setSaving(false);
      return;
    }

    setShowMovement(false);
    fetchStock();
    setSaving(false);
  };

  const openHistory = async (product: Product) => {
    setHistoryProduct(product);
    setHistoryLoading(true);
    const { data } = await supabase
      .from('stock_movements')
      .select('*, delivery_slips(reference), entry_slips(reference)')
      .eq('product_id', product.id)
      .order('created_at', { ascending: false })
      .limit(100);
    if (data) setMovements(data as StockMovement[]);
    setHistoryLoading(false);
  };

  const filtered = stockRows.filter(r => {
    const matchSearch = !search || r.product.name.toLowerCase().includes(search.toLowerCase()) || r.product.volume.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === 'all' || r.product.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const totalStock = stockRows.reduce((s, r) => s + (r.stock?.quantity ?? 0), 0);
  const lowStock = stockRows.filter(r => (r.stock?.quantity ?? 0) <= (r.product.stock_threshold ?? 10)).length;

  const saveThreshold = async (productId: string) => {
    await supabase.from('products').update({ stock_threshold: thresholdValue }).eq('id', productId);
    setStockRows(prev => prev.map(r =>
      r.product.id === productId ? { ...r, product: { ...r.product, stock_threshold: thresholdValue } } : r
    ));
    setEditingThreshold(null);
  };

  return (
    <div className="animate-fade-in">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Stock</h1>
          <p className="text-slate-500 text-sm mt-0.5">
            {totalStock} articles en stock&nbsp;—&nbsp;
            {lowStock > 0
              ? <span className="text-amber-600">{lowStock} en stock bas</span>
              : <span className="text-green-600">Stock OK</span>
            }
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 mb-6 bg-slate-100 p-1 rounded-xl w-fit">
        <button
          onClick={() => { setActiveTab('stock'); fetchStock(); }}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeTab === 'stock' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          Niveaux de stock
        </button>
        <button
          onClick={() => setActiveTab('journal')}
          className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${activeTab === 'journal' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
        >
          <BookOpen className="w-3.5 h-3.5" />
          Journal
        </button>
        {!isReadOnly && (
          <>
            <button
              onClick={() => setActiveTab('entrees')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${activeTab === 'entrees' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <FileText className="w-3.5 h-3.5" />
              Bons d'entree
            </button>
            <button
              onClick={() => setActiveTab('sorties')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${activeTab === 'sorties' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <FileText className="w-3.5 h-3.5" />
              Bons de sortie
            </button>
            <button
              onClick={() => setActiveTab('inventaire')}
              className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors flex items-center gap-1.5 ${activeTab === 'inventaire' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'}`}
            >
              <FileText className="w-3.5 h-3.5" />
              Inventaire
            </button>
          </>
        )}
      </div>

      {activeTab === 'journal' ? (
        <>
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher un produit..."
                value={journalSearch}
                onChange={e => setJournalSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              />
            </div>
            <select
              value={journalTypeFilter}
              onChange={e => setJournalTypeFilter(e.target.value as 'all' | 'entry' | 'exit')}
              className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">Entrées + Sorties</option>
              <option value="entry">Entrées uniquement</option>
              <option value="exit">Sorties uniquement</option>
            </select>
            <select
              value={journalCategoryFilter}
              onChange={e => setJournalCategoryFilter(e.target.value as ProductCategory | 'all')}
              className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">Toutes catégories</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.key}>{cat.label}</option>
              ))}
            </select>
            <input
              type="date"
              value={journalDateFilter}
              onChange={e => setJournalDateFilter(e.target.value)}
              className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            />
          </div>

          {journalLoading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50">
                      <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Date</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Produit</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider hidden sm:table-cell">Catégorie</th>
                      <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Type</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider hidden md:table-cell">Motif</th>
                      <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider hidden lg:table-cell">Source</th>
                      <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Quantité</th>
                    </tr>
                  </thead>
                  <tbody>
                    {journalEntries
                      .filter(e => {
                        const matchSearch = !journalSearch || e.product.name.toLowerCase().includes(journalSearch.toLowerCase());
                        const matchCat = journalCategoryFilter === 'all' || e.product.category === journalCategoryFilter;
                        const matchType = journalTypeFilter === 'all' || e.type === journalTypeFilter;
                        const matchDate = !journalDateFilter || e.created_at.slice(0, 10) === journalDateFilter;
                        return matchSearch && matchCat && matchType && matchDate;
                      })
                      .map(e => {
                        const catMeta = categories.find(c => c.key === e.product.category);
                        return (
                          <tr key={e.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
                            <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                              {new Date(e.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                              <span className="text-xs text-slate-400 ml-1">
                                {new Date(e.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-2">
                                <Package className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                <div className="min-w-0">
                                  <p className="text-sm font-medium text-slate-800 truncate">{e.product.name}</p>
                                  <p className="text-xs text-slate-400">{e.product.volume}</p>
                                </div>
                              </div>
                            </td>
                            <td className="px-4 py-3 hidden sm:table-cell">
                              <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${catMeta?.bg ?? 'bg-slate-100'} ${catMeta?.color ?? 'text-slate-600'}`}>
                                {catMeta?.label ?? e.product.category}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-center">
                              <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                                e.type === 'entry' ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'
                              }`}>
                                {e.type === 'entry' ? (
                                  <span className="inline-flex items-center gap-1"><ArrowDownCircle className="w-3 h-3" /> Entree</span>
                                ) : (
                                  <span className="inline-flex items-center gap-1"><ArrowUpCircle className="w-3 h-3" /> Sortie</span>
                                )}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-sm text-slate-600 hidden md:table-cell max-w-xs truncate">
                              {e.reason ?? <span className="text-slate-300">—</span>}
                            </td>
                            <td className="px-4 py-3 hidden lg:table-cell">
                              {e.slip_ref ? (
                                <span className="text-xs font-mono text-primary-600 bg-primary-50 px-2 py-0.5 rounded">
                                  {e.slip_ref}
                                </span>
                              ) : <span className="text-slate-300 text-xs">—</span>}
                            </td>
                            <td className={`px-4 py-3 text-right text-sm font-bold ${
                              e.type === 'entry' ? 'text-green-700' : 'text-red-700'
                            }`}>
                              {e.type === 'entry' ? '+' : '−'}{unitsToPacks(e.quantity, e.product)}
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : activeTab === 'entrees' ? (
        <BonsEntreeTab />
      ) : activeTab === 'sorties' ? (
        <BonsDeSortieTab />
      ) : activeTab === 'inventaire' ? (
        <InventaireTab />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row gap-3 mb-6">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                type="text"
                placeholder="Rechercher un produit..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
              />
            </div>
            <select
              value={categoryFilter}
              onChange={e => setCategoryFilter(e.target.value as ProductCategory | 'all')}
              className="px-3 py-2.5 border border-slate-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-primary-500"
            >
              <option value="all">Toutes catégories</option>
              {categories.map(cat => (
                <option key={cat.id} value={cat.key}>{cat.label}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-20">
              <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 text-sm">Aucun produit en stock</p>
            </div>
          ) : (
          <div className="grid gap-3">
              {filtered.map(({ product, stock }) => {
                const qty = stock?.quantity ?? 0;
                const threshold = product.stock_threshold ?? 10;
                const isLow = qty <= threshold;
                const isCritical = qty <= 0;
                const catMeta = categories.find(c => c.key === product.category);
                const isEditingThis = editingThreshold === product.id;
                return (
                  <div
                    key={product.id}
                    className={`bg-white rounded-xl border p-4 transition-all ${
                      isCritical ? 'border-red-300 bg-red-50/30' : isLow ? 'border-amber-300' : 'border-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div
                        className="flex items-center gap-3 min-w-0 cursor-pointer group"
                        onClick={() => openHistory(product)}
                        title="Voir l'historique des mouvements"
                      >
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          isCritical ? 'bg-red-100' : isLow ? 'bg-amber-100' : 'bg-primary-100'
                        }`}>
                          <Package className={`w-5 h-5 ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-primary-600'}`} />
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-semibold text-slate-800 truncate group-hover:text-primary-600 transition-colors">{product.name}</h3>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="inline-flex px-2 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">{product.volume}</span>
                            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${catMeta?.bg ?? 'bg-slate-100'} ${catMeta?.color ?? 'text-slate-600'}`}>
                              {catMeta?.label ?? product.category}
                            </span>
                            <span className="text-xs text-slate-400 flex items-center gap-0.5 group-hover:text-primary-500 transition-colors">
                              <History className="w-3 h-3" /> Journal
                            </span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 flex-shrink-0">
                        <div className="text-right">
                          {product.category === 'produit_fini' && product.bottles_per_pack ? (
                            <>
                              <p className={`text-2xl font-bold ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                                {Math.floor(qty / product.bottles_per_pack)}
                                <span className="text-sm font-medium ml-1">packs</span>
                              </p>
                              {qty % product.bottles_per_pack > 0 && (
                                <p className="text-xs text-slate-500">+ {qty % product.bottles_per_pack} btl</p>
                              )}
                              <p className="text-xs text-slate-400">{qty} bouteilles</p>
                            </>
                          ) : product.category === 'matiere_premiere' && product.units_per_packaging && product.packaging_label ? (
                            <>
                              <p className={`text-2xl font-bold ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                                {Math.floor(qty / product.units_per_packaging)}
                                <span className="text-sm font-medium ml-1">{product.packaging_label}{Math.floor(qty / product.units_per_packaging) > 1 ? 's' : ''}</span>
                              </p>
                              {qty % product.units_per_packaging > 0 && (
                                <p className="text-xs text-slate-500">+ {qty % product.units_per_packaging} {product.volume || 'u'}</p>
                              )}
                              <p className="text-xs text-slate-400">{qty} {product.volume || 'unités'} total</p>
                            </>
                          ) : (
                            <p className={`text-2xl font-bold ${isCritical ? 'text-red-600' : isLow ? 'text-amber-600' : 'text-slate-800'}`}>
                              {qty}
                            </p>
                          )}
                          <div className="flex items-center justify-end gap-1">
                            {!isReadOnly && (isEditingThis ? (
                              <div className="flex items-center gap-1" onClick={e => e.stopPropagation()}>
                                <input
                                  type="number" min={0} value={thresholdValue} autoFocus
                                  onChange={e => setThresholdValue(Number(e.target.value) || 0)}
                                  onKeyDown={e => { if (e.key === 'Enter') saveThreshold(product.id); if (e.key === 'Escape') setEditingThreshold(null); }}
                                  className="w-14 text-xs text-center border border-primary-300 rounded-lg px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-primary-500"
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
                            ))}
                            {isReadOnly && (
                              <span className="text-xs text-slate-400 flex items-center gap-0.5">
                                <SlidersHorizontal className="w-3 h-3" /> seuil: {threshold}
                              </span>
                            )}
                          </div>
                        </div>
                        {!isReadOnly && (
                        <div className="flex flex-col gap-1">
                          <button
                            onClick={() => openMovement(product.id, 'entry')}
                            className="p-1.5 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                            title="Entree stock"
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
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Movement modal */}
      {showMovement && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowMovement(false)}>
          <div className="bg-white rounded-2xl p-6 max-w-md w-full shadow-xl" onClick={e => e.stopPropagation()}>
            <h2 className="text-lg font-semibold text-slate-800 mb-4">
              {movementType === 'entry' ? 'Entree de stock' : 'Sortie de stock'}
            </h2>
            <form onSubmit={handleMovement} className="space-y-4">
              <div className="bg-slate-50 rounded-xl p-3 flex items-center gap-3">
                <Package className="w-5 h-5 text-primary-600" />
                <span className="text-sm font-medium text-slate-800">
                  {stockRows.find(r => r.product.id === movementProduct)?.product.name ?? 'Produit'}
                </span>
                <span className="text-xs text-slate-500 ml-auto">
                  Stock actuel: {unitsToPacks(stockRows.find(r => r.product.id === movementProduct)?.stock?.quantity ?? 0, stockRows.find(r => r.product.id === movementProduct)?.product)}
                </span>
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Quantité *</label>
                {(() => {
                  const prod = stockRows.find(r => r.product.id === movementProduct)?.product;
                  const pi = getPackInfo(prod);
                  return pi ? (
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        value={movementPackQty}
                        onChange={e => {
                          const v = Number(e.target.value) || 1;
                          setMovementPackQty(v);
                          setMovementQty(packsToUnits(v, prod));
                        }}
                        className="w-28 px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                      />
                      <span className="text-sm text-slate-500">{pi.packLabel}{movementPackQty > 1 ? 's' : ''}</span>
                      <span className="text-xs text-slate-400">= {movementQty} {prod?.volume || 'u'}</span>
                    </div>
                  ) : (
                    <input
                      type="number"
                      min={1}
                      value={movementQty}
                      onChange={e => setMovementQty(Number(e.target.value) || 1)}
                      className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  );
                })()}
              </div>
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Motif</label>
                <input
                  type="text"
                  value={movementReason}
                  onChange={e => setMovementReason(e.target.value)}
                  placeholder={movementType === 'entry' ? 'Reception, production...' : 'Vente, casse...'}
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>
              {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}
              <div className="flex gap-3 pt-2">
                <button
                  type="submit"
                  disabled={saving}
                  className={`flex-1 text-white font-medium py-2.5 rounded-xl transition-colors flex items-center justify-center gap-2 disabled:opacity-50 ${
                    movementType === 'entry' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  {movementType === 'entry' ? 'Ajouter au stock' : 'Retirer du stock'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowMovement(false)}
                  className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Per-product history modal */}
      {historyProduct && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setHistoryProduct(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-lg font-semibold text-slate-800">Journal des mouvements</h2>
                <p className="text-sm text-slate-500 mt-0.5">{historyProduct.name} — {historyProduct.volume}</p>
              </div>
              <button onClick={() => setHistoryProduct(null)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            {historyLoading ? (
              <div className="flex items-center justify-center py-14">
                <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
              </div>
            ) : movements.length === 0 ? (
              <p className="text-center text-slate-400 py-14 text-sm">Aucun mouvement enregistre</p>
            ) : (
              <div className="flex-1 overflow-y-auto px-6 py-4">
                <div className="space-y-2">
                  {movements.map(m => {
                    const slip = m as StockMovement & {
                      delivery_slips?: { reference: string } | null;
                      entry_slips?: { reference: string } | null;
                    };
                    const slipRef = (slip.delivery_slips as unknown as { reference: string } | null)?.reference
                      ?? (slip.entry_slips as unknown as { reference: string } | null)?.reference;
                    return (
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
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium text-slate-800">
                              {m.type === 'entry' ? 'Entree' : 'Sortie'}
                            </p>
                            {slipRef && (
                              <span className="text-xs font-mono text-primary-600 bg-primary-50 px-1.5 py-0.5 rounded">
                                {slipRef}
                              </span>
                            )}
                          </div>
                          {m.reason && <p className="text-xs text-slate-500 truncate">{m.reason}</p>}
                        </div>
                        <div className="text-right flex-shrink-0">
                          <p className={`text-sm font-bold ${m.type === 'entry' ? 'text-green-700' : 'text-red-700'}`}>
                            {m.type === 'entry' ? '+' : '-'}{unitsToPacks(m.quantity, historyProduct)}
                          </p>
                          <p className="text-xs text-slate-400">
                            {new Date(m.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short' })}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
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
