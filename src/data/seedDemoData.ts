import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';

function daysOffsetIso(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toISOString().slice(0, 10);
}

export async function seedIvopackDemoData(uid: string): Promise<void> {
  const batch = writeBatch(db);
  const meta = {
    ownerId: uid,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  // 1. Company Settings (sentinel doc)
  batch.set(doc(db, 'settings', 'company'), {
    companyName: 'IVOPACK CI',
    address: "Zone Industrielle de Yopougon, Abidjan, Côte d'Ivoire",
    phone: '+225 27 23 46 12 00',
    email: 'contact@ivopack.ci',
    monthlyRevenueTarget: 15000000,
    fneEnvironment: 'sandbox',
    fnePointOfSale: 'Abidjan-Yopougon',
    fneEstablishment: 'IVOPACK CI',
    fneCommercialMessage: 'Merci pour votre confiance — IVOPACK CI',
    fneFooter: 'IVOPACK CI — Emballages & Bouteilles PET',
    demoSeeded: true,
    ...meta,
  });

  // 2. Commercials
  batch.set(doc(db, 'commercials', 'comm_kouadio'), {
    name: 'Kouadio Yao',
    email: 'commercial@ivopack.ci',
    phone: '+225 07 08 12 34 56',
    zone: 'Abidjan Nord (Cocody / Plateau / Yopougon)',
    active: true,
    ...meta,
  });
  batch.set(doc(db, 'commercials', 'comm_ahoua'), {
    name: 'Ahoua Bamba',
    email: 'ahoua@ivopack.ci',
    phone: '+225 05 44 21 89 10',
    zone: 'Abidjan Sud (Marcory / Koumassi / Treichville)',
    active: true,
    ...meta,
  });

  // 3. Livreurs
  batch.set(doc(db, 'livreurs', 'liv_kone'), {
    name: 'Koné Moussa',
    phone: '+225 07 55 11 22 33',
    whatsapp: '2250755112233',
    vehicle: 'Camion Kia Bongo — AA 4521 CI',
    zone: 'Abidjan Nord',
    latitude: 5.3599,
    longitude: -4.0083,
    active: true,
    ...meta,
  });
  batch.set(doc(db, 'livreurs', 'liv_traore'), {
    name: 'Traoré Issa',
    phone: '+225 01 40 99 88 77',
    whatsapp: '2250140998877',
    vehicle: 'Fourgon Hyundai H100 — AB 7890 CI',
    zone: 'Abidjan Sud',
    latitude: 5.3012,
    longitude: -3.9845,
    active: true,
    ...meta,
  });

  // 4. Clients (Abidjan communes with real GPS coordinates)
  batch.set(doc(db, 'clients', 'cli_celeste'), {
    name: 'Eau Minérale Céleste SA',
    company: 'Céleste SA',
    email: 'achats@celeste.ci',
    phone: '+225 27 22 44 10 20',
    whatsapp: '2250701020304',
    address: 'Boulevard Latrille, II Plateaux',
    commune: 'Cocody',
    country: "Côte d'Ivoire",
    latitude: 5.3698,
    longitude: -3.9912,
    productsSold: 'Bouteilles PET 500ml & 1.5L',
    notes: 'Livraison hebdomadaire le mardi matin',
    status: 'active',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    ...meta,
  });
  batch.set(doc(db, 'clients', 'cli_justropical'), {
    name: "Jus Tropical d'Abidjan",
    company: 'JTA SARL',
    email: 'contact@justropical.ci',
    phone: '+225 07 09 33 44 55',
    whatsapp: '2250709334455',
    address: 'Rue des Jardins, Zone 4C',
    commune: 'Marcory',
    country: "Côte d'Ivoire",
    latitude: 5.2915,
    longitude: -3.9756,
    productsSold: 'Bouteilles 330ml & 500ml',
    notes: 'Préfère paiement par virement bancaire',
    status: 'active',
    commercialId: 'comm_ahoua',
    commercialName: 'Ahoua Bamba',
    ...meta,
  });
  batch.set(doc(db, 'clients', 'cli_hmy'), {
    name: 'Huilerie Moderne de Yopougon',
    company: 'HMY',
    email: 'appro@hmy.ci',
    phone: '+225 05 06 77 88 99',
    whatsapp: '2250506778899',
    address: 'Zone Industrielle, Rue des Artisans',
    commune: 'Yopougon',
    country: "Côte d'Ivoire",
    latitude: 5.3453,
    longitude: -4.0852,
    productsSold: 'Bidons 5L & Bouchons',
    notes: 'Gros volume mensuel — contrat annuel',
    status: 'active',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    ...meta,
  });
  batch.set(doc(db, 'clients', 'cli_dke'), {
    name: 'Distribution Koumassi Express',
    company: 'DKE',
    email: 'dke@gmail.com',
    phone: '+225 01 22 33 44 55',
    whatsapp: '2250122334455',
    address: 'Grand Carrefour Koumassi',
    commune: 'Koumassi',
    country: "Côte d'Ivoire",
    latitude: 5.2967,
    longitude: -3.9498,
    productsSold: 'Packs Bouteilles 1.5L',
    notes: 'Devis en cours de validation',
    status: 'prospect',
    commercialId: 'comm_ahoua',
    commercialName: 'Ahoua Bamba',
    ...meta,
  });
  batch.set(doc(db, 'clients', 'cli_saveurs'), {
    name: 'Saveurs du Plateau',
    company: 'Saveurs CI',
    email: 'info@saveursplateau.ci',
    phone: '+225 27 20 21 55 00',
    whatsapp: '2250744556677',
    address: 'Avenue Chardy',
    commune: 'Plateau',
    country: "Côte d'Ivoire",
    latitude: 5.3235,
    longitude: -4.0205,
    productsSold: 'Flacons 250ml & 500ml',
    notes: 'Client fidèle depuis 2024',
    status: 'active',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    ...meta,
  });
  batch.set(doc(db, 'clients', 'cli_ebene'), {
    name: 'Cosmétiques Ébène',
    company: 'Ébène SARL',
    email: 'achats@ebene-ci.com',
    phone: '+225 07 88 12 00 44',
    whatsapp: '2250788120044',
    address: 'Avenue 16, Treichville',
    commune: 'Treichville',
    country: "Côte d'Ivoire",
    latitude: 5.3021,
    longitude: -4.0061,
    productsSold: 'Flacons PET',
    notes: 'À relancer ce mois',
    status: 'inactive',
    commercialId: 'comm_ahoua',
    commercialName: 'Ahoua Bamba',
    ...meta,
  });

  // 5. Products
  batch.set(doc(db, 'products', 'prod_pet500'), {
    name: 'Bouteille PET Standard',
    volume: '500 ml',
    category: 'produit_fini',
    price: 45,
    unitCost: 28,
    stockQuantity: 24500,
    stockThreshold: 5000,
    packagingLabel: 'Pack',
    unitsPerPackaging: 100,
    bomSummary: '1 Préforme PET 28mm + 1 Bouchon PEHD 28mm',
    ...meta,
  });
  batch.set(doc(db, 'products', 'prod_pet1500'), {
    name: 'Bouteille PET Familiale',
    volume: '1.5 L',
    category: 'produit_fini',
    price: 75,
    unitCost: 48,
    stockQuantity: 14200,
    stockThreshold: 3000,
    packagingLabel: 'Pack',
    unitsPerPackaging: 50,
    bomSummary: '1 Préforme PET 32g + 1 Bouchon PEHD 28mm',
    ...meta,
  });
  batch.set(doc(db, 'products', 'prod_bidon5l'), {
    name: 'Bidon PET Alimentaire',
    volume: '5 L',
    category: 'produit_fini',
    price: 220,
    unitCost: 145,
    stockQuantity: 3600,
    stockThreshold: 4000,
    packagingLabel: 'Pack',
    unitsPerPackaging: 20,
    bomSummary: '1 Préforme 95g + 1 Poignée + 1 Bouchon 48mm',
    ...meta,
  });
  batch.set(doc(db, 'products', 'prod_preforme28'), {
    name: 'Préforme PET 28mm',
    volume: '18 g',
    category: 'matiere_premiere',
    price: 20,
    unitCost: 16,
    stockQuantity: 48000,
    stockThreshold: 15000,
    packagingLabel: 'Carton',
    unitsPerPackaging: 1000,
    bomSummary: 'Résine PET grade alimentaire',
    ...meta,
  });
  batch.set(doc(db, 'products', 'prod_bouchon28'), {
    name: 'Bouchon PEHD 28mm',
    volume: '28 mm',
    category: 'emballage',
    price: 8,
    unitCost: 5,
    stockQuantity: 65000,
    stockThreshold: 20000,
    packagingLabel: 'Sac',
    unitsPerPackaging: 5000,
    bomSummary: 'Bouchon inviolable bleu/blanc',
    ...meta,
  });
  batch.set(doc(db, 'products', 'prod_joint_hp'), {
    name: 'Joint haute pression soufflage',
    volume: 'Kit',
    category: 'piece_rechange',
    price: 15000,
    unitCost: 12000,
    stockQuantity: 4,
    stockThreshold: 5,
    packagingLabel: 'Unité',
    unitsPerPackaging: 1,
    bomSummary: 'Kit maintenance Compresseur 40 bar',
    ...meta,
  });

  // 6. Stock Movements
  batch.set(doc(db, 'stock_movements', 'mvt_001'), {
    productId: 'prod_pet500',
    productName: 'Bouteille PET Standard 500 ml',
    type: 'entry',
    quantity: 30000,
    reason: 'Production OF-2026-001 validée',
    reference: 'BE-2026-001',
    ...meta,
  });
  batch.set(doc(db, 'stock_movements', 'mvt_002'), {
    productId: 'prod_pet500',
    productName: 'Bouteille PET Standard 500 ml',
    type: 'exit',
    quantity: 60000,
    reason: 'Livraison CMD-2026-001 — Eau Minérale Céleste SA',
    reference: 'BL-2026-001',
    ...meta,
  });

  // 7. Orders
  batch.set(doc(db, 'orders', 'ord_001'), {
    reference: 'CMD-2026-001',
    clientId: 'cli_celeste',
    clientName: 'Eau Minérale Céleste SA',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    livreurId: 'liv_kone',
    livreurName: 'Koné Moussa',
    status: 'delivered',
    items: [
      { productId: 'prod_pet500', productName: 'Bouteille PET Standard', volume: '500 ml', quantity: 40000, unitPrice: 45, lineTotal: 1800000 },
      { productId: 'prod_pet1500', productName: 'Bouteille PET Familiale', volume: '1.5 L', quantity: 12000, unitPrice: 75, lineTotal: 900000 },
    ],
    subtotal: 2700000,
    discountPercent: 0,
    discountAmount: 0,
    total: 2700000,
    deliveryDate: daysOffsetIso(2),
    notes: 'Livraison effectuée et signée au dépôt Cocody',
    fneCertified: true,
    deliverySlipRef: 'BL-2026-001',
    ...meta,
  });
  batch.set(doc(db, 'orders', 'ord_002'), {
    reference: 'CMD-2026-002',
    clientId: 'cli_justropical',
    clientName: "Jus Tropical d'Abidjan",
    commercialId: 'comm_ahoua',
    commercialName: 'Ahoua Bamba',
    livreurId: 'liv_traore',
    livreurName: 'Traoré Issa',
    status: 'delivering',
    items: [
      { productId: 'prod_pet500', productName: 'Bouteille PET Standard', volume: '500 ml', quantity: 15000, unitPrice: 45, lineTotal: 675000 },
      { productId: 'prod_pet1500', productName: 'Bouteille PET Familiale', volume: '1.5 L', quantity: 10000, unitPrice: 75, lineTotal: 750000 },
    ],
    subtotal: 1425000,
    discountPercent: 0,
    discountAmount: 0,
    total: 1425000,
    deliveryDate: daysOffsetIso(0),
    notes: 'En cours de livraison Zone 4C Marcory',
    fneCertified: false,
    deliverySlipRef: 'BL-2026-002',
    ...meta,
  });
  batch.set(doc(db, 'orders', 'ord_003'), {
    reference: 'CMD-2026-003',
    clientId: 'cli_hmy',
    clientName: 'Huilerie Moderne de Yopougon',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    livreurId: 'liv_kone',
    livreurName: 'Koné Moussa',
    status: 'confirmed',
    items: [
      { productId: 'prod_bidon5l', productName: 'Bidon PET Alimentaire', volume: '5 L', quantity: 10000, unitPrice: 220, lineTotal: 2200000 },
    ],
    subtotal: 2200000,
    discountCode: 'IVOPACK10',
    discountPercent: 10,
    discountAmount: 220000,
    total: 1980000,
    deliveryDate: daysOffsetIso(-1),
    notes: 'Préparation 10 000 bidons 5L — Remise fidélité appliquée',
    fneCertified: false,
    ...meta,
  });
  batch.set(doc(db, 'orders', 'ord_004'), {
    reference: 'CMD-2026-004',
    clientId: 'cli_saveurs',
    clientName: 'Saveurs du Plateau',
    commercialId: 'comm_kouadio',
    commercialName: 'Kouadio Yao',
    livreurId: 'liv_kone',
    livreurName: 'Koné Moussa',
    status: 'preparing',
    items: [
      { productId: 'prod_pet500', productName: 'Bouteille PET Standard', volume: '500 ml', quantity: 20000, unitPrice: 45, lineTotal: 900000 },
    ],
    subtotal: 900000,
    discountPercent: 0,
    discountAmount: 0,
    total: 900000,
    deliveryDate: daysOffsetIso(-1),
    notes: 'Emballage packs de 100 unités',
    fneCertified: false,
    ...meta,
  });

  // 8. Production Orders & Stops
  batch.set(doc(db, 'production_orders', 'of_001'), {
    reference: 'OF-2026-001',
    title: 'Soufflage Bouteilles 500ml — Lot Céleste',
    productId: 'prod_pet500',
    productName: 'Bouteille PET Standard',
    volume: '500 ml',
    quantityPlanned: 30000,
    quantityProduced: 30000,
    quantityRejected: 180,
    status: 'completed',
    plannedStart: daysOffsetIso(6),
    plannedEnd: daysOffsetIso(4),
    materialCost: 488000,
    laborCost: 65000,
    electricityCost: 42000,
    waterCost: 8500,
    stockValidated: true,
    notes: 'Bonne cadence sur 8h — Souffleuse S1',
    ...meta,
  });
  batch.set(doc(db, 'production_orders', 'of_002'), {
    reference: 'OF-2026-002',
    title: 'Production Bidons 5L — Lot HMY',
    productId: 'prod_bidon5l',
    productName: 'Bidon PET Alimentaire',
    volume: '5 L',
    quantityPlanned: 10000,
    quantityProduced: 4200,
    quantityRejected: 45,
    status: 'in_progress',
    plannedStart: daysOffsetIso(1),
    plannedEnd: daysOffsetIso(-2),
    materialCost: 390000,
    laborCost: 48000,
    electricityCost: 31500,
    waterCost: 6000,
    stockValidated: false,
    notes: 'En cours sur Souffleuse Automatique S2',
    ...meta,
  });
  batch.set(doc(db, 'production_stops', 'stop_001'), {
    orderRef: 'OF-2026-002',
    stopType: 'Coupure électrique CIE',
    category: 'organisationnel',
    durationMinutes: 35,
    notes: 'Basculement groupe électrogène usine Yopougon',
    ...meta,
  });
  batch.set(doc(db, 'production_stops', 'stop_002'), {
    orderRef: 'OF-2026-001',
    stopType: 'Changement de moule',
    category: 'changement',
    durationMinutes: 45,
    notes: 'Passage moule 1.5L vers 500ml',
    ...meta,
  });

  // 9. Equipment & Maintenance
  batch.set(doc(db, 'equipment', 'eq_souf1'), {
    name: 'Souffleuse Automatique S1',
    code: 'EQ-SOUF-01',
    category: 'Soufflage',
    location: 'Atelier A — Ligne 1',
    status: 'operational',
    lastMaintenance: daysOffsetIso(12),
    nextMaintenance: daysOffsetIso(-18),
    notes: 'Cadence nominale 4 000 btl/h',
    ...meta,
  });
  batch.set(doc(db, 'equipment', 'eq_comp1'), {
    name: 'Compresseur Haute Pression 40 bar',
    code: 'EQ-COMP-01',
    category: 'Air comprimé',
    location: 'Local Technique',
    status: 'maintenance',
    lastMaintenance: daysOffsetIso(30),
    nextMaintenance: daysOffsetIso(0),
    notes: 'Remplacement filtres et joints prévu',
    ...meta,
  });
  batch.set(doc(db, 'equipment', 'eq_chiller1'), {
    name: 'Groupe Froid Chiller 60 kW',
    code: 'EQ-FROID-01',
    category: 'Refroidissement',
    location: 'Atelier A — Extérieur',
    status: 'operational',
    lastMaintenance: daysOffsetIso(20),
    nextMaintenance: daysOffsetIso(-40),
    notes: 'Température eau glacée 9°C stable',
    ...meta,
  });
  batch.set(doc(db, 'maintenance_orders', 'om_001'), {
    reference: 'OM-2026-001',
    equipmentId: 'eq_comp1',
    equipmentName: 'Compresseur Haute Pression 40 bar',
    title: 'Révision préventive compresseur 40 bar',
    type: 'preventive',
    priority: 'high',
    status: 'in_progress',
    scheduledDate: daysOffsetIso(0),
    partsUsed: '2x Kit joints haute pression + Huile synthétique',
    cost: 185000,
    description: 'Changement joints haute pression et vidange huile synthétique 4000h',
    ...meta,
  });

  // 10. FNE Invoice
  batch.set(doc(db, 'fne_invoices', 'fne_001'), {
    fneReference: 'FNE-CI-2026-000142',
    orderId: 'ord_001',
    orderReference: 'CMD-2026-001',
    clientId: 'cli_celeste',
    clientName: 'Eau Minérale Céleste SA',
    clientNcc: 'CI-ABJ-2019-B-14582',
    paymentMethod: 'Virement bancaire',
    items: [
      { productId: 'prod_pet500', productName: 'Bouteille PET Standard 500 ml', quantity: 40000, unitPrice: 45, lineTotal: 1800000 },
      { productId: 'prod_pet1500', productName: 'Bouteille PET Familiale 1.5 L', quantity: 12000, unitPrice: 75, lineTotal: 900000 },
    ],
    totalHt: 2288136,
    tvaRate: 18,
    tvaAmount: 411864,
    totalTtc: 2700000,
    status: 'certified',
    environment: 'sandbox',
    pointOfSale: 'Abidjan-Yopougon',
    verificationCode: 'DGI-FNE-8F29A-IVOPACK',
    ...meta,
  });

  // 11. Cash Register & Transactions
  batch.set(doc(db, 'cash_registers', 'caisse_siege'), {
    name: 'Caisse Principale Siège Yopougon',
    openingBalance: 1500000,
    status: 'open',
    ...meta,
  });
  batch.set(doc(db, 'cash_transactions', 'tx_001'), {
    registerId: 'caisse_siege',
    registerName: 'Caisse Principale Siège Yopougon',
    type: 'income',
    category: 'Vente clients',
    accountCode: '701',
    amount: 2700000,
    paymentMethod: 'bank_transfer',
    description: 'Règlement facture CMD-2026-001 — Eau Minérale Céleste SA',
    reference: 'ENC-2026-001',
    linkedOrderRef: 'CMD-2026-001',
    ...meta,
  });
  batch.set(doc(db, 'cash_transactions', 'tx_002'), {
    registerId: 'caisse_siege',
    registerName: 'Caisse Principale Siège Yopougon',
    type: 'expense',
    category: 'Carburant & Logistique',
    accountCode: '605',
    amount: 125000,
    paymentMethod: 'cash',
    description: 'Plein gasoil tournées Abidjan Nord & Sud',
    reference: 'DEC-2026-001',
    ...meta,
  });
  batch.set(doc(db, 'cash_transactions', 'tx_003'), {
    registerId: 'caisse_siege',
    registerName: 'Caisse Principale Siège Yopougon',
    type: 'expense',
    category: 'Électricité & Eau (CIE/SODECI)',
    accountCode: '6051',
    amount: 345000,
    paymentMethod: 'bank_transfer',
    description: 'Facture énergie atelier soufflage mois en cours',
    reference: 'DEC-2026-002',
    ...meta,
  });

  // 12. Spending Intentions
  batch.set(doc(db, 'spending_intentions', 'spend_001'), {
    service: 'Maintenance',
    title: 'Achat kit joints & filtres compresseur 40 bar',
    category: 'Maintenance',
    amount: 185000,
    paymentMethod: 'cash',
    description: 'Nécessaire pour la révision trimestrielle du compresseur haute pression',
    status: 'pending',
    requesterName: 'Atelier Technique',
    ...meta,
  });
  batch.set(doc(db, 'spending_intentions', 'spend_002'), {
    service: 'Logistique',
    title: 'Renouvellement sangles d’arrimage palettes',
    category: 'Frais généraux',
    amount: 64000,
    paymentMethod: 'mobile_money',
    description: 'Sécurisation des chargements packs 1.5L sur Kia Bongo',
    status: 'approved',
    requesterName: 'Koné Moussa',
    validatedBy: 'Direction IVOPACK',
    ...meta,
  });

  // 13. Vehicles & Fuel Logs
  batch.set(doc(db, 'vehicles', 'veh_kia'), {
    registration: 'AA 4521 CI',
    brand: 'Kia',
    model: 'Bongo K2700',
    year: 2022,
    fuelType: 'diesel',
    currentMileage: 48200,
    status: 'active',
    driverName: 'Koné Moussa',
    insuranceExpiry: daysOffsetIso(-120),
    technicalVisitExpiry: daysOffsetIso(-90),
    notes: 'Camion livraison principal Abidjan Nord',
    ...meta,
  });
  batch.set(doc(db, 'vehicles', 'veh_hyundai'), {
    registration: 'AB 7890 CI',
    brand: 'Hyundai',
    model: 'H100',
    year: 2023,
    fuelType: 'diesel',
    currentMileage: 26500,
    status: 'active',
    driverName: 'Traoré Issa',
    insuranceExpiry: daysOffsetIso(-180),
    technicalVisitExpiry: daysOffsetIso(-140),
    notes: 'Fourgon livraison Zone Sud',
    ...meta,
  });
  batch.set(doc(db, 'fuel_logs', 'fuel_001'), {
    vehicleId: 'veh_kia',
    vehicleReg: 'AA 4521 CI',
    logType: 'fuel',
    date: daysOffsetIso(3),
    liters: 68,
    amount: 48620,
    mileage: 47850,
    stationOrVendor: 'TotalEnergies Yopougon',
    description: 'Plein gasoil tournée Cocody / Plateau',
    ...meta,
  });
  batch.set(doc(db, 'fuel_logs', 'fuel_002'), {
    vehicleId: 'veh_hyundai',
    vehicleReg: 'AB 7890 CI',
    logType: 'fuel',
    date: daysOffsetIso(1),
    liters: 52,
    amount: 37180,
    mileage: 26500,
    stationOrVendor: 'Shell VGE Marcory',
    description: 'Plein gasoil tournée Zone 4C / Koumassi',
    ...meta,
  });
  batch.set(doc(db, 'fuel_logs', 'fuel_003'), {
    vehicleId: 'veh_kia',
    vehicleReg: 'AA 4521 CI',
    logType: 'maintenance',
    date: daysOffsetIso(15),
    liters: 0,
    amount: 85000,
    mileage: 45100,
    stationOrVendor: 'Garage Auto Pro Yopougon',
    description: 'Vidange 45 000 km + remplacement filtre à gasoil',
    ...meta,
  });

  // 14. Discount Coupons
  batch.set(doc(db, 'discount_coupons', 'coup_ivopack10'), {
    code: 'IVOPACK10',
    label: 'Remise Fidélité 10%',
    percentage: 10,
    validFrom: daysOffsetIso(10),
    validUntil: daysOffsetIso(-60),
    maxUses: 50,
    usedCount: 1,
    assignedClientName: 'Eau Minérale Céleste SA',
    active: true,
    notes: 'Réservé aux clients gros volumes',
    ...meta,
  });
  batch.set(doc(db, 'discount_coupons', 'coup_bienvenue5'), {
    code: 'BIENVENUE5',
    label: 'Offre Première Commande 5%',
    percentage: 5,
    validFrom: daysOffsetIso(5),
    validUntil: daysOffsetIso(-90),
    maxUses: 30,
    usedCount: 0,
    assignedClientName: 'Distribution Koumassi Express',
    active: true,
    notes: 'Valable sur les packs 500 ml et 1.5 L',
    ...meta,
  });

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'batch_seed_ivopack');
  }
}
