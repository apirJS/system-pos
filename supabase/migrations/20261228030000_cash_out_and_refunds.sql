BEGIN;

CREATE TABLE public.cash_expenses (
    id uuid PRIMARY KEY,
    shift_id uuid NOT NULL REFERENCES public.cash_shifts(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount > 0),
    reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX cash_expenses_shift_idx ON public.cash_expenses (shift_id);

CREATE TABLE public.sale_refunds (
    sale_id uuid PRIMARY KEY REFERENCES public.transactions(id) ON DELETE RESTRICT,
    shift_id uuid NOT NULL REFERENCES public.cash_shifts(id) ON DELETE RESTRICT,
    approved_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
    amount numeric(12,2) NOT NULL CHECK (amount >= 0),
    cash_amount numeric(12,2) NOT NULL CHECK (cash_amount BETWEEN 0 AND amount),
    tip_amount numeric(12,2) NOT NULL CHECK (tip_amount BETWEEN 0 AND amount),
    reason text NOT NULL CHECK (length(trim(reason)) BETWEEN 1 AND 200),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sale_refunds_shift_idx ON public.sale_refunds (shift_id);
CREATE INDEX sale_refunds_date_idx ON public.sale_refunds (created_at);

ALTER TABLE public.cash_expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sale_refunds ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.cash_expenses, public.sale_refunds FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.cash_expenses, public.sale_refunds TO authenticated;
CREATE POLICY staff_read_cash_expenses ON public.cash_expenses FOR SELECT TO authenticated
    USING (public.get_current_user_role() IN ('Owner/Manager', 'Kasir/Front Desk'));
CREATE POLICY staff_read_refunds ON public.sale_refunds FOR SELECT TO authenticated
    USING (public.get_current_user_role() IN ('Owner/Manager', 'Kasir/Front Desk'));

CREATE FUNCTION public.drawer_outflow(shift uuid) RETURNS numeric
LANGUAGE sql STABLE SET search_path = public AS $$
    SELECT coalesce((SELECT sum(amount) FROM cash_expenses WHERE shift_id = shift), 0)
         + coalesce((SELECT sum(cash_amount) FROM sale_refunds WHERE shift_id = shift), 0);
$$;
REVOKE ALL ON FUNCTION public.drawer_outflow(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.drawer_outflow(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.recalculate_shift_drawer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE previous_shift uuid; next_shift uuid; affected uuid;
BEGIN
    IF TG_OP <> 'INSERT' THEN previous_shift := OLD.shift_id; END IF;
    IF TG_OP <> 'DELETE' THEN next_shift := NEW.shift_id; END IF;
    FOR affected IN SELECT id FROM cash_shifts WHERE id IN (previous_shift, next_shift) ORDER BY id FOR UPDATE LOOP
        UPDATE cash_shifts SET expected_cash = starting_cash + cash_sales_for_shift(affected) - drawer_outflow(affected)
        WHERE id = affected;
    END LOOP;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.confirm_shift_drawer() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
    IF NEW.status = 'Closed' AND OLD.status = 'Open' THEN
        NEW.expected_cash := NEW.starting_cash + cash_sales_for_shift(NEW.id) - drawer_outflow(NEW.id);
    END IF;
    RETURN NEW;
END;
$$;

CREATE FUNCTION public.record_cash_expense(expense_id uuid, shift uuid, amount numeric, reason text)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE drawer public.cash_shifts%ROWTYPE;
BEGIN
    IF coalesce(public.retail_terminal_role(), '') NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    SELECT * INTO drawer FROM public.cash_shifts WHERE id = shift FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.cash_expenses e WHERE e.id = expense_id AND e.shift_id = shift
        AND e.amount = record_cash_expense.amount AND e.reason = trim(record_cash_expense.reason)) THEN
        RETURN expense_id;
    END IF;
    IF drawer.status IS DISTINCT FROM 'Open' THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Buka shift untuk mencatat kas keluar.';
    END IF;
    IF NOT coalesce(amount BETWEEN 0.01 AND 9999999999.99 AND amount = round(amount, 2), false)
        OR NOT coalesce(length(trim(reason)) BETWEEN 1 AND 200, false) THEN
        RAISE SQLSTATE 'PT422' USING MESSAGE = 'Isi nominal positif dan alasan kas keluar.';
    END IF;
    IF amount > drawer.starting_cash + public.cash_sales_for_shift(shift) - public.drawer_outflow(shift) THEN
        RAISE SQLSTATE 'PT409' USING MESSAGE = 'Nominal kas keluar melebihi saldo laci.';
    END IF;
    INSERT INTO public.cash_expenses (id, shift_id, amount, reason)
    VALUES (expense_id, shift, amount, trim(reason));
    UPDATE public.cash_shifts SET expected_cash = starting_cash + public.cash_sales_for_shift(shift) - public.drawer_outflow(shift)
    WHERE id = shift;
    RETURN expense_id;
END;
$$;

CREATE FUNCTION public.approve_pos_correction(pin text) RETURNS text LANGUAGE plpgsql
SET search_path = public, extensions, pg_temp AS $$
DECLARE config public.owner_void_pin%ROWTYPE;
BEGIN
    SELECT * INTO config FROM public.owner_void_pin WHERE id FOR UPDATE;
    IF NOT FOUND THEN RETURN 'Owner belum mengatur PIN persetujuan'; END IF;
    IF config.locked_until > now() THEN RETURN 'PIN terkunci. Coba lagi dalam 5 menit'; END IF;
    IF pin IS NULL OR pin !~ '^[0-9]{6}$' OR crypt(pin, config.pin_hash) <> config.pin_hash THEN
        UPDATE public.owner_void_pin SET failed_attempts = CASE WHEN config.failed_attempts >= 4 THEN 0 ELSE config.failed_attempts + 1 END,
            locked_until = CASE WHEN config.failed_attempts >= 4 THEN now() + interval '5 minutes' END WHERE id;
        RETURN 'PIN Owner salah';
    END IF;
    UPDATE public.owner_void_pin SET failed_attempts = 0, locked_until = NULL WHERE id;
    RETURN 'OK';
END;
$$;
REVOKE ALL ON FUNCTION public.approve_pos_correction(text) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.void_pos_sale(sale_id uuid, reason text, pin text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE approval text;
BEGIN
    IF coalesce(public.retail_terminal_role(), '') NOT IN ('Owner/Manager', 'Kasir/Front Desk') THEN
        RAISE EXCEPTION 'Access denied' USING ERRCODE = '42501';
    END IF;
    IF length(trim(coalesce(reason, ''))) = 0 THEN RETURN 'Alasan wajib diisi'; END IF;
    approval := public.approve_pos_correction(pin);
    IF approval <> 'OK' THEN RETURN approval; END IF;
    UPDATE public.transactions SET status = 'Voided',
        voided_by = (SELECT owner_id FROM public.owner_void_pin WHERE id), voided_at = now(), void_reason = trim(reason)
    WHERE id = sale_id AND status = 'Done'
        AND (created_at AT TIME ZONE 'Asia/Jakarta')::date = (now() AT TIME ZONE 'Asia/Jakarta')::date
        AND NOT EXISTS (SELECT 1 FROM public.sale_refunds r WHERE r.sale_id = void_pos_sale.sale_id);
    IF NOT FOUND THEN RETURN 'Transaksi tidak tersedia atau bukan transaksi hari ini'; END IF;
    RETURN 'OK';
END;
$$;

CREATE FUNCTION public.refund_pos_sale(sale_id uuid, shift uuid, reason text, pin text) RETURNS text
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, pg_temp AS $$
DECLARE sale public.transactions%ROWTYPE;
    drawer public.cash_shifts%ROWTYPE;
    approval text;
    cash_paid numeric;
BEGIN
    IF coalesce(public.retail_terminal_role(), '') <> 'Owner/Manager' THEN
        RAISE EXCEPTION 'Hanya Owner yang bisa mencatat refund.' USING ERRCODE = '42501';
    END IF;
    IF NOT coalesce(length(trim(reason)) BETWEEN 1 AND 200, false) THEN RETURN 'Isi alasan refund.'; END IF;
    approval := public.approve_pos_correction(pin);
    IF approval <> 'OK' THEN RETURN approval; END IF;
    SELECT * INTO sale FROM public.transactions WHERE id = sale_id FOR UPDATE;
    IF sale.status IS DISTINCT FROM 'Done' OR (sale.created_at AT TIME ZONE 'Asia/Jakarta')::date >= (now() AT TIME ZONE 'Asia/Jakarta')::date THEN
        RETURN 'Refund hanya tersedia untuk nota selesai dari hari sebelumnya.';
    END IF;
    IF EXISTS (SELECT 1 FROM public.sale_refunds r WHERE r.sale_id = refund_pos_sale.sale_id) THEN RETURN 'OK'; END IF;
    SELECT * INTO drawer FROM public.cash_shifts WHERE id = shift FOR UPDATE;
    IF drawer.status IS DISTINCT FROM 'Open' THEN RETURN 'Buka shift untuk mencatat refund.'; END IF;
    cash_paid := CASE sale.payment_method WHEN 'Cash' THEN sale.total_amount
        WHEN 'Split' THEN coalesce((sale.payment_parts->>'Cash')::numeric, 0) ELSE 0 END;
    IF cash_paid > 0 AND cash_paid > drawer.starting_cash + public.cash_sales_for_shift(shift) - public.drawer_outflow(shift) THEN
        RETURN 'Saldo laci tidak cukup untuk refund tunai.';
    END IF;
    INSERT INTO public.sale_refunds (sale_id, shift_id, approved_by, amount, cash_amount, tip_amount, reason)
    VALUES (sale_id, shift, (SELECT owner_id FROM public.owner_void_pin WHERE id), sale.total_amount, cash_paid, sale.tip_amount, trim(reason));

    -- Restore all returned retail items, including products archived after the sale.
    PERFORM p.id FROM public.products p WHERE p.id IN (
        SELECT i.product_id FROM public.transaction_items i WHERE i.transaction_id = sale_id
    ) ORDER BY p.id FOR UPDATE;
    UPDATE public.products p SET stock = stock + returned.units FROM (
        SELECT i.product_id, sum(i.quantity) AS units FROM public.transaction_items i
        WHERE i.transaction_id = sale_id AND i.product_id IS NOT NULL GROUP BY i.product_id
    ) returned WHERE p.id = returned.product_id;
    UPDATE public.cash_shifts SET expected_cash = starting_cash + public.cash_sales_for_shift(shift) - public.drawer_outflow(shift)
    WHERE id = shift;
    UPDATE public.customers SET total_omset = greatest(0, total_omset - sale.total_amount) WHERE id = sale.customer_id;
    RETURN 'OK';
END;
$$;

REVOKE ALL ON FUNCTION public.record_cash_expense(uuid,uuid,numeric,text), public.refund_pos_sale(uuid,uuid,text,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_cash_expense(uuid,uuid,numeric,text), public.refund_pos_sale(uuid,uuid,text,text) TO authenticated;

CREATE OR REPLACE VIEW public.v_daily_revenue WITH (security_invoker = true) AS
SELECT (created_at AT TIME ZONE 'Asia/Jakarta')::date::text AS date, sum(net)::numeric AS total
FROM (
    SELECT created_at, total_amount - tip_amount AS net FROM public.transactions WHERE status = 'Done'
    UNION ALL
    SELECT created_at, tip_amount - amount AS net FROM public.sale_refunds
) ledger
GROUP BY (created_at AT TIME ZONE 'Asia/Jakarta')::date;
REVOKE SELECT ON public.v_daily_revenue FROM anon;

NOTIFY pgrst, 'reload schema';
COMMIT;
