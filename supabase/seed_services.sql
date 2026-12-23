-- Demo catalog for local development. Existing services and sales are preserved.
INSERT INTO public.services (
    id, nama_layanan, harga_jual, kategori, duration_minutes, description, available_offline, is_active
) VALUES
    (md5('pos-demo:service:1')::uuid, 'Paket Signature Cut & Shave', 225000, 'Paket Barber', 75, 'Konsultasi gaya, potong rambut, cukur handuk hangat, dan styling.', true, true),
    (md5('pos-demo:service:2')::uuid, 'Skin Fade Premium', 165000, 'Potong Rambut', 45, 'Gradasi skin fade dengan cuci rambut dan styling.', true, true),
    (md5('pos-demo:service:3')::uuid, 'Cukur Janggut Handuk Hangat', 95000, 'Cukur & Rapikan', 30, 'Cukur dan bentuk janggut dengan handuk hangat.', true, true),
    (md5('pos-demo:service:4')::uuid, 'Perawatan Kulit Kepala', 140000, 'Perawatan Rambut', 45, 'Pembersihan kulit kepala, cuci rambut, dan styling.', true, true),
    (md5('pos-demo:service:5')::uuid, 'Konsultasi Warna Rambut', 75000, 'Perawatan Rambut', 30, 'Konsultasi warna dengan reservasi online.', false, true),
    (md5('pos-demo:service:6')::uuid, 'Paket Grooming Musiman', 185000, 'Paket Barber', 60, 'Contoh paket musiman yang sudah nonaktif.', true, false)
ON CONFLICT (id) DO NOTHING;
