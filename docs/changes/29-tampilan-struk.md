# C29 · Struk 58 mm dan 80 mm lebih mudah dibaca

**Tanggal dan waktu** 28 Desember 2026, 15.07 WIB

## Rangkuman non-teknis

Kasir bisa melihat layanan, jumlah yang harus dibayar, dan kembalian dalam bagian yang jelas. Angka seperti Rp140.000 terbaca utuh pada kedua ukuran kertas. Susunan yang sama dipakai setelah pelanggan membayar dan saat kasir membuka struk lama.

## Detail perubahan

- Pratinjau dan cetak lewat browser memakai susunan berbagian untuk informasi transaksi, rincian layanan, total, dan pembayaran. Nama panjang bisa turun ke baris berikutnya. Nilai uang tetap utuh dan rata kanan.
- Saat dicetak lewat browser, yang tampil hanya isi struk. Pilih lebar kertas yang sesuai di dialog cetak.
- Teks cetak Bluetooth mengikuti batas lebar 58 mm atau 80 mm. Pesan WhatsApp memakai baris pendek dengan label dan nominal.

Lint dan 94 uji unit lulus. Empat uji Playwright lulus di Edge. Struk dari Riwayat Transaksi diperiksa pada kedua lebar hingga hasil cetak browser. Pengiriman Bluetooth diuji dengan simulasi printer. [Uji tampilan](../../tests/responsive-layout.spec.ts) · [Uji Bluetooth](../../src/components/POSTerminalView.test.ts)
