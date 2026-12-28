# C33 · Bayar campur, diskon manual, tip, dan pesanan terbuka

**Tanggal dan waktu** 28 Desember 2026, 17.05 WIB

## Rangkuman non-teknis

Pelanggan bisa membayar sebagian tunai dan sisanya lewat QRIS atau transfer. Kasir bisa memberi potongan harga, mencatat tip untuk kapster yang melayani, atau menyimpan pesanan untuk dilanjutkan nanti.

## Detail perubahan

| Fitur | Cara pakai |
| --- | --- |
| Bayar campur | Pilih **Campur** dan isi nominal pada minimal dua metode. Jumlahnya harus sama dengan total. Jika ada pembayaran tunai, kembalian dihitung dari bagian tunai. |
| Diskon manual | Buka **Diskon manual dan tip**. Isi potongan dalam rupiah. Diskon pelanggan dan diskon manual dibatasi subtotal. |
| Tip | Isi tip dan pilih salah satu kapster pada nota. Tip tampil di struk dan rekap kapster. Tip dipisah dari pendapatan toko. |
| Pesanan terbuka | Pilih **Simpan Pesanan Terbuka**. Buka kembali dari **Pesanan Terbuka** pada browser dan akun kasir yang sama. Barang belum memotong stok sebelum dibayar. |

Layanan tetap bisa dibayar offline. Pembayaran campur yang memakai QRIS atau transfer mengikuti aturan bukti pembayaran offline. Penjualan produk memerlukan koneksi untuk memeriksa stok. [Aturan checkout](../../supabase/migrations/20261228020000_checkout_options.sql) · [Uji SQL](../../supabase/tests/checkout_options.sql)

Di Edge, pesanan tetap tersedia setelah halaman dimuat ulang. Nota campuran dengan diskon dan tip tersimpan. Bayar campur saat offline tersinkron melalui service worker setelah terhubung. Tes SQL memeriksa nominal, penerima tip, dan saldo laci.
