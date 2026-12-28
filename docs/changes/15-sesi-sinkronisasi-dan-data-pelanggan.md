# C15 · Perbaikan sesi sinkronisasi dan data pelanggan

**Tanggal dan waktu** 23 Desember 2026, 16.37 WIB

## Rangkuman non-teknis

Kasir bisa tetap mencatat penjualan ketika perlu masuk kembali ke akun. Setelah masuk lagi, AuraDesk mengirim catatan yang tertunda. Informasi pelanggan yang diisi setelah bayar juga bisa dihubungkan ke nota yang sesuai.

## Detail perubahan

**Ringkasan** Kasir tetap dapat menyimpan transaksi saat sesi Supabase habis. Pemeriksaan database berjalan dengan sesi Owner yang aktif, dan data pelanggan dari checkout bisa disinkronkan.

- Saat sesi server habis, transaksi masuk antrean lokal. **Masuk kembali untuk sinkronisasi** membuka login tanpa menghapus antrean. Respons `401` pada sinkronisasi tidak mengurangi jatah percobaan ulang.
- Pemeriksaan database hanya dikirim untuk sesi Owner yang valid. Service worker melewati pemberitahuan saat antrean kosong.
- Migrasi menambah `customers.customer_type` dan `customers.email`. Relasi pelanggan ke nota dikirim setelah nota dan pelanggan tersimpan.
- Cache lama untuk kapster, jadwal, walk-in, dan nota dibuang saat IndexedDB diperbarui. Aplikasi memakai skema penyimpanan terkini.
