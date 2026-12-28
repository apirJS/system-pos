# C36 · Kunci layar dan ganti kasir dengan PIN

**Tanggal dan waktu** 28 Desember 2026, 17.05 WIB

## Rangkuman non-teknis

Kasir bisa mengunci layar saat meninggalkan meja. Setelah tiap akun mengatur PIN di browser itu, kasir berikutnya bisa mengambil alih dengan memilih nama dan memasukkan PIN enam angka.

## Detail perubahan

Masuk seperti biasa, lalu buka **Pengaturan & Sinkronisasi → PIN Layar Kasir**. Gunakan kata sandi akun untuk memasang PIN di browser tersebut. Pilih ikon **Kunci Layar** di bagian atas. PIN memerlukan koneksi. Akun yang sedang aktif juga bisa membuka layar dengan kata sandi.

Sebelum berganti akun, tutup shift dan selesaikan antrean, termasuk data di Karantina. Server menunda percobaan berikutnya selama lima menit setelah lima PIN salah. PIN layar terpisah dari PIN persetujuan void dan refund. [Uji PIN](../../supabase/tests/terminal_pin.sql)

Di Edge, kunci bertahan setelah halaman dimuat ulang. Kasir pengganti bisa masuk setelah shift sebelumnya ditutup. Tes SQL memeriksa batas percobaan PIN dan akun yang dinonaktifkan.
