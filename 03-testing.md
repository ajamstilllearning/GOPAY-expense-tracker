# 03. Testing: buktikan semuanya bekerja

Tiga tingkat tes, dari paling aman ke paling nyata. **Lanjut ke tingkat berikutnya hanya jika tingkat sebelumnya lulus.**

## Tingkat 1: Tes dari Apps Script (tanpa HP)

Sudah dilakukan di [langkah 5b](01-setup-google.md#5b-jalankan-uji-otomatis). Ulangi bila Anda mengubah kode: jalankan `ujiSemua`.

## Tingkat 2: Tes MacroDroid dengan teks tetap

Tujuan: membuktikan jalur **HP → Web App → Sheet** tersambung.

1. Di MacroDroid, buka aksi HTTP Request → tab **Content Body**.
2. Isi: `Pembayaran Rp1.000 ke TES-DELETE-ME berhasil`
3. Simpan aksi (✔️).
4. Di layar macro, **ketuk lama** aksi HTTP Request → **Test Action** (di sebagian versi: tombol **Test Actions** di bawah atau menu ⋮).
5. Tunggu 5 sampai 10 detik, lalu buka sheet **Transaksi** (refresh).

| Hasil | Arti | Tindakan |
|---|---|---|
| Baris `TES-DELETE-ME`, 1.000, sumber **Notifikasi** | ✅ Tersambung | Lanjut |
| Tidak ada baris, `Gagal_Parse` kosong, `Log_Mentah` kosong | Request tidak sampai | Cek URL (tanpa spasi), internet HP, akses Web App = **Siapa saja**, dan sudah **deploy versi terbaru** |
| Ada di `Gagal_Parse` | Sampai, tapi teks tak terbaca | Lihat isi `Log_Mentah` |
| Tidak ada baris tapi `Log_Mentah` hasilnya `duplikat` | Sudah ada tes yang sama dalam 2 menit | Tunggu 3 menit atau hapus baris tes lalu ulangi |

> Kode respons aneh (302, 405) di MacroDroid **bukan** tanda gagal. Ukuran keberhasilan satu-satunya adalah **baris muncul di sheet**.

6. Bersihkan: di Sheets menu **Pencatat Pengeluaran → Hapus baris tes**.
7. **Kembalikan Body ke Magic Text** ([caranya](02-macrodroid.md#mengisi-magic-text-setelah-tes-berhasil)). **Langkah ini sering lupa dan mengakibatkan semua notifikasi tercatat sebagai data tes.**

## Tingkat 3: Transaksi sungguhan

1. Pastikan macro **aktif** dan Body sudah **Magic Text**.
2. Bayar QRIS nominal kecil yang memang akan Anda beli (parkir, gorengan, air mineral).
3. Tunggu notifikasi muncul, lalu cek sheet **Transaksi**.

| Hasil | Arti | Tindakan |
|---|---|---|
| Baris muncul, merchant benar | ✅ Selesai | Tidak ada |
| Baris muncul, merchant **Tidak diketahui** | Nominal terbaca, nama belum | [Sesuaikan Regex](04-sesuaikan-parser.md) |
| Ada di `Gagal_Parse` | Teks tak mengandung nominal `Rp` | Lihat `Log_Mentah`; mungkin notifikasi non-transaksi (normal) |
| **Tidak ada di sheet manapun**, `Log_Mentah` kosong | MacroDroid tidak terpicu | [Troubleshooting: macro tidak terpicu](05-troubleshooting.md#macro-tidak-terpicu) |
| Dua baris untuk satu pembayaran | Dua notifikasi berbeda lolos | Lihat `Log_Mentah`, lalu [troubleshooting](05-troubleshooting.md#baris-ganda) |

Ulangi dengan 2 atau 3 transaksi berbeda (misalnya QRIS dan transfer) sebelum menganggap sistem siap.

## Tes laporan harian

Menu **Pencatat Pengeluaran → Kirim laporan hari ini sekarang**. Cek email dan PDF-nya. Trigger harian akan mengirim otomatis tiap malam (bisa telat sampai 15 menit).

## Daftar periksa akhir

- [ ] `ujiSemua` lulus semua
- [ ] `cekKesehatan` tidak ada ❌ (⚠️ soal Web App boleh jika Anda sudah mengetes URL manual)
- [ ] Tes teks tetap berhasil, baris tes sudah dihapus
- [ ] Body kembali ke Magic Text
- [ ] 2 transaksi sungguhan tercatat benar
- [ ] Email laporan PDF diterima
- [ ] Baterai MacroDroid dan GoPay "Tanpa batasan"
