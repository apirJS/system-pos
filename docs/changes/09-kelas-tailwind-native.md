# C09 · Perbaikan peringatan kelas Tailwind

**Tanggal dan waktu** 23 Desember 2026, 14.29 WIB

## Rangkuman non-teknis

Tim merapikan aturan ukuran dan posisi isi halaman. Aturan yang seragam memudahkan tim merawat tampilan AuraDesk saat ada pembaruan.

## Detail perubahan

**Ringkasan** Kelas Tailwind pada komponen React menggunakan nama kanonik Tailwind CSS v4 sesuai peringatan pada IDE.

- Alias lama seperti `flex-shrink-0`, `flex-grow`, dan `bg-gradient-to-r` diganti dengan `shrink-0`, `grow`, dan `bg-linear-to-r`.
- Ukuran dan z-index yang memiliki kelas kanonik menggunakan kelas tersebut. Referensi warna tetap berasal dari design tokens di `src/index.css`.
- Perubahan yang sama diterapkan pada komponen lain yang menggunakan kelas serupa.

## Pembaruan 29 Desember 2026, 09.49 WIB

- Menu samping, tampilan pemuatan, katalog POS, dan komponen lain memakai kelas ukuran bawaan, misalnya `w-65` dan `min-h-75`.
- Queue Inspector menampilkan catatan tanpa waktu yang valid di akhir antrean. Jika informasi status belum tersimpan, panel memakai nilai kosong. [Queue Inspector](../../src/components/QueueInspector.tsx)

**Commit pembaruan** `8dc7265`.
