# 02. Pasang dan atur MacroDroid (Android)

MacroDroid membaca notifikasi di HP Anda lalu meneruskan teksnya ke Web App. Versi **gratis** cukup (hanya butuh 1 macro).

**Siapkan dulu** (dari [langkah 01](01-setup-google.md#siapkan-url-final-untuk-macrodroid)):

```
https://script.google.com/macros/s/AKfycb........../exec?token=TOKEN_ANDA
```

Simpan di catatan HP supaya bisa disalin-tempel (mengetik manual rawan salah).

> **Catatan nama menu.** Nama dan letak menu MacroDroid berbeda antar versi dan bahasa. Panduan ini memakai **nama bahasa Inggris**. Jika tidak ketemu, gunakan kolom pencarian 🔍 di layar pemilihan trigger/aksi.

![Struktur macro](images/macrodroid-flow.svg)

## Tahap 1: Izin dan baterai (sering jadi penyebab gagal)

1. Pasang **MacroDroid** dari Play Store dan buka.
2. **Akses notifikasi:** *Pengaturan HP → Notifikasi → Akses notifikasi perangkat* → aktifkan **MacroDroid**. Tanpa ini trigger tidak pernah jalan.
3. **Baterai:** *Pengaturan HP → Aplikasi → MacroDroid → Baterai → Tanpa batasan*. Lakukan juga untuk aplikasi **GoPay** (dan Jago/DANA jika dipakai).
4. Xiaomi/Oppo/Vivo/Samsung: **kunci** MacroDroid di Recent Apps (ikon gembok) dan aktifkan *Autostart* bila ada.
5. Pastikan notifikasi aplikasi GoPay **tidak dimatikan** di pengaturan HP.

## Tahap 2: Buat macro

1. Tekan **Add Macro** (ikon ＋).
2. Anda melihat tiga kotak: **Triggers**, **Actions**, **Constraints**. Constraints **dikosongkan**.

## Tahap 3: Trigger

1. Tekan ＋ di **Triggers** → **Device Events** (atau **Notification**) → **Notification Received**.
2. Isi seperti ini:

| Opsi | Nilai |
|---|---|
| Application(s) | Pilih **GoPay**. Tambah **Jago**, **DANA**, dll. jika perlu |
| Separate title and text filter | **Tidak dicentang** |
| Text content | **Any** |
| Enter text to match | **Kosong** |
| Enable regex | **Tidak dicentang** |
| Case insensitive | Biarkan default |
| Ignore ongoing notification | **Dicentang** |
| Prevent multiple trigger | **Dicentang** |
| Notification sound | **Any value** |

3. Tekan **OK**.

> Jika transaksi sungguhan nanti tidak tercatat, coba matikan dulu **Prevent multiple trigger**, lalu uji lagi. Anti-duplikasi di skrip tetap menjadi pengaman.

## Tahap 4: Aksi HTTP Request

1. Tekan ＋ di **Actions** → cari **HTTP Request** (gunakan 🔍 dan ketik `HTTP`; letaknya bisa di *Connectivity*, *Web*, atau *Applications*).
2. Layar HTTP Request punya beberapa tab: **Settings, Query Params, Content Body, Header Params**.

### Tab Settings

Bagian **atas** tab ini berisi URL dan metode:

| Opsi | Nilai |
|---|---|
| URL | URL final di atas (`.../exec?token=...`) |
| Request method | **POST** |

Geser ke bawah untuk opsi lainnya (cocokkan dengan tangkapan layar):

| Opsi | Nilai |
|---|---|
| Block next actions until complete | Tidak dicentang |
| Allow any certificate | Tidak dicentang |
| **Follow redirects** | **Dicentang** (wajib) |
| Timeout (s) | 30 |
| Max total duration (s) | 3600 (default) |
| Use authorization / client certificate / proxy | Semua **tidak dicentang** |
| Save HTTP return code / headers / response | *Don't save output* / *Don't save HTTP response* |

| Bagian atas | Bagian bawah |
|---|---|
| ![Settings 1](images/macrodroid-http-settings-1.jpg) | ![Settings 2](images/macrodroid-http-settings-2.jpg) |

### Tab Content Body

| Opsi | Nilai |
|---|---|
| Content type | **text/plain** (bukan JSON) |
| Mode | **Text** |
| Isi | **Untuk tes:** `Pembayaran Rp1.000 ke TES-DELETE-ME berhasil`<br>**Setelah tes berhasil:** Magic Text (lihat bawah) |

![Content Body](images/macrodroid-content-body.jpg)

*(Contoh di gambar memakai teks tes. Gunakan `TES-DELETE-ME` agar baris tes mudah dihapus lewat menu.)*

### Tab Query Params dan Header Params

**Kosongkan keduanya.** Token sudah ada di URL.

3. Tekan ✔️ (pojok kanan atas) untuk menyimpan aksi.

## Tahap 5: Simpan dan aktifkan

1. Simpan macro dengan nama **Pengeluaran ke Sheets**.
2. Di daftar macro, pastikan **tombolnya menyala (aktif)**.

## Mengisi Magic Text (setelah tes berhasil)

Magic Text adalah variabel yang diisi MacroDroid dengan isi notifikasi asli. **Jangan diketik manual.**

1. Buka aksi HTTP Request → tab **Content Body**.
2. Hapus teks tes.
3. Tekan tombol **`...`** di samping kolom isi → **Notification Information** → **Notification Title**.
4. Ketik **satu spasi**.
5. Tekan **`...`** lagi → **Notification Information** → **Notification Text**.
6. Hasilnya kira-kira `[not_title] [not_text]`. Tekan ✔️ dan simpan macro.

**Lanjut: [03. Testing](03-testing.md).** Jangan mengganti ke Magic Text sebelum tes teks tetap berhasil.
