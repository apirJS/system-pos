-- Run against the migrated local Docker demo database. All fixtures roll back.
\set ON_ERROR_STOP on
BEGIN;

DO $$
DECLARE
    retail_id uuid := gen_random_uuid();
    discarded_id uuid := gen_random_uuid();
    sale_id uuid := gen_random_uuid();
    rejected_id uuid := gen_random_uuid();
    cashier_id uuid := (SELECT id FROM public.users WHERE username = 'kasir');
    owner_id uuid := (SELECT id FROM public.users WHERE username = 'owner');
    cashier_claims text := (SELECT jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text
                            FROM public.users WHERE username = 'cashier_terminal');
    owner_claims text := (SELECT jsonb_build_object('sub', id, 'user_metadata', jsonb_build_object('role', role))::text
                          FROM public.users WHERE username = 'owner_terminal');
    service public.services%ROWTYPE;
    barber_id uuid := (SELECT id FROM public.barbers WHERE is_active LIMIT 1);
    sale jsonb := jsonb_build_object(
        'id', sale_id, 'session_id', gen_random_uuid(), 'processed_by', cashier_id,
        'payment_method', 'QRIS', 'created_at', now()
    );
    product_line jsonb := jsonb_build_object('product_id', retail_id, 'quantity', 2, 'price_at_sale', 50000);
    sale_lines jsonb;
BEGIN
    SELECT * INTO STRICT service FROM public.services WHERE is_active ORDER BY id LIMIT 1;
    sale_lines := jsonb_build_array(product_line, jsonb_build_object(
        'service_id', service.id, 'barber_id', barber_id, 'quantity', 1,
        'price_at_sale', service.harga_jual, 'commission_rate', 0
    ));
    IF cashier_claims IS NULL OR owner_claims IS NULL OR cashier_id IS NULL OR owner_id IS NULL OR barber_id IS NULL THEN
        RAISE EXCEPTION 'Local demo fixtures required';
    END IF;

    SET LOCAL ROLE authenticated;
    PERFORM set_config('request.jwt.claims', owner_claims, true);
    INSERT INTO public.products(id, name, sku, category, sell_price, stock)
    VALUES (retail_id, 'Produk uji', 'TEST-RETAIL-A', 'Uji', 50000, 4),
           (discarded_id, 'Produk untuk dihapus', 'TEST-RETAIL-B', 'Uji', 10000, 0);
    UPDATE public.products SET name = 'Pomade uji' WHERE id = retail_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Owner could not edit a product'; END IF;
    DELETE FROM public.products WHERE id = discarded_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Owner could not delete an unused product'; END IF;
    PERFORM public.set_owner_void_pin('736194', owner_id);

    PERFORM set_config('request.jwt.claims', cashier_claims, true);
    IF NOT EXISTS (SELECT 1 FROM public.products WHERE id = retail_id AND name = 'Pomade uji') THEN
        RAISE EXCEPTION 'Cashier could not read the product';
    END IF;
    BEGIN
        INSERT INTO public.products(name, sku, category, sell_price)
        VALUES ('Produk kasir', 'TEST-RETAIL-C', 'Uji', 10000);
        RAISE EXCEPTION 'Cashier was allowed to create a product';
    EXCEPTION WHEN insufficient_privilege THEN
        NULL;
    END;
    UPDATE public.products SET stock = 20 WHERE id = retail_id;
    IF FOUND THEN RAISE EXCEPTION 'Cashier was allowed to edit stock directly'; END IF;
    DELETE FROM public.products WHERE id = retail_id;
    IF FOUND THEN RAISE EXCEPTION 'Cashier was allowed to delete a product'; END IF;

    IF public.complete_pos_sale(sale, sale_lines) IS DISTINCT FROM sale_id THEN
        RAISE EXCEPTION 'Mixed receipt did not finish checkout';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.transactions WHERE id = sale_id AND total_amount = round(100000 + service.harga_jual))
       OR NOT EXISTS (SELECT 1 FROM public.transaction_items i WHERE i.transaction_id = sale_id AND i.product_id = retail_id
                       AND i.product_name = 'Pomade uji' AND i.barber_id IS NULL AND i.commission_rate = 0)
       OR (SELECT stock FROM public.products WHERE id = retail_id) IS DISTINCT FROM 2 THEN
        RAISE EXCEPTION 'Mixed receipt or stock is incorrect';
    END IF;

    PERFORM public.complete_pos_sale(sale, sale_lines);
    IF (SELECT stock FROM public.products WHERE id = retail_id) IS DISTINCT FROM 2 THEN
        RAISE EXCEPTION 'Replaying a sale reduced stock twice';
    END IF;
    BEGIN
        PERFORM public.complete_pos_sale(sale || jsonb_build_object('id', rejected_id),
            jsonb_build_array(product_line, product_line));
        RAISE EXCEPTION 'Checkout allowed more units than available';
    EXCEPTION WHEN SQLSTATE 'PT409' THEN
        IF EXISTS (SELECT 1 FROM public.transactions WHERE id = rejected_id)
           OR (SELECT stock FROM public.products WHERE id = retail_id) IS DISTINCT FROM 2 THEN
            RAISE EXCEPTION 'Rejected checkout changed data';
        END IF;
    END;

    IF public.void_pos_sale(sale_id, 'Uji pengembalian stok', '736194') IS DISTINCT FROM 'OK' THEN
        RAISE EXCEPTION 'The approved void failed';
    END IF;
    IF (SELECT stock FROM public.products WHERE id = retail_id) IS DISTINCT FROM 4 THEN
        RAISE EXCEPTION 'Voiding a sale did not restore stock';
    END IF;
    PERFORM public.void_pos_sale(sale_id, 'Uji pengulangan', '736194');
    IF (SELECT stock FROM public.products WHERE id = retail_id) IS DISTINCT FROM 4 THEN
        RAISE EXCEPTION 'Replaying a void restored stock twice';
    END IF;

    PERFORM set_config('request.jwt.claims', owner_claims, true);
    UPDATE public.products SET archived_at = now() WHERE id = retail_id;
    IF NOT FOUND THEN RAISE EXCEPTION 'Owner could not remove product from the catalog'; END IF;
    PERFORM set_config('request.jwt.claims', cashier_claims, true);
    IF EXISTS (SELECT 1 FROM public.products WHERE id = retail_id)
       OR NOT EXISTS (SELECT 1 FROM public.transaction_items WHERE transaction_id = sale_id AND product_name = 'Pomade uji') THEN
        RAISE EXCEPTION 'Archived product visibility or receipt history is incorrect';
    END IF;
    RAISE NOTICE 'Retail checks passed: owner CRUD, cashier permissions, mixed sale, stock rejection, replay, PIN void, and archived history.';
END;
$$;

ROLLBACK;
