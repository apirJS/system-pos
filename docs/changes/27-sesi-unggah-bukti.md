# C27 · Lanjutkan unggah bukti setelah sesi habis

**Tanggal dan waktu** 28 Desember 2026, 12.51 WIB

## Rangkuman non-teknis

Kalau aplikasi meminta kasir masuk lagi saat foto bukti bayar sedang dikirim, nota dan foto menunggu di perangkat. Setelah kasir masuk kembali, AuraDesk melanjutkan pengiriman.

## Detail perubahan

**Ringkasan** Respons 401 saat mengunggah bukti memicu permintaan masuk ulang dan mempertahankan nota di antrean tanpa memakai jatah percobaan.

- Uji unit mencakup unggah yang ditolak dengan respons 401 dan pengiriman ulang setelah sesi diperbarui.
- Uji di Docker lokal mempersingkat masa aktif sesi pada browser. Setelah penjualan QRIS offline, kasir menyambung kembali dan masuk ulang. Server menyimpan satu nota dan satu foto.
- Edge membuka kembali aplikasi tanpa jaringan melalui service worker. Pemasangan di perangkat Android dan iOS fisik masih perlu diuji.
