# C26 · Ubah jadwal janji temu

**Tanggal dan waktu** 28 Desember 2026, 12.47 WIB

## Rangkuman non-teknis

Kalau pelanggan meminta pindah jadwal, kasir atau pemilik bisa mengubah tanggal, jam, atau kapster untuk janji yang masih terjadwal. Perubahan memerlukan internet. AuraDesk memberi tahu jika kapster sudah punya janji lain pada waktu yang dipilih.

## Detail perubahan

**Ringkasan** Owner dan kasir dapat memindahkan janji berstatus **Scheduled** tanpa membuat booking baru.

- Buka detail janji temu, pilih **Ubah Jadwal**, lalu pilih tanggal, jam WIB, atau kapster.
- Kalender dan database memeriksa bentrok. Simpan memerlukan koneksi dan konfirmasi server.

Uji di Edge menolak jam yang bentrok, menyimpan perubahan tanggal, jam, dan kapster, lalu memastikan jadwal baru muncul setelah halaman dimuat ulang.
