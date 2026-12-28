# C06 · Layanan Nginx pada Docker Compose

**Tanggal dan waktu** 23 Desember 2026, 13.50 WIB

## Rangkuman non-teknis

AuraDesk versi latihan bisa dibuka lewat satu alamat di komputer. Dari sana, pengguna bisa masuk, melihat jadwal, dan mencoba penjualan.

## Detail perubahan

**Ringkasan** Nginx dapat diakses sebagai layanan `nginx` pada Docker Compose.

- Layanan `app` diubah namanya menjadi `nginx`. Nginx menyajikan frontend dan meneruskan permintaan API ke Supabase lokal pada port 8080.
- Edge Functions menggunakan alamat internal `http://nginx`.
- Gunakan `docker compose up --build -d --wait --remove-orphans` untuk memperbarui stack lama dan `docker compose logs nginx` untuk melihat log Nginx.
