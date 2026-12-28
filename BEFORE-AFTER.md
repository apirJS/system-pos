# AuraDesk Sebelum dan Sesudah

**Sebelum** adalah kode asli `lan090/system-pos` di `upstream/main` (`a0b31f6`). **Sesudah** adalah kode di branch `dev` (`204f5c0`). Perbandingan memakai kedua versi kode tersebut.

## 1. Kasir, kapster, dan transaksi

| Bagian | Sebelum · Upstream | Sesudah · Dev |
| --- | --- | --- |
| Katalog layanan | Kasir bisa melihat tombol tambah dan hapus meski izin server bisa menolak. Durasi yang diisi belum ikut tersimpan. | Hanya Owner/Manager yang bisa menambah atau menonaktifkan layanan. Durasi layanan baru ikut tersimpan saat online maupun lewat antrean offline. Bawaannya 60 menit. |
| Pelanggan datang langsung (*walk-in*) | Ada jadwal janji temu per terapis. Kasir belum punya daftar antrean khusus tamu datang langsung atau tampilan kursi terisi. | Kasir bisa mencatat tamu, melihat kursi tersedia atau terisi, memilih kapster, lalu membuka pembayaran dari antrean. Kiriman lama dari perangkat offline tidak membuka kembali antrean yang sudah selesai atau dibatalkan. |
| Kapster per layanan | Terapis dipilih untuk janji temu. Keranjang belum bisa mencatat siapa yang mengerjakan setiap layanan. | Kasir memilih kapster di tiap baris keranjang. Dua layanan sejenis dalam satu nota bisa dikerjakan kapster berbeda. |
| Komisi kapster | Belum ada pengaturan persentase atau rekap komisi per kapster. | Owner mengatur persentase di **Manajemen Pengguna → Daftar Barber**. Rekap komisi hari ini ada di **Riwayat Transaksi**. Hitungannya memakai nilai setelah diskon dan mengecualikan nota yang dibatalkan. |
| Total belanja dan simpan nota | Keranjang sudah menghitung jumlah item. Database belum memakai jumlah itu untuk subtotal, dan nota serta rinciannya disimpan lewat beberapa permintaan terpisah. | Database menghitung harga × jumlah dikurangi diskon. Nota, rincian layanan, dan status janji temu atau walk-in terkait disimpan dalam satu proses. Rincian nota mencatat nama layanan dan kapster saat penjualan. |
| Uang di laci kasir | POS bisa memakai saldo awal saat tutup shift. Dashboard menjumlahkan penjualan tunai online tanpa menyaring berdasarkan shift. | Kas yang diharapkan = saldo awal + penjualan tunai yang selesai pada shift itu. Di POS, transaksi tunai yang masih menunggu dikirim ikut diperhitungkan. Nota batal dikecualikan dari hitungan server. |
| Riwayat dan cetak ulang | Nota bisa dicetak dari layar setelah pembayaran. Belum ada halaman untuk mencari nota hari ini dan mencetaknya kembali. | **Riwayat Transaksi** menampilkan nota hari ini menurut WIB. Kasir bisa membuka dan mencetak ulang nota dari sana. |
| Pembatalan nota (*void*) | Pembatalan online sudah tersedia dari layar nota terakhir dengan alasan. | Pembatalan pindah ke Riwayat. Kasir memasukkan alasan dan PIN Owner enam digit. Prosesnya harus online dan hanya berlaku pada hari transaksi. |
| Cetak dan kirim struk | Cetak lewat dialog browser. Belum ada tombol cetak langsung lewat Bluetooth atau kirim lewat WhatsApp. | Bisa mencetak lewat browser atau printer termal ESC/POS Bluetooth yang kompatibel (58 atau 80 mm). Chrome Android memerlukan HTTPS untuk cetak Bluetooth. Tombol WhatsApp membuka draf struk untuk dikirim kasir. |

[Katalog layanan](changes/02-katalog-layanan.md) · [Alur kasir Tahap 1](changes/13-mvp-barbershop-tahap-1.md) · [Aturan penyimpanan antrean dan kas](supabase/migrations/20261223030000_preserve_pos_records.sql)

## 2. Login, transaksi offline, dan pengiriman data

| Bagian | Sebelum · Upstream | Sesudah · Dev |
| --- | --- | --- |
| Login ke server | Aplikasi bisa terlihat sudah login ketika server belum memberi sesi yang valid. Penyimpanan sesi di browser bergantung pada `VITE_AUTH_SESSION_SECRET`. | Login online memerlukan sesi Supabase sesuai peran pengguna. Halaman dan pengiriman di latar belakang memakai sesi yang sama. Browser menyimpan kunci perangkat untuk sesi lokal. |
| Antrean saat internet putus | Transaksi offline sudah disimpan di perangkat. Halaman dan proses latar belakang mengirim antrean dengan jalur berbeda. | Keduanya memakai proses pengiriman yang sama. Nota keluar dari antrean setelah server mengonfirmasi. Data yang gagal atau bentrok dapat tetap tersimpan di **Karantina** untuk diperiksa. |
| Sesi habis saat internet kembali | Pengiriman bisa gagal saat sesi habis, dan kegagalan itu bisa menghabiskan jatah percobaan ulang. | Kasir tetap bisa menyimpan nota di perangkat. Tombol **Masuk kembali untuk sinkronisasi** melanjutkan pengiriman setelah login, dengan antrean dan jatah percobaan tetap disimpan. |
| Shift dibuka atau ditutup saat offline | Buka dan tutup shift sudah tersedia. Penjualan belum konsisten terkait dengan shift, dan kolom nama operator yang dikirim POS belum ada di skema awal. | Nama operator tercatat di shift, dan ID shift tersimpan di nota. Aplikasi memulihkan shift asli dari perangkat jika perlu. Penutupan menunggu nota terkait, dan pengiriman ulang pembukaan tidak membuka kembali shift yang sudah tutup. |
| Foto bukti transfer atau QRIS | Foto sudah bisa dipilih dan dikompresi. Isinya dikirim sebagai teks ke kolom 512 karakter, sehingga nota bisa gagal terkirim. | Foto diunggah sebagai berkas ke penyimpanan privat. Nota menyimpan alamat berkasnya. Pengiriman ulang memakai alamat yang sama, dan nota tertentu yang gagal karena batas lama dapat dicoba lagi. |
| Data pelanggan dari checkout | Isi data pelanggan setelah bayar sudah tersedia. Pengiriman email dan tipe pelanggan bisa gagal karena kolom belum tersedia, atau hubungan ke nota dikirim terlalu dini. | Database menyimpan email dan tipe pelanggan. Nota dihubungkan ke pelanggan setelah kedua catatan sudah tersimpan. |
| Halaman saat koneksi terputus | Aplikasi sudah menyimpan halaman dan aset di browser. Aturan untuk membuka halaman tersimpan belum menangani semua navigasi dengan konsisten. | Saat gagal terhubung, aplikasi memakai halaman yang sudah disimpan. Permintaan API tetap memakai jaringan. |
| Pemeriksaan dan pesan sinkronisasi | Pemeriksaan database dan banyak log rutin bisa muncul saat aplikasi dibuka atau saat antrean dikirim. | Pemeriksaan database memerlukan sesi Owner yang valid. Pemberitahuan antrean kosong dan log rutin dikurangi. Pesan kegagalan tetap tersedia. |
| Data browser saat upgrade | Ada kode yang bisa menghapus penyimpanan browser saat aplikasi dibuka untuk menangani migrasi lama. | Penghapusan paksa saat membuka aplikasi dibuang. Upgrade membersihkan cache lama tertentu, seperti kapster, jadwal, walk-in, dan nota. Format antrean lama sudah dihentikan. |

Jika catatan buka shift hilang dari server dan perangkat, nota tetap berada di Karantina. Saat beralih dari versi lama, selesaikan pengiriman yang tertunda sebelum memasang versi baru. [Sinkronisasi POS](changes/01-sinkronisasi-pos.md) · [Bukti pembayaran](changes/10-sinkronisasi-bukti-pembayaran.md) · [Pemulihan shift](changes/12-sinkronisasi-shift-kasir.md) · [Sesi dan data pelanggan](changes/15-sesi-sinkronisasi-dan-data-pelanggan.md) · [Panduan upgrade](README.md#upgrade-notes)

## 3. Tampilan dan pemasangan

| Bagian | Sebelum · Upstream | Sesudah · Dev |
| --- | --- | --- |
| Identitas toko | Fenina Salon & Reflexology, palet merah muda, ilustrasi salon, dan contoh email serta kata sandi di kolom login. | Fenina Barbershop dengan palet hijau kebiruan, ilustrasi baru, dan struk beridentitas barbershop. Kolom login kosong. Kategori barber tersedia, dan kategori lama yang tersimpan tetap bisa dipilih sebagai filter. |
| Ponsel dan tablet | Sudah ada menu bawah dan keranjang yang bisa dibuka di ponsel. Tablet tegak masih bisa menampilkan menu samping dan keranjang lebar bersamaan. | Di tablet tegak, menu bawah memberi lebih banyak ruang dan ringkasan bayar membuka keranjang saat diperlukan. Pada tablet mendatar yang cukup lebar, menu ikon, katalog, dan keranjang tampil berdampingan. Kontrol sentuh utama memakai target minimal 48 px. |
| Formulir dan tabel | Tabel dan beberapa formulir masih memakai ukuran lebar sehingga sebagian konten bisa terpotong di layar sempit. | Tabel tertentu berubah menjadi daftar berlabel. Header, filter, formulir, panel sinkronisasi, dan struk menyesuaikan ruang atau bisa digulir vertikal. |
| Jadwal kapster | Sudah ada matriks dan agenda ponsel. Kartu di matriks memakai tinggi tetap dan dicocokkan dengan jam penuh. Nama panjang bisa terpotong, dan janji pukul 10.30 bisa terlewat. | Kartu membesar mengikuti isi. Janji dalam jam yang sama diurutkan berdasarkan waktu mulai. Agenda dipakai di layar sempit atau saat ada lebih dari empat kapster aktif. Panel detail bisa digulir. |
| Pasang aplikasi web (PWA) | Menu instalasi sudah ada. Berkas ikon yang dirujuk belum tersedia, tombol pasang bisa bermasalah, dan manifest memilih orientasi mendatar. | Ikon 192 × 192 dan 512 × 512 tersedia. Tombol pasang mengikuti izin browser, dan menu browser tetap bisa dipakai jika didukung. Aplikasi bisa dibuka tegak atau mendatar. |
| Warna dan bayangan | Sebagian tema sudah punya variabel, tetapi banyak komponen masih menuliskan nilai warna sendiri. | Warna dan bayangan komponen diatur terpusat di `src/index.css`. Tes memeriksa warna yang ditulis langsung atau variabel yang belum didefinisikan. |
| Kelas Tailwind | Sebagian komponen memakai nama kelas lama yang memicu peringatan editor. | Kelas memakai nama baku Tailwind v4, misalnya `shrink-0` untuk menggantikan `flex-shrink-0`. |

[Rebranding](changes/11-rebranding-barbershop.md) · [Layout responsif](changes/07-layout-responsif.md) · [Kartu jadwal](changes/16-layout-jadwal-barber.md) · [Instalasi PWA](changes/03-instalasi-pwa.md) · [Token desain](changes/08-design-tokens.md) · [Kelas Tailwind](changes/09-kelas-tailwind-native.md)

## 4. Database, Docker, dan penerapan

| Bagian | Sebelum · Upstream | Sesudah · Dev |
| --- | --- | --- |
| Menjalankan proyek lokal | Frontend dijalankan dengan Vite dan diarahkan ke Supabase yang disiapkan terpisah. Skema dan migrasi SQL sudah ada. | Docker Compose menjalankan frontend, PostgreSQL, login, API, penyimpanan, dan fungsi server secara lokal. Migrasi yang belum diterapkan dijalankan berurutan dan dicatat. |
| Data demo | Sudah ada skrip isi data awal. Skrip katalog mengosongkan tabel layanan sebelum memasukkan data. | Docker memuat demo barbershop dari seed lokal. Tersedia akun Owner dan Kasir, kapster, layanan, pelanggan, jadwal, shift, dan contoh penjualan. Pengisian katalog memakai ID tetap dan mempertahankan data yang sudah ada. |
| Reset lokal | Belum ada skrip bawaan untuk membangun ulang lingkungan demo dari awal. | Compose bisa menjalankan aplikasi sambil menyimpan data. `scripts/fresh-run.sh` menghapus volume database dan bukti pembayaran lokal, lalu membangun ulang stack dan mengisi demo. |
| Nginx | Sudah ada konfigurasi Nginx untuk frontend. Belum ada layanan Nginx dalam Compose atau rute untuk Supabase lokal. | Layanan `nginx` menyajikan frontend dan meneruskan API Supabase di alamat yang sama, `localhost:8080` secara bawaan. |
| Aturan koneksi browser | Nginx, Netlify, dan Vercel mencantumkan path telemetri sebagai sumber koneksi. Browser menampilkan peringatan karena formatnya tidak valid. | Entri itu dihapus dari aturan koneksi. Pengiriman telemetri ke alamat aplikasi sendiri tetap diizinkan. |
| Nama tabel dan kolom kapster | Database memakai istilah terapis, seperti tabel `therapists` dan kolom `therapist_id` pada janji temu. | Tabel menjadi `barbers`. Janji temu, walk-in, dan item transaksi memakai `barber_id`. Item transaksi juga menyimpan `barber_name`. Migrasi mempertahankan data dan relasinya. Integrasi yang memakai nama lama perlu diperbarui. |

[Docker dan data demo](changes/05-docker-dan-data-demo.md) · [Akun dan reset](ACCOUNTS.md) · [Nginx](changes/06-layanan-nginx.md) · [Aturan koneksi](changes/04-kebijakan-koneksi.md) · [Penamaan database](changes/14-penamaan-skema-barbershop.md)

## 5. Pemeriksaan kode dan panduan proyek

| Bagian | Sebelum · Upstream | Sesudah · Dev |
| --- | --- | --- |
| Lint dan pemeriksaan tipe | `npm run lint` hanya menjalankan pemeriksaan tipe TypeScript. | `npm run lint` menjalankan Oxlint lalu pemeriksaan tipe, baik lokal maupun di GitHub Actions. Peringatan lint menggagalkan pemeriksaan. `npm run typecheck` tersedia untuk cek tipe saja. Impor dan kode yang tidak terpakai dibersihkan. |
| Pengujian | Vitest dan Playwright sudah tersedia. Tes browser diarahkan ke server Vite. | Cakupan tes ditambah untuk foto bukti, pemulihan shift, sesi habis, data pelanggan, komisi, dan tampilan. Playwright bisa diarahkan ke Docker, dan tes layout mencakup enam lebar layar dari 320 hingga 1440 px. |
| Dokumentasi | README menjelaskan arsitektur dan cara menjalankan aplikasi lewat Vite. | README menambah panduan Docker, reset, pengujian, dan upgrade. Daftar perubahan ditautkan ke commit. Folder referensi memuat alur kerja, daftar fitur, kesenjangan, dan rekomendasi. |

[Oxlint](changes/17-oxlint.md) · [README dan daftar commit](README.md#change-summary) · [Referensi proyek](docs/references/)
