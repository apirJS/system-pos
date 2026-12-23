-- Local Compose fixtures for exercising POS, reporting, CRM, scheduling and settings.
-- The Compose migration runner creates pos_local.migrations before applying SQL.
-- Stable IDs and insert-only fixtures preserve changes made during manual testing.
DO $$
DECLARE
    demo_day timestamptz := date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') AT TIME ZONE 'Asia/Jakarta';
    cashier uuid;
    manager uuid;
    customer_id uuid;
    service_id uuid;
    shift_id uuid;
    transaction_id uuid;
    sale_time timestamptz;
    sale_price numeric;
    sale_quantity integer;
    shift_ids uuid[] := '{}';
    i integer;
BEGIN
    IF to_regclass('pos_local.migrations') IS NULL THEN
        RETURN;
    END IF;

    SELECT id INTO STRICT cashier FROM public.users WHERE email = 'kasir@fenina.com';
    SELECT id INTO STRICT manager FROM public.users WHERE email = 'owner@fenina.com';

    INSERT INTO public.therapists (id, nama, is_active) VALUES
        (md5('pos-demo:staff:1')::uuid, 'Nadia Putri (Demo)', true),
        (md5('pos-demo:staff:2')::uuid, 'Rina Maharani (Demo)', true),
        (md5('pos-demo:staff:3')::uuid, 'Siti Aulia (Demo)', true),
        (md5('pos-demo:staff:4')::uuid, 'Maya Lestari (Demo)', false)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.discounts (id, nama, tipe, nilai, is_active) VALUES
        (md5('pos-demo:discount:1')::uuid, 'Demo Weekend 10%', 'percentage', 10, true),
        (md5('pos-demo:discount:2')::uuid, 'Demo Voucher Rp 25.000', 'nominal', 25000, true),
        (md5('pos-demo:discount:3')::uuid, 'Demo Promo Lama', 'percentage', 15, false)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.services (id, nama_layanan, harga_jual, kategori, duration_minutes, description, available_offline, is_active) VALUES
        (md5('pos-demo:service:1')::uuid, 'Demo Hair Spa Premium', 250000, 'Hair Care', 75, 'Perawatan rambut dan pijat kepala.', true, true),
        (md5('pos-demo:service:2')::uuid, 'Demo Hair Styling', 180000, 'Hair Care', 45, 'Cuci, pengeringan dan styling.', true, true),
        (md5('pos-demo:service:3')::uuid, 'Demo Reflexology Deluxe', 140000, 'Reflexology', 60, 'Refleksi kaki dan relaksasi.', true, true),
        (md5('pos-demo:service:4')::uuid, 'Demo Aromatherapy Massage', 220000, 'Body Massage', 90, 'Pijat tubuh dengan aromaterapi.', true, true),
        (md5('pos-demo:service:5')::uuid, 'Demo Hair Color Consultation', 75000, 'Hair Care', 30, 'Konsultasi warna rambut.', false, true),
        (md5('pos-demo:service:6')::uuid, 'Demo Seasonal Treatment', 95000, 'Body Massage', 45, 'Layanan musiman yang sudah nonaktif.', true, false)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.customers (id, nama_lengkap, nomor_telepon, discount_id, catatan_khusus) VALUES
        (md5('pos-demo:customer:1')::uuid, 'Anisa Rahma (Demo)', '081990220001', NULL, 'Pelanggan rutin, lebih suka hair spa.'),
        (md5('pos-demo:customer:2')::uuid, 'Dewi Kartika (Demo)', '081990220002', NULL, 'Pelanggan loyal, jadwal sore.'),
        (md5('pos-demo:customer:3')::uuid, 'Farah Nabila (Demo)', '081990220003', md5('pos-demo:discount:1')::uuid, 'Promo akhir pekan.'),
        (md5('pos-demo:customer:4')::uuid, 'Ayu Prameswari (Demo)', '081990220004', md5('pos-demo:discount:2')::uuid, 'Voucher potongan tetap.'),
        (md5('pos-demo:customer:5')::uuid, 'Citra Wulandari (Demo)', '081990220005', NULL, 'Pelanggan baru.'),
        (md5('pos-demo:customer:6')::uuid, 'Bunga Sari (Demo)', '081990220006', NULL, 'Reservasi refleksi.'),
        (md5('pos-demo:customer:7')::uuid, 'Intan Safitri (Demo)', '081990220007', NULL, 'Reservasi dibatalkan.'),
        (md5('pos-demo:customer:8')::uuid, 'Laras Puspita (Demo)', '081990220008', NULL, NULL)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.appointments (id, customer_id, therapist_id, service_id, appointment_ts, status) VALUES
        (md5('pos-demo:appointment:1')::uuid, md5('pos-demo:customer:3')::uuid, md5('pos-demo:staff:1')::uuid, md5('pos-demo:service:1')::uuid, demo_day + interval '10 hours', 'Scheduled'),
        (md5('pos-demo:appointment:2')::uuid, md5('pos-demo:customer:4')::uuid, md5('pos-demo:staff:2')::uuid, md5('pos-demo:service:3')::uuid, demo_day + interval '11 hours', 'In Progress'),
        (md5('pos-demo:appointment:3')::uuid, md5('pos-demo:customer:5')::uuid, md5('pos-demo:staff:3')::uuid, md5('pos-demo:service:4')::uuid, demo_day + interval '15 hours', 'Scheduled'),
        (md5('pos-demo:appointment:4')::uuid, md5('pos-demo:customer:1')::uuid, md5('pos-demo:staff:1')::uuid, md5('pos-demo:service:1')::uuid, demo_day - interval '1 day' + interval '10 hours', 'Done'),
        (md5('pos-demo:appointment:5')::uuid, md5('pos-demo:customer:7')::uuid, md5('pos-demo:staff:2')::uuid, md5('pos-demo:service:2')::uuid, demo_day + interval '13 hours', 'Cancelled'),
        (md5('pos-demo:appointment:6')::uuid, md5('pos-demo:customer:6')::uuid, md5('pos-demo:staff:3')::uuid, md5('pos-demo:service:3')::uuid, demo_day + interval '1 day 11 hours', 'Scheduled')
    ON CONFLICT DO NOTHING;

    FOR i IN 0..14 LOOP
        shift_id := md5('pos-demo:shift:' || i)::uuid;
        INSERT INTO public.cash_shifts (id, cashier_id, operator_name, start_time, end_time, starting_cash, expected_cash, actual_cash, status)
        VALUES (shift_id, cashier, 'Kasir Demo', demo_day - i * interval '1 day',
                LEAST(now(), demo_day - i * interval '1 day' + interval '18 hours'), 500000, 500000, 500000, 'Closed')
        ON CONFLICT DO NOTHING;
        IF FOUND THEN shift_ids := array_append(shift_ids, shift_id); END IF;
    END LOOP;

    -- Generate real completed transactions and let the production triggers build the loyalty ledger.
    -- Rows 1..26 produce Platinum and 27..38 produce Gold membership histories.
    FOR i IN 1..52 LOOP
        transaction_id := md5('pos-demo:sale:' || i)::uuid;
        IF EXISTS (SELECT 1 FROM public.transactions WHERE id = transaction_id) THEN CONTINUE; END IF;
        customer_id := md5('pos-demo:customer:' || CASE WHEN i <= 26 THEN 1 WHEN i <= 38 THEN 2 ELSE 3 + (i % 5) END)::uuid;
        service_id := md5('pos-demo:service:' || CASE WHEN i <= 26 THEN 1 WHEN i <= 38 THEN 2 ELSE 1 + (i % 4) END)::uuid;
        shift_id := md5('pos-demo:shift:' || (i % 15))::uuid;
        sale_time := LEAST(now(), demo_day - (i % 15) * interval '1 day' + interval '9 hours' + (i % 8) * interval '1 hour');
        sale_quantity := CASE WHEN i % 11 = 0 THEN 2 ELSE 1 END;
        SELECT harga_jual INTO STRICT sale_price FROM public.services WHERE id = service_id;

        INSERT INTO public.transactions (id, customer_id, appointment_id, processed_by, payment_method, status, total_amount, shift_id, created_at, synchronized_at, discount_id)
        VALUES (transaction_id, customer_id, CASE WHEN i = 1 THEN md5('pos-demo:appointment:4')::uuid END, cashier,
                CASE i % 3 WHEN 0 THEN 'Cash' WHEN 1 THEN 'QRIS' ELSE 'Bank Transfer' END,
                'Draft', sale_price * sale_quantity, shift_id, sale_time, sale_time,
                CASE WHEN i = 42 THEN md5('pos-demo:discount:1')::uuid WHEN i = 43 THEN md5('pos-demo:discount:2')::uuid END);
        INSERT INTO public.transaction_items (id, transaction_id, service_id, price_at_sale, quantity, created_at)
        VALUES (md5('pos-demo:item:' || i)::uuid, transaction_id, service_id, sale_price, sale_quantity, sale_time);
        UPDATE public.transactions SET status = 'Done' WHERE id = transaction_id;
        IF i IN (51, 52) THEN
            UPDATE public.transactions SET status = 'Voided', voided_by = manager, voided_at = sale_time,
                void_reason = 'Demo: pembatalan pembayaran' WHERE id = transaction_id;
        END IF;
    END LOOP;

    UPDATE public.cash_shifts cs SET expected_cash = cs.starting_cash + COALESCE(sales.total, 0),
        actual_cash = cs.starting_cash + COALESCE(sales.total, 0) - CASE WHEN cs.id = md5('pos-demo:shift:2')::uuid THEN 10000 ELSE 0 END
    FROM (SELECT s.id, sum(t.total_amount) AS total FROM public.cash_shifts s
          LEFT JOIN public.transactions t ON t.shift_id = s.id AND t.status = 'Done' AND t.payment_method = 'Cash'
          WHERE s.id = ANY(shift_ids) GROUP BY s.id) sales
    WHERE cs.id = sales.id;
END $$;
