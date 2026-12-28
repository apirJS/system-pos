# C14 · Penamaan skema Barbershop

**Tanggal dan waktu** 23 Desember 2026, 16.19 WIB

## Rangkuman non-teknis

AuraDesk memakai sebutan kapster pada catatan jadwal, antrean, dan penjualan. Saat sebutannya diperbarui, catatan yang sudah ada ikut dipertahankan.

## Detail perubahan

**Ringkasan** Tabel dan kolom kapster menggunakan istilah barbershop di Supabase, aplikasi, dan seed lokal.

- Tabel `therapists` menjadi `barbers`. Kolom `therapist_id` pada `appointments`, `walk_ins`, dan `transaction_items` menjadi `barber_id`. Kolom `transaction_items.therapist_name` menjadi `barber_name`.
- Migrasi mempertahankan data, UUID, foreign key, indeks, dan aturan akses. Fungsi checkout dan pengecekan jadwal memakai nama baru.
- Seed lokal menggunakan skema baru. Aplikasi tetap membaca cache dan antrean offline yang tersimpan dengan nama lama.
