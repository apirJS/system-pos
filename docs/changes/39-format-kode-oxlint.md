# C39 · Format kode dengan Oxlint

**Tanggal dan waktu** 29 Desember 2026, 08.59 WIB

## Rangkuman non-teknis

Jarak antarbagian kode sekarang mengikuti aturan yang sama supaya lebih mudah dibaca. Pengembang bisa merapikannya dengan satu perintah.

## Detail perubahan

- `npm run lint:fix` memakai Oxlint dan ESLint Stylistic untuk merapikan baris kosong. Aturannya membatasi jumlah baris kosong berurutan dan mengatur jarak antarimpor, pernyataan, serta anggota class. Format ini sudah diterapkan pada kode aplikasi, fungsi server, dan tes. [Konfigurasi Oxlint](../../.oxlintrc.json)
- `npm run lint` tetap memeriksa tipe TypeScript. Pelanggaran aturan pemanggilan Hook menggagalkan lint. Dependensi Hook dan ekspor yang dapat mengganggu Fast Refresh dilaporkan sebagai peringatan. Empat aturan React Compiler yang ikut aktif dinonaktifkan agar pekerjaan ini tetap berfokus pada aturan React yang diminta dan format kode. [Skrip npm](../../package.json)
- `npm run lint` lulus dengan 15 peringatan dependensi Hook. Seluruh 97 tes unit dan build produksi lulus.
