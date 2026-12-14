/***************************************************************
 *  GOPAY SHEETS TRACKER  -  FILE INTI (Code.gs)
 *  Mencatat pengeluaran GoPay/e-wallet/bank ke Google Sheets.
 *  Jalur utama : notifikasi HP Android -> MacroDroid -> Web App
 *  Jalur opsi  : email struk di Gmail (nonaktif secara default)
 *
 *  Bagian yang boleh Anda ubah ada di CONFIG dan POLA.
 *  Sisanya sebaiknya jangan diubah kecuali Anda paham kodenya.
 ***************************************************************/

/* ===================== 1. KONFIGURASI ===================== */
const CONFIG = {
  // Nama sheet (dibuat otomatis oleh siapkanSheet)
  SHEET_TRX: 'Transaksi',
  SHEET_GAGAL: 'Gagal_Parse',
  SHEET_LOG: 'Log_Mentah',

  // --- Jalur email (OPSIONAL, default mati) ---
  // Nyalakan (true) hanya jika Anda sudah memastikan GoPay mengirim email struk
  // dan sudah mengisi GMAIL_QUERY dengan alamat pengirim yang benar.
  JALUR_EMAIL: false,
  GMAIL_QUERY: 'from:EDIT_PENGIRIM_DI_SINI newer_than:3d',
  LABEL: 'Sudah_Tercatat',      // label Gmail penanda email yang sudah diproses
  MAX_THREADS: 30,

  // --- Laporan harian ---
  EMAIL_LAPORAN: '',            // kosong = kirim ke email akun Google Anda sendiri
  KIRIM_JIKA_KOSONG: true,      // tetap kirim laporan walau hari itu tidak ada transaksi
  JAM_LAPORAN: 22,              // jam kirim (0-23) mengikuti zona waktu proyek; bisa telat s.d. 15 menit

  // --- Anti duplikasi ---
  // Dua catatan tanpa ID transaksi dianggap sama jika tanggal & nominal sama
  // dan selisih waktunya <= nilai ini (menit).
  TOLERANSI_DUPLIKAT_MENIT: 2,

  // --- Penyaring ---
  // Teks yang cocok dengan pola ini dianggap BUKAN pengeluaran dan dilewati.
  ABAIKAN_REGEX: /top\s?up|isi saldo|saldo masuk|uang masuk|kamu menerima|anda menerima|menerima (?:uang|saldo|transfer)/i,

  // --- Webhook & log ---
  TOKEN_PROP: 'WEBHOOK_TOKEN',  // nama properti penyimpan token rahasia
  LOG_MENTAH: true,             // simpan teks mentah kiriman MacroDroid ke sheet Log_Mentah
  LOG_MAKS_BARIS: 1000          // jika lebih, baris terlama dibuang otomatis
};

const HEADERS = ['Tanggal', 'Waktu', 'Jenis Transaksi', 'Merchant / Penerima',
                 'Nominal (Rp)', 'ID Transaksi', 'Sumber', 'Dicatat Pada'];

const BULAN = { jan:1, feb:2, mar:3, apr:4, mei:5, may:5, jun:6, jul:7, agu:8, agt:8,
                aug:8, sep:9, okt:10, oct:10, nov:11, des:12, dec:12 };

/* ===================== 2. POLA REGEX =====================
 * Bagian yang paling mungkin perlu disesuaikan dengan teks asli.
 * Tiap daftar dicoba berurutan sampai ada yang cocok.
 * [\s:]* = label dan nilai boleh dipisah spasi, titik dua, atau baris baru.
 */
const POLA = {
  // Struk (email / hasil "bagikan struk")
  nominal: [
    /(?:Total|Jumlah)[\s:]*Rp\s?([\d.,]+)/i,
    /Rp\s?([\d.]+(?:,\d{1,2})?)/i
  ],
  merchant: [
    /Merchant Name[\s:]*([^\n]+)/i,
    /(?:Pembayaran ke|Bayar ke|Dibayar ke|Transfer ke|Penerima)[\s:]*([^\n]+)/i
  ],
  tanggal: /(\d{1,2})\s+(Jan|Feb|Mar|Apr|Mei|May|Jun|Jul|Agu|Agt|Aug|Sep|Okt|Oct|Nov|Des|Dec)[a-z]*\.?\s+(\d{4})/i,
  waktu: /Waktu[\s:]*(\d{1,2})[:.](\d{2})/i,
  id: [
    /ID transaksi[\s:]*([A-Za-z0-9\-_]+)/i,
    /QRIS RRN[\s:]*(\d+)/i
  ],

  // Notifikasi HP: nama tujuan dicari setelah kata-kata ini (dicoba berurutan).
  // Berhenti di kata "berhasil/sebesar/..." atau tanda baca atau akhir baris.
  tujuanNotif: [
    /(?:\bke|\bkepada)\s+(.+?)(?=\s+(?:berhasil|sebesar|senilai|telah|dengan|pada|via|menggunakan|sukses)\b|[.!,]|\n|$)/i,
    /(?:\bdi|\bpada)\s+(.+?)(?=\s+(?:berhasil|sebesar|senilai|telah|dengan|via|menggunakan|sukses)\b|[.!,]|\n|$)/i
  ]
};

/* ===================== 3. JALUR A: EMAIL (opsional) ===================== */
/** Dipanggil trigger tiap 5 menit jika CONFIG.JALUR_EMAIL = true. */
function catatTransaksiDariEmail() {
  if (!CONFIG.JALUR_EMAIL) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const label = GmailApp.getUserLabelByName(CONFIG.LABEL) || GmailApp.createLabel(CONFIG.LABEL);
    const threads = GmailApp.search(CONFIG.GMAIL_QUERY + ' -label:' + CONFIG.LABEL, 0, CONFIG.MAX_THREADS);
    let tercatat = 0;

    threads.forEach(thread => {
      thread.getMessages().forEach(msg => {
        const teks = bersihkanTeks(msg.getPlainBody() || msg.getBody());
        if (CONFIG.ABAIKAN_REGEX.test(msg.getSubject() + ' ' + teks.slice(0, 500))) return;

        const trx = parseStruk(teks, msg.getDate());
        if (!trx) {
          catatGagal('Email', msg.getSubject() + ' | ' + teks.slice(0, 300));
          return;
        }
        trx.sumber = 'Email';
        if (simpanTransaksi(trx) === 'ok') tercatat++;
      });
      thread.addLabel(label); // email gagal pun diberi label; lihat sheet Gagal_Parse
    });
    Logger.log('Email diproses: ' + threads.length + ', transaksi baru: ' + tercatat);
  } finally {
    lock.releaseLock();
  }
}

/* ===================== 4. PARSER ===================== */
/** Teks struk -> objek transaksi. null jika nominal tidak ditemukan. */
function parseStruk(teks, tglCadangan) {
  const nominal = ambilNominal(teks);
  if (!nominal) return null;

  const fb = tglCadangan || new Date();
  let tanggal = new Date(fb.getFullYear(), fb.getMonth(), fb.getDate());
  let jam = Utilities.formatDate(fb, Session.getScriptTimeZone(), 'HH:mm');

  const mTgl = teks.match(POLA.tanggal);
  if (mTgl) tanggal = new Date(Number(mTgl[3]), BULAN[mTgl[2].toLowerCase()] - 1, Number(mTgl[1]));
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

/** Teks notifikasi HP -> objek transaksi. Contoh: "Pembayaran Rp15.000 ke Warung Bu Sri berhasil" */
function parseNotifikasi(teks, sekarang) {
  const nominal = ambilNominal(teks);
  if (!nominal) return null;

  let jenis = 'Pembayaran';
  if (/transfer|kirim uang/i.test(teks)) jenis = 'Transfer';
  else if (/qris/i.test(teks)) jenis = 'QRIS';

  return {
    tanggal: new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate()),
    waktu: Utilities.formatDate(sekarang, Session.getScriptTimeZone(), 'HH:mm'),
    jenis: jenis,
    merchant: bersihkanNama(ambilPertama(POLA.tujuanNotif, teks)) || 'Tidak diketahui',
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

/** "15.000" -> 15000 ; "1.250.000,50" -> 1250001 (dibulatkan) */
function parseRupiah(s) {
  const bersih = String(s).replace(/[.,]+$/, '').replace(/\./g, '').replace(',', '.');
  return Math.round(Number(bersih)) || 0;
}

function bersihkanNama(s) {
  return String(s || '').replace(/\s+/g, ' ').replace(/[.\-:]+$/, '').trim();
}

/** Membuang tag HTML, merapikan spasi, mempertahankan baris baru. */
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

/* ===================== 5. SIMPAN + ANTI DUPLIKASI ===================== */
/** Mengembalikan 'ok' jika disimpan, 'duplikat' jika sudah ada. Panggil di dalam lock. */
function simpanTransaksi(trx) {
  const tz = Session.getScriptTimeZone();
  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_TRX);
  if (!sh) throw new Error('Sheet "' + CONFIG.SHEET_TRX + '" belum ada. Jalankan setupSemua().');
  const last = sh.getLastRow();
  const kunciTgl = Utilities.formatDate(trx.tanggal, tz, 'yyyy-MM-dd');

  if (last >= 2) {
    const n = last - 1;
    const data = sh.getRange(2, 1, n, 6).getValues();
    // Waktu dibaca sebagai TEKS TAMPILAN agar tidak terpengaruh format sel (teks atau jam).
    const waktuTampil = sh.getRange(2, 2, n, 1).getDisplayValues();

    for (let i = 0; i < n; i++) {
      const r = data[i];
      // Aturan 1: ID transaksi sama -> pasti duplikat
      if (trx.id && String(r[5]) === String(trx.id)) return 'duplikat';

      // Aturan 2: salah satunya tanpa ID -> cocokkan tanggal + nominal + selisih waktu
      if (!trx.id || !r[5]) {
        if (r[0] instanceof Date &&
            Utilities.formatDate(r[0], tz, 'yyyy-MM-dd') === kunciTgl &&
            Number(r[4]) === trx.nominal &&
            Math.abs(keMenit(waktuTampil[i][0]) - keMenit(trx.waktu)) <= CONFIG.TOLERANSI_DUPLIKAT_MENIT) {
          return 'duplikat';
        }
      }
    }
  }

  // Tulis dengan format eksplisit: Waktu/ID sebagai TEKS agar tidak berubah jadi angka.
  const baris = last + 1;
  const rng = sh.getRange(baris, 1, 1, HEADERS.length);
  rng.setNumberFormats([['dd/MM/yyyy', '@', '@', '@', '#,##0', '@', '@', 'dd/MM/yyyy HH:mm:ss']]);
  rng.setValues([[trx.tanggal, trx.waktu, trx.jenis, trx.merchant, trx.nominal,
                  trx.id, trx.sumber, new Date()]]);
  return 'ok';
}

/** "15:12" / "4:07" / "15.12" -> menit sejak 00:00 (nilai sangat negatif jika tidak terbaca). */
function keMenit(v) {
  const m = String(v).match(/(\d{1,2})[:.](\d{2})/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : -99999;
}

function catatGagal(sumber, cuplikan) {
  const g = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_GAGAL);
  if (g) g.appendRow([new Date(), sumber, cuplikan]);
}

/** Menyimpan teks mentah + hasil proses (untuk debugging notifikasi ganda / format baru). */
function catatMentah(teks, hasil) {
  if (!CONFIG.LOG_MENTAH) return;
  try {
    const ss = SpreadsheetApp.getActive();
    const sh = ss.getSheetByName(CONFIG.SHEET_LOG) || ss.insertSheet(CONFIG.SHEET_LOG);
    if (sh.getLastRow() === 0) sh.appendRow(['Waktu', 'Teks mentah', 'Hasil']);
    sh.appendRow([new Date(), String(teks).slice(0, 500), hasil || '']);
    const last = sh.getLastRow();
    if (last > CONFIG.LOG_MAKS_BARIS + 1) sh.deleteRows(2, Math.floor(CONFIG.LOG_MAKS_BARIS / 2));
  } catch (err) {
    Logger.log('catatMentah gagal: ' + err);
  }
}

/* ===================== 6. JALUR B: WEBHOOK (MacroDroid) ===================== */
/**
 * Dipanggil MacroDroid via HTTP POST.
 * URL  : https://script.google.com/macros/s/XXXX/exec?token=TOKEN
 * Body : teks notifikasi (text/plain)
 */
function doPost(e) {
  const lock = LockService.getScriptLock();
  let terkunci = false;
  try {
    const token = PropertiesService.getScriptProperties().getProperty(CONFIG.TOKEN_PROP);
    if (!token || !e || !e.parameter || e.parameter.token !== token) {
      return jsonOut({ ok: false, error: 'token salah' });
    }

    const teks = bersihkanTeks((e.postData && e.postData.contents) || '');
    if (!teks) return jsonOut({ ok: false, error: 'body kosong' });

    lock.waitLock(20000);
    terkunci = true;

    if (CONFIG.ABAIKAN_REGEX.test(teks)) {
      catatMentah(teks, 'diabaikan');
      return jsonOut({ ok: true, hasil: 'diabaikan (bukan pengeluaran)' });
    }

    const trx = parseNotifikasi(teks, new Date());
    if (!trx) {
      catatGagal('Notifikasi', teks.slice(0, 300));
      catatMentah(teks, 'gagal: nominal tidak ditemukan');
      return jsonOut({ ok: false, error: 'nominal tidak ditemukan' });
    }
    trx.sumber = 'Notifikasi';
    const hasil = simpanTransaksi(trx);
    catatMentah(teks, hasil + ' | ' + trx.merchant + ' | ' + trx.nominal);
    return jsonOut({ ok: true, hasil: hasil });
  } catch (err) {
    return jsonOut({ ok: false, error: String(err) });
  } finally {
    if (terkunci) lock.releaseLock();
  }
}

/** Tes cepat: buka URL Web App di browser, harus tampil "OK" (hitam di pojok kiri atas). */
function doGet() { return ContentService.createTextOutput('OK'); }

function jsonOut(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ===================== 7. LAPORAN PDF HARIAN ===================== */
/** Dipanggil trigger harian. Merekap transaksi hari ini -> PDF -> email. */
function kirimLaporanHarian() {
  const tz = Session.getScriptTimeZone();
  const sekarang = new Date();
  const kunciHariIni = Utilities.formatDate(sekarang, tz, 'yyyy-MM-dd');
  const tglCantik = Utilities.formatDate(sekarang, tz, 'dd MMMM yyyy');

  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_TRX);
  const last = sh.getLastRow();
  let semua = [];
  if (last >= 2) {
    const nilai = sh.getRange(2, 1, last - 1, 8).getValues();
    const waktu = sh.getRange(2, 2, last - 1, 1).getDisplayValues();
    semua = nilai.map((r, i) => { r[1] = waktu[i][0]; return r; });
  }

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
    <h1>Laporan Pengeluaran Harian</h1>
    <div class="sub">${tglCantik} &bull; ${hariIni.length} transaksi</div>
    <table>
      <tr><th>No</th><th>Waktu</th><th>Jenis</th><th>Merchant / Penerima</th><th class="r">Nominal</th></tr>
      ${baris}
    </table>
    <div class="total">Total Pengeluaran Hari Ini: <b>Rp${rp(total)}</b></div>
    ${ringkasJenis ? '<p>Rincian per jenis:</p><ul>' + ringkasJenis + '</ul>' : ''}
    <p style="color:#999;font-size:10px">Dibuat otomatis oleh Apps Script &bull; ${Utilities.formatDate(sekarang, tz, 'dd/MM/yyyy HH:mm')} (${tz})</p>
  </body></html>`;

  const pdf = Utilities.newBlob(html, 'text/html', 'laporan.html')
    .getAs('application/pdf')
    .setName('Laporan-Pengeluaran-' + kunciHariIni + '.pdf');

  const tujuan = CONFIG.EMAIL_LAPORAN || Session.getEffectiveUser().getEmail();
  GmailApp.sendEmail(tujuan,
    'Laporan Pengeluaran ' + tglCantik + ' - Total Rp' + rp(total),
    'Laporan terlampir. Total pengeluaran hari ini: Rp' + rp(total),
    { htmlBody: html, attachments: [pdf], name: 'Pencatat Pengeluaran' });
}

function rp(n) { return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.'); }
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
