BEGIN;

-- New photos are compressed to 150 KiB. Allow older queued originals to be recovered.
UPDATE storage.buckets
SET file_size_limit = 5242880
WHERE id = 'transaction-receipts';

-- Owners can run checkout or retry a cashier's quarantined transaction.
ALTER POLICY "Kasir can upload transaction receipts" ON storage.objects
WITH CHECK (
    bucket_id = 'transaction-receipts'
    AND public.get_current_user_role() IN ('Owner/Manager', 'Kasir/Front Desk')
);

COMMIT;
