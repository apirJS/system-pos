# C13 · MVP Barbershop Tahap 1

**Tanggal dan waktu** 23 Desember 2026, 15.57 WIB

## Rangkuman non-teknis

Kasir bisa mencatat pelanggan yang datang langsung, melihat kursi yang terisi, dan memilih kapster untuk tiap layanan. Setelah pelanggan membayar, kasir bisa mencetak struk atau menyiapkannya untuk dikirim lewat WhatsApp. Pemilik bisa melihat komisi dan memakai kode pribadi untuk menyetujui pembatalan nota.

## Detail perubahan

**Ringkasan** AuraDesk melengkapi alur kasir barbershop dari antrean walk-in sampai pembayaran, struk, komisi, dan void.

- Tema dan profil Fenina Barbershop tetap dipakai. Tablet mendatar menampilkan navigasi ikon, katalog, dan keranjang. Tablet tegak menggunakan ringkasan bayar di bagian bawah, dengan target sentuh minimal 48 px.
- Kasir memilih kapster per layanan, termasuk membagi beberapa layanan sejenis ke kapster berbeda. Owner mengatur persentase komisi di **Manajemen Pengguna → Daftar Barber**. Laporan komisi hari ini ada di **Riwayat Transaksi**. Diskon dibagi proporsional ke setiap baris dan nota void dikecualikan.
- **Antrean Walk-in** menampilkan tamu yang menunggu, kursi yang terisi, dan tombol bayar untuk tamu yang sedang dilayani.
- Kas shift dihitung dari saldo awal dan pembayaran tunai yang selesai pada shift itu. Nota menyimpan nomor transaksi, waktu transaksi, harga, kuantitas, potongan, pembayaran, dan kembalian.
- **Riwayat Transaksi** memakai tanggal WIB, menyediakan cetak ulang dan void di hari yang sama. Owner mengatur PIN enam digit di **Pengaturan & Sinkronisasi**. Void memerlukan koneksi, PIN, dan alasan.
- Struk dapat dikirim ke printer ESC/POS dengan BLE yang kompatibel pada lebar 58/80 mm. Chrome Android memerlukan HTTPS untuk penggunaan dari tablet. Cetak browser tersedia sebagai cadangan. Tombol **Kirim Struk WA** membuka chat dengan isi struk siap dikirim.
