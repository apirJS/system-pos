# C12 · Perbaikan sinkronisasi shift kasir

**Tanggal dan waktu** 23 Desember 2026, 15.23 WIB

**Ringkasan** Transaksi yang tertahan karena shift kasir belum ada di Supabase dapat disinkronkan kembali jika data pembukaan shift asli masih tersedia.

- Antrean transaksi menyimpan data pembukaan shift. Sinkronisasi memastikan shift tersedia di server sebelum mengunggah bukti pembayaran dan menyimpan transaksi.
- Transaksi lama dengan error `23503` dicoba ulang otomatis saat shift asli ditemukan di server atau berhasil dipulihkan dari data lokal. Jika data pembukaan sudah hilang, transaksi tetap tersimpan di karantina.
