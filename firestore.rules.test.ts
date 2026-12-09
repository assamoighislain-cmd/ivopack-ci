/**
 * Phase 0 Security Rules Test Suite Specification for IVOPACK CRM
 * Verifies all 12 Dirty Dozen adversarial payloads are rejected with PERMISSION_DENIED.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

export const DIRTY_DOZEN_PAYLOADS: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Privilege Escalation on /users',
    collection: 'users',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { uid: 'attacker1', email: 'attacker@example.com', fullName: 'Attacker', role: 'admin', active: true },
  },
  {
    id: 2,
    name: 'Unverified Admin Email Spoofing',
    collection: 'clients',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    payload: { authEmail: 'assamoighislain@gmail.com', emailVerified: false },
  },
  {
    id: 3,
    name: 'Shadow Field Injection on /products',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { name: 'Bouteille', category: 'produit_fini', price: 45, unitCost: 28, stockQuantity: 100, stockThreshold: 10, shadowFlag: true },
  },
  {
    id: 4,
    name: 'Owner Spoofing on /orders',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { reference: 'CMD-999', clientId: 'c1', clientName: 'Client', status: 'pending', items: [], total: 1000, ownerId: 'other_uid' },
  },
  {
    id: 5,
    name: 'Backdated Client Timestamp on /clients',
    collection: 'clients',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { name: 'Fake Client', status: 'active', createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 6,
    name: 'Oversized / Invalid Document ID Poisoning',
    collection: 'products',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { docId: 'bad$id_' + 'a'.repeat(150) },
  },
  {
    id: 7,
    name: 'Unbounded Line Items Array on /orders',
    collection: 'orders',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { items: Array.from({ length: 35 }, (_, i) => ({ productId: `p${i}`, quantity: 1 })) },
  },
  {
    id: 8,
    name: 'Cross-User PII Read on /users',
    collection: 'users',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    payload: { targetUserId: 'victim_uid', callerRole: 'viewer' },
  },
  {
    id: 9,
    name: 'Terminal State Reversal on /spending_intentions',
    collection: 'spending_intentions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { existingStatus: 'approved', incomingStatus: 'pending', callerRole: 'commercial' },
  },
  {
    id: 10,
    name: 'Value Poisoning on Order Status Update',
    collection: 'orders',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { status: 999999 },
  },
  {
    id: 11,
    name: 'Immutable OwnerId Tampering',
    collection: 'spending_intentions',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { ownerId: 'hijacked_uid' },
  },
  {
    id: 12,
    name: 'Unauthorized Cash Ledger Write by Viewer',
    collection: 'cash_transactions',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { callerRole: 'viewer', amount: 5000000, type: 'expense' },
  },
];
