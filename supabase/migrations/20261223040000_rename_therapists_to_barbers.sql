BEGIN;

ALTER TABLE public.therapists RENAME TO barbers;
ALTER TABLE public.appointments RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.walk_ins RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.transaction_items RENAME COLUMN therapist_id TO barber_id;
ALTER TABLE public.transaction_items RENAME COLUMN therapist_name TO barber_name;

ALTER TABLE public.barbers RENAME CONSTRAINT therapists_pkey TO barbers_pkey;
ALTER TABLE public.barbers RENAME CONSTRAINT therapists_commission_rate_check TO barbers_commission_rate_check;
ALTER TABLE public.appointments RENAME CONSTRAINT appointments_therapist_id_fkey TO appointments_barber_id_fkey;
ALTER TABLE public.walk_ins RENAME CONSTRAINT walk_ins_therapist_id_fkey TO walk_ins_barber_id_fkey;
ALTER TABLE public.transaction_items RENAME CONSTRAINT transaction_items_therapist_id_fkey TO transaction_items_barber_id_fkey;
ALTER INDEX IF EXISTS public.idx_appointments_therapist_id RENAME TO idx_appointments_barber_id;

ALTER POLICY "Owner can manage therapists" ON public.barbers RENAME TO "Owner can manage barbers";
ALTER POLICY "Kasir can read therapists" ON public.barbers RENAME TO "Kasir can read barbers";

-- Constraints, indexes, and policies follow the renamed relations.
-- Replace PL/pgSQL bodies that still refer to the previous identifiers.
CREATE OR REPLACE FUNCTION public.fn_prevent_appointment_overlap()
RETURNS TRIGGER LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
    v_service_duration INT;
    v_overlap_exists BOOLEAN;
    v_barber_name VARCHAR(150);
BEGIN
    -- Get active status and duration of the selected service
    SELECT duration_minutes INTO v_service_duration
    FROM services
    WHERE id = NEW.service_id;

    IF v_service_duration IS NULL THEN
        v_service_duration := 60; -- Safe fallback
    END IF;

    -- Query barber's name for more informative exception messages
    SELECT nama INTO v_barber_name
    FROM barbers
    WHERE id = NEW.barber_id;

    -- Check if barber has any overlapping appointment
    -- Range 1: NEW.appointment_ts to NEW.appointment_ts + v_service_duration
    -- Range 2: a.appointment_ts to a.appointment_ts + s.duration_minutes
    SELECT EXISTS (
        SELECT 1
        FROM appointments a
        JOIN services s ON a.service_id = s.id
        WHERE a.barber_id = NEW.barber_id
          AND a.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
          AND a.status <> 'Cancelled'
          AND NEW.status <> 'Cancelled'
          AND NEW.appointment_ts < a.appointment_ts + (s.duration_minutes * INTERVAL '1 minute')
          AND a.appointment_ts < NEW.appointment_ts + (v_service_duration * INTERVAL '1 minute')
    ) INTO v_overlap_exists;

    IF v_overlap_exists THEN
        RAISE EXCEPTION 'Database Overlap Constraint: Kapster % sudah memiliki agenda aktif pada jam tersebut!', COALESCE(v_barber_name, NEW.barber_id::text);
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.complete_pos_sale(sale jsonb, lines jsonb)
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
        SELECT 1 FROM jsonb_to_recordset(lines) AS l(price_at_sale numeric, quantity integer, barber_id uuid)
        WHERE price_at_sale IS NULL OR price_at_sale < 0 OR quantity IS NULL OR quantity < 1 OR barber_id IS NULL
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
