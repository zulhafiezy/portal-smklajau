/*
 * Portal SMK Lajau: pek data halaman (seperti Kehadiran Kelas).
 * Semasa halaman dibuka, satu permintaan 'pek' mengambil semua paparan yang biasa dibuka oleh guru ini (contoh:
 * setiap kelas dan subjek yang diajar). Membuka paparan itu kemudian terus dari ingatan halaman tanpa menunggu
 * pelayan. Selepas apa-apa disimpan, pek dibuang dan diambil semula di latar supaya paparan sentiasa terkini.
 * Pek hanya disimpan dalam ingatan halaman (bukan dalam pelayar), jadi tiada data tertinggal selepas halaman ditutup.
 */
var Pek = (() => {
  let peta = {}, janji = null, versi = 0;
  const kunci = (aksi, data) => aksi + '|' + JSON.stringify(Object.keys(data || {}).sort().map(k => [k, data[k]]));
  function muat(ambil) {
    const v = ++versi;
    janji = Promise.resolve().then(ambil).then(j => {
      if (v !== versi) return;
      peta = {};
      ((j && j.pek) || []).forEach(e => { peta[kunci(e.aksi, e.data)] = e.jawapan; });
    }).catch(() => {}).finally(() => { if (v === versi) janji = null; });
    return janji;
  }
  /**
   * Jawapan dari pek (salinan), atau null. Jika pek belum sampai, halaman terus bertanya kepada pelayan
   * (tidak menunggu pek), supaya paparan pertama tidak lebih perlahan daripada sebelum ini.
   */
  async function cari(aksi, data) {
    const k = kunci(aksi, data);
    return peta[k] ? JSON.parse(JSON.stringify(peta[k])) : null;
  }
  function batal() { peta = {}; versi++; janji = null; }
  /**
   * Balut fungsi panggil halaman. o.baca: tindakan yang hanya membaca. o.dariPek: tindakan yang boleh dijawab
   * dari pek. Tindakan lain dianggap menulis: pek dibuang dan dimuat semula selepas berjaya.
   */
  function lapis(asal, o) {
    let mula = false, akhir = 0, tiada = false;
    // pelayan lama (belum ada tindakan 'pek'): berhenti mencuba, halaman terus guna panggilan biasa
    const muatPek = () => {
      if (tiada) return Promise.resolve();
      akhir = Date.now();
      return muat(() => asal('pek').catch(e => { if (e && e.kod === 'tiada_tindakan') tiada = true; throw e; }));
    };
    document.addEventListener('visibilitychange', () => { if (!document.hidden && mula && Date.now() - akhir > 5 * 60e3) muatPek(); });
    const f = async (aksi, data) => {
      if (!mula) { mula = true; muatPek(); }
      if (o.dariPek.indexOf(aksi) >= 0) { const ada = await cari(aksi, data); if (ada) return ada; }
      const j = await asal(aksi, data);
      if (o.baca.indexOf(aksi) < 0 && aksi !== 'pek') { batal(); setTimeout(muatPek, 300); }
      return j;
    };
    f.muatPek = muatPek;
    return f;
  }
  return { kunci, muat, cari, batal, lapis, ada: () => Object.keys(peta).length };
})();
