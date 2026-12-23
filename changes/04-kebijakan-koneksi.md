# Perbaikan peringatan CSP

Nginx, Netlify, dan Vercel kini menghapus path `/api/v1/telemetry` yang tidak valid dari `connect-src`. Permintaan telemetri pada alamat aplikasi tetap diizinkan melalui aturan `'self'`.
