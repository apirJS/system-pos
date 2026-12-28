# C21 · Waktu data demo lokal

**Tanggal dan waktu** 28 Desember 2026, 10.44 WIB

## Rangkuman non-teknis

Setiap kali latihan dimulai dari awal, tanggal janji temu dan nota contoh mengikuti waktu Jakarta saat itu. Pengguna bisa langsung mencoba jadwal kemarin, hari ini, dan besok.

## Detail perubahan

**Ringkasan** Fresh run mengisi demo Fenina Barbershop berdasarkan tanggal dan jam saat reset di Jakarta (WIB).

- Docker menjalankan migrasi skema, lalu mengisi akun lokal, katalog, dan data demo. Akun contoh lama, layanan contoh lama, dan shift bawaan yang terbuka dihapus dari proses ini. Akun Owner dan Kasir tersedia untuk login. [Panduan akun demo](../docs/ACCOUNTS.md)
- Janji temu hari ini memakai jam sekitar waktu reset dalam rentang 09.00–17.00 WIB. Shift demo hari ini ditutup pada waktu reset. Riwayat hari ini memuat tunai, QRIS, transfer, dan dua nota batal. Penjualan hari sebelumnya tersedia untuk uji laporan.
- POS memakai identitas pengguna yang masuk saat membuka shift atau menyimpan transaksi. Pengujian dengan Docker terpisah dapat memakai `COMPOSE_PROJECT_NAME` dan `POS_PORT`. [Skrip fresh run](../scripts/fresh-run.sh)

Dua reset di Docker terpisah menghasilkan waktu seed baru. Data yang terisi mencakup 6 layanan, 15 shift, 52 transaksi, dan 6 janji temu. Kedua akun demo bisa masuk dan melihat riwayat hari ini.
