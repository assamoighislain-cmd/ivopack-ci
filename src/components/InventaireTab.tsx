import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Product, Stock, ProductCategory, ProductCategoryConfig } from '../lib/types';
import { ClipboardList, Search, CheckCircle, AlertTriangle, Package, TrendingUp, TrendingDown } from 'lucide-react';

interface InventoryRow {
  product: Product;
  currentQty: number;
  countedQty: number | '';
}



export default function InventaireTab() {
  const { user } = useAuth();
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<ProductCategory | 'all'>('all');
  const [categories, setCategories] = useState<ProductCategoryConfig[]>([]);

  function getPackInfo(product: Product): { packSize: number; packLabel: string } | null {
    if (product.category === 'produit_fini' && product.bottles_per_pack) {
      return { packSize: product.bottles_per_pack, packLabel: 'pack' };
    }
    if (product.category === 'matiere_premiere' && product.units_per_packaging && product.packaging_label) {
      return { packSize: product.units_per_packaging, packLabel: product.packaging_label };
    }
    return null;
  }

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [productsRes, stockRes, catRes] = await Promise.all([
      supabase.from('products').select('*').order('name'),
      supabase.from('stock').select('*'),
      supabase.from('product_categories').select('*').order('sort_order'),
    ]);
    if (catRes.data) setCategories(catRes.data as ProductCategoryConfig[]);
    const products = (productsRes.data ?? []) as Product[];
    const stocks = (stockRes.data ?? []) as Stock[];

    setRows(products
      .map(p => ({
        product: p,
        currentQty: stocks.find(s => s.product_id === p.id)?.quantity ?? 0,
        countedQty: '',
      })));
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const updateCounted = (productId: string, val: string) => {
    setRows(prev => prev.map(r =>
      r.product.id === productId
        ? { ...r, countedQty: val === '' ? '' : Math.max(0, parseInt(val) || 0) }
        : r
    ));
    setSaved(false);
    setError(null);
  };

  const changedRows = rows.filter(r => r.countedQty !== '' && r.countedQty !== r.currentQty);

  const handleValidate = async () => {
    if (!user || changedRows.length === 0) return;
    setSaving(true);
    setError(null);

    for (const row of changedRows) {
      const counted = row.countedQty as number;
      const diff = counted - row.currentQty;

      const { error: stockError } = await supabase
        .from('stock')
        .upsert({
          user_id: user.id,
          product_id: row.product.id,
          quantity: counted,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'product_id' });

      if (stockError) { setError(stockError.message); setSaving(false); return; }

      const { error: moveError } = await supabase.from('stock_movements').insert({
        user_id: user.id,
        product_id: row.product.id,
        type: diff > 0 ? 'entry' : 'exit',
        quantity: Math.abs(diff),
        reason: 'Inventaire physique',
      });

      if (moveError) { setError(moveError.message); setSaving(false); return; }
    }

    setSaving(false);
    setSaved(true);
    fetchData();
  };

  const filtered = rows.filter(r => {
    const matchSearch = !search ||
      r.product.name.toLowerCase().includes(search.toLowerCase()) ||
      r.product.volume.toLowerCase().includes(search.toLowerCase());
    const matchCat = categoryFilter === 'all' || r.product.category === categoryFilter;
    return matchSearch && matchCat;
  });

  const totalDiff = changedRows.reduce((acc, r) => acc + ((r.countedQty as number) - r.currentQty), 0);

  return (
    <div className="animate-fade-in">
      {/* Summary bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-800 flex items-center gap-2">
              <ClipboardList className="w-4 h-4 text-primary-600" />
              Inventaire physique
            </h2>
            <p className="text-sm text-slate-500 mt-0.5">
              Saisissez les quantites comptees pour chaque produit. Seuls les produits modifies seront ajustes.
            </p>
          </div>
          {changedRows.length > 0 && (
            <div className="flex items-center gap-3 flex-shrink-0">
              <div className="text-right">
                <p className="text-xs text-slate-500">{changedRows.length} produit{changedRows.length > 1 ? 's' : ''} modifie{changedRows.length > 1 ? 's' : ''}</p>
                <p className={`text-sm font-semibold ${totalDiff >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                  {totalDiff >= 0 ? '+' : ''}{totalDiff} unite{Math.abs(totalDiff) > 1 ? 's' : ''}
                </p>
              </div>
              <button
                onClick={handleValidate}
                disabled={saving}
                className="flex items-center gap-2 px-5 py-2.5 bg-primary-600 text-white font-medium rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50 text-sm"
              >
                <CheckCircle className="w-4 h-4" />
                {saving ? 'Enregistrement...' : 'Valider l\'inventaire'}
              </button>
            </div>
          )}
        </div>
        {error && (
          <div className="mt-3 bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />
            {error}
          </div>
        )}
        {saved && (
          <div className="mt-3 bg-green-50 text-green-700 text-sm rounded-xl p-3 border border-green-100 flex items-center gap-2">
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
            Inventaire valide avec succes. Les stocks ont ete mis a jour.
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 mb-4">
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
          <option value="all">Toutes categories</option>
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
          <p className="text-slate-500 text-sm">Aucun produit trouve</p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Produit</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Stock actuel</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Quantite comptee</th>
                <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider hidden sm:table-cell">Ecart</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map(row => {
                const diff = row.countedQty !== ''
                  ? (row.countedQty as number) - row.currentQty
                  : null;
                const hasChange = diff !== null && diff !== 0;
                return (
                  <tr
                    key={row.product.id}
                    className={`transition-colors ${hasChange ? (diff > 0 ? 'bg-green-50/40' : 'bg-red-50/40') : 'hover:bg-slate-50'}`}
                  >
                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium text-slate-800 text-sm">{row.product.name}</p>
                        <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                          <span className="inline-flex px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-600">{row.product.volume}</span>
                          <span className="text-xs text-slate-400">{categories.find(c => c.key === row.product.category)?.label}</span>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <div className="flex flex-col items-center">
                        <span className="text-lg font-bold text-slate-700">{row.currentQty}</span>
                        {(() => {
                          const pi = getPackInfo(row.product);
                          if (!pi || pi.packSize <= 1) return null;
                          const packs = Math.floor(row.currentQty / pi.packSize);
                          const loose = row.currentQty % pi.packSize;
                          return (
                            <span className="text-xs text-slate-400">
                              {packs} {pi.packLabel}{packs > 1 ? 's' : ''}{loose > 0 ? ` + ${loose}` : ''}
                            </span>
                          );
                        })()}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <input
                        type="number"
                        min={0}
                        value={row.countedQty}
                        onChange={e => updateCounted(row.product.id, e.target.value)}
                        placeholder={String(row.currentQty)}
                        className={`w-24 text-center border rounded-xl px-3 py-1.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary-500 transition-all ${
                          hasChange
                            ? diff > 0
                              ? 'border-green-300 bg-green-50 text-green-800 focus:ring-green-400'
                              : 'border-red-300 bg-red-50 text-red-800 focus:ring-red-400'
                            : 'border-slate-200 bg-white text-slate-800'
                        }`}
                      />
                    </td>
                    <td className="px-4 py-3 text-center hidden sm:table-cell">
                      {diff !== null && diff !== 0 ? (
                        <span className={`inline-flex items-center gap-1 text-sm font-semibold px-2.5 py-1 rounded-lg ${
                          diff > 0 ? 'text-green-700 bg-green-100' : 'text-red-700 bg-red-100'
                        }`}>
                          {diff > 0
                            ? <TrendingUp className="w-3.5 h-3.5" />
                            : <TrendingDown className="w-3.5 h-3.5" />
                          }
                          {diff > 0 ? '+' : ''}{diff}
                        </span>
                      ) : diff === 0 ? (
                        <span className="text-xs text-slate-400">Inchange</span>
                      ) : (
                        <span className="text-xs text-slate-300">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {changedRows.length > 0 && !loading && (
        <div className="mt-4 flex justify-end">
          <button
            onClick={handleValidate}
            disabled={saving}
            className="flex items-center gap-2 px-6 py-3 bg-primary-600 text-white font-medium rounded-xl hover:bg-primary-700 transition-colors disabled:opacity-50"
          >
            <CheckCircle className="w-4 h-4" />
            {saving ? 'Enregistrement...' : `Valider l'inventaire (${changedRows.length} produit${changedRows.length > 1 ? 's' : ''})`}
          </button>
        </div>
      )}
    </div>
  );
}
