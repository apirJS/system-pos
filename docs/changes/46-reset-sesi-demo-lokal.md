# C46 · Reset sesi browser untuk demo lokal

**Tanggal dan waktu** 29 Desember 2026, 10.11 dan 12.18 WIB

## Rangkuman non-teknis

Setelah menjalankan Fresh Run, buka kembali alamat demo. Browser membersihkan sesi dan antrean offline dari demo sebelumnya, lalu membuka halaman masuk secara otomatis. Data yang dibuat setelah masuk kembali tersedia pada kunjungan berikutnya.

## Perubahan

- Fresh Run memperbarui penanda reset untuk port demo yang dipilih. Nginx menahan kiriman dari sesi browser lama sampai pemeriksaan selesai. [Skrip Fresh Run](../../scripts/fresh-run.sh)
- Halaman pemeriksaan menunggu pembersihan data browser selesai. Setelah itu, Nginx mencatat bahwa reset sudah diproses, lalu browser membuka AuraDesk. Alur ini memperbaiki layar pemeriksaan yang bisa tersendat saat pembersihan dan pengalihan dilakukan sekaligus. [Skrip reset browser](../../supabase/docker/browser-reset.js)

## Pengujian

Edge membuka halaman masuk tanpa muat ulang manual. Pengujian dengan *service worker* aktif memeriksa bahwa kiriman lama ditahan, antrean lama terhapus, dan data baru tersedia saat demo dibuka kembali.

**Commit** `f7c8776` dan `85bfeb7`.
