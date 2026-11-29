/*
# Delete test order 94adb706 and its linked delivery slip BS-0648

This was a test order that must be removed to avoid skewing revenue.
The slip was validated (160 bottles deducted from stock), so we must:
1. Restore stock (add 160 bottles back)
2. Delete the stock movement
3. Delete delivery slip items
4. Delete the delivery slip
5. Delete order items
6. Delete the order
*/

-- 1. Restore stock (the slip deducted 160 bottles)
UPDATE stock
SET quantity = quantity + 160,
    updated_at = now()
WHERE product_id = 'c387fb11-ee45-4264-9993-33b590053707';

-- 2. Delete stock movement
DELETE FROM stock_movements
WHERE slip_id = 'ca8a592d-f9a8-439b-9604-c38836c93ec3';

-- 3. Delete delivery slip items
DELETE FROM delivery_slip_items
WHERE slip_id = 'ca8a592d-f9a8-439b-9604-c38836c93ec3';

-- 4. Delete delivery slip
DELETE FROM delivery_slips
WHERE id = 'ca8a592d-f9a8-439b-9604-c38836c93ec3';

-- 5. Delete order items
DELETE FROM order_items
WHERE order_id = '94adb706-7570-4232-9c18-f95e40922166';

-- 6. Delete order
DELETE FROM orders
WHERE id = '94adb706-7570-4232-9c18-f95e40922166';
