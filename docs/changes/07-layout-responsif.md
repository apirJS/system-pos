# C07 · Perbaikan layout responsif

**Tanggal dan waktu** 23 Desember 2026, 14.10 WIB

## Rangkuman non-teknis

AuraDesk lebih mudah dipakai di ponsel dan tablet. Di layar kecil, menu pindah ke bawah, keranjang bisa dibuka saat dibutuhkan, dan formulir tetap muat di layar.

## Detail perubahan

**Ringkasan** Tampilan AuraDesk menyesuaikan lebar layar ponsel, tablet, dan komputer tanpa konten terpotong secara horizontal.

- Sidebar tampil pada layar mulai 1280 px. Pada layar yang lebih kecil, navigasi bawah dan menu Lainnya memberi ruang penuh untuk konten.
- Header, kartu statistik, katalog, filter, formulir, dan panel sinkronisasi menyesuaikan lebar yang tersedia. Tabel pelanggan, staf, terapis, dan antrean berubah menjadi daftar berlabel saat ruang terbatas.
- POS menggunakan keranjang yang dapat dibuka dari tombol mengambang pada ponsel dan tablet. Pada desktop, keranjang tetap di samping katalog. Formulir pembayaran, bukti transfer offline, dan modal struk dapat digulir secara vertikal.
- Jadwal terapis menggunakan daftar agenda pada layar kecil atau saat jumlah terapis melebihi empat orang. PWA dapat dibuka dalam orientasi potret maupun lanskap.
- Pengujian responsif mencakup lebar 320, 390, 768, 1024, 1280, dan 1440 px melalui Playwright.
