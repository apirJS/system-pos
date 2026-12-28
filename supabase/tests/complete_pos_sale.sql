-- Run against the migrated local Docker demo database. All fixtures roll back.
\set ON_ERROR_STOP on
BEGIN;

INSERT INTO public.services (id, nama_layanan, kategori, harga_jual)
VALUES ('bd05dcae-5315-4d00-a695-612d81cd70d1', 'Layanan uji harga', 'Uji POS', 50000);

SELECT set_config('request.jwt.claims', jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text, true)
FROM public.users WHERE username = 'cashier_terminal';

DO $$
DECLARE
    service_id constant uuid := 'bd05dcae-5315-4d00-a695-612d81cd70d1';
    operator_id uuid := (SELECT id FROM public.users WHERE username = 'kasir');
    barber_id uuid := (SELECT id FROM public.barbers WHERE is_active ORDER BY id LIMIT 1);
    sale_id uuid := gen_random_uuid();
    rejected_id uuid := gen_random_uuid();
    sale jsonb := jsonb_build_object(
        'id', sale_id, 'session_id', gen_random_uuid(), 'processed_by', operator_id,
        'payment_method', 'QRIS', 'created_at', now(), 'discount_amount', 5000
    );
    line jsonb := jsonb_build_object(
        'service_id', service_id, 'barber_id', barber_id, 'quantity', 2, 'price_at_sale', 50000, 'commission_rate', 0
    );
BEGIN
    IF operator_id IS NULL OR barber_id IS NULL THEN
        RAISE EXCEPTION 'Missing local cashier and barber fixtures';
    END IF;
    SET LOCAL ROLE authenticated;

    BEGIN
        PERFORM public.complete_pos_sale(
            sale || jsonb_build_object('id', rejected_id),
            jsonb_build_array(line || '{"price_at_sale":1}'::jsonb)
        );
        RAISE EXCEPTION 'A mismatched Rp1 price was accepted';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN
        IF EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = rejected_id) THEN
            RAISE EXCEPTION 'The rejected receipt was saved';
        END IF;
    END;

    IF public.complete_pos_sale(sale, jsonb_build_array(line)) IS DISTINCT FROM sale_id THEN
        RAISE EXCEPTION 'The matching catalog price did not complete checkout';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = sale_id AND t.status = 'Done' AND t.total_amount = 95000)
       OR NOT EXISTS (SELECT 1 FROM public.transaction_items i WHERE i.transaction_id = sale_id AND i.price_at_sale = 50000 AND i.quantity = 2) THEN
        RAISE EXCEPTION 'The matching catalog price did not produce the expected receipt';
    END IF;

    RESET ROLE;
    UPDATE public.services s SET harga_jual = 60000 WHERE s.id = service_id;
    SET LOCAL ROLE authenticated;

    BEGIN
        PERFORM public.complete_pos_sale(sale || jsonb_build_object('id', rejected_id), jsonb_build_array(line));
        RAISE EXCEPTION 'The previous catalog price was accepted for a new receipt';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN
        IF EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = rejected_id) THEN
            RAISE EXCEPTION 'The stale receipt was saved';
        END IF;
    END;

    IF public.complete_pos_sale(sale, jsonb_build_array(line)) IS DISTINCT FROM sale_id THEN
        RAISE EXCEPTION 'Replaying the saved receipt after a price change failed';
    END IF;
    IF (SELECT count(*) FROM public.transaction_items i WHERE i.transaction_id = sale_id AND i.price_at_sale = 50000) <> 1 THEN
        RAISE EXCEPTION 'Replaying the saved receipt after a price change altered the original';
    END IF;

    RAISE NOTICE 'Catalog-price checks passed: Rp1 rejected, normal receipt saved, stale price rejected, saved receipt replayed intact.';
END;
$$;

ROLLBACK;
