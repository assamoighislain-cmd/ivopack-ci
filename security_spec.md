# IVOPACK CRM — Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Default-Deny Safety Net**: Every path not explicitly matched is denied (`allow read, write: if false;`).
2. **Verified Email Requirement**: Every write requires `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Admin/Privileged Role**: On `/users/{userId}` creation, a non-bootstrapped user may only register with `role == 'viewer'` and `uid == request.auth.uid`. Only a verified admin (`isAdmin()`) may promote roles or list all user profiles.
4. **PII Isolation**: User profiles (`/users/{userId}`) are readable only by `isOwner(userId)` or `isAdmin()`. Client and staff PII collections are restricted to verified admins or explicitly assigned ERP staff roles.
5. **Strict Keys & Size Limits**: Every document write passes through a dedicated `isValid<Entity>(data)` validator checking `hasAll`, `hasOnly`, data types, numeric bounds, array size bounds (`<= 30`), and string `.size()` caps.
6. **Temporal & Ownership Integrity**: Every `create` enforces `incoming().ownerId == request.auth.uid`, `incoming().createdAt == request.time`, and `incoming().updatedAt == request.time`. Every `update` enforces `incoming().ownerId == existing().ownerId`, `incoming().createdAt == existing().createdAt`, and `incoming().updatedAt == request.time`.
7. **Terminal State Locking**: Completed/delivered/cancelled orders, certified/cancelled FNE invoices, and approved/rejected spending intentions cannot be modified by non-admins once in terminal state (`isAdmin()` override allowed for corrections).
8. **Path Variable Hardening**: Every single-document operation (`get`, `create`, `update`, `delete`) enforces `isValidId(docId)`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Privilege Escalation**: Non-admin creates `/users/{uid}` with `{ role: "admin" }` -> `PERMISSION_DENIED`.
2. **Unverified Admin Email Spoof**: User with `email: "assamoighislain@gmail.com"` and `email_verified: false` tries to read `/clients` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection**: Admin creates `/products/{id}` with extra field `isVerified: true` -> `PERMISSION_DENIED`.
4. **Owner Spoofing**: Commercial creates `/orders/{id}` with `ownerId: "someone_else"` -> `PERMISSION_DENIED`.
5. **Backdated Timestamp**: User creates `/clients/{id}` with client timestamp instead of `serverTimestamp()` -> `PERMISSION_DENIED`.
6. **Oversized ID Poisoning**: User writes to `/products/<200-char-id>` or `/products/bad$id` -> `PERMISSION_DENIED`.
7. **Unbounded Array Injection**: User creates `/orders/{id}` with 35 line items (`items.size() > 30`) -> `PERMISSION_DENIED`.
8. **PII Cross-User Read**: Viewer reads `/users/otherUserId` -> `PERMISSION_DENIED`.
9. **Terminal State Mutation**: Non-admin updates an `approved` spending intention back to `pending` -> `PERMISSION_DENIED`.
10. **Value Poisoning on Update**: Livreur updates `/orders/{id}` setting `status: 12345` or 5000-char string -> `PERMISSION_DENIED`.
11. **Immutable Owner Tampering**: User updates `/spending_intentions/{id}` changing `ownerId` -> `PERMISSION_DENIED`.
12. **Role-Bypass Cash Mutation**: Viewer or Livreur attempts to write to `/cash_transactions/{id}` -> `PERMISSION_DENIED`.
