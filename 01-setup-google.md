# 01. Setup Google Sheets + Apps Script

Waktu: sekitar 15 menit. Semua dilakukan di **laptop/PC** (bisa juga di HP dengan mode desktop, tapi lebih sulit).

> **Tips agar tidak gagal:** pakai **satu akun Google saja** di browser. Jika Anda login ke beberapa akun sekaligus, Apps Script sering salah memakai akun (muncul error izin atau halaman "Anda tidak memiliki akses"). Jika terjadi, buka jendela **Incognito/Private** dan login hanya dengan akun yang akan dipakai.

## Langkah 1: Buat Google Sheets

1. Buka <https://sheets.new> (login dengan akun yang benar).
2. Beri nama file, misalnya **Keuangan**. Sheet `Transaksi` dan lainnya akan dibuat otomatis, jadi **jangan buat manual**.

## Langkah 2: Buka Apps Script

1. Di Google Sheets: menu **Ekstensi → Apps Script**. Tab baru terbuka.
2. Klik nama proyek "Project tak berjudul" di kiri atas, ganti menjadi **Pencatat Pengeluaran**.

## Langkah 3: Pasang manifest (zona waktu)

Ini mengatur zona waktu dan membuat jam laporan **22.00 sesuai jam Anda**.

1. Klik ikon ⚙️ **Setelan proyek** (kiri).
2. Centang **"Tampilkan file manifes appsscript.json di editor"**.
3. Kembali ke **Editor** (ikon `< >`), klik file `appsscript.json`.
4. Hapus seluruh isinya, tempel isi file [`src/appsscript.json`](../src/appsscript.json).
5. Ubah `"timeZone"` sesuai lokasi Anda:

| Wilayah | Nilai |
|---|---|
| WIB (Jawa, Sumatra, Kalbar, Kalteng) | `Asia/Jakarta` |
| WITA (Kaltim, Kalsel, Sulawesi, Bali, NTB, NTT) | `Asia/Makassar` |
| WIT (Maluku, Papua) | `Asia/Jayapura` |

## Langkah 4: Tempel kode (3 file)

Di panel **File** (kiri) Anda akan melihat `Code.gs`. Kita butuh tiga file.

1. Klik `Code.gs`, **hapus semua isinya**, tempel isi [`src/Code.gs`](../src/Code.gs).
2. Klik **＋** di samping "File" → **Skrip**. Beri nama **`Setup`** (otomatis jadi `Setup.gs`). Tempel isi [`src/Setup.gs`](../src/Setup.gs).
3. Klik **＋** → **Skrip**, beri nama **`Tests`**. Tempel isi [`src/Tests.gs`](../src/Tests.gs).
4. Tekan **Ctrl+S** (atau ikon 💾) untuk menyimpan.

Cara menyalin yang tepat: di GitHub buka file, klik tombol **Raw**, tekan Ctrl+A lalu Ctrl+C. Jangan menyalin dari tampilan yang punya nomor baris.

## Langkah 5: Uji mandiri

### 5a. Jalankan setup (sekali, aman diulang)

1. Di bilah atas editor, pilih fungsi **`setupSemua`** pada dropdown, lalu klik **▶ Jalankan**.
2. Muncul **"Perlu otorisasi"** → **Tinjau izin** → pilih akun Anda.
3. Muncul layar **"Google belum memverifikasi aplikasi ini"**: ini normal karena skrip dibuat sendiri oleh Anda. Klik **Lanjutan** → **Buka Pencatat Pengeluaran (tidak aman)** → **Izinkan**.
4. Tunggu hingga **Log eksekusi** menampilkan daftar centang. Hasil yang diharapkan:

```
✅ Zona waktu proyek: Asia/Makassar
✅ Sheet Transaksi & header benar
✅ Sheet Gagal_Parse ada
✅ Token webhook sudah dibuat
✅ Trigger laporan harian terpasang
✅ Jalur email nonaktif (normal jika Anda memakai MacroDroid)
⚠️ Web App belum terdeteksi. Deploy dulu ...   <- normal, kita deploy di langkah 6
```

Kembali ke tab Google Sheets, Anda akan melihat sheet **Transaksi**, **Gagal_Parse**, dan **Log_Mentah**. Header Transaksi berwarna ungu-biru:

![Contoh sheet](images/sheet-layout.svg)

> Ada tanda ❌? Baca teksnya, setiap ❌ berisi instruksi perbaikannya. Jalankan ulang `setupSemua` sampai tidak ada ❌.

### 5b. Jalankan uji otomatis

1. Pilih fungsi **`ujiSemua`** → **▶ Jalankan**.
2. Log harus diakhiri:

```
🎉 SEMUA UJI PARSER LULUS
🎉 WEBHOOK & ANTI-DUPLIKAT BEKERJA
✅✅ SEMUA LULUS. Lanjut ke langkah MacroDroid.
```

Uji ini membuktikan parser, token, penulisan ke Sheet, dan penyaring duplikat bekerja. Data tesnya dihapus otomatis.

**Jangan lanjut sebelum semua lulus.** Jika ada ❌, lihat [Troubleshooting](05-troubleshooting.md).

### 5c. Muat ulang Sheets untuk memunculkan menu

Refresh tab Google Sheets. Di bar menu akan muncul **Pencatat Pengeluaran** yang berisi semua fungsi di atas, sehingga ke depannya Anda tidak perlu membuka editor.

## Langkah 6: Deploy Web App

Web App adalah "pintu" yang akan diketuk MacroDroid.

1. Di Apps Script klik **Terapkan** (kanan atas) → **Deployment baru**.
2. Klik ikon ⚙️ di samping "Pilih jenis" → **Aplikasi web**.
3. Isi:
   - **Deskripsi:** `v1`
   - **Jalankan sebagai:** **Saya** (akun Anda)
   - **Yang memiliki akses:** **Siapa saja**
4. Klik **Terapkan**. Jika diminta, otorisasi lagi (langkah yang sama seperti 5a).
5. **Salin URL Aplikasi Web**. Bentuknya:
   ```
   https://script.google.com/macros/s/AKfycb........../exec
   ```
   Pastikan berakhiran **`/exec`**.
6. Tes: tempel URL itu di tab browser baru. Akan muncul tulisan **`OK`** kecil di **pojok kiri atas**. Pada mode gelap tulisan hitam di latar gelap, tekan **Ctrl+A** supaya terlihat. Alamat akan berubah menjadi `script.googleusercontent.com/...`: itu normal. **Tetap pakai URL asli `/exec`**.

### Siapkan URL final untuk MacroDroid

1. Di Google Sheets: menu **Pencatat Pengeluaran → Tampilkan URL webhook untuk MacroDroid** (atau jalankan `tampilkanUrlWebhook` di editor, lalu baca Log).
2. Catat **token** (teks panjang 32 karakter).
3. Susun URL final dan simpan di catatan HP (agar mudah disalin):

```
https://script.google.com/macros/s/AKfycb........../exec?token=TOKEN_ANDA
```

> **Aturan emas:** setiap kali Anda mengubah kode, wajib **Terapkan → Kelola deployment → ✏️ (edit) → Versi: Versi baru → Terapkan**. Tanpa ini, Web App tetap memakai kode lama. URL tidak berubah.

## Langkah 7: Tes laporan PDF

1. Di Sheets: menu **Pencatat Pengeluaran → Kirim laporan hari ini sekarang** (atau jalankan `kirimLaporanHarian`).
2. Cek Gmail. Email "Laporan Pengeluaran ..." dengan lampiran PDF harus masuk dalam beberapa detik. Jika kosong, cek folder Spam.

Selesai dengan sisi Google. Lanjut: **[02. MacroDroid](02-macrodroid.md)**.
