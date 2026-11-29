// Local in-memory + localStorage Supabase fallback used ONLY when
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are not configured.
// Allows exploring and testing the full IVOPACK CRM immediately in AI Studio.

type Row = Record<string, any>;
type TableStore = Record<string, Row[]>;

const STORAGE_KEY = 'ivopack_local_db_v1';
const SESSION_KEY = 'ivopack_local_session_v1';

const ADMIN_ID = '00000000-0000-4000-8000-000000000001';
const COMM1_USER_ID = '00000000-0000-4000-8000-000000000002';
const LIVREUR1_USER_ID = '00000000-0000-4000-8000-000000000003';

function uid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function nowIso(daysAgo = 0): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString();
}

function createInitialDb(): TableStore {
  const comm1 = '10000000-0000-4000-8000-000000000001';
  const comm2 = '10000000-0000-4000-8000-000000000002';
  const liv1 = '20000000-0000-4000-8000-000000000001';
  const liv2 = '20000000-0000-4000-8000-000000000002';

  const cli1 = '30000000-0000-4000-8000-000000000001';
  const cli2 = '30000000-0000-4000-8000-000000000002';
  const cli3 = '30000000-0000-4000-8000-000000000003';
  const cli4 = '30000000-0000-4000-8000-000000000004';
  const cli5 = '30000000-0000-4000-8000-000000000005';
  const cli6 = '30000000-0000-4000-8000-000000000006';

  const prod1 = '40000000-0000-4000-8000-000000000001';
  const prod2 = '40000000-0000-4000-8000-000000000002';
  const prod3 = '40000000-0000-4000-8000-000000000003';
  const prod4 = '40000000-0000-4000-8000-000000000004';
  const prod5 = '40000000-0000-4000-8000-000000000005';
  const prod6 = '40000000-0000-4000-8000-000000000006';

  const ord1 = '50000000-0000-4000-8000-000000000001';
  const ord2 = '50000000-0000-4000-8000-000000000002';
  const ord3 = '50000000-0000-4000-8000-000000000003';
  const ord4 = '50000000-0000-4000-8000-000000000004';

  const slip1 = '60000000-0000-4000-8000-000000000001';
  const eslip1 = '61000000-0000-4000-8000-000000000001';
  const po1 = '70000000-0000-4000-8000-000000000001';
  const po2 = '70000000-0000-4000-8000-000000000002';
  const pr1 = '71000000-0000-4000-8000-000000000001';
  const eq1 = '80000000-0000-4000-8000-000000000001';
  const eq2 = '80000000-0000-4000-8000-000000000002';
  const reg1 = '90000000-0000-4000-8000-000000000001';
  const veh1 = '95000000-0000-4000-8000-000000000001';
  const veh2 = '95000000-0000-4000-8000-000000000002';
  const coup1 = '96000000-0000-4000-8000-000000000001';

  return {
    user_profiles: [
      { id: ADMIN_ID, email: 'admin@ivopack.ci', full_name: 'Direction IVOPACK', role: 'admin', created_at: nowIso(60) },
      { id: COMM1_USER_ID, email: 'commercial@ivopack.ci', full_name: 'Kouadio Yao', role: 'commercial', created_at: nowIso(45) },
      { id: LIVREUR1_USER_ID, email: 'livreur@ivopack.ci', full_name: 'Koné Moussa', role: 'livreur', created_at: nowIso(30) },
    ],
    company_settings: [
      {
        id: 'default',
        company_name: 'IVOPACK CI',
        logo_url: null,
        address: 'Zone Industrielle de Yopougon, Abidjan, Côte d\'Ivoire',
        phone: '+225 27 23 46 12 00',
        email: 'contact@ivopack.ci',
        monthly_revenue_target: 15000000,
        fne_api_url: null,
        fne_api_key: null,
        fne_environment: 'sandbox',
        fne_point_of_sale: 'Abidjan-Yopougon',
        fne_establishment: 'IVOPACK CI',
        fne_commercial_message: 'Merci pour votre confiance — IVOPACK CI',
        fne_footer: 'IVOPACK CI — Emballages & Bouteilles PET',
        updated_at: nowIso(1),
      },
    ],
    commercials: [
      { id: comm1, user_id: ADMIN_ID, auth_user_id: COMM1_USER_ID, name: 'Kouadio Yao', email: 'commercial@ivopack.ci', phone: '+225 07 08 12 34 56', zone: 'Abidjan Nord (Cocody / Plateau)', created_at: nowIso(50) },
      { id: comm2, user_id: ADMIN_ID, auth_user_id: null, name: 'Ahoua Bamba', email: 'ahoua@ivopack.ci', phone: '+225 05 44 21 89 10', zone: 'Abidjan Sud (Marcory / Koumassi / Treichville)', created_at: nowIso(40) },
    ],
    livreurs: [
      { id: liv1, user_id: ADMIN_ID, auth_user_id: LIVREUR1_USER_ID, name: 'Koné Moussa', phone: '+225 07 55 11 22 33', whatsapp: '2250755112233', vehicle: 'Camion Kia Bongo — AA 4521 CI', zone: 'Abidjan Nord', active: true, created_at: nowIso(35) },
      { id: liv2, user_id: ADMIN_ID, auth_user_id: null, name: 'Traoré Issa', phone: '+225 01 40 99 88 77', whatsapp: '2250140998877', vehicle: 'Fourgon Hyundai H100 — AB 7890 CI', zone: 'Abidjan Sud', active: true, created_at: nowIso(25) },
    ],
    livreur_locations: [
      { id: uid(), livreur_id: liv1, latitude: 5.3599, longitude: -4.0083, updated_at: nowIso(0) },
      { id: uid(), livreur_id: liv2, latitude: 5.3012, longitude: -3.9845, updated_at: nowIso(0) },
    ],
    clients: [
      { id: cli1, user_id: ADMIN_ID, name: 'Eau Minérale Céleste SA', email: 'achats@celeste.ci', phone: '+225 27 22 44 10 20', company: 'Céleste SA', address: 'Boulevard Latrille, II Plateaux', commune: 'Cocody', country: 'Côte d\'Ivoire', latitude: 5.3698, longitude: -3.9912, products_sold: 'Bouteilles PET 500ml & 1.5L', whatsapp: '2250701020304', notes: 'Livraison hebdomadaire le mardi matin', status: 'active', commercial_id: comm1, photo_url: null, created_at: nowIso(30), updated_at: nowIso(2) },
      { id: cli2, user_id: ADMIN_ID, name: 'Jus Tropical d\'Abidjan', email: 'contact@justropical.ci', phone: '+225 07 09 33 44 55', company: 'JTA SARL', address: 'Rue des Jardins, Zone 4C', commune: 'Marcory', country: 'Côte d\'Ivoire', latitude: 5.2915, longitude: -3.9756, products_sold: 'Bouteilles 330ml & 500ml', whatsapp: '2250709334455', notes: 'Préfère paiement par virement', status: 'active', commercial_id: comm2, photo_url: null, created_at: nowIso(22), updated_at: nowIso(3) },
      { id: cli3, user_id: ADMIN_ID, name: 'Huilerie Moderne de Yopougon', email: 'appro@hmy.ci', phone: '+225 05 06 77 88 99', company: 'HMY', address: 'Zone Industrielle, Rue des Artisans', commune: 'Yopougon', country: 'Côte d\'Ivoire', latitude: 5.3453, longitude: -4.0852, products_sold: 'Bidons 5L & Bouchons', whatsapp: '2250506778899', notes: 'Gros volume mensuel', status: 'active', commercial_id: comm1, photo_url: null, created_at: nowIso(18), updated_at: nowIso(1) },
      { id: cli4, user_id: ADMIN_ID, name: 'Distribution Koumassi Express', email: 'dke@gmail.com', phone: '+225 01 22 33 44 55', company: 'DKE', address: 'Grand Carrefour Koumassi', commune: 'Koumassi', country: 'Côte d\'Ivoire', latitude: 5.2967, longitude: -3.9498, products_sold: 'Packs Bouteilles 1.5L', whatsapp: '2250122334455', notes: 'Devis en cours de validation', status: 'prospect', commercial_id: comm2, photo_url: null, created_at: nowIso(10), updated_at: nowIso(4) },
      { id: cli5, user_id: ADMIN_ID, name: 'Saveurs du Plateau', email: 'info@saveursplateau.ci', phone: '+225 27 20 21 55 00', company: 'Saveurs CI', address: 'Avenue Chardy', commune: 'Plateau', country: 'Côte d\'Ivoire', latitude: 5.3235, longitude: -4.0205, products_sold: 'Flacons 250ml & 500ml', whatsapp: '2250744556677', notes: 'Client fidèle depuis 2024', status: 'active', commercial_id: comm1, photo_url: null, created_at: nowIso(7), updated_at: nowIso(1) },
      { id: cli6, user_id: ADMIN_ID, name: 'Cosmétiques Ébène', email: 'achats@ebene-ci.com', phone: '+225 07 88 12 00 44', company: 'Ébène SARL', address: 'Avenue 16, Treichville', commune: 'Treichville', country: 'Côte d\'Ivoire', latitude: 5.3021, longitude: -4.0061, products_sold: 'Flacons PET', whatsapp: '2250788120044', notes: 'À relancer ce mois', status: 'inactive', commercial_id: comm2, photo_url: null, created_at: nowIso(45), updated_at: nowIso(15) },
    ],
    product_categories: [
      { id: uid(), user_id: null, key: 'produit_fini', label: 'Produit fini', color: 'text-blue-700', bg: 'bg-blue-50', dot: 'bg-blue-500', sort_order: 1, is_system: true, created_at: nowIso(60) },
      { id: uid(), user_id: null, key: 'matiere_premiere', label: 'Matière première', color: 'text-amber-700', bg: 'bg-amber-50', dot: 'bg-amber-500', sort_order: 2, is_system: true, created_at: nowIso(60) },
      { id: uid(), user_id: null, key: 'emballage', label: 'Emballage', color: 'text-emerald-700', bg: 'bg-emerald-50', dot: 'bg-emerald-500', sort_order: 3, is_system: true, created_at: nowIso(60) },
      { id: uid(), user_id: null, key: 'piece_rechange', label: 'Pièce de rechange', color: 'text-purple-700', bg: 'bg-purple-50', dot: 'bg-purple-500', sort_order: 4, is_system: true, created_at: nowIso(60) },
    ],
    products: [
      { id: prod1, user_id: ADMIN_ID, name: 'Bouteille PET Standard', volume: '500 ml', price: 45, unit_cost: 28, category: 'produit_fini', stock_threshold: 5000, bottles_per_pack: 100, preform_product_id: prod4, packaging_label: 'Pack', units_per_packaging: 100, created_at: nowIso(50) },
      { id: prod2, user_id: ADMIN_ID, name: 'Bouteille PET Familiale', volume: '1.5 L', price: 75, unit_cost: 48, category: 'produit_fini', stock_threshold: 3000, bottles_per_pack: 50, preform_product_id: prod4, packaging_label: 'Pack', units_per_packaging: 50, created_at: nowIso(50) },
      { id: prod3, user_id: ADMIN_ID, name: 'Bidon PET Alimentaire', volume: '5 L', price: 220, unit_cost: 145, category: 'produit_fini', stock_threshold: 1000, bottles_per_pack: 20, preform_product_id: null, packaging_label: 'Pack', units_per_packaging: 20, created_at: nowIso(45) },
      { id: prod4, user_id: ADMIN_ID, name: 'Préforme PET 28mm', volume: '18 g', price: 20, unit_cost: 16, category: 'matiere_premiere', stock_threshold: 15000, bottles_per_pack: null, preform_product_id: null, packaging_label: 'Carton', units_per_packaging: 1000, created_at: nowIso(50) },
      { id: prod5, user_id: ADMIN_ID, name: 'Bouchon PEHD 28mm', volume: '28 mm', price: 8, unit_cost: 5, category: 'emballage', stock_threshold: 20000, bottles_per_pack: null, preform_product_id: null, packaging_label: 'Sac', units_per_packaging: 5000, created_at: nowIso(50) },
      { id: prod6, user_id: ADMIN_ID, name: 'Joint haute pression soufflage', volume: 'Kit', price: 15000, unit_cost: 12000, category: 'piece_rechange', stock_threshold: 5, bottles_per_pack: null, preform_product_id: null, packaging_label: 'Unité', units_per_packaging: 1, created_at: nowIso(40) },
    ],
    product_bom: [
      { id: uid(), product_id: prod1, component_product_id: prod4, quantity_per_unit: 1, bom_type: 'production', created_at: nowIso(40) },
      { id: uid(), product_id: prod1, component_product_id: prod5, quantity_per_unit: 1, bom_type: 'packaging', created_at: nowIso(40) },
    ],
    stock: [
      { id: uid(), user_id: ADMIN_ID, product_id: prod1, quantity: 24500, updated_at: nowIso(1) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod2, quantity: 14200, updated_at: nowIso(1) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod3, quantity: 3600, updated_at: nowIso(1) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod4, quantity: 48000, updated_at: nowIso(1) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod5, quantity: 65000, updated_at: nowIso(1) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod6, quantity: 12, updated_at: nowIso(1) },
    ],
    stock_movements: [
      { id: uid(), user_id: ADMIN_ID, product_id: prod1, type: 'entry', quantity: 15000, reason: 'Production OF-2026-001', slip_id: null, entry_slip_id: eslip1, production_order_id: po1, production_report_id: pr1, created_at: nowIso(4) },
      { id: uid(), user_id: ADMIN_ID, product_id: prod1, type: 'exit', quantity: 10000, reason: 'Livraison CMD-2026-001', slip_id: slip1, entry_slip_id: null, production_order_id: null, production_report_id: null, created_at: nowIso(2) },
    ],
    orders: [
      { id: ord1, user_id: ADMIN_ID, reference: 'CMD-2026-001', client_id: cli1, commercial_id: comm1, livreur_id: liv1, status: 'delivered', total: 2700000, notes: 'Livraison effectuée et signée', delivery_date: nowIso(2).slice(0, 10), created_at: nowIso(3), updated_at: nowIso(2) },
      { id: ord2, user_id: ADMIN_ID, reference: 'CMD-2026-002', client_id: cli2, commercial_id: comm2, livreur_id: liv2, status: 'delivering', total: 1425000, notes: 'En cours de livraison Zone 4C', delivery_date: nowIso(0).slice(0, 10), created_at: nowIso(2), updated_at: nowIso(0) },
      { id: ord3, user_id: ADMIN_ID, reference: 'CMD-2026-003', client_id: cli3, commercial_id: comm1, livreur_id: liv1, status: 'confirmed', total: 2200000, notes: 'Préparation 10 000 bidons 5L', delivery_date: nowIso(-1).slice(0, 10), created_at: nowIso(1), updated_at: nowIso(1) },
      { id: ord4, user_id: ADMIN_ID, reference: 'CMD-2026-004', client_id: cli5, commercial_id: comm1, livreur_id: null, status: 'pending', total: 675000, notes: 'Nouvelle commande à confirmer', delivery_date: null, created_at: nowIso(0), updated_at: nowIso(0) },
    ],
    order_items: [
      { id: uid(), order_id: ord1, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity: 30000, unit_price: 45, subtotal: 1350000 },
      { id: uid(), order_id: ord1, product_id: prod2, product_name: 'Bouteille PET Familiale', volume: '1.5 L', quantity: 18000, unit_price: 75, subtotal: 1350000 },
      { id: uid(), order_id: ord2, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity: 15000, unit_price: 45, subtotal: 675000 },
      { id: uid(), order_id: ord2, product_id: prod2, product_name: 'Bouteille PET Familiale', volume: '1.5 L', quantity: 10000, unit_price: 75, subtotal: 750000 },
      { id: uid(), order_id: ord3, product_id: prod3, product_name: 'Bidon PET Alimentaire', volume: '5 L', quantity: 10000, unit_price: 220, subtotal: 2200000 },
      { id: uid(), order_id: ord4, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity: 15000, unit_price: 45, subtotal: 675000 },
    ],
    delivery_slips: [
      { id: slip1, user_id: ADMIN_ID, reference: 'BS-2026-001', order_id: ord1, recipient: 'Eau Minérale Céleste SA', motif: 'Livraison commande CMD-2026-001', notes: 'Contrôlé OK', validated: true, validated_at: nowIso(2), validated_by: ADMIN_ID, created_at: nowIso(2) },
    ],
    delivery_slip_items: [
      { id: uid(), slip_id: slip1, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity: 30000 },
    ],
    entry_slips: [
      { id: eslip1, user_id: ADMIN_ID, reference: 'BE-2026-001', source: 'Atelier Soufflage Ligne 1', motif: 'Entrée production OF-2026-001', notes: 'Lot conforme', validated: true, validated_at: nowIso(4), validated_by: ADMIN_ID, created_at: nowIso(4) },
    ],
    entry_slip_items: [
      { id: uid(), slip_id: eslip1, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity: 15000 },
    ],
    production_orders: [
      { id: po1, user_id: ADMIN_ID, reference: 'OF-2026-001', title: 'Soufflage Bouteilles 500ml — Lot Céleste', quantity_planned: 30000, quantity_produced: 30000, status: 'completed', planned_start: nowIso(6).slice(0, 10), planned_end: nowIso(4).slice(0, 10), notes: 'Lot terminé sans incident', created_at: nowIso(7), updated_at: nowIso(4) },
      { id: po2, user_id: ADMIN_ID, reference: 'OF-2026-002', title: 'Production Bidons 5L — Lot HMY', quantity_planned: 10000, quantity_produced: 4200, status: 'in_progress', planned_start: nowIso(1).slice(0, 10), planned_end: nowIso(-2).slice(0, 10), notes: 'En cours sur Souffleuse S2', created_at: nowIso(2), updated_at: nowIso(0) },
    ],
    production_order_products: [
      { id: uid(), order_id: po1, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity_planned: 30000, packs_ordered: 300, created_at: nowIso(7) },
      { id: uid(), order_id: po2, product_id: prod3, product_name: 'Bidon PET Alimentaire', volume: '5 L', quantity_planned: 10000, packs_ordered: 500, created_at: nowIso(2) },
    ],
    production_order_materials: [
      { id: uid(), order_id: po1, product_id: prod4, material_name: 'Préforme PET 28mm', quantity_needed: 30500, unit: 'unités', created_at: nowIso(7) },
    ],
    production_reports: [
      { id: pr1, user_id: ADMIN_ID, order_id: po1, quantity_produced: 30000, quantity_rejected: 180, notes: 'Bonne cadence sur 8h', stock_entry_status: 'validated', entry_slip_id: eslip1, materials_consumed: true, started_at: nowIso(5), ended_at: nowIso(4), total_material_cost: 488000, labor_cost: 65000, electricity_cost: 42000, water_cost: 8500, reported_at: nowIso(4), created_at: nowIso(4) },
    ],
    production_report_products: [
      { id: uid(), report_id: pr1, product_id: prod1, product_name: 'Bouteille PET Standard', volume: '500 ml', quantity_produced: 30000, quantity_rejected: 180, packs_produced: 300, remaining_bottles: 0, created_at: nowIso(4) },
    ],
    production_report_materials: [],
    production_report_labor_lines: [],
    production_report_electricity_lines: [],
    production_report_water_lines: [],
    production_stops: [],
    stop_types: [
      { id: uid(), user_id: ADMIN_ID, name: 'Panne mécanique', category: 'panne', color: '#ef4444', created_at: nowIso(30) },
      { id: uid(), user_id: ADMIN_ID, name: 'Changement de moule', category: 'changement', color: '#f59e0b', created_at: nowIso(30) },
      { id: uid(), user_id: ADMIN_ID, name: 'Coupure électrique CIE', category: 'organisationnel', color: '#6366f1', created_at: nowIso(30) },
    ],
    electricity_period_settings: [
      { id: uid(), user_id: ADMIN_ID, periode: 'Heures pleines', heure_debut: '07:30', heure_fin: '19:30', prix_kwh: 95, created_at: nowIso(30) },
      { id: uid(), user_id: ADMIN_ID, periode: 'Heures de pointe', heure_debut: '19:30', heure_fin: '23:00', prix_kwh: 135, created_at: nowIso(30) },
      { id: uid(), user_id: ADMIN_ID, periode: 'Heures creuses', heure_debut: '23:00', heure_fin: '07:30', prix_kwh: 72, created_at: nowIso(30) },
    ],
    material_requests: [],
    equipment: [
      { id: eq1, user_id: ADMIN_ID, name: 'Souffleuse Automatique S1', code: 'EQ-SOUF-01', category: 'Soufflage', location: 'Atelier A — Ligne 1', status: 'operational', last_maintenance: nowIso(12).slice(0, 10), next_maintenance: nowIso(-18).slice(0, 10), notes: 'Cadence 4000 btl/h', created_at: nowIso(60) },
      { id: eq2, user_id: ADMIN_ID, name: 'Compresseur Haute Pression 40 bar', code: 'EQ-COMP-01', category: 'Air comprimé', location: 'Local Technique', status: 'maintenance', last_maintenance: nowIso(30).slice(0, 10), next_maintenance: nowIso(0).slice(0, 10), notes: 'Remplacement filtres et joints prévu', created_at: nowIso(60) },
    ],
    maintenance_orders: [
      { id: uid(), user_id: ADMIN_ID, equipment_id: eq2, reference: 'OM-2026-001', title: 'Révision préventive compresseur 40 bar', type: 'preventive', priority: 'high', status: 'in_progress', description: 'Changement joints et vidange huile synthétique', scheduled_date: nowIso(0).slice(0, 10), completed_at: null, created_at: nowIso(2) },
    ],
    maintenance_parts_used: [],
    cash_registers: [
      { id: reg1, user_id: ADMIN_ID, name: 'Caisse Principale Siège', opening_balance: 1500000, closing_balance: null, status: 'open', opened_at: nowIso(10), closed_at: null, created_at: nowIso(10) },
    ],
    cash_transactions: [
      { id: uid(), register_id: reg1, user_id: ADMIN_ID, type: 'income', category: 'Vente clients', amount: 2700000, payment_method: 'bank_transfer', description: 'Règlement facture CMD-2026-001 — Céleste SA', reference: 'ENC-2026-001', linked_order_id: ord1, linked_delivery_slip_id: slip1, linked_production_report_id: null, created_at: nowIso(2) },
      { id: uid(), register_id: reg1, user_id: ADMIN_ID, type: 'expense', category: 'Carburant & Logistique', amount: 125000, payment_method: 'cash', description: 'Plein gasoil tournées Abidjan Nord & Sud', reference: 'DEC-2026-001', linked_order_id: null, linked_delivery_slip_id: null, linked_production_report_id: null, created_at: nowIso(1) },
    ],
    accounting_accounts: [
      { id: uid(), user_id: ADMIN_ID, code: '571', name: 'Caisse Siège', type: 'asset', parent_code: '57', created_at: nowIso(60) },
      { id: uid(), user_id: ADMIN_ID, code: '701', name: 'Ventes de produits finis', type: 'revenue', parent_code: '70', created_at: nowIso(60) },
      { id: uid(), user_id: ADMIN_ID, code: '605', name: 'Autres achats & carburant', type: 'expense', parent_code: '60', created_at: nowIso(60) },
    ],
    accounting_entries: [],
    spending_intentions: [
      { id: uid(), user_id: ADMIN_ID, service: 'maintenance', title: 'Achat kit joints & filtres compresseur', category: 'Maintenance', amount: 185000, payment_method: 'cash', description: 'Nécessaire pour la révision trimestrielle du compresseur 40 bar', status: 'pending', validated_by: null, validated_at: null, rejection_reason: null, linked_cash_transaction_id: null, created_at: nowIso(1), updated_at: nowIso(1) },
    ],
    vehicles: [
      { id: veh1, user_id: ADMIN_ID, registration: 'AA 4521 CI', brand: 'Kia', model: 'Bongo K2700', year: 2022, fuel_type: 'diesel', current_mileage: 48200, status: 'active', driver_name: 'Koné Moussa', insurance_expiry: nowIso(-120).slice(0, 10), technical_visit_expiry: nowIso(-90).slice(0, 10), notes: 'Camion livraison principal', created_at: nowIso(60) },
      { id: veh2, user_id: ADMIN_ID, registration: 'AB 7890 CI', brand: 'Hyundai', model: 'H100', year: 2023, fuel_type: 'diesel', current_mileage: 26500, status: 'active', driver_name: 'Traoré Issa', insurance_expiry: nowIso(-180).slice(0, 10), technical_visit_expiry: nowIso(-140).slice(0, 10), notes: 'Fourgon livraison Zone Sud', created_at: nowIso(45) },
    ],
    vehicle_maintenance: [
      { id: uid(), user_id: ADMIN_ID, vehicle_id: veh1, type: 'Vidange & filtres', description: 'Vidange 45 000 km + filtre à gasoil', cost: 85000, mileage: 45100, maintenance_date: nowIso(15).slice(0, 10), next_maintenance_date: nowIso(-75).slice(0, 10), created_at: nowIso(15) },
    ],
    discount_coupons: [
      { id: coup1, user_id: ADMIN_ID, code: 'IVOPACK10', label: 'Remise Fidélité 10%', percentage: 10, valid_from: nowIso(10).slice(0, 10), valid_until: nowIso(-60).slice(0, 10), max_uses: 50, used_count: 1, notes: 'Réservé aux clients gros volumes', active: true, created_at: nowIso(10), updated_at: nowIso(10) },
    ],
    discount_coupon_assignments: [
      { id: uid(), coupon_id: coup1, client_id: cli1, assigned_by: ADMIN_ID, assigned_at: nowIso(5), used_at: null, order_id: null },
    ],
    fne_invoices: [],
    push_subscriptions: [],
  };
}

let dbCache: TableStore | null = null;

function getDb(): TableStore {
  if (dbCache) return dbCache;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(STORAGE_KEY) : null;
    if (raw) {
      dbCache = JSON.parse(raw);
      return dbCache!;
    }
  } catch {
    // ignore storage errors
  }
  dbCache = createInitialDb();
  persistDb();
  return dbCache;
}

function persistDb() {
  if (!dbCache) return;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(dbCache));
    }
  } catch {
    // ignore quota errors
  }
}

function getTable(name: string): Row[] {
  const db = getDb();
  if (!db[name]) db[name] = [];
  return db[name];
}

// Foreign-key relation map for hydrating PostgREST-style nested selects
const BELONGS_TO: Record<string, Record<string, { table: string; fk: string }>> = {
  clients: { commercials: { table: 'commercials', fk: 'commercial_id' } },
  stock: { products: { table: 'products', fk: 'product_id' } },
  stock_movements: { products: { table: 'products', fk: 'product_id' } },
  orders: {
    clients: { table: 'clients', fk: 'client_id' },
    commercials: { table: 'commercials', fk: 'commercial_id' },
    livreurs: { table: 'livreurs', fk: 'livreur_id' },
  },
  order_items: {
    products: { table: 'products', fk: 'product_id' },
    orders: { table: 'orders', fk: 'order_id' },
  },
  delivery_slips: {
    orders: { table: 'orders', fk: 'order_id' },
  },
  delivery_slip_items: {
    products: { table: 'products', fk: 'product_id' },
  },
  entry_slip_items: {
    products: { table: 'products', fk: 'product_id' },
  },
  production_order_products: {
    products: { table: 'products', fk: 'product_id' },
  },
  production_order_materials: {
    products: { table: 'products', fk: 'product_id' },
  },
  production_reports: {
    production_orders: { table: 'production_orders', fk: 'order_id' },
  },
  production_report_products: {
    products: { table: 'products', fk: 'product_id' },
  },
  production_report_materials: {
    products: { table: 'products', fk: 'product_id' },
  },
  maintenance_orders: {
    equipment: { table: 'equipment', fk: 'equipment_id' },
  },
  maintenance_parts_used: {
    products: { table: 'products', fk: 'product_id' },
  },
  cash_transactions: {
    cash_registers: { table: 'cash_registers', fk: 'register_id' },
  },
  vehicle_maintenance: {
    vehicles: { table: 'vehicles', fk: 'vehicle_id' },
  },
  discount_coupon_assignments: {
    clients: { table: 'clients', fk: 'client_id' },
    discount_coupons: { table: 'discount_coupons', fk: 'coupon_id' },
  },
  product_bom: {
    products: { table: 'products', fk: 'component_product_id' },
    component: { table: 'products', fk: 'component_product_id' },
  },
  material_requests: {
    products: { table: 'products', fk: 'product_id' },
    production_orders: { table: 'production_orders', fk: 'production_order_id' },
  },
};

const HAS_MANY: Record<string, Record<string, { table: string; fk: string }>> = {
  orders: {
    order_items: { table: 'order_items', fk: 'order_id' },
    delivery_slips: { table: 'delivery_slips', fk: 'order_id' },
  },
  delivery_slips: {
    delivery_slip_items: { table: 'delivery_slip_items', fk: 'slip_id' },
  },
  entry_slips: {
    entry_slip_items: { table: 'entry_slip_items', fk: 'slip_id' },
  },
  production_orders: {
    production_order_products: { table: 'production_order_products', fk: 'order_id' },
    production_order_materials: { table: 'production_order_materials', fk: 'order_id' },
    production_reports: { table: 'production_reports', fk: 'order_id' },
  },
  production_reports: {
    production_report_products: { table: 'production_report_products', fk: 'report_id' },
    production_report_materials: { table: 'production_report_materials', fk: 'report_id' },
    production_report_labor_lines: { table: 'production_report_labor_lines', fk: 'report_id' },
    production_report_electricity_lines: { table: 'production_report_electricity_lines', fk: 'report_id' },
    production_report_water_lines: { table: 'production_report_water_lines', fk: 'report_id' },
    production_stops: { table: 'production_stops', fk: 'report_id' },
  },
  maintenance_orders: {
    maintenance_parts_used: { table: 'maintenance_parts_used', fk: 'maintenance_order_id' },
  },
  discount_coupons: {
    discount_coupon_assignments: { table: 'discount_coupon_assignments', fk: 'coupon_id' },
  },
};

function parseNestedSelects(selectStr: string): Array<{ alias: string; target: string; inner: string }> {
  const results: Array<{ alias: string; target: string; inner: string }> = [];
  let i = 0;
  while (i < selectStr.length) {
    // Match optional alias:table!hint(inner) or table(inner)
    const rest = selectStr.slice(i);
    const match = rest.match(/^\s*(?:([a-zA-Z0-9_]+)\s*:\s*)?([a-zA-Z0-9_]+)(?:![a-zA-Z0-9_]+)?\s*\(/);
    if (match) {
      const alias = match[1] || match[2];
      const target = match[2];
      const openIdx = i + match[0].length - 1;
      let depth = 1;
      let j = openIdx + 1;
      while (j < selectStr.length && depth > 0) {
        if (selectStr[j] === '(') depth++;
        else if (selectStr[j] === ')') depth--;
        j++;
      }
      const inner = selectStr.slice(openIdx + 1, j - 1);
      results.push({ alias, target, inner });
      i = j;
      while (i < selectStr.length && (selectStr[i] === ',' || selectStr[i] === ' ')) i++;
    } else {
      const nextComma = selectStr.indexOf(',', i);
      if (nextComma === -1) break;
      i = nextComma + 1;
    }
  }
  return results;
}

function hydrateRow(tableName: string, row: Row, selectStr?: string): Row {
  const copy: Row = { ...row };
  if (!selectStr || !selectStr.includes('(')) return copy;

  const nested = parseNestedSelects(selectStr);
  for (const { alias, target, inner } of nested) {
    const belongs = BELONGS_TO[tableName]?.[alias] || BELONGS_TO[tableName]?.[target];
    if (belongs) {
      const fkVal = copy[belongs.fk];
      const found = fkVal ? getTable(belongs.table).find((r) => r.id === fkVal) : null;
      copy[alias] = found ? hydrateRow(belongs.table, found, inner) : null;
      continue;
    }
    const hasMany = HAS_MANY[tableName]?.[alias] || HAS_MANY[tableName]?.[target];
    if (hasMany) {
      const children = getTable(hasMany.table).filter((r) => r[hasMany.fk] === copy.id);
      copy[alias] = children.map((c) => hydrateRow(hasMany.table, c, inner));
      continue;
    }
    // Generic fallback: look for `<singular>_id` on current row or `<table>_id` on child table
    const singularFk = `${target.replace(/s$/, '')}_id`;
    if (singularFk in copy) {
      const found = copy[singularFk] ? getTable(target).find((r) => r.id === copy[singularFk]) : null;
      copy[alias] = found ? hydrateRow(target, found, inner) : null;
    } else {
      copy[alias] = [];
    }
  }
  return copy;
}

// Auth state & listeners
type AuthListener = (event: string, session: any) => void;
const authListeners = new Set<AuthListener>();

function buildSession(user: { id: string; email: string }) {
  return {
    access_token: 'mock-access-token',
    refresh_token: 'mock-refresh-token',
    token_type: 'bearer',
    expires_in: 86400,
    user: {
      id: user.id,
      email: user.email,
      aud: 'authenticated',
      role: 'authenticated',
      app_metadata: {},
      user_metadata: {},
      created_at: nowIso(30),
    },
  };
}

function loadSession(): any | null {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(SESSION_KEY) : null;
    if (raw) return JSON.parse(raw);
  } catch {
    // ignore
  }
  return null;
}

function saveSession(session: any | null) {
  try {
    if (typeof localStorage !== 'undefined') {
      if (session) localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      else localStorage.removeItem(SESSION_KEY);
    }
  } catch {
    // ignore
  }
}

let currentSession: any | null = loadSession();

function notifyAuth(event: string, session: any | null) {
  currentSession = session;
  saveSession(session);
  authListeners.forEach((cb) => {
    try {
      cb(event, session);
    } catch {
      // ignore listener errors
    }
  });
}

type FilterFn = (row: Row) => boolean;

class MockQueryBuilder {
  private tableName: string;
  private action: 'select' | 'insert' | 'update' | 'upsert' | 'delete' = 'select';
  private selectCols = '*';
  private selectOpts: { count?: string; head?: boolean } = {};
  private payload: any = null;
  private upsertOnConflict?: string;
  private filters: FilterFn[] = [];
  private orders: Array<{ col: string; ascending: boolean }> = [];
  private limitCount?: number;
  private rangeBounds?: [number, number];
  private singleMode: 'none' | 'single' | 'maybeSingle' = 'none';

  constructor(tableName: string) {
    this.tableName = tableName;
  }

  select(columns = '*', options?: { count?: string; head?: boolean }) {
    if (this.action === 'select') {
      this.selectCols = columns;
      this.selectOpts = options || {};
    } else {
      this.selectCols = columns;
    }
    return this;
  }

  insert(rows: Row | Row[]) {
    this.action = 'insert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    return this;
  }

  update(patch: Row) {
    this.action = 'update';
    this.payload = patch;
    return this;
  }

  upsert(rows: Row | Row[], options?: { onConflict?: string }) {
    this.action = 'upsert';
    this.payload = Array.isArray(rows) ? rows : [rows];
    this.upsertOnConflict = options?.onConflict;
    return this;
  }

  delete() {
    this.action = 'delete';
    return this;
  }

  eq(col: string, val: any) {
    this.filters.push((r) => r[col] === val);
    return this;
  }

  neq(col: string, val: any) {
    this.filters.push((r) => r[col] !== val);
    return this;
  }

  gt(col: string, val: any) {
    this.filters.push((r) => r[col] != null && r[col] > val);
    return this;
  }

  gte(col: string, val: any) {
    this.filters.push((r) => r[col] != null && r[col] >= val);
    return this;
  }

  lt(col: string, val: any) {
    this.filters.push((r) => r[col] != null && r[col] < val);
    return this;
  }

  lte(col: string, val: any) {
    this.filters.push((r) => r[col] != null && r[col] <= val);
    return this;
  }

  in(col: string, vals: any[]) {
    this.filters.push((r) => vals.includes(r[col]));
    return this;
  }

  is(col: string, val: any) {
    this.filters.push((r) => (val === null ? r[col] == null : r[col] === val));
    return this;
  }

  ilike(col: string, pattern: string) {
    const regex = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i');
    this.filters.push((r) => typeof r[col] === 'string' && regex.test(r[col]));
    return this;
  }

  like(col: string, pattern: string) {
    const regex = new RegExp('^' + pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$');
    this.filters.push((r) => typeof r[col] === 'string' && regex.test(r[col]));
    return this;
  }

  not(col: string, op: string, val: any) {
    if (op === 'is' && val === null) {
      this.filters.push((r) => r[col] != null);
    } else if (op === 'eq') {
      this.filters.push((r) => r[col] !== val);
    } else if (op === 'in') {
      const list = Array.isArray(val) ? val : String(val).replace(/[()]/g, '').split(',');
      this.filters.push((r) => !list.includes(String(r[col])));
    }
    return this;
  }

  or(expr: string) {
    const parts = expr.split(',').map((p) => p.trim()).filter(Boolean);
    this.filters.push((r) =>
      parts.some((part) => {
        const m = part.match(/^([a-zA-Z0-9_]+)\.(eq|neq|ilike|is)\.(.+)$/);
        if (!m) return true;
        const [, col, op, rawVal] = m;
        if (op === 'eq') return String(r[col] ?? '') === rawVal;
        if (op === 'neq') return String(r[col] ?? '') !== rawVal;
        if (op === 'is') return rawVal === 'null' ? r[col] == null : String(r[col]) === rawVal;
        if (op === 'ilike') {
          const regex = new RegExp('^' + rawVal.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*') + '$', 'i');
          return typeof r[col] === 'string' && regex.test(r[col]);
        }
        return true;
      })
    );
    return this;
  }

  filter(col: string, op: string, val: any) {
    if (op === 'eq') return this.eq(col, val);
    if (op === 'neq') return this.neq(col, val);
    return this;
  }

  order(col: string, opts?: { ascending?: boolean }) {
    this.orders.push({ col, ascending: opts?.ascending !== false });
    return this;
  }

  limit(n: number) {
    this.limitCount = n;
    return this;
  }

  range(from: number, to: number) {
    this.rangeBounds = [from, to];
    return this;
  }

  single() {
    this.singleMode = 'single';
    return this;
  }

  maybeSingle() {
    this.singleMode = 'maybeSingle';
    return this;
  }

  private async execute(): Promise<{ data: any; error: any; count?: number | null }> {
    const table = getTable(this.tableName);
    const activeUserId = currentSession?.user?.id || ADMIN_ID;
    const matchAll = (r: Row) => this.filters.every((fn) => fn(r));

    if (this.action === 'insert') {
      const inserted = (this.payload as Row[]).map((item) => {
        const now = nowIso();
        const row: Row = {
          id: item.id || uid(),
          user_id: item.user_id ?? activeUserId,
          created_at: item.created_at || now,
          updated_at: item.updated_at || now,
          ...item,
        };
        table.push(row);
        return hydrateRow(this.tableName, row, this.selectCols);
      });
      persistDb();
      return this.formatResult(inserted);
    }

    if (this.action === 'upsert') {
      const conflictCols = (this.upsertOnConflict || 'id').split(',').map((s) => s.trim());
      const out: Row[] = [];
      for (const item of this.payload as Row[]) {
        const idx = table.findIndex((existing) =>
          conflictCols.every((c) => item[c] !== undefined && existing[c] === item[c])
        );
        const now = nowIso();
        if (idx >= 0) {
          table[idx] = { ...table[idx], ...item, updated_at: now };
          out.push(hydrateRow(this.tableName, table[idx], this.selectCols));
        } else {
          const row: Row = {
            id: item.id || uid(),
            user_id: item.user_id ?? activeUserId,
            created_at: item.created_at || now,
            updated_at: item.updated_at || now,
            ...item,
          };
          table.push(row);
          out.push(hydrateRow(this.tableName, row, this.selectCols));
        }
      }
      persistDb();
      return this.formatResult(out);
    }

    if (this.action === 'update') {
      const updated: Row[] = [];
      const now = nowIso();
      for (let i = 0; i < table.length; i++) {
        if (matchAll(table[i])) {
          table[i] = { ...table[i], ...this.payload, updated_at: now };
          updated.push(hydrateRow(this.tableName, table[i], this.selectCols));
        }
      }
      persistDb();
      return this.formatResult(updated);
    }

    if (this.action === 'delete') {
      const removed: Row[] = [];
      for (let i = table.length - 1; i >= 0; i--) {
        if (matchAll(table[i])) {
          removed.push(table[i]);
          table.splice(i, 1);
        }
      }
      persistDb();
      return this.formatResult(removed);
    }

    // SELECT
    let rows = table.filter(matchAll).map((r) => hydrateRow(this.tableName, r, this.selectCols));
    const totalCount = rows.length;

    if (this.orders.length > 0) {
      rows = [...rows].sort((a, b) => {
        for (const { col, ascending } of this.orders) {
          const av = a[col];
          const bv = b[col];
          if (av === bv) continue;
          if (av == null) return ascending ? 1 : -1;
          if (bv == null) return ascending ? -1 : 1;
          const cmp = av < bv ? -1 : 1;
          return ascending ? cmp : -cmp;
        }
        return 0;
      });
    }

    if (this.rangeBounds) {
      const [from, to] = this.rangeBounds;
      rows = rows.slice(from, to + 1);
    } else if (this.limitCount !== undefined) {
      rows = rows.slice(0, this.limitCount);
    }

    if (this.selectOpts.head) {
      return { data: null, error: null, count: totalCount };
    }

    const res = this.formatResult(rows);
    if (this.selectOpts.count === 'exact') {
      res.count = totalCount;
    }
    return res;
  }

  private formatResult(rows: Row[]): { data: any; error: any; count?: number | null } {
    if (this.singleMode === 'single') {
      if (rows.length === 0) return { data: null, error: { message: 'Row not found' } };
      return { data: rows[0], error: null };
    }
    if (this.singleMode === 'maybeSingle') {
      return { data: rows[0] ?? null, error: null };
    }
    return { data: rows, error: null };
  }

  then<TResult1 = any, TResult2 = never>(
    onfulfilled?: ((value: { data: any; error: any; count?: number | null }) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
  ): Promise<TResult1 | TResult2> {
    return this.execute().then(onfulfilled, onrejected);
  }
}

export function createMockSupabaseClient(): any {
  return {
    from(tableName: string) {
      return new MockQueryBuilder(tableName);
    },
    async rpc(fnName: string, params?: Record<string, any>) {
      if (fnName === 'get_client_counts') {
        const clients = getTable('clients');
        return {
          data: {
            total: clients.length,
            active: clients.filter((c) => c.status === 'active').length,
            prospect: clients.filter((c) => c.status === 'prospect').length,
            inactive: clients.filter((c) => c.status === 'inactive').length,
            with_gps: clients.filter((c) => c.latitude != null && c.longitude != null).length,
          },
          error: null,
        };
      }
      if (fnName === 'set_client_gps' && params) {
        const clients = getTable('clients');
        const c = clients.find((x) => x.id === params.p_client_id);
        if (c) {
          c.latitude = params.p_latitude;
          c.longitude = params.p_longitude;
          c.updated_at = nowIso();
          persistDb();
        }
        return { data: true, error: null };
      }
      if (fnName === 'validate_delivery_slip' && params) {
        const slips = getTable('delivery_slips');
        const slip = slips.find((s) => s.id === (params.p_slip_id || params.slip_id));
        if (!slip) return { data: null, error: { message: 'Bon de sortie introuvable' } };
        if (slip.validated) return { data: { already_validated: true }, error: null };
        const items = getTable('delivery_slip_items').filter((it) => it.slip_id === slip.id);
        const stockRows = getTable('stock');
        const movements = getTable('stock_movements');
        for (const it of items) {
          if (!it.product_id) continue;
          const st = stockRows.find((s) => s.product_id === it.product_id);
          if (st) {
            st.quantity = Math.max(0, Number(st.quantity || 0) - Number(it.quantity || 0));
            st.updated_at = nowIso();
          }
          movements.push({
            id: uid(),
            user_id: currentSession?.user?.id || ADMIN_ID,
            product_id: it.product_id,
            type: 'exit',
            quantity: it.quantity,
            reason: `Validation ${slip.reference}`,
            slip_id: slip.id,
            entry_slip_id: null,
            production_order_id: null,
            production_report_id: null,
            created_at: nowIso(),
          });
        }
        slip.validated = true;
        slip.validated_at = nowIso();
        slip.validated_by = currentSession?.user?.id || ADMIN_ID;
        persistDb();
        return { data: { success: true }, error: null };
      }
      if (fnName === 'validate_entry_slip' && params) {
        const slips = getTable('entry_slips');
        const slip = slips.find((s) => s.id === (params.p_slip_id || params.slip_id));
        if (!slip) return { data: null, error: { message: 'Bon d\'entrée introuvable' } };
        if (slip.validated) return { data: { already_validated: true }, error: null };
        const items = getTable('entry_slip_items').filter((it) => it.slip_id === slip.id);
        const stockRows = getTable('stock');
        const movements = getTable('stock_movements');
        for (const it of items) {
          if (!it.product_id) continue;
          let st = stockRows.find((s) => s.product_id === it.product_id);
          if (!st) {
            st = { id: uid(), user_id: ADMIN_ID, product_id: it.product_id, quantity: 0, updated_at: nowIso() };
            stockRows.push(st);
          }
          st.quantity = Number(st.quantity || 0) + Number(it.quantity || 0);
          st.updated_at = nowIso();
          movements.push({
            id: uid(),
            user_id: currentSession?.user?.id || ADMIN_ID,
            product_id: it.product_id,
            type: 'entry',
            quantity: it.quantity,
            reason: `Validation ${slip.reference}`,
            slip_id: null,
            entry_slip_id: slip.id,
            production_order_id: null,
            production_report_id: null,
            created_at: nowIso(),
          });
        }
        slip.validated = true;
        slip.validated_at = nowIso();
        slip.validated_by = currentSession?.user?.id || ADMIN_ID;
        persistDb();
        return { data: { success: true }, error: null };
      }
      return { data: null, error: null };
    },
    auth: {
      async getSession() {
        return { data: { session: currentSession }, error: null };
      },
      async getUser() {
        return { data: { user: currentSession?.user ?? null }, error: null };
      },
      onAuthStateChange(callback: AuthListener) {
        authListeners.add(callback);
        return {
          data: {
            subscription: {
              unsubscribe: () => {
                authListeners.delete(callback);
              },
            },
          },
        };
      },
      async signInWithPassword({ email }: { email: string; password: string }) {
        const normalized = email.trim().toLowerCase();
        const profiles = getTable('user_profiles');
        let profile = profiles.find((p) => String(p.email).toLowerCase() === normalized);
        if (!profile) {
          profile = {
            id: uid(),
            email: normalized,
            full_name: normalized.split('@')[0],
            role: 'admin',
            created_at: nowIso(),
          };
          profiles.push(profile);
          persistDb();
        }
        const session = buildSession({ id: profile.id, email: profile.email });
        notifyAuth('SIGNED_IN', session);
        return { data: { user: session.user, session }, error: null };
      },
      async signUp({ email }: { email: string; password: string }) {
        const normalized = email.trim().toLowerCase();
        const profiles = getTable('user_profiles');
        let profile = profiles.find((p) => String(p.email).toLowerCase() === normalized);
        if (!profile) {
          profile = {
            id: uid(),
            email: normalized,
            full_name: normalized.split('@')[0],
            role: 'admin',
            created_at: nowIso(),
          };
          profiles.push(profile);
          persistDb();
        }
        return { data: { user: { id: profile.id, email: profile.email }, session: null }, error: null };
      },
      async signOut() {
        notifyAuth('SIGNED_OUT', null);
        return { error: null };
      },
    },
    channel(_name: string) {
      const ch = {
        on: () => ch,
        subscribe: () => ch,
        unsubscribe: async () => 'ok',
      };
      return ch;
    },
    removeChannel() {
      return Promise.resolve('ok');
    },
    storage: {
      from(bucket: string) {
        return {
          async upload(path: string, file: Blob | File) {
            try {
              const url = URL.createObjectURL(file);
              if (typeof localStorage !== 'undefined') {
                localStorage.setItem(`ivopack_blob_${bucket}_${path}`, url);
              }
            } catch {
              // ignore
            }
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            const cached = typeof localStorage !== 'undefined' ? localStorage.getItem(`ivopack_blob_${bucket}_${path}`) : null;
            return { data: { publicUrl: cached || '' } };
          },
          async remove() {
            return { data: [], error: null };
          },
        };
      },
    },
  };
}
