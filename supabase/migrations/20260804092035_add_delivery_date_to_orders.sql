/*
# Add delivery_date to orders

1. Modified Tables
- `orders`: add column `delivery_date` (date, nullable).
  This stores the customer's requested/planned delivery date for the order.

2. Security
- No RLS policy changes needed: the existing order policies already cover
  SELECT/INSERT/UPDATE/DELETE on the `orders` table, and `delivery_date` is
  a normal data column with no special privilege requirements.

3. Notes
- The column is nullable so existing orders are not affected.
- Frontend will send a date string (YYYY-MM-DD) or null.
*/

ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS delivery_date date;
