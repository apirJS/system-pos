BEGIN;

CREATE OR REPLACE FUNCTION public.complete_pos_sale(sale jsonb, lines jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE sale_id uuid := (sale->>'id')::uuid;
        existing_status text;
        subtotal numeric;
        valid_lines boolean;
        prices_match boolean;
        discount numeric;
        received numeric;
BEGIN
    IF public.get_current_user_role() NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(sale_id::text));
    SELECT status INTO existing_status FROM transactions WHERE id = sale_id;
    IF existing_status IN ('Done', 'Voided') THEN RETURN sale_id; END IF;

    -- Read all catalog prices from the same statement snapshot. The receipt
    -- keeps its original unit prices only when each one matches the catalog.
    SELECT round(sum(s.harga_jual * l.quantity)),
           bool_and(l.service_id IS NOT NULL AND l.barber_id IS NOT NULL
                    AND l.quantity IS NOT NULL AND l.quantity > 0
                    AND l.price_at_sale IS NOT NULL AND l.price_at_sale >= 0),
           bool_and(s.id IS NOT NULL AND l.price_at_sale = s.harga_jual)
    INTO subtotal, valid_lines, prices_match
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, price_at_sale numeric, quantity integer, barber_id uuid)
    LEFT JOIN services s ON s.id = l.service_id;
    IF valid_lines IS NOT TRUE THEN
        RAISE EXCEPTION 'Invalid checkout lines';
    END IF;
    IF prices_match IS NOT TRUE THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Harga layanan tidak cocok dengan katalog.';
    END IF;

    discount := least(subtotal, greatest(0, round(coalesce((sale->>'discount_amount')::numeric, 0))));
    received := CASE WHEN sale->>'payment_method' = 'Cash' THEN (sale->>'cash_received')::numeric END;
    IF sale->>'payment_method' = 'Cash' AND (received IS NULL OR received < subtotal - discount) THEN
        RAISE EXCEPTION 'Insufficient cash received';
    END IF;

    INSERT INTO transactions (id, session_id, customer_id, customer_name, customer_phone, processed_by,
        shift_id, appointment_id, walk_in_id, discount_id, discount_amount, payment_method, cash_received,
        offline_sender, offline_media, status, total_amount, created_at, synchronized_at)
    VALUES (sale_id, (sale->>'session_id')::uuid, (sale->>'customer_id')::uuid, sale->>'customer_name', sale->>'customer_phone',
        (sale->>'processed_by')::uuid, (sale->>'shift_id')::uuid, (sale->>'appointment_id')::uuid, (sale->>'walk_in_id')::uuid,
        (sale->>'discount_id')::uuid, discount, sale->>'payment_method', received, sale->>'offline_sender', sale->>'offline_media',
        'Draft', subtotal - discount, (sale->>'created_at')::timestamptz, now())
    ON CONFLICT (id) DO NOTHING;

    IF existing_status = 'Draft' THEN DELETE FROM transaction_items WHERE transaction_id = sale_id; END IF;
    INSERT INTO transaction_items(transaction_id, service_id, price_at_sale, quantity, barber_id, commission_rate, service_name, barber_name)
    SELECT sale_id, l.service_id, l.price_at_sale, l.quantity, l.barber_id, l.commission_rate, l.service_name, l.barber_name
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, price_at_sale numeric, quantity integer, barber_id uuid,
        commission_rate numeric, service_name text, barber_name text);

    UPDATE transactions SET status = 'Done', synchronized_at = now() WHERE id = sale_id;
    UPDATE appointments SET status = 'Done' WHERE id = (sale->>'appointment_id')::uuid;
    UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
    RETURN sale_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
