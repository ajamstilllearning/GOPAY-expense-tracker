# 04. Menyesuaikan parser dengan teks notifikasi Anda

Skrip membaca **nominal** dengan pola `Rp15.000` yang hampir selalu cocok. Yang bervariasi adalah cara notifikasi menyebut **tujuan** (merchant/penerima). Jika hasilnya "Tidak diketahui" atau salah, ikuti langkah ini.

## Langkah 1: Lihat teks asli

1. Lakukan satu transaksi.
2. Buka sheet **Log_Mentah**. Kolom *Teks mentah* menampilkan **persis** apa yang dikirim MacroDroid, kolom *Hasil* menampilkan keputusan skrip.

Contoh:

| Teks mentah | Hasil |
|---|---|
| `GoPay Pembayaran berhasil Kamu bayar Rp15.000 ke Warung Bu Sri` | `ok \| Warung Bu Sri \| 15000` |
| `GoPay Berhasil! Rp15.000 terkirim untuk Warung Bu Sri` | `ok \| Tidak diketahui \| 15000` ← perlu penyesuaian |

(Judul dan isi digabung dengan spasi, sesuai `[not_title] [not_text]`.)

## Langkah 2: Tambahkan pola

Buka `Code.gs`, cari `tujuanNotif` di dalam `POLA`:

```javascript
tujuanNotif: [
  /(?:\bke|\bkepada)\s+(.+?)(?=\s+(?:berhasil|sebesar|...)\b|[.!,]|\n|$)/i,
  /(?:\bdi|\bpada)\s+(.+?)(?=\s+(?:berhasil|sebesar|...)\b|[.!,]|\n|$)/i
]
```

Daftar dicoba **berurutan**; pola pertama yang cocok menang. Tambahkan pola baru di **akhir daftar**. Contoh untuk "terkirim untuk Warung Bu Sri":

```javascript
  /\buntuk\s+(.+?)(?=[.!,]|\n|$)/i
```

Cara membaca pola: `\buntuk\s+` = kata "untuk" lalu spasi; `(.+?)` = **tangkap** nama (sesedikit mungkin); `(?=[.!,]|\n|$)` = berhenti sebelum tanda baca atau akhir teks.

Kata penanda umum yang bisa diganti: `ke`, `kepada`, `di`, `pada`, `untuk`, `dari`, `merchant`.

## Langkah 3: Uji tanpa membayar

Tambahkan satu baris uji di `Tests.gs` (fungsi `ujiParser`), misalnya:

```javascript
const n5 = parseNotifikasi('GoPay Berhasil! Rp15.000 terkirim untuk Warung Bu Sri', skrg);
assertSama_('notif5: merchant', n5.merchant, 'Warung Bu Sri', g);
```

Jalankan `ujiParser`. Harus ✅ semua, termasuk uji lama (agar perubahan tidak merusak pola lain).

## Langkah 4: Terapkan

**Simpan → Terapkan → Kelola deployment → ✏️ → Versi baru → Terapkan.** Wajib, jika tidak Web App memakai kode lama.

## Mengabaikan notifikasi non-pengeluaran

Edit `ABAIKAN_REGEX` di `CONFIG`. Contoh menambahkan kata promo:

```javascript
ABAIKAN_REGEX: /top\s?up|isi saldo|saldo masuk|uang masuk|kamu menerima|anda menerima|menerima (?:uang|saldo|transfer)|cashback|voucher|diskon/i,
```

> Hati-hati: kata seperti "cashback" bisa muncul di notifikasi pembayaran asli ("Kamu dapat cashback"). Tambahkan hanya setelah melihat `Log_Mentah`. Alternatif yang lebih aman: di trigger MacroDroid ubah *Text content* menjadi **Contains** dengan teks `Rp`.

## Menambah aplikasi lain (DANA, OVO, ShopeePay, m-banking)

Cukup centang aplikasinya di **trigger MacroDroid yang sama**. Tidak perlu macro baru. Tes satu transaksi per aplikasi dan cek `Log_Mentah`, karena kalimat tiap aplikasi berbeda.

## Jika email struk ingin dipakai

1. Pastikan email struk benar-benar masuk ke Gmail Anda (cari manual di Gmail).
2. Jalankan fungsi `debugCariEmailGoPay` (ada di bawah) untuk melihat pengirim dan isi, atau lihat langsung pengirim di Gmail.
3. Di `CONFIG`: `JALUR_EMAIL: true` dan `GMAIL_QUERY: 'from:alamat-pengirim newer_than:3d'`.
4. Jalankan `pasangTrigger()` agar trigger 5 menit ikut dipasang.
5. Sesuaikan `POLA.nominal`, `POLA.merchant`, `POLA.id` dengan label di email.

Fungsi bantu (tempel di `Tests.gs` jika diperlukan):

```javascript
function debugCariEmailGoPay() {
  const threads = GmailApp.search('(gopay OR gojek) newer_than:30d', 0, 5);
  if (!threads.length) Logger.log('Tidak ada email ditemukan.');
  threads.forEach(t => {
    const m = t.getMessages()[0];
    Logger.log('=====\nDARI   : ' + m.getFrom() + '\nSUBJEK : ' + m.getSubject() +
               '\nISI    :\n' + bersihkanTeks(m.getPlainBody() || m.getBody()).slice(0, 800));
  });
}
```
