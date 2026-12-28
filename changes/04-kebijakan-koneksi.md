# C04 · Perbaikan peringatan CSP

**Tanggal dan waktu** 23 Desember 2026

## Rangkuman non-teknis

Satu peringatan yang keliru saat membuka AuraDesk sudah diperbaiki. Jika terjadi gangguan, tim bisa melihat catatan aplikasi untuk memeriksanya.

## Detail perubahan

**Ringkasan** Aturan koneksi diperbaiki agar browser berhenti memperingatkan tentang path telemetri dan tetap dapat mengirim telemetri ke alamat aplikasi.

Nginx, Netlify, dan Vercel kini menghapus path `/api/v1/telemetry` yang tidak valid dari `connect-src`. Permintaan telemetri pada alamat aplikasi tetap diizinkan melalui aturan `'self'`.
