# C19 · Validasi nominal shift dan tampilan tutup shift

**Tanggal dan waktu** 28 Desember 2026, 09.29.02 WIB

## Rangkuman non-teknis

Saat membuka atau menutup giliran kerja, kasir langsung diberi tahu jika angka yang dimasukkan keliru, misalnya jumlah di bawah nol. Formulir tutup giliran tampil sama dari halaman kasir maupun halaman ringkasan toko.

## Detail perubahan

**Ringkasan** Batas nominal kas diperiksa sebelum shift dibuka atau ditutup. POS dan Dashboard memakai dialog tutup shift yang sama.

- Saldo awal dan uang fisik saat tutup shift menerima Rp0 hingga Rp9.999.999.999,99 dengan maksimal dua angka desimal. Masukkan `341000,50` untuk Rp341.000,50.
- Nilai di luar batas atau format yang salah menampilkan pesan di bawah kolom. Penyimpanan dan penambahan ke antrean offline menunggu isian yang valid.
- Dialog tutup shift di POS dan Dashboard memakai ukuran, kolom nominal, dan tombol yang sama. Dashboard menampilkan saldo awal, kas yang diharapkan, selisih, dan kotak konfirmasi.
- Tiga dokumen dipindahkan ke `docs/`. [Akun demo](../docs/ACCOUNTS.md) · [Perbandingan versi](../docs/BEFORE_AFTER.md) · [Checklist pengembangan](../docs/PROGRESS_CHECKLIST.md)
