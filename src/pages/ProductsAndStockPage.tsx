import React, { useMemo, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { useErp } from '../context/ErpContext';
import { Product, ProductCategory } from '../types';
import {
  clampStr,
  formatDateFr,
  formatFcfa,
  formatNumber,
  PRODUCT_CATEGORY_LABELS,
} from '../utils/format';
import {
  BTN_PRIMARY,
  BTN_SECONDARY,
  EmptyState,
  Field,
  INPUT_CLS,
  KpiRow,
  Modal,
  PageHeader,
} from '../components/UiPrimitives';

export function ProductsPage() {
  const { products, role, createEntity, updateEntity, deleteEntity, notify } = useErp();
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState<'all' | ProductCategory>('all');
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    name: '',
    volume: '',
    category: 'produit_fini' as ProductCategory,
    price: '45',
    unitCost: '28',
    stockQuantity: '0',
    stockThreshold: '1000',
    packagingLabel: 'Pack',
    unitsPerPackaging: '100',
    bomSummary: '',
  });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (catFilter !== 'all' && p.category !== catFilter) return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || (p.volume || '').toLowerCase().includes(q);
    });
  }, [products, search, catFilter]);

  const openNew = () => {
    setEditing(null);
    setForm({
      name: '',
      volume: '',
      category: 'produit_fini',
      price: '45',
      unitCost: '28',
      stockQuantity: '0',
      stockThreshold: '1000',
      packagingLabel: 'Pack',
      unitsPerPackaging: '100',
      bomSummary: '',
    });
    setOpen(true);
  };

  const openEdit = (p: Product) => {
    setEditing(p);
    setForm({
      name: p.name,
      volume: p.volume || '',
      category: p.category,
      price: String(p.price),
      unitCost: String(p.unitCost),
      stockQuantity: String(p.stockQuantity),
      stockThreshold: String(p.stockThreshold),
      packagingLabel: p.packagingLabel || 'Pack',
      unitsPerPackaging: String(p.unitsPerPackaging || 1),
      bomSummary: p.bomSummary || '',
    });
    setOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        name: clampStr(form.name, 140),
        volume: clampStr(form.volume, 40),
        category: form.category,
        price: Math.max(0, Number(form.price) || 0),
        unitCost: Math.max(0, Number(form.unitCost) || 0),
        stockQuantity: Math.max(0, Number(form.stockQuantity) || 0),
        stockThreshold: Math.max(0, Number(form.stockThreshold) || 0),
        packagingLabel: clampStr(form.packagingLabel, 40),
        unitsPerPackaging: Math.max(1, Number(form.unitsPerPackaging) || 1),
        bomSummary: clampStr(form.bomSummary, 240),
      };
      if (editing) {
        await updateEntity('products', editing.id, payload);
        notify('Article mis à jour.', 'success');
      } else {
        await createEntity('products', payload);
        notify('Article ajouté au catalogue.', 'success');
      }
      setOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur lors de la sauvegarde.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Catalogue Produits"
        subtitle={`${products.length} références · Produits finis PET, préformes, emballages et pièces de rechange`}
        actions={
          <button type="button" onClick={openNew} className={BTN_PRIMARY}>
            <Plus className="w-4 h-4" />
            Nouveau produit
          </button>
        }
      />

      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 mb-5">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Rechercher un article ou format..."
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg overflow-x-auto">
          {(['all', 'produit_fini', 'matiere_premiere', 'emballage', 'piece_rechange'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap cursor-pointer ${
                catFilter === cat ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {cat === 'all' ? 'Toutes' : PRODUCT_CATEGORY_LABELS[cat].label}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="Aucun produit"
          description="Ajoutez vos bouteilles PET, préformes, bouchons et kits de maintenance."
          action={
            <button type="button" onClick={openNew} className={BTN_PRIMARY}>
              <Plus className="w-4 h-4" />
              Ajouter un produit
            </button>
          }
        />
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Article & Nomenclature</th>
                  <th className="px-5 py-3">Catégorie</th>
                  <th className="px-5 py-3">Conditionnement</th>
                  <th className="px-5 py-3 text-right">Prix vente</th>
                  <th className="px-5 py-3 text-right">Coût / Marge</th>
                  <th className="px-5 py-3 text-right">Stock actuel</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((p) => {
                  const cat = PRODUCT_CATEGORY_LABELS[p.category];
                  const marginPct = p.price > 0 ? Math.round(((p.price - p.unitCost) / p.price) * 100) : 0;
                  const low = p.stockQuantity <= p.stockThreshold;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-slate-900">
                          {p.name} {p.volume ? `· ${p.volume}` : ''}
                        </p>
                        <p className="text-xs text-slate-500">{p.bomSummary || '—'}</p>
                      </td>
                      <td className={`px-5 py-3.5 font-medium ${cat.color}`}>{cat.label}</td>
                      <td className="px-5 py-3.5 text-slate-600 text-xs">
                        {p.packagingLabel || 'Unité'} de {formatNumber(p.unitsPerPackaging || 1)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                        {formatFcfa(p.price)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatFcfa(p.unitCost)} ({marginPct}%)
                      </td>
                      <td className={`px-5 py-3.5 text-right font-mono font-semibold tabular-nums ${low ? 'text-rose-700' : 'text-slate-900'}`}>
                        {formatNumber(p.stockQuantity)}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 text-slate-600 hover:bg-slate-100 rounded-md cursor-pointer"
                            title="Modifier"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          {role === 'admin' && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteEntity('products', p.id).then(() => notify('Produit supprimé.', 'info'))
                              }
                              className="p-1.5 text-rose-600 hover:bg-rose-50 rounded-md cursor-pointer"
                              title="Supprimer"
                            >
                              <Trash2 className="w-4 h-4" />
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

      <Modal open={open} onClose={() => setOpen(false)} title={editing ? 'Modifier le produit' : 'Nouveau produit'}>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Nom du produit" required>
              <input type="text" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={INPUT_CLS} />
            </Field>
            <Field label="Format / Volume">
              <input type="text" value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className={INPUT_CLS} placeholder="500 ml, 1.5 L, 18 g..." />
            </Field>
            <Field label="Catégorie">
              <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value as ProductCategory })} className={INPUT_CLS}>
                {Object.entries(PRODUCT_CATEGORY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Type de colisage">
              <input type="text" value={form.packagingLabel} onChange={(e) => setForm({ ...form, packagingLabel: e.target.value })} className={INPUT_CLS} placeholder="Pack / Carton / Sac" />
            </Field>
            <Field label="Prix de vente unitaire (FCFA)" required>
              <input type="number" min={0} required value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Coût unitaire de revient (FCFA)" required>
              <input type="number" min={0} required value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Stock initial (unités)">
              <input type="number" min={0} value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Seuil d'alerte stock">
              <input type="number" min={0} value={form.stockThreshold} onChange={(e) => setForm({ ...form, stockThreshold: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
            <Field label="Unités par colis">
              <input type="number" min={1} value={form.unitsPerPackaging} onChange={(e) => setForm({ ...form, unitsPerPackaging: e.target.value })} className={`${INPUT_CLS} font-mono`} />
            </Field>
          </div>
          <Field label="Nomenclature / BOM">
            <input type="text" value={form.bomSummary} onChange={(e) => setForm({ ...form, bomSummary: e.target.value })} className={INPUT_CLS} placeholder="1 Préforme 28mm + 1 Bouchon PEHD" />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Enregistrement...' : 'Enregistrer'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

export function StockPage() {
  const { products, stockMovements, createEntity, updateEntity, notify } = useErp();
  const [mvtOpen, setMvtOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    productId: '',
    type: 'entry' as 'entry' | 'exit',
    quantity: '1000',
    reason: '',
    reference: '',
  });

  const lowStock = products.filter((p) => p.stockQuantity <= p.stockThreshold);
  const totalValuation = products.reduce((s, p) => s + p.stockQuantity * p.unitCost, 0);

  const openMovement = (type: 'entry' | 'exit', productId?: string) => {
    setForm({
      productId: productId || products[0]?.id || '',
      type,
      quantity: '1000',
      reason: type === 'entry' ? 'Approvisionnement magasin' : 'Sortie atelier / livraison',
      reference: `${type === 'entry' ? 'BE' : 'BS'}-${new Date().getFullYear()}-${String(stockMovements.length + 1).padStart(3, '0')}`,
    });
    setMvtOpen(true);
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === form.productId);
    const qty = Math.max(1, Number(form.quantity) || 0);
    if (!prod || qty <= 0) return;

    setSaving(true);
    try {
      const nextStock =
        form.type === 'entry' ? prod.stockQuantity + qty : Math.max(0, prod.stockQuantity - qty);

      await updateEntity('products', prod.id, { stockQuantity: nextStock });
      await createEntity('stock_movements', {
        productId: prod.id,
        productName: `${prod.name} ${prod.volume || ''}`.trim(),
        type: form.type,
        quantity: qty,
        reason: clampStr(form.reason, 240),
        reference: clampStr(form.reference, 80),
      });
      notify(
        `${form.type === 'entry' ? 'Entrée' : 'Sortie'} de ${formatNumber(qty)} unités enregistrée pour ${prod.name}.`,
        'success'
      );
      setMvtOpen(false);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erreur mouvement stock.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Gestion des Stocks"
        subtitle="Suivi des stocks en temps réel, colisage et journal des bons d'entrée / sortie"
        actions={
          <>
            <button type="button" onClick={() => openMovement('exit')} className={BTN_SECONDARY}>
              <ArrowUpRight className="w-4 h-4 text-rose-600" />
              Sortie stock
            </button>
            <button type="button" onClick={() => openMovement('entry')} className={BTN_PRIMARY}>
              <ArrowDownLeft className="w-4 h-4" />
              Entrée stock
            </button>
          </>
        }
      />

      <KpiRow
        items={[
          { label: 'Références suivies', value: String(products.length) },
          {
            label: 'Articles sous seuil',
            value: String(lowStock.length),
            tone: lowStock.length > 0 ? 'warning' : 'positive',
          },
          { label: 'Valorisation stock (coût)', value: formatFcfa(totalValuation) },
          { label: 'Mouvements journalisés', value: String(stockMovements.length) },
        ]}
      />

      <div className="grid lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">État actuel du magasin</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-medium text-slate-500">
                  <th className="px-5 py-3">Produit</th>
                  <th className="px-5 py-3 text-right">Unités</th>
                  <th className="px-5 py-3 text-right">Colis</th>
                  <th className="px-5 py-3 text-right">Seuil</th>
                  <th className="px-5 py-3">État</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((p) => {
                  const low = p.stockQuantity <= p.stockThreshold;
                  const packs = p.unitsPerPackaging ? Math.floor(p.stockQuantity / p.unitsPerPackaging) : p.stockQuantity;
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="px-5 py-3">
                        <p className="font-medium text-slate-900">
                          {p.name} {p.volume ? `· ${p.volume}` : ''}
                        </p>
                        <p className="text-xs text-slate-500">{PRODUCT_CATEGORY_LABELS[p.category].label}</p>
                      </td>
                      <td className="px-5 py-3 text-right font-mono font-semibold tabular-nums text-slate-900">
                        {formatNumber(p.stockQuantity)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-600 tabular-nums">
                        {formatNumber(packs)} {p.packagingLabel || 'u.'}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs text-slate-500 tabular-nums">
                        {formatNumber(p.stockThreshold)}
                      </td>
                      <td className={`px-5 py-3 text-xs font-semibold ${low ? 'text-rose-700' : 'text-emerald-700'}`}>
                        {low ? 'Réappro. urgente' : 'Normal'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="font-display text-base font-semibold text-slate-900">Historique des mouvements</h3>
          </div>
          <div className="divide-y divide-slate-100 max-h-[520px] overflow-y-auto">
            {stockMovements.map((m) => (
              <div key={m.id} className="px-5 py-3.5 flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900 truncate">{m.productName}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{m.reason}</p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    {m.reference || '—'} · {formatDateFr(m.createdAt)}
                  </p>
                </div>
                <span
                  className={`font-mono text-sm font-semibold tabular-nums shrink-0 ${
                    m.type === 'entry' ? 'text-emerald-700' : 'text-rose-700'
                  }`}
                >
                  {m.type === 'entry' ? '+' : '-'}
                  {formatNumber(m.quantity)}
                </span>
              </div>
            ))}
            {stockMovements.length === 0 && (
              <p className="p-8 text-sm text-slate-500 text-center">Aucun mouvement enregistré.</p>
            )}
          </div>
        </section>
      </div>

      <Modal
        open={mvtOpen}
        onClose={() => setMvtOpen(false)}
        title={form.type === 'entry' ? 'Enregistrer une entrée de stock' : 'Enregistrer une sortie de stock'}
        maxWidth="max-w-lg"
      >
        <form onSubmit={handleMovement} className="space-y-4">
          <Field label="Article" required>
            <select required value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} className={INPUT_CLS}>
              {products.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.volume || ''} (Stock : {formatNumber(p.stockQuantity)})
                </option>
              ))}
            </select>
          </Field>
          <div className="grid sm:grid-cols-2 gap-4">
            <Field label="Type">
              <select
                value={form.type}
                onChange={(e) => setForm({ ...form, type: e.target.value as 'entry' | 'exit' })}
                className={INPUT_CLS}
              >
                <option value="entry">Entrée (+)</option>
                <option value="exit">Sortie (-)</option>
              </select>
            </Field>
            <Field label="Quantité (unités)" required>
              <input
                type="number"
                min={1}
                required
                value={form.quantity}
                onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                className={`${INPUT_CLS} font-mono`}
              />
            </Field>
          </div>
          <Field label="Référence bon (BE / BS)">
            <input
              type="text"
              value={form.reference}
              onChange={(e) => setForm({ ...form, reference: e.target.value })}
              className={`${INPUT_CLS} font-mono`}
            />
          </Field>
          <Field label="Motif" required>
            <input
              type="text"
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              className={INPUT_CLS}
            />
          </Field>
          <div className="flex justify-end gap-2.5 pt-2">
            <button type="button" onClick={() => setMvtOpen(false)} className={BTN_SECONDARY}>Annuler</button>
            <button type="submit" disabled={saving} className={BTN_PRIMARY}>{saving ? 'Validation...' : 'Valider le mouvement'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
