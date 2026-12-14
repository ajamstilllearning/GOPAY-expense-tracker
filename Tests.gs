/***************************************************************
 *  TESTS.gs  -  Uji mandiri. Aman dijalankan kapan saja.
 *  Data tes memakai merchant "TES-DELETE-ME" supaya mudah dihapus.
 ***************************************************************/

function assertSama_(nama, aktual, harapan, gagal) {
  const ok = JSON.stringify(aktual) === JSON.stringify(harapan);
  Logger.log((ok ? '✅ ' : '❌ ') + nama + (ok ? '' : '  -> dapat: ' + JSON.stringify(aktual) + ' | harapan: ' + JSON.stringify(harapan)));
  if (!ok) gagal.n++;
}

/** Uji parser (tidak menulis ke sheet). Semua baris harus ✅. */
function ujiParser() {
  const g = { n: 0 };
  const tz = Session.getScriptTimeZone();
  const skrg = new Date(2026, 11, 4, 15, 12);

  const struk = bersihkanTeks(`Warung Contoh
Rp15.000
Rincian transaksi
Status Selesai
Waktu 15:12
Tanggal 04 Des 2026
ID transaksi ABC123XYZ0001
Acquirer Name Mandiri
Merchant Name Warung Contoh
QRIS RRN 000000000001
Jumlah Rp15.000
Total Rp15.000`);
  const s = parseStruk(struk, skrg);
  assertSama_('struk: nominal', s.nominal, 15000, g);
  assertSama_('struk: merchant', s.merchant, 'Warung Contoh', g);
  assertSama_('struk: waktu', s.waktu, '15:12', g);
  assertSama_('struk: jenis', s.jenis, 'QRIS', g);
  assertSama_('struk: id', s.id, 'ABC123XYZ0001', g);
  assertSama_('struk: tanggal', Utilities.formatDate(s.tanggal, tz, 'yyyy-MM-dd'), '2026-12-04', g);

  const n1 = parseNotifikasi('Pembayaran Rp15.000 ke Warung Bu Sri berhasil', skrg);
  assertSama_('notif1: nominal', n1.nominal, 15000, g);
  assertSama_('notif1: merchant', n1.merchant, 'Warung Bu Sri', g);

  const n2 = parseNotifikasi('Transfer Rp50.000 ke Budi Santoso berhasil', skrg);
  assertSama_('notif2: jenis', n2.jenis, 'Transfer', g);
  assertSama_('notif2: merchant', n2.merchant, 'Budi Santoso', g);

  const n3 = parseNotifikasi('GoPay Kamu bayar Rp1.250.000 di Toko Maju Jaya.', skrg);
  assertSama_('notif3: nominal', n3.nominal, 1250000, g);
  assertSama_('notif3: merchant (pola "di")', n3.merchant, 'Toko Maju Jaya', g);

  const n4 = parseNotifikasi('Promo seru hari ini tanpa nominal', skrg);
  assertSama_('notif4: tanpa nominal -> null', n4, null, g);

  assertSama_('abaikan: top up', CONFIG.ABAIKAN_REGEX.test('Top up GoPay Rp100.000 berhasil'), true, g);
  assertSama_('abaikan: pembayaran biasa', CONFIG.ABAIKAN_REGEX.test('Pembayaran Rp15.000 ke Toko berhasil'), false, g);

  assertSama_('rupiah 1.250.000', parseRupiah('1.250.000'), 1250000, g);
  assertSama_('rupiah 15.000,', parseRupiah('15.000,'), 15000, g);
  assertSama_('keMenit 4:07', keMenit('4:07'), 247, g);

  Logger.log(g.n === 0 ? '\n🎉 SEMUA UJI PARSER LULUS' : '\n⚠️ ' + g.n + ' uji GAGAL. Lihat tanda ❌ di atas.');
  return g.n === 0;
}

/**
 * Uji webhook end-to-end TANPA MacroDroid: mengirim teks tes dua kali ke doPost.
 * Harapan: kiriman pertama 'ok', kedua 'duplikat'. Baris tes dihapus otomatis.
 */
function ujiWebhookLokal() {
  const token = buatTokenWebhook();
  const kirim = () => JSON.parse(doPost({
    parameter: { token: token },
    postData: { contents: 'Pembayaran Rp1.000 ke TES-DELETE-ME berhasil' }
  }).getContent());

  const g = { n: 0 };
  assertSama_('token salah ditolak',
    JSON.parse(doPost({ parameter: { token: 'salah' }, postData: { contents: 'x' } }).getContent()).ok, false, g);
  const a = kirim(), b = kirim();
  assertSama_('kiriman 1 = ok', a.hasil, 'ok', g);
  assertSama_('kiriman 2 = duplikat', b.hasil, 'duplikat', g);
  hapusBarisTes();
  Logger.log(g.n === 0 ? '\n🎉 WEBHOOK & ANTI-DUPLIKAT BEKERJA' : '\n⚠️ ' + g.n + ' uji GAGAL.');
  return g.n === 0;
}

/** Menjalankan semua uji berurutan. */
function ujiSemua() {
  const a = ujiParser();
  const b = ujiWebhookLokal();
  Logger.log(a && b ? '\n✅✅ SEMUA LULUS. Lanjut ke langkah MacroDroid.' : '\n❌ Ada yang gagal. Lihat log di atas.');
}
