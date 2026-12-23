BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto WITH SCHEMA extensions;

ALTER TABLE public.therapists ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (commission_rate BETWEEN 0 AND 100);
ALTER TABLE public.transaction_items
    ADD COLUMN IF NOT EXISTS therapist_id uuid REFERENCES public.therapists(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS commission_rate numeric(5,2) NOT NULL DEFAULT 0 CHECK (commission_rate BETWEEN 0 AND 100),
    ADD COLUMN IF NOT EXISTS service_name text,
    ADD COLUMN IF NOT EXISTS therapist_name text;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS cash_received numeric(12,2) CHECK (cash_received >= 0);

CREATE TABLE public.walk_ins (
    id uuid PRIMARY KEY,
    customer_name text NOT NULL CHECK (length(trim(customer_name)) BETWEEN 1 AND 150),
    service_id uuid NOT NULL REFERENCES public.services(id),
    therapist_id uuid REFERENCES public.therapists(id),
    status text NOT NULL DEFAULT 'Waiting' CHECK (status IN ('Waiting', 'In Progress', 'Done', 'Cancelled')),
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK (status <> 'In Progress' OR therapist_id IS NOT NULL)
);
CREATE UNIQUE INDEX walk_in_one_active_chair ON public.walk_ins(therapist_id) WHERE status = 'In Progress';
ALTER TABLE public.walk_ins ENABLE ROW LEVEL SECURITY;
CREATE POLICY walk_in_staff ON public.walk_ins FOR ALL TO authenticated
    USING (public.get_current_user_role() IN ('Owner/Manager', 'Kasir/Front Desk'))
    WITH CHECK (public.get_current_user_role() IN ('Owner/Manager', 'Kasir/Front Desk'));
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS walk_in_id uuid UNIQUE REFERENCES public.walk_ins(id);

-- Recalculate from the recorded prices and discount, even if the live catalog changes.
CREATE OR REPLACE FUNCTION public.fn_recalculate_and_validate_transaction_total()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE subtotal numeric;
BEGIN
    IF NEW.status = 'Done' AND (TG_OP = 'INSERT' OR OLD.status <> 'Done') THEN
        SELECT sum(price_at_sale * quantity) INTO subtotal FROM public.transaction_items WHERE transaction_id = NEW.id;
        IF subtotal IS NOT NULL THEN
            NEW.discount_amount := least(round(subtotal), greatest(0, round(coalesce(NEW.discount_amount, 0))));
            NEW.total_amount := round(subtotal) - NEW.discount_amount;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

-- New POS checkout is atomic and safe to replay with the same transaction UUID.
CREATE FUNCTION public.complete_pos_sale(sale jsonb, lines jsonb)
RETURNS uuid LANGUAGE plpgsql SET search_path = public AS $$
DECLARE sale_id uuid := (sale->>'id')::uuid;
        existing_status text;
        subtotal numeric;
        discount numeric;
        received numeric;
BEGIN
    IF public.get_current_user_role() NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    PERFORM pg_advisory_xact_lock(hashtext(sale_id::text));
    SELECT status INTO existing_status FROM transactions WHERE id = sale_id;
    IF existing_status IN ('Done', 'Voided') THEN RETURN sale_id; END IF;

    SELECT round(sum(price_at_sale * quantity)) INTO subtotal
    FROM jsonb_to_recordset(lines) AS l(price_at_sale numeric, quantity integer);
    IF subtotal IS NULL OR subtotal < 0 OR EXISTS (
        SELECT 1 FROM jsonb_to_recordset(lines) AS l(price_at_sale numeric, quantity integer, therapist_id uuid)
        WHERE price_at_sale IS NULL OR price_at_sale < 0 OR quantity IS NULL OR quantity < 1 OR therapist_id IS NULL
    ) THEN RAISE EXCEPTION 'Invalid checkout lines'; END IF;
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
    INSERT INTO transaction_items(transaction_id, service_id, price_at_sale, quantity, therapist_id, commission_rate, service_name, therapist_name)
    SELECT sale_id, l.service_id, l.price_at_sale, l.quantity, l.therapist_id, l.commission_rate, l.service_name, l.therapist_name
    FROM jsonb_to_recordset(lines) AS l(service_id uuid, price_at_sale numeric, quantity integer, therapist_id uuid,
        commission_rate numeric, service_name text, therapist_name text);

    UPDATE transactions SET status = 'Done', synchronized_at = now() WHERE id = sale_id;
    UPDATE appointments SET status = 'Done' WHERE id = (sale->>'appointment_id')::uuid;
    UPDATE walk_ins SET status = 'Done' WHERE id = (sale->>'walk_in_id')::uuid;
    RETURN sale_id;
END;
$$;
REVOKE ALL ON FUNCTION public.complete_pos_sale(jsonb, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.complete_pos_sale(jsonb, jsonb) TO authenticated;

-- One shop PIN, managed by its owner. Only the server can read its hash.
CREATE TABLE public.owner_void_pin (
    id boolean PRIMARY KEY DEFAULT true CHECK (id),
    owner_id uuid NOT NULL REFERENCES public.users(id),
    pin_hash text NOT NULL,
    failed_attempts integer NOT NULL DEFAULT 0,
    locked_until timestamptz
);
ALTER TABLE public.owner_void_pin ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.owner_void_pin FROM PUBLIC, anon, authenticated;

CREATE FUNCTION public.set_owner_void_pin(pin text) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions AS $$
DECLARE owner uuid;
BEGIN
    IF public.get_current_user_role() <> 'Owner/Manager' OR pin !~ '^[0-9]{6}$' THEN
        RAISE EXCEPTION 'PIN must contain six digits and be set by an owner';
    END IF;
    SELECT id INTO owner FROM users WHERE username = (current_setting('request.jwt.claims', true)::json->'user_metadata'->>'username')
        AND role = 'Owner/Manager' AND is_active;
    IF owner IS NULL THEN RAISE EXCEPTION 'Owner profile missing'; END IF;
    INSERT INTO owner_void_pin(id, owner_id, pin_hash) VALUES (true, owner, crypt(pin, gen_salt('bf')))
    ON CONFLICT (id) DO UPDATE SET owner_id = excluded.owner_id, pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = NULL;
END;
$$;

CREATE FUNCTION public.void_pos_sale(sale_id uuid, reason text, pin text) RETURNS text LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions AS $$
DECLARE config owner_void_pin%ROWTYPE;
BEGIN
    IF public.get_current_user_role() NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN RAISE EXCEPTION 'Access denied'; END IF;
    IF length(trim(coalesce(reason,''))) = 0 THEN RETURN 'Alasan wajib diisi'; END IF;
    SELECT * INTO config FROM owner_void_pin WHERE id FOR UPDATE;
    IF NOT FOUND THEN RETURN 'Owner belum mengatur PIN void'; END IF;
    IF config.locked_until > now() THEN RETURN 'PIN terkunci. Coba lagi dalam 5 menit'; END IF;
    IF pin IS NULL OR pin !~ '^[0-9]{6}$' OR crypt(pin, config.pin_hash) <> config.pin_hash THEN
        UPDATE owner_void_pin SET failed_attempts = CASE WHEN config.failed_attempts >= 4 THEN 0 ELSE config.failed_attempts + 1 END,
            locked_until = CASE WHEN config.failed_attempts >= 4 THEN now() + interval '5 minutes' END WHERE id;
        RETURN 'PIN Owner salah';
    END IF;
    UPDATE owner_void_pin SET failed_attempts = 0, locked_until = NULL WHERE id;
    UPDATE transactions SET status = 'Voided', voided_by = config.owner_id, voided_at = now(), void_reason = trim(reason)
    WHERE id = sale_id AND status = 'Done' AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date;
    IF NOT FOUND THEN RETURN 'Transaksi tidak tersedia atau bukan transaksi hari ini'; END IF;
    RETURN 'OK';
END;
$$;
REVOKE ALL ON FUNCTION public.set_owner_void_pin(text), public.void_pos_sale(uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_owner_void_pin(text), public.void_pos_sale(uuid,text,text) TO authenticated;

CREATE FUNCTION public.enforce_void_pin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_user IN ('authenticated','anon') THEN
        IF TG_OP = 'DELETE' AND OLD.status IN ('Done','Voided') THEN RAISE EXCEPTION 'Use the approved void operation'; END IF;
        IF TG_OP <> 'DELETE' AND NEW.status = 'Voided' AND (TG_OP = 'INSERT' OR OLD.status <> 'Voided') THEN
            RAISE EXCEPTION 'Owner PIN authorization required';
        END IF;
        IF TG_OP = 'UPDATE' AND OLD.status = 'Voided' AND NEW.status <> 'Voided' THEN RAISE EXCEPTION 'A voided sale cannot be reopened'; END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER enforce_void_pin BEFORE INSERT OR UPDATE OR DELETE ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.enforce_void_pin();

NOTIFY pgrst, 'reload schema';
COMMIT;
