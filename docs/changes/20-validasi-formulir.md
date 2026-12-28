# C20 · Validasi formulir AuraDesk

**Tanggal dan waktu** 28 Desember 2026, 09.38.55 WIB

## Rangkuman non-teknis

Kalau nomor ponsel pelanggan kurang angka, jadwal kapster bertabrakan, atau uang tunai belum cukup, AuraDesk menunjukkan bagian yang perlu diperbaiki sebelum data disimpan.

## Detail perubahan

**Ringkasan** Formulir memeriksa isian sebelum data dikirim ke server atau masuk antrean offline. Pesan validasi membantu pengguna memperbaiki isian.

| Formulir | Yang diperiksa |
| --- | --- |
| Login dan akun staf | Format email, kolom wajib, serta aturan username, peran, dan kata sandi saat membuat akun. |
| Kapster | Nama dan komisi 0–100% dengan maksimal dua angka desimal. |
| Pelanggan | Nama, tipe keanggotaan, nomor ponsel lokal `08` dengan 10–14 digit, duplikasi nomor, dan format email jika diisi. Pelanggan lama tanpa nomor telepon tetap bisa diedit. |
| Katalog layanan | Nama, kategori, harga lebih dari Rp0, dan durasi dalam menit bulat. Durasi kosong memakai 60 menit. |
| Janji temu dan walk-in | Nama tamu atau pelanggan terdaftar sesuai formulir, layanan aktif, dan kapster yang tersedia. Janji baru juga diperiksa terhadap jadwal yang bertabrakan. |
| Shift dan pembayaran | Nama operator diperiksa saat buka shift. Uang tunai yang diisi harus mencukupi total. Verifikasi offline menerima nama pengirim hingga 100 karakter atau foto yang dapat dibuka. |
| Struk dan data setelah bayar | Nomor tujuan WhatsApp diperiksa sebelum membuka draf struk. Nama dan nomor pelanggan yang diisi setelah bayar diperiksa, dan kasir tetap bisa memilih **Lewati**. |
| Pembatalan transaksi | Alasan wajib diisi dan PIN Owner harus tepat enam angka. Saat mengatur PIN, kedua isian harus sama. |

Tes browser memeriksa penolakan nominal dan data pelanggan yang salah, serta opsi **Lewati** setelah bayar. [Tes checkout](../../tests/responsive-layout.spec.ts)
