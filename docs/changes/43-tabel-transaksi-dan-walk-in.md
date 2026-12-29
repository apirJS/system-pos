# C43 · Tabel riwayat transaksi dan antrean walk-in

**Tanggal dan waktu** 29 Desember 2026, 11.55 WIB

## Rangkuman non-teknis

Kasir kini bisa melihat nota dan antrean walk-in dalam tabel. Nama, status, dan nominal punya kolom sendiri sehingga data lebih mudah dipindai. Di ponsel, setiap baris menampilkan label di samping nilainya agar bisa dibaca tanpa menggeser layar ke kanan.

| Halaman | Tampilan |
| --- | --- |
| Riwayat Transaksi | Daftar nota tampil di atas laporan, dengan kolom waktu, nomor nota, pelanggan, pembayaran, total, status, dan aksi. Refund harian memiliki tabel sendiri. [Riwayat](../../src/views/SalesHistoryView.tsx) · [Tabel nota](../../src/components/sales/TransactionTable.tsx) |
| Antrean Walk-in | Tabel menampilkan urutan, tamu, layanan, status, kapster, dan aksi. Nama kapster terlihat setelah layanan dimulai. [Antrean](../../src/views/WalkInView.tsx) |

Tombol halaman, cetak nota, void, refund, dan aksi antrean tersedia di tampilan baru. Unduhan CSV tetap memuat semua data pada tanggal terpilih.

Pilih tombol tiga titik di kolom **Aksi** untuk membuka tindakan pada setiap baris. [C45 · Menu tiga titik](45-menu-aksi-tiga-titik.md)

## Pengujian

Sebanyak 14 tes tampilan lulus di Edge. Pengujian mencakup lebar layar 320–1440 piksel, pembukaan nota dan dialog void, unduhan CSV, serta aksi mulai dan batalkan antrean. Seluruh 97 tes unit dan pemeriksaan tipe juga lulus.
