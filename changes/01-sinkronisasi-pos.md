# C01 · Perbaikan sesi, transaksi, dan shift kas

**Tanggal dan waktu** 23 Desember 2026

## Rangkuman non-teknis

Kasir bisa mencatat penjualan saat internet putus. AuraDesk mengirim catatan saat internet kembali dan kasir sudah masuk. Setiap penjualan dicatat pada giliran kerja kasir yang melayaninya.

## Detail perubahan

**Ringkasan** POS dan service worker memakai sesi Supabase yang sama untuk mengirim antrean offline. Penjualan mencatat ID shift dan jumlah item. Buka dan tutup shift bisa dikirim ulang tanpa membuka kembali shift yang sudah ditutup.

## Login dan akses data

- Login online memerlukan sesi Supabase yang valid dari fungsi `authenticate`. Permintaan aplikasi dan service worker memakai sesi terminal sesuai peran, sehingga operasi owner seperti menambah layanan mendapat izin yang sesuai.
- Sesi baru memakai kunci perangkat yang disimpan di IndexedDB. Sesi lama yang masih bisa dibaca disimpan ulang saat dibuka. Penyimpanan sesi baru bisa digunakan tanpa `VITE_AUTH_SESSION_SECRET`.
- Pemuatan data menunggu login. Pemeriksaan integritas database hanya dijalankan saat owner atau manager online. Log rutin dikurangi, sementara peringatan dan kegagalan tetap dicatat.

## Antrean offline

- Halaman dan service worker memakai mesin sinkronisasi yang sama. Pengiriman dipicu ketika koneksi kembali atau ada perubahan baru saat pengguna sudah login dan online. Hasil dari service worker memperbarui antrean dan data yang ditampilkan.
- Antrean menunggu sesi Supabase yang valid. Data dihapus dari antrean setelah server mengakuinya. Konflik, data yang gagal dibaca, dan jenis perubahan yang tidak didukung masuk karantina. Percobaan ulang dari karantina menjaga data jika ID antrean sudah terpakai.
- Pelanggan dan transaksi dari penyimpanan lama disalin satu kali per entri tanpa menghapus database asal. Penghapusan paksa IndexedDB saat aplikasi dibuka sudah dihilangkan.
- Service worker menunggu hasil navigation preload, mencoba jaringan untuk navigasi, dan memakai halaman tersimpan ketika jaringan gagal. REST dan endpoint API tetap menggunakan jaringan.

## Shift kas dan rincian transaksi

- POS memuat shift terbuka untuk operator yang sedang login dan tidak membuka ulang shift yang penutupannya masih menunggu sinkronisasi. Form menerima saldo nol, menolak saldo negatif, dan menampilkan kegagalan penyimpanan.
- Buka dan tutup shift disimpan sebagai entri antrean terpisah. Penutupan menunggu shift dan transaksi yang tertunda. Pengiriman ulang pembukaan tidak mengubah shift yang sudah ditutup.
- Migrasi menyimpan nama operator dan jumlah item. Jumlah harus positif, dengan nilai awal satu untuk data lama. Perhitungan subtotal memperhitungkan jumlah item. Transaksi baru menyimpan ID shift, termasuk saat dikirim dari antrean.
- Setelah kolom nama operator tersedia, sinkronisasi dapat memulihkan pembukaan shift yang dikarantina akibat kolom tersebut belum ada, termasuk perubahan terkait yang memenuhi syarat.

## Batas yang masih ditemukan

- Foto bukti offline masih dikirim sebagai Base64 ke kolom 512 karakter. Profil pelanggan masih dapat gagal karena kolom `email` dan `customer_type` belum ada pada skema lokal.
- Login offline masih memerlukan login online kembali sebelum antrean dapat dikirim. Checkout masih memakai beberapa operasi database dan perhitungan kas per shift belum diselesaikan.
