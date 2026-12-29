# C44 · Perbaikan gulir tampilan aplikasi

**Tanggal dan waktu** 29 Desember 2026, 12.42 WIB

## Rangkuman non-teknis

Saat menggulir jadwal kapster, header dan menu samping tetap terlihat. Baris terakhir dan tombol untuk pindah halaman bisa dijangkau. Saat berpindah menu, halaman tujuan dibuka dari bagian paling atas.

## Perubahan

- Area aplikasi mengikuti ukuran layar. Isi halaman dan daftar menu samping bisa digulir di areanya masing-masing. [Tampilan aplikasi](../../src/App.tsx) · [Menu samping](../../src/components/NavigationGroups.tsx)

## Pengujian

Tes Edge memeriksa jadwal pada lebar 320, 768, 1024, dan 1534 piksel. Tes mencakup akses ke tombol halaman jadwal, posisi header dan menu saat digulir, serta posisi halaman saat berpindah menu.
