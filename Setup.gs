/***************************************************************
 *  SETUP.gs  -  Fungsi sekali-jalan, menu, trigger, dan cek kesehatan
 ***************************************************************/

/** Menambahkan menu "Pencatat Pengeluaran" di Google Sheets (tanpa perlu buka editor). */
function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Pencatat Pengeluaran')
    .addItem('1. Setup awal (sekali saja)', 'setupSemua')
    .addItem('2. Cek kesehatan sistem', 'cekKesehatan')
    .addItem('3. Tampilkan URL webhook untuk MacroDroid', 'tampilkanUrlWebhook')
    .addSeparator()
    .addItem('Kirim laporan hari ini sekarang', 'kirimLaporanHarian')
    .addItem('Hapus baris tes (TES-DELETE-ME)', 'hapusBarisTes')
    .addToUi();
}

/** Satu klik: sheet + token + trigger. Aman dijalankan berulang kali. */
function setupSemua() {
  siapkanSheet();
  buatTokenWebhook();
  pasangTrigger();
  tampilkan_('Setup selesai. Jalankan "Cek kesehatan sistem" untuk memastikan semuanya hijau.');
  cekKesehatan();
}

/** Membuat sheet, header, format kolom, dan label Gmail. Tidak menghapus data. */
function siapkanSheet() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();

  let sh = ss.getSheetByName(CONFIG.SHEET_TRX) || ss.insertSheet(CONFIG.SHEET_TRX);
  if (sh.getLastRow() === 0) sh.appendRow(HEADERS);
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, HEADERS.length)
    .setFontWeight('bold').setBackground('#4a3aff').setFontColor('#ffffff');
  sh.getRange('A2:A').setNumberFormat('dd/MM/yyyy');
  sh.getRange('B2:B').setNumberFormat('@');   // teks, agar "15:12" tidak berubah jadi angka jam
  sh.getRange('E2:E').setNumberFormat('#,##0');
  sh.getRange('F2:F').setNumberFormat('@');   // teks, agar ID panjang tidak jadi 1,5E+15
  sh.getRange('H2:H').setNumberFormat('dd/MM/yyyy HH:mm:ss');
  sh.setColumnWidths(1, 8, 130);
  sh.setColumnWidth(4, 240);

  if (!ss.getSheetByName(CONFIG.SHEET_GAGAL)) {
    const g = ss.insertSheet(CONFIG.SHEET_GAGAL);
    g.appendRow(['Waktu', 'Sumber', 'Cuplikan teks yang gagal di-parse']);
    g.getRange(1, 1, 1, 3).setFontWeight('bold');
  }
  if (CONFIG.LOG_MENTAH && !ss.getSheetByName(CONFIG.SHEET_LOG)) {
    const l = ss.insertSheet(CONFIG.SHEET_LOG);
    l.appendRow(['Waktu', 'Teks mentah', 'Hasil']);
    l.getRange(1, 1, 1, 3).setFontWeight('bold');
    l.setColumnWidth(2, 500);
  }
  if (!GmailApp.getUserLabelByName(CONFIG.LABEL)) GmailApp.createLabel(CONFIG.LABEL);

  Logger.log('Sheet siap. Zona waktu proyek: ' + Session.getScriptTimeZone());
}

/** Membuat token rahasia JIKA belum ada. Token lama tidak diganti. */
function buatTokenWebhook() {
  const props = PropertiesService.getScriptProperties();
  let token = props.getProperty(CONFIG.TOKEN_PROP);
  if (!token) {
    token = Utilities.getUuid().replace(/-/g, '');
    props.setProperty(CONFIG.TOKEN_PROP, token);
    Logger.log('Token baru dibuat.');
  } else {
    Logger.log('Token sudah ada (tidak diganti).');
  }
  Logger.log('TOKEN ANDA (rahasia, jangan dibagikan): ' + token);
  return token;
}

/** Memaksa token baru. Setelah ini, URL di MacroDroid HARUS diperbarui. */
function resetTokenWebhook() {
  PropertiesService.getScriptProperties().deleteProperty(CONFIG.TOKEN_PROP);
  const t = buatTokenWebhook();
  tampilkan_('Token diganti. Perbarui URL di MacroDroid dengan token baru:\n' + t);
}

/** Memasang trigger. Trigger lama milik skrip ini dihapus dulu agar tidak ganda. */
function pasangTrigger() {
  const milik = ['catatTransaksiDariEmail', 'kirimLaporanHarian'];
  ScriptApp.getProjectTriggers().forEach(t => {
    if (milik.indexOf(t.getHandlerFunction()) !== -1) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('kirimLaporanHarian').timeBased()
    .everyDays(1).atHour(CONFIG.JAM_LAPORAN).nearMinute(0).create();
  if (CONFIG.JALUR_EMAIL) {
    ScriptApp.newTrigger('catatTransaksiDariEmail').timeBased().everyMinutes(5).create();
  }
  Logger.log('Trigger terpasang. Laporan harian jam ' + CONFIG.JAM_LAPORAN +
             ' (' + Session.getScriptTimeZone() + '); jalur email: ' + (CONFIG.JALUR_EMAIL ? 'AKTIF' : 'mati'));
}

/** Menampilkan URL webhook + token. Verifikasi URL asli lewat Terapkan > Kelola deployment. */
function tampilkanUrlWebhook() {
  const token = buatTokenWebhook();
  let url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) { url = ''; }
  const pesan = url
    ? 'URL kandidat:\n' + url + '?token=' + token +
      '\n\nPENTING: pastikan URL berakhiran /exec dan sama dengan yang tampil di Terapkan > Kelola deployment. ' +
      'Jika berakhiran /dev, jangan dipakai.'
    : 'Web App belum di-deploy. Ikuti docs/01-setup-google.md bagian "Deploy Web App".\nToken Anda: ' + token +
      '\nURL akhir: <URL /exec dari deployment>?token=' + token;
  tampilkan_(pesan);
}

/** Memeriksa semua komponen dan menampilkan daftar centang. */
function cekKesehatan() {
  const L = [];
  const ok = s => L.push('✅ ' + s), warn = s => L.push('⚠️ ' + s), bad = s => L.push('❌ ' + s);
  const ss = SpreadsheetApp.getActive();

  // Zona waktu
  const tz = Session.getScriptTimeZone();
  (['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura'].indexOf(tz) !== -1)
    ? ok('Zona waktu proyek: ' + tz)
    : warn('Zona waktu proyek "' + tz + '" bukan zona Indonesia. Ubah di appsscript.json (Asia/Jakarta, Asia/Makassar, atau Asia/Jayapura).');

  // Sheet
  const trx = ss.getSheetByName(CONFIG.SHEET_TRX);
  if (!trx) bad('Sheet "' + CONFIG.SHEET_TRX + '" belum ada. Jalankan setupSemua().');
  else {
    const h = trx.getRange(1, 1, 1, HEADERS.length).getValues()[0];
    (JSON.stringify(h) === JSON.stringify(HEADERS))
      ? ok('Sheet Transaksi & header benar')
      : bad('Header sheet Transaksi tidak sesuai. Jalankan siapkanSheet() atau samakan dengan: ' + HEADERS.join(' | '));
  }
  ss.getSheetByName(CONFIG.SHEET_GAGAL) ? ok('Sheet Gagal_Parse ada') : bad('Sheet Gagal_Parse belum ada');

  // Token
  PropertiesService.getScriptProperties().getProperty(CONFIG.TOKEN_PROP)
    ? ok('Token webhook sudah dibuat')
    : bad('Token webhook belum dibuat. Jalankan buatTokenWebhook().');

  // Trigger
  const tr = ScriptApp.getProjectTriggers().map(t => t.getHandlerFunction());
  tr.indexOf('kirimLaporanHarian') !== -1
    ? ok('Trigger laporan harian terpasang')
    : bad('Trigger laporan harian BELUM terpasang. Jalankan pasangTrigger().');
  if (CONFIG.JALUR_EMAIL) {
    tr.indexOf('catatTransaksiDariEmail') !== -1 ? ok('Trigger email 5 menit terpasang') : bad('Jalur email aktif tapi triggernya belum ada. Jalankan pasangTrigger().');
    if (/EDIT_PENGIRIM/.test(CONFIG.GMAIL_QUERY)) bad('GMAIL_QUERY masih berisi EDIT_PENGIRIM_DI_SINI. Isi alamat pengirim email struk.');
    GmailApp.getUserLabelByName(CONFIG.LABEL) ? ok('Label Gmail ada') : warn('Label Gmail belum ada (dibuat otomatis saat pertama jalan).');
  } else {
    ok('Jalur email nonaktif (normal jika Anda memakai MacroDroid)');
    if (tr.indexOf('catatTransaksiDariEmail') !== -1) warn('Masih ada trigger email lama padahal jalur email mati. Jalankan pasangTrigger() untuk merapikan.');
  }

  // Web App
  let url = '';
  try { url = ScriptApp.getService().getUrl() || ''; } catch (e) {}
  url ? ok('Web App terdeteksi: ' + url) : warn('Web App belum terdeteksi. Deploy dulu (Terapkan > Deployment baru > Aplikasi web).');

  // Kuota email
  try { ok('Sisa kuota email hari ini: ' + MailApp.getRemainingDailyQuota()); } catch (e) {}

  const hasil = L.join('\n');
  tampilkan_(hasil); // sekaligus menulis ke log
  return hasil;
}

/** Menghapus baris tes dari sheet Transaksi (merchant = TES-DELETE-ME). */
function hapusBarisTes() {
  const sh = SpreadsheetApp.getActive().getSheetByName(CONFIG.SHEET_TRX);
  const last = sh.getLastRow();
  let n = 0;
  if (last >= 2) {
    const m = sh.getRange(2, 4, last - 1, 1).getValues();
    for (let i = m.length - 1; i >= 0; i--) {
      if (String(m[i][0]).trim() === 'TES-DELETE-ME') { sh.deleteRow(i + 2); n++; }
    }
  }
  Logger.log('Baris tes dihapus: ' + n);
  tampilkan_('Baris tes dihapus: ' + n);
  return n;
}

/** Menampilkan pesan di Sheets jika dibuka; selalu menulis ke log. */
function tampilkan_(pesan) {
  Logger.log(pesan);
  try { SpreadsheetApp.getUi().alert(pesan); } catch (e) { /* dijalankan dari editor tanpa UI: abaikan */ }
}
