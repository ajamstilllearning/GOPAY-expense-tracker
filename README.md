# GoPay Sheets Tracker

Pencatat pengeluaran pribadi **otomatis dan 100% gratis**: setiap pembayaran QRIS atau transfer di HP Android langsung menjadi satu baris di Google Sheets, dan setiap malam Anda menerima **laporan PDF harian** lewat email.

> *English summary:* Free personal expense tracker. Android notifications (GoPay, Jago, DANA, banks) are forwarded by MacroDroid to a Google Apps Script web app, which parses them into Google Sheets with de-duplication and emails a daily PDF report. Docs are in Indonesian.

<img width="1101" height="190" alt="image" src="https://github.com/user-attachments/assets/ca8088e4-9eb3-4c8d-8112-fcafbc0de300" />


## Fitur

- Mencatat **tanggal, waktu, jenis (QRIS/Transfer/Pembayaran), merchant/penerima, nominal** ke Google Sheets.
- **Anti duplikasi**: notifikasi ganda untuk transaksi yang sama hanya dicatat sekali.
- **Laporan PDF harian** (default 22.00) berisi rincian dan total pengeluaran.
- Pemasukan (top up, saldo masuk) **otomatis diabaikan**.
- Satu klik **setup**, satu klik **cek kesehatan**, dan **uji mandiri** tanpa harus membayar sungguhan.
- Token rahasia melindungi webhook; teks mentah dicatat untuk memudahkan perbaikan.
- Jalur email Gmail tersedia sebagai opsi (nonaktif secara default).

## Yang perlu Anda ketahui dulu (jujur)

| Hal | Penjelasan |
|---|---|
| **Hanya Android** | Pembaca notifikasi memakai MacroDroid. iPhone tidak bisa memakai jalur ini. |
| **Format notifikasi bisa berbeda** | Teks notifikasi GoPay, Jago, DANA, dsb. bisa berubah kapan saja. Jika nama merchant tidak terbaca, Anda cukup menyesuaikan satu pola Regex ([panduan](docs/04-sesuaikan-parser.md)). Nominal hampir selalu tetap terbaca. |
| **Email GoPay tidak dijamin ada** | Karena itu jalur utama adalah notifikasi HP, bukan email. |
| **MacroDroid gratis cukup** | Hanya butuh 1 macro. Menu bisa berbeda antar versi; panduan memakai nama bahasa Inggris dan menyertakan tangkapan layar asli. |
| **HP harus menyala dan ada internet** | Jika HP mati atau offline saat transaksi, kiriman tidak sampai. |
| **Bukan alat akuntansi resmi** | Ini pencatat pribadi sederhana. Saldo asli selalu mengacu ke aplikasi bank/e-wallet Anda. |

## Mulai cepat

Ikuti berurutan. Waktu total sekitar 30 menit. **Jangan lompat langkah.**

| # | Langkah | Panduan |
|---|---|---|
| 1 | Buat Google Sheets, pasang kode, jalankan **setup** | [docs/01-setup-google.md](docs/01-setup-google.md) |
| 2 | Jalankan **uji mandiri** (harus semua ✅) | [docs/01-setup-google.md#langkah-5](docs/01-setup-google.md#langkah-5-uji-mandiri) |
| 3 | **Deploy** Web App dan siapkan URL + token | [docs/01-setup-google.md#langkah-6](docs/01-setup-google.md#langkah-6-deploy-web-app) |
| 4 | Pasang dan atur **MacroDroid** | [docs/02-macrodroid.md](docs/02-macrodroid.md) |
| 5 | **Tes** dengan teks tetap, lalu transaksi sungguhan | [docs/03-testing.md](docs/03-testing.md) |
| 6 | Sesuaikan Regex jika perlu | [docs/04-sesuaikan-parser.md](docs/04-sesuaikan-parser.md) |
| 7 | Ada masalah? | [docs/05-troubleshooting.md](docs/05-troubleshooting.md) |

## Isi repositori

```
.
├── README.md
├── src/                      <- 4 file ini yang ditempel ke Apps Script
│   ├── Code.gs               inti: konfigurasi, parser, simpan, webhook, laporan PDF
│   ├── Setup.gs              menu Sheets, setup satu klik, trigger, cek kesehatan
│   ├── Tests.gs              uji mandiri (parser + webhook + anti-duplikat)
│   └── appsscript.json       manifest (zona waktu & pengaturan Web App)
├── docs/
│   ├── 01-setup-google.md
│   ├── 02-macrodroid.md
│   ├── 03-testing.md
│   ├── 04-sesuaikan-parser.md
│   ├── 05-troubleshooting.md
│   └── images/               diagram dan tangkapan layar
├── CHANGELOG.md
├── LICENSE
└── .github/ISSUE_TEMPLATE/bug_report.md
```

## Konfigurasi penting

Semua ada di blok `CONFIG` pada `src/Code.gs`:

| Pengaturan | Default | Fungsi |
|---|---|---|
| `JAM_LAPORAN` | `22` | Jam kirim laporan harian (zona waktu proyek). Setelah diubah, jalankan `pasangTrigger()` |
| `EMAIL_LAPORAN` | `''` | Kosong = ke email akun Google Anda |
| `KIRIM_JIKA_KOSONG` | `true` | Tetap kirim laporan walau tanpa transaksi |
| `TOLERANSI_DUPLIKAT_MENIT` | `2` | Selisih waktu maksimum untuk dianggap transaksi yang sama |
| `ABAIKAN_REGEX` | top up, saldo masuk, dll. | Teks yang dianggap bukan pengeluaran |
| `JALUR_EMAIL` | `false` | Nyalakan hanya jika GoPay terbukti mengirim email struk |
| `LOG_MENTAH` | `true` | Catat teks mentah ke sheet `Log_Mentah` untuk debugging |

## Privasi dan keamanan

- Data hanya berada di **akun Google Anda** (Sheet, Gmail, Apps Script). Tidak ada server pihak ketiga selain MacroDroid di HP Anda.
- Web App diatur "Siapa saja yang punya URL" supaya MacroDroid bisa mengirim data. Pengamannya adalah **token rahasia** di URL. **Jangan bagikan URL beserta token**, jangan unggah ke GitHub, dan jangan tampilkan di tangkapan layar. Jika bocor, jalankan `resetTokenWebhook()` lalu perbarui URL di MacroDroid.
- Sheet `Log_Mentah` menyimpan teks notifikasi apa adanya (bisa memuat saldo atau nama). Sheet Anda bersifat pribadi selama tidak dibagikan. Matikan lewat `LOG_MENTAH: false` bila tidak perlu.
- **Jangan pernah commit** file berisi token, URL deployment, atau data transaksi asli ke repo publik. Sensor nomor kartu/PAN dan ID transaksi saat melapor masalah.

## Batasan kuota (gratis)

Apps Script akun Google gratis memiliki kuota harian untuk email (sekitar 100 penerima/hari) dan waktu eksekusi. Pemakaian pribadi seperti ini jauh di bawah batas tersebut.

## Lisensi

[MIT](LICENSE). Proyek ini tidak berafiliasi dengan GoPay, Gojek, Bank Jago, DANA, Google, atau MacroDroid.
