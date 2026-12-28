# C08 · Standarisasi design tokens

**Tanggal dan waktu** 23 Desember 2026, 14.24 WIB

## Rangkuman non-teknis

Warna tombol, tulisan, dan tanda peringatan lebih seragam di berbagai halaman. Saat tim memperbarui warna, aturan yang sama bisa dipakai di seluruh aplikasi.

## Detail perubahan

**Ringkasan** Warna dan bayangan seluruh komponen React menggunakan design tokens terpusat di `src/index.css`.

- Warna merek, permukaan, teks, border, navigasi, status, kategori layanan, membership, grafik, dan struk menggunakan token sesuai fungsinya.
- Warna dengan nilai hex, RGB, dan palet warna bawaan Tailwind pada komponen diganti dengan nama token semantik. Gradien dan SVG juga mengacu pada variabel CSS.
- Pengujian `designTokens.test.ts` mendeteksi penggunaan warna langsung dan referensi variabel warna yang belum didefinisikan pada komponen dan utilitas tampilan.
