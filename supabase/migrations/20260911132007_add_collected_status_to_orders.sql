/*
# Add 'collected' status to orders

## What this does
Adds a new 'collected' status to the orders table. This allows livreurs
to mark an order as "collected" (picked up from warehouse) before marking
it as "delivered" (handed to client).

## Changes
- `orders` table: status CHECK constraint updated to include 'collected'
  New valid statuses: pending, confirmed, collected, delivering, delivered, cancelled

## Security
- No RLS policy changes needed. The existing `update_livreur_assigned_orders`
  policy already allows livreurs to UPDATE orders assigned to them.
- The `guard_order_delivering_status` trigger only blocks non-admins from
  setting 'delivering' — it does NOT block 'collected', so livreurs can
  set it freely.
*/