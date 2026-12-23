BEGIN;

-- Serialize drawer recalculations for sales from more than one device.
CREATE OR REPLACE FUNCTION public.recalculate_shift_drawer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE previous_shift uuid; next_shift uuid; affected uuid;
BEGIN
    IF TG_OP <> 'INSERT' THEN previous_shift := OLD.shift_id; END IF;
    IF TG_OP <> 'DELETE' THEN next_shift := NEW.shift_id; END IF;
    FOR affected IN SELECT id FROM cash_shifts WHERE id IN (previous_shift, next_shift) ORDER BY id FOR UPDATE LOOP
        UPDATE cash_shifts SET expected_cash = starting_cash + cash_sales_for_shift(affected) WHERE id = affected;
    END LOOP;
    RETURN NULL;
END;
$$;

-- A delayed queue update cannot reopen a ticket that was paid or cancelled.
CREATE FUNCTION public.keep_finished_walk_in() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF OLD.status IN ('Done', 'Cancelled') THEN RETURN OLD; END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER keep_finished_walk_in BEFORE UPDATE ON public.walk_ins FOR EACH ROW EXECUTE FUNCTION public.keep_finished_walk_in();

NOTIFY pgrst, 'reload schema';
COMMIT;
