# C31 · Menu dikelompokkan berdasarkan pekerjaan

**Tanggal dan waktu** 28 Desember 2026, 16.06 WIB

## Rangkuman non-teknis

Kasir bisa menemukan transaksi di **Penjualan**, antrean dan janji temu di **Pelanggan & Jadwal**, serta layanan dan barang di **Katalog**. Pemilik menemukan dasbor dan pengaturan staf di **Pengelolaan**. Di ponsel, menu **Lainnya** memakai nama kelompok yang sama.

## Detail perubahan

| Kelompok | Isi menu |
| --- | --- |
| Penjualan | Terminal POS dan Riwayat Transaksi |
| Pelanggan & Jadwal | Antrean Walk-in, Matriks Janji Temu, dan Basis Data Pelanggan |
| Katalog | Katalog Layanan dan Produk Ritel |
| Pengelolaan | Pengaturan & Sinkronisasi untuk kedua peran. Dashboard dan Manajemen Pengguna khusus pemilik atau manajer. |

Pada tablet mendatar, garis pemisah menunjukkan batas kelompok di menu ikon. Ponsel menyediakan pintasan langsung ke Terminal POS, Janji Temu, dan Pelanggan di menu bawah. [Susunan menu](../../src/components/NavigationGroups.tsx) · [Uji navigasi](../../tests/responsive-layout.spec.ts)

Kedua akun demo diuji di Edge pada tampilan desktop, tablet mendatar, dan ponsel. Enam tes Playwright lulus.
