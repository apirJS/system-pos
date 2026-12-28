# C37 · Pemeriksaan tipe TypeScript

**Tanggal dan waktu** 28 Desember 2026, 17.24 WIB

## Rangkuman non-teknis

Pemeriksaan kode sekarang bisa menangkap lebih banyak kesalahan sebelum perubahan dipasang. Contohnya, kode yang mengharapkan nominal angka bisa langsung ditandai jika tanpa sengaja menerima teks.

## Detail perubahan

- TypeScript menolak tipe `any` yang terbentuk secara otomatis lewat `noImplicitAny`. Oxlint menolak penulisan `any` secara langsung. [Konfigurasi TypeScript](../../tsconfig.json) · [Aturan Oxlint](../../.oxlintrc.json)
- Kode aplikasi dan tes memakai tipe yang sesuai untuk data login, katalog, transaksi, laporan, dan antrean offline. Kesalahan dari server atau browser diperiksa sebelum pesannya dibaca.
- Fungsi autentikasi dan peladen lokal Supabase diperiksa dengan Deno. [Autentikasi Supabase](../../supabase/functions/authenticate/index.ts) · [Peladen Edge lokal](../../supabase/docker/functions.ts)

`npx tsc --noEmit`, `npm run lint`, 97 tes Vitest, dan enam tes Playwright dengan data simulasi lokal lulus.
