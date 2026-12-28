# C17 · Pemeriksaan kode dengan Oxlint

**Tanggal dan waktu** 23 Desember 2026, 17.26 WIB

## Rangkuman non-teknis

AuraDesk punya pemeriksaan otomatis yang membantu tim menemukan kesalahan saat menyiapkan pembaruan aplikasi.

## Detail perubahan

**Ringkasan** `npm run lint` menjalankan Oxlint dan pemeriksaan tipe TypeScript di lokal dan CI.

- Oxlint menerapkan aturan dasar JavaScript dan TypeScript, aturan pemanggilan React Hooks, dan pemeriksaan `key` pada JSX. Hasil build seperti `dev-dist/` dikecualikan.
- Impor, parameter, dan fungsi yang tidak terpakai dibersihkan. Tes sinkronisasi memeriksa bahwa bukti pembayaran dikirim sebagai formulir multipart dan berisi gambar.
- Jalankan `npm run typecheck` untuk memeriksa tipe saja. Versi Node.js yang didukung mulai dari 20.19 pada seri 20 atau 22.12 untuk versi yang lebih baru.
