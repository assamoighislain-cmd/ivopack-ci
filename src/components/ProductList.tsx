import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { Product, ProductCategory, ProductCategoryConfig } from '../lib/types';
import { useAuth } from '../hooks/useAuth';
import { Plus, Search, Edit3, Trash2, Package, MoreHorizontal, Layers, X, Settings2, AlertCircle, Factory } from 'lucide-react';

type CategoryFilter = ProductCategory | 'all';

const DEFAULT_PRODUCTS: { name: string; volume: string; price: number; category: ProductCategory }[] = [
  { name: 'Bouteille 33cl',  volume: '33cl',  price: 0, category: 'produit_fini' },
  { name: 'Bouteille 0,5L',  volume: '0,5L',  price: 0, category: 'produit_fini' },
  { name: 'Bouteille 1L',    volume: '1L',    price: 0, category: 'produit_fini' },
  { name: 'Bouteille 1,5L',  volume: '1,5L',  price: 0, category: 'produit_fini' },
];

type BomType = 'production';

type BomRow = {
  id?: string;
  material_id: string;
  material_name: string;
  quantity_per_unit: number;
  unit: string;
  bom_type: BomType;
};

export default function ProductList() {
  const { user } = useAuth();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ProductCategoryConfig[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('produit_fini');
  const [menuOpen, setMenuOpen] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [form, setForm] = useState<{
    name: string; volume: string; price: number; unit_cost: number | null;
    category: ProductCategory; bottles_per_pack: number | null;
    preform_product_id: string | null; packaging_label: string; units_per_packaging: number | null;
  }>({
    name: '', volume: '', price: 0, unit_cost: null, category: 'produit_fini',
    bottles_per_pack: null, preform_product_id: null, packaging_label: '', units_per_packaging: null,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seeded, setSeeded] = useState(false);

  // Category manager modal
  const [showCatManager, setShowCatManager] = useState(false);

  // BOM state — two nomenclatures per finished product
  const [bom, setBom] = useState<BomRow[]>([]);
  const [deletedBomIds, setDeletedBomIds] = useState<string[]>([]);
  const [bomAddProd, setBomAddProd] = useState({ material_id: '', quantity: 1, unit: 'unité' });

  const fetchCategories = useCallback(async () => {
    const { data } = await supabase.from('product_categories').select('*').order('sort_order');
    if (data) setCategories(data as ProductCategoryConfig[]);
  }, []);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('products').select('*').order('name');
    if (!error && data) {
      if (data.length === 0 && user && !seeded) {
        const rows = DEFAULT_PRODUCTS.map(p => ({ ...p, user_id: user.id }));
        const { data: inserted } = await supabase.from('products').insert(rows).select();
        if (inserted) setProducts(inserted as Product[]);
        setSeeded(true);
      } else {
        setProducts(data as Product[]);
      }
    }
    setLoading(false);
  }, [user, seeded]);

  useEffect(() => { fetchCategories(); fetchProducts(); }, [fetchCategories, fetchProducts]);

  const categoryMeta = (cat: ProductCategory): ProductCategoryConfig | undefined =>
    categories.find(c => c.key === cat);

  // Materials catalog for BOM — derived from already-fetched products
  const bomMaterials = products.filter(p => {
    const meta = categoryMeta(p.category ?? '');
    return meta && meta.key !== 'produit_fini';
  });

  const resetBom = () => {
    setBom([]);
    setDeletedBomIds([]);
    setBomAddProd({ material_id: '', quantity: 1, unit: 'unité' });
  };

  const openAdd = () => {
    setEditId(null);
    const firstCat = categories[0]?.key ?? 'produit_fini';
    setForm({ name: '', volume: '', price: 0, unit_cost: null, category: firstCat, bottles_per_pack: null, preform_product_id: null, packaging_label: '', units_per_packaging: null });
    resetBom();
    setError(null);
    setShowForm(true);
  };

  const openEdit = async (p: Product) => {
    setEditId(p.id);
    setForm({ name: p.name, volume: p.volume, price: p.price ?? 0, unit_cost: p.unit_cost ?? null, category: p.category ?? 'produit_fini', bottles_per_pack: p.bottles_per_pack ?? null, preform_product_id: p.preform_product_id ?? null, packaging_label: p.packaging_label ?? '', units_per_packaging: p.units_per_packaging ?? null });
    resetBom();
    setError(null);
    setMenuOpen(null);

    if (p.category === 'produit_fini') {
      const { data } = await supabase
        .from('product_bom')
        .select('id, material_id, quantity_per_unit, unit, bom_type, materials:material_id(name)')
        .eq('product_id', p.id);
      if (data) {
        setBom((data as any[]).map(b => ({
          id: b.id,
          material_id: b.material_id,
          material_name: (b.materials as any)?.name ?? b.material_id,
          quantity_per_unit: b.quantity_per_unit,
          unit: b.unit,
          bom_type: (b.bom_type as BomType) ?? 'production',
        })));
      }
    }

    setShowForm(true);
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!user) return;
    setSaving(true);
    setError(null);

    const payload = {
      name: form.name,
      volume: form.volume,
      price: form.price,
      unit_cost: form.unit_cost,
      category: form.category,
      bottles_per_pack: form.category === 'produit_fini' ? form.bottles_per_pack : null,
      preform_product_id: form.category === 'produit_fini' ? form.preform_product_id : null,
      packaging_label: form.category === 'matiere_premiere' ? (form.packaging_label.trim() || null) : null,
      units_per_packaging: form.category === 'matiere_premiere' ? form.units_per_packaging : null,
    };

    let productId = editId;

    if (editId) {
      const { error: err } = await supabase.from('products').update(payload).eq('id', editId);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { data: created, error: err } = await supabase.from('products').insert({ ...payload, user_id: user.id }).select().single();
      if (err || !created) { setError(err?.message ?? 'Erreur création'); setSaving(false); return; }
      productId = (created as Product).id;
    }

    // Persist BOM changes (produit_fini only)
    if (form.category === 'produit_fini' && productId) {
      if (deletedBomIds.length) {
        await supabase.from('product_bom').delete().in('id', deletedBomIds);
      }
      const newEntries = bom.filter(b => !b.id);
      if (newEntries.length) {
        await supabase.from('product_bom').insert(newEntries.map(b => ({
          user_id: user.id,
          product_id: productId!,
          material_id: b.material_id,
          quantity_per_unit: b.quantity_per_unit,
          unit: b.unit,
          bom_type: b.bom_type,
        })));
      }
    }

    setShowForm(false);
    fetchProducts();
    setSaving(false);
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Supprimer ce produit ? Cette action est irréversible.')) { setMenuOpen(null); return; }
    await supabase.from('products').delete().eq('id', id);
    setProducts(prev => prev.filter(p => p.id !== id));
    setMenuOpen(null);
  };

  const addBomEntry = () => {
    if (!bomAddProd.material_id) return;
    const mat = bomMaterials.find(m => m.id === bomAddProd.material_id);
    if (!mat) return;
    setBom(prev => [...prev, {
      material_id: bomAddProd.material_id,
      material_name: mat.name,
      quantity_per_unit: bomAddProd.quantity,
      unit: bomAddProd.unit,
      bom_type: 'production',
    }]);
    setBomAddProd({ material_id: '', quantity: 1, unit: 'unité' });
  };

  const removeBomEntry = (idx: number) => {
    const entry = bom[idx];
    if (entry.id) setDeletedBomIds(prev => [...prev, entry.id!]);
    setBom(prev => prev.filter((_, i) => i !== idx));
  };

  const filtered = products
    .filter(p => {
      const matchSearch = !search || p.name.toLowerCase().includes(search.toLowerCase()) || p.volume.toLowerCase().includes(search.toLowerCase());
      const matchCat = categoryFilter === 'all' || p.category === categoryFilter;
      return matchSearch && matchCat;
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));

  const countByCategory = (cat: ProductCategory) => products.filter(p => p.category === cat).length;

  // Materials not yet in the BOM for the add selector
  const prodBom = bom.filter(b => b.bom_type === 'production');
  const availableProdMaterials = bomMaterials.filter(m => !prodBom.some(b => b.material_id === m.id));

  return (
    <div className="animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-800">Produits</h1>
          <p className="text-slate-500 text-sm mt-0.5">{products.length} produit{products.length !== 1 ? 's' : ''}</p>
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowCatManager(true)}
            className="inline-flex items-center gap-2 bg-white border border-slate-200 hover:border-slate-300 text-slate-700 font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <Settings2 className="w-4 h-4" />
            Catégories
          </button>
          <button
            onClick={openAdd}
            className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm"
          >
            <Plus className="w-4 h-4" />
            Nouveau produit
          </button>
        </div>
      </div>

      {/* Category summary cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        {categories.map(cat => (
          <button
            key={cat.id}
            onClick={() => setCategoryFilter(categoryFilter === cat.key ? 'all' : cat.key)}
            className={`rounded-xl border p-3 text-left transition-all ${
              categoryFilter === cat.key
                ? `${cat.bg} border-current ${cat.color} ring-2 ring-offset-1 ring-current/30`
                : 'bg-white border-slate-200 hover:border-slate-300'
            }`}
          >
            <div className="flex items-center gap-2 mb-1">
              <span className={`w-2 h-2 rounded-full ${cat.dot}`} />
              <span className={`text-xs font-medium ${categoryFilter === cat.key ? cat.color : 'text-slate-500'}`}>
                {cat.label}
              </span>
            </div>
            <p className={`text-xl font-bold ${categoryFilter === cat.key ? cat.color : 'text-slate-800'}`}>
              {countByCategory(cat.key)}
            </p>
          </button>
        ))}
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
        <input
          type="text"
          placeholder="Rechercher un produit..."
          value={search}
          onChange={e => setSearch(e.target.value)}
          className="w-full pl-10 pr-4 py-2.5 bg-white border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent transition-all"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-20">
          <Package className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun produit trouvé</p>
          <button onClick={openAdd} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">
            Ajouter un produit
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Produit</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Catégorie</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Volume</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider hidden sm:table-cell">Conditionnement</th>
                  <th className="text-right px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Prix de vente</th>
                  <th className="w-12"></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(p => {
                  const meta = categoryMeta(p.category ?? '') ?? categories[categories.length - 1];
                  return (
                    <tr key={p.id} className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors">
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className={`w-8 h-8 rounded-lg ${meta?.bg ?? 'bg-slate-100'} flex items-center justify-center flex-shrink-0`}>
                            <Package className={`w-4 h-4 ${meta?.color ?? 'text-slate-600'}`} />
                          </div>
                          <span className="text-sm font-medium text-slate-800">{p.name}</span>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-medium ${meta?.bg ?? 'bg-slate-100'} ${meta?.color ?? 'text-slate-700'}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${meta?.dot ?? 'bg-slate-400'}`} />
                          {meta?.label ?? p.category}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-100 text-slate-700">
                          {p.volume}
                        </span>
                      </td>
                      <td className="px-4 py-3 hidden sm:table-cell">
                        {p.category === 'produit_fini' && p.bottles_per_pack ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                            {p.bottles_per_pack} btl/pack
                          </span>
                        ) : p.category === 'matiere_premiere' && p.units_per_packaging && p.packaging_label ? (
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700">
                            {p.units_per_packaging} {p.volume || 'u'}/{p.packaging_label}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-300">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <span className="text-sm font-semibold text-slate-800">
                          {(p.price ?? 0).toLocaleString('fr-FR')} FCFA
                        </span>
                      </td>
                      <td className="px-2">
                        <div className="relative">
                          <button
                            onClick={() => setMenuOpen(menuOpen === p.id ? null : p.id)}
                            className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                          >
                            <MoreHorizontal className="w-4 h-4" />
                          </button>
                          {menuOpen === p.id && (
                            <div className="absolute right-0 top-9 bg-white border border-slate-200 rounded-xl shadow-lg py-1 z-10 min-w-[140px]">
                              <button onClick={() => openEdit(p)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-slate-700 hover:bg-slate-50">
                                <Edit3 className="w-4 h-4" />Modifier
                              </button>
                              <hr className="my-1 border-slate-100" />
                              <button onClick={() => handleDelete(p.id)} className="w-full flex items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                                <Trash2 className="w-4 h-4" />Supprimer
                              </button>
                            </div>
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

      {/* Form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div
            className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
              <h2 className="text-lg font-semibold text-slate-800">
                {editId ? 'Modifier le produit' : 'Nouveau produit'}
              </h2>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-5 space-y-4">
              {/* Category */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Catégorie *</label>
                <div className="grid grid-cols-2 gap-2">
                  {categories.map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setForm(f => ({
                        ...f,
                        category: cat.key,
                        packaging_label: cat.key === 'matiere_premiere' && !f.packaging_label ? 'carton' : f.packaging_label,
                      }))}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                        form.category === cat.key
                          ? `${cat.bg} ${cat.color} border-current ring-1 ring-current/40`
                          : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      <span className={`w-2 h-2 rounded-full flex-shrink-0 ${cat.dot}`} />
                      {cat.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Name */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Nom du produit *</label>
                <input
                  type="text" required value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  placeholder="Bouteille 1L"
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              {/* Volume */}
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Volume / Référence</label>
                <input
                  type="text" value={form.volume}
                  onChange={e => setForm(f => ({ ...f, volume: e.target.value }))}
                  placeholder="33cl, 0,5L, 1L..."
                  className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                />
              </div>

              {/* Prix de vente (produit_fini) */}
              {form.category === 'produit_fini' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Prix de vente (FCFA)</label>
                  <input
                    type="number" min={0} step={1} value={form.price}
                    onChange={e => setForm(f => ({ ...f, price: Number(e.target.value) || 0 }))}
                    placeholder="0"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
              )}

              {/* Coût unitaire (autres catégories) */}
              {form.category !== 'produit_fini' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Coût unitaire d'achat (FCFA)</label>
                  <input
                    type="number" min={0} step={0.01} value={form.unit_cost ?? ''}
                    onChange={e => setForm(f => ({ ...f, unit_cost: e.target.value === '' ? null : Number(e.target.value) }))}
                    placeholder="Coût pour le calcul du coût de revient"
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                  <p className="text-xs text-slate-400 mt-1">Utilisé pour le calcul du coût de revient des produits finis</p>
                </div>
              )}

              {/* Conditionnement matière première */}
              {form.category === 'matiere_premiere' && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3">
                  <p className="text-xs font-semibold text-amber-800">Gestion par conditionnement</p>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Nom du conditionnement</label>
                      <input
                        type="text" value={form.packaging_label}
                        onChange={e => setForm(f => ({ ...f, packaging_label: e.target.value }))}
                        placeholder="carton, sac, bidon..."
                        className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1.5">Unités par conditionnement</label>
                      <input
                        type="number" min={1} step={1} value={form.units_per_packaging ?? ''}
                        onChange={e => setForm(f => ({ ...f, units_per_packaging: e.target.value === '' ? null : Math.max(1, Number(e.target.value)) }))}
                        placeholder="Ex: 25, 50, 200..."
                        className="w-full px-3 py-2 border border-amber-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-400 bg-white"
                      />
                    </div>
                  </div>
                  <p className="text-xs text-amber-700">
                    Ex: "carton" + 12 pièces/carton — le stock s'affichera en cartons + reste
                  </p>
                </div>
              )}

              {/* Pack (produit_fini) */}
              {form.category === 'produit_fini' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Nombre de bouteilles par pack</label>
                  <input
                    type="number" min={1} step={1} value={form.bottles_per_pack ?? ''}
                    onChange={e => setForm(f => ({ ...f, bottles_per_pack: e.target.value === '' ? null : Math.max(1, Number(e.target.value)) }))}
                    placeholder="Ex: 12, 24..."
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                  <p className="text-xs text-slate-400 mt-1">Permet de saisir la production en packs + bouteilles restantes</p>
                </div>
              )}

              {/* Préforme (produit_fini + pack défini) */}
              {form.category === 'produit_fini' && form.bottles_per_pack && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Matière première préforme</label>
                  <select
                    value={form.preform_product_id ?? ''}
                    onChange={e => setForm(f => ({ ...f, preform_product_id: e.target.value || null }))}
                    className="w-full px-4 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white"
                  >
                    <option value="">Aucune préforme liée</option>
                    {products.filter(p => p.category === 'matiere_premiere' || p.category === 'emballage').map(p => (
                      <option key={p.id} value={p.id}>{p.name}{p.volume ? ` — ${p.volume}` : ''}</option>
                    ))}
                  </select>
                  <p className="text-xs text-slate-400 mt-1">Déduite automatiquement dans les OF (1 préforme/bouteille) — si déjà dans la nomenclature ci-dessous, ne pas dupliquer</p>
                </div>
              )}

              {/* ── Nomenclature Production (Préformes & Matières) ────────── */}
              {form.category === 'produit_fini' && (
                <div className="bg-teal-50 border border-teal-200 rounded-xl p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Factory className="w-3.5 h-3.5 text-teal-700" />
                    <p className="text-xs font-semibold text-teal-800">Nomenclature Production — Préformes & Matières</p>
                  </div>
                  <p className="text-xs text-teal-600 -mt-1">
                    Consommée automatiquement dans les <strong>ordres de fabrication</strong> (OF)
                  </p>

                  {prodBom.length === 0 ? (
                    <p className="text-xs text-teal-600 italic">Aucune matière de production définie</p>
                  ) : (
                    <div className="space-y-1.5">
                      {prodBom.map((b) => {
                        const idx = bom.indexOf(b);
                        return (
                          <div key={b.id ?? idx} className="flex items-center gap-2 bg-white rounded-lg px-3 py-2 border border-teal-100">
                            <span className="text-xs font-medium text-slate-700 flex-1 truncate">{b.material_name}</span>
                            <span className="text-xs font-bold text-teal-800 flex-shrink-0">
                              {b.quantity_per_unit} {b.unit}
                            </span>
                            <span className="text-xs text-slate-400 flex-shrink-0">/ unité</span>
                            <button
                              type="button"
                              onClick={() => removeBomEntry(idx)}
                              className="text-slate-300 hover:text-red-500 transition-colors flex-shrink-0"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Add row */}
                  <div className="flex gap-2">
                    <select
                      value={bomAddProd.material_id}
                      onChange={e => {
                        const mat = bomMaterials.find(m => m.id === e.target.value);
                        setBomAddProd(f => ({ ...f, material_id: e.target.value, unit: mat?.volume || 'unité' }));
                      }}
                      className="flex-1 min-w-0 px-3 py-2 border border-teal-200 rounded-lg text-xs bg-white focus:outline-none focus:ring-2 focus:ring-teal-400"
                    >
                      <option value="">Choisir une matière...</option>
                      {availableProdMaterials.map(m => (
                        <option key={m.id} value={m.id}>{m.name}{m.volume ? ` — ${m.volume}` : ''}</option>
                      ))}
                    </select>
                    <input
                      type="number" min={0.001} step={0.001} value={bomAddProd.quantity}
                      onChange={e => setBomAddProd(f => ({ ...f, quantity: Number(e.target.value) || 1 }))}
                      className="w-16 flex-shrink-0 px-2 py-2 border border-teal-200 rounded-lg text-xs text-center focus:outline-none focus:ring-2 focus:ring-teal-400"
                    />
                    <input
                      value={bomAddProd.unit}
                      onChange={e => setBomAddProd(f => ({ ...f, unit: e.target.value }))}
                      className="w-16 flex-shrink-0 px-2 py-2 border border-teal-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-teal-400"
                    />
                    <button
                      type="button"
                      disabled={!bomAddProd.material_id}
                      onClick={() => addBomEntry()}
                      className="flex-shrink-0 bg-teal-600 hover:bg-teal-700 text-white px-2.5 py-2 rounded-lg transition-colors disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-teal-600">
                    Quantités <strong>par unité produite</strong> (1 bouteille) — calculées automatiquement selon la quantité planifiée dans l'OF
                  </p>
                </div>
              )}

              {error && <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>}
            </form>

            <div className="px-6 pb-5 pt-4 border-t border-slate-100 flex gap-3 flex-shrink-0">
              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={saving}
                className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving ? 'Enregistrement...' : editId ? 'Enregistrer' : 'Créer'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-6 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Category manager modal */}
      {showCatManager && (
        <CategoryManager
          categories={categories}
          onClose={() => setShowCatManager(false)}
          onChanged={() => { fetchCategories(); }}
        />
      )}
    </div>
  );
}

// ─── Category Manager ──────────────────────────────────────────────

const COLOR_PRESETS: { label: string; color: string; bg: string; dot: string }[] = [
  { label: 'Primary',  color: 'text-primary-700', bg: 'bg-primary-50',  dot: 'bg-primary-500' },
  { label: 'Amber',     color: 'text-amber-700',   bg: 'bg-amber-50',    dot: 'bg-amber-500' },
  { label: 'Teal',      color: 'text-teal-700',    bg: 'bg-teal-50',     dot: 'bg-teal-500' },
  { label: 'Orange',    color: 'text-orange-700',  bg: 'bg-orange-50',   dot: 'bg-orange-500' },
  { label: 'Sky',       color: 'text-sky-700',     bg: 'bg-sky-50',      dot: 'bg-sky-500' },
  { label: 'Rose',      color: 'text-rose-700',    bg: 'bg-rose-50',     dot: 'bg-rose-500' },
  { label: 'Emerald',   color: 'text-emerald-700', bg: 'bg-emerald-50',  dot: 'bg-emerald-500' },
  { label: 'Slate',      color: 'text-slate-700',   bg: 'bg-slate-100',   dot: 'bg-slate-400' },
];

function slugify(s: string): string {
  return s.toLowerCase().trim()
    .replace(/[àâä]/g, 'a').replace(/[éèêë]/g, 'e').replace(/[îï]/g, 'i').replace(/[ôö]/g, 'o').replace(/[ùûü]/g, 'u')
    .replace(/ç/g, 'c')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function CategoryManager({ categories, onClose, onChanged }: {
  categories: ProductCategoryConfig[];
  onClose: () => void;
  onChanged: () => void;
}) {
  const { user } = useAuth();
  const [list, setList] = useState<ProductCategoryConfig[]>(categories);
  const [editing, setEditing] = useState<ProductCategoryConfig | null>(null);
  const [isAdding, setIsAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [key, setKey] = useState('');
  const [colorPreset, setColorPreset] = useState(COLOR_PRESETS[7]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refresh = async () => {
    const { data } = await supabase.from('product_categories').select('*').order('sort_order');
    if (data) {
      const cats = data as ProductCategoryConfig[];
      setList(cats);
      onChanged();
    }
  };

  const startAdd = () => {
    setEditing(null);
    setIsAdding(true);
    setLabel('');
    setKey('');
    setColorPreset(COLOR_PRESETS[7]);
    setError(null);
  };

  const startEdit = (cat: ProductCategoryConfig) => {
    setEditing(cat);
    setIsAdding(false);
    setLabel(cat.label);
    setKey(cat.key);
    setColorPreset(COLOR_PRESETS.find(p => p.color === cat.color) ?? COLOR_PRESETS[7]);
    setError(null);
  };

  const cancelForm = () => {
    setEditing(null);
    setIsAdding(false);
    setLabel('');
    setKey('');
    setError(null);
  };

  const handleSave = async () => {
    if (!label.trim()) { setError('Le nom est obligatoire.'); return; }
    if (!key.trim()) { setError('La clé est obligatoire.'); return; }
    if (!user) { setError('Utilisateur non connecté.'); return; }

    setSaving(true);
    setError(null);

    const payload = {
      label: label.trim(),
      key: key.trim(),
      color: colorPreset.color,
      bg: colorPreset.bg,
      dot: colorPreset.dot,
      sort_order: editing ? editing.sort_order : list.length + 1,
      user_id: user.id,
    };

    if (editing) {
      const { error: err } = await supabase.from('product_categories').update({
        label: payload.label,
        color: payload.color,
        bg: payload.bg,
        dot: payload.dot,
      }).eq('id', editing.id);
      if (err) { setError(err.message); setSaving(false); return; }
    } else {
      const { error: err } = await supabase.from('product_categories').insert(payload);
      if (err) { setError(err.message); setSaving(false); return; }
    }

    setSaving(false);
    cancelForm();
    await refresh();
  };

  const handleDelete = async (cat: ProductCategoryConfig) => {
    if (cat.is_system) return;
    if (!confirm(`Supprimer la catégorie "${cat.label}" ? Les produits associés ne seront pas supprimés mais devront être reclassés.`)) return;

    setSaving(true);
    setError(null);

    // Check if any products use this category
    const { count } = await supabase.from('products').select('*', { count: 'exact', head: true }).eq('category', cat.key);
    if (count && count > 0) {
      setError(`Impossible de supprimer : ${count} produit(s) utilisent cette catégorie. Reclasssez-les d'abord.`);
      setSaving(false);
      return;
    }

    const { error: err } = await supabase.from('product_categories').delete().eq('id', cat.id);
    if (err) { setError(err.message); setSaving(false); return; }

    setSaving(false);
    await refresh();
  };

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[92vh] flex flex-col"
        onClick={e => e.stopPropagation()}
      >
        <div className="px-6 pt-5 pb-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
          <h2 className="text-lg font-semibold text-slate-800">Gestion des catégories</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {/* Category list */}
          <div className="space-y-2 mb-4">
            {list.map(cat => (
              <div
                key={cat.id}
                className={`flex items-center gap-3 rounded-xl border p-3 transition-all ${
                  editing?.id === cat.id ? 'border-primary-300 bg-primary-50/50 ring-1 ring-primary-200' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <span className={`w-3 h-3 rounded-full ${cat.dot} flex-shrink-0`} />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-slate-800">{cat.label}</p>
                  <p className="text-xs text-slate-400">{cat.key}{cat.is_system ? ' — catégorie système' : ''}</p>
                </div>
                <button
                  onClick={() => startEdit(cat)}
                  className="p-1.5 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
                {!cat.is_system && (
                  <button
                    onClick={() => handleDelete(cat)}
                    disabled={saving}
                    className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Add/Edit form */}
          {(isAdding || editing) && (
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-700">
                  {editing ? 'Modifier la catégorie' : 'Nouvelle catégorie'}
                </p>
                <button onClick={cancelForm} className="text-slate-400 hover:text-slate-600">
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Nom *</label>
                <input
                  type="text"
                  value={label}
                  onChange={e => {
                    setLabel(e.target.value);
                    if (!editing) setKey(slugify(e.target.value));
                  }}
                  placeholder="Ex: Produit semi-fini"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Clé {editing ? '(non modifiable)' : '*'}
                </label>
                <input
                  type="text"
                  value={key}
                  onChange={e => !editing && setKey(slugify(e.target.value))}
                  disabled={!!editing}
                  placeholder="produit_semi_fini"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white disabled:bg-slate-100 disabled:text-slate-400"
                />
                <p className="text-xs text-slate-400 mt-0.5">Identifiant technique auto-généré depuis le nom</p>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Couleur</label>
                <div className="flex flex-wrap gap-2">
                  {COLOR_PRESETS.map(preset => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setColorPreset(preset)}
                      className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-all ${
                        colorPreset.label === preset.label
                          ? `${preset.bg} ${preset.color} border-current ring-1 ring-current/40`
                          : 'border-slate-200 text-slate-500 hover:border-slate-300'
                      }`}
                    >
                      <span className={`w-2.5 h-2.5 rounded-full ${preset.dot}`} />
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {error && (
                <div className="bg-red-50 text-red-700 text-xs rounded-lg p-2.5 border border-red-100 flex items-center gap-2">
                  <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                  {error}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  onClick={handleSave}
                  disabled={saving}
                  className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2 rounded-lg text-sm transition-colors disabled:opacity-50"
                >
                  {saving ? 'Enregistrement...' : editing ? 'Enregistrer' : 'Ajouter'}
                </button>
                <button
                  onClick={cancelForm}
                  className="px-4 py-2 border border-slate-200 text-slate-600 font-medium rounded-lg text-sm hover:bg-slate-50 transition-colors"
                >
                  Annuler
                </button>
              </div>
            </div>
          )}

          {/* Add button (when not in add/edit mode) */}
          {!isAdding && !editing && (
            <button
              onClick={startAdd}
              className="w-full flex items-center justify-center gap-2 border-2 border-dashed border-slate-300 hover:border-primary-400 hover:bg-primary-50/30 text-slate-500 hover:text-primary-600 font-medium py-3 rounded-xl transition-all text-sm"
            >
              <Plus className="w-4 h-4" />
              Ajouter une catégorie
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
