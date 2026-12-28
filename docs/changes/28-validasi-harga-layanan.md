# C28 · Validasi harga layanan di server

**Tanggal dan waktu** 28 Desember 2026, 14.37 WIB

## Rangkuman non-teknis

AuraDesk mencocokkan harga di keranjang dengan daftar harga sebelum menyimpan nota. Jika pelanggan sudah membayar Rp50.000 saat internet putus lalu harga naik sebelum nota terkirim, nota ditahan untuk diperiksa dengan jumlah pembayaran asli Rp50.000.

## Detail perubahan

**Ringkasan** `complete_pos_sale` mencocokkan harga setiap item dengan katalog di tabel `services` sebelum menyimpan nota. Subtotal dihitung dari harga katalog dikali jumlah layanan.

- **Checkout online.** Jika harga berbeda, server mengembalikan HTTP 409. Kasir diminta memuat ulang halaman dan menambahkan kembali layanan ke keranjang.
- **Nota offline.** Jika pelanggan sudah membayar Rp50.000 dan harga naik menjadi Rp60.000 sebelum sinkronisasi, nota masuk Karantina dengan nominal asli Rp50.000.
- **Nota yang sudah tersimpan.** Kiriman ulang dengan ID yang sama mengembalikan nota yang sudah ada, meski harga katalog telah berubah.

## Hasil tes

| Skenario                                                      | Hasil                                                                                         |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Harga Rp1 untuk layanan seharga Rp50.000                      | Ditolak dengan `PT409`. Server tidak menyimpan nota.                                          |
| Dua layanan Rp50.000 dengan diskon Rp5.000                    | Nota berstatus `Done` dengan total Rp95.000.                                                  |
| Nota baru memakai harga lama setelah katalog diperbarui       | Ditolak dengan `PT409`. Tes sinkronisasi memastikan nota masuk Karantina dengan nominal asli. |
| Nota yang sudah tersimpan dikirim ulang setelah harga berubah | Nota lama tetap satu dan harga Rp50.000 tetap tercatat.                                       |

Tes PostgreSQL lokal selesai dengan `ROLLBACK`. [Migrasi harga](../../supabase/migrations/20261228000000_validate_pos_catalog_prices.sql) · [Tes PostgreSQL](../../supabase/tests/complete_pos_sale.sql) · [Tes sinkronisasi](../../src/utils/syncEngine.receipt.test.ts)

![Hasil tes PostgreSQL C28 di Docker Compose. Harga Rp1 dan harga lama ditolak, nota normal tersimpan, dan pengiriman ulang tetap memakai nota asli.](proof/C28-test-result.png)
