# C02 · Perbaikan katalog layanan

**Tanggal dan waktu** 23 Desember 2026

## Rangkuman non-teknis

Pemilik atau manajer bisa menambah dan menonaktifkan layanan. Staf lain bisa melihat daftar layanan. Kalau layanan ditambahkan saat internet putus, lama pengerjaannya ikut tersimpan saat aplikasi kembali terhubung.

## Detail perubahan

**Ringkasan** Hanya Owner/Manager yang dapat menambah atau menonaktifkan layanan. Durasi tersimpan baik lewat koneksi langsung maupun antrean offline.

- Hanya Owner/Manager yang dapat menambah atau menonaktifkan layanan dari aplikasi. Peran lain melihat katalog dalam mode baca saja.
- Durasi yang diisi saat membuat layanan ikut terkirim ke database, baik saat disimpan langsung maupun saat dikirim dari antrean. Durasi bawaan 60 menit.

Temuan yang masih terbuka mencakup edit dan pengaktifan kembali layanan, serta pilihan layanan khusus online yang masih terkunci di POS.
