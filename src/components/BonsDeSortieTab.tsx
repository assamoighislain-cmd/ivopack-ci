import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type { Product, DeliverySlip, DeliverySlipItem, ProductCategoryConfig } from '../lib/types';
import { Plus, FileText, Trash2, X, Package, Printer, Filter, CheckCircle2, Clock } from 'lucide-react';
import { getPackInfo, unitsToPacks } from '../lib/packUtils';

const MOTIFS = ['Livraison client', 'Vente directe', 'Don', 'Casse / Perte', 'Transfert interne', 'Autre'];

interface SlipLine {
  product_id: string;
  quantity: number;
  pack_qty: number;
}

interface SlipWithItems extends DeliverySlip {
  delivery_slip_items: (DeliverySlipItem & { products?: Product | null })[];
}

function printSlipPDF(slip: SlipWithItems) {
  const productItems = slip.delivery_slip_items;
  const total = productItems.reduce((s, i) => s + i.quantity, 0);
  const date = new Date(slip.created_at).toLocaleDateString('fr-FR', {
    weekday: 'long', day: '2-digit', month: 'long', year: 'numeric',
  });

  const rows = productItems.map((item, i) => {
    const pi = getPackInfo(item.products);
    const packStr = pi ? unitsToPacks(item.quantity, item.products) : '—';
    return `
    <tr>
      <td class="center">${i + 1}</td>
      <td>${item.product_name}</td>
      <td class="center">${item.volume ?? '—'}</td>
      <td class="center bold">${item.quantity}</td>
      <td class="center">${packStr}</td>
    </tr>`;
  }).join('');

  const totalPacks = productItems.reduce((acc, item) => {
    const pi = getPackInfo(item.products);
    return acc + (pi ? item.quantity / pi.packSize : 0);
  }, 0);
  const totalPacksStr = totalPacks > 0 ? ` ≈ ${totalPacks.toFixed(1)} packs` : '';

  const html = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>Bon de sortie ${slip.reference}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Helvetica Neue', Arial, sans-serif; font-size: 11px; color: #1e293b; background: #fff; padding: 24px 28px; }
    @page { size: A4; margin: 20mm 18mm 20mm 18mm; }
    @media print { body { padding: 0; } .no-print { display: none; } }

    /* Header */
    .header { display: flex; justify-content: space-between; align-items: flex-start; padding-bottom: 16px; border-bottom: 2px solid #0f172a; margin-bottom: 20px; }
    .company-block h1 { font-size: 20px; font-weight: 800; color: #0f172a; letter-spacing: -0.5px; }
    .company-block p { font-size: 10px; color: #64748b; margin-top: 2px; }
    .doc-block { text-align: right; }
    .doc-block .doc-title { font-size: 16px; font-weight: 700; color: #0f172a; text-transform: uppercase; letter-spacing: 1px; }
    .doc-block .doc-ref { font-size: 13px; font-weight: 600; color: #2563eb; font-family: monospace; margin-top: 4px; }
    .doc-block .doc-date { font-size: 10px; color: #64748b; margin-top: 3px; }

    /* Info grid */
    .info-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 20px; }
    .info-block { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px; padding: 10px 12px; }
    .info-block .label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #94a3b8; margin-bottom: 4px; }
    .info-block .value { font-size: 12px; font-weight: 600; color: #1e293b; }
    .info-block .value.muted { font-weight: 400; color: #64748b; font-style: italic; }

    /* Notes */
    .notes-block { background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 10px 12px; margin-bottom: 20px; }
    .notes-block .label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #92400e; margin-bottom: 4px; }
    .notes-block p { font-size: 11px; color: #78350f; }

    /* Table */
    .table-wrap { margin-bottom: 16px; }
    table { width: 100%; border-collapse: collapse; }
    thead tr { background: #0f172a; color: #fff; }
    thead th { padding: 8px 10px; text-align: left; font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; }
    thead th.center { text-align: center; }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tbody tr td { padding: 7px 10px; border-bottom: 1px solid #e2e8f0; font-size: 11px; color: #334155; }
    tbody tr:last-child td { border-bottom: none; }
    td.center { text-align: center; }
    td.bold { font-weight: 700; color: #0f172a; }

    /* Total */
    .total-row { display: flex; justify-content: flex-end; margin-bottom: 28px; }
    .total-box { background: #0f172a; color: #fff; padding: 10px 20px; border-radius: 6px; display: flex; align-items: center; gap: 12px; }
    .total-box .total-label { font-size: 10px; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px; opacity: 0.7; }
    .total-box .total-value { font-size: 18px; font-weight: 800; }

    /* Signatures */
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 40px 60px; margin-bottom: 28px; }
    .sig-block { border-top: 1px solid #cbd5e1; padding-top: 8px; }
    .sig-block .sig-label { font-size: 9px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.5px; color: #94a3b8; margin-bottom: 36px; }
    .sig-block .sig-name { font-size: 10px; color: #64748b; border-top: 1px solid #e2e8f0; padding-top: 4px; }

    /* Footer */
    .footer { border-top: 1px solid #e2e8f0; padding-top: 10px; text-align: center; font-size: 9px; color: #94a3b8; }

    /* Print button */
    .toolbar { position: sticky; top: 0; background: #f1f5f9; border-bottom: 1px solid #e2e8f0; padding: 10px 16px; display: flex; align-items: center; gap: 12px; margin: -24px -28px 24px; }
    .print-btn { padding: 8px 20px; background: #2563eb; color: #fff; border: none; border-radius: 6px; font-size: 13px; font-weight: 600; cursor: pointer; display: flex; align-items: center; gap: 6px; }
    .print-btn:hover { background: #1d4ed8; }
    .toolbar-title { font-size: 12px; font-weight: 600; color: #64748b; }
  </style>
</head>
<body>

  <div class="toolbar no-print">
    <button class="print-btn" onclick="window.print()">&#128438; Imprimer / Enregistrer en PDF</button>
    <span class="toolbar-title">${slip.reference}</span>
  </div>

  <div class="header">
    <div class="company-block">
      <h1>Mon Entreprise</h1>
      <p>Gestion de stock &amp; production</p>
    </div>
    <div class="doc-block">
      <div class="doc-title">Bon de Sortie</div>
      <div class="doc-ref">${slip.reference}</div>
      <div class="doc-date">${date}</div>
    </div>
  </div>

  <div class="info-grid">
    <div class="info-block">
      <div class="label">Destination</div>
      <div class="value ${!slip.destination ? 'muted' : ''}">${slip.destination ?? 'Non renseignée'}</div>
    </div>
    <div class="info-block">
      <div class="label">Motif</div>
      <div class="value ${!slip.motif ? 'muted' : ''}">${slip.motif ?? 'Non renseigné'}</div>
    </div>
  </div>

  ${slip.notes ? `
  <div class="notes-block">
    <div class="label">Observations</div>
    <p>${slip.notes}</p>
  </div>
  ` : ''}

  <div class="table-wrap">
    <table>
      <thead>
        <tr>
          <th class="center" style="width:36px">N°</th>
          <th>Désignation</th>
          <th class="center" style="width:80px">Volume / Unité</th>
          <th class="center" style="width:80px">Bouteilles</th>
          <th class="center" style="width:100px">Packs</th>
        </tr>
      </thead>
      <tbody>
        ${rows}
      </tbody>
    </table>
  </div>

  <div class="total-row">
    <div class="total-box">
      <span class="total-label">Total articles</span>
      <span class="total-value">${total}${totalPacksStr}</span>
    </div>
  </div>

  </div>

  <div class="signatures">
    <div class="sig-block">
      <div class="sig-label">Signature de l'administrateur</div>
      <div class="sig-name">Nom &amp; Cachet</div>
    </div>
    <div class="sig-block">
      <div class="sig-label">Signature du gestionnaire de stock</div>
      <div class="sig-name">Nom &amp; Cachet</div>
    </div>
  </div>

  <div class="footer">
    Document généré le ${new Date().toLocaleDateString('fr-FR')} &nbsp;·&nbsp; ${slip.reference}
  </div>

</body>
</html>`;

  const win = window.open('', '_blank', 'width=820,height=1100');
  if (!win) {
    alert('Le navigateur a bloqué la fenêtre. Veuillez autoriser les popups pour ce site.');
    return;
  }
  win.document.open();
  win.document.write(html);
  win.document.close();
  win.focus();
}

export default function BonsDeSortieTab() {
  const { user } = useAuth();
  const [slips, setSlips] = useState<SlipWithItems[]>([]);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMap, setStockMap] = useState<Record<string, number>>({});

  const [showForm, setShowForm] = useState(false);
  const [selectedSlip, setSelectedSlip] = useState<SlipWithItems | null>(null);
  const [form, setForm] = useState({ destination: '', motif: 'Livraison client', notes: '' });
  const [lines, setLines] = useState<SlipLine[]>([{ product_id: '', quantity: 1, pack_qty: 1 }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [categories, setCategories] = useState<ProductCategoryConfig[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [slipsRes, productsRes, stockRes, catRes] = await Promise.all([
      supabase
        .from('delivery_slips')
        .select('*, delivery_slip_items(*, products(name, volume, category, bottles_per_pack, units_per_packaging, packaging_label))')
        .order('created_at', { ascending: false }),
      supabase.from('products').select('*').order('name'),
      supabase.from('stock').select('product_id, quantity'),
      supabase.from('product_categories').select('*').order('sort_order'),
    ]);
    if (catRes.data) setCategories(catRes.data as ProductCategoryConfig[]);
    if (slipsRes.data) setSlips(slipsRes.data as SlipWithItems[]);
    if (productsRes.data) setProducts(productsRes.data as Product[]);
    if (stockRes.data) {
      const map: Record<string, number> = {};
      (stockRes.data as { product_id: string; quantity: number }[]).forEach(s => {
        map[s.product_id] = s.quantity;
      });
      setStockMap(map);
    }
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const openForm = () => {
    setForm({ destination: '', motif: 'Livraison client', notes: '' });
    setLines([{ product_id: '', quantity: 1, pack_qty: 1 }]);
    setError(null);
    setShowForm(true);
  };

  const addLine = () => setLines(prev => [...prev, { product_id: '', quantity: 1, pack_qty: 1 }]);
  const removeLine = (i: number) => setLines(prev => prev.filter((_, idx) => idx !== i));
  const updateLine = (i: number, field: keyof SlipLine, value: string | number) => {
    setLines(prev => prev.map((l, idx) => {
      if (idx !== i) return l;
      const updated = { ...l, [field]: value };
      if (field === 'product_id') {
        const product = products.find(p => p.id === value);
        const packInfo = product ? getPackInfo(product) : null;
        updated.pack_qty = 1;
        updated.quantity = packInfo ? packInfo.packSize : 1;
      }
      if (field === 'pack_qty') {
        const product = products.find(p => p.id === l.product_id);
        const packInfo = product ? getPackInfo(product) : null;
        updated.quantity = packInfo ? (Number(value) || 0) * packInfo.packSize : Number(value) || 1;
      }
      if (field === 'quantity' && !getPackInfo(products.find(p => p.id === l.product_id)!)) {
        updated.pack_qty = 0;
      }
      return updated;
    }));
  };

  // Products already picked in other lines (to avoid duplicates)
  const usedProductIds = (currentIndex: number) =>
    lines.filter((_, i) => i !== currentIndex).map(l => l.product_id).filter(Boolean);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;

    const validLines = lines.filter(l => l.product_id && l.quantity > 0);
    if (validLines.length === 0) {
      setError('Ajoutez au moins un produit.');
      return;
    }

    for (const line of validLines) {
      const available = stockMap[line.product_id] ?? 0;
      if (line.quantity > available) {
        const product = products.find(p => p.id === line.product_id);
        setError(`Stock insuffisant pour "${product?.name}". Disponible: ${available}`);
        return;
      }
    }

    setSaving(true);
    setError(null);

    const { data: slipData, error: slipError } = await supabase
      .from('delivery_slips')
      .insert({
        user_id: user.id,
        reference: '',
        destination: form.destination || null,
        motif: form.motif || null,
        notes: form.notes || null,
      })
      .select()
      .single();

    if (slipError || !slipData) {
      setError(slipError?.message ?? 'Erreur lors de la creation du bon.');
      setSaving(false);
      return;
    }

    const slipId = (slipData as DeliverySlip).id;

    const itemsToInsert = validLines.map(line => {
      const product = products.find(p => p.id === line.product_id)!;
      return {
        slip_id: slipId,
        product_id: line.product_id,
        product_name: product.name,
        volume: product.volume,
        quantity: line.quantity,
        is_bom_generated: false,
      };
    });

    const { error: itemsError } = await supabase
      .from('delivery_slip_items')
      .insert(itemsToInsert);

    if (itemsError) {
      setError(`Erreur lors de l'ajout des articles: ${itemsError.message}`);
      await supabase.from('delivery_slips').delete().eq('id', slipId);
      setSaving(false);
      return;
    }

    setShowForm(false);
    fetchData();
    setSaving(false);
  };

  const [validating, setValidating] = useState(false);
  const validatingRef = useRef(false);
  const [validateError, setValidateError] = useState<string | null>(null);

  const validateSlip = async (slip: SlipWithItems) => {
    if (!user || slip.validated || validatingRef.current) return;
    validatingRef.current = true;
    setValidating(true);
    setValidateError(null);

    const { data, error } = await supabase.rpc('validate_delivery_slip', {
      p_slip_id: slip.id,
      p_user_id: user.id,
    });

    if (error) {
      setValidateError(error.message);
      validatingRef.current = false;
      setValidating(false);
      return;
    }

    const result = data as { error?: string; success?: boolean } | null;
    if (result?.error) {
      setValidateError(result.error);
      validatingRef.current = false;
      setValidating(false);
      return;
    }

    validatingRef.current = false;
    setValidating(false);
    setSelectedSlip(null);
    fetchData();
  };

  const handleValidateClick = () => {
    if (!selectedSlip || validating) return;
    validateSlip(selectedSlip);
  };

  const slipTotal = (slip: SlipWithItems) =>
    slip.delivery_slip_items.reduce((s, item) => s + item.quantity, 0);

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <p className="text-slate-500 text-sm">{slips.length} bon{slips.length !== 1 ? 's' : ''} enregistre{slips.length !== 1 ? 's' : ''}</p>
        <button
          onClick={openForm}
          className="inline-flex items-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium px-4 py-2.5 rounded-xl transition-colors shadow-sm text-sm"
        >
          <Plus className="w-4 h-4" />
          Nouveau bon de sortie
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : slips.length === 0 ? (
        <div className="text-center py-20">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun bon de sortie enregistre</p>
          <button onClick={openForm} className="mt-3 text-primary-600 hover:text-primary-700 text-sm font-medium">
            Creer le premier bon
          </button>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50">
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Reference</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Date</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Destination</th>
                  <th className="text-left px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Motif</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Qte totale</th>
                  <th className="text-center px-4 py-3 text-xs font-semibold text-slate-600 uppercase tracking-wider">Statut</th>
                  <th className="w-8"></th>
                </tr>
              </thead>
              <tbody>
                {slips.map(slip => (
                  <tr
                    key={slip.id}
                    onClick={() => setSelectedSlip(slip)}
                    className="border-b border-slate-100 last:border-0 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="px-4 py-3">
                      <span className="inline-flex items-center gap-1.5 font-mono text-sm font-semibold text-primary-700 bg-primary-50 px-2.5 py-0.5 rounded-lg">
                        <FileText className="w-3.5 h-3.5" />
                        {slip.reference}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      {new Date(slip.created_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric' })}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-700">{slip.destination ?? <span className="text-slate-400">—</span>}</td>
                    <td className="px-4 py-3">
                      <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2 py-0.5 rounded-full">{slip.motif ?? '—'}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span className="text-sm font-bold text-slate-800">{slipTotal(slip)}</span>
                    </td>
                    <td className="px-4 py-3 text-center">
                      {slip.validated ? (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Valide
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                          <Clock className="w-3.5 h-3.5" /> En attente
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-3">
                      <button
                        onClick={e => { e.stopPropagation(); printSlipPDF(slip); }}
                        className="p-1 text-slate-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg transition-colors"
                        title="Imprimer / PDF"
                      >
                        <Printer className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Creation form modal */}
      {showForm && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setShowForm(false)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-xl max-h-[90vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="flex items-center justify-between px-6 pt-5 pb-4 border-b border-slate-100">
              <h2 className="text-lg font-semibold text-slate-800">Nouveau bon de sortie</h2>
              <button onClick={() => setShowForm(false)} className="text-slate-400 hover:text-slate-600 transition-colors">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto px-6 py-4 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Destination</label>
                  <input
                    type="text"
                    value={form.destination}
                    onChange={e => setForm(f => ({ ...f, destination: e.target.value }))}
                    placeholder="Client, lieu..."
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1.5">Motif</label>
                  <select
                    value={form.motif}
                    onChange={e => setForm(f => ({ ...f, motif: e.target.value }))}
                    className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-white"
                  >
                    {MOTIFS.map(m => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes</label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={e => setForm(f => ({ ...f, notes: e.target.value }))}
                  placeholder="Observations eventuelles..."
                  className="w-full px-3 py-2.5 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent resize-none"
                />
              </div>

              {/* Product lines */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-slate-700">Produits *</label>
                  <div className="flex items-center gap-2">
                    <div className="relative">
                      <Filter className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <select
                        value={categoryFilter}
                        onChange={e => setCategoryFilter(e.target.value)}
                        className="pl-8 pr-2 py-1.5 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                      >
                        <option value="all">Toutes catégories</option>
                        {categories.map(cat => (
                          <option key={cat.id} value={cat.key}>{cat.label}</option>
                        ))}
                      </select>
                    </div>
                    <button type="button" onClick={addLine} className="text-xs text-primary-600 hover:text-primary-700 font-medium flex items-center gap-1">
                      <Plus className="w-3.5 h-3.5" /> Ajouter
                    </button>
                  </div>
                </div>
                <div className="space-y-2">
                  {lines.map((line, i) => {
                    const selectedProduct = products.find(p => p.id === line.product_id);
                    const available = line.product_id ? (stockMap[line.product_id] ?? 0) : null;
                    const overStock = available !== null && line.quantity > available;
                    const excluded = usedProductIds(i);
                    const packInfo = selectedProduct ? getPackInfo(selectedProduct) : null;
                    return (
                      <div key={i} className="flex items-center gap-2">
                        <select
                          value={line.product_id}
                          onChange={e => updateLine(i, 'product_id', e.target.value)}
                          className="flex-1 px-3 py-2 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
                        >
                          <option value="">-- Choisir un produit --</option>
                          {products.filter(p => categoryFilter === 'all' || p.category === categoryFilter).map(p => (
                            <option key={p.id} value={p.id} disabled={excluded.includes(p.id)}>
                              {p.name} ({p.volume}) — stock: {stockMap[p.id] ?? 0}
                            </option>
                          ))}
                        </select>
                        {packInfo ? (
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            <input
                              type="number"
                              min={1}
                              value={line.pack_qty}
                              onChange={e => updateLine(i, 'pack_qty', Number(e.target.value) || 1)}
                              className={`w-16 px-2 py-2 border rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-500 ${overStock ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
                            />
                            <span className="text-xs text-slate-500 w-14">{packInfo.packLabel}{line.pack_qty > 1 ? 's' : ''}</span>
                            <span className="text-xs text-slate-400 w-20 text-right">= {line.quantity} {selectedProduct?.volume || 'u'}</span>
                          </div>
                        ) : (
                          <>
                            <input
                              type="number"
                              min={1}
                              max={available ?? undefined}
                              value={line.quantity}
                              onChange={e => updateLine(i, 'quantity', Number(e.target.value) || 1)}
                              className={`w-20 px-3 py-2 border rounded-xl text-sm text-center focus:outline-none focus:ring-2 focus:ring-primary-500 ${overStock ? 'border-red-400 bg-red-50' : 'border-slate-200'}`}
                            />
                            {selectedProduct && (
                              <span className="text-xs text-slate-400 flex-shrink-0 w-12 text-center">{selectedProduct.volume}</span>
                            )}
                          </>
                        )}
                        {lines.length > 1 && (
                          <button type="button" onClick={() => removeLine(i)} className="text-slate-400 hover:text-red-500 transition-colors flex-shrink-0">
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {error && (
                <div className="bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{error}</div>
              )}
            </form>
            <div className="px-6 pb-5 pt-3 border-t border-slate-100 flex gap-3">
              <button
                type="button"
                onClick={handleSubmit}
                disabled={saving}
                className="flex-1 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors disabled:opacity-50"
              >
                {saving ? 'Enregistrement...' : 'Enregistrer le bon'}
              </button>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="px-5 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors"
              >
                Annuler
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Slip detail modal */}
      {selectedSlip && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4" onClick={() => setSelectedSlip(null)}>
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[85vh] flex flex-col" onClick={e => e.stopPropagation()}>
            <div className="px-6 pt-5 pb-4 border-b border-slate-100">
              <div className="flex items-start justify-between">
                <div>
                  <span className="inline-flex items-center gap-1.5 font-mono text-base font-bold text-primary-700 bg-primary-50 px-3 py-1 rounded-lg mb-1">
                    <FileText className="w-4 h-4" />
                    {selectedSlip.reference}
                  </span>
                  <p className="text-sm text-slate-500 mt-1">
                    {new Date(selectedSlip.created_at).toLocaleDateString('fr-FR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}
                  </p>
                </div>
                <button onClick={() => setSelectedSlip(null)} className="text-slate-400 hover:text-slate-600">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="flex flex-wrap gap-3 mt-3">
                {selectedSlip.destination && (
                  <div className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                    <span className="text-slate-400 mr-1">Destination:</span>{selectedSlip.destination}
                  </div>
                )}
                {selectedSlip.motif && (
                  <div className="text-xs text-slate-600 bg-slate-100 px-2.5 py-1 rounded-lg">
                    <span className="text-slate-400 mr-1">Motif:</span>{selectedSlip.motif}
                  </div>
                )}
              </div>
              {selectedSlip.notes && (
                <p className="text-sm text-slate-500 mt-2 italic">{selectedSlip.notes}</p>
              )}
            </div>
            <div className="flex-1 overflow-y-auto px-6 py-4">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left pb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Produit</th>
                    <th className="text-center pb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Volume</th>
                    <th className="text-right pb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Bouteilles</th>
                    <th className="text-right pb-2 text-xs font-semibold text-slate-500 uppercase tracking-wider">Packs</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedSlip.delivery_slip_items.map(item => {
                    const packInfo = getPackInfo(item.products);
                    return (
                      <tr key={item.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2.5 text-sm font-medium text-slate-800">
                          <div className="flex items-center gap-2">
                            <Package className="w-4 h-4 text-slate-400" />
                            {item.product_name}
                          </div>
                        </td>
                        <td className="py-2.5 text-center">
                          <span className="text-xs font-medium bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">{item.volume}</span>
                        </td>
                        <td className="py-2.5 text-right text-sm font-bold text-slate-800">
                          {item.quantity}
                        </td>
                        <td className="py-2.5 text-right text-sm text-slate-600">
                          {packInfo ? (
                            <span className="font-medium">{unitsToPacks(item.quantity, item.products)}</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t border-slate-200">
                    <td colSpan={2} className="pt-3 text-sm font-semibold text-slate-700">Total</td>
                    <td className="pt-3 text-right text-sm font-bold text-primary-700">{slipTotal(selectedSlip)} bouteilles</td>
                    <td className="pt-3 text-right text-sm text-slate-500">
                      {(() => {
                        const totalPacks = selectedSlip.delivery_slip_items.reduce((acc, item) => {
                          const pi = getPackInfo(item.products);
                          return acc + (pi ? item.quantity / pi.packSize : 0);
                        }, 0);
                        return totalPacks > 0 ? `≈ ${totalPacks.toFixed(1)} packs` : '';
                      })()}
                    </td>
                  </tr>
                </tfoot>
              </table>

            </div>
            {validateError && (
              <div className="mx-6 mb-3 bg-red-50 text-red-700 text-sm rounded-xl p-3 border border-red-100">{validateError}</div>
            )}
            <div className="px-6 pb-5 pt-3 border-t border-slate-100 flex gap-3">
              <button
                onClick={() => printSlipPDF(selectedSlip)}
                className="flex-1 flex items-center justify-center gap-2 bg-primary-600 hover:bg-primary-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm"
              >
                <Printer className="w-4 h-4" /> Imprimer / PDF
              </button>
              {selectedSlip.validated ? (
                <button
                  onClick={() => setSelectedSlip(null)}
                  className="flex-1 flex items-center justify-center gap-2 px-5 py-2.5 border border-emerald-200 text-emerald-700 font-medium rounded-xl bg-emerald-50 text-sm"
                >
                  <CheckCircle2 className="w-4 h-4" /> Valide
                </button>
              ) : (
                <button
                  onClick={() => validateSlip(selectedSlip)}
                  disabled={validating}
                  className="flex-1 flex items-center justify-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium py-2.5 rounded-xl transition-colors text-sm disabled:opacity-50"
                >
                  <CheckCircle2 className="w-4 h-4" /> {validating ? 'Validation...' : 'Valider le bon'}
                </button>
              )}
              <button
                onClick={() => setSelectedSlip(null)}
                className="px-5 py-2.5 border border-slate-200 text-slate-600 font-medium rounded-xl hover:bg-slate-50 transition-colors text-sm"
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
