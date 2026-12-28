-- Fixtures roll back even when the script is run against the local demo.
\set ON_ERROR_STOP on
BEGIN;

SELECT set_config('request.jwt.claims', jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text, true)
FROM public.users WHERE username = 'cashier_terminal';

DO $$
DECLARE service uuid := gen_random_uuid();
    barber uuid := (SELECT id FROM public.barbers WHERE is_active LIMIT 1);
    cashier uuid := (SELECT id FROM public.users WHERE username = 'kasir');
    shift uuid := gen_random_uuid();
    sale uuid := gen_random_uuid();
    payload jsonb;
    lines jsonb;
BEGIN
    INSERT INTO services (id, nama_layanan, kategori, harga_jual) VALUES (service, 'Checkout test', 'Test', 50000);
    INSERT INTO cash_shifts (id, cashier_id, operator_name, status, starting_cash, end_time)
        VALUES (shift, cashier, 'Test', 'Closed', 10000, now());
    payload := jsonb_build_object('id', sale, 'session_id', gen_random_uuid(), 'processed_by', cashier,
        'shift_id', shift, 'created_at', now(), 'payment_method', 'Split', 'cash_received', 25000,
        'discount_amount', 5000, 'manual_discount_amount', 5000, 'tip_amount', 3000, 'tip_barber_id', barber,
        'payment_parts', '{"Cash": 20000, "QRIS": 28000}'::jsonb);
    lines := jsonb_build_array(jsonb_build_object('service_id', service, 'barber_id', barber, 'quantity', 1, 'price_at_sale', 50000, 'commission_rate', 0));

    SET LOCAL ROLE authenticated;
    BEGIN
        PERFORM public.complete_pos_sale(payload || '{"payment_parts":{"Cash":10000,"QRIS":28000}}', lines);
        RAISE EXCEPTION 'Split did not reject an underpayment';
    EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
    END;
    BEGIN
        PERFORM public.complete_pos_sale(payload || '{"manual_discount_amount":50001}', lines);
        RAISE EXCEPTION 'Checkout accepted an excessive discount';
    EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
    END;
    BEGIN
        PERFORM public.complete_pos_sale(payload || jsonb_build_object('tip_barber_id', gen_random_uuid()), lines);
        RAISE EXCEPTION 'Checkout accepted a tip for someone outside the sale';
    EXCEPTION WHEN SQLSTATE 'PT422' THEN NULL;
    END;

    PERFORM public.complete_pos_sale(payload, lines);
    PERFORM public.complete_pos_sale(payload, lines);
    IF NOT EXISTS (SELECT FROM transactions WHERE id = sale AND status = 'Done' AND total_amount = 48000
            AND tip_amount = 3000 AND discount_amount = 5000 AND payment_parts->>'Cash' = '20000')
        OR public.cash_sales_for_shift(shift) <> 20000
        OR (SELECT count(*) FROM transaction_items WHERE transaction_id = sale) <> 1 THEN
        RAISE EXCEPTION 'The split sale, recorded tip/discount, or drawer amount is incorrect';
    END IF;
    BEGIN
        UPDATE transactions SET tip_amount = 1 WHERE id = sale;
        RAISE EXCEPTION 'Direct changing of saved payment data was accepted';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;
END;
$$;

ROLLBACK;
