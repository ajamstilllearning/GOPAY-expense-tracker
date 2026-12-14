# Changelog

## 1.0.0
- Jalur utama notifikasi Android (MacroDroid) → Apps Script Web App → Google Sheets.
- Anti-duplikasi berdasarkan ID transaksi, atau tanggal + nominal + selisih waktu. Waktu dibaca dari teks tampilan sel agar tidak terpengaruh format Sheets.
- Waktu dan ID ditulis sebagai teks dengan format eksplisit.
- Laporan PDF harian + total, memakai zona waktu proyek.
- Menu Sheets, `setupSemua`, `cekKesehatan`, `tampilkanUrlWebhook`, `hapusBarisTes`.
- Uji mandiri: `ujiParser`, `ujiWebhookLokal`, `ujiSemua`.
- Sheet `Log_Mentah` untuk debugging (dibatasi 1000 baris).
- Jalur email dijadikan opsional dan nonaktif secara default.
- Token webhook idempoten (tidak berganti saat setup diulang).
