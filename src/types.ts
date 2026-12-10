export type UserRole =
  | 'admin'
  | 'commercial'
  | 'stock'
  | 'viewer'
  | 'technicien'
  | 'agent_production'
  | 'maintenancier'
  | 'livreur'
  | 'assistante_direction';

export type PageId =
  | 'dashboard'
  | 'clients'
  | 'client-map'
  | 'commercials'
  | 'products'
  | 'orders'
  | 'deliveries'
  | 'livreurs'
  | 'livreur-orders'
  | 'stock'
  | 'production'
  | 'maintenance'
  | 'fne'
  | 'cash'
  | 'spending-intentions'
  | 'sales-report'
  | 'activity-report'
  | 'vehicles'
  | 'fuel-tracking'
  | 'discount-coupons'
  | 'users';

export interface RoleMeta {
  label: string;
  textClass: string;
  department: string;
}

export const ROLE_META: Record<UserRole, RoleMeta> = {
  admin: { label: 'Admin', textClass: 'text-rose-700', department: 'Direction Générale' },
  commercial: { label: 'Commercial', textClass: 'text-sky-700', department: 'Commercial' },
  stock: { label: 'Stock', textClass: 'text-emerald-700', department: 'Magasin & Stocks' },
  viewer: { label: 'Observateur', textClass: 'text-slate-600', department: 'Consultation' },
  technicien: { label: 'Technicien', textClass: 'text-amber-700', department: 'Technique' },
  agent_production: { label: 'Agent Production', textClass: 'text-orange-700', department: 'Atelier Soufflage' },
  maintenancier: { label: 'Maintenancier', textClass: 'text-teal-700', department: 'Maintenance' },
  livreur: { label: 'Livreur', textClass: 'text-sky-700', department: 'Logistique & Tournées' },
  assistante_direction: { label: 'Assistante Dir.', textClass: 'text-indigo-700', department: 'Administration' },
};

export interface NavItemConfig {
  id: PageId;
  label: string;
  group: 'Pilotage' | 'Commercial' | 'Logistique' | 'Industriel' | 'Finance' | 'Flotte & Admin';
  roles: UserRole[];
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', label: 'Tableau de bord', group: 'Pilotage', roles: ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'assistante_direction'] },
  { id: 'clients', label: 'Clients', group: 'Commercial', roles: ['admin', 'commercial'] },
  { id: 'client-map', label: 'Carte clients', group: 'Commercial', roles: ['admin', 'commercial'] },
  { id: 'commercials', label: 'Commerciaux', group: 'Commercial', roles: ['admin'] },
  { id: 'orders', label: 'Commandes', group: 'Commercial', roles: ['admin', 'commercial', 'assistante_direction'] },
  { id: 'discount-coupons', label: 'Bons de réduction', group: 'Commercial', roles: ['admin', 'commercial'] },
  { id: 'deliveries', label: 'À livrer', group: 'Logistique', roles: ['admin', 'commercial', 'stock'] },
  { id: 'livreurs', label: 'Livreurs', group: 'Logistique', roles: ['admin', 'commercial'] },
  { id: 'livreur-orders', label: 'Mes livraisons', group: 'Logistique', roles: ['livreur', 'admin'] },
  { id: 'products', label: 'Produits', group: 'Industriel', roles: ['admin', 'stock'] },
  { id: 'stock', label: 'Stock', group: 'Industriel', roles: ['admin', 'stock', 'agent_production'] },
  { id: 'production', label: 'Production', group: 'Industriel', roles: ['admin', 'stock', 'technicien', 'agent_production'] },
  { id: 'maintenance', label: 'Maintenance', group: 'Industriel', roles: ['admin', 'maintenancier'] },
  { id: 'fne', label: 'Facturation FNE', group: 'Finance', roles: ['admin', 'commercial'] },
  { id: 'cash', label: 'Caisse', group: 'Finance', roles: ['admin'] },
  { id: 'spending-intentions', label: 'Intentions dépenses', group: 'Finance', roles: ['admin', 'commercial', 'stock', 'viewer', 'technicien', 'agent_production', 'maintenancier', 'livreur', 'assistante_direction'] },
  { id: 'sales-report', label: 'Rapport commercial', group: 'Pilotage', roles: ['admin', 'commercial'] },
  { id: 'activity-report', label: "Rapport d'activité", group: 'Pilotage', roles: ['admin'] },
  { id: 'vehicles', label: 'Fiche véhicule', group: 'Flotte & Admin', roles: ['admin'] },
  { id: 'fuel-tracking', label: 'Suivi carburant', group: 'Flotte & Admin', roles: ['admin'] },
  { id: 'users', label: 'Utilisateurs', group: 'Flotte & Admin', roles: ['admin'] },
];

export interface BaseEntity {
  id: string;
  ownerId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UserProfile {
  id: string;
  uid: string;
  email: string;
  fullName: string;
  role: UserRole;
  department?: string;
  active: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CompanySettings extends BaseEntity {
  companyName: string;
  address?: string;
  phone?: string;
  email?: string;
  monthlyRevenueTarget: number;
  fneEnvironment: 'sandbox' | 'production';
  fnePointOfSale?: string;
  fneEstablishment?: string;
  fneCommercialMessage?: string;
  fneFooter?: string;
  demoSeeded: boolean;
}

export interface Client extends BaseEntity {
  name: string;
  company?: string;
  email?: string;
  phone?: string;
  whatsapp?: string;
  address?: string;
  commune?: string;
  country?: string;
  latitude?: number;
  longitude?: number;
  productsSold?: string;
  notes?: string;
  status: 'active' | 'prospect' | 'inactive';
  commercialId?: string;
  commercialName?: string;
}

export interface Commercial extends BaseEntity {
  name: string;
  email?: string;
  phone?: string;
  zone: string;
  active: boolean;
}

export interface Livreur extends BaseEntity {
  name: string;
  phone?: string;
  whatsapp?: string;
  vehicle?: string;
  zone: string;
  latitude?: number;
  longitude?: number;
  active: boolean;
}

export type ProductCategory = 'produit_fini' | 'matiere_premiere' | 'emballage' | 'piece_rechange' | 'autre';

export interface Product extends BaseEntity {
  name: string;
  volume?: string;
  category: ProductCategory;
  price: number;
  unitCost: number;
  stockQuantity: number;
  stockThreshold: number;
  packagingLabel?: string;
  unitsPerPackaging?: number;
  bomSummary?: string;
}

export interface StockMovement extends BaseEntity {
  productId: string;
  productName: string;
  type: 'entry' | 'exit';
  quantity: number;
  reason: string;
  reference?: string;
}

export interface OrderLineItem {
  productId?: string;
  productName: string;
  volume?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export type OrderStatus = 'pending' | 'confirmed' | 'preparing' | 'delivering' | 'delivered' | 'cancelled';

export interface Order extends BaseEntity {
  reference: string;
  clientId: string;
  clientName: string;
  commercialId?: string;
  commercialName?: string;
  livreurId?: string;
  livreurName?: string;
  status: OrderStatus;
  items: OrderLineItem[];
  subtotal?: number;
  discountCode?: string;
  discountPercent?: number;
  discountAmount?: number;
  total: number;
  deliveryDate?: string;
  notes?: string;
  fneCertified?: boolean;
  deliverySlipRef?: string;
}

export type ProductionStatus = 'planned' | 'in_progress' | 'completed' | 'cancelled';

export interface ProductionOrder extends BaseEntity {
  reference: string;
  title: string;
  productId?: string;
  productName: string;
  volume?: string;
  quantityPlanned: number;
  quantityProduced: number;
  quantityRejected?: number;
  status: ProductionStatus;
  plannedStart?: string;
  plannedEnd?: string;
  materialCost?: number;
  laborCost?: number;
  electricityCost?: number;
  waterCost?: number;
  stockValidated?: boolean;
  notes?: string;
}

export interface ProductionStop extends BaseEntity {
  orderRef?: string;
  stopType: string;
  category: 'panne' | 'changement' | 'organisationnel';
  durationMinutes: number;
  notes?: string;
}

export interface Equipment extends BaseEntity {
  name: string;
  code: string;
  category?: string;
  location?: string;
  status: 'operational' | 'maintenance' | 'down';
  lastMaintenance?: string;
  nextMaintenance?: string;
  notes?: string;
}

export interface MaintenanceOrder extends BaseEntity {
  reference: string;
  equipmentId?: string;
  equipmentName: string;
  title: string;
  type: 'preventive' | 'corrective';
  priority: 'low' | 'medium' | 'high';
  status: 'open' | 'in_progress' | 'completed' | 'cancelled';
  scheduledDate?: string;
  partsUsed?: string;
  cost?: number;
  description?: string;
}

export interface FneInvoice extends BaseEntity {
  fneReference: string;
  orderId?: string;
  orderReference?: string;
  clientId?: string;
  clientName: string;
  clientNcc?: string;
  paymentMethod?: string;
  items: OrderLineItem[];
  totalHt: number;
  tvaRate: number;
  tvaAmount: number;
  totalTtc: number;
  status: 'draft' | 'certified' | 'cancelled';
  environment: 'sandbox' | 'production';
  pointOfSale?: string;
  verificationCode?: string;
}

export interface CashRegister extends BaseEntity {
  name: string;
  openingBalance: number;
  closingBalance?: number;
  status: 'open' | 'closed';
  openedAt?: unknown;
  closedAt?: unknown;
}

export type PaymentMethod = 'cash' | 'bank_transfer' | 'mobile_money' | 'check';

export interface CashTransaction extends BaseEntity {
  registerId: string;
  registerName?: string;
  type: 'income' | 'expense';
  category: string;
  accountCode?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  description?: string;
  reference?: string;
  linkedOrderRef?: string;
}

export interface SpendingIntention extends BaseEntity {
  service: string;
  title: string;
  category?: string;
  amount: number;
  paymentMethod: PaymentMethod;
  description?: string;
  status: 'pending' | 'approved' | 'rejected';
  requesterName?: string;
  rejectionReason?: string;
  validatedBy?: string;
}

export interface Vehicle extends BaseEntity {
  registration: string;
  brand: string;
  model: string;
  year?: number;
  fuelType: 'diesel' | 'essence' | 'hybride';
  currentMileage: number;
  status: 'active' | 'maintenance' | 'inactive';
  driverName?: string;
  insuranceExpiry?: string;
  technicalVisitExpiry?: string;
  notes?: string;
}

export interface FuelLog extends BaseEntity {
  vehicleId: string;
  vehicleReg: string;
  logType: 'fuel' | 'maintenance';
  date: string;
  liters?: number;
  amount: number;
  mileage: number;
  stationOrVendor?: string;
  description?: string;
}

export interface DiscountCoupon extends BaseEntity {
  code: string;
  label: string;
  percentage: number;
  validFrom?: string;
  validUntil?: string;
  maxUses: number;
  usedCount: number;
  assignedClientName?: string;
  active: boolean;
  notes?: string;
}
