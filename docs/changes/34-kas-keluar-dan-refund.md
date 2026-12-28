# C34 · Kas keluar dan refund lintas hari

**Tanggal dan waktu** 28 Desember 2026, 17.05 WIB

## Rangkuman non-teknis

Kasir bisa mencatat pengeluaran dari laci, misalnya untuk membeli perlengkapan. Pemilik bisa mencatat pengembalian dana penuh untuk nota hari sebelumnya. Nota asli tetap tersedia di riwayat.

## Detail perubahan

- **Kas Keluar** di Terminal POS menyimpan nominal dan alasan. Sistem mengurangi saldo laci shift yang sedang berjalan.
- Untuk refund, buka **Riwayat Transaksi** pada tanggal nota lama. Pemilik membutuhkan koneksi, shift aktif, alasan, dan PIN persetujuan. Pemilik mengembalikan dana sesuai metode bayar semula, lalu mencatat refund di AuraDesk.
- Refund tunai mengurangi kas shift saat refund dilakukan. Stok produk yang dikembalikan bertambah. Pendapatan dikoreksi pada tanggal refund. Void hari transaksi tetap tersedia.

[Aturan kas dan refund](../../supabase/migrations/20261228030000_cash_out_and_refunds.sql) · [Uji SQL](../../supabase/tests/cash_out_and_refunds.sql)

Kas keluar dan refund dari riwayat diuji di Edge. Tes SQL memeriksa PIN, akses pemilik, saldo laci, pengembalian stok, dan pengiriman ulang.
