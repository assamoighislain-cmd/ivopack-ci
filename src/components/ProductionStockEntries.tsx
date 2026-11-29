import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import type { ProductionReport, ProductionOrderProduct } from '../lib/types';
import {
  Inbox, CheckCircle2, XCircle, X, AlertCircle, RefreshCw, Box, FileText,
} from 'lucide-react';
import { unitsToPacks } from '../lib/packUtils';

interface PendingEntry {
  report: ProductionReport;
  proposedLines: { product_id: string; product_name: string; volume: string; qty: number; packs_produced?: number | null; remaining_bottles?: number | null; bottles_per_pack?: number | null }[];
}

export default function ProductionStockEntries({ userId }: { userId: string }) {
  const [entries, setEntries] = useState<PendingEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [validating, setValidating] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<string | null>(null);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase
      .from('production_reports')
      .select(`
        id, order_id, quantity_produced, quantity_rejected, notes,
        stock_entry_status, entry_slip_id, materials_consumed,
        reported_at, created_at,
        production_report_products(*, products(name, volume, bottles_per_pack)),
        production_orders(
          id, reference, title, quantity_planned,
          production_order_products(*, products(*))
        )
      `)
      .eq('stock_entry_status', 'pending')
      .order('reported_at', { ascending: false });

    if (!data) { setLoading(false); return; }

    const pending: PendingEntry[] = (data as unknown as ProductionReport[]).map(report => {
      const order = report.production_orders;
      const reportProducts = report.production_report_products ?? [];
      const orderProducts = (order?.production_order_products ?? []) as ProductionOrderProduct[];
      const totalPlanned = order?.quantity_planned ?? 0;

      let proposedLines: { product_id: string; product_name: string; volume: string; qty: number; packs_produced?: number | null; remaining_bottles?: number | null; bottles_per_pack?: number | null }[];

      if (reportProducts.length > 0) {
        // Use exact quantities from the detailed report
        proposedLines = reportProducts
          .filter(rp => rp.product_id && rp.quantity_produced > 0)
          .map(rp => ({
            product_id: rp.product_id!,
            product_name: rp.product_name,
            volume: rp.volume,
            qty: rp.quantity_produced,
            packs_produced: rp.packs_produced,
            remaining_bottles: rp.remaining_bottles,
            bottles_per_pack: rp.products?.bottles_per_pack ?? null,
          }));
      } else {
        // Fallback: proportional calculation from planned quantities
        proposedLines = orderProducts
          .filter(p => p.product_id)
          .map(p => ({
            product_id: p.product_id!,
            product_name: p.product_name,
            volume: p.volume,
            qty: totalPlanned > 0 ? Math.round((p.quantity_planned / totalPlanned) * report.quantity_produced) : 0,
          }))
          .filter(l => l.qty > 0);
      }

      return { report, proposedLines };
    });

    setEntries(pending);
    setLoading(false);
  }, []);

  useEffect(() => { fetchEntries(); }, [fetchEntries]);

  const handleValidate = async (entry: PendingEntry) => {
    setValidating(entry.report.id);
    const { report, proposedLines } = entry;
    const order = report.production_orders;

    const d = new Date();
    const slipRef = `BE-PROD-${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 9000) + 1000)}`;

    const { data: slipData, error: slipErr } = await supabase
      .from('entry_slips')
      .insert({
        user_id: userId, reference: slipRef, source: order?.reference ?? null,
        motif: 'Production', notes: `OF: ${order?.reference} — ${order?.title}`,
      })
      .select().single();

    if (slipErr || !slipData) {
      setValidating(null);
      alert('Erreur: ' + slipErr?.message);
      return;
    }

    const slipId = (slipData as { id: string }).id;
    const productIds = proposedLines.map(l => l.product_id);
    const { data: currentStocks } = await supabase.from('stock').select('product_id, quantity').in('product_id', productIds);
    const stockMap: Record<string, number> = {};
    (currentStocks ?? []).forEach((s: { product_id: string; quantity: number }) => { stockMap[s.product_id] = s.quantity; });

    for (const line of proposedLines) {
      const newQty = (stockMap[line.product_id] ?? 0) + line.qty;
      await supabase.from('stock').upsert(
        { user_id: userId, product_id: line.product_id, quantity: newQty, updated_at: new Date().toISOString() },
        { onConflict: 'product_id' }
      );
      await supabase.from('stock_movements').insert({
        user_id: userId, product_id: line.product_id, type: 'entry', quantity: line.qty,
        reason: `Production ${order?.reference}`, entry_slip_id: slipId,
        production_order_id: report.order_id, production_report_id: report.id,
      });
      await supabase.from('entry_slip_items').insert({
        slip_id: slipId, product_id: line.product_id,
        product_name: line.product_name, volume: line.volume, quantity: line.qty,
      });
    }

    await supabase.from('production_reports')
      .update({ stock_entry_status: 'validated', entry_slip_id: slipId })
      .eq('id', report.id);

    setValidating(null);
    setEntries(prev => prev.filter(e => e.report.id !== report.id));
  };

  const handleReject = async (reportId: string) => {
    await supabase.from('production_reports').update({ stock_entry_status: 'rejected' }).eq('id', reportId);
    setEntries(prev => prev.filter(e => e.report.id !== reportId));
    setRejecting(null);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-orange-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <p className="text-sm text-slate-500">
          {entries.length === 0 ? 'Aucune entrée en attente'
            : `${entries.length} entrée${entries.length > 1 ? 's' : ''} en attente de validation`}
        </p>
        <button onClick={fetchEntries} className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors">
          <RefreshCw className="w-4 h-4" />
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="text-center py-20">
          <Inbox className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-slate-500 text-sm">Aucun rapport en attente de validation</p>
          <p className="text-slate-400 text-xs mt-1">Les rapports soumis par les techniciens apparaîtront ici</p>
        </div>
      ) : (
        <div className="space-y-4">
          {entries.map(entry => {
            const { report, proposedLines } = entry;
            const order = report.production_orders;
            const isValidating = validating === report.id;
            const isRejecting = rejecting === report.id;

            return (
              <div key={report.id} className="bg-white rounded-2xl border border-slate-200 p-5 shadow-sm">
                <div className="flex items-start justify-between gap-4 mb-4">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs text-orange-700 bg-orange-50 px-2 py-0.5 rounded">{order?.reference ?? '-'}</span>
                      <span className="text-xs font-medium text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">En attente</span>
                    </div>
                    <p className="text-sm font-semibold text-slate-800 mt-1">{order?.title}</p>
                    <p className="text-xs text-slate-400 mt-0.5">
                      Rapport du {new Date(report.reported_at).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' })}
                    </p>
                  </div>
                  <div className="text-right flex-shrink-0">
                    <p className="text-xs text-slate-400">Produit</p>
                    <p className="text-2xl font-bold text-green-700">{unitsToPacks(report.quantity_produced, report.production_report_products?.[0]?.products)}</p>
                  </div>
                </div>

                {proposedLines.length > 0 ? (
                  <div className="mb-4">
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5" /> Entrées proposées
                    </p>
                    <div className="space-y-1.5">
                      {proposedLines.map((line, i) => {
                        const hasPacks = line.bottles_per_pack && line.packs_produced != null;
                        return (
                          <div key={i} className="flex items-center justify-between bg-green-50 rounded-xl px-4 py-2.5">
                            <div className="flex items-center gap-2 min-w-0">
                              <Box className="w-3.5 h-3.5 text-green-600 flex-shrink-0" />
                              <span className="text-sm font-medium text-slate-800 truncate">{line.product_name}</span>
                              {line.volume && <span className="text-xs text-slate-400 flex-shrink-0">{line.volume}</span>}
                            </div>
                            <div className="flex-shrink-0 ml-4 text-right">
                              {hasPacks ? (
                                <>
                                  <span className="text-sm font-bold text-green-700">+{line.qty} btl</span>
                                  <p className="text-xs text-green-600">
                                    {line.packs_produced} pack{(line.packs_produced ?? 0) !== 1 ? 's' : ''} + {line.remaining_bottles ?? 0} rest.
                                  </p>
                                </>
                              ) : (
                                <span className="text-sm font-bold text-green-700">+{line.qty} u.</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="mb-4 bg-slate-50 rounded-xl p-3 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-slate-400" />
                    <p className="text-xs text-slate-500">Aucun produit fini défini dans cet OF.</p>
                  </div>
                )}

                {report.notes && (
                  <p className="text-xs text-slate-500 italic mb-4 bg-slate-50 rounded-xl px-3 py-2">{report.notes}</p>
                )}

                {!isRejecting ? (
                  <div className="flex gap-3">
                    <button onClick={() => handleValidate(entry)} disabled={isValidating || proposedLines.length === 0}
                      className="flex-1 flex items-center justify-center gap-2 bg-green-600 hover:bg-green-700 text-white font-medium py-2.5 rounded-xl text-sm transition-colors disabled:opacity-50">
                      {isValidating
                        ? <><div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" /> Validation...</>
                        : <><CheckCircle2 className="w-4 h-4" /> Valider et entrer en stock</>
                      }
                    </button>
                    <button onClick={() => setRejecting(report.id)} disabled={isValidating}
                      className="px-4 py-2.5 text-red-600 border border-red-200 hover:bg-red-50 font-medium rounded-xl text-sm transition-colors disabled:opacity-50">
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex gap-3">
                    <button onClick={() => handleReject(report.id)}
                      className="flex-1 bg-red-600 hover:bg-red-700 text-white font-medium py-2.5 rounded-xl text-sm transition-colors flex items-center justify-center gap-2">
                      <XCircle className="w-4 h-4" /> Confirmer le refus
                    </button>
                    <button onClick={() => setRejecting(null)}
                      className="flex-1 border border-slate-200 text-slate-600 font-medium py-2.5 rounded-xl hover:bg-slate-50 text-sm transition-colors">
                      Annuler
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
