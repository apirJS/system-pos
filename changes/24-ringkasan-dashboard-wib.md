# C24 · Total belanja pelanggan dan ringkasan menurut WIB

**Tanggal dan waktu** 28 Desember 2026, 12.44 WIB

**Ringkasan** Total belanja pelanggan tampil dari database. Ringkasan reservasi dan grafik harian memakai tanggal Jakarta.

- Kartu **Cumulative Spend** menjumlahkan total belanja pelanggan dari Supabase.
- **Reservasi Hari Ini** hanya menghitung janji temu pada tanggal hari ini di WIB.
- Grafik **Hari** mencakup pukul 00.00–23.59 WIB. Penjualan dari antrean hari ini ikut tampil dan dihitung satu kali.

Uji di Edge dengan zona waktu Los Angeles memastikan grafik tetap memakai WIB. Uji unit mencakup batas pergantian hari dan penjualan yang sudah tercatat di server.
