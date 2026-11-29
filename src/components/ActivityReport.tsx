import { useEffect, useState, useMemo } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../hooks/useAuth';
import type {
  Order,
  StockMovement,
  Equipment,
  MaintenanceOrder,
  ProductionOrder,
  ProductionReport,
  CashTransaction,
  SpendingIntention,
  Product,
} from '../lib/types';
import {
  FileBarChart,
  Calendar,
  Printer,
  ShoppingBag,
  Warehouse,
  Wrench,
  Factory,
  Wallet,
  Boxes,
} from 'lucide-react';

type PeriodPreset = 'today' | 'week' | 'month' | 'quarter' | 'year' | 'all' | 'custom';

const fmtMoney = (n: number) => n.toLocaleString('fr-FR') + ' FCFA';
const fmtNum = (n: number) => n.toLocaleString('fr-FR');
const fmtDate = (s: string) => new Date(s).toLocaleDateString('fr-FR');
const fmtPct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) + '%' : '0%');

const presetLabels: Record<PeriodPreset, string> = {
  today: "Aujourd'hui",
  week: 'Cette semaine',
  month: 'Ce mois',
  quarter: 'Ce trimestre',
  year: 'Cette annee',
  all: 'Tout',
  custom: 'Personnalise',
};

export default function ActivityReport() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [preset, setPreset] = useState<PeriodPreset>('month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  // Raw data
  const [orders, setOrders] = useState<Order[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceOrder[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [productionReports, setProductionReports] = useState<ProductionReport[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [spendingIntentions, setSpendingIntentions] = useState<SpendingIntention[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      supabase.from('orders').select('*, clients(name), commercials(name), order_items(*)').order('created_at', { ascending: false }),
      supabase.from('stock_movements').select('*, products(name, volume)').order('created_at', { ascending: false }),
      supabase.from('products').select('*').order('name'),
      supabase.from('equipment').select('*').order('name'),
      supabase.from('maintenance_orders').select('*, equipment(name)').order('created_at', { ascending: false }),
      supabase.from('production_orders').select('*, production_order_products(*)').order('created_at', { ascending: false }),
      supabase.from('production_reports').select('*, production_orders(title, reference), production_stops(*)').order('reported_at', { ascending: false }),
      supabase.from('cash_transactions').select('*').order('created_at', { ascending: false }),
      supabase.from('spending_intentions').select('*').order('created_at', { ascending: false }),
    ]).then((results) => {
      if (results[0].data) setOrders(results[0].data as unknown as Order[]);
      if (results[1].data) setStockMovements(results[1].data as unknown as StockMovement[]);
      if (results[2].data) setProducts(results[2].data as unknown as Product[]);
      if (results[3].data) setEquipment(results[3].data as unknown as Equipment[]);
      if (results[4].data) setMaintenanceOrders(results[4].data as unknown as MaintenanceOrder[]);
      if (results[5].data) setProductionOrders(results[5].data as unknown as ProductionOrder[]);
      if (results[6].data) setProductionReports(results[6].data as unknown as ProductionReport[]);
      if (results[7].data) setCashTransactions(results[7].data as unknown as CashTransaction[]);
      if (results[8].data) setSpendingIntentions(results[8].data as unknown as SpendingIntention[]);
      setLoading(false);
    });
  }, [user]);

  // Compute date range
  const { rangeStart, rangeEnd, rangeLabel } = useMemo(() => {
    if (preset === 'custom') {
      const rs = startDate ? new Date(startDate + 'T00:00:00') : null;
      const re = endDate ? new Date(endDate + 'T23:59:59') : null;
      return { rangeStart: rs, rangeEnd: re, rangeLabel: `${startDate || '...'} → ${endDate || '...'}` };
    }
    const now = new Date();
    const end = new Date(now);
    end.setHours(23, 59, 59, 999);
    let start = new Date(now);
    start.setHours(0, 0, 0, 0);
    let label = presetLabels[preset];

    switch (preset) {
      case 'today':
        break;
      case 'week': {
        const day = start.getDay() || 7;
        start.setDate(start.getDate() - day + 1);
        label = `Semaine du ${fmtDate(start.toISOString())}`;
        break;
      }
      case 'month':
        start.setDate(1);
        label = start.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
        break;
      case 'quarter': {
        const q = Math.floor(start.getMonth() / 3);
        start.setMonth(q * 3, 1);
        label = `T${q + 1} ${start.getFullYear()}`;
        break;
      }
      case 'year':
        start.setMonth(0, 1);
        label = `Annee ${start.getFullYear()}`;
        break;
      case 'all':
        return { rangeStart: null, rangeEnd: null, rangeLabel: 'Toutes les donnees' };
    }
    return { rangeStart: start, rangeEnd: end, rangeLabel: label };
  }, [preset, startDate, endDate]);

  const inRange = (dateStr: string) => {
    const d = new Date(dateStr);
    if (rangeStart && d < rangeStart) return false;
    if (rangeEnd && d > rangeEnd) return false;
    return true;
  };

  // ─── Sales metrics ───
  const salesData = useMemo(() => {
    const filtered = orders.filter((o) => inRange(o.created_at));
    const delivered = filtered.filter((o) => o.status === 'delivered');
    const revenue = delivered.reduce((s, o) => s + o.total, 0);
    const pending = filtered.filter((o) => o.status === 'pending');
    const cancelled = filtered.filter((o) => o.status === 'cancelled');
    const delivering = filtered.filter((o) => o.status === 'delivering' || o.status === 'collected');

    // Top products from delivered orders
    const productMap: Record<string, { name: string; volume: string; qty: number; revenue: number }> = {};
    for (const o of delivered) {
      for (const item of (o.order_items ?? []) as unknown as { product_name: string; volume: string; quantity: number; subtotal: number }[]) {
        const key = `${item.product_name}-${item.volume}`;
        if (!productMap[key]) productMap[key] = { name: item.product_name, volume: item.volume, qty: 0, revenue: 0 };
        productMap[key].qty += item.quantity;
        productMap[key].revenue += item.subtotal;
      }
    }
    const topProducts = Object.values(productMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    // Top clients
    const clientMap: Record<string, { name: string; orders: number; revenue: number }> = {};
    for (const o of delivered) {
      const name = (o.clients as unknown as { name: string } | null)?.name ?? 'N/A';
      if (!clientMap[name]) clientMap[name] = { name, orders: 0, revenue: 0 };
      clientMap[name].orders++;
      clientMap[name].revenue += o.total;
    }
    const topClients = Object.values(clientMap).sort((a, b) => b.revenue - a.revenue).slice(0, 5);

    return { filtered, delivered, revenue, pending, cancelled, delivering, topProducts, topClients };
  }, [orders, rangeStart, rangeEnd]);

  // ─── Stock metrics ───
  const stockData = useMemo(() => {
    const filtered = stockMovements.filter((m) => inRange(m.created_at));
    const entries = filtered.filter((m) => m.type === 'entry');
    const exits = filtered.filter((m) => m.type === 'exit');
    const totalEntryQty = entries.reduce((s, m) => s + m.quantity, 0);
    const totalExitQty = exits.reduce((s, m) => s + m.quantity, 0);

    // Low stock products
    const lowStock = products.filter((p) => {
      // We don't have current stock here directly, but stock_threshold is on product
      return p.stock_threshold > 0; // products with a threshold defined
    });

    // Movements by product
    const moveByProduct: Record<string, { name: string; entries: number; exits: number }> = {};
    for (const m of filtered) {
      const name = (m.products as unknown as { name: string } | null)?.name ?? 'N/A';
      if (!moveByProduct[name]) moveByProduct[name] = { name, entries: 0, exits: 0 };
      if (m.type === 'entry') moveByProduct[name].entries += m.quantity;
      else moveByProduct[name].exits += m.quantity;
    }
    const topMoved = Object.values(moveByProduct).sort((a, b) => b.entries + b.exits - a.entries - a.exits).slice(0, 5);

    return { filtered, entries, exits, totalEntryQty, totalExitQty, topMoved };
  }, [stockMovements, products, rangeStart, rangeEnd]);

  // ─── Maintenance metrics ───
  const maintenanceData = useMemo(() => {
    const filtered = maintenanceOrders.filter((o) => inRange(o.created_at));
    const completed = filtered.filter((o) => o.status === 'completed');
    const inProgress = filtered.filter((o) => o.status === 'in_progress');
    const pending = filtered.filter((o) => o.status === 'pending');
    const urgent = filtered.filter((o) => o.priority === 'high' || o.priority === 'critical');

    // Equipment status summary
    const equipStatus = {
      operational: equipment.filter((e) => e.status === 'operational').length,
      maintenance: equipment.filter((e) => e.status === 'maintenance').length,
      broken: equipment.filter((e) => e.status === 'broken').length,
      decommissioned: equipment.filter((e) => e.status === 'decommissioned').length,
    };

    // By type
    const preventive = filtered.filter((o) => o.type === 'preventive').length;
    const corrective = filtered.filter((o) => o.type === 'corrective').length;
    const urgentType = filtered.filter((o) => o.type === 'urgent').length;

    return { filtered, completed, inProgress, pending, urgent, equipStatus, preventive, corrective, urgentType };
  }, [maintenanceOrders, equipment, rangeStart, rangeEnd]);

  // ─── Production metrics ───
  const productionData = useMemo(() => {
    const filtOrders = productionOrders.filter((o) => inRange(o.created_at));
    const filtReports = productionReports.filter((r) => inRange(r.reported_at ?? r.created_at));

    const completed = filtOrders.filter((o) => o.status === 'completed');
    const inProgress = filtOrders.filter((o) => o.status === 'in_progress');

    const totalProduced = filtReports.reduce((s, r) => s + (r.quantity_produced ?? 0), 0);
    const totalRejected = filtReports.reduce((s, r) => s + (r.quantity_rejected ?? 0), 0);
    const qualityRate = totalProduced + totalRejected > 0 ? (totalProduced / (totalProduced + totalRejected)) * 100 : 0;

    const totalCost = filtReports.reduce((s, r) => s + (r.total_material_cost ?? 0) + (r.labor_cost ?? 0) + (r.electricity_cost ?? 0) + (r.water_cost ?? 0), 0);

    const stops = filtReports.reduce((s, r) => s + ((r.production_stops as unknown as unknown[]) ?? []).length, 0);

    return { filtOrders, filtReports, completed, inProgress, totalProduced, totalRejected, qualityRate, totalCost, stops };
  }, [productionOrders, productionReports, rangeStart, rangeEnd]);

  // ─── Expenses metrics ───
  const expensesData = useMemo(() => {
    const filtCash = cashTransactions.filter((t) => inRange(t.created_at));
    const filtIntentions = spendingIntentions.filter((i) => inRange(i.created_at));

    const income = filtCash.filter((t) => t.type === 'income' || t.type === 'transfer_in').reduce((s, t) => s + t.amount, 0);
    const expense = filtCash.filter((t) => t.type === 'expense' || t.type === 'transfer_out').reduce((s, t) => s + t.amount, 0);
    const net = income - expense;

    // Expense by category
    const catMap: Record<string, number> = {};
    for (const t of filtCash.filter((t) => t.type === 'expense' || t.type === 'transfer_out')) {
      const cat = t.category ?? 'Autre';
      catMap[cat] = (catMap[cat] ?? 0) + t.amount;
    }
    const topCategories = Object.entries(catMap).sort((a, b) => b[1] - a[1]).slice(0, 5);

    // Spending intentions
    const pendingIntentions = filtIntentions.filter((i) => i.status === 'pending');
    const validatedIntentions = filtIntentions.filter((i) => i.status === 'validated');
    const rejectedIntentions = filtIntentions.filter((i) => i.status === 'rejected');
    const validatedAmount = validatedIntentions.reduce((s, i) => s + i.amount, 0);
    const pendingAmount = pendingIntentions.reduce((s, i) => s + i.amount, 0);

    return { filtCash, income, expense, net, topCategories, pendingIntentions, validatedIntentions, rejectedIntentions, validatedAmount, pendingAmount };
  }, [cashTransactions, spendingIntentions, rangeStart, rangeEnd]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="animate-fade-in">
      {/* Header — hidden on print, replaced by print header */}
      <div className="print-hide flex items-center gap-3 mb-6">
        <div className="w-10 h-10 rounded-xl bg-slate-700 flex items-center justify-center">
          <FileBarChart className="w-5 h-5 text-white" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-slate-800">Rapport d'activite</h1>
          <p className="text-slate-500 text-sm">Ventes, stock, maintenance, production et depenses</p>
        </div>
        <button
          onClick={() => window.print()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-medium bg-slate-700 text-white hover:bg-slate-800 transition-colors"
        >
          <Printer className="w-4 h-4" /> Exporter PDF
        </button>
      </div>

      {/* Period selector — hidden on print */}
      <div className="print-hide bg-white rounded-2xl border border-slate-200 p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 text-sm text-slate-500">
            <Calendar className="w-4 h-4" /> Periode:
          </div>
          <div className="flex flex-wrap gap-1 bg-slate-100 p-1 rounded-xl">
            {(Object.keys(presetLabels) as PeriodPreset[]).map((p) => (
              <button
                key={p}
                onClick={() => setPreset(p)}
                className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                  preset === p ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-500 hover:text-slate-700'
                }`}
              >
                {presetLabels[p]}
              </button>
            ))}
          </div>
          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
              <span className="text-slate-400 text-sm">→</span>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-slate-500"
              />
            </div>
          )}
        </div>
      </div>

      {/* ─── Print-only header ─── */}
      <div className="hidden print-block mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Rapport d'activite</h1>
        <p className="text-slate-600 text-sm">Periode: {rangeLabel}</p>
        <p className="text-slate-400 text-xs">Genere le {new Date().toLocaleString('fr-FR')}</p>
        <hr className="my-3 border-slate-300" />
      </div>

      {/* ─── Summary cards ─── */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 mb-6">
        <SummaryCard
          icon={<ShoppingBag className="w-5 h-5" />}
          label="Ventes"
          value={fmtMoney(salesData.revenue)}
          sub={`${salesData.delivered.length} livrees / ${salesData.filtered.length} total`}
          color="blue"
        />
        <SummaryCard
          icon={<Boxes className="w-5 h-5" />}
          label="Stock"
          value={`${fmtNum(stockData.totalEntryQty)} / ${fmtNum(stockData.totalExitQty)}`}
          sub="Entrees / Sorties"
          color="cyan"
        />
        <SummaryCard
          icon={<Wrench className="w-5 h-5" />}
          label="Maintenance"
          value={fmtNum(maintenanceData.filtered.length)}
          sub={`${maintenanceData.completed.length} terminees`}
          color="amber"
        />
        <SummaryCard
          icon={<Factory className="w-5 h-5" />}
          label="Production"
          value={fmtNum(productionData.totalProduced)}
          sub={`${productionData.qualityRate.toFixed(1)}% qualite`}
          color="emerald"
        />
        <SummaryCard
          icon={<Wallet className="w-5 h-5" />}
          label="Tresorerie"
          value={fmtMoney(expensesData.net)}
          sub={expensesData.net >= 0 ? 'Solde positif' : 'Solde negatif'}
          color={expensesData.net >= 0 ? 'green' : 'red'}
        />
      </div>

      {/* ─── 1. VENTES ─── */}
      <Section title="1. Ventes" icon={<ShoppingBag className="w-5 h-5" />} color="blue">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="CA livre" value={fmtMoney(salesData.revenue)} color="text-blue-600" />
          <StatBox label="Commandes" value={fmtNum(salesData.filtered.length)} />
          <StatBox label="En attente" value={fmtNum(salesData.pending.length)} color="text-amber-600" />
          <StatBox label="Annulees" value={fmtNum(salesData.cancelled.length)} color="text-red-600" />
        </div>

        {salesData.topProducts.length > 0 && (
          <>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Top 5 produits vendus</h4>
            <PrintTable
              headers={['Produit', 'Volume', 'Quantite', 'CA']}
              rows={salesData.topProducts.map((p) => [p.name, p.volume, fmtNum(p.qty), fmtMoney(p.revenue)])}
            />
          </>
        )}

        {salesData.topClients.length > 0 && (
          <>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2 mt-4">Top 5 clients</h4>
            <PrintTable
              headers={['Client', 'Commandes', 'CA']}
              rows={salesData.topClients.map((c) => [c.name, fmtNum(c.orders), fmtMoney(c.revenue)])}
            />
          </>
        )}
      </Section>

      {/* ─── 2. STOCK ─── */}
      <Section title="2. Stock" icon={<Warehouse className="w-5 h-5" />} color="cyan">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="Entrees" value={fmtNum(stockData.totalEntryQty)} color="text-green-600" />
          <StatBox label="Sorties" value={fmtNum(stockData.totalExitQty)} color="text-orange-600" />
          <StatBox label="Mouvements" value={fmtNum(stockData.filtered.length)} />
          <StatBox label="Produits" value={fmtNum(products.length)} />
        </div>

        {stockData.topMoved.length > 0 && (
          <>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Produits les plus mouvements</h4>
            <PrintTable
              headers={['Produit', 'Entrees', 'Sorties', 'Total']}
              rows={stockData.topMoved.map((p) => [p.name, fmtNum(p.entries), fmtNum(p.exits), fmtNum(p.entries + p.exits)])}
            />
          </>
        )}
      </Section>

      {/* ─── 3. MAINTENANCE ─── */}
      <Section title="3. Maintenance" icon={<Wrench className="w-5 h-5" />} color="amber">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="Interventions" value={fmtNum(maintenanceData.filtered.length)} />
          <StatBox label="Terminees" value={fmtNum(maintenanceData.completed.length)} color="text-green-600" />
          <StatBox label="En cours" value={fmtNum(maintenanceData.inProgress.length)} color="text-blue-600" />
          <StatBox label="Urgentes" value={fmtNum(maintenanceData.urgent.length)} color="text-red-600" />
        </div>

        <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Etat du parc</h4>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="Operationnel" value={fmtNum(maintenanceData.equipStatus.operational)} color="text-green-600" />
          <StatBox label="En maintenance" value={fmtNum(maintenanceData.equipStatus.maintenance)} color="text-amber-600" />
          <StatBox label="En panne" value={fmtNum(maintenanceData.equipStatus.broken)} color="text-red-600" />
          <StatBox label="Hors service" value={fmtNum(maintenanceData.equipStatus.decommissioned)} color="text-slate-500" />
        </div>

        <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Repartition par type</h4>
        <PrintTable
          headers={['Type', 'Nombre', 'Part']}
          rows={[
            ['Preventive', fmtNum(maintenanceData.preventive), fmtPct(maintenanceData.preventive, maintenanceData.filtered.length)],
            ['Corrective', fmtNum(maintenanceData.corrective), fmtPct(maintenanceData.corrective, maintenanceData.filtered.length)],
            ['Urgente', fmtNum(maintenanceData.urgentType), fmtPct(maintenanceData.urgentType, maintenanceData.filtered.length)],
          ]}
        />
      </Section>

      {/* ─── 4. PRODUCTION ─── */}
      <Section title="4. Production" icon={<Factory className="w-5 h-5" />} color="emerald">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="Unites produites" value={fmtNum(productionData.totalProduced)} color="text-emerald-600" />
          <StatBox label="Rejets" value={fmtNum(productionData.totalRejected)} color="text-red-600" />
          <StatBox label="Taux qualite" value={productionData.qualityRate.toFixed(1) + '%'} color="text-emerald-600" />
          <StatBox label="Cout total" value={fmtMoney(productionData.totalCost)} />
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-4">
          <StatBox label="Ordres de prod." value={fmtNum(productionData.filtOrders.length)} />
          <StatBox label="Terminees" value={fmtNum(productionData.completed.length)} color="text-green-600" />
          <StatBox label="Arrets de prod." value={fmtNum(productionData.stops)} color="text-amber-600" />
        </div>

        {productionData.filtReports.length > 0 && (
          <>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Derniers rapports de production</h4>
            <PrintTable
              headers={['Ordre', 'Produit', 'Produit', 'Rejet', 'Cout']}
              rows={productionData.filtReports.slice(0, 8).map((r) => {
                const orderTitle = (r.production_orders as unknown as { title?: string }[] | null)?.[0]?.title ?? r.order_id?.slice(0, 8) ?? '-';
                return [orderTitle, fmtNum(r.quantity_produced ?? 0), '-', fmtNum(r.quantity_rejected ?? 0), fmtMoney((r.total_material_cost ?? 0) + (r.labor_cost ?? 0))];
              })}
            />
          </>
        )}
      </Section>

      {/* ─── 5. DEPENSES ─── */}
      <Section title="5. Depenses et tresorerie" icon={<Wallet className="w-5 h-5" />} color="rose">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
          <StatBox label="Encaissements" value={fmtMoney(expensesData.income)} color="text-green-600" />
          <StatBox label="Decaissements" value={fmtMoney(expensesData.expense)} color="text-red-600" />
          <StatBox label="Solde net" value={fmtMoney(expensesData.net)} color={expensesData.net >= 0 ? 'text-green-600' : 'text-red-600'} />
          <StatBox label="Transactions" value={fmtNum(expensesData.filtCash.length)} />
        </div>

        {expensesData.topCategories.length > 0 && (
          <>
            <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2">Top 5 categories de depenses</h4>
            <PrintTable
              headers={['Categorie', 'Montant', 'Part']}
              rows={expensesData.topCategories.map(([cat, amt]) => [cat, fmtMoney(amt), fmtPct(amt, expensesData.expense)])}
            />
          </>
        )}

        <h4 className="text-xs font-semibold text-slate-500 uppercase mb-2 mt-4">Intentions de depenses</h4>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <StatBox label="En attente" value={fmtNum(expensesData.pendingIntentions.length)} color="text-amber-600" />
          <StatBox label="Montant en attente" value={fmtMoney(expensesData.pendingAmount)} />
          <StatBox label="Validees" value={fmtNum(expensesData.validatedIntentions.length)} color="text-green-600" />
          <StatBox label="Montant valide" value={fmtMoney(expensesData.validatedAmount)} color="text-green-600" />
        </div>
      </Section>

      {/* Print footer */}
      <div className="hidden print-block mt-8 pt-4 border-t border-slate-300">
        <p className="text-xs text-slate-400 text-center">Rapporte d'activite — Genere automatiquement</p>
      </div>
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────────

const colorMap: Record<string, { bg: string; text: string; ring: string }> = {
  blue: { bg: 'bg-blue-50', text: 'text-blue-600', ring: 'ring-blue-100' },
  cyan: { bg: 'bg-cyan-50', text: 'text-cyan-600', ring: 'ring-cyan-100' },
  amber: { bg: 'bg-amber-50', text: 'text-amber-600', ring: 'ring-amber-100' },
  emerald: { bg: 'bg-emerald-50', text: 'text-emerald-600', ring: 'ring-emerald-100' },
  green: { bg: 'bg-green-50', text: 'text-green-600', ring: 'ring-green-100' },
  red: { bg: 'bg-red-50', text: 'text-red-600', ring: 'ring-red-100' },
  rose: { bg: 'bg-rose-50', text: 'text-rose-600', ring: 'ring-rose-100' },
};

function SummaryCard({
  icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub: string;
  color: string;
}) {
  const c = colorMap[color] ?? colorMap.blue;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-4 print-border">
      <div className={`w-9 h-9 rounded-xl ${c.bg} flex items-center justify-center ${c.text} mb-2`}>
        {icon}
      </div>
      <p className="text-xs text-slate-500 font-medium">{label}</p>
      <p className="text-base font-bold text-slate-800 mt-0.5 truncate">{value}</p>
      <p className="text-xs text-slate-400 mt-0.5 truncate">{sub}</p>
    </div>
  );
}

function Section({
  title,
  icon,
  color,
  children,
}: {
  title: string;
  icon: React.ReactNode;
  color: string;
  children: React.ReactNode;
}) {
  const c = colorMap[color] ?? colorMap.blue;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 mb-4 print-section">
      <div className="flex items-center gap-2 mb-4">
        <div className={`w-8 h-8 rounded-lg ${c.bg} flex items-center justify-center ${c.text}`}>
          {icon}
        </div>
        <h3 className="text-base font-bold text-slate-800">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function StatBox({ label, value, color = 'text-slate-800' }: { label: string; value: string; color?: string }) {
  return (
    <div className="bg-slate-50 rounded-xl p-3 print-stat">
      <p className="text-xs text-slate-500 font-medium">{label}</p>
      <p className={`text-lg font-bold ${color} mt-0.5`}>{value}</p>
    </div>
  );
}

function PrintTable({ headers, rows }: { headers: string[]; rows: (string | number)[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-200">
            {headers.map((h, i) => (
              <th
                key={i}
                className={`text-${i === 0 ? 'left' : 'right'} px-3 py-2 text-xs font-semibold text-slate-500 uppercase`}
              >
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, ri) => (
            <tr key={ri} className="border-b border-slate-50 hover:bg-slate-50 transition-colors">
              {row.map((cell, ci) => (
                <td
                  key={ci}
                  className={`px-3 py-2 ${ci === 0 ? 'text-left text-slate-700 font-medium' : 'text-right text-slate-600'}`}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
