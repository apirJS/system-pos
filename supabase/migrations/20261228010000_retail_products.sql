BEGIN;

CREATE TABLE public.products (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    name text NOT NULL CHECK (length(trim(name)) BETWEEN 1 AND 150),
    sku text NOT NULL CHECK (length(trim(sku)) BETWEEN 1 AND 40),
    category text NOT NULL CHECK (length(trim(category)) BETWEEN 1 AND 80),
    sell_price numeric(12,2) NOT NULL CHECK (sell_price > 0 AND sell_price <> 'NaN'::numeric),
    stock integer NOT NULL DEFAULT 0 CHECK (stock >= 0),
    archived_at timestamptz,
    updated_at timestamptz NOT NULL DEFAULT clock_timestamp()
);

CREATE UNIQUE INDEX products_active_sku ON public.products (lower(trim(sku))) WHERE archived_at IS NULL;

ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.products FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.products TO authenticated;

-- The login function selects a terminal account after checking the staff member.
-- Use that server-side account identity for product permissions.
CREATE FUNCTION public.retail_terminal_role() RETURNS text
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT CASE lower(email)
        WHEN 'owner-terminal@fenina.com' THEN 'Owner/Manager'
        WHEN 'cashier-terminal@fenina.com' THEN 'Kasir/Front Desk'
    END
    FROM auth.users
    WHERE id = auth.uid();
$$;
REVOKE ALL ON FUNCTION public.retail_terminal_role() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.retail_terminal_role() TO authenticated;

CREATE POLICY products_owner ON public.products FOR ALL TO authenticated
    USING ((SELECT public.retail_terminal_role()) = 'Owner/Manager')
    WITH CHECK ((SELECT public.retail_terminal_role()) = 'Owner/Manager');

CREATE POLICY products_cashier_read ON public.products FOR SELECT TO authenticated
    USING (archived_at IS NULL AND (SELECT public.retail_terminal_role()) = 'Kasir/Front Desk');

CREATE FUNCTION public.stamp_product_update() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    NEW.updated_at := clock_timestamp();
    RETURN NEW;
END;
$$;
CREATE TRIGGER stamp_product_update BEFORE UPDATE ON public.products
    FOR EACH ROW EXECUTE FUNCTION public.stamp_product_update();

ALTER TABLE public.transaction_items
    ALTER COLUMN service_id DROP NOT NULL,
    ADD COLUMN product_id uuid REFERENCES public.products(id) ON DELETE RESTRICT,
    ADD COLUMN product_name text,
    ADD CONSTRAINT transaction_items_one_catalog_item CHECK (
        (service_id IS NOT NULL AND product_id IS NULL)
        OR (service_id IS NULL AND product_id IS NOT NULL AND barber_id IS NULL AND commission_rate = 0)
    );

CREATE INDEX transaction_items_product_id ON public.transaction_items (product_id) WHERE product_id IS NOT NULL;

-- Serialize changes to retail lines with the sale's transition out of Draft.
CREATE FUNCTION public.guard_retail_sale_items() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    sale_status text;
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.product_id IS NOT NULL THEN
        SELECT status INTO sale_status FROM public.transactions WHERE id = OLD.transaction_id FOR UPDATE;
        IF sale_status IN ('Done', 'Voided') THEN
            RAISE EXCEPTION 'Rincian produk pada nota yang sudah selesai tidak dapat diubah.';
        END IF;
    END IF;
    IF TG_OP <> 'DELETE' AND NEW.product_id IS NOT NULL THEN
        SELECT status INTO sale_status FROM public.transactions WHERE id = NEW.transaction_id FOR UPDATE;
        IF sale_status IS DISTINCT FROM 'Draft' THEN
            RAISE EXCEPTION 'Produk hanya dapat ditambahkan ke nota yang belum selesai.';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER guard_retail_sale_items BEFORE INSERT OR UPDATE OR DELETE ON public.transaction_items
    FOR EACH ROW EXECUTE FUNCTION public.guard_retail_sale_items();

-- Cashiers only change stock through a finalized sale or a PIN-approved void.
CREATE FUNCTION public.apply_retail_sale_stock() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    line record;
BEGIN
    FOR line IN
        SELECT product_id, sum(quantity) AS units, min(price_at_sale) AS min_price, max(price_at_sale) AS max_price
        FROM public.transaction_items
        WHERE transaction_id = NEW.id AND product_id IS NOT NULL
        GROUP BY product_id
        ORDER BY product_id
    LOOP
        IF NEW.status = 'Voided' THEN
            UPDATE public.products SET stock = stock + line.units WHERE id = line.product_id;
        ELSE
            UPDATE public.products SET stock = stock - line.units
            WHERE id = line.product_id AND archived_at IS NULL AND stock >= line.units
              AND sell_price = line.min_price AND sell_price = line.max_price;
            IF NOT FOUND THEN
                RAISE SQLSTATE 'PT409' USING MESSAGE = 'Stok atau harga produk berubah. Periksa kembali keranjang.';
            END IF;
        END IF;
    END LOOP;
    RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.apply_retail_sale_stock() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER apply_retail_sale_stock AFTER UPDATE OF status ON public.transactions
    FOR EACH ROW
    WHEN ((OLD.status = 'Draft' AND NEW.status = 'Done') OR (OLD.status = 'Done' AND NEW.status = 'Voided'))
    EXECUTE FUNCTION public.apply_retail_sale_stock();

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

    SELECT round(sum(coalesce(s.harga_jual, p.sell_price) * l.quantity)),
           bool_and(l.quantity IS NOT NULL AND l.quantity > 0 AND l.price_at_sale IS NOT NULL AND l.price_at_sale >= 0
                    AND ((l.service_id IS NOT NULL AND l.product_id IS NULL AND l.barber_id IS NOT NULL)
                         OR (l.service_id IS NULL AND l.product_id IS NOT NULL AND l.barber_id IS NULL))),
           bool_and(coalesce(l.price_at_sale = coalesce(s.harga_jual, p.sell_price), false))
    INTO subtotal, valid_lines, prices_match
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, product_id uuid, price_at_sale numeric, quantity integer, barber_id uuid)
    LEFT JOIN services s ON s.id = l.service_id
    LEFT JOIN products p ON p.id = l.product_id AND p.archived_at IS NULL;
    IF valid_lines IS NOT TRUE THEN
        RAISE EXCEPTION 'Invalid checkout lines';
    END IF;
    IF prices_match IS NOT TRUE THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Harga layanan atau produk tidak cocok dengan katalog.';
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
    INSERT INTO transaction_items(transaction_id, service_id, product_id, price_at_sale, quantity, barber_id,
        commission_rate, service_name, barber_name, product_name)
    SELECT sale_id, l.service_id, l.product_id, l.price_at_sale, l.quantity, l.barber_id,
        CASE WHEN l.product_id IS NOT NULL THEN 0 ELSE l.commission_rate END,
        l.service_name, l.barber_name, p.name
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, product_id uuid, price_at_sale numeric, quantity integer, barber_id uuid,
        commission_rate numeric, service_name text, barber_name text)
    LEFT JOIN products p ON p.id = l.product_id;

    UPDATE transactions SET status = 'Done', synchronized_at = now() WHERE id = sale_id;
    UPDATE appointments SET status = 'Done' WHERE id = (sale->>'appointment_id')::uuid;
    UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
    RETURN sale_id;
END;
$$;

NOTIFY pgrst, 'reload schema';
COMMIT;
