# 2. Daftar Fitur & Cek Kesesuaian (`lan090/system-pos`)

Dokumen ini berisi dua hal:
1. **Cek kecocokan** antara janji fitur di file panduan (`README.md`) dengan kondisi asli di dalam aplikasi.
2. **Daftar lengkap 25 fitur** yang ada di aplikasi **AuraDesk** beserta catatan kesiapannya untuk dipakai di **tablet Android**.

---

## A. Janji di `README.md` vs Kondisi Asli Aplikasi

Ternyata ada beberapa fitur yang tertulis ada di `README.md`, tetapi di aplikasi aslinya belum lengkap, berbeda, atau bahkan sudah dihapus.

| Topik | Klaim di `README.md` | Kondisi Asli di Aplikasi | Dampaknya Jika Dipakai |
| :--- | :--- | :--- | :--- |
| **Peran Terapis / Kapster** | Mendukung 3 peran aktif: Owner, Kasir, dan Terapis. | Peran Terapis **sudah dihapus** dari daftar akun login (hanya tersisa 2 peran: Owner dan Kasir). Daftar terapis dipindah jadi daftar nama saja tanpa akun masuk, meski sisa kodenya masih ada di tampilan. | Kapster belum bisa login sendiri untuk melihat jadwal atau komisi mereka. |
| **Diskon & Promo Member** | Ada diskon otomatis berdasarkan level member (Silver, Gold 5%, Platinum 10%). | Tabel diskon dan kolom potongannya **sudah dihapus** di pembaruan database, tetapi beberapa bagian aplikasi masih mencoba memanggil data tersebut. | Daftar diskon gagal dimuat atau kosong, dan proses simpan transaksi berisiko error jika tidak disamakan dulu. |
| **Pembayaran Campur (*Split Payment*)** | Bisa bayar dengan beberapa metode sekaligus (*split payment*). | Hanya mendukung **1 cara bayar per nota** (Tunai, QRIS, atau Transfer). | Pelanggan yang mau bayar sebagian tunai dan sebagian QRIS tidak bisa digabung dalam 1 nota. |
| **Ukuran Kertas Struk** | Mendukung printer thermal ukuran 58mm dan 80mm. | Tampilan cetak dikunci **hanya ukuran 58mm** dan masih memakai dialog cetak bawaan browser. | Di tablet Android, cetak struk terasa lambat (muncul menu print HP), belum langsung konek printer Bluetooth, dan belum ada opsi 80mm. |
| **Keamanan Akun Kasir** | Setiap pengguna punya hak akses masing-masing. | Semua kasir masuk memakai **1 akun bersama** di belakang layar (`cashier-terminal@fenina.com`). | Database susah membedakan transaksi ini dikerjakan oleh kasir yang mana. |
| **Hitungan Total Belanja** | Total tagihan dihitung aman oleh server. | Rumus otomatis di server menjumlahkan harga layanan **tanpa dikalikan jumlah (*quantity*)**. | Kalau pelanggan membeli 2 layanan yang sama sekaligus, total hitungan di server berisiko meleset. |
| **Hitungan Kas Shift** | Uang di laci kasir terlacak rapi per shift. | Saat bayar, aplikasi tidak menyertakan nomor shift (`shift_id`). Jika tutup shift lewat **Terminal POS**, uang ekspektasi hanya memakai modal awal; jika lewat **Dashboard Owner**, ia menjumlahkan seluruh penjualan tunai online hari ini tanpa menyaring per shift (dan mengabaikan antrean offline). | Hitungan selisih kas saat tutup shift tidak akurat (bisa terlalu kecil di POS, atau tercampur uang shift sebelumnya di Dashboard). |
| **Izin Batal Nota (*Void*)** | Hanya Owner yang boleh membatalkan nota. | Di layar struk, tombol Batal tetap muncul untuk Kasir, dan aturan database masih membolehkan kasir membatalkannya sendiri. | Rawan kecurangan (*fraud*): kasir bisa membatalkan nota tunai sendiri setelah pelanggan pulang tanpa PIN Owner. |

---

## B. Daftar Lengkap Fitur (25 Fitur Utama)

Keterangan status:
* **Jalan Penuh:** Fitur berjalan dari tampilan sampai penyimpanan data.
* **Sebagian / Ada Bug:** Fitur sudah ada, tapi belum lengkap, ada bug hitungan, atau belum terhubung penuh ke database.
* **Hanya di Database / Sisa Lama:** Ada di database, tapi belum ada halaman khusus di tampilan aplikasi.

| ID | Kelompok | Nama Fitur | Fungsi Singkat | Status | Bisa Offline? | Catatan untuk Tablet Android |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **F-01** | Akses & Keamanan | Login Online | Masuk ke aplikasi pakai email/username dan kata sandi. | Jalan Penuh | Tidak | Kolom input nyaman, tapi tampilan masih bertema salon dan gambar memakan ruang di posisi tegak. |
| **F-02** | Akses & Keamanan | Login Offline | Tetap bisa masuk tanpa internet memakai data login tersimpan (berlaku 30 hari). | Jalan Penuh | Ya | Sangat membantu kalau Wi-Fi barbershop mati di pagi hari. |
| **F-03** | Akses & Keamanan | Peringatan Saat Logout | Mencegah kasir keluar akun jika masih ada data yang belum terkirim ke server. | Jalan Penuh | Ya | Memakai kotak peringatan bawaan browser yang kaku; sebaiknya diganti popup bawaan aplikasi. |
| **F-04** | Akses & Keamanan | Pembatasan Menu Sesuai Peran | Menyembunyikan menu Owner (Dashboard & Staf) dari layar Kasir. | Sebagian / Ada Bug | Ya | Masih ada sisa kode peran *Terapis*, dan pembatasan batal nota belum dipasang di kasir. |
| **F-05** | Shift Kasir | Buka Shift | Kasir wajib mengisi nama operator (min. 3 huruf) dan uang awal laci sebelum bisa transaksi. | Jalan Penuh | Ya (antrean) | Form jelas dan tombol besar, cocok untuk ganti shift di tablet bersama. |
| **F-06** | Shift Kasir | Tutup Shift & Hitung Kas | Mengisi jumlah uang fisik di laci untuk menutup shift (bisa dari Kasir atau Dashboard). | Sebagian / Ada Bug | Ya (antrean) | **Bug:** Nomor shift tidak ikut tersimpan di transaksi. Tutup shift dari Kasir hanya memakai modal awal; tutup shift dari Dashboard menjumlahkan semua tunai hari ini tanpa filter per shift. |
| **F-07** | Layar Kasir | Katalog Layanan & Pencarian | Menampilkan kotak-kotak layanan lengkap dengan kolom pencarian dan penanda jumlah di keranjang. | Jalan Penuh | Ya | Belum ada tombol filter kategori cepat; ukuran kartu cukup pas untuk disentuh jari. |
| **F-08** | Layar Kasir | Keranjang & Hitung Harga | Mengatur isi pesanan, subtotal, dan total bayar. | Sebagian / Ada Bug | Ya | Tidak ada tombol `+` di dalam keranjang (hanya hapus/kurang), dan **tidak ada pilihan nama Kapster**. |
| **F-09** | Layar Kasir | Pilih Pelanggan / Tamu | Memilih pelanggan terdaftar dari daftar, atau bayar cepat sebagai tamu. | Sebagian / Ada Bug | Ya | Fitur bayar cepat tamu masih dimatikan; daftar pilihan pelanggan sulit digulir jika datanya ratusan. |
| **F-10** | Layar Kasir | Metode Bayar & Bukti Offline | Memilih Tunai, QRIS, atau Transfer. Jika offline non-tunai, wajib nama pengirim atau foto bukti. | Jalan Penuh | Ya | Tinggi tombol pembayaran (40px) sedikit di bawah ukuran nyaman jari di tablet (48px). |
| **F-11** | Layar Kasir | Simpan Pembayaran (*Checkout*) | Menyimpan transaksi langsung ke server saat online, atau ke antrean tablet saat offline. | Sebagian / Ada Bug | Ya | Tombol bayar belum dikunci saat loading, rawan terketuk dua kali jika tablet agak lambat. |
| **F-12** | Layar Kasir | Pratinjau Nota 58mm & Kembalian | Menampilkan contoh struk hitam-putih, input uang diterima, tombol nominal cepat, dan tombol cetak. | Sebagian / Ada Bug | Ya | Ada bug kode kecil di modal struk, dan belum mendukung cetak langsung ke printer Bluetooth Android. |
| **F-13** | Layar Kasir | Batal Nota (*Void*) | Membatalkan nota dengan menulis alasan di dalam layar struk. | Sebagian / Ada Bug | Tidak (wajib online) | Hanya bisa membatalkan nota terakhir yang baru dibuat, belum ada riwayat nota lama, dan tanpa PIN Owner. |
| **F-14** | Pelanggan | Daftar, Cari & Filter Member | Mencari nama atau nomor HP pelanggan serta menyaring level (Silver, Gold, Platinum). | Jalan Penuh | Ya (cache lokal) | Berguna jika barbershop punya program member atau langganan cukur. |
| **F-15** | Pelanggan | Tambah, Edit & Hapus Pelanggan | Formulir data pelanggan dengan pengecekan format nomor HP (`08...`). | Jalan Penuh | Ya (antrean) | Di tablet Android, formulirnya cukup panjang saat keyboard muncul. |
| **F-16** | Pelanggan | Kenaikan Level Member Otomatis | Database otomatis menghitung total belanja dan kunjungan untuk menaikkan level member. | Jalan Penuh | Saat terkirim | Aman untuk pelanggan tamu tanpa daftar akun (otomatis dilewati). |
| **F-17** | Katalog | Kelola Layanan | Melihat, menambah, dan menghapus daftar layanan. | Sebagian / Ada Bug | Ya (antrean) | **Belum ada tombol Edit layanan**, dan belum ada pengelolaan stok barang ritel (pomade, tonik, dll.). |
| **F-18** | Jadwal | Kalender Jadwal Terapis | Tampilan kolom jadwal per terapis (bisa digeser di layar kecil) dengan pengingat anti-bentrok. | Jalan Penuh | Ya (antrean) | Belum ada daftar antrean datang langsung (*walk-in*) atau status kursi (*Kosong / Sedang Cukur*). |
| **F-19** | Jadwal | Kirim Jadwal ke Kasir | Mengubah status jadwal (*Scheduled -> In Progress -> Done / Cancelled*) lalu klik *"Proses Bayar"*. | Jalan Penuh | Ya | Alurnya cepat, tetapi nama kapster/terapis belum ikut terbawa ke item keranjang kasir. |
| **F-20** | Staf & Kapster | Kelola Akun Login Staf | Melihat daftar akun, menambah kasir baru, dan mengaktifkan/menonaktifkan akun. | Jalan Penuh | Tidak (wajib online) | Memudahkan Owner menambah kasir baru tanpa membuka dashboard teknis database. |
| **F-21** | Staf & Kapster | Kelola Daftar Terapis / Kapster | Tab khusus untuk menambah, mengubah, dan menonaktifkan daftar pekerja (tanpa akun login). | Jalan Penuh | Ya (antrean) | Mudah diadaptasi jadi daftar Kapster, tinggal ditambahkan kolom komisi dan foto. |
| **F-22** | Dashboard Owner | Grafik Omset & Layanan Terlaris | Menampilkan omset hari ini, jumlah transaksi, grafik tren (harian, mingguan, bulanan, tahunan), cara bayar, dan layanan terfavorit. | Jalan Penuh | Sebagian | Belum ada filter tanggal bebas untuk seluruh kartu, laporan komisi kapster, jam sibuk, pengeluaran kas, maupun tombol unduh Excel/PDF. |
| **F-23** | Sistem & Antrean | Layar Cek Antrean & Diagnostik | Memantau data offline yang tertahan/gagal kirim serta statistik teknis aplikasi. | Jalan Penuh | Ya | Terlalu teknis untuk pemilik usaha, dan layar ini ikut terlihat di menu Pengaturan Kasir. |
| **F-24** | Perangkat | Instalasi Aplikasi (PWA) | Pemberitahuan update aplikasi dan pengaturan keamanan untuk dipasang di layar utama perangkat. | Jalan Penuh | Ya | Siap dijalankan layar penuh di tablet Android lewat browser Chrome. |
| **F-25** | Database | Tabel Diskon & Riwayat Perubahan | Pencatatan otomatis perubahan data (*audit log*) dan sisa tabel diskon lama. | Hanya di Database | Tidak | Tidak ada halaman di aplikasi bagi Owner untuk melihat riwayat perubahan atau mengatur promo. |