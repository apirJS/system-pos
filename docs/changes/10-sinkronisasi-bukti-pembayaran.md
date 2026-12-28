# C10 · Perbaikan sinkronisasi bukti pembayaran

**Tanggal dan waktu** 23 Desember 2026, 14.44 WIB

## Rangkuman non-teknis

Saat internet putus, kasir bisa menambahkan foto bukti transfer atau pembayaran lewat kode QR. AuraDesk menyimpan foto di perangkat, lalu mengirimnya bersama nota saat kembali terhubung.

## Detail perubahan

**Ringkasan** Bukti transfer dan QRIS yang dilampirkan saat offline ikut tersinkron saat koneksi kembali.

- Aplikasi mengompresi bukti baru sebelum menyimpannya di antrean lokal. Saat sinkronisasi, gambar diunggah ke bucket privat `transaction-receipts` dan transaksi menyimpan path file.
- Percobaan ulang memakai path dan ID item yang sama agar foto dan item transaksi tidak diduplikasi. Transaksi yang dikarantina karena gambar melebihi batas 512 karakter dikembalikan ke antrean saat sinkronisasi berikutnya.
- Migrasi mengizinkan kasir dan pemilik mengunggah bukti. Bucket menerima gambar lama hingga 5 MiB agar transaksi tertunda dapat dipulihkan.
