-- Add local dashboard fixtures after the base barbershop seed.
DO $$
DECLARE
    seeded_at timestamptz := now();
    today date := (seeded_at AT TIME ZONE 'Asia/Jakarta')::date;
    month_start date := date_trunc('month', today::timestamp)::date;
    operator_id uuid;
    seed_day record;
    visit integer;
    days_ago integer;
    receipt_mix integer;
    registered_visits integer := 0;
    buyer_no integer;
    selected_customer uuid;
    selected_discount uuid;
    drawer_id uuid;
    sale_id uuid;
    shift_start timestamptz;
    shift_end timestamptz;
    sale_time timestamptz;
    subtotal numeric;
    discount numeric;
    payment text;
    payment_total numeric;
    line_count integer;
BEGIN
    SELECT id INTO STRICT operator_id FROM public.users WHERE email = 'owner@fenina.com';

    INSERT INTO public.customers (id, nama_lengkap, nomor_telepon, email, created_at)
    SELECT md5('pos-history:customer:' || customer_no)::uuid, customer_name || ' (Demo)',
           '081990221' || lpad(customer_no::text, 3, '0'),
           'demo.customer' || customer_no || '@example.com',
           (date_trunc('year', today::timestamp) - interval '3 years') AT TIME ZONE 'Asia/Jakarta'
    FROM unnest(ARRAY[
        'Fajar Hidayat', 'Ilham Akbar', 'Randy Hartono', 'Kevin Wijaya',
        'Wahyu Prasetyo', 'Alvin Setiawan', 'Andri Saputra', 'Yoga Firmansyah',
        'Bagas Aji', 'Farhan Ramadhan', 'Deni Kurniawan', 'Andika Putra'
    ]) WITH ORDINALITY AS customers(customer_name, customer_no);

    FOR seed_day IN
        -- Daily samples for six weeks, with busier weekends and occasional days off.
        SELECT today - age AS sale_date,
               CASE WHEN age = 0 THEN 8
                    WHEN age = 1 THEN 6
                    WHEN extract(isodow FROM today - age) >= 6 THEN 7 + age % 4
                    ELSE 2 + age % 5 END AS sale_count
        FROM generate_series(0, 41) AS recent(age)
        WHERE age = 0 OR age % 11 <> 0

        UNION ALL

        -- Sample older months through the three prior calendar years.
        SELECT period_start::date + day_offset,
               2 + (extract(month FROM period_start)::integer + day_offset) % 5
                 + (extract(year FROM period_start) - extract(year FROM today) + 3)::integer
        FROM generate_series(
            date_trunc('year', today::timestamp) - interval '3 years',
            month_start::timestamp, interval '1 month'
        ) AS months(period_start)
        CROSS JOIN (VALUES (2), (10), (18), (25)) AS sample(day_offset)
        WHERE period_start::date + day_offset < today - 41
          AND (period_start >= month_start - interval '12 months' OR day_offset IN (2, 18))
        ORDER BY sale_date
    LOOP
        days_ago := today - seed_day.sale_date;
        drawer_id := md5('pos-history:shift:' || seed_day.sale_date)::uuid;
        shift_end := least(seeded_at, (seed_day.sale_date + time '19:00') AT TIME ZONE 'Asia/Jakarta');
        shift_start := least(
            (seed_day.sale_date + time '09:00') AT TIME ZONE 'Asia/Jakarta',
            greatest(seed_day.sale_date::timestamp AT TIME ZONE 'Asia/Jakarta', shift_end - interval '1 hour')
        );

        INSERT INTO public.cash_shifts (id, cashier_id, operator_name, start_time, starting_cash, expected_cash)
        VALUES (drawer_id, operator_id, 'Owner Barbershop Demo', shift_start, 200000, 200000);

        FOR visit IN 1..seed_day.sale_count LOOP
            sale_id := md5('pos-history:sale:' || seed_day.sale_date || ':' || visit)::uuid;
            sale_time := shift_start + (shift_end - shift_start) * visit / (seed_day.sale_count + 1);
            receipt_mix := days_ago * 3 + visit;
            payment := CASE receipt_mix % 7
                WHEN 0 THEN 'Bank Transfer' WHEN 5 THEN 'Bank Transfer'
                WHEN 1 THEN 'Cash' WHEN 3 THEN 'Cash' ELSE 'QRIS'
            END;
            selected_customer := NULL;
            IF receipt_mix % 4 <> 0 THEN
                registered_visits := registered_visits + 1;
                -- Give four customers a moderate history and four a few visits.
                -- Regulars take most of the remaining visits.
                buyer_no := CASE
                    WHEN registered_visits <= 64 THEN 5 + (registered_visits - 1) / 16
                    WHEN registered_visits <= 76 THEN 9 + (registered_visits - 65) / 3
                    WHEN days_ago <= 1 AND visit % 3 = 1 THEN 9 + visit % 4
                    ELSE 1 + registered_visits % 4
                END;
                selected_customer := md5('pos-history:customer:' || buyer_no)::uuid;
            END IF;
            line_count := CASE WHEN receipt_mix % 5 = 0 THEN 2 ELSE 1 END;

            INSERT INTO public.transactions (
                id, customer_id, customer_name, processed_by, shift_id, payment_method, status, created_at, synchronized_at
            )
            VALUES (
                sale_id, selected_customer, (SELECT nama_lengkap FROM public.customers WHERE id = selected_customer),
                operator_id, drawer_id, payment, 'Draft', sale_time, sale_time
            );

            WITH items AS (
                INSERT INTO public.transaction_items (
                    id, transaction_id, service_id, price_at_sale, quantity, created_at,
                    barber_id, barber_name, commission_rate, service_name
                )
                SELECT md5(sale_id::text || ':' || line_no)::uuid, sale_id, s.id, s.harga_jual,
                       CASE WHEN receipt_mix % 11 = 0 AND line_no = 1 THEN 2 ELSE 1 END, sale_time,
                       b.id, b.nama, b.commission_rate, s.nama_layanan
                FROM generate_series(1, line_count) AS lines(line_no)
                JOIN public.services s ON s.id = md5('pos-demo:service:' || (1 + (receipt_mix + line_no) % 4))::uuid
                JOIN public.barbers b ON b.id = md5('pos-demo:staff:' || (1 + (receipt_mix + line_no) % 3))::uuid
                RETURNING price_at_sale, quantity
            )
            SELECT sum(price_at_sale * quantity) INTO STRICT subtotal FROM items;

            selected_discount := NULL;
            discount := 0;
            IF selected_customer IS NOT NULL AND receipt_mix % 8 = 2 THEN
                selected_discount := md5('pos-demo:discount:1')::uuid;
                discount := round(subtotal * 0.10);
            ELSIF selected_customer IS NOT NULL AND receipt_mix % 7 = 0 THEN
                selected_discount := md5('pos-demo:discount:2')::uuid;
                discount := 25000;
            END IF;
            payment_total := subtotal - discount;

            UPDATE public.transactions
            SET status = 'Done', total_amount = payment_total, discount_id = selected_discount,
                discount_amount = discount,
                cash_received = CASE WHEN payment = 'Cash' THEN ceil(payment_total / 50000) * 50000 END
            WHERE id = sale_id;

            IF days_ago > 1 AND visit = seed_day.sale_count AND days_ago % 13 = 0 THEN
                UPDATE public.transactions
                SET status = 'Voided', voided_by = operator_id, voided_at = sale_time, void_reason = 'Demo: salah pilih layanan'
                WHERE id = sale_id;
            END IF;
        END LOOP;

        UPDATE public.cash_shifts
        SET status = 'Closed', end_time = shift_end, actual_cash = expected_cash + CASE
            WHEN days_ago % 13 = 4 THEN -15000
            WHEN days_ago % 13 = 8 THEN 10000
            ELSE 0 END
        WHERE id = drawer_id;
    END LOOP;
END $$;
