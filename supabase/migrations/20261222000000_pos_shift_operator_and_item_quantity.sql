BEGIN;

-- Store the operator's declared name separately from the authenticated user ID.
-- Historical shifts without a recorded operator name remain readable.
ALTER TABLE public.cash_shifts
    ADD COLUMN IF NOT EXISTS operator_name TEXT;

-- Historical transaction lines represented one service per row.
ALTER TABLE public.transaction_items
    ADD COLUMN IF NOT EXISTS quantity INTEGER NOT NULL DEFAULT 1
        CONSTRAINT chk_transaction_item_positive_quantity CHECK (quantity > 0);

CREATE OR REPLACE FUNCTION public.fn_recalculate_and_validate_transaction_total()
RETURNS TRIGGER AS $$
DECLARE
    v_items_subtotal NUMERIC(12,2);
    v_discount_val NUMERIC(12,2) := 0.00;
    v_discount_type VARCHAR(20) := 'percentage';
    v_discount_amount NUMERIC(12,2) := 0.00;
    v_has_items BOOLEAN;
BEGIN
    IF NEW.status = 'Done' THEN
        SELECT EXISTS (
            SELECT 1 FROM public.transaction_items WHERE transaction_id = NEW.id
        ) INTO v_has_items;

        IF v_has_items THEN
            SELECT COALESCE(SUM(s.harga_jual * ti.quantity), 0.00) INTO v_items_subtotal
            FROM public.transaction_items ti
            JOIN public.services s ON ti.service_id = s.id
            WHERE ti.transaction_id = NEW.id;

            IF NEW.discount_id IS NOT NULL THEN
                SELECT nilai, tipe INTO v_discount_val, v_discount_type
                FROM public.discounts
                WHERE id = NEW.discount_id AND is_active = TRUE;

                IF FOUND THEN
                    IF v_discount_type = 'percentage' THEN
                        v_discount_amount := ROUND(v_items_subtotal * v_discount_val / 100);
                    ELSE
                        v_discount_amount := ROUND(v_discount_val);
                    END IF;
                END IF;
            END IF;

            NEW.discount_amount := v_discount_amount;
            NEW.total_amount := ROUND(v_items_subtotal - v_discount_amount);
        END IF;
    END IF;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

NOTIFY pgrst, 'reload schema';

COMMIT;
