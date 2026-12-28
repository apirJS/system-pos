# 4. Rekomendasi Pengembangan & Rancangan Tablet Android

Dokumen ini berisi prioritas fitur yang perlu dikerjakan, saran lanjut pakai `lan090/system-pos` atau bikin dari nol, serta gambaran tampilan tablet Android untuk **Kasir** dan **Owner**.

---

## A. Urutan Prioritas Pengerjaan

Perkiraan waktu: **S** = 1-2 hari, **M** = 3-5 hari, **L** = 1-2 minggu.

### Tahap 1: Wajib di Awal (MVP Barbershop)

| Fitur / Perbaikan | Ukuran | Manfaat |
| :--- | :--- | :--- |
| Ganti tema dan profil Barbershop | S | Menghilangkan nuansa salon. |
| Perbaiki bug hitungan uang laci, total belanja, dan nota | S | Laporan omset dan kas shift jadi akurat. |
| Pilih kapster per layanan dan laporan komisi dasar | M | Komisi kapster bisa dihitung otomatis. |
| Papan antrean *walk-in* dan status kursi | M | Memudahkan tamu datang langsung tanpa booking. |
| Riwayat transaksi hari ini dan *void* wajib PIN Owner | M | Cegah kecurangan dan mudah cetak ulang nota. |
| Cetak struk Bluetooth (58mm/80mm) dan kirim WA | M | Cetak cepat di tablet tanpa dialog print browser. |
| Rapikan tampilan tablet (tombol min. 48px) | M | Tidak sempit dan mengurangi salah pencet. |

### Tahap 2: Pelengkap Penting

Status implementasi tersedia di checklist. [Cek Tahap 2](../PROGRESS_CHECKLIST.md#tahap-2--pelengkap-penting)

| Fitur / Perbaikan | Ukuran | Manfaat |
| :--- | :--- | :--- |
| Produk ritel, stok barang, dan tombol edit layanan | M | Stok pomade dan barang fisik terpantau. |
| Bayar campur (*split payment*), diskon manual, dan *open bill* | M | Lebih fleksibel saat pelanggan bayar. |
| Catatan tip kapster dan kas keluar (*petty cash*) | S | Uang tip dan pengeluaran kecil terpisah rapi. |
| Unduh laporan (CSV/Excel) dan rekap shift lama | S | Memudahkan tutup buku dan hitung gaji. |
| Kunci layar PIN dan ganti kasir cepat | S | Tidak perlu ketik ulang email dan password. |
| Pengembalian dana (*refund*) lintas hari | S | Terpisah rapi dari *void* di hari yang sama. |

### Tahap 3: Pengembangan Lanjutan

| Fitur / Perbaikan | Ukuran | Manfaat |
| :--- | :--- | :--- |
| Banyak cabang (*multi-outlet*) | L | Siap jika nanti buka cabang baru. |
| Analitik jam sibuk dan pelanggan balik lagi | M | Bantu atur jadwal masuk kapster. |
| QRIS dinamis otomatis | L | Tidak perlu cek mutasi manual. |

### Disederhanakan atau Ditunda
- **Diagnostik teknis yang rumit:** disederhanakan saja jadi status sinkron biasa.
- **Menu inspeksi antrean di Kasir:** dihapus dari layar kasir agar tidak membingungkan.
- **Akun login khusus Kapster:** ditunda dulu, cukup daftar nama di Tahap 1.

---

## B. Lanjut Modifikasi atau Bikin dari Nol?

**Rekomendasi: Modifikasi Terarah (*Selective Fork*), bukan bikin dari nol.**

- **Pertahankan:** kerangka utama (React, Vite, Tailwind, Supabase), fondasi PWA, dan login offline.
- **Sesuaikan:** database (tambah kapster per item dan stok), rumus hitungan, izin kasir, serta tampilan tablet.
- **Rapikan / Buang:** pecah file `App.tsx` yang terlalu gemuk (1.893 baris) dan buang fitur pemantauan teknis yang tidak dibutuhkan barbershop.

Cara ini bisa hemat waktu **3-4 minggu** dibanding bikin ulang dari nol.

---

## C. Gambaran Tampilan Tablet Android

### 1. Layar Kasir (Target 3-4 Ketukan)
- **Posisi Mendatar (*Landscape*):** menu ikon tipis di kiri, katalog besar di tengah (min. 48x48px), keranjang dan tombol cepat kapster di kanan.
- **Posisi Tegak (*Portrait*):** sembunyikan menu samping. Taruh tombol ringkasan di bawah layar (contoh: *"3 Item | Rp 110.000 - Bayar"*).
- **Alur bayar:** pilih layanan -> pilih kapster -> pilih cara bayar (Tunai/QRIS/Transfer) -> klik **Bayar & Cetak** atau **Kirim Struk WA**.

### 2. Layar Owner
- **4 kartu utama di atas:** Omset, Total Transaksi, Perkiraan Komisi, dan Status/Selisih Shift.
- **1 filter tanggal global** untuk semua angka dan grafik.
- **Spanduk peringatan** jika ada selisih kas, batal nota (*void*), atau data offline gagal terkirim.
- **Tabel komisi kapster** yang bisa digeser ke samping di tablet tegak plus tombol **Unduh CSV**.