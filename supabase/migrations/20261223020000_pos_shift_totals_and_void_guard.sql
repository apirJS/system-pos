BEGIN;

-- The shared terminal JWT identifies the owner's role. Record the selected active owner profile.
DROP FUNCTION public.set_owner_void_pin(text);
CREATE FUNCTION public.set_owner_void_pin(pin text, approver_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER
SET search_path = public, extensions AS $$
BEGIN
    IF public.get_current_user_role() <> 'Owner/Manager' OR pin IS NULL OR pin !~ '^[0-9]{6}$' OR NOT EXISTS (
        SELECT 1 FROM public.users WHERE id = approver_id AND role = 'Owner/Manager' AND is_active
    ) THEN RAISE EXCEPTION 'PIN must contain six digits and be set by an active owner'; END IF;
    INSERT INTO public.owner_void_pin(id, owner_id, pin_hash) VALUES (true, approver_id, crypt(pin, gen_salt('bf')))
    ON CONFLICT (id) DO UPDATE SET owner_id = excluded.owner_id, pin_hash = excluded.pin_hash, failed_attempts = 0, locked_until = NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.set_owner_void_pin(text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_owner_void_pin(text,uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.enforce_void_pin() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF current_user IN ('authenticated','anon') THEN
        IF TG_OP = 'DELETE' AND OLD.status IN ('Done','Voided') THEN RAISE EXCEPTION 'Use the approved void operation'; END IF;
        IF TG_OP <> 'DELETE' AND NEW.status = 'Voided' AND (TG_OP = 'INSERT' OR OLD.status <> 'Voided') THEN
            RAISE EXCEPTION 'Owner PIN authorization required';
        END IF;
        IF TG_OP = 'UPDATE' AND OLD.status IN ('Done','Voided') AND NEW.status <> OLD.status THEN
            RAISE EXCEPTION 'A finalized sale cannot change status through a direct update';
        END IF;
    END IF;
    IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.cash_sales_for_shift(shift uuid) RETURNS numeric LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT coalesce(sum(total_amount), 0) FROM transactions WHERE shift_id = shift AND status = 'Done' AND payment_method = 'Cash';
$$;

CREATE FUNCTION public.recalculate_shift_drawer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF TG_OP <> 'INSERT' AND OLD.shift_id IS NOT NULL THEN
        UPDATE cash_shifts SET expected_cash = starting_cash + cash_sales_for_shift(OLD.shift_id) WHERE id = OLD.shift_id;
    END IF;
    IF TG_OP <> 'DELETE' AND NEW.shift_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.shift_id IS DISTINCT FROM OLD.shift_id) THEN
        UPDATE cash_shifts SET expected_cash = starting_cash + cash_sales_for_shift(NEW.shift_id) WHERE id = NEW.shift_id;
    END IF;
    RETURN NULL;
END;
$$;
CREATE TRIGGER recalculate_shift_drawer AFTER INSERT OR UPDATE OF status,total_amount,payment_method,shift_id OR DELETE
    ON public.transactions FOR EACH ROW EXECUTE FUNCTION public.recalculate_shift_drawer();

CREATE FUNCTION public.confirm_shift_drawer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.status = 'Closed' AND OLD.status = 'Open' THEN
        NEW.expected_cash := NEW.starting_cash + cash_sales_for_shift(NEW.id);
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER confirm_shift_drawer BEFORE UPDATE OF status ON public.cash_shifts FOR EACH ROW EXECUTE FUNCTION public.confirm_shift_drawer();

NOTIFY pgrst, 'reload schema';
COMMIT;
