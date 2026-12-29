# C05 · Docker lokal dan data demo

**Tanggal dan waktu** 23 Desember 2026

## Rangkuman non-teknis

Tim bisa mencoba AuraDesk di komputer sendiri dengan akun, jadwal, dan nota contoh. Untuk mulai dari awal, tim bisa menghapus data latihan dan mengisi ulang contoh yang disediakan.

## Detail perubahan

**Ringkasan** Docker Compose menyiapkan AuraDesk dan Supabase lokal, menjalankan migrasi, dan mengisi akun serta data demo untuk uji manual. Skrip reset dapat membangun ulang lingkungan dari kondisi kosong.

- Docker Compose menjalankan AuraDesk, PostgreSQL, Auth, REST, Storage, dan Edge Functions. Nginx menyediakan satu alamat lokal untuk aplikasi dan API, termasuk telemetri. Port bawaan adalah 8080 dan hanya dibuka pada loopback.
- Layanan migrasi menyiapkan skema, menjalankan migrasi berurutan, dan mencatat hasilnya agar mulai ulang tidak menerapkan ulang file yang sama. Inisialisasi juga menyiapkan keanggotaan peran database dan akun terminal untuk login lokal.
- Seed lokal menyediakan akun owner dan kasir, layanan, terapis, pelanggan, diskon, reservasi, shift, dan penjualan tunai, QRIS serta transfer. Data mencakup contoh transaksi batal, tingkat loyalitas, dan selisih kas untuk uji manual.
- Dari root repo, `sh scripts/fresh-run.sh` menghapus volume database dan bukti pembayaran lokal, lalu membangun ulang aplikasi dan mengisi data demo. [Panduan mulai cepat](../../README.md) · [Akun demo dan cara reset](../ACCOUNTS.md)
- Saat alamat demo dibuka kembali setelah Fresh Run, browser membersihkan data demo lama dan membuka halaman masuk secara otomatis. [C46 · Reset sesi demo lokal](46-reset-sesi-demo-lokal.md)
