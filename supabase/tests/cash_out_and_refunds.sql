\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE owner_id uuid := (SELECT id FROM public.users WHERE username = 'owner');
    cashier_id uuid := (SELECT id FROM public.users WHERE username = 'kasir');
    owner_claims text := (SELECT jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text
        FROM public.users WHERE username = 'owner_terminal');
    cashier_claims text := (SELECT jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text
        FROM public.users WHERE username = 'cashier_terminal');
    old_shift uuid := gen_random_uuid();
    active_shift uuid := gen_random_uuid();
    sale uuid := gen_random_uuid();
    today_sale uuid := gen_random_uuid();
    expense uuid := gen_random_uuid();
    product uuid := gen_random_uuid();
    payload jsonb;
    lines jsonb;
BEGIN
    UPDATE cash_shifts cs SET status = 'Closed', end_time = now() WHERE cs.status = 'Open' AND cs.cashier_id = owner_id;
    INSERT INTO cash_shifts (id, cashier_id, operator_name, status, starting_cash, end_time)
        VALUES (old_shift, cashier_id, 'Uji lama', 'Closed', 0, now() - interval '1 day'),
               (active_shift, owner_id, 'Uji hari ini', 'Open', 100000, NULL);
    INSERT INTO products (id, name, sku, category, sell_price, stock)
        VALUES (product, 'Uji Refund', 'UJI-REFUND', 'Test', 30000, 5);
    payload := jsonb_build_object('id', sale, 'session_id', gen_random_uuid(), 'processed_by', cashier_id,
        'shift_id', old_shift, 'created_at', now() - interval '1 day', 'payment_method', 'Cash', 'cash_received', 30000);
    lines := jsonb_build_array(jsonb_build_object('product_id', product, 'quantity', 1, 'price_at_sale', 30000));

    PERFORM set_config('request.jwt.claims', cashier_claims, true);
    SET LOCAL ROLE authenticated;
    PERFORM public.complete_pos_sale(payload, lines);
    PERFORM public.complete_pos_sale(payload || jsonb_build_object('id', today_sale, 'created_at', now()), lines);
    PERFORM public.record_cash_expense(expense, active_shift, 15000, 'Perlengkapan');
    PERFORM public.record_cash_expense(expense, active_shift, 15000, 'Perlengkapan');
    IF (SELECT expected_cash FROM cash_shifts WHERE id = active_shift) <> 85000 THEN
        RAISE EXCEPTION 'Cash expense was not recorded exactly once';
    END IF;
    BEGIN
        PERFORM public.record_cash_expense(gen_random_uuid(), active_shift, 100000, 'Saldo kurang');
        RAISE EXCEPTION 'An expense greater than cash on hand was accepted';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN NULL;
    END;
    BEGIN
        PERFORM public.refund_pos_sale(sale, active_shift, 'Barang dikembalikan', '524738');
        RAISE EXCEPTION 'A cashier could refund a sale';
    EXCEPTION WHEN insufficient_privilege THEN NULL;
    END;

    PERFORM set_config('request.jwt.claims', owner_claims, true);
    PERFORM public.set_owner_void_pin('524738', owner_id);
    IF public.refund_pos_sale(today_sale, active_shift, 'Uji hari ini', '524738') = 'OK' THEN
        RAISE EXCEPTION 'Refund accepted for a sale from today';
    END IF;
    IF public.refund_pos_sale(sale, active_shift, 'Barang dikembalikan', '000000') = 'OK' THEN
        RAISE EXCEPTION 'Refund accepted a wrong PIN';
    END IF;
    IF public.refund_pos_sale(sale, active_shift, 'Barang dikembalikan', '524738') <> 'OK'
       OR public.refund_pos_sale(sale, active_shift, 'Barang dikembalikan', '524738') <> 'OK' THEN
        RAISE EXCEPTION 'Refund failed or was not safe to retry';
    END IF;
    IF (SELECT expected_cash FROM cash_shifts WHERE id = active_shift) <> 55000
        OR (SELECT expected_cash FROM cash_shifts WHERE id = old_shift) <> 60000
        OR (SELECT stock FROM products WHERE id = product) <> 4
        OR (SELECT status FROM transactions WHERE id = sale) <> 'Done'
        OR (SELECT count(*) FROM sale_refunds r WHERE r.sale_id = sale AND r.cash_amount = 30000) <> 1 THEN
        RAISE EXCEPTION 'Refund changed the old receipt/shift or did not restore stock and update current cash once';
    END IF;
    UPDATE cash_shifts SET status = 'Closed', actual_cash = 55000, expected_cash = 0, end_time = now() WHERE id = active_shift;
    IF (SELECT expected_cash FROM cash_shifts WHERE id = active_shift) <> 55000 THEN
        RAISE EXCEPTION 'Closing the shift lost the expense or refund amount';
    END IF;
END;
$$;

ROLLBACK;
