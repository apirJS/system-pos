# C35 · Ekspor laporan dan rekap shift lama

**Tanggal dan waktu** 28 Desember 2026, 17.05 WIB

## Rangkuman non-teknis

Pemilik bisa mengunduh pendapatan, transaksi, komisi, dan rekap shift sebagai CSV yang dapat dibuka di Excel. Rekap shift lama menunjukkan siapa yang bertugas, kas yang seharusnya ada, uang yang dihitung, dan selisihnya.

## Detail perubahan

- **Dashboard** mengunduh data grafik sesuai periode yang dipilih.
- **Riwayat Transaksi** mengunduh transaksi dan komisi sesuai tanggal WIB. Tip dicatat terpisah. Refund mengurangi komisi dan tip pada tanggal pengembalian.
- **Rekap Shift Lama** ada di Riwayat Transaksi. Pilih rentang tanggal tutup shift untuk melihat saldo awal, kas keluar, refund tunai, kas seharusnya, kas terhitung, dan selisih.

[Rekap shift](../../src/components/ShiftHistory.tsx) · [Ekspor CSV](../../src/lib/reportCsv.ts)

Unduhan komisi dan daftar shift lama diuji di Edge. Tes unit memeriksa format CSV, penanganan teks yang menyerupai rumus, dan laporan yang melampaui satu halaman data.
