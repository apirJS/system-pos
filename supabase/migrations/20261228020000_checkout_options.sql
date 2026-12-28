BEGIN;

ALTER TABLE public.transactions DROP CONSTRAINT chk_payment_method,
    ADD CONSTRAINT chk_payment_method CHECK (payment_method IN ('Cash', 'QRIS', 'Bank Transfer', 'Split')),
    ADD COLUMN payment_parts jsonb,
    ADD COLUMN manual_discount_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (manual_discount_amount BETWEEN 0 AND discount_amount),
    ADD COLUMN tip_amount numeric(12,2) NOT NULL DEFAULT 0 CHECK (tip_amount >= 0),
    ADD COLUMN tip_barber_id uuid REFERENCES public.barbers(id) ON DELETE RESTRICT,
    ADD CONSTRAINT checkout_tip_barber_check CHECK ((tip_amount > 0) = (tip_barber_id IS NOT NULL)),
    ADD CONSTRAINT checkout_payment_parts_check CHECK ((payment_method = 'Split') = (payment_parts IS NOT NULL));

CREATE FUNCTION public.guard_checkout_options() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_user IN ('authenticated', 'anon') AND (
        (TG_OP = 'INSERT' AND (NEW.payment_parts IS NOT NULL OR NEW.manual_discount_amount <> 0 OR NEW.tip_amount <> 0))
        OR (TG_OP = 'UPDATE' AND (
            ROW(NEW.payment_parts, NEW.manual_discount_amount, NEW.tip_amount, NEW.tip_barber_id)
                IS DISTINCT FROM ROW(OLD.payment_parts, OLD.manual_discount_amount, OLD.tip_amount, OLD.tip_barber_id)
            OR ((OLD.payment_parts IS NOT NULL OR OLD.manual_discount_amount <> 0 OR OLD.tip_amount <> 0)
                AND ROW(NEW.total_amount, NEW.discount_amount, NEW.cash_received, NEW.payment_method, NEW.shift_id)
                    IS DISTINCT FROM ROW(OLD.total_amount, OLD.discount_amount, OLD.cash_received, OLD.payment_method, OLD.shift_id))
        ))
    ) THEN RAISE EXCEPTION 'Gunakan checkout POS untuk menyimpan rincian pembayaran.' USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER guard_checkout_options BEFORE INSERT OR UPDATE ON public.transactions
FOR EACH ROW EXECUTE FUNCTION public.guard_checkout_options();

CREATE OR REPLACE FUNCTION public.fn_recalculate_and_validate_transaction_total()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE subtotal numeric;
BEGIN
    IF NEW.status = 'Done' AND (TG_OP = 'INSERT' OR OLD.status <> 'Done') THEN
        SELECT sum(price_at_sale * quantity) INTO subtotal FROM transaction_items WHERE transaction_id = NEW.id;
        IF subtotal IS NOT NULL THEN
            NEW.discount_amount := least(round(subtotal), greatest(0, round(coalesce(NEW.discount_amount, 0))));
            NEW.total_amount := round(subtotal) - NEW.discount_amount + NEW.tip_amount;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.cash_sales_for_shift(shift uuid)
RETURNS numeric LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT coalesce(sum(CASE payment_method
        WHEN 'Cash' THEN total_amount WHEN 'Split' THEN (payment_parts->>'Cash')::numeric ELSE 0 END), 0)
    FROM transactions WHERE shift_id = shift AND status = 'Done';
$$;

CREATE OR REPLACE FUNCTION public.complete_pos_sale(sale jsonb, lines jsonb)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE sale_id uuid := (sale->>'id')::uuid;
        existing_status text;
        subtotal numeric;
        valid_lines boolean;
        prices_match boolean;
        discount numeric;
        received numeric;
        method text := sale->>'payment_method';
        parts jsonb := nullif(sale->'payment_parts', 'null'::jsonb);
        manual numeric := coalesce((sale->>'manual_discount_amount')::numeric, 0);
        tip numeric := coalesce((sale->>'tip_amount')::numeric, 0);
        tip_barber uuid := (sale->>'tip_barber_id')::uuid;
        discount_ref uuid := (sale->>'discount_id')::uuid;
        due numeric;
        cash_due numeric;
BEGIN
    IF coalesce(public.get_current_user_role(), '') NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(sale_id::text));
    SELECT status INTO existing_status FROM transactions WHERE id = sale_id;
    IF existing_status IN ('Done', 'Voided') THEN RETURN sale_id; END IF;

    SELECT round(sum(coalesce(s.harga_jual, p.sell_price) * l.quantity)),
           bool_and(l.quantity IS NOT NULL AND l.quantity > 0 AND l.price_at_sale IS NOT NULL AND l.price_at_sale >= 0
                    AND ((l.service_id IS NOT NULL AND l.product_id IS NULL AND l.barber_id IS NOT NULL)
                         OR (l.service_id IS NULL AND l.product_id IS NOT NULL AND l.barber_id IS NULL))),
           bool_and(coalesce(l.price_at_sale = coalesce(s.harga_jual, p.sell_price), false))
    INTO subtotal, valid_lines, prices_match
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, product_id uuid, price_at_sale numeric, quantity integer, barber_id uuid)
    LEFT JOIN services s ON s.id = l.service_id AND s.is_active
    LEFT JOIN products p ON p.id = l.product_id AND p.archived_at IS NULL;
    IF valid_lines IS NOT TRUE THEN
        RAISE EXCEPTION 'Invalid checkout lines';
    END IF;
    IF prices_match IS NOT TRUE THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Harga layanan atau produk tidak cocok dengan katalog.';
    END IF;

    IF NOT (manual BETWEEN 0 AND subtotal AND manual = round(manual)) OR
       NOT (tip BETWEEN 0 AND 9999999999.99 AND tip = round(tip, 2)) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'Nominal diskon atau tip tidak valid.';
    END IF;
    IF tip > 0 AND NOT EXISTS (
        SELECT 1 FROM jsonb_to_recordset(lines) AS l(barber_id uuid, service_id uuid)
        WHERE l.barber_id = tip_barber AND l.service_id IS NOT NULL
    ) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'Pilih kapster yang melayani nota ini untuk menerima tip.';
    END IF;
    IF tip = 0 THEN tip_barber := NULL; END IF;

    IF sale ? 'manual_discount_amount' THEN
        SELECT round(CASE WHEN d.tipe = 'percentage' THEN subtotal * d.nilai / 100 ELSE d.nilai END)
        INTO discount
        FROM customers c JOIN discounts d ON d.id = c.discount_id AND d.is_active
        WHERE c.id = (sale->>'customer_id')::uuid AND d.id = discount_ref;
        discount := least(subtotal, coalesce(discount, 0)) + manual;
        IF discount > subtotal OR discount IS DISTINCT FROM (sale->>'discount_amount')::numeric THEN
            RAISE SQLSTATE 'PT409' USING MESSAGE = 'Diskon melebihi subtotal atau diskon pelanggan berubah.';
        END IF;
    ELSE
        discount := least(subtotal, greatest(0, round(coalesce((sale->>'discount_amount')::numeric, 0))));
    END IF;
    due := subtotal - discount + tip;
    IF due > 9999999999.99 THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'Total pembayaran melebihi batas nominal.';
    END IF;

    IF method = 'Split' THEN
        IF jsonb_typeof(parts) IS DISTINCT FROM 'object' THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE = 'Isi rincian bayar campur.';
        END IF;
        IF (SELECT count(*) FROM jsonb_each(parts)) < 2 OR EXISTS (
            SELECT 1 FROM jsonb_each(parts) p WHERE p.key NOT IN ('Cash', 'QRIS', 'Bank Transfer')
                OR jsonb_typeof(p.value) <> 'number'
        ) THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE = 'Pilih minimal dua metode bayar campur.';
        END IF;
        IF EXISTS (
            SELECT 1 FROM jsonb_each_text(parts) p
            WHERE NOT (p.value::numeric > 0 AND p.value::numeric = round(p.value::numeric, 2))
        ) OR (SELECT sum(value::numeric) FROM jsonb_each_text(parts)) <> due THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE = 'Jumlah bayar campur harus sama dengan total nota.';
        END IF;
        cash_due := coalesce((parts->>'Cash')::numeric, 0);
    ELSIF method IN ('Cash', 'QRIS', 'Bank Transfer') AND parts IS NULL THEN
        cash_due := CASE WHEN method = 'Cash' THEN due ELSE 0 END;
    ELSE
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'Metode pembayaran tidak valid.';
    END IF;
    IF method = 'Cash' OR cash_due > 0 THEN
        received := (sale->>'cash_received')::numeric;
        IF NOT coalesce(received BETWEEN cash_due AND 9999999999.99 AND received = round(received, 2), false) THEN
            RAISE SQLSTATE 'PT422' USING MESSAGE = 'Uang tunai diterima tidak mencukupi atau tidak valid.';
        END IF;
    END IF;

    INSERT INTO transactions (id, session_id, customer_id, customer_name, customer_phone, processed_by,
        shift_id, appointment_id, walk_in_id, discount_id, discount_amount, payment_method, cash_received,
        offline_sender, offline_media, payment_parts, manual_discount_amount, tip_amount, tip_barber_id, status, total_amount, created_at, synchronized_at)
    VALUES (sale_id, (sale->>'session_id')::uuid, (sale->>'customer_id')::uuid, sale->>'customer_name', sale->>'customer_phone',
        (sale->>'processed_by')::uuid, (sale->>'shift_id')::uuid, (sale->>'appointment_id')::uuid, (sale->>'walk_in_id')::uuid,
        discount_ref, discount, method, received, sale->>'offline_sender', sale->>'offline_media',
        parts, manual, tip, tip_barber,
        'Draft', due, (sale->>'created_at')::timestamptz, now())
    ON CONFLICT (id) DO NOTHING;

    IF existing_status = 'Draft' THEN
        DELETE FROM transaction_items WHERE transaction_id = sale_id;
        UPDATE transactions SET discount_id = discount_ref, discount_amount = discount,
            payment_method = method, cash_received = received, payment_parts = parts,
            manual_discount_amount = manual, tip_amount = tip, tip_barber_id = tip_barber,
            offline_sender = sale->>'offline_sender', offline_media = sale->>'offline_media'
        WHERE id = sale_id;
    END IF;
    INSERT INTO transaction_items(transaction_id, service_id, product_id, price_at_sale, quantity, barber_id,
        commission_rate, service_name, barber_name, product_name)
    SELECT sale_id, l.service_id, l.product_id, l.price_at_sale, l.quantity, l.barber_id,
        CASE WHEN l.product_id IS NOT NULL THEN 0 ELSE l.commission_rate END,
        coalesce(l.service_name, s.nama_layanan), l.barber_name, p.name
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, product_id uuid, price_at_sale numeric, quantity integer, barber_id uuid,
        commission_rate numeric, service_name text, barber_name text)
    LEFT JOIN products p ON p.id = l.product_id
    LEFT JOIN services s ON s.id = l.service_id;

    UPDATE transactions SET status = 'Done', synchronized_at = now() WHERE id = sale_id;
    UPDATE appointments SET status = 'Done' WHERE id = (sale->>'appointment_id')::uuid;
    UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
    RETURN sale_id;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_pos_sale(jsonb,jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_pos_sale(jsonb,jsonb) TO authenticated, service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
