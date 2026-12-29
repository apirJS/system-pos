# C41 · Paginasi tabel dan daftar

**Tanggal dan waktu** 29 Desember 2026, 11.36 WIB

## Rangkuman non-teknis

Daftar panjang kini dibagi menjadi beberapa halaman. Contohnya, daftar 24 pelanggan menampilkan pelanggan 1–10 terlebih dahulu. Tombol panah membuka halaman berikutnya. Saat pencarian atau filter berubah, daftar kembali ke halaman pertama. Tombol halaman muncul hanya jika daftarnya lebih dari satu halaman.

## Bagian yang memakai paginasi

| Bagian              | Data yang dibagi per halaman                                                                     |
| ------------------- | ------------------------------------------------------------------------------------------------ |
| Pelanggan dan staf  | Tabel pelanggan, pengguna, dan kapster                                                           |
| Katalog dan POS     | Daftar layanan dan produk, keranjang, dan pesanan terbuka                                        |
| Jadwal              | Kursi kapster, antrean walk-in, jam jadwal harian, dan janji temu per tanggal di agenda mingguan |
| Riwayat dan laporan | Nota, refund, komisi, shift lama, dan rincian kas keluar serta refund tiap shift                 |
| Sinkronisasi        | Antrean aktif, karantina, dan daftar masalah di panel diagnostik                                 |

Tombol dan penunjuk halaman memakai komponen yang sama. Sistem membagi hasil pencarian atau filter yang sudah dimuat. Jika halaman terakhir kosong setelah penghapusan, daftar pindah ke halaman terakhir yang masih berisi data. [Kontrol halaman](../../src/components/layout/Pagination.tsx) · [Logika paginasi](../../src/hooks/usePagination.ts)

Total penjualan, total komisi, isi struk, dan ekspor CSV mencakup seluruh data terkait.

## Pengujian

- Sebanyak 13 tes paginasi dan tata letak lulus di Edge. Pengujian mencakup lebar layar 320–1440 piksel, pencarian, penghapusan data, total keranjang, dan ekspor CSV.
- Sebanyak 97 tes unit lulus. Pemeriksaan tipe dan build produksi lulus. Lint lulus dengan 15 peringatan dependensi Hook yang sudah ada.
