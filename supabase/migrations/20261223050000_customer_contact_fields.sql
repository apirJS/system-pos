BEGIN;

ALTER TABLE public.customers
    ADD COLUMN IF NOT EXISTS email varchar(255),
    ADD COLUMN IF NOT EXISTS customer_type text NOT NULL DEFAULT 'STANDARD'
        CONSTRAINT customers_customer_type_check CHECK (customer_type IN ('STANDARD', 'PARTIAL'));

NOTIFY pgrst, 'reload schema';
COMMIT;
