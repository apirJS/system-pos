# C22 · Tanggal jadwal barber mengikuti WIB

**Tanggal dan waktu** 28 Desember 2026, 10.53 WIB

## Rangkuman non-teknis

Jadwal langsung membuka hari ini menurut waktu Jakarta. Kasir bisa berpindah hari atau melihat satu minggu penuh. Janji temu baru mengikuti tanggal yang sedang dibuka.

## Detail perubahan

**Ringkasan** Jadwal barber dibuka pada tanggal hari ini di Jakarta. Tampilan harian dan mingguan menampilkan janji temu sesuai tanggalnya.

- Teks tetap `24 Okt 2023` diganti dengan tanggal WIB. Panah berpindah satu hari di **Lanes Hari** atau satu minggu di **Agenda Minggu**. Agenda mingguan mengelompokkan janji temu dari Senin sampai Minggu.
- **New Booking** memakai tanggal yang dipilih. Aplikasi memeriksa bentrok kapster pada tanggal tersebut dan menyimpan jam WIB sebagai waktu yang setara dalam UTC.
- Setelah fresh run, seed menyediakan satu janji selesai pada hari sebelumnya, empat janji pada hari reset, dan satu janji terjadwal pada hari berikutnya. Data tersebut sekarang terlihat pada tanggalnya masing-masing. [C21 · Data demo lokal](21-waktu-data-demo-lokal.md)

Empat tes Edge lulus. Tes kalender memeriksa pergantian hari dan minggu, pemisahan janji per tanggal, serta waktu yang dikirim saat menyimpan booking. Tanggal dan navigasi harian juga diperiksa dengan data demo lokal. [Tes kalender](../../tests/responsive-layout.spec.ts)
