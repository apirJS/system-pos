# 1. Alur Proses Bisnis (`lan090/system-pos`)

Dokumen ini menjelaskan bagaimana aplikasi `lan090/system-pos` (**AuraDesk** - *Fenina Salon & Reflexology*) bekerja saat ini, sekaligus melihat bagian mana yang kurang cocok kalau dipakai untuk **kasir Barbershop di tablet Android**.

---

## 1. Profil Aplikasi Asli vs Kebutuhan Barbershop

Secara garis besar, aplikasi ini aslinya dibuat untuk salon dan refleksi, bukan barbershop.

| Aspek | Kondisi Aplikasi Saat Ini | Dampak untuk Barbershop |
| :--- | :--- | :--- |
| **Identitas Bisnis** | Masih memakai nama *Fenina Salon & Reflexology*, logo bunga, warna pink, dan istilah *Treatment*, *Terapis*, serta *Pasien*. | Harus diganti total ke tema dan istilah barbershop (*Kapster*, *Kursi*, *Layanan & Produk*, *Pelanggan*). |
| **Model Layanan** | Fokus pada jadwal *booking* berdurasi panjang (default 60 menit) dan kategori salon/pijat (*Hair Care*, *Reflexology*, *Body Massage*). | Barbershop biasanya didominasi pelanggan datang langsung (*walk-in*) dengan durasi cepat (15 sampai 30 menit) dan antrean kursi. |
| **Pencatatan Pekerja** | Daftar terapis dipisah dari akun login dan hanya dipakai di jadwal. Di keranjang kasir **tidak ada pilihan nama terapis/kapster**. | Komisi atau performa kapster belum bisa dihitung otomatis dari transaksi *walk-in*. |
| **Target Perangkat** | Dibuat untuk layar komputer dengan menu samping kiri tetap terbuka (260px). | Di tablet Android posisi tegak (*portrait*), menu samping memakan banyak tempat sehingga layar pilih layanan jadi sempit. |

---

## 2. Siapa Saja yang Pakai Aplikasi & Hak Aksesnya

> **Catatan penting:** Di file panduan (`README.md`) tertulis ada 3 peran aktif, tapi setelah dicek di aplikasi dan database aslinya, ternyata cuma ada **2 peran yang bisa login** (`Owner/Manager` dan `Kasir/Front Desk`).

| Peran (Aktor) | Apa yang Bisa Dilakukan di Aplikasi | Catatan / Celah Masalah |
| :--- | :--- | :--- |
| **Owner / Manager** | Membuka semua menu: Dashboard, Kasir, Pelanggan, Layanan, Jadwal, Manajemen Staf/Terapis, dan Pengaturan. | Catatan riwayat perubahan data (*audit log*) secara teknis masih bisa diubah atau dihapus oleh Owner, belum terkunci permanen. |
| **Kasir / Front Desk** | Membuka Kasir, buka/tutup shift, kelola pelanggan, tambah/hapus layanan di tampilan, jadwal, dan Pengaturan. | 1. **Batal nota (*void*) bocor:** Aturan aplikasi bilang hanya Owner yang boleh membatalkan nota, tapi di layar kasir dan database, kasir masih bisa membatalkan nota sendiri tanpa PIN Owner.<br>2. **1 akun bersama:** Di belakang layar, semua kasir masuk memakai 1 akun bersama (`cashier-terminal@fenina.com`), jadi database susah membedakan siapa kasir yang sedang bertugas. |
| **Terapis / Kapster** | **Tidak bisa login.** Peran ini sudah dihapus dari database, walaupun masih ada sisa kodenya di tampilan. | Beda dengan klaim `README.md` yang menulis ada 3 peran aktif. |
| **Pelanggan** | Tidak punya aplikasi sendiri. Semua data dicatat oleh kasir, atau langsung bayar sebagai tamu tanpa daftar. | Belum ada halaman *booking* mandiri atau kirim struk otomatis ke WhatsApp pelanggan. |

---

## 3. Alur Kerja Harian (Dari Buka sampai Tutup)

Diagram ini menggambarkan alur kerja kasir sehari-hari dari masuk aplikasi sampai data tersimpan ke server.

```mermaid
flowchart TD
    subgraph S1["1. Masuk & Buka Shift"]
        A["Kasir Login (Online / Data Tersimpan)"] --> B{"Shift Sudah Aktif?"}
        B -- "Belum" --> C["Isi Nama Operator & Saldo Awal Laci"]
        C --> D["Shift Terbuka (Siap Transaksi)"]
        B -- "Sudah" --> D
    end

    subgraph S2["2. Transaksi & Pembayaran"]
        D --> E{"Asal Pelanggan"}
        E -- "Datang Langsung" --> F["Pilih Layanan di Kasir"]
        E -- "Booking" --> G["Pilih Jadwal di Kalender"]
        G --> H["Kirim ke Keranjang Kasir"]
        F --> I["Pilih Pelanggan / Tamu"]
        H --> I
        I --> J{"Cara Bayar"}
        J -- "Tunai" --> K["Bayar & Cetak Struk 58mm"]
        J -- "QRIS / Transfer" --> L{"Ada Internet?"}
        L -- "Ya" --> K
        L -- "Tidak (Offline)" --> M["Wajib Isi Nama Pengirim / Foto Bukti"]
        M --> K
    end

    subgraph S3["3. Batal Nota & Tutup Shift"]
        K --> N{"Perlu Dibatalkan?"}
        N -- "Ya (Hanya Online)" --> O["Isi Alasan & Batalkan Nota"]
        N -- "Tidak" --> P["Transaksi Selesai"]
        P --> Q["Tutup Shift & Hitung Uang Fisik"]
        O --> Q
    end

    subgraph S4["4. Jika Internet Mati"]
        K -. "Offline / Gagal Kirim" .-> R["Simpan Sementara di Tablet"]
        Q -. "Offline" .-> R
        R --> S{"Internet Pulih?"}
        S -- "Ya" --> T["Kirim Bertahap ke Server"]
        T --> U{"Berhasil?"}
        U -- "Ya" --> V["Data Tersinkron & Poin Update"]
        U -- "Gagal >= 5x / Ditolak" --> W["Masuk Karantina (Perlu Cek Manual)"]
    end
```

---

## 4. Alur Status Jadwal (*Appointment*)

Jadwal pelanggan diatur di menu Kalender dan sudah punya pengecekan otomatis supaya tidak bentrok.

```mermaid
flowchart LR
    subgraph S_INIT["Penjadwalan"]
        SCH["Scheduled (Terjadwal)"]
    end

    subgraph S_ACTIVE["Pelayanan"]
        INP["In Progress (Sedang Dilayani)"]
    end

    subgraph S_END["Status Akhir"]
        DON["Done (Selesai)"]
        CAN["Cancelled (Dibatalkan)"]
    end

    SCH -- "Mulai dilayani" --> INP
    SCH -- "Selesai & bayar di kasir" --> DON
    INP -- "Selesai bayar di kasir" --> DON
    SCH -- "Dibatalkan kasir" --> CAN
    INP -- "Dibatalkan kasir" --> CAN
```

*Catatan:* Saat transaksi yang berasal dari jadwal selesai dibayar secara online, status jadwalnya otomatis berubah menjadi **Done**.

---

## 5. Alur Status Transaksi & Antrean Offline

Diagram ini menjelaskan perjalanan sebuah nota dari keranjang sampai masuk server, termasuk saat internet mati.

```mermaid
flowchart TD
    subgraph S_CART["1. Keranjang & Bayar"]
        C1["Draft di Keranjang"] -->|"Online: Simpan Nota & Item"| C2["Draft di Server"]
        C2 -->|"Pembayaran Selesai"| C3["Done (Tercatat di Server)"]
        C1 -->|"Offline / Internet Putus"| Q1["Done di Antrean Tablet"]
    end

    subgraph S_SYNC["2. Kirim Ulang Saat Online"]
        Q1 -->|"Internet Pulih"| Q2["Kirim Berurutan ke Server"]
        Q2 -->|"Berhasil"| C3
        Q2 -->|"Gagal Sementara (< 5x)"| Q3["Tunggu & Coba Lagi"]
        Q3 --> Q2
        Q2 -->|"Gagal Permanen / >= 5x"| Q4["Masuk Karantina"]
        Q4 -->|"Coba Kirim Manual"| Q2
    end

    subgraph S_VOID["3. Pembatalan"]
        C3 -->|"Batalkan dari Layar Nota (Wajib Online)"| V1["Voided (Dibatalkan)"]
    end
```

---

## 6. Hal Penting & Kendala di Alur Saat Ini

1. **Internet putus di tengah pembayaran:** Saat *offline*, transaksi tunai aman disimpan di antrean tablet. Tapi kalau awalnya *online* lalu putus di tengah proses (nota awal sudah masuk server, rincian layanan belum), sistem melemparnya ke antrean *offline*. Ini berisiko meninggalkan nota kosong yang menggantung (*Draft*) di server.
2. **Pembayaran non-tunai saat offline:** Untuk QRIS atau Transfer tanpa internet, tombol bayar terkunci sampai kasir mengisi nama pengirim atau memotret bukti transfer (otomatis dikecilkan ukurannya). Risikonya, untuk QRIS statis kasir tetap harus cek mutasi manual di HP.
3. **Jadwal bentrok saat offline:** Pengecekan bentrok sudah ada di tampilan dan database. Tapi kalau dua tablet menerima *booking* di jam dan terapis yang sama saat sama-sama *offline*, bentroknya baru ketahuan saat internet nyala, dan salah satunya bisa masuk karantina.
4. **Tombol bayar rawan terpencet 2 kali:** Tombol *checkout* belum dikunci saat proses *loading*. Kalau tablet Android agak lambat (*lag*), ketukan ganda bisa bikin dua transaksi berbeda. Di sisi server sebenarnya sudah ada pengaman untuk nomor nota yang sama, tapi tombolnya tetap perlu dikunci.
5. **Data gagal bisa menahan data lain:** Kalau ada data yang gagal terkirim 5 kali atau ditolak server, data itu masuk ke **Karantina**. Data lain yang bergantung padanya (misalnya transaksi atau tutup shift untuk pelanggan yang dikarantina) ikut tertahan sampai dibereskan.
6. **Batal nota (*void*) terbatas & wajib online:** Tombol batal cuma muncul di layar struk sesaat setelah transaksi selesai. Kalau layar struk sudah ditutup, tidak ada halaman riwayat transaksi untuk mencari dan membatalkan nota lama. Kalau sedang *offline*, pembatalan juga langsung ditolak.
7. **Hitungan uang kas shift belum akurat & beda antara layar POS vs Dashboard:** Transaksi tidak menyimpan nomor shift (`shift_id`). Akibatnya: (a) kalau kasir tutup shift dari **layar Terminal POS**, uang ekspektasi hanya mengambil **saldo awal** (penjualan tunai tidak ditambahkan); (b) kalau Owner tutup shift dari **layar Dashboard**, uang ekspektasi memang bertambah dari penjualan tunai online hari ini, tetapi **tidak disaring per shift**, sehingga penjualan tunai dari shift sebelumnya di hari yang sama ikut masuk, sementara transaksi tunai yang masih di antrean offline tidak ikut terhitung.