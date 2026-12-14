/***************************************************************
 *  PENCATAT KEUANGAN GOPAY OTOMATIS
 *  Gmail + Google Sheets + Apps Script (gratis)
 ***************************************************************/

/* ===================== 1. KONFIGURASI ===================== */
const CONFIG = {
  SHEET_TRX: 'Transaksi',
  SHEET_GAGAL: 'Gagal_Parse',
  LABEL: 'Sudah_Tercatat',          // label Gmail penanda email yang sudah diproses

  // Pencarian email. SESUAIKAN setelah menjalankan debugCariEmailGoPay()
  GMAIL_QUERY: '(from:gopay OR from:gojek OR subject:gopay) newer_than:3d',
  MAX_THREADS: 30,

  EMAIL_LAPORAN: '',                // kosong = kirim ke email akun Anda sendiri
  KIRIM_JIKA_KOSONG: true,          // tetap kirim laporan walau tidak ada transaksi

  // Transaksi yang BUKAN pengeluaran (diabaikan). Dicek pada subjek + awal isi.
  ABAIKAN_REGEX: /top\s?up|isi saldo|saldo masuk|uang masuk|kamu menerima|anda menerima/i,

  TOKEN_PROP: 'WEBHOOK_TOKEN'       // nama properti penyimpan token rahasia webhook
};

const HEADERS = ['Tanggal', 'Waktu', 'Jenis Transaksi', 'Merchant / Penerima',
                 'Nominal (Rp)', 'ID Transaksi', 'Sumber', 'Dicatat Pada'];

const BULAN = { jan:1, feb:2, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, agu:8, agt:8,
                aug:8, sep:9, okt:10, oct:10, nov:11, des:12, dec:12 };

/* ===================== 2. POLA REGEX =====================
 * Bagian ini yang paling mungkin perlu Anda sesuaikan.
 * Disusun dari label di struk GoPay (lihat gambar contoh).
 * Tiap daftar dicoba berurutan sampai ada yang cocok.
 * [\s:]* artinya: label dan nilai boleh dipisah spasi/titik dua/baris baru.
 */
const POLA = {
  nominal: [
    /(?:Total|Jumlah)[\s:]*Rp\s?([\d.,]+)/i,   // "Total  Rp15.000"
    /Rp\s?([\d.]+(?:,\d{1,2})?)/i              // cadangan: Rp pertama yang ditemukan
  ],
  merchant: [
    /Merchant Name[\s:]*([^\n]+)/i,            // "Merchant Name  Pentol Mandiri Juanda"
    /(?:Pembayaran ke|Bayar ke|Dibayar ke|Transfer ke|Penerima)[\s:]*([^\n]+)/i
  ],
  tanggal: /(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|May|Jun|Jul|Agu|Agt|Aug|Sep|Okt|Oct|Nov|Des|Dec)[a-z]*\.?\s+(\d{4})/i,
  waktu: /Waktu[\s:]*(\d{1,2})[:.](\d{2})/i,
  id: [
    /ID transaksi[\s:]*([A-Za-z0-9\-_]+)/i,
    /QRIS RRN[\s:]*(\d+)/i
  ]
};

/* ===================== 3. SETUP AWAL ===================== */
/** Jalankan SEKALI: membuat sheet, format kolom, dan label Gmail. */
function siapkanSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let sh = ss.getSheetByName(CONFIG.SHEET_TRX) || ss.insertSheet(CONFIG.SHEET_TRX);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, HEADERS.length)
      .setFontWeight('bold').setBackground('#4a3aff').setFontColor('#ffffff');
  }
  sh.getRange('A2:A').setNumberFormat('dd/MM/yyyy');
  sh.getRange('B2:B').setNumberFormat('@');            // teks, agar "15:12" tidak berubah
  sh.getRange('E2:E').setNumberFormat('#,##0');
  sh.getRange('F2:F').setNumberFormat('@');            // teks, agar ID panjang tidak jadi 1,5E+15
  sh.getRange('H2:H').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  sh.setColumnWidths(1, 8, 130);
  sh.setColumnWidth(4, 240);

  if (!ss.getSheetByName(CONFIG.SHEET_GAGAL)) {
    const g = ss.insertSheet(CONFIG.SHEET_GAGAL);
    g.appendRow(['Waktu', 'Sumber', 'Cuplikan teks yang gagal di-parse']);
    g.getRange(1, 1, 1, 3).setFontWeight('bold');
  }

  if (!GmailApp.getUserLabelByName(CONFIG.LABEL)) GmailApp.createLabel(CONFIG.LABEL);

  Logger.log('Setup selesai. Zona waktu skrip: ' + Session.getScriptTimeZone());
}

/* ===================== 4. JALUR A: EMAIL ===================== */
/** Dipanggil trigger tiap 5 menit. Membaca email baru dan mencatatnya. */
function catatTransaksiDariEmail() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;          // cegah dua proses jalan bersamaan
  try {
    const label = GmailApp.getUserLabelByName(CONFIG.LABEL) || GmailApp.createLabel(CONFIG.LABEL);
    const threads = GmailApp.search(CONFIG.GMAIL_QUERY + ' -label:' + CONFIG.LABEL, 0, CONFIG.MAX_THREADS);
    let tercatat = 0;

    threads.forEach(thread => {
      thread.getMessages().forEach(msg => {
        const teks = bersihkanTeks(msg.getPlainBody() || msg.getBody());

        // Lewati top up, saldo masuk, dll.
        if (CONFIG.ABAIKAN_REGEX.test(msg.getSubject() + ' ' + teks.slice(0, 500))) return;

        const trx = parseStruk(teks, msg.getDate());
        if (!trx) {
          catatGagal('Email', msg.getSubject() + ' | ' + teks.slice(0, 300));
          return;
        }
        trx.sumber = 'Email';
        if (simpanTransaksi(trx) === 'ok') tercatat++;
      });
      // Beri label agar tidak diproses lagi (termasuk yang gagal; lihat sheet Gagal_Parse)
      thread.addLabel(label);
    });

    Logger.log('Email diproses: ' + threads.length + ', transaksi baru: ' + tercatat);
  } finally {
    lock.releaseLock();
  }
}

/* ===================== 5. PARSER ===================== */
/** Mengubah teks struk menjadi objek transaksi. Mengembalikan null jika nominal tidak ditemukan. */
function parseStruk(teks, tglCadangan) {
  const nominal = ambilNominal(teks);
  if (!nominal) return null;

  const fb = tglCadangan || new Date();
  let tanggal = new Date(fb.getFullYear(), fb.getMonth(), fb.getDate());
  let jam = Utilities.formatDate(fb, Session.getScriptTimeZone(), 'HH:mm');

  const mTgl = teks.match(POLA.tanggal);
  if (mTgl) {
    tanggal = new Date(Number(mTgl[3]), BULAN[mTgl[2].toLowerCase()] - 1, Number(mTgl[1]));
  }
  const mJam = teks.match(POLA.waktu);
  if (mJam) jam = ('0' + mJam[1]).slice(-2) + ':' + mJam[2];

  return {
    tanggal: tanggal,
    waktu: jam,
    jenis: tentukanJenis(teks),
    merchant: bersihkanNama(ambilPertama(POLA.merchant, teks)) || 'Tidak diketahui',
    nominal: nominal,
    id: ambilPertama(POLA.id, teks) || ''
  };
}

/** Parser untuk teks notifikasi HP, contoh: "Pembayaran Rp15.000 ke Pentol Mandiri Juanda berhasil" */
function parseNotifikasi(teks, sekarang) {
  const nominal = ambilNominal(teks);
  if (!nominal) return null;

  const m = teks.match(/(?:\bke|kepada)\s+([^\n]+?)(?:\s+(?:berhasil|sebesar|senilai|telah)\b|[.!,]|\n|$)/i);
  let jenis = 'Pembayaran';
  if (/transfer|kirim uang/i.test(teks)) jenis = 'Transfer';
  else if (/qris/i.test(teks)) jenis = 'QRIS';

  return {
    tanggal: new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate()),
    waktu: Utilities.formatDate(sekarang, Session.getScriptTimeZone(), 'HH:mm'),
    jenis: jenis,
    merchant: m ? bersihkanNama(m[1]) : 'Tidak diketahui',
    nominal: nominal,
    id: ''
  };
}

function tentukanJenis(teks) {
  if (/qris|merchant pan|acquirer/i.test(teks)) return 'QRIS';
  if (/transfer|kirim uang/i.test(teks)) return 'Transfer';
  return 'Pembayaran';
}

function ambilNominal(teks) {
  for (const p of POLA.nominal) {
    const m = teks.match(p);
    if (m) {
      const n = parseRupiah(m[1]);
      if (n > 0) return n;
    }
  }
  return 0;
}

function ambilPertama(daftarPola, teks) {
  for (const p of daftarPola) {
    const m = teks.match(p);
    if (m && m[1]) return m[1].trim();
  }
  return '';
}

/** "15.000" -> 15000 ; "1.250.000,50" -> 1250001 */
function parseRupiah(s) {
  const bersih = String(s).replace(/[.,]+$/, '').replace(/\./g, '').replace(',', '.');
  return Math.round(Number(bersih)) || 0;
}

function bersihkanNama(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/[.\-:]+$/, '').trim();
}

/** Membuang tag HTML dan merapikan spasi, tetapi mempertahankan baris baru. */
function bersihkanTeks(t) {
  return String(t)
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h\d)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n')
    .trim();
}

/* ===================== 6. SIMPAN + ANTI DUPLIKASI ===================== */
/** Mengembalikan 'ok' jika disimpan, 'duplikat' jika sudah ada. */
function simpanTransaksi(trx) {
  const tz = Session.getScriptTimeZone();
  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_TRX);
  const last = sh.getLastRow();
  const kunciTgl = Utilities.formatDate(trx.tanggal, tz, 'yyyy-MM-dd');

  if (last >= 2) {
    const data = sh.getRange(2, 1, last - 1, 6).getValues();
    for (const r of data) {
      // Aturan 1: ID transaksi sama -> pasti duplikat
      if (trx.id && String(r[5]) === String(trx.id)) return 'duplikat';

      // Aturan 2: salah satu tanpa ID (dari notifikasi) -> cocokkan tanggal + nominal + selisih waktu <= 2 menit
      if (!trx.id || !r[5]) {
        if (r[0] instanceof Date &&
            Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') === kunciTgl &&
            Number(r[4]) === trx.nominal &&
            Math.abs(keMenit(r[1]) - keMenit(trx.waktu)) <= 2) return 'duplikat';
      }
    }
  }
  sh.appendRow([trx.tanggal, "'" + trx.waktu, trx.jenis, trx.merchant, trx.nominal,
                trx.id, trx.sumber, new Date()]);
  return 'ok';
}

function keMenit(v) {
  const m = String(v).match(/(\d{1,2})[:.](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -99999;
}

function catatGagal(sumber, cuplikan) {
  const g = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_GAGAL);
  if (g) g.appendRow([new Date(), sumber, cuplikan]);
}

/* ===================== 7. JALUR B: WEBHOOK (MacroDroid) ===================== */
/** Dipanggil MacroDroid via HTTP POST. URL: ...exec?token=TOKEN , body: teks notifikasi. */
function doPost(e) {
  const lock = LockService.getScriptLock();
  let terkunci = false;
  try {
    const token = PropertiesService.getScriptProperties().getProperty(CONFIG.TOKEN_PROP);
    if (!token || !e.parameter || e.parameter.token !== token) return jsonOut({ ok: false, error: 'token salah' });

    const teks = bersihkanTeks((e.postData && e.postData.contents) || '');
    if (!teks) return jsonOut({ ok: false, error: 'body kosong' });
    catatMentah(teks);
    if (CONFIG.ABAIKAN_REGEX.test(teks)) return jsonOut({ ok: true, hasil: 'diabaikan (bukan pengeluaran)' });

    lock.waitLock(20000);
    terkunci = true;

    const trx = parseNotifikasi(teks, new Date());
    if (!trx) {
      catatGagal('Notifikasi', teks.slice(0, 300));
      return jsonOut({ ok: false, error: 'nominal tidak ditemukan' });
    }
    trx.sumber = 'Notifikasi';
    return jsonOut({ ok: true, hasil: simpanTransaksi(trx) });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    if (terkunci) lock.releaseLock();
  }
}

/** Untuk tes: buka URL Web App di browser, harus tampil "OK". */
function doGet() { return ContentService.createTextOutput('OK'); }

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/** Jalankan SEKALI untuk membuat token rahasia, lalu lihat di Execution log. */
function buatTokenWebhook() {
  const token = Utilities.getUuid().replace(/-/g, '');
  PropertiesService.getScriptProperties().setProperty(CONFIG.TOKEN_PROP, token);
  Logger.log('TOKEN ANDA (simpan, jangan dibagikan): ' + token);
}

/* ===================== 8. LAPORAN PDF HARIAN ===================== */
/** Dipanggil trigger harian ~22.00. Merekap transaksi hari ini menjadi PDF dan mengirimnya. */
function kirimLaporanHarian() {
  const tz = Session.getScriptTimeZone();
  const sekarang = new Date();
  const kunciHariIni = Utilities.formatDate(sekarang, tz, 'yyyy-MM-dd');
  const tglCantik = Utilities.formatDate(sekarang, tz, 'dd MMMM yyyy');

  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_TRX);
  const last = sh.getLastRow();
  const semua = last >= 2 ? sh.getRange(2, 1, last - 1, 8).getValues() : [];

  const hariIni = semua
    .filter(r => r[0] instanceof Date && Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') === kunciHariIni)
    .sort((a, b) => keMenit(a[1]) - keMenit(b[1]));

  if (hariIni.length === 0 && !CONFIG.KIRIM_JIKA_KOSONG) return;

  const total = hariIni.reduce((s, r) => s + Number(r[4]), 0);
  const perJenis = {};
  hariIni.forEach(r => { perJenis[r[2]] = (perJenis[r[2]] || 0) + Number(r[4]); });

  const baris = hariIni.map((r, i) => `
    <tr>
      <td>${i + 1}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td>
      <td>${esc(r[3])}</td><td class="r">Rp${rp(r[4])}</td>
    </tr>`).join('') ||
    '<tr><td colspan="5" style="text-align:center;color:#888">Tidak ada transaksi hari ini</td></tr>';

  const ringkasJenis = Object.keys(perJenis)
    .map(j => `<li>${esc(j)}: <b>Rp${rp(perJenis[j])}</b></li>`).join('');

  const html = `
  <html><head><meta charset="utf-8">
  <style>
    body{font-family:Arial,sans-serif;font-size:12px;color:#222}
    h1{font-size:20px;color:#4a3aff;margin-bottom:2px}
    .sub{color:#666;margin-bottom:14px}
    table{width:100%;border-collapse:collapse}
    th{background:#4a3aff;color:#fff;text-align:left;padding:7px}
    td{padding:7px;border-bottom:1px solid #ddd}
    .r{text-align:right}
    .total{margin-top:14px;font-size:15px;text-align:right}
  </style></head><body>
    <h1>Laporan Pengeluaran GoPay</h1>
    <div class="sub">${tglCantik} &bull; ${hariIni.length} transaksi</div>
    <table>
      <tr><th>No</th><th>Waktu</th><th>Jenis</th><th>Merchant / Penerima</th><th class="r">Nominal</th></tr>
      ${baris}
    </table>
    <div class="total">Total Pengeluaran Hari Ini: <b>Rp${rp(total)}</b></div>
    ${ringkasJenis ? '<p>Rincian per jenis:</p><ul>' + ringkasJenis + '</ul>' : ''}
    <p style="color:#999;font-size:10px">Dibuat otomatis oleh Apps Script &bull; ${Utilities.formatDate(sekarang, tz, 'dd/MM/yyyy HH:mm')} WITA</p>
  </body></html>`;

  const pdf = Utilities.newBlob(html, 'text/html', 'laporan.html')
    .getAs('application/pdf')
    .setName('Laporan-GoPay-' + kunciHariIni + '.pdf');

  const tujuan = CONFIG.EMAIL_LAPORAN || Session.getEffectiveUser().getEmail();
  GmailApp.sendEmail(tujuan,
    'Laporan Pengeluaran GoPay ' + tglCantik + ' - Total Rp' + rp(total),
    'Laporan terlampir. Total pengeluaran hari ini: Rp' + rp(total),
    { htmlBody: html, attachments: [pdf], name: 'Pencatat GoPay' });
}

function rp(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/* ===================== 9. PEMASANG TRIGGER ===================== */
/** Jalankan SEKALI: membuat trigger email tiap 5 menit dan laporan harian ~22.00. */
function pasangTrigger() {
  const milik = ['catatTransaksiDariEmail', 'kirimLaporanHarian'];
  ScriptApp.getProjectTriggers().forEach(t => {
    if (milik.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('catatTransaksiDariEmail').timeBased().everyMinutes(5).create();
  ScriptApp.newTrigger('kirimLaporanHarian').timeBased().everyDays(1).atHour(22).nearMinute(0).create();
  Logger.log('Trigger terpasang.');
}

/* ===================== 10. ALAT TES & DEBUG ===================== */
/** Tes parser memakai teks dari struk contoh Anda. Tidak menulis ke sheet. */
function ujiParseStruk() {
  const contoh = `Pentol Mandiri Juanda
Rp15.000
Rincian transaksi
Status Selesai
Metode pembayaran GoPay Saldo
Waktu 15:12
Tanggal 04 Des 2026
ID transaksi 1520261204081249W0001
Acquirer Name Mandiri
Merchant Name Pentol Mandiri Juanda
Merchant Location Samarinda (Kota)
Terminal ID A01
QRIS RRN 001746727301
Jumlah Rp15.000
Total Rp15.000`;
  Logger.log(JSON.stringify(parseStruk(bersihkanTeks(contoh), new Date()), null, 2));
}

/** Tes parser notifikasi. */
function ujiParseNotifikasi() {
  Logger.log(JSON.stringify(parseNotifikasi('Pembayaran Rp15.000 ke Pentol Mandiri Juanda berhasil', new Date()), null, 2));
  Logger.log(JSON.stringify(parseNotifikasi('Transfer Rp50.000 ke Budi Santoso berhasil', new Date()), null, 2));
}

/** Menampilkan 5 email terbaru yang mirip GoPay (pengirim, subjek, isi) agar Regex bisa disesuaikan. */
function debugCariEmailGoPay() {
  const threads = GmailApp.search('(gopay OR gojek) newer_than:30d', 0, 5);
  if (!threads.length) Logger.log('Tidak ada email GoPay/Gojek ditemukan dalam 30 hari.');
  threads.forEach(t => {
    const m = t.getMessages()[0];
    Logger.log('=====\nDARI   : ' + m.getFrom() + '\nSUBJEK : ' + m.getSubject() +
               '\nISI    :\n' + bersihkanTeks(m.getPlainBody() || m.getBody()).slice(0, 800));
  });
}

/** Mencatat teks mentah dari webhook ke sheet Log_Mentah (untuk debugging). */
function catatMentah(teks) {
  const ss = SpreadsheetApp.getActive();
  const sh = ss.getSheetByName('Log_Mentah') || ss.insertSheet('Log_Mentah');
  sh.appendRow([new Date(), teks.slice(0, 500)]);
}
