# 05. Troubleshooting

Cara cepat: jalankan **Pencatat Pengeluaran → Cek kesehatan sistem**, lalu lihat tabel di bawah. Selalu periksa sheet **Log_Mentah** dan **Gagal_Parse** lebih dulu: keduanya menunjukkan apa yang diterima skrip.

## Peta masalah

| Gejala | Penyebab paling mungkin | Solusi |
|---|---|---|
| Menu "Pencatat Pengeluaran" tidak muncul | Belum refresh, atau kode belum disimpan | Simpan kode, refresh tab Sheets |
| `Perlu otorisasi` / "aplikasi tidak aman" | Normal untuk skrip pribadi | **Lanjutan → Buka (tidak aman) → Izinkan** |
| Error izin / halaman "tidak punya akses" | Browser memakai banyak akun Google | Buka jendela Incognito, login satu akun saja |
| Web App di browser kosong hitam | Tema gelap, teks `OK` hitam | **Ctrl+A** agar terlihat; tulisan `OK` di pojok kiri atas = berhasil |
| `ujiSemua` ada ❌ | Lihat teks ❌ pada log | Perbaiki sesuai teks, jalankan lagi |
| Kolom **Waktu** rata kanan / berubah angka | Format kolom bukan teks (data lama) | Jalankan `siapkanSheet()`; baris baru sudah aman |
| Laporan tidak datang jam 22.00 | Zona waktu salah / trigger belum ada | Cek `appsscript.json`, jalankan `pasangTrigger()`; trigger bisa telat sampai 15 menit |
| Email laporan tidak masuk sama sekali | Spam, atau trigger tidak terpasang | Cek Spam; jalankan **Kirim laporan sekarang** dan lihat log |
| Respons `token salah` | Token di URL beda dengan token tersimpan | Ambil ulang lewat menu **Tampilkan URL webhook**, perbarui MacroDroid |
| Respons berupa halaman login Google | Akses Web App bukan **Siapa saja** | Deploy ulang (versi baru) dengan akses **Siapa saja** |
| Mengubah kode tapi tidak ada efek | Belum deploy versi baru | **Terapkan → Kelola deployment → ✏️ → Versi baru → Terapkan** |
| `Exceeded maximum execution time` | Terlalu banyak email diproses (jalur email) | Perkecil `newer_than` atau `MAX_THREADS` |

## Macro tidak terpicu

Tandanya: bayar sungguhan, tetapi `Transaksi`, `Gagal_Parse`, **dan** `Log_Mentah` semuanya tidak bertambah.

1. **Macro aktif?** Tombol di daftar macro harus menyala.
2. **Akses notifikasi** MacroDroid aktif? (*Pengaturan HP → Akses notifikasi*). Matikan lalu nyalakan lagi bila ragu.
3. **Baterai** MacroDroid dan GoPay = *Tanpa batasan*; MacroDroid dikunci di Recent Apps.
4. **Aplikasi yang dipilih di trigger benar?** Bayar langsung dari rekening Jago? Pilih **Jago** juga. Notifikasi GoPay kadang berasal dari paket **Gojek**: centang keduanya.
5. **Notifikasi GoPay memang muncul** di bilah notifikasi? Jika diblokir di pengaturan HP, MacroDroid tidak bisa membacanya.
6. Matikan sementara **Prevent multiple trigger** dan **Ignore ongoing notification** lalu uji lagi.
7. Buka MacroDroid → **System Log** (atau *Settings → Logging*) dan lihat apakah macro tercatat terpicu saat bayar.
8. Kosongkan filter teks (*Text content = Any*).

## Baris ganda

Satu pembayaran menghasilkan dua baris, atau baris dengan nama aneh.

1. Buka **Log_Mentah**. Setiap kiriman tercatat di sana beserta hasilnya (`ok`, `duplikat`, `diabaikan`, `gagal`).
2. **Isi Body masih teks tes?** Jika ya, setiap notifikasi akan tercatat sebagai data tes. Kembalikan ke Magic Text.
3. **Ada lebih dari satu macro aktif?** Matikan macro lama/sisa tes.
4. Dua notifikasi berbeda untuk satu transaksi (misalnya dari GoPay **dan** Jago): anti-duplikasi menyaringnya bila **nominal sama dan selisih waktu ≤ `TOLERANSI_DUPLIKAT_MENIT`** (default 2 menit). Naikkan angka itu bila jedanya lebih lama.
5. Dua pembayaran sah dengan nominal sama dalam 2 menit akan dianggap satu. Turunkan toleransi menjadi `1` jika ini sering terjadi.

## Merchant "Tidak diketahui"

Lihat [04. Menyesuaikan parser](04-sesuaikan-parser.md). Nominal tetap tercatat benar.

## Notifikasi promo ikut tercatat sebagai pengeluaran

Di trigger MacroDroid ubah **Text content** dari *Any* menjadi **Contains** dengan teks `Rp`, dan/atau tambahkan kata ke `ABAIKAN_REGEX` setelah memeriksa `Log_Mentah`.

## Mengganti token (jika bocor)

1. Jalankan `resetTokenWebhook`.
2. Ambil URL baru lewat menu **Tampilkan URL webhook**.
3. Perbarui URL di aksi HTTP Request MacroDroid.
4. Tidak perlu deploy ulang.

## Memulai ulang dari nol

Hapus sheet `Transaksi`, `Gagal_Parse`, `Log_Mentah`, lalu jalankan `setupSemua`. Token dan trigger tidak ikut terhapus dan aman dipakai kembali.

## Masih gagal?

Buka **Issues** di repo ini memakai templat yang tersedia. Lampirkan isi `cekKesehatan`, potongan `Log_Mentah`, dan versi MacroDroid. **Sensor** token, URL deployment, nomor kartu/PAN, dan ID transaksi.
