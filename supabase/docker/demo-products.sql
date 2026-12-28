INSERT INTO public.products (id, name, sku, category, sell_price, stock) VALUES
    (md5('pos-demo:product:pomade')::uuid, 'Pomade Matte', 'RTL-001', 'Penataan rambut', 65000, 15),
    (md5('pos-demo:product:clay')::uuid, 'Hair Clay', 'RTL-002', 'Penataan rambut', 75000, 8),
    (md5('pos-demo:product:shampoo')::uuid, 'Sampo Kulit Kepala', 'RTL-003', 'Perawatan rambut', 50000, 12),
    (md5('pos-demo:product:oil')::uuid, 'Minyak Janggut', 'RTL-004', 'Perawatan janggut', 55000, 4),
    (md5('pos-demo:product:comb')::uuid, 'Sisir Saku', 'RTL-005', 'Aksesori', 25000, 0),
    (md5('pos-demo:product:tonic')::uuid, 'Hair Tonic', 'RTL-006', 'Perawatan rambut', 70000, 10)
ON CONFLICT DO NOTHING;
