# C38 · Dashboard bisa dibuka setelah pembaruan

**Tanggal dan waktu** 28 Desember 2026, 17.27 WIB

## Rangkuman non-teknis

Setelah pembaruan, aplikasi bisa gagal terbuka karena browser masih menyimpan ringkasan penjualan dari versi sebelum fitur refund. Aplikasi sekarang memuat ringkasan yang sesuai. Nota dan antrean transaksi tetap tersedia.

## Detail perubahan

Ringkasan penjualan di IndexedDB memakai versi baru khusus Dashboard. Versi lama belum menyimpan data untuk grafik pendapatan per jam sesudah fitur refund ditambahkan. Saat aplikasi membaca versi lama, grafik mencoba membuka daftar yang belum tersedia dan menghentikan tampilan. [Data Dashboard](../../src/hooks/useDashboardData.ts)

Tes Edge memasukkan ringkasan versi lama ke IndexedDB, lalu memuat ulang halaman, masuk, dan membuka grafik pendapatan. [Uji dashboard](../../tests/responsive-layout.spec.ts)

Tujuh tes Playwright lulus di Edge pada versi Docker. Pemeriksaan tipe, lint, dan 97 tes unit juga lulus.
