import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase } from '../supabase';
import {
  CashRegister,
  CashTransaction,
  Client,
  Commercial,
  CompanySettings,
  DiscountCoupon,
  Equipment,
  FneInvoice,
  FuelLog,
  Livreur,
  MaintenanceOrder,
  Order,
  OrderLineItem,
  OrderStatus,
  PaymentMethod,
  Product,
  ProductCategory,
  ProductionOrder,
  ProductionStatus,
  ProductionStop,
  SpendingIntention,
  StockMovement,
  UserProfile,
  UserRole,
  Vehicle,
} from '../types';

export interface ToastMessage {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface ErpContextValue {
  authReady: boolean;
  user: User | null;
  profile: UserProfile | null;
  role: UserRole;
  loadingData: boolean;
  seeding: boolean;
  settings: CompanySettings | null;
  users: UserProfile[];
  clients: Client[];
  commercials: Commercial[];
  livreurs: Livreur[];
  products: Product[];
  stockMovements: StockMovement[];
  orders: Order[];
  productionOrders: ProductionOrder[];
  productionStops: ProductionStop[];
  equipment: Equipment[];
  maintenanceOrders: MaintenanceOrder[];
  fneInvoices: FneInvoice[];
  cashRegisters: CashRegister[];
  cashTransactions: CashTransaction[];
  spendingIntentions: SpendingIntention[];
  vehicles: Vehicle[];
  fuelLogs: FuelLog[];
  discountCoupons: DiscountCoupon[];
  toasts: ToastMessage[];
  signInWithPassword: (email: string, password: string) => Promise<void>;
  signUpWithPassword: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshAll: () => Promise<void>;
  runDemoSeed: () => Promise<void>;
  notify: (text: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
  createEntity: <T extends Record<string, unknown>>(collectionName: string, payload: T, customId?: string) => Promise<string>;
  updateEntity: <T extends Record<string, unknown>>(collectionName: string, id: string, payload: T) => Promise<void>;
  deleteEntity: (collectionName: string, id: string) => Promise<void>;
  saveCompanySettings: (payload: Partial<CompanySettings>) => Promise<void>;
}

const ErpContext = createContext<ErpContextValue | null>(null);

type Row = Record<string, unknown>;

function str(v: unknown, fallback = ''): string {
  return typeof v === 'string' ? v : v != null ? String(v) : fallback;
}

function num(v: unknown, fallback = 0): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function optNum(v: unknown): number | undefined {
  if (v === null || v === undefined || v === '') return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : undefined;
}

function bool(v: unknown, fallback = false): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function normalizeRole(r: unknown): UserRole {
  const allowed: UserRole[] = [
    'admin',
    'commercial',
    'stock',
    'viewer',
    'technicien',
    'agent_production',
    'maintenancier',
    'livreur',
    'assistante_direction',
  ];
  return typeof r === 'string' && allowed.includes(r as UserRole) ? (r as UserRole) : 'viewer';
}

function normalizeProductCat(c: unknown): ProductCategory {
  if (typeof c !== 'string' || !c.trim()) return 'produit_fini';
  const allowed: ProductCategory[] = ['produit_fini', 'matiere_premiere', 'emballage', 'piece_rechange', 'autre'];
  return allowed.includes(c as ProductCategory) ? (c as ProductCategory) : 'autre';
}

function normalizeOrderStatus(s: unknown): OrderStatus {
  const allowed: OrderStatus[] = ['pending', 'confirmed', 'preparing', 'delivering', 'delivered', 'cancelled'];
  return typeof s === 'string' && allowed.includes(s as OrderStatus) ? (s as OrderStatus) : 'pending';
}

function normalizeProdStatus(s: unknown): ProductionStatus {
  if (s === 'draft') return 'planned';
  const allowed: ProductionStatus[] = ['planned', 'in_progress', 'completed', 'cancelled'];
  return typeof s === 'string' && allowed.includes(s as ProductionStatus) ? (s as ProductionStatus) : 'planned';
}

function normalizePaymentMethod(m: unknown): PaymentMethod {
  if (m === 'cash' || m === 'bank_transfer' || m === 'mobile_money' || m === 'check') return m;
  return 'cash';
}

async function safeSelect(
  table: string,
  selectCols = '*',
  orderBy?: { col: string; ascending?: boolean }
): Promise<Row[]> {
  const PAGE_SIZE = 1000;
  const MAX_ROWS = 20000;

  const fetchAll = async (cols: string, useOrder: boolean): Promise<{ rows: Row[]; ok: boolean }> => {
    const all: Row[] = [];
    for (let from = 0; from < MAX_ROWS; from += PAGE_SIZE) {
      let q = supabase.from(table).select(cols).range(from, from + PAGE_SIZE - 1);
      if (useOrder && orderBy) {
        q = q.order(orderBy.col, { ascending: orderBy.ascending ?? false });
      }
      const { data, error } = await q;
      if (error) {
        return { rows: all, ok: false };
      }
      const batch = Array.isArray(data) ? (data as unknown as Row[]) : [];
      all.push(...batch);
      if (batch.length < PAGE_SIZE) break;
    }
    return { rows: all, ok: true };
  };

  try {
    const first = await fetchAll(selectCols, Boolean(orderBy));
    if (first.ok) return first.rows;
    if (orderBy) {
      const retryNoOrder = await fetchAll(selectCols, false);
      if (retryNoOrder.ok) return retryNoOrder.rows;
    }
    if (selectCols !== '*') {
      const retryStar = await fetchAll('*', Boolean(orderBy));
      if (retryStar.ok) return retryStar.rows;
    }
    return [];
  } catch {
    return [];
  }
}

export function ErpProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loadingData, setLoadingData] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const [settings, setSettings] = useState<CompanySettings | null>(null);
  const [settingsRowId, setSettingsRowId] = useState<string | null>(null);
  const [fneSettingsRowId, setFneSettingsRowId] = useState<string | null>(null);
  const fneApiUrlRef = useRef<string>('');
  const contactOverrideRef = useRef<{
    companyName?: string;
    address?: string;
    phone?: string;
    email?: string;
    fneEnvironment?: 'sandbox' | 'production';
  }>({});
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [commercials, setCommercials] = useState<Commercial[]>([]);
  const [livreurs, setLivreurs] = useState<Livreur[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [productionOrders, setProductionOrders] = useState<ProductionOrder[]>([]);
  const [productionStops, setProductionStops] = useState<ProductionStop[]>([]);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [maintenanceOrders, setMaintenanceOrders] = useState<MaintenanceOrder[]>([]);
  const [fneInvoices, setFneInvoices] = useState<FneInvoice[]>([]);
  const [cashRegisters, setCashRegisters] = useState<CashRegister[]>([]);
  const [cashTransactions, setCashTransactions] = useState<CashTransaction[]>([]);
  const [spendingIntentions, setSpendingIntentions] = useState<SpendingIntention[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [fuelLogs, setFuelLogs] = useState<FuelLog[]>([]);
  const [discountCoupons, setDiscountCoupons] = useState<DiscountCoupon[]>([]);

  const notify = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'success') => {
    const id = Math.random().toString(36).slice(2, 9);
    setToasts((prev) => [...prev, { id, text, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const currentUserIdRef = useRef<string | null>(null);
  const inFlightRef = useRef(false);
  const pendingSilentRef = useRef(false);
  const lastSyncAtRef = useRef(0);

  const loadWorkspaceData = useCallback(async (activeUser: User, options?: { silent?: boolean }) => {
    const silent = Boolean(options?.silent);
    if (inFlightRef.current) {
      if (silent) {
        pendingSilentRef.current = true;
      }
      return;
    }

    inFlightRef.current = true;
    if (!silent) {
      setLoadingData(true);
    }
    try {
      const [
        rawSettings,
        rawFneSettings,
        rawUsers,
        rawCommercials,
        rawLivreurs,
        rawLivreurLocs,
        rawClients,
        rawProducts,
        rawStock,
        rawStockMvts,
        rawOrders,
        rawOrderItems,
        rawProdOrders,
        rawProdOrderProds,
        rawProdReports,
        rawProdStops,
        rawEquipment,
        rawMaintOrders,
        rawFneInvoices,
        rawCashRegs,
        rawCashTx,
        rawSpendInt,
        rawVehicles,
        rawVehMaint,
        rawCoupons,
      ] = await Promise.all([
        safeSelect('company_settings'),
        safeSelect('fne_settings'),
        safeSelect('user_profiles', '*', { col: 'created_at', ascending: false }),
        safeSelect('commercials', '*', { col: 'name', ascending: true }),
        safeSelect('livreurs', '*', { col: 'name', ascending: true }),
        safeSelect('livreur_locations', '*', { col: 'updated_at', ascending: false }),
        safeSelect('clients', '*', { col: 'created_at', ascending: false }),
        safeSelect('products', '*', { col: 'name', ascending: true }),
        safeSelect('stock'),
        safeSelect('stock_movements', '*', { col: 'created_at', ascending: false }),
        safeSelect('orders', '*, order_items(*)', { col: 'created_at', ascending: false }),
        safeSelect('order_items'),
        safeSelect('production_orders', '*', { col: 'created_at', ascending: false }),
        safeSelect('production_order_products'),
        safeSelect('production_reports', '*', { col: 'created_at', ascending: false }),
        safeSelect('production_stops', '*', { col: 'created_at', ascending: false }),
        safeSelect('equipment', '*', { col: 'name', ascending: true }),
        safeSelect('maintenance_orders', '*', { col: 'created_at', ascending: false }),
        safeSelect('fne_invoices', '*', { col: 'created_at', ascending: false }),
        safeSelect('cash_registers', '*', { col: 'created_at', ascending: false }),
        safeSelect('cash_transactions', '*', { col: 'created_at', ascending: false }),
        safeSelect('spending_intentions', '*', { col: 'created_at', ascending: false }),
        safeSelect('vehicles', '*', { col: 'created_at', ascending: false }),
        safeSelect('vehicle_maintenance', '*', { col: 'date', ascending: false }),
        safeSelect('discount_coupons', '*', { col: 'created_at', ascending: false }),
      ]);

      // Ignore stale responses if the user signed out or switched mid-fetch
      if (currentUserIdRef.current !== activeUser.id) return;

      // Settings
      const sRow = rawSettings[0] || null;
      const fneCfg = rawFneSettings[0] || null;
      setFneSettingsRowId(fneCfg ? str(fneCfg.id) || null : null);

      const rawApiUrl = str(fneCfg?.api_url);
      fneApiUrlRef.current = rawApiUrl;

      let storedContact: {
        companyName?: string;
        address?: string;
        phone?: string;
        email?: string;
        fneEnvironment?: 'sandbox' | 'production';
      } = {};
      for (const readStore of [
        () => window.localStorage.getItem('ivopack_company_contact_v1'),
        () => window.sessionStorage.getItem('ivopack_company_contact_v1'),
      ]) {
        try {
          const stored = readStore();
          if (stored) {
            storedContact = { ...JSON.parse(stored), ...storedContact };
          }
        } catch {
          // Ignore storage errors
        }
      }
      const localContact = { ...storedContact, ...contactOverrideRef.current };

      const inferredEnv: 'sandbox' | 'production' =
        localContact.fneEnvironment ??
        (str(fneCfg?.environment) === 'production'
          ? 'production'
          : str(fneCfg?.environment) === 'sandbox'
            ? 'sandbox'
            : rawApiUrl
              ? /dgi\.gouv\.ci/i.test(rawApiUrl) && !/sandbox|test/i.test(rawApiUrl)
                ? 'production'
                : 'sandbox'
              : 'sandbox');

      const resolvedAddress =
        localContact.address !== undefined
          ? localContact.address
          : str(sRow?.address, "Zone Industrielle de Yopougon, Abidjan, Côte d'Ivoire");
      const resolvedPhone =
        localContact.phone !== undefined ? localContact.phone : str(sRow?.phone);
      const resolvedEmail =
        localContact.email !== undefined ? localContact.email : str(sRow?.email);

      if (sRow) {
        const resolvedName = str(sRow.company_name, localContact.companyName || 'IVOPACK CI');
        setSettingsRowId(str(sRow.id) || null);
        setSettings({
          id: str(sRow.id, 'default'),
          ownerId: activeUser.id,
          companyName: resolvedName,
          address: resolvedAddress,
          phone: resolvedPhone,
          email: resolvedEmail,
          monthlyRevenueTarget: num(sRow.monthly_revenue_target, 15000000),
          fneEnvironment: inferredEnv,
          fnePointOfSale: str(fneCfg?.point_of_sale, 'Abidjan-Yopougon'),
          fneEstablishment: str(fneCfg?.establishment, resolvedName),
          fneCommercialMessage: str(fneCfg?.commercial_message),
          fneFooter: str(fneCfg?.footer),
          demoSeeded: true,
        });
      } else {
        const resolvedName = localContact.companyName || 'IVOPACK CI';
        setSettingsRowId(null);
        setSettings({
          id: 'default',
          ownerId: activeUser.id,
          companyName: resolvedName,
          address: resolvedAddress,
          phone: resolvedPhone,
          email: resolvedEmail,
          monthlyRevenueTarget: 15000000,
          fneEnvironment: inferredEnv,
          fnePointOfSale: str(fneCfg?.point_of_sale, 'Abidjan-Yopougon'),
          fneEstablishment: str(fneCfg?.establishment, resolvedName),
          fneCommercialMessage: str(fneCfg?.commercial_message),
          fneFooter: str(fneCfg?.footer),
          demoSeeded: true,
        });
      }

      // Users
      const userMap = new Map<string, string>();
      const mappedUsers: UserProfile[] = rawUsers.map((r) => {
        const uid = str(r.id);
        const fullName = str(r.full_name, str(r.email, 'Collaborateur'));
        userMap.set(uid, fullName);
        return {
          id: uid,
          uid,
          email: str(r.email),
          fullName,
          role: normalizeRole(r.role),
          department: str(r.department),
          active: r.active === undefined ? true : bool(r.active, true),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
      setUsers(mappedUsers);

      // Commercials
      const commMap = new Map<string, string>();
      const mappedCommercials: Commercial[] = rawCommercials.map((r) => {
        const id = str(r.id);
        const name = str(r.name);
        commMap.set(id, name);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          email: str(r.email),
          phone: str(r.phone),
          zone: str(r.zone, 'Abidjan'),
          active: r.active === undefined ? true : bool(r.active, true),
          createdAt: r.created_at,
        };
      });
      setCommercials(mappedCommercials);

      // Livreurs + latest locations
      const locByLivreur = new Map<string, { lat?: number; lng?: number }>();
      rawLivreurLocs.forEach((loc) => {
        const lid = str(loc.livreur_id);
        if (!locByLivreur.has(lid)) {
          locByLivreur.set(lid, { lat: optNum(loc.latitude), lng: optNum(loc.longitude) });
        }
      });
      const livMap = new Map<string, string>();
      const mappedLivreurs: Livreur[] = rawLivreurs.map((r) => {
        const id = str(r.id);
        const name = str(r.name);
        livMap.set(id, name);
        const loc = locByLivreur.get(id);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          phone: str(r.phone),
          whatsapp: str(r.whatsapp),
          vehicle: str(r.vehicle),
          zone: str(r.zone, 'Abidjan'),
          latitude: loc?.lat ?? optNum(r.latitude),
          longitude: loc?.lng ?? optNum(r.longitude),
          active: r.active === undefined ? true : bool(r.active, true),
          createdAt: r.created_at,
        };
      });
      setLivreurs(mappedLivreurs);

      // Clients
      const clientMap = new Map<string, string>();
      const mappedClients: Client[] = rawClients.map((r) => {
        const id = str(r.id);
        const name = str(r.name);
        clientMap.set(id, name);
        const cid = str(r.commercial_id);
        const st = str(r.status);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          company: str(r.company),
          email: str(r.email),
          phone: str(r.phone),
          whatsapp: str(r.whatsapp),
          address: str(r.address),
          commune: str(r.commune),
          country: str(r.country, "Côte d'Ivoire"),
          latitude: optNum(r.latitude),
          longitude: optNum(r.longitude),
          productsSold: str(r.products_sold),
          notes: str(r.notes),
          status: st === 'prospect' || st === 'inactive' ? st : 'active',
          commercialId: cid,
          commercialName: commMap.get(cid) || '',
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
      setClients(mappedClients);

      // Products + Stock table join
      const stockByProduct = new Map<string, number>();
      rawStock.forEach((s) => {
        const pid = str(s.product_id);
        stockByProduct.set(pid, (stockByProduct.get(pid) || 0) + num(s.quantity));
      });
      const productMap = new Map<string, { name: string; volume: string }>();
      const mappedProducts: Product[] = rawProducts.map((r) => {
        const id = str(r.id);
        const name = str(r.name);
        const volume = str(r.volume);
        productMap.set(id, { name, volume });
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          volume,
          category: normalizeProductCat(r.category),
          price: num(r.price),
          unitCost: num(r.unit_cost),
          stockQuantity: stockByProduct.get(id) ?? num(r.stock_quantity),
          stockThreshold: num(r.stock_threshold),
          packagingLabel: str(r.packaging_label, 'Pack'),
          unitsPerPackaging: num(r.units_per_packaging ?? r.bottles_per_pack, 1),
          bomSummary: str(r.bom_summary),
          createdAt: r.created_at,
        };
      });
      setProducts(mappedProducts);

      // Stock Movements
      const mappedMovements: StockMovement[] = rawStockMvts.map((r) => {
        const pid = str(r.product_id);
        const prod = productMap.get(pid);
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          productId: pid,
          productName: prod ? `${prod.name} ${prod.volume}`.trim() : str(r.product_name, pid),
          type: str(r.type) === 'exit' ? 'exit' : 'entry',
          quantity: num(r.quantity),
          reason: str(r.reason, 'Mouvement stock'),
          reference: str(r.slip_id || r.entry_slip_id || '').slice(0, 12),
          createdAt: r.created_at,
        };
      });
      setStockMovements(mappedMovements);

      // FNE invoices (needed to tag certified orders too)
      const fneOrderIds = new Set<string>();
      const mappedFne: FneInvoice[] = rawFneInvoices.map((r) => {
        const oid = str(r.order_id);
        if (oid && str(r.status) !== 'failed' && str(r.status) !== 'refunded') fneOrderIds.add(oid);
        const totalTtc = num(r.amount ?? r.total_ttc);
        const tvaAmount = num(r.vat_amount ?? r.tva_amount);
        const totalHt = Math.max(0, totalTtc - tvaAmount);
        const rawSt = str(r.status);
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          fneReference: str(r.fne_reference, `FNE-${str(r.id).slice(0, 8).toUpperCase()}`),
          orderId: oid,
          orderReference: oid ? `CMD-${oid.slice(0, 8).toUpperCase()}` : '',
          clientName: str(r.client_name, 'Client IVOPACK'),
          clientNcc: str(r.client_ncc),
          paymentMethod: str(r.payment_method, 'Virement bancaire'),
          items: [],
          totalHt,
          tvaRate: totalHt > 0 ? Math.round((tvaAmount / totalHt) * 100) : 18,
          tvaAmount,
          totalTtc,
          status: rawSt === 'refunded' || rawSt === 'cancelled' ? 'cancelled' : rawSt === 'draft' ? 'draft' : 'certified',
          environment: str(r.environment) === 'production' ? 'production' : 'sandbox',
          pointOfSale: str(r.point_of_sale, 'Abidjan-Yopougon'),
          verificationCode: str(r.fne_token || r.verification_code || r.fne_reference),
          createdAt: r.created_at,
        };
      });

      // Orders + order_items (prefer embedded order_items(*) with full paginated fallback)
      const mapRawItem = (it: Row): OrderLineItem => {
        const qty = num(it.quantity);
        const unitPrice = num(it.unit_price);
        const rawSub = num(it.subtotal ?? it.total, 0);
        return {
          productId: str(it.product_id),
          productName: str(it.product_name),
          volume: str(it.volume),
          quantity: qty,
          unitPrice,
          lineTotal: rawSub > 0 ? rawSub : qty * unitPrice,
        };
      };

      const itemsByOrder = new Map<string, OrderLineItem[]>();
      rawOrderItems.forEach((it) => {
        const oid = str(it.order_id);
        const list = itemsByOrder.get(oid) || [];
        list.push(mapRawItem(it));
        itemsByOrder.set(oid, list);
      });

      const orderClientNameMap = new Map<string, { clientName: string; items: OrderLineItem[] }>();
      const mappedOrders: Order[] = rawOrders.map((r) => {
        const id = str(r.id);
        const cid = str(r.client_id);
        const cmid = str(r.commercial_id);
        const lid = str(r.livreur_id);
        const embedded = Array.isArray(r.order_items) ? (r.order_items as Row[]).map(mapRawItem) : null;
        const items = embedded && embedded.length > 0 ? embedded : itemsByOrder.get(id) || [];
        const clientName = clientMap.get(cid) || 'Client';
        orderClientNameMap.set(id, { clientName, items });
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          reference: str(r.reference, `CMD-${id.slice(0, 8).toUpperCase()}`),
          clientId: cid,
          clientName,
          commercialId: cmid,
          commercialName: commMap.get(cmid) || '',
          livreurId: lid,
          livreurName: livMap.get(lid) || '',
          status: normalizeOrderStatus(r.status),
          items,
          subtotal: num(r.subtotal, num(r.total)),
          discountCode: str(r.discount_code),
          discountPercent: num(r.discount_percent),
          discountAmount: num(r.discount_amount),
          total: num(r.total),
          deliveryDate: str(r.delivery_date),
          notes: str(r.notes),
          fneCertified: fneOrderIds.has(id),
          deliverySlipRef: `BL-${id.slice(0, 8).toUpperCase()}`,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
      setOrders(mappedOrders);

      // Enrich FNE invoices with linked order clientName & items
      setFneInvoices(
        mappedFne.map((inv) => {
          const linked = inv.orderId ? orderClientNameMap.get(inv.orderId) : undefined;
          return {
            ...inv,
            clientName: inv.clientName === 'Client IVOPACK' && linked ? linked.clientName : inv.clientName,
            items: linked?.items || inv.items,
          };
        })
      );

      // Production orders + products + reports
      const prodItemByOf = new Map<string, { productId: string; productName: string; volume: string }>();
      rawProdOrderProds.forEach((p) => {
        const oid = str(p.order_id);
        if (!prodItemByOf.has(oid)) {
          prodItemByOf.set(oid, {
            productId: str(p.product_id),
            productName: str(p.product_name),
            volume: str(p.volume),
          });
        }
      });

      const reportsByOf = new Map<string, Row[]>();
      rawProdReports.forEach((rep) => {
        const oid = str(rep.order_id);
        const list = reportsByOf.get(oid) || [];
        list.push(rep);
        reportsByOf.set(oid, list);
      });

      const mappedProdOrders: ProductionOrder[] = rawProdOrders.map((r) => {
        const id = str(r.id);
        const prodInfo = prodItemByOf.get(id);
        const reps = reportsByOf.get(id) || [];
        const repProduced = reps.reduce((s, x) => s + num(x.quantity_produced), 0);
        const repRejected = reps.reduce((s, x) => s + num(x.quantity_rejected), 0);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          reference: str(r.reference, `OF-${id.slice(0, 8).toUpperCase()}`),
          title: str(r.title, 'Ordre de fabrication'),
          productId: prodInfo?.productId || '',
          productName: prodInfo?.productName || str(r.title),
          volume: prodInfo?.volume || '',
          quantityPlanned: num(r.quantity_planned),
          quantityProduced: Math.max(num(r.quantity_produced), repProduced),
          quantityRejected: repRejected,
          status: normalizeProdStatus(r.status),
          plannedStart: str(r.planned_start),
          plannedEnd: str(r.planned_end),
          materialCost: reps.reduce((s, x) => s + num(x.total_material_cost), 0),
          laborCost: reps.reduce((s, x) => s + num(x.labor_cost), 0),
          electricityCost: reps.reduce((s, x) => s + num(x.electricity_cost), 0),
          waterCost: reps.reduce((s, x) => s + num(x.water_cost), 0),
          stockValidated: reps.some((x) => str(x.stock_entry_status) === 'validated'),
          notes: str(r.notes),
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        };
      });
      setProductionOrders(mappedProdOrders);

      // Production stops
      const mappedStops: ProductionStop[] = rawProdStops.map((r) => {
        const cat = str(r.stop_category || r.category);
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          orderRef: str(r.report_id).slice(0, 8),
          stopType: str(r.stop_type_name || r.stop_type, 'Arrêt machine'),
          category: cat === 'panne' || cat === 'changement' ? cat : 'organisationnel',
          durationMinutes: num(r.duration_minutes, 15),
          notes: str(r.notes),
          createdAt: r.created_at,
        };
      });
      setProductionStops(mappedStops);

      // Equipment & Maintenance orders
      const eqMap = new Map<string, string>();
      const mappedEquipment: Equipment[] = rawEquipment.map((r) => {
        const id = str(r.id);
        const name = str(r.name);
        eqMap.set(id, name);
        const st = str(r.status);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          code: str(r.code, `EQ-${id.slice(0, 6).toUpperCase()}`),
          category: str(r.category),
          location: str(r.location),
          status: st === 'maintenance' || st === 'down' ? st : 'operational',
          lastMaintenance: str(r.last_maintenance),
          nextMaintenance: str(r.next_maintenance),
          notes: str(r.notes),
          createdAt: r.created_at,
        };
      });
      setEquipment(mappedEquipment);

      const mappedMaint: MaintenanceOrder[] = rawMaintOrders.map((r) => {
        const eqId = str(r.equipment_id);
        const rawSt = str(r.status);
        const status: MaintenanceOrder['status'] =
          rawSt === 'in_progress' || rawSt === 'completed' || rawSt === 'cancelled' ? rawSt : 'open';
        const prio = str(r.priority);
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          reference: str(r.reference, `OM-${str(r.id).slice(0, 6).toUpperCase()}`),
          equipmentId: eqId,
          equipmentName: eqMap.get(eqId) || 'Équipement',
          title: str(r.title),
          type: str(r.type) === 'corrective' ? 'corrective' : 'preventive',
          priority: prio === 'low' || prio === 'high' ? prio : 'medium',
          status,
          scheduledDate: str(r.scheduled_date || r.planned_date),
          partsUsed: str(r.parts_used),
          cost: num(r.cost),
          description: str(r.description),
          createdAt: r.created_at,
        };
      });
      setMaintenanceOrders(mappedMaint);

      // Cash registers & transactions
      const regMap = new Map<string, string>();
      const mappedRegs: CashRegister[] = rawCashRegs.map((r) => {
        const id = str(r.id);
        const name = str(r.name, 'Caisse');
        regMap.set(id, name);
        const rawStatus = str(r.status).trim().toLowerCase();
        const isClosed = rawStatus === 'closed' || rawStatus === 'fermee' || rawStatus === 'fermée' || Boolean(r.closed_at);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          name,
          openingBalance: num(r.opening_balance),
          closingBalance: optNum(r.closing_balance),
          status: isClosed ? 'closed' : 'open',
          openedAt: r.opened_at,
          closedAt: r.closed_at,
          createdAt: r.created_at,
        };
      });
      setCashRegisters(mappedRegs);

      const expenseTypes = new Set([
        'expense',
        'transfer_out',
        'out',
        'sortie',
        'debit',
        'depense',
        'dépense',
        'decaissement',
        'décaissement',
        'withdrawal',
        'retrait',
      ]);

      const mappedCashTx: CashTransaction[] = rawCashTx.map((r) => {
        const rid = str(r.register_id);
        const rawType = str(r.type).trim().toLowerCase();
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          registerId: rid,
          registerName: regMap.get(rid) || 'Caisse',
          type: expenseTypes.has(rawType) ? 'expense' : 'income',
          category: str(r.category, 'Divers'),
          accountCode: str(r.account_code),
          amount: num(r.amount),
          paymentMethod: normalizePaymentMethod(r.payment_method),
          description: str(r.description),
          reference: str(r.reference),
          linkedOrderRef: str(r.linked_order_id).slice(0, 8),
          createdAt: r.created_at,
        };
      });
      setCashTransactions(mappedCashTx);

      // Spending intentions
      const mappedSpend: SpendingIntention[] = rawSpendInt.map((r) => {
        const rawSt = str(r.status);
        const status: SpendingIntention['status'] =
          rawSt === 'validated' || rawSt === 'approved' ? 'approved' : rawSt === 'rejected' ? 'rejected' : 'pending';
        const uid = str(r.user_id);
        return {
          id: str(r.id),
          ownerId: uid || activeUser.id,
          service: str(r.service, 'Direction'),
          title: str(r.title),
          category: str(r.category),
          amount: num(r.amount),
          paymentMethod: normalizePaymentMethod(r.payment_method),
          description: str(r.description),
          status,
          requesterName: userMap.get(uid) || 'Collaborateur',
          rejectionReason: str(r.rejection_reason),
          validatedBy: userMap.get(str(r.validated_by)) || str(r.validated_by),
          createdAt: r.created_at,
        };
      });
      setSpendingIntentions(mappedSpend);

      // Vehicles & vehicle_maintenance
      const vehMap = new Map<string, string>();
      const mappedVehicles: Vehicle[] = rawVehicles.map((r) => {
        const id = str(r.id);
        const reg = str(r.plate_number || r.registration || r.name, 'Véhicule');
        vehMap.set(id, reg);
        const fuel = str(r.fuel_type);
        const st = str(r.status);
        return {
          id,
          ownerId: str(r.user_id, activeUser.id),
          registration: reg,
          brand: str(r.brand || r.name),
          model: str(r.model),
          year: optNum(r.year),
          fuelType: fuel === 'essence' || fuel === 'hybride' ? fuel : 'diesel',
          currentMileage: num(r.mileage ?? r.current_mileage),
          status: st === 'maintenance' || st === 'inactive' ? st : 'active',
          driverName: str(r.driver_name),
          insuranceExpiry: str(r.insurance_expiry),
          technicalVisitExpiry: str(r.inspection_expiry || r.technical_visit_expiry),
          notes: str(r.notes),
          createdAt: r.created_at,
        };
      });
      setVehicles(mappedVehicles);

      const mappedFuelLogs: FuelLog[] = rawVehMaint.map((r) => {
        const vid = str(r.vehicle_id);
        const typeStr = str(r.type).toLowerCase();
        const isFuel = typeStr.includes('fuel') || typeStr.includes('carburant') || typeStr.includes('gasoil');
        return {
          id: str(r.id),
          ownerId: str(r.user_id, activeUser.id),
          vehicleId: vid,
          vehicleReg: vehMap.get(vid) || vid.slice(0, 8),
          logType: isFuel ? 'fuel' : 'maintenance',
          date: str(r.date || r.maintenance_date, str(r.created_at).slice(0, 10)),
          liters: optNum(r.liters),
          amount: num(r.cost ?? r.amount),
          mileage: num(r.mileage),
          stationOrVendor: str(r.provider || r.station || r.type),
          description: str(r.description),
          createdAt: r.created_at,
        };
      });
      setFuelLogs(mappedFuelLogs);

      // Discount coupons
      const mappedCoupons: DiscountCoupon[] = rawCoupons.map((r) => ({
        id: str(r.id),
        ownerId: str(r.user_id, activeUser.id),
        code: str(r.code),
        label: str(r.label),
        percentage: num(r.percentage),
        validFrom: str(r.valid_from),
        validUntil: str(r.valid_until),
        maxUses: num(r.max_uses, 1),
        usedCount: num(r.used_count),
        active: bool(r.active, true),
        notes: str(r.notes),
        createdAt: r.created_at,
      }));
      setDiscountCoupons(mappedCoupons);
      lastSyncAtRef.current = Date.now();
    } finally {
      inFlightRef.current = false;
      if (!silent) {
        setLoadingData(false);
      }
      if (pendingSilentRef.current && currentUserIdRef.current === activeUser.id) {
        pendingSilentRef.current = false;
        void loadWorkspaceData(activeUser, { silent: true });
      }
    }
  }, []);

  const syncSessionUser = useCallback(
    async (sbUser: User | null, event?: string) => {
      if (!sbUser) {
        currentUserIdRef.current = null;
        setUser(null);
        setProfile(null);
        setAuthReady(true);
        return;
      }

      const isSameUser = currentUserIdRef.current === sbUser.id;
      currentUserIdRef.current = sbUser.id;
      setUser(sbUser);

      // Keep the active page, open dialogs, filters, and scroll position untouched on background auth refreshes
      if (isSameUser) {
        if (event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION') {
          return;
        }
        void loadWorkspaceData(sbUser, { silent: true });
        return;
      }

      try {
        const { data: prof } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', sbUser.id)
          .maybeSingle();

        if (currentUserIdRef.current !== sbUser.id) return;

        const activeProfile: UserProfile = prof
          ? {
              id: str(prof.id),
              uid: str(prof.id),
              email: str(prof.email, sbUser.email || ''),
              fullName: str(prof.full_name, sbUser.email?.split('@')[0] || 'Collaborateur'),
              role: normalizeRole(prof.role),
              active: prof.active === undefined ? true : bool(prof.active, true),
              createdAt: prof.created_at,
            }
          : {
              id: sbUser.id,
              uid: sbUser.id,
              email: sbUser.email || '',
              fullName: str(sbUser.user_metadata?.full_name, sbUser.email?.split('@')[0] || 'Utilisateur'),
              role: 'viewer',
              active: true,
            };

        setProfile(activeProfile);
        setAuthReady(true);
        await loadWorkspaceData(sbUser, { silent: false });
      } catch {
        setAuthReady(true);
      }
    },
    [loadWorkspaceData]
  );

  useEffect(() => {
    let mounted = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (mounted) void syncSessionUser(data.session?.user ?? null, 'INITIAL_SESSION');
    });

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (mounted) void syncSessionUser(session?.user ?? null, event);
    });

    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
    };
  }, [syncSessionUser]);

  // Silent background synchronization (Supabase Realtime + periodic polling + tab visibility + reconnect)
  // Updates data smoothly in place without ever reloading or resetting the active page.
  useEffect(() => {
    if (!user) return;
    const activeUser = user;
    let debounceTimer: number | null = null;

    const scheduleSilentSync = () => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer);
      }
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null;
        if (currentUserIdRef.current === activeUser.id) {
          void loadWorkspaceData(activeUser, { silent: true });
        }
      }, 650);
    };

    const watchedTables = [
      'orders',
      'order_items',
      'clients',
      'products',
      'stock',
      'stock_movements',
      'production_orders',
      'production_stops',
      'equipment',
      'maintenance_orders',
      'fne_invoices',
      'cash_registers',
      'cash_transactions',
      'spending_intentions',
      'commercials',
      'livreurs',
      'vehicles',
      'vehicle_maintenance',
      'discount_coupons',
      'company_settings',
      'fne_settings',
      'user_profiles',
    ];

    const channel = supabase.channel(`ivopack-bg-sync-${activeUser.id}`);
    watchedTables.forEach((table) => {
      channel.on(
        'postgres_changes',
        { event: '*', schema: 'public', table },
        () => {
          scheduleSilentSync();
        }
      );
    });
    channel.subscribe();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible' && navigator.onLine !== false) {
        void loadWorkspaceData(activeUser, { silent: true });
      }
    }, 30000);

    const handleVisibilityChange = () => {
      if (
        document.visibilityState === 'visible' &&
        navigator.onLine !== false &&
        Date.now() - lastSyncAtRef.current > 5000
      ) {
        void loadWorkspaceData(activeUser, { silent: true });
      }
    };

    const handleOnline = () => {
      void loadWorkspaceData(activeUser, { silent: true });
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('online', handleOnline);

    return () => {
      if (debounceTimer !== null) window.clearTimeout(debounceTimer);
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('online', handleOnline);
      void supabase.removeChannel(channel);
    };
  }, [user, loadWorkspaceData]);

  const signInWithPassword = useCallback(async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(error.message);
  }, []);

  const signUpWithPassword = useCallback(async (email: string, password: string, fullName: string) => {
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: fullName.trim() } },
    });
    if (error) throw new Error(error.message);
  }, []);

  const signOut = useCallback(async () => {
    await supabase.auth.signOut();
  }, []);

  const refreshAll = useCallback(async () => {
    if (!user) return;
    await loadWorkspaceData(user, { silent: false });
  }, [user, loadWorkspaceData]);

  const refreshSilent = useCallback(async () => {
    if (!user) return;
    await loadWorkspaceData(user, { silent: true });
  }, [user, loadWorkspaceData]);

  const runDemoSeed = useCallback(async () => {
    notify('Connecté à la base de données Supabase IVOPACK d’origine.', 'info');
  }, [notify]);

  const createEntity = useCallback(
    async <T extends Record<string, unknown>>(collectionName: string, payload: T): Promise<string> => {
      if (!user) throw new Error('Authentification requise.');
      const now = new Date().toISOString();
      let insertedId = '';

      if (collectionName === 'clients') {
        const { data, error } = await supabase
          .from('clients')
          .insert({
            user_id: user.id,
            name: payload.name,
            company: payload.company || null,
            email: payload.email || null,
            phone: payload.phone || null,
            whatsapp: payload.whatsapp || null,
            address: payload.address || null,
            commune: payload.commune || null,
            country: payload.country || "Côte d'Ivoire",
            latitude: payload.latitude ?? null,
            longitude: payload.longitude ?? null,
            products_sold: payload.productsSold || null,
            notes: payload.notes || null,
            status: payload.status || 'active',
            commercial_id: payload.commercialId || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'commercials') {
        const { data, error } = await supabase
          .from('commercials')
          .insert({
            user_id: user.id,
            name: payload.name,
            email: payload.email || null,
            phone: payload.phone || null,
            zone: payload.zone || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'livreurs') {
        const { data, error } = await supabase
          .from('livreurs')
          .insert({
            user_id: user.id,
            name: payload.name,
            phone: payload.phone || null,
            whatsapp: payload.whatsapp || null,
            vehicle: payload.vehicle || null,
            zone: payload.zone || null,
            active: payload.active ?? true,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'products') {
        const { data, error } = await supabase
          .from('products')
          .insert({
            user_id: user.id,
            name: payload.name,
            volume: payload.volume || null,
            category: payload.category || 'produit_fini',
            price: payload.price ?? 0,
            unit_cost: payload.unitCost ?? 0,
            stock_threshold: payload.stockThreshold ?? 0,
            packaging_label: payload.packagingLabel || 'Pack',
            units_per_packaging: payload.unitsPerPackaging ?? 1,
            bottles_per_pack: payload.unitsPerPackaging ?? 1,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
        if (insertedId && num(payload.stockQuantity) > 0) {
          await supabase.from('stock').insert({
            user_id: user.id,
            product_id: insertedId,
            quantity: num(payload.stockQuantity),
            updated_at: now,
          });
        }
      } else if (collectionName === 'stock_movements') {
        const { data, error } = await supabase
          .from('stock_movements')
          .insert({
            user_id: user.id,
            product_id: payload.productId,
            type: payload.type,
            quantity: payload.quantity,
            reason: payload.reason || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'orders') {
        const { data: orderRow, error } = await supabase
          .from('orders')
          .insert({
            user_id: user.id,
            client_id: payload.clientId,
            commercial_id: payload.commercialId || null,
            livreur_id: payload.livreurId || null,
            status: payload.status || 'pending',
            total: payload.total ?? 0,
            notes: payload.notes || null,
            delivery_date: payload.deliveryDate || null,
          })
          .select('id')
          .single();
        if (error || !orderRow) throw new Error(error?.message || 'Erreur création commande');
        insertedId = str(orderRow.id);
        const items = Array.isArray(payload.items) ? (payload.items as OrderLineItem[]) : [];
        if (items.length > 0) {
          const { error: itemErr } = await supabase.from('order_items').insert(
            items.map((it) => ({
              order_id: insertedId,
              product_id: it.productId || null,
              product_name: it.productName,
              volume: it.volume || null,
              quantity: it.quantity,
              unit_price: it.unitPrice,
              subtotal: it.lineTotal,
            }))
          );
          if (itemErr) throw new Error(itemErr.message);
        }
      } else if (collectionName === 'production_orders') {
        const { data, error } = await supabase
          .from('production_orders')
          .insert({
            user_id: user.id,
            reference: payload.reference,
            title: payload.title,
            quantity_planned: payload.quantityPlanned ?? 0,
            status: payload.status === 'planned' ? 'draft' : payload.status,
            planned_start: payload.plannedStart || null,
            planned_end: payload.plannedEnd || null,
            notes: payload.notes || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
        if (insertedId && payload.productId) {
          await supabase.from('production_order_products').insert({
            order_id: insertedId,
            product_id: payload.productId,
            product_name: payload.productName,
            volume: payload.volume || null,
            quantity_planned: payload.quantityPlanned ?? 0,
          });
        }
      } else if (collectionName === 'production_stops') {
        const { data, error } = await supabase
          .from('production_stops')
          .insert({
            stop_type_name: payload.stopType,
            stop_category: payload.category,
            duration_minutes: payload.durationMinutes,
            notes: payload.notes || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'equipment') {
        const { data, error } = await supabase
          .from('equipment')
          .insert({
            user_id: user.id,
            name: payload.name,
            code: payload.code,
            category: payload.category || null,
            location: payload.location || null,
            status: payload.status || 'operational',
            last_maintenance: payload.lastMaintenance || null,
            next_maintenance: payload.nextMaintenance || null,
            notes: payload.notes || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'maintenance_orders') {
        const { data, error } = await supabase
          .from('maintenance_orders')
          .insert({
            user_id: user.id,
            equipment_id: payload.equipmentId || null,
            reference: payload.reference,
            title: payload.title,
            type: payload.type || 'preventive',
            priority: payload.priority || 'medium',
            status: 'pending',
            description: payload.description || null,
            scheduled_date: payload.scheduledDate || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'fne_invoices') {
        const { data, error } = await supabase
          .from('fne_invoices')
          .insert({
            user_id: user.id,
            order_id: payload.orderId || null,
            fne_reference: payload.fneReference,
            fne_token: payload.verificationCode || null,
            amount: payload.totalTtc ?? 0,
            vat_amount: payload.tvaAmount ?? 0,
            status: payload.status || 'certified',
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'cash_registers') {
        const { data, error } = await supabase
          .from('cash_registers')
          .insert({
            user_id: user.id,
            name: payload.name,
            opening_balance: payload.openingBalance ?? 0,
            status: 'open',
            opened_at: now,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'cash_transactions') {
        const { data, error } = await supabase
          .from('cash_transactions')
          .insert({
            user_id: user.id,
            register_id: payload.registerId,
            type: payload.type,
            category: payload.category,
            amount: payload.amount,
            payment_method: payload.paymentMethod,
            description: payload.description || null,
            reference: payload.reference || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'spending_intentions') {
        const { data, error } = await supabase
          .from('spending_intentions')
          .insert({
            user_id: user.id,
            service: payload.service,
            title: payload.title,
            category: payload.category || null,
            amount: payload.amount,
            payment_method: payload.paymentMethod,
            description: payload.description || null,
            status: 'pending',
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'vehicles') {
        const { data, error } = await supabase
          .from('vehicles')
          .insert({
            name: `${str(payload.brand)} ${str(payload.model)}`.trim() || str(payload.registration),
            plate_number: payload.registration,
            brand: payload.brand || null,
            model: payload.model || null,
            year: payload.year ?? null,
            fuel_type: payload.fuelType || 'diesel',
            mileage: payload.currentMileage ?? 0,
            status: payload.status || 'active',
            driver_name: payload.driverName || null,
            insurance_expiry: payload.insuranceExpiry || null,
            inspection_expiry: payload.technicalVisitExpiry || null,
            notes: payload.notes || null,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'fuel_logs') {
        const { data, error } = await supabase
          .from('vehicle_maintenance')
          .insert({
            vehicle_id: payload.vehicleId,
            type: payload.logType === 'fuel' ? 'carburant' : 'entretien',
            date: payload.date,
            mileage: payload.mileage ?? 0,
            cost: payload.amount ?? 0,
            description: [payload.stationOrVendor, payload.liters ? `${payload.liters} L` : '', payload.description]
              .filter(Boolean)
              .join(' — '),
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      } else if (collectionName === 'discount_coupons') {
        const { data, error } = await supabase
          .from('discount_coupons')
          .insert({
            user_id: user.id,
            code: payload.code,
            label: payload.label,
            percentage: payload.percentage,
            valid_from: payload.validFrom || null,
            valid_until: payload.validUntil || null,
            max_uses: payload.maxUses ?? 1,
            used_count: 0,
            notes: payload.notes || null,
            active: true,
          })
          .select('id')
          .single();
        if (error) throw new Error(error.message);
        insertedId = str(data?.id);
      }

      await refreshSilent();
      return insertedId;
    },
    [user, refreshSilent]
  );

  const updateEntity = useCallback(
    async <T extends Record<string, unknown>>(collectionName: string, id: string, payload: T): Promise<void> => {
      if (!user) throw new Error('Authentification requise.');
      const now = new Date().toISOString();

      if (collectionName === 'users') {
        const patch: Row = { updated_at: now };
        if (payload.role !== undefined) patch.role = payload.role;
        if (payload.fullName !== undefined) patch.full_name = payload.fullName;
        const { error } = await supabase.from('user_profiles').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'clients') {
        const patch: Row = { updated_at: now };
        if (payload.name !== undefined) patch.name = payload.name;
        if (payload.company !== undefined) patch.company = payload.company || null;
        if (payload.email !== undefined) patch.email = payload.email || null;
        if (payload.phone !== undefined) patch.phone = payload.phone || null;
        if (payload.whatsapp !== undefined) patch.whatsapp = payload.whatsapp || null;
        if (payload.address !== undefined) patch.address = payload.address || null;
        if (payload.commune !== undefined) patch.commune = payload.commune || null;
        if (payload.country !== undefined) patch.country = payload.country || null;
        if (payload.latitude !== undefined) patch.latitude = payload.latitude;
        if (payload.longitude !== undefined) patch.longitude = payload.longitude;
        if (payload.productsSold !== undefined) patch.products_sold = payload.productsSold || null;
        if (payload.notes !== undefined) patch.notes = payload.notes || null;
        if (payload.status !== undefined) patch.status = payload.status;
        if (payload.commercialId !== undefined) patch.commercial_id = payload.commercialId || null;
        const { error } = await supabase.from('clients').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'commercials') {
        const patch: Row = {};
        if (payload.name !== undefined) patch.name = payload.name;
        if (payload.email !== undefined) patch.email = payload.email || null;
        if (payload.phone !== undefined) patch.phone = payload.phone || null;
        if (payload.zone !== undefined) patch.zone = payload.zone || null;
        const { error } = await supabase.from('commercials').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'livreurs') {
        const patch: Row = {};
        if (payload.name !== undefined) patch.name = payload.name;
        if (payload.phone !== undefined) patch.phone = payload.phone || null;
        if (payload.whatsapp !== undefined) patch.whatsapp = payload.whatsapp || null;
        if (payload.vehicle !== undefined) patch.vehicle = payload.vehicle || null;
        if (payload.zone !== undefined) patch.zone = payload.zone || null;
        if (payload.active !== undefined) patch.active = payload.active;
        const { error } = await supabase.from('livreurs').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'products') {
        const patch: Row = {};
        if (payload.name !== undefined) patch.name = payload.name;
        if (payload.volume !== undefined) patch.volume = payload.volume || null;
        if (payload.category !== undefined) patch.category = payload.category;
        if (payload.price !== undefined) patch.price = payload.price;
        if (payload.unitCost !== undefined) patch.unit_cost = payload.unitCost;
        if (payload.stockThreshold !== undefined) patch.stock_threshold = payload.stockThreshold;
        if (payload.packagingLabel !== undefined) patch.packaging_label = payload.packagingLabel || null;
        if (payload.unitsPerPackaging !== undefined) {
          patch.units_per_packaging = payload.unitsPerPackaging;
          patch.bottles_per_pack = payload.unitsPerPackaging;
        }
        if (Object.keys(patch).length > 0) {
          const { error } = await supabase.from('products').update(patch).eq('id', id);
          if (error) throw new Error(error.message);
        }
        if (payload.stockQuantity !== undefined) {
          const { data: existingStock } = await supabase.from('stock').select('id').eq('product_id', id).maybeSingle();
          if (existingStock?.id) {
            const { error: stErr } = await supabase
              .from('stock')
              .update({ quantity: payload.stockQuantity, updated_at: now })
              .eq('id', existingStock.id);
            if (stErr) throw new Error(stErr.message);
          } else {
            const { error: stErr } = await supabase
              .from('stock')
              .insert({ user_id: user.id, product_id: id, quantity: payload.stockQuantity, updated_at: now });
            if (stErr) throw new Error(stErr.message);
          }
        }
      } else if (collectionName === 'orders') {
        const patch: Row = { updated_at: now };
        if (payload.status !== undefined) patch.status = payload.status;
        if (payload.livreurId !== undefined) patch.livreur_id = payload.livreurId || null;
        if (payload.deliveryDate !== undefined) patch.delivery_date = payload.deliveryDate || null;
        if (payload.notes !== undefined) patch.notes = payload.notes || null;
        if (Object.keys(patch).length > 1) {
          const { error } = await supabase.from('orders').update(patch).eq('id', id);
          if (error) throw new Error(error.message);
        }
      } else if (collectionName === 'production_orders') {
        const patch: Row = { updated_at: now };
        if (payload.status !== undefined) patch.status = payload.status === 'planned' ? 'draft' : payload.status;
        if (payload.quantityProduced !== undefined) patch.quantity_produced = payload.quantityProduced;
        if (payload.notes !== undefined) patch.notes = payload.notes || null;
        const { error } = await supabase.from('production_orders').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'equipment') {
        const patch: Row = {};
        if (payload.status !== undefined) patch.status = payload.status;
        if (payload.lastMaintenance !== undefined) patch.last_maintenance = payload.lastMaintenance;
        if (payload.nextMaintenance !== undefined) patch.next_maintenance = payload.nextMaintenance;
        if (payload.notes !== undefined) patch.notes = payload.notes;
        const { error } = await supabase.from('equipment').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'maintenance_orders') {
        const patch: Row = { updated_at: now };
        if (payload.status !== undefined) patch.status = payload.status === 'open' ? 'pending' : payload.status;
        if (payload.status === 'completed') patch.completed_at = now;
        const { error } = await supabase.from('maintenance_orders').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'spending_intentions') {
        const patch: Row = { updated_at: now };
        if (payload.status !== undefined) {
          patch.status = payload.status === 'approved' ? 'validated' : payload.status;
          patch.validated_by = user.id;
          patch.validated_at = now;
        }
        if (payload.rejectionReason !== undefined) patch.rejection_reason = payload.rejectionReason || null;
        const { error } = await supabase.from('spending_intentions').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'vehicles') {
        const patch: Row = { updated_at: now };
        if (payload.registration !== undefined) patch.plate_number = payload.registration;
        if (payload.brand !== undefined) patch.brand = payload.brand;
        if (payload.model !== undefined) patch.model = payload.model;
        if (payload.year !== undefined) patch.year = payload.year;
        if (payload.fuelType !== undefined) patch.fuel_type = payload.fuelType;
        if (payload.currentMileage !== undefined) patch.mileage = payload.currentMileage;
        if (payload.status !== undefined) patch.status = payload.status;
        if (payload.driverName !== undefined) patch.driver_name = payload.driverName || null;
        if (payload.insuranceExpiry !== undefined) patch.insurance_expiry = payload.insuranceExpiry || null;
        if (payload.technicalVisitExpiry !== undefined) patch.inspection_expiry = payload.technicalVisitExpiry || null;
        if (payload.notes !== undefined) patch.notes = payload.notes || null;
        const { error } = await supabase.from('vehicles').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      } else if (collectionName === 'discount_coupons') {
        const patch: Row = { updated_at: now };
        if (payload.active !== undefined) patch.active = payload.active;
        if (payload.usedCount !== undefined) patch.used_count = payload.usedCount;
        const { error } = await supabase.from('discount_coupons').update(patch).eq('id', id);
        if (error) throw new Error(error.message);
      }

      await refreshSilent();
    },
    [user, refreshSilent]
  );

  const deleteEntity = useCallback(
    async (collectionName: string, id: string): Promise<void> => {
      if (!user) throw new Error('Authentification requise.');
      const tableMap: Record<string, string> = {
        clients: 'clients',
        commercials: 'commercials',
        livreurs: 'livreurs',
        products: 'products',
        orders: 'orders',
        vehicles: 'vehicles',
        discount_coupons: 'discount_coupons',
      };
      const table = tableMap[collectionName] || collectionName;
      const { error } = await supabase.from(table).delete().eq('id', id);
      if (error) throw new Error(error.message);
      await refreshSilent();
    },
    [user, refreshSilent]
  );

  const saveCompanySettings = useCallback(
    async (payload: Partial<CompanySettings>) => {
      if (!user) throw new Error('Authentification requise.');
      const now = new Date().toISOString();

      // Persist contact fields in memory, localStorage, and sessionStorage so background refreshes & login screen always reflect them
      const contactUpdate = {
        ...contactOverrideRef.current,
        ...(payload.companyName !== undefined ? { companyName: payload.companyName } : {}),
        ...(payload.address !== undefined ? { address: payload.address } : {}),
        ...(payload.phone !== undefined ? { phone: payload.phone } : {}),
        ...(payload.email !== undefined ? { email: payload.email } : {}),
        ...(payload.fneEnvironment !== undefined ? { fneEnvironment: payload.fneEnvironment } : {}),
      };
      contactOverrideRef.current = contactUpdate;
      try {
        const prevRaw =
          window.localStorage.getItem('ivopack_company_contact_v1') ||
          window.sessionStorage.getItem('ivopack_company_contact_v1');
        const prev = prevRaw ? JSON.parse(prevRaw) : {};
        const serialized = JSON.stringify({ ...prev, ...contactUpdate });
        window.localStorage.setItem('ivopack_company_contact_v1', serialized);
        window.sessionStorage.setItem('ivopack_company_contact_v1', serialized);
      } catch {
        try {
          window.sessionStorage.setItem('ivopack_company_contact_v1', JSON.stringify(contactUpdate));
        } catch {
          // Ignore storage errors
        }
      }

      // 1. Update or insert company_settings using only verified database columns
      const companyPatch: Row = { updated_at: now };
      if (payload.companyName !== undefined) companyPatch.company_name = payload.companyName;
      if (payload.monthlyRevenueTarget !== undefined) {
        companyPatch.monthly_revenue_target = payload.monthlyRevenueTarget;
      }

      if (Object.keys(companyPatch).length > 1) {
        if (settingsRowId) {
          const { error } = await supabase.from('company_settings').update(companyPatch).eq('id', settingsRowId);
          if (error) throw new Error(error.message);
        } else {
          const { data, error } = await supabase
            .from('company_settings')
            .insert(companyPatch)
            .select('id')
            .single();
          if (error) throw new Error(error.message);
          if (data?.id) setSettingsRowId(str(data.id));
        }
      }

      // 2. Update or insert fne_settings using only verified database columns
      const fnePatch: Row = { updated_at: now };
      if (payload.fnePointOfSale !== undefined) fnePatch.point_of_sale = payload.fnePointOfSale || null;
      if (payload.fneEstablishment !== undefined) fnePatch.establishment = payload.fneEstablishment || null;
      if (payload.fneCommercialMessage !== undefined) {
        fnePatch.commercial_message = payload.fneCommercialMessage || null;
      }
      if (payload.fneFooter !== undefined) fnePatch.footer = payload.fneFooter || null;
      if (payload.fneEnvironment !== undefined) {
        const currentUrl = fneApiUrlRef.current;
        const currentIsProd = /dgi\.gouv\.ci/i.test(currentUrl) && !/sandbox|test/i.test(currentUrl);
        if (payload.fneEnvironment === 'production' && !currentIsProd) {
          fnePatch.api_url = 'https://www.services.fne.dgi.gouv.ci/ws';
        } else if (payload.fneEnvironment === 'sandbox' && (currentIsProd || !currentUrl)) {
          fnePatch.api_url = 'http://54.247.95.108/ws';
        }
      }

      if (Object.keys(fnePatch).length > 1) {
        if (fneSettingsRowId) {
          const { error } = await supabase.from('fne_settings').update(fnePatch).eq('id', fneSettingsRowId);
          if (error) throw new Error(error.message);
        } else {
          const { data, error } = await supabase
            .from('fne_settings')
            .insert(fnePatch)
            .select('id')
            .single();
          if (error) throw new Error(error.message);
          if (data?.id) setFneSettingsRowId(str(data.id));
        }
      }

      // Apply immediately to local state so UI reflects saved values without flicker
      setSettings((prev) =>
        prev
          ? {
              ...prev,
              ...payload,
            }
          : prev
      );

      await refreshSilent();
    },
    [user, settingsRowId, fneSettingsRowId, refreshSilent]
  );

  return (
    <ErpContext.Provider
      value={{
        authReady,
        user,
        profile,
        role: profile?.role ?? 'viewer',
        loadingData,
        seeding: false,
        settings,
        users,
        clients,
        commercials,
        livreurs,
        products,
        stockMovements,
        orders,
        productionOrders,
        productionStops,
        equipment,
        maintenanceOrders,
        fneInvoices,
        cashRegisters,
        cashTransactions,
        spendingIntentions,
        vehicles,
        fuelLogs,
        discountCoupons,
        toasts,
        signInWithPassword,
        signUpWithPassword,
        signOut,
        refreshAll,
        runDemoSeed,
        notify,
        dismissToast,
        createEntity,
        updateEntity,
        deleteEntity,
        saveCompanySettings,
      }}
    >
      {children}
    </ErpContext.Provider>
  );
}

export function useErp(): ErpContextValue {
  const ctx = useContext(ErpContext);
  if (!ctx) throw new Error('useErp doit être utilisé dans ErpProvider.');
  return ctx;
}
