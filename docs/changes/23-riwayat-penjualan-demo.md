# C23 · Riwayat penjualan demo untuk Dashboard

**Tanggal dan waktu** 28 Desember 2026, 11.08 WIB

## Rangkuman non-teknis

Pemilik bisa berlatih membaca grafik pendapatan dengan contoh penjualan dari hari ramai, hari sepi, dan bulan-bulan sebelumnya. Contohnya mencakup beberapa cara bayar serta nota yang dibatalkan.

## Detail perubahan

**Ringkasan** Demo lokal menambah riwayat penjualan untuk mencoba grafik pendapatan harian, mingguan, bulanan, dan tahunan.

- Enam minggu terakhir berisi hari ramai, hari sepi, dan hari tanpa penjualan. Sampel bulanan mencakup tahun berjalan dan tiga tahun kalender sebelumnya. Tanggal mengikuti waktu Jakarta (WIB).
- Nota mencakup tunai, QRIS, transfer, diskon, dan pembatalan. Ada transaksi tamu, pelanggan di tiga tingkat loyalitas, nota dengan beberapa layanan, dan shift dengan selisih kas.
- Fresh run mengisi data tambahan setelah demo dasar. Pada Docker lokal yang sedang berjalan, `docker compose run --rm --no-deps migrate` menambahkan riwayat sekali tanpa reset. [Seed riwayat](../../supabase/docker/demo-dashboard-history.sql)

Verifikasi pada 28 Desember 2026 menghasilkan 880 nota tambahan pada 155 tanggal. Kelima tampilan grafik pendapatan menampilkan data di Edge. Uji ulang seed memastikan nota lama tetap tersimpan dan jumlah nota tambahan tetap sama.
