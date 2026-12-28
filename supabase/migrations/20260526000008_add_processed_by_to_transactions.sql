BEGIN;

ALTER TABLE transactions ADD COLUMN IF NOT EXISTS processed_by UUID;
ALTER TABLE transactions ALTER COLUMN processed_by SET NOT NULL;

ALTER TABLE transactions DROP CONSTRAINT IF EXISTS fk_transactions_processed_by;
ALTER TABLE transactions ADD CONSTRAINT fk_transactions_processed_by FOREIGN KEY (processed_by) REFERENCES users(id) ON DELETE RESTRICT;

COMMIT;
