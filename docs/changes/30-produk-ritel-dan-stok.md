# C30 · Produk ritel dan stok barang

**Tanggal dan waktu** 28 Desember 2026, 15.45 WIB

## Rangkuman non-teknis

Pemilik bisa menambah, mengubah, mencari, dan menghapus produk dari daftar jual. Kasir bisa menjual pomade atau sampo bersama potong rambut dalam satu nota. Jumlah barang otomatis berkurang saat penjualan selesai dan kembali jika nota dibatalkan dengan PIN pemilik.

## Detail perubahan

- Buka **Produk Ritel** dari menu utama atau menu **Lainnya** di ponsel. Gunakan pencarian nama, SKU, atau kategori. Kartu produk menampilkan harga dan stok. Kasir dapat melihat katalog, sedangkan pemilik dapat mengubahnya.
- Terminal POS memiliki pilihan **Layanan** dan **Produk**. Produk memakai keranjang, diskon, pembayaran, dan struk yang sama. Kapster dan komisi berlaku untuk baris layanan.
- Penjualan produk dimulai saat internet tersedia. Database memeriksa harga dan stok saat menyimpan nota. Jika stok kurang, seluruh nota ditolak. Pengiriman ulang nota yang sudah tersimpan tidak memotong stok lagi.
- Menghapus produk dari katalog mempertahankan rincian pada nota lama. Enam produk contoh tersedia di Docker lokal, termasuk satu barang yang stoknya habis.

## Verifikasi

Uji PostgreSQL memeriksa izin pemilik dan kasir, penjualan campuran, penolakan stok kurang, pengiriman ulang, dan pengembalian stok setelah nota dibatalkan. Uji Edge mencakup pencarian, tambah, edit, hapus, pembatasan saat internet putus, dan struk dari riwayat. Tampilan diperiksa pada lebar 320, 768, dan 1440 px. [Migrasi produk](../../supabase/migrations/20261228010000_retail_products.sql) · [Data contoh lokal](../../supabase/docker/demo-products.sql) · [Tes stok dan izin](../../supabase/tests/retail_products.sql)
