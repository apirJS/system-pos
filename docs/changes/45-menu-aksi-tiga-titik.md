# C45 · Menu tiga titik untuk nota dan antrean walk-in

**Tanggal dan waktu** 29 Desember 2026, 12.42 WIB

## Rangkuman non-teknis

Kolom **Aksi** pada riwayat transaksi dan antrean walk-in kini berisi satu tombol tiga titik. Tekan tombol itu untuk melihat tindakan yang tersedia pada baris tersebut.

| Tabel | Isi menu |
| --- | --- |
| Riwayat Transaksi | **Lihat / Cetak** untuk membuka struk. **Void** atau **Refund** muncul jika nota memenuhi syarat. [Tabel nota](../../src/components/sales/TransactionTable.tsx) |
| Antrean Walk-in | **Mulai** setelah memilih kapster untuk tamu yang menunggu. **Bayar** membuka Terminal POS setelah layanan dimulai. **Batalkan** tersedia pada kedua status. [Antrean](../../src/views/WalkInView.tsx) |

Kedua tabel memakai menu yang sama. Menu terbuka di luar batas tabel agar tindakannya tetap terlihat di dekat tepi layar. Tekan Escape atau klik di luar menu untuk menutupnya. [Komponen menu](../../src/components/layout/TableActions.tsx)

## Pengujian

Tes Edge di localhost mencakup tampilan menu pada ponsel dan desktop, pembukaan struk dan dialog void, serta alur mulai, bayar, dan batalkan antrean. Pemeriksaan tipe lulus.
