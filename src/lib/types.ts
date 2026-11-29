export interface Client {
  id: string;
  user_id: string;
  name: string;
  email: string | null;
  phone: string | null;
  company: string | null;
  address: string | null;
  commune: string | null;
  country: string;
  latitude: number | null;
  longitude: number | null;
  products_sold: string | null;
  whatsapp: string | null;
  notes: string | null;
  status: 'active' | 'inactive' | 'prospect';
  commercial_id: string | null;
  photo_url: string | null;
  created_at: string;
  updated_at: string;
  commercials?: Commercial | null;
}

export type ClientInsert = Omit<Client, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'commercials'>;

export interface Commercial {
  id: string;
  user_id: string;
  auth_user_id: string | null;
  name: string;
  email: string | null;
  phone: string | null;
  zone: string | null;
  created_at: string;
}

export type CommercialInsert = Omit<Commercial, 'id' | 'user_id' | 'created_at'>;

export type ProductCategory = string;

export interface ProductCategoryConfig {
  id: string;
  user_id: string | null;
  key: string;
  label: string;
  color: string;
  bg: string;
  dot: string;
  sort_order: number;
  is_system: boolean;
  created_at: string;
}

export interface Product {
  id: string;
  user_id: string;
  name: string;
  volume: string;
  price: number | null;
  unit_cost: number | null;
  category: ProductCategory;
  stock_threshold: number;
  bottles_per_pack: number | null;
  preform_product_id: string | null;
  packaging_label: string | null;
  units_per_packaging: number | null;
  created_at: string;
}

export type ProductInsert = Omit<Product, 'id' | 'user_id' | 'created_at'>;

export interface Stock {
  id: string;
  user_id: string;
  product_id: string;
  quantity: number;
  updated_at: string;
  products?: Product | null;
}

export interface StockMovement {
  id: string;
  user_id: string;
  product_id: string;
  type: 'entry' | 'exit';
  quantity: number;
  reason: string | null;
  slip_id: string | null;
  entry_slip_id: string | null;
  production_order_id: string | null;
  production_report_id: string | null;
  created_at: string;
  products?: Product | null;
}

export interface EntrySlipItem {
  id: string;
  slip_id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity: number;
  products?: Product | null;
}

export interface EntrySlip {
  id: string;
  user_id: string;
  reference: string;
  source: string | null;
  motif: string | null;
  notes: string | null;
  validated: boolean;
  validated_at: string | null;
  validated_by: string | null;
  created_at: string;
  entry_slip_items?: EntrySlipItem[];
}

export interface DeliverySlipItem {
  id: string;
  slip_id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity: number;
  is_bom_generated: boolean;
  products?: Product | null;
}

export interface DeliverySlip {
  id: string;
  user_id: string;
  reference: string;
  destination: string | null;
  motif: string | null;
  notes: string | null;
  order_id: string | null;
  validated: boolean;
  validated_at: string | null;
  validated_by: string | null;
  created_at: string;
  delivery_slip_items?: DeliverySlipItem[];
}

export interface Livreur {
  id: string;
  user_id: string;
  auth_user_id: string | null;
  name: string;
  phone: string;
  whatsapp: string;
  vehicle: string;
  zone: string;
  active: boolean;
  notes: string | null;
  fuel_consumption_km: number | null;
  created_at: string;
  updated_at: string;
}

export type LivreurInsert = Omit<Livreur, 'id' | 'user_id' | 'created_at' | 'updated_at'>;

export interface Order {
  id: string;
  user_id: string;
  client_id: string;
  commercial_id: string | null;
  livreur_id: string | null;
  status: 'pending' | 'confirmed' | 'collected' | 'delivering' | 'delivered' | 'cancelled';
  total: number;
  notes: string | null;
  delivery_date: string | null;
  created_at: string;
  updated_at: string;
  clients?: { name: string; address: string | null; commune: string | null; phone: string | null; whatsapp: string | null; latitude: number | null; longitude: number | null } | null;
  commercials?: { name: string } | null;
  livreurs?: { name: string; phone: string; whatsapp: string } | null;
  order_items?: OrderItem[];
}

export type OrderInsert = Omit<Order, 'id' | 'user_id' | 'created_at' | 'updated_at' | 'clients' | 'commercials' | 'order_items'>;

export interface OrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity: number;
  unit_price: number;
  subtotal: number;
}

export type OrderItemInsert = Omit<OrderItem, 'id'>;

// ─── Production ───────────────────────────────────────────────────────────────

export type ProductionOrderStatus = 'draft' | 'in_progress' | 'completed' | 'cancelled';
export type MaterialRequestStatus = 'pending' | 'approved' | 'fulfilled' | 'rejected';
export type StockEntryStatus = 'pending' | 'validated' | 'rejected';
export type StopCategory = 'panne' | 'changement' | 'qualite' | 'organisationnel' | 'autre';

export interface StopType {
  id: string;
  user_id: string;
  name: string;
  category: StopCategory;
  color: string;
  created_at: string;
}

export interface ProductionStop {
  id: string;
  report_id: string;
  stop_type_id: string | null;
  stop_type_name: string;
  stop_category: StopCategory;
  stop_color: string;
  started_at: string;
  ended_at: string;
  notes: string | null;
  created_at: string;
}

export interface ProductionOrderProduct {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity_planned: number;
  packs_ordered: number | null;
  created_at: string;
  products?: Product | null;
}

export interface ProductionOrderMaterial {
  id: string;
  order_id: string;
  product_id: string | null;
  material_name: string;
  quantity_needed: number;
  unit: string;
  created_at: string;
  products?: Product | null;
}

export interface ProductionOrder {
  id: string;
  user_id: string;
  reference: string;
  title: string;
  quantity_planned: number;
  quantity_produced: number;
  status: ProductionOrderStatus;
  planned_start: string | null;
  planned_end: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  production_order_products?: ProductionOrderProduct[];
  production_order_materials?: ProductionOrderMaterial[];
}

export interface ProductionReportProduct {
  id: string;
  report_id: string;
  product_id: string | null;
  product_name: string;
  volume: string;
  quantity_produced: number;
  quantity_rejected: number;
  packs_produced: number | null;
  remaining_bottles: number | null;
  created_at: string;
  products?: Product | null;
}

export interface ProductionReportMaterial {
  id: string;
  report_id: string;
  user_id: string;
  product_id: string | null;
  material_name: string;
  unit: string;
  quantity_used: number;
  unit_cost: number;
  line_total: number;
  created_at: string;
  products?: Product | null;
}

export interface ProductionReportLaborLine {
  id: string;
  report_id: string;
  user_id: string;
  labor_type: string;
  hourly_rate: number;
  nb_people: number;
  nb_hours: number;
  line_total: number;
  created_at: string;
}

export interface ProductionReportElectricityLine {
  id: string;
  report_id: string;
  user_id: string;
  periode: string;
  heure: string;
  index_depart: number;
  index_fin: number;
  kwh_consomme: number;
  prix_kwh: number;
  line_total: number;
  created_at: string;
}

export interface ProductionReportWaterLine {
  id: string;
  report_id: string;
  user_id: string;
  index_depart: number;
  index_fin: number;
  volume_consomme: number;
  prix_m3: number;
  line_total: number;
  created_at: string;
}

export interface ProductionReport {
  id: string;
  user_id: string;
  order_id: string;
  quantity_produced: number;
  quantity_rejected: number;
  notes: string | null;
  stock_entry_status: StockEntryStatus;
  entry_slip_id: string | null;
  materials_consumed: boolean;
  started_at: string | null;
  ended_at: string | null;
  total_material_cost: number | null;
  labor_cost: number | null;
  electricity_cost: number | null;
  water_cost: number | null;
  reported_at: string;
  created_at: string;
  production_report_products?: ProductionReportProduct[];
  production_report_materials?: ProductionReportMaterial[];
  production_report_labor_lines?: ProductionReportLaborLine[];
  production_report_electricity_lines?: ProductionReportElectricityLine[];
  production_report_water_lines?: ProductionReportWaterLine[];
  production_stops?: ProductionStop[];
  production_orders?: {
    id: string;
    reference: string;
    title: string;
    quantity_planned: number;
    production_order_products?: ProductionOrderProduct[];
    production_order_materials?: ProductionOrderMaterial[];
  } | null;
}

export interface MaterialRequest {
  id: string;
  user_id: string;
  order_id: string;
  product_id: string | null;
  material_name: string;
  quantity_needed: number;
  unit: string;
  status: MaterialRequestStatus;
  notes: string | null;
  response_notes: string | null;
  delivery_slip_id: string | null;
  created_at: string;
  updated_at: string;
  production_orders?: { reference: string; title: string } | null;
  products?: Product | null;
  delivery_slips?: { reference: string } | null;
}

// ─── Maintenance ──────────────────────────────────────────────────────────────

export type EquipmentCategory = 'machine' | 'vehicule' | 'outil' | 'infrastructure' | 'autre';
export type EquipmentStatus = 'operational' | 'maintenance' | 'broken' | 'decommissioned';
export type MaintenanceOrderType = 'preventive' | 'corrective' | 'urgent';
export type MaintenanceOrderPriority = 'low' | 'medium' | 'high' | 'critical';
export type MaintenanceOrderStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';

export interface Equipment {
  id: string;
  user_id: string;
  name: string;
  reference: string | null;
  category: EquipmentCategory;
  location: string | null;
  status: EquipmentStatus;
  last_maintenance_date: string | null;
  next_maintenance_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface MaintenanceOrder {
  id: string;
  user_id: string;
  equipment_id: string;
  reference: string;
  title: string;
  type: MaintenanceOrderType;
  priority: MaintenanceOrderPriority;
  status: MaintenanceOrderStatus;
  description: string | null;
  planned_date: string | null;
  completed_date: string | null;
  duration_hours: number | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  equipment?: Equipment | null;
  maintenance_parts_used?: MaintenancePartUsed[];
}

export interface MaintenancePartUsed {
  id: string;
  order_id: string;
  product_id: string | null;
  part_name: string;
  quantity_used: number;
  unit: string;
  created_at: string;
  products?: Product | null;
}

// ─── FNE (Facture Normalisee Electronique - DGI Cote d'Ivoire) ────────────────

export interface FneSettings {
  id: boolean;
  api_url: string | null;
  api_key: string | null;
  company_ncc: string | null;
  establishment: string | null;
  point_of_sale: string | null;
  commercial_message: string | null;
  footer: string | null;
  default_template: string | null;
  default_payment_method: string | null;
  default_tax_type: string | null;
  updated_at: string;
}

export interface FneInvoice {
  id: string;
  order_id: string | null;
  user_id: string;
  fne_reference: string | null;
  fne_token: string | null;
  fne_invoice_id: string | null;
  invoice_type: string;
  template: string | null;
  payment_method: string | null;
  amount: number | null;
  vat_amount: number | null;
  fiscal_stamp: number | null;
  balance_sticker: number | null;
  warning: boolean;
  status: string;
  parent_invoice_id: string | null;
  raw_response: Record<string, unknown> | null;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

// ─── Caisse & Comptabilite ────────────────────────────────────────────────────

export type CashRegisterStatus = 'open' | 'closed';
export type CashTransactionType = 'income' | 'expense' | 'transfer_in' | 'transfer_out';
export type PaymentMethod = 'cash' | 'mobile_money' | 'bank_transfer' | 'cheque' | 'other';
export type AccountingAccountType = 'asset' | 'liability' | 'equity' | 'revenue' | 'expense';

export interface CashRegister {
  id: string;
  user_id: string;
  name: string;
  opening_balance: number;
  closing_balance: number | null;
  status: CashRegisterStatus;
  opened_at: string;
  closed_at: string | null;
  created_at: string;
}

export type CashRegisterInsert = Omit<CashRegister, 'id' | 'user_id' | 'created_at' | 'closing_balance' | 'closed_at'>;

export interface CashTransaction {
  id: string;
  register_id: string | null;
  user_id: string;
  type: CashTransactionType;
  category: string;
  amount: number;
  payment_method: PaymentMethod;
  description: string | null;
  reference: string | null;
  linked_order_id: string | null;
  linked_delivery_slip_id: string | null;
  linked_production_report_id: string | null;
  created_at: string;
}

export type CashTransactionInsert = Omit<CashTransaction, 'id' | 'user_id' | 'created_at'>;

export interface AccountingAccount {
  id: string;
  user_id: string;
  code: string;
  name: string;
  type: AccountingAccountType;
  parent_code: string | null;
  created_at: string;
}

export type AccountingAccountInsert = Omit<AccountingAccount, 'id' | 'user_id' | 'created_at'>;

export interface AccountingEntry {
  id: string;
  transaction_id: string;
  user_id: string;
  account_code: string;
  account_name: string;
  debit: number;
  credit: number;
  description: string | null;
  created_at: string;
}

// ─── Intentions de depenses ──────────────────────────────────────────────────

export type SpendingIntentionStatus = 'pending' | 'validated' | 'rejected';
export type SpendingService = 'production' | 'maintenance' | 'stock' | 'commercial' | 'logistics' | 'general';

export interface SpendingIntention {
  id: string;
  user_id: string;
  service: SpendingService;
  title: string;
  category: string;
  amount: number;
  payment_method: PaymentMethod;
  description: string | null;
  status: SpendingIntentionStatus;
  validated_by: string | null;
  validated_at: string | null;
  rejection_reason: string | null;
  linked_cash_transaction_id: string | null;
  created_at: string;
  updated_at: string;
}

export type SpendingIntentionInsert = Omit<SpendingIntention, 'id' | 'user_id' | 'status' | 'validated_by' | 'validated_at' | 'rejection_reason' | 'linked_cash_transaction_id' | 'created_at' | 'updated_at'>;

// ─── Bons de réduction ───────────────────────────────────────────────────────

export interface DiscountCoupon {
  id: string;
  user_id: string;
  code: string;
  label: string;
  percentage: number;
  valid_from: string;
  valid_until: string;
  max_uses: number | null;
  used_count: number;
  notes: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type DiscountCouponInsert = Omit<DiscountCoupon, 'id' | 'user_id' | 'used_count' | 'created_at' | 'updated_at'>;

export interface DiscountCouponAssignment {
  id: string;
  coupon_id: string;
  client_id: string;
  assigned_by: string;
  assigned_at: string;
  used_at: string | null;
  order_id: string | null;
  clients?: { id: string; name: string; phone: string | null; whatsapp: string | null; commune: string | null } | null;
  discount_coupons?: { id: string; code: string; label: string; percentage: number; valid_until: string } | null;
}

export type DiscountCouponAssignmentInsert = Omit<DiscountCouponAssignment, 'id' | 'assigned_by' | 'assigned_at' | 'used_at' | 'order_id' | 'clients' | 'discount_coupons'>;
