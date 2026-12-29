# C42 · Tata letak grafik pendapatan

**Tanggal dan waktu** 29 Desember 2026, 11.47 WIB

## Rangkuman non-teknis

Pemilik bisa memilih periode dan mengunduh laporan dari bagian atas grafik. Di ponsel, pilihan periode mendapat satu baris penuh. Angka pendapatan mudah dibaca, dan ringkasan tren ada di bawah grafik.

## Perubahan

- Grafik pendapatan dan layanan terpopuler tampil berdampingan jika ruang cukup. Di layar sempit, keduanya tampil bertumpuk. [Dashboard](../../src/views/DashboardView.tsx)
- Label tanggal menyesuaikan lebar grafik. Arahkan penunjuk atau fokuskan titik dengan keyboard untuk melihat nilai rupiah yang tepat. [Grafik](../../src/components/dashboard/RevenuePlot.tsx)
- Tombol CSV mengunduh data sesuai periode yang dipilih. Jika periode kosong, grafik menampilkan pesan dan tombol unduh dinonaktifkan. [Pilihan periode dan CSV](../../src/components/dashboard/RevenueChart.tsx)

## Pengujian

Tes Edge memeriksa tata letak dari 320 sampai 1440 piksel, jarak label tanggal, nilai pada titik grafik, serta isi CSV untuk periode yang dipilih.
