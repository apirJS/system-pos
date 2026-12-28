-- Local sales, scheduling, and CRM fixtures. Run after the demo accounts and catalog.
DO $$
DECLARE
    seeded_at timestamptz := now();
    local_day timestamp := date_trunc('day', seeded_at AT TIME ZONE 'Asia/Jakarta');
    demo_day timestamptz := local_day AT TIME ZONE 'Asia/Jakarta';
    -- Leave room for the later bookings inside the appointment matrix's 09:00–17:00 WIB grid.
    booking_time timestamptz := greatest(local_day + interval '9 hours',
        least(local_day + interval '15 hours', date_trunc('hour', seeded_at AT TIME ZONE 'Asia/Jakarta')))
        AT TIME ZONE 'Asia/Jakarta';
    cashier uuid;
    manager uuid;
    customer_id uuid;
    service_id uuid;
    shift_id uuid;
    transaction_id uuid;
    sale_time timestamptz;
    sale_price numeric;
    sale_quantity integer;
    sale_total numeric;
    shift_ids uuid[] := '{}';
    days_ago integer;
    payment text;
    i integer;
BEGIN
    SELECT id INTO STRICT cashier FROM public.users WHERE email = 'kasir@fenina.com';
    SELECT id INTO STRICT manager FROM public.users WHERE email = 'owner@fenina.com';

    INSERT INTO public.barbers (id, nama, is_active, commission_rate) VALUES
        (md5('pos-demo:staff:1')::uuid, 'Raka Pratama (Demo)', true, 30),
        (md5('pos-demo:staff:2')::uuid, 'Dimas Ardiansyah (Demo)', true, 25),
        (md5('pos-demo:staff:3')::uuid, 'Fikri Ramadhan (Demo)', true, 25),
        (md5('pos-demo:staff:4')::uuid, 'Bayu Saputra (Demo)', false, 0)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.discounts (id, nama, tipe, nilai, is_active) VALUES
        (md5('pos-demo:discount:1')::uuid, 'Demo Potong Akhir Pekan 10%', 'percentage', 10, true),
        (md5('pos-demo:discount:2')::uuid, 'Demo Voucher Grooming Rp 25.000', 'nominal', 25000, true),
        (md5('pos-demo:discount:3')::uuid, 'Demo Promo Pembukaan', 'percentage', 15, false)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.customers (id, nama_lengkap, nomor_telepon, discount_id, catatan_khusus) VALUES
        ('00000000-0000-0000-0000-000000000000', 'Pelanggan Walk-in', NULL, NULL, NULL),
        (md5('pos-demo:customer:1')::uuid, 'Arif Nugraha (Demo)', '081990220001', NULL, 'Pelanggan rutin, biasanya pilih paket potong dan cukur.'),
        (md5('pos-demo:customer:2')::uuid, 'Bima Santoso (Demo)', '081990220002', NULL, 'Pelanggan rutin, biasanya datang sore untuk skin fade.'),
        (md5('pos-demo:customer:3')::uuid, 'Gilang Mahendra (Demo)', '081990220003', md5('pos-demo:discount:1')::uuid, 'Promo akhir pekan.'),
        (md5('pos-demo:customer:4')::uuid, 'Reza Permana (Demo)', '081990220004', md5('pos-demo:discount:2')::uuid, 'Voucher potongan tetap.'),
        (md5('pos-demo:customer:5')::uuid, 'Aditya Putra (Demo)', '081990220005', NULL, 'Pelanggan baru, ingin mencoba perawatan kulit kepala.'),
        (md5('pos-demo:customer:6')::uuid, 'Rizky Maulana (Demo)', '081990220006', NULL, 'Reservasi cukur janggut.'),
        (md5('pos-demo:customer:7')::uuid, 'Hendra Kusuma (Demo)', '081990220007', NULL, 'Reservasi dibatalkan.'),
        (md5('pos-demo:customer:8')::uuid, 'Naufal Akbar (Demo)', '081990220008', NULL, NULL)
    ON CONFLICT DO NOTHING;

    INSERT INTO public.appointments (id, customer_id, barber_id, service_id, appointment_ts, status) VALUES
        (md5('pos-demo:appointment:1')::uuid, md5('pos-demo:customer:3')::uuid, md5('pos-demo:staff:1')::uuid, md5('pos-demo:service:1')::uuid, booking_time + interval '1 hour', 'Scheduled'),
        (md5('pos-demo:appointment:2')::uuid, md5('pos-demo:customer:4')::uuid, md5('pos-demo:staff:2')::uuid, md5('pos-demo:service:3')::uuid, booking_time, 'In Progress'),
        (md5('pos-demo:appointment:3')::uuid, md5('pos-demo:customer:5')::uuid, md5('pos-demo:staff:3')::uuid, md5('pos-demo:service:4')::uuid, booking_time + interval '2 hours', 'Scheduled'),
        (md5('pos-demo:appointment:4')::uuid, md5('pos-demo:customer:1')::uuid, md5('pos-demo:staff:1')::uuid, md5('pos-demo:service:1')::uuid, demo_day - interval '24 hours' + interval '9 hours', 'Done'),
        (md5('pos-demo:appointment:5')::uuid, md5('pos-demo:customer:7')::uuid, md5('pos-demo:staff:2')::uuid, md5('pos-demo:service:2')::uuid, booking_time + interval '2 hours', 'Cancelled'),
        (md5('pos-demo:appointment:6')::uuid, md5('pos-demo:customer:6')::uuid, md5('pos-demo:staff:3')::uuid, md5('pos-demo:service:3')::uuid, booking_time + interval '24 hours', 'Scheduled')
    ON CONFLICT DO NOTHING;

    FOR i IN 0..14 LOOP
        shift_id := md5('pos-demo:shift:' || i)::uuid;
        INSERT INTO public.cash_shifts (id, cashier_id, operator_name, start_time, end_time, starting_cash, expected_cash, actual_cash, status)
        VALUES (shift_id, cashier, 'Kasir Barbershop Demo',
                CASE WHEN i = 0 THEN greatest(demo_day, seeded_at - interval '8 hours')
                     ELSE demo_day - i * interval '24 hours' + interval '9 hours' END,
                CASE WHEN i = 0 THEN seeded_at
                     ELSE demo_day - i * interval '24 hours' + interval '18 hours' END,
                500000, 500000, 500000, 'Closed')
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
        days_ago := CASE WHEN i IN (51, 52) THEN 0 ELSE i % 15 END;
        shift_id := md5('pos-demo:shift:' || days_ago)::uuid;
        sale_time := CASE WHEN days_ago = 0 THEN greatest(demo_day, seeded_at - (1 + i % 8) * interval '3 minutes')
                          ELSE demo_day - days_ago * interval '24 hours' + interval '10 hours' + (i % 8) * interval '45 minutes' END;
        payment := CASE (i + i / 15) % 3 WHEN 0 THEN 'Cash' WHEN 1 THEN 'QRIS' ELSE 'Bank Transfer' END;
        sale_quantity := CASE WHEN i % 11 = 0 THEN 2 ELSE 1 END;
        SELECT harga_jual INTO STRICT sale_price FROM public.services WHERE id = service_id;
        sale_total := sale_price * sale_quantity;
        IF i = 42 THEN
            sale_total := sale_total * 0.9;
        ELSIF i = 43 THEN
            sale_total := sale_total - 25000;
        END IF;

        INSERT INTO public.transactions (id, customer_id, appointment_id, processed_by, payment_method, status, total_amount, shift_id, created_at, synchronized_at, discount_id, discount_amount)
        VALUES (transaction_id, customer_id, CASE WHEN i = 1 THEN md5('pos-demo:appointment:4')::uuid END, cashier,
                payment, 'Draft', sale_total, shift_id, sale_time, sale_time,
                CASE WHEN i = 42 THEN md5('pos-demo:discount:1')::uuid WHEN i = 43 THEN md5('pos-demo:discount:2')::uuid END,
                sale_price * sale_quantity - sale_total);
        INSERT INTO public.transaction_items (id, transaction_id, service_id, price_at_sale, quantity, created_at, barber_id, barber_name, commission_rate, service_name)
        SELECT md5('pos-demo:item:' || i)::uuid, transaction_id, service_id, sale_price, sale_quantity, sale_time,
            b.id, b.nama, b.commission_rate, (SELECT nama_layanan FROM public.services WHERE id = service_id)
        FROM public.barbers b WHERE b.id = md5('pos-demo:staff:' || (1 + i % 3))::uuid;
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
