# Docker lokal dan data demo

**Tanggal dan waktu** 23 Desember 2026

**Ringkasan** Docker Compose menyiapkan AuraDesk dan Supabase lokal, menjalankan migrasi, dan mengisi akun serta data demo untuk uji manual. Skrip reset dapat membangun ulang lingkungan dari kondisi kosong.

- Docker Compose menjalankan AuraDesk, PostgreSQL, Auth, REST, Storage, dan Edge Functions. Nginx menyediakan satu alamat lokal untuk aplikasi dan API, termasuk telemetri. Port bawaan adalah 8080 dan hanya dibuka pada loopback.
- Layanan migrasi menyiapkan skema, menjalankan migrasi berurutan, dan mencatat hasilnya agar mulai ulang tidak menerapkan ulang file yang sama. Inisialisasi juga menyiapkan keanggotaan peran database dan akun terminal untuk login lokal.
- Seed lokal menyediakan akun owner dan kasir, layanan, terapis, pelanggan, diskon, reservasi, shift, dan penjualan tunai, QRIS serta transfer. Data mencakup contoh transaksi batal, tingkat loyalitas, dan selisih kas untuk uji manual.
- Panduan mulai cepat ada di [README](../README.md). Akun demo dan cara reset ada di [ACCOUNTS.md](../ACCOUNTS.md). Dari root repo, `sh scripts/fresh-run.sh` menghapus volume database dan bukti pembayaran lokal, lalu membangun ulang aplikasi dan mengisi data demo.
