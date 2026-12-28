# C24 · Total belanja pelanggan dan ringkasan menurut WIB

**Tanggal dan waktu** 28 Desember 2026, 12.44 WIB

## Rangkuman non-teknis

Pemilik bisa melihat total belanja pelanggan dan jumlah janji temu yang jatuh hari ini. Grafik pendapatan harian mencakup 24 jam waktu Jakarta, termasuk saat perangkat memakai zona waktu lain.

## Detail perubahan

**Ringkasan** Total belanja pelanggan tampil dari database. Ringkasan reservasi dan grafik harian memakai tanggal Jakarta.

- Kartu **Cumulative Spend** menjumlahkan total belanja pelanggan dari Supabase.
- **Reservasi Hari Ini** hanya menghitung janji temu pada tanggal hari ini di WIB.
- Grafik **Hari** mencakup pukul 00.00–23.59 WIB. Penjualan dari antrean hari ini ikut tampil dan dihitung satu kali.

Uji di Edge dengan zona waktu Los Angeles memastikan grafik tetap memakai WIB. Uji unit mencakup batas pergantian hari dan penjualan yang sudah tercatat di server.
