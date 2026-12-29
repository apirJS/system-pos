# C40 · Pemisahan halaman dan komponen frontend

**Tanggal dan waktu** 29 Desember 2026, 09.25 WIB

## Rangkuman non-teknis

Kode tiap layar kini lebih mudah ditelusuri. Bagian seperti formulir janji temu, grafik pendapatan, dan keranjang kasir punya file sendiri. Pengembang dapat membuka bagian yang terkait langsung dengan layar atau tindakan yang sedang dikerjakan.

## Struktur kode

| Lokasi | Isi |
| --- | --- |
| [`src/App.tsx`](../../src/App.tsx) | Menyiapkan sesi dan navigasi serta memilih halaman aktif. |
| [`src/views/`](../../src/views/) | Menyusun halaman seperti Terminal POS, Dashboard, Janji Temu, dan Pengaturan. |
| [`src/components/`](../../src/components/) | Menampilkan bagian antarmuka sesuai fitur, seperti formulir, tabel, grafik, dan dialog. |
| [`src/hooks/`](../../src/hooks/) | Mengelola state React, data toko, sesi sinkronisasi, dan alur formulir. |
| [`src/lib/posCheckout.ts`](../../src/lib/posCheckout.ts) | Menyusun data transaksi dan menyimpan nota ke Supabase atau antrean offline. |

| Area | Tanggung jawab yang dipisah |
| --- | --- |
| Aplikasi | Header, navigasi ponsel, peringatan sistem, pengaturan, dan pemuatan data toko. [Layout](../../src/components/layout/) · [Sinkronisasi aplikasi](../../src/hooks/useAppSync.ts) |
| Terminal POS | Shift, pesanan terbuka, bukti pembayaran, data pelanggan setelah pembayaran, dan tampilan keranjang. [Alur POS](../../src/hooks/pos/) · [Komponen POS](../../src/components/pos/) |
| Dashboard dan janji temu | Grafik pendapatan, layanan terfavorit, ringkasan, penutupan shift, kalender, formulir, dan detail janji. [Dashboard](../../src/components/dashboard/) · [Janji temu](../../src/components/appointments/) |
| Pengelolaan toko | Tabel dan formulir pelanggan, kartu dan formulir layanan, serta pengelolaan staf dan kapster. [Pelanggan](../../src/components/customers/) · [Layanan](../../src/components/catalog/) · [Staf dan kapster](../../src/components/users/) |
| Riwayat dan sinkronisasi | Laporan komisi, dialog void dan refund, antrean aktif, karantina, serta metrik sinkronisasi. [Riwayat](../../src/components/sales/) · [Antrean](../../src/components/sync/) |

## Pengujian

- Lint dan pemeriksaan tipe lulus. Oxlint melaporkan 15 peringatan dependensi Hook. Seluruh 97 tes unit dan build produksi lulus.
- Playwright di Edge memberikan hasil yang sama pada commit awal `7a25e36` dan hasil refaktor. Sebanyak 11 dari 23 tes lulus, termasuk seluruh tujuh tes tampilan responsif, navigasi, dan kalender. Dua belas tes yang sama gagal pada rangkaian checkout dan simulasi jaringan.
