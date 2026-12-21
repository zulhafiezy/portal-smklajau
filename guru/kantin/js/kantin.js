/* Portal SMK Lajau: Kebersihan dan Pengurusan Kantin
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Penyelaras kantin (suis "Urus kantin") memeriksa kantin bila-bila masa: setiap item Patuh, Tidak patuh atau Tidak berkaitan.
 * Item Tidak patuh menjadi tindakan susulan sehingga ditanda selesai. Rekod pengendali makanan (suntikan tifoid, sijil kursus),
 * aduan guru dan laporan bulanan dengan PDF. Guru lain hanya menghantar aduan dan melihat aduan sendiri.
 * Semua data disimpan di pelayan portal (Kantin.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const STATUS = { P: 'Patuh', T: 'Tidak patuh', X: 'Tidak berkaitan' };
const JENIS = { kebersihan: 'Kebersihan', harga: 'Harga', makanan: 'Makanan', perkhidmatan: 'Perkhidmatan', lain: 'Lain-lain' };
const TAB_URUS = ['periksa', 'susulan', 'pengendali', 'aduan', 'laporan', 'tetapan'];

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { d: null, tab: 'periksa', borang: null, susTapis: 'buka', sTutup: '', sTarikh: '', adTapis: 'buka', adTutup: '', adBaru: { jenis: '', teks: '' }, pk: null, lap: null, lapBulan: '', tet: null };
window.__kt = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'kantin', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_kantin' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Kantin. Tampal Kantin.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'peringatan', 'periksa', 'laporan', 'pek'], dariPek: ['periksa', 'laporan'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function tkh(d) { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return dd + ' ' + BULAN[m - 1].slice(0, 3) + ' ' + y; }
function tkhMasa(s) { if (!s) return ''; const t = String(s).slice(11, 16); if (!t) return tkh(s); const [h, mi] = t.split(':').map(Number); return tkh(s) + ', ' + (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + (h < 12 ? ' pagi' : h < 19 ? ' petang' : ' malam'); }
function tambahHari(s, n) { const [y, m, d] = s.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
function beza(a, b) { const f = s => { const [y, m, d] = s.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((f(b) - f(a)) / 864e5); }
const pct = p => p == null || p === '' ? '-' : (Math.round(p * 10) / 10) + '%';
const nmBulan = m => { const [y, mm] = m.split('-').map(Number); return BULAN[mm - 1] + ' ' + y; };
const urus = () => !!(S.d && S.d.saya.urus);
const muatHtml = t => `<div class="muat"><span class="spin"></span>${esc(t)}</div>`;
const kosongHtml = t => `<div class="kosong">${esc(t)}</div>`;
function pillSkor(p) { if (p == null) return '<span class="pill">-</span>'; return `<span class="pill ${p >= 90 ? 'ok' : p >= 75 ? 'amb' : 'no'}">${pct(p)}</span>`; }
function pillSijil(st, t) {
  if (!st || st.s === 'tiada') return '<span class="pill">Tiada tarikh</span>';
  const k = st.s === 'tamat' ? 'no' : st.s === 'hampir' ? 'amb' : 'ok';
  const lbl = st.s === 'tamat' ? 'Tamat' : st.s === 'hampir' ? (st.hari === 0 ? 'Tamat hari ini' : st.hari + ' hari lagi') : 'Sah';
  return `${esc(tkh(t))} <span class="pill ${k}">${lbl}</span>`;
}

/* ---------- mula ---------- */
async function mula() {
  if (!token) { keRuangGuru(); return; }
  $('#bTema').onclick = () => {
    const gelap = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const t = gelap ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('smklajau-tema', t); } catch (e) {}
  };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => pergiTab(b.dataset.tab));
  window.addEventListener('beforeunload', e => { if (adaUbah()) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('click', klik);
  document.addEventListener('change', tukar);
  document.addEventListener('input', taip);
  try {
    terima(await Pantas.mula('kantin', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); tandaTab(); lukis(); }));
    const h = (location.hash.match(/t=(\w+)/) || [])[1];
    if (!urus()) S.tab = 'aduan';
    else if (h && TAB_URUS.indexOf(h) >= 0) S.tab = h;
    $('#tabs').hidden = !urus();
    tandaTab(); lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.d = j;
  $('#hSub').textContent = j.saya.nama || '';
}
function adaUbah() { return !!(S.borang && S.borang.ubah) || !!(S.pk && S.pk.ubah) || !!(S.tet && S.tet.ubah) || !!(S.adBaru.teks.trim()); }
function tandaTab() { $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab)); }
function pergiTab(t) {
  if (t === S.tab && !S.borang && !S.pk) return;
  if (((S.borang && S.borang.ubah) || (S.pk && S.pk.ubah) || (S.tet && S.tet.ubah)) && !confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  S.borang = null; S.pk = null; S.tet = null; S.sTutup = ''; S.sTarikh = ''; S.adTutup = ''; S.tab = t;
  try { history.replaceState(null, '', '#t=' + t); } catch (x) {}
  tandaTab(); lukis(); window.scrollTo(0, 0);
}
function lukis() {
  const v = $('#view');
  if (S.tab === 'periksa') v.innerHTML = S.borang ? htmlBorang() : htmlSenaraiPeriksa();
  else if (S.tab === 'susulan') v.innerHTML = htmlSusulan();
  else if (S.tab === 'pengendali') v.innerHTML = S.pk ? htmlPkBorang() : htmlPengendali();
  else if (S.tab === 'aduan') v.innerHTML = htmlAduan();
  else if (S.tab === 'laporan') lukisLaporan();
  else if (S.tab === 'tetapan') v.innerHTML = htmlTetapan();
}
/** Selepas simpanan: terima data baharu dan lukis semula tanpa kehilangan tab. */
function segar(j) { terima(j); S.lap = null; lukis(); }

/* ---------- Pemeriksaan: senarai ---------- */
function htmlSenaraiPeriksa() {
  const d = S.d, L = d.pemeriksaan || [], akhir = L[0];
  const buka = (d.susulan || []).filter(s => s.status === 'buka'), lewat = buka.filter(s => s.lewat).length;
  const tahun = L.filter(p => String(p.tarikh).slice(0, 4) === d.hari.slice(0, 4)).length;
  const lama = akhir ? beza(akhir.tarikh, d.hari) : null;
  let h = `<div class="kepala"><div><h2>Pemeriksaan kantin</h2><p class="sub">${akhir ? `Pemeriksaan terakhir ${esc(tkh(akhir.tarikh))} oleh ${esc(akhir.oleh)}${lama === 0 ? ' (hari ini)' : ` (${lama} hari lalu)`}.` : 'Belum ada pemeriksaan direkodkan.'}</p></div>
    <button class="btn b" type="button" data-x="baru">Pemeriksaan baharu</button></div>`;
  if (lama != null && lama >= 30) h += `<div class="msg amb">Sudah ${lama} hari tanpa pemeriksaan kantin.</div>`;
  h += `<div class="ringkas"><div><b>${akhir ? pct(akhir.peratus) : '-'}</b><span>Skor terakhir</span></div>
    <div><b>${buka.length}</b><span>Tindakan susulan terbuka${lewat ? `, ${lewat} lewat` : ''}</span></div>
    <div><b>${tahun}</b><span>Pemeriksaan tahun ${esc(d.hari.slice(0, 4))}</span></div></div>`;
  if (!L.length) return h + kosongHtml('Tekan "Pemeriksaan baharu" untuk merekod pemeriksaan pertama.');
  h += `<div class="tbw"><table><thead><tr><th>Tarikh</th><th>Pemeriksa</th><th class="c">Skor</th><th class="c">Tidak patuh</th><th class="c">Tidak berkaitan</th></tr></thead><tbody>${L.map(p =>
    `<tr class="klik" data-x="bukaPeriksa" data-id="${esc(p.id)}"><td><b>${esc(tkh(p.tarikh))}</b></td><td>${esc(p.oleh)}</td><td class="c">${pillSkor(p.peratus)}</td><td class="c">${p.tidak || '-'}</td><td class="c">${p.tb || '-'}</td></tr>`).join('')}</tbody></table></div>`;
  return h;
}
async function bukaPeriksa(id) {
  $('#view').innerHTML = muatHtml('Membuka pemeriksaan...');
  try {
    const p = (await panggil('periksa', { id })).periksa;
    const jaw = {};
    p.item.forEach(it => { const j = p.jawapan[it.id]; jaw[it.id] = j ? Object.assign({}, j) : {}; });
    S.borang = { id: p.id, tarikh: p.tarikh, item: p.item, jaw, catatan: p.catatan || '', oleh: p.oleh, susulan: p.susulan || [], ubah: false };
    lukis(); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, 'no'); lukis(); }
}
function baru() {
  const jaw = {}; S.d.item.forEach(it => jaw[it.id] = {});
  S.borang = { id: '', tarikh: S.d.hari, item: S.d.item.slice(), jaw, catatan: '', oleh: S.d.saya.nama, susulan: [], ubah: false };
  lukis(); window.scrollTo(0, 0);
}

/* ---------- Pemeriksaan: borang ---------- */
function kumpul(item) { const g = []; item.forEach(it => { let x = g.find(y => y.b === it.b); if (!x) { x = { b: it.b, L: [] }; g.push(x); } x.L.push(it); }); return g; }
function kiraan(B) {
  let P = 0, T = 0, X = 0, K = 0;
  B.item.forEach(it => { const s = (B.jaw[it.id] || {}).s; if (s === 'P') P++; else if (s === 'T') T++; else if (s === 'X') X++; else K++; });
  return { P, T, X, K, skor: P + T ? Math.round(P * 1000 / (P + T)) / 10 : null };
}
/** Tindakan susulan terbuka daripada pemeriksaan lain, ikut item. */
function terbukaLain(B) {
  const m = {};
  (S.d.susulan || []).forEach(s => { if (s.status === 'buka' && s.periksa !== B.id) (m[s.itemId] = m[s.itemId] || []).push(s); });
  return m;
}
function htmlItem(it, B, lain) {
  const j = B.jaw[it.id] || {}, s = j.s || '', ada = lain[it.id];
  const akhirLalai = tambahHari(B.tarikh || S.d.hari, S.d.susulanHari || 7);
  return `<div class="it${s ? ' st-' + s : ''}" data-it="${esc(it.id)}">
    <div class="nm">${esc(it.n)}${ada ? `<small>Tindakan susulan masih terbuka sejak ${esc(tkh(ada[0].tarikhPeriksa))}</small>` : ''}</div>
    <div class="pilihan">${['P', 'T', 'X'].map(k => `<button type="button" data-x="jawab" data-i="${esc(it.id)}" data-s="${k}" aria-pressed="${s === k}">${k === 'X' ? 'T/B' : STATUS[k]}</button>`).join('')}</div>
    <div class="lanjut"><input data-nota="${esc(it.id)}" value="${esc(j.n || '')}" placeholder="${s === 'T' ? 'Apa yang tidak patuh?' : 'Catatan (pilihan)'}" maxlength="300">
    ${s === 'T' ? `<label>Tarikh akhir tindakan <input type="date" data-akhir="${esc(it.id)}" value="${esc(j.a || akhirLalai)}" min="${esc(B.tarikh)}"></label>` : ''}</div>
  </div>`;
}
function htmlBorang() {
  const B = S.borang, d = S.d, lain = terbukaLain(B), k = kiraan(B);
  const bukaLain = (d.susulan || []).filter(s => s.status === 'buka' && s.periksa !== B.id);
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutupBorang">&lsaquo; Senarai pemeriksaan</button><span class="sp"></span>
    ${B.id ? `<button class="btn s" type="button" data-x="pdfPeriksa">PDF</button><button class="btn s no" type="button" data-x="padamPeriksa">Padam</button>` : ''}</div>
    <h2>${B.id ? 'Pemeriksaan ' + esc(tkh(B.tarikh)) : 'Pemeriksaan baharu'}</h2><p class="sub">${B.id ? 'Diperiksa oleh ' + esc(B.oleh) + '. Anda boleh membetulkan dan menyimpan semula.' : 'Tandakan setiap item. Item Tidak patuh menjadi tindakan susulan.'}</p>
    <div class="kad baris"><div><label class="f">Tarikh pemeriksaan</label><input type="date" data-f="tarikh" value="${esc(B.tarikh)}" max="${esc(d.hari)}"></div>
    <div><label class="f">Pemeriksa</label><div style="padding:9px 0;font-weight:600">${esc(B.oleh)}</div></div></div>`;
  if (bukaLain.length) {
    h += `<div class="kad"><h3>Tindakan susulan yang masih terbuka (${bukaLain.length})</h3><p class="tolong">Semak semasa pemeriksaan ini. Tanda selesai jika sudah dibaiki.</p><div class="senarai">${bukaLain.map(s => htmlSus(s, true)).join('')}</div></div>`;
  }
  h += `<div class="alat"><button class="btn s" type="button" data-x="semuaPatuh">Tanda semua yang belum ditanda sebagai Patuh</button></div>`;
  kumpul(B.item).forEach(g => { h += `<div class="grp">${esc(g.b)}</div><div class="item-l">${g.L.map(it => htmlItem(it, B, lain)).join('')}</div>`; });
  h += `<label class="f" style="margin-top:16px">Catatan keseluruhan (pilihan)</label><textarea data-f="catatan" maxlength="1000" placeholder="Contoh: kantin bersih, perlu pantau kawasan sinki.">${esc(B.catatan)}</textarea>
    <div class="melekat" id="jumBar">${htmlJumlah(k)}</div>`;
  return h;
}
function htmlJumlah(k) {
  return `<span class="skor" id="skor">${k.skor == null ? '-' : pct(k.skor)}</span><span class="ket">${k.P} patuh, ${k.T} tidak patuh, ${k.X} tidak berkaitan${k.K ? `, <b class="tanda">${k.K} belum ditanda</b>` : ''}</span>
    <button class="btn b" type="button" data-x="simpanPeriksa">Simpan pemeriksaan</button>`;
}
function kemasItem(id) {
  const B = S.borang, it = B.item.find(x => x.id === id), el = $(`.it[data-it="${CSS.escape(id)}"]`);
  if (it && el) el.outerHTML = htmlItem(it, B, terbukaLain(B));
  const j = $('#jumBar'); if (j) j.innerHTML = htmlJumlah(kiraan(B));
}
async function simpanPeriksa(btn) {
  const B = S.borang, k = kiraan(B);
  $$('.it.kosong-m').forEach(e => e.classList.remove('kosong-m'));
  if (k.K) {
    B.item.forEach(it => { if (!(B.jaw[it.id] || {}).s) { const e = $(`.it[data-it="${CSS.escape(it.id)}"]`); if (e) e.classList.add('kosong-m'); } });
    const e1 = $('.it.kosong-m'); if (e1 && e1.scrollIntoView) e1.scrollIntoView({ behavior: 'smooth', block: 'center' });
    toast(k.K + ' item belum ditanda.', 'no'); return;
  }
  if (!B.tarikh) { toast('Pilih tarikh pemeriksaan.', 'no'); return; }
  const jawapan = {};
  B.item.forEach(it => { const j = B.jaw[it.id]; const x = { s: j.s }; if (j.n) x.n = j.n; if (j.s === 'T') x.a = j.a || tambahHari(B.tarikh, S.d.susulanHari || 7); jawapan[it.id] = x; });
  sibuk(btn, true);
  try {
    const j = await panggil('simpanPeriksa', { id: B.id, tarikh: B.tarikh, jawapan, catatan: B.catatan });
    S.borang = null; toast(k.T ? `Pemeriksaan disimpan. ${k.T} tindakan susulan direkodkan.` : 'Pemeriksaan disimpan.'); segar(j); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function padamPeriksa(btn) {
  const B = S.borang;
  if (!confirm(`Padam pemeriksaan ${tkh(B.tarikh)}? Tindakan susulan daripada pemeriksaan ini juga dipadam.`)) return;
  sibuk(btn, true);
  try { const j = await panggil('padamPeriksa', { id: B.id }); S.borang = null; toast('Pemeriksaan dipadam.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Tindakan susulan ---------- */
function htmlSus(s, ringkas) {
  const lewatH = s.lewat ? beza(s.akhir, S.d.hari) : 0;
  let h = `<div class="sus${s.lewat ? ' lewat' : ''}${s.status === 'selesai' ? ' selesai' : ''}" data-sus="${esc(s.id)}">
    <div><b>${esc(s.item)}</b><small>${esc(s.bahagian)} &middot; daripada pemeriksaan ${esc(tkh(s.tarikhPeriksa))}</small>${s.nota ? `<p>${esc(s.nota)}</p>` : ''}</div>
    <div class="kanan">`;
  if (s.status === 'buka') {
    h += `<span>Tarikh akhir ${esc(tkh(s.akhir))} ${s.lewat ? `<span class="pill no">Lewat ${lewatH} hari</span>` : ''}</span>
      <span class="bt">${S.sTutup === s.id || S.sTarikh === s.id ? '' : `<button class="btn s b" type="button" data-x="sTutup" data-id="${esc(s.id)}">Tanda selesai</button>${ringkas ? '' : `<button class="btn s" type="button" data-x="sTarikh" data-id="${esc(s.id)}">Tukar tarikh</button>`}`}</span>`;
  } else h += `<span class="pill ok">Selesai ${esc(tkh(s.selesaiPada))}</span>${ringkas ? '' : `<span class="bt"><button class="btn s" type="button" data-x="sBuka" data-id="${esc(s.id)}">Buka semula</button></span>`}`;
  h += `</div>`;
  if (S.sTutup === s.id) h += `<div class="inline"><input data-snota placeholder="Apa yang sudah dibuat? (pilihan)" maxlength="300"><button class="btn s b" type="button" data-x="sSah" data-id="${esc(s.id)}">Simpan selesai</button><button class="btn s" type="button" data-x="sBatal">Batal</button></div>`;
  if (S.sTarikh === s.id) h += `<div class="inline"><input type="date" data-sakhir value="${esc(s.akhir)}" min="${esc(s.tarikhPeriksa)}" style="flex:0 1 200px"><button class="btn s b" type="button" data-x="sSahTarikh" data-id="${esc(s.id)}">Simpan tarikh</button><button class="btn s" type="button" data-x="sBatal">Batal</button></div>`;
  if (s.status === 'selesai' && (s.selesaiNota || s.selesaiOleh)) h += `<div class="jawab"><b>${esc(s.selesaiOleh)}:</b> ${esc(s.selesaiNota || 'Ditanda selesai.')}</div>`;
  return h + '</div>';
}
function htmlSusulan() {
  const L = S.d.susulan || [], buka = L.filter(s => s.status === 'buka'), sel = L.filter(s => s.status === 'selesai');
  const lewat = buka.filter(s => s.lewat).length;
  let h = `<div class="kepala"><div><h2>Tindakan susulan</h2><p class="sub">${buka.length ? `${buka.length} belum selesai${lewat ? `, ${lewat} melepasi tarikh akhir` : ''}.` : 'Semua tindakan susulan sudah selesai.'}</p></div></div>
    <div class="penapis">${[['buka', `Belum selesai (${buka.length})`], ['selesai', `Selesai (${sel.length})`], ['semua', 'Semua']].map(([k, t]) => `<button type="button" data-x="susTapis" data-k="${k}" aria-pressed="${S.susTapis === k}">${t}</button>`).join('')}</div>`;
  const D = S.susTapis === 'buka' ? buka : S.susTapis === 'selesai' ? sel : L;
  if (!D.length) return h + kosongHtml(S.susTapis === 'buka' ? 'Tiada tindakan susulan yang belum selesai.' : 'Tiada rekod.');
  return h + `<div class="senarai">${D.map(s => htmlSus(s, false)).join('')}</div>` + (S.susTapis !== 'buka' ? '<p class="tolong" style="margin-top:10px">Tindakan yang selesai lebih 120 hari lalu ada dalam laporan bulanan.</p>' : '');
}
async function susulan(btn, data, mesej) {
  sibuk(btn, true);
  try { const j = await panggil('susulan', data); S.sTutup = ''; S.sTarikh = ''; toast(mesej); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Pengendali makanan ---------- */
function htmlPengendali() {
  const L = S.d.pengendali || [];
  let h = `<div class="kepala"><div><h2>Pengendali makanan</h2><p class="sub">Ruang Guru mengingatkan anda 30 hari sebelum suntikan tifoid atau sijil kursus tamat.</p></div>
    <button class="btn b" type="button" data-x="pkBaru">Tambah pengendali</button></div>`;
  if (!L.length) return h + kosongHtml('Belum ada pengendali makanan. Tambah pekerja kantin dan tarikh tamat suntikan tifoid serta sijil kursus mereka.');
  return h + `<div class="tbw"><table><thead><tr><th>Nama</th><th>Jawatan</th><th>Suntikan tifoid tamat</th><th>Sijil kursus tamat</th><th></th></tr></thead><tbody>${L.map(p =>
    `<tr class="${p.aktif ? '' : 'pasif'}"><td><b>${esc(p.nama)}</b>${p.aktif ? '' : ' <span class="pill">Tidak aktif</span>'}${p.catatan ? `<br><small style="color:var(--lemah)">${esc(p.catatan)}</small>` : ''}</td><td>${esc(p.jawatan || '-')}</td>
    <td>${pillSijil(p.stTifoid, p.tifoid)}</td><td>${pillSijil(p.stKursus, p.kursus)}</td><td><button class="btn s" type="button" data-x="pkUbah" data-id="${esc(p.id)}">Ubah</button></td></tr>`).join('')}</tbody></table></div>`;
}
function htmlPkBorang() {
  const p = S.pk;
  return `<div class="alat"><button class="btn s" type="button" data-x="pkTutup">&lsaquo; Senarai pengendali</button></div>
    <h2>${p.id ? 'Ubah ' + esc(p.nama) : 'Tambah pengendali makanan'}</h2><p class="sub">Kosongkan tarikh jika tiada.</p>
    <div class="kad"><div class="borang-p">
     <div><label class="f">Nama</label><input data-pk="nama" value="${esc(p.nama)}" maxlength="80"></div>
     <div><label class="f">Jawatan</label><input data-pk="jawatan" value="${esc(p.jawatan)}" maxlength="60" placeholder="Contoh: Pengusaha, Tukang masak, Pembantu" list="ktJawatan">
      <datalist id="ktJawatan"><option value="Pengusaha"><option value="Tukang masak"><option value="Pembantu"><option value="Juruwang"></datalist></div>
     <div><label class="f">Tarikh tamat suntikan tifoid</label><input type="date" data-pk="tifoid" value="${esc(p.tifoid)}"></div>
     <div><label class="f">Tarikh tamat sijil kursus pengendali makanan</label><input type="date" data-pk="kursus" value="${esc(p.kursus)}"></div>
     <div><label class="f">Catatan (pilihan)</label><input data-pk="catatan" value="${esc(p.catatan)}" maxlength="200"></div>
     <div><label class="f">Status</label><select data-pk="aktif"><option value="ya"${p.aktif ? ' selected' : ''}>Masih bekerja</option><option value="tidak"${p.aktif ? '' : ' selected'}>Tidak aktif (sudah berhenti)</option></select></div>
    </div>
    <div class="alat" style="margin:0"><button class="btn b" type="button" data-x="pkSimpan">Simpan</button><button class="btn" type="button" data-x="pkTutup">Batal</button><span class="sp"></span>
    ${p.id ? '<button class="btn no" type="button" data-x="pkPadam">Padam</button>' : ''}</div></div>`;
}
async function pkSimpan(btn) {
  const p = S.pk;
  if (!p.nama.trim()) { toast('Isi nama pengendali.', 'no'); return; }
  sibuk(btn, true);
  try { const j = await panggil('pengendali', { pengendali: { id: p.id, nama: p.nama, jawatan: p.jawatan, tifoid: p.tifoid, kursus: p.kursus, catatan: p.catatan, aktif: p.aktif } }); S.pk = null; toast('Pengendali disimpan.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function pkPadam(btn) {
  if (!confirm(`Padam rekod ${S.pk.nama}? Jika pekerja ini sudah berhenti, anda boleh tanda Tidak aktif sahaja.`)) return;
  sibuk(btn, true);
  try { const j = await panggil('padamPengendali', { id: S.pk.id }); S.pk = null; toast('Rekod dipadam.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Aduan ---------- */
function htmlAduanBaris(a, semua) {
  let h = `<div class="sus${a.status === 'buka' ? '' : ' selesai'}"><div><b>${esc(JENIS[a.jenis] || a.jenis)}</b><small>${esc(tkhMasa(a.masa))}${semua && a.nama ? ' &middot; ' + esc(a.nama) : ''}</small><p>${esc(a.teks)}</p></div>
    <div class="kanan">${a.status === 'buka' ? '<span class="pill amb">Belum ditutup</span>' : `<span class="pill ok">Selesai ${esc(tkh(a.ditutupPada))}</span>`}
    ${semua ? `<span class="bt">${a.status === 'buka' ? (S.adTutup === a.id ? '' : `<button class="btn s b" type="button" data-x="adTutup" data-id="${esc(a.id)}">Tutup aduan</button>`) : `<button class="btn s" type="button" data-x="adBuka" data-id="${esc(a.id)}">Buka semula</button>`}</span>` : ''}</div>`;
  if (semua && S.adTutup === a.id) h += `<div class="inline"><textarea data-abalas maxlength="400" placeholder="Tindakan yang diambil. Guru yang mengadu akan melihat catatan ini."></textarea><button class="btn s b" type="button" data-x="adSah" data-id="${esc(a.id)}">Simpan dan tutup</button><button class="btn s" type="button" data-x="adBatal">Batal</button></div>`;
  if (a.status === 'selesai' && a.tindakan) h += `<div class="jawab"><b>Tindakan${a.ditutupOleh ? ' (' + esc(a.ditutupOleh) + ')' : ''}:</b> ${esc(a.tindakan)}</div>`;
  return h + '</div>';
}
function htmlAduan() {
  const d = S.d, A = S.adBaru;
  let h = `<div class="kepala"><div><h2>Aduan kantin</h2><p class="sub">Aduan anda dihantar kepada penyelaras kantin, yang akan mengambil tindakan dan menutup aduan.</p></div></div>
    <div class="kad"><h3>Hantar aduan</h3><div class="borang-p" style="grid-template-columns:minmax(180px,240px) 1fr">
     <div><label class="f">Jenis</label><select data-ad="jenis"><option value="">Pilih jenis</option>${(d.jenisAduan || Object.keys(JENIS)).map(j => `<option value="${j}"${A.jenis === j ? ' selected' : ''}>${esc(JENIS[j] || j)}</option>`).join('')}</select></div>
     <div><label class="f">Aduan</label><textarea data-ad="teks" maxlength="600" placeholder="Contoh: harga nasi lemak naik tanpa notis.">${esc(A.teks)}</textarea></div></div>
     <button class="btn b" type="button" data-x="adHantar">Hantar aduan</button></div>`;
  const saya = d.aduanSaya || [];
  h += `<div class="grp">Aduan saya</div>` + (saya.length ? `<div class="senarai">${saya.map(a => htmlAduanBaris(a, false)).join('')}</div>` : kosongHtml('Anda belum menghantar aduan.'));
  if (urus()) {
    const L = d.aduan || [], buka = L.filter(a => a.status === 'buka'), sel = L.filter(a => a.status !== 'buka');
    const D = S.adTapis === 'buka' ? buka : sel;
    h += `<div class="grp">Semua aduan (penyelaras)</div><div class="penapis">${[['buka', `Belum ditutup (${buka.length})`], ['selesai', `Sudah ditutup (${sel.length})`]].map(([k, t]) => `<button type="button" data-x="adTapis" data-k="${k}" aria-pressed="${S.adTapis === k}">${t}</button>`).join('')}</div>`
      + (D.length ? `<div class="senarai">${D.map(a => htmlAduanBaris(a, true)).join('')}</div>` : kosongHtml(S.adTapis === 'buka' ? 'Tiada aduan yang belum ditutup.' : 'Tiada aduan yang ditutup dalam 120 hari lalu.'));
  }
  return h;
}
async function adHantar(btn) {
  const A = S.adBaru;
  if (!A.jenis) { toast('Pilih jenis aduan.', 'no'); return; }
  if (A.teks.trim().length < 5) { toast('Tulis aduan anda dengan ringkas.', 'no'); return; }
  sibuk(btn, true);
  try { const j = await panggil('aduan', { jenis: A.jenis, teks: A.teks }); S.adBaru = { jenis: '', teks: '' }; toast('Aduan dihantar kepada penyelaras kantin.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function adTutup(btn, id, buka) {
  const data = { id };
  if (buka) data.buka = true;
  else {
    const t = ($('[data-abalas]') || {}).value || '';
    if (!t.trim()) { toast('Tulis tindakan yang diambil.', 'no'); return; }
    data.balas = t;
  }
  sibuk(btn, true);
  try { const j = await panggil('tutupAduan', data); S.adTutup = ''; toast(buka ? 'Aduan dibuka semula.' : 'Aduan ditutup.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Laporan ---------- */
function senaraiBulan() {
  const h = S.d.hari, out = [];
  let [y, m] = h.split('-').map(Number);
  for (let i = 0; i < 12; i++) { out.push(y + '-' + String(m).padStart(2, '0')); m--; if (!m) { m = 12; y--; } }
  return out;
}
async function lukisLaporan(paksa) {
  const v = $('#view');
  if (!S.lapBulan) S.lapBulan = S.d.hari.slice(0, 7);
  const kepala = `<div class="kepala"><div><h2>Laporan bulanan</h2><p class="sub">Untuk mesyuarat: ringkasan pemeriksaan, tindakan susulan, aduan dan pengendali makanan.</p></div></div>
    <div class="alat"><select data-pilih="bulan">${senaraiBulan().map(m => `<option value="${m}"${m === S.lapBulan ? ' selected' : ''}>${esc(nmBulan(m))}</option>`).join('')}</select><span class="sp"></span><button class="btn" type="button" data-x="pdfLap"${S.lap && S.lap.bulan === S.lapBulan ? '' : ' disabled'}>Muat turun PDF</button></div>`;
  if (!paksa && S.lap && S.lap.bulan === S.lapBulan) { v.innerHTML = kepala + htmlLaporan(S.lap); return; }
  v.innerHTML = kepala + muatHtml('Menyediakan laporan...');
  try {
    S.lap = (await panggil('laporan', { bulan: S.lapBulan })).laporan;
    if (S.tab === 'laporan') lukisLaporan();
  } catch (e) { v.innerHTML = kepala + `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="lapSemula">Cuba lagi</button>`; }
}
function jadualLaporan(L, pdf) {
  const b = {};
  b.periksa = L.pemeriksaan.length ? `<table><thead><tr><th>Tarikh</th><th>Pemeriksa</th><th>Skor</th><th>Item tidak patuh</th></tr></thead><tbody>${L.pemeriksaan.map(p =>
    `<tr><td>${esc(tkh(p.tarikh))}</td><td>${esc(p.oleh)}</td><td class="c">${pct(p.peratus)}</td><td style="text-align:left">${p.tidakPatuh.length ? p.tidakPatuh.map(t => esc(t.n) + (t.nota ? ` <i>(${esc(t.nota)})</i>` : '')).join('<br>') : '-'}</td></tr>`).join('')}</tbody></table>` : '<p>Tiada pemeriksaan dalam bulan ini.</p>';
  b.kerap = L.kerap.length ? `<table><thead><tr><th>Item</th><th>Bahagian</th><th>Kali tidak patuh</th></tr></thead><tbody>${L.kerap.map(k => `<tr><td>${esc(k.n)}</td><td>${esc(k.b)}</td><td class="c">${k.kali}</td></tr>`).join('')}</tbody></table>` : '<p>Tiada item tidak patuh.</p>';
  b.sus = L.susulan.senaraiBuka.length ? `<table><thead><tr><th>Item</th><th>Daripada pemeriksaan</th><th>Tarikh akhir</th><th>Status</th></tr></thead><tbody>${L.susulan.senaraiBuka.map(s =>
    `<tr><td>${esc(s.item)}${s.nota ? `<br><small>${esc(s.nota)}</small>` : ''}</td><td>${esc(tkh(s.tarikhPeriksa))}</td><td>${esc(tkh(s.akhir))}</td><td class="c">${s.lewat ? 'Lewat' : 'Dalam tempoh'}</td></tr>`).join('')}</tbody></table>` : '<p>Tiada tindakan susulan yang belum selesai.</p>';
  b.aduan = L.aduan.senarai.length ? `<table><thead><tr><th>Tarikh</th><th>Jenis</th><th>Aduan</th><th>Tindakan</th></tr></thead><tbody>${L.aduan.senarai.map(a =>
    `<tr><td>${esc(tkh(a.masa))}</td><td>${esc(JENIS[a.jenis] || a.jenis)}</td><td style="text-align:left">${esc(a.teks)}</td><td style="text-align:left">${a.status === 'selesai' ? esc(a.tindakan) : '<i>Belum ditutup</i>'}</td></tr>`).join('')}</tbody></table>` : '<p>Tiada aduan dalam bulan ini.</p>';
  const stT = st => !st || st.s === 'tiada' ? 'Tiada tarikh' : st.s === 'tamat' ? 'Tamat' : st.s === 'hampir' ? 'Hampir tamat' : 'Sah';
  b.pk = L.pengendali.length ? `<table><thead><tr><th>Nama</th><th>Jawatan</th><th>Suntikan tifoid</th><th>Sijil kursus</th></tr></thead><tbody>${L.pengendali.map(p =>
    `<tr><td>${esc(p.nama)}</td><td>${esc(p.jawatan || '-')}</td><td>${esc(p.tifoid ? tkh(p.tifoid) : '-')} (${stT(p.stTifoid)})</td><td>${esc(p.kursus ? tkh(p.kursus) : '-')} (${stT(p.stKursus)})</td></tr>`).join('')}</tbody></table>` : '<p>Tiada rekod pengendali makanan.</p>';
  b.trend = pdf ? `<table><thead><tr>${L.trend.map(t => `<th>${esc(BULAN[Number(t.bulan.slice(5)) - 1].slice(0, 3))}</th>`).join('')}</tr></thead><tbody><tr>${L.trend.map(t => `<td>${t.purata == null ? '-' : pct(t.purata)}</td>`).join('')}</tr></tbody></table>`
    : `<div class="trend">${L.trend.map(t => `<div title="${esc(nmBulan(t.bulan))}: ${t.bil} pemeriksaan"><b>${t.purata == null ? '' : Math.round(t.purata) + '%'}</b><i class="${t.purata == null ? 'kosong' : ''}" style="height:${t.purata == null ? 2 : Math.max(4, t.purata)}%"></i><span>${esc(BULAN[Number(t.bulan.slice(5)) - 1].slice(0, 3))}</span></div>`).join('')}</div>`;
  return b;
}
function ringkasLaporan(L) {
  return [['Pemeriksaan', L.pemeriksaan.length], ['Purata skor', L.purata == null ? '-' : pct(L.purata)], ['Tindakan susulan baharu', L.susulan.baharu],
    ['Susulan diselesaikan', L.susulan.selesai], ['Susulan belum selesai', L.susulan.buka + (L.susulan.lewat ? ` (${L.susulan.lewat} lewat)` : '')], ['Aduan', L.aduan.jumlah + (L.aduan.jumlah ? ` (${L.aduan.selesai} ditutup)` : '')]];
}
function htmlLaporan(L) {
  const b = jadualLaporan(L, false);
  return `<div class="ringkas">${ringkasLaporan(L).map(([k, v]) => `<div><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join('')}</div>
    <div class="kad"><h3>Trend purata skor 12 bulan</h3>${b.trend}</div>
    <div class="kad an"><h3>Pemeriksaan ${esc(nmBulan(L.bulan))}</h3><div class="tbw">${b.periksa}</div></div>
    <div class="kad an"><h3>Item paling kerap tidak patuh</h3>${b.kerap}</div>
    <div class="kad an"><h3>Tindakan susulan belum selesai (setakat hari ini)</h3>${b.sus}</div>
    <div class="kad an"><h3>Aduan ${esc(nmBulan(L.bulan))}</h3>${b.aduan}</div>
    <div class="kad an"><h3>Pengendali makanan</h3>${b.pk}</div>`;
}
function pdfLap(btn) {
  const L = S.lap; if (!L) return;
  const b = jadualLaporan(L, true);
  const ring = `<table><tbody>${ringkasLaporan(L).map(([k, v]) => `<tr><td>${esc(k)}</td><td>${esc(v)}</td></tr>`).join('')}</tbody></table>`;
  janaPdf(btn, 'Laporan Kantin ' + nmBulan(L.bulan), 'Kebersihan dan Pengurusan Kantin', [
    { h2: 'Ringkasan', html: ring }, { h2: 'Trend purata skor 12 bulan', html: b.trend }, { h2: 'Pemeriksaan', html: b.periksa },
    { h2: 'Item paling kerap tidak patuh', html: b.kerap }, { h2: 'Tindakan susulan belum selesai', html: b.sus }, { h2: 'Aduan', html: b.aduan }, { h2: 'Pengendali makanan', html: b.pk }
  ], 'Laporan_Kantin_' + L.bulan);
}
function pdfPeriksa(btn) {
  const B = S.borang, k = kiraan(B);
  const blok = [{ h2: '', html: `<table><tbody><tr><td>Tarikh</td><td>${esc(tkh(B.tarikh))}</td></tr><tr><td>Pemeriksa</td><td>${esc(B.oleh)}</td></tr><tr><td>Skor</td><td>${k.skor == null ? '-' : pct(k.skor)} (${k.P} patuh, ${k.T} tidak patuh, ${k.X} tidak berkaitan)</td></tr>${B.catatan ? `<tr><td>Catatan</td><td>${esc(B.catatan)}</td></tr>` : ''}</tbody></table>` }];
  kumpul(B.item).forEach(g => blok.push({ h2: g.b, html: `<table><thead><tr><th>Item</th><th>Status</th><th>Catatan</th></tr></thead><tbody>${g.L.map(it => { const j = B.jaw[it.id] || {}; return `<tr><td>${esc(it.n)}</td><td class="st-${j.s || ''}">${esc(STATUS[j.s] || '-')}</td><td style="text-align:left">${esc(j.n || '')}${j.s === 'T' ? ` (tindakan sebelum ${esc(tkh(j.a))})` : ''}</td></tr>`; }).join('')}</tbody></table>` }));
  janaPdf(btn, 'Pemeriksaan Kantin ' + tkh(B.tarikh), 'Kebersihan dan Pengurusan Kantin', blok, 'Pemeriksaan_Kantin_' + B.tarikh);
}

/* ---------- Tetapan ---------- */
function htmlTetapan() {
  if (!S.tet) S.tet = { item: S.d.item.map(x => Object.assign({}, x)), ubah: false };
  const T = S.tet, bh = [...new Set(T.item.map(i => i.b).filter(Boolean))];
  return `<div class="kepala"><div><h2>Item pemeriksaan</h2><p class="sub">Perubahan hanya digunakan untuk pemeriksaan baharu. Pemeriksaan lama kekal dengan item asalnya.</p></div></div>
    <div class="kad tet">${T.item.map((it, i) => `<div class="tet-i"><span class="no">${i + 1}</span><input data-tb="${i}" value="${esc(it.b)}" placeholder="Bahagian" list="ktBh" maxlength="60"><input data-tn="${i}" value="${esc(it.n)}" placeholder="Item" maxlength="120"><button class="btn s no" type="button" data-x="buangItem" data-i="${i}" aria-label="Buang item ${i + 1}">&times;</button></div>`).join('')}
    <datalist id="ktBh">${bh.map(b => `<option value="${esc(b)}">`).join('')}</datalist>
    <button class="btn s" type="button" data-x="tambahItem">Tambah item</button></div>
    <div class="melekat"><button class="btn b" type="button" data-x="simpanTet">Simpan item</button><span class="simpan-st ket">${T.ubah ? 'Belum disimpan.' : ''}</span></div>`;
}
async function simpanTet(btn) {
  const item = S.tet.item.filter(i => i.n.trim());
  if (!item.length) { toast('Sekurang-kurangnya satu item.', 'no'); return; }
  sibuk(btn, true);
  try { const j = await panggil('tetapan', { item }); S.tet = null; toast('Item pemeriksaan disimpan.'); segar(j); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- peristiwa ---------- */
async function klik(e) {
  const b = e.target.closest('[data-x]');
  if (!b) return;
  const x = b.dataset.x, id = b.dataset.id;
  if (x === 'baru') baru();
  else if (x === 'bukaPeriksa') bukaPeriksa(id);
  else if (x === 'tutupBorang') { if (S.borang && S.borang.ubah && !confirm('Pemeriksaan belum disimpan. Tinggalkan?')) return; S.borang = null; lukis(); }
  else if (x === 'jawab') {
    const B = S.borang, i = b.dataset.i, j = B.jaw[i] = B.jaw[i] || {};
    j.s = j.s === b.dataset.s ? '' : b.dataset.s;
    if (j.s === 'T' && !j.a) j.a = tambahHari(B.tarikh || S.d.hari, S.d.susulanHari || 7);
    B.ubah = true; kemasItem(i);
    if (j.s === 'T') { const n = $(`[data-nota="${CSS.escape(i)}"]`); if (n && !n.value) n.focus(); }
  }
  else if (x === 'semuaPatuh') { const B = S.borang; let n = 0; B.item.forEach(it => { const j = B.jaw[it.id] = B.jaw[it.id] || {}; if (!j.s) { j.s = 'P'; n++; } }); if (n) B.ubah = true; lukis(); toast(n ? n + ' item ditanda Patuh.' : 'Semua item sudah ditanda.'); }
  else if (x === 'simpanPeriksa') simpanPeriksa(b);
  else if (x === 'padamPeriksa') padamPeriksa(b);
  else if (x === 'pdfPeriksa') pdfPeriksa(b);
  else if (x === 'susTapis') { S.susTapis = b.dataset.k; lukis(); }
  else if (x === 'sTutup') { S.sTutup = id; S.sTarikh = ''; lukisTerus(); const i = $('[data-snota]'); if (i) i.focus(); }
  else if (x === 'sTarikh') { S.sTarikh = id; S.sTutup = ''; lukisTerus(); }
  else if (x === 'sBatal') { S.sTutup = ''; S.sTarikh = ''; lukisTerus(); }
  else if (x === 'sSah') susulan(b, { id, buat: 'selesai', nota: ($('[data-snota]') || {}).value || '' }, 'Tindakan susulan ditanda selesai.');
  else if (x === 'sSahTarikh') { const v = ($('[data-sakhir]') || {}).value; if (!v) { toast('Pilih tarikh.', 'no'); return; } susulan(b, { id, buat: 'akhir', akhir: v }, 'Tarikh akhir ditukar.'); }
  else if (x === 'sBuka') { if (confirm('Buka semula tindakan susulan ini?')) susulan(b, { id, buat: 'buka' }, 'Tindakan susulan dibuka semula.'); }
  else if (x === 'pkBaru') { S.pk = { id: '', nama: '', jawatan: '', tifoid: '', kursus: '', catatan: '', aktif: true, ubah: false }; lukis(); const i = $('[data-pk=nama]'); if (i) i.focus(); }
  else if (x === 'pkUbah') { const p = S.d.pengendali.find(q => q.id === id); if (p) { S.pk = { id: p.id, nama: p.nama, jawatan: p.jawatan || '', tifoid: p.tifoid || '', kursus: p.kursus || '', catatan: p.catatan || '', aktif: p.aktif, ubah: false }; lukis(); } }
  else if (x === 'pkTutup') { if (S.pk && S.pk.ubah && !confirm('Perubahan belum disimpan. Tinggalkan?')) return; S.pk = null; lukis(); }
  else if (x === 'pkSimpan') pkSimpan(b);
  else if (x === 'pkPadam') pkPadam(b);
  else if (x === 'adHantar') adHantar(b);
  else if (x === 'adTapis') { S.adTapis = b.dataset.k; S.adTutup = ''; lukis(); }
  else if (x === 'adTutup') { S.adTutup = id; lukis(); const t = $('[data-abalas]'); if (t) t.focus(); }
  else if (x === 'adBatal') { S.adTutup = ''; lukis(); }
  else if (x === 'adSah') adTutup(b, id, false);
  else if (x === 'adBuka') { if (confirm('Buka semula aduan ini?')) adTutup(b, id, true); }
  else if (x === 'lapSemula') lukisLaporan(true);
  else if (x === 'pdfLap') pdfLap(b);
  else if (x === 'tambahItem') { const akhir = S.tet.item[S.tet.item.length - 1]; S.tet.item.push({ id: '', b: akhir ? akhir.b : '', n: '' }); S.tet.ubah = true; lukis(); const i = $$('[data-tn]').pop(); if (i) i.focus(); }
  else if (x === 'buangItem') { S.tet.item.splice(Number(b.dataset.i), 1); S.tet.ubah = true; lukis(); }
  else if (x === 'simpanTet') simpanTet(b);
}
/** Lukis semula tab semasa tetapi kekalkan kedudukan skrol (untuk butang dalam senarai). */
function lukisTerus() { const y = window.scrollY || 0; lukis(); try { window.scrollTo(0, y); } catch (e) {} }
function tukar(e) {
  const t = e.target;
  if (t.dataset.f === 'tarikh' && S.borang) {
    const lama = S.borang.tarikh; S.borang.tarikh = t.value; S.borang.ubah = true;
    // anjak tarikh akhir lalai item Tidak patuh mengikut tarikh pemeriksaan
    if (t.value && lama) Object.values(S.borang.jaw).forEach(j => { if (j.s === 'T' && j.a === tambahHari(lama, S.d.susulanHari || 7)) j.a = tambahHari(t.value, S.d.susulanHari || 7); });
    lukisTerus();
  }
  else if (t.dataset.akhir !== undefined && S.borang) { (S.borang.jaw[t.dataset.akhir] = S.borang.jaw[t.dataset.akhir] || {}).a = t.value; S.borang.ubah = true; }
  else if (t.dataset.pilih === 'bulan') { S.lapBulan = t.value; lukisLaporan(); }
  else if (t.dataset.ad === 'jenis') S.adBaru.jenis = t.value;
  else if (t.dataset.pk && S.pk) { S.pk[t.dataset.pk] = t.dataset.pk === 'aktif' ? t.value === 'ya' : t.value; S.pk.ubah = true; }
}
function taip(e) {
  const t = e.target;
  if (t.dataset.nota !== undefined && S.borang) { (S.borang.jaw[t.dataset.nota] = S.borang.jaw[t.dataset.nota] || {}).n = t.value; S.borang.ubah = true; }
  else if (t.dataset.f === 'catatan' && S.borang) { S.borang.catatan = t.value; S.borang.ubah = true; }
  else if (t.dataset.ad === 'teks') S.adBaru.teks = t.value;
  else if (t.dataset.pk && S.pk && t.tagName !== 'SELECT') { S.pk[t.dataset.pk] = t.value; S.pk.ubah = true; }
  else if (S.tet && (t.dataset.tn !== undefined || t.dataset.tb !== undefined)) {
    const i = Number(t.dataset.tn !== undefined ? t.dataset.tn : t.dataset.tb);
    S.tet.item[i][t.dataset.tn !== undefined ? 'n' : 'b'] = t.value; S.tet.ubah = true;
    const st = $('.melekat .simpan-st'); if (st) st.textContent = 'Belum disimpan.';
  }
}

/* ---------- PDF ---------- */
function muatSkrip(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Tidak dapat memuat pustaka PDF.')); document.head.appendChild(s); }); }
async function sediaPdf() {
  if (!window.html2canvas) await muatSkrip(H2C_CDN);
  if (!(window.jspdf && window.jspdf.jsPDF)) await muatSkrip(JSPDF_CDN);
}
function potongHalaman(root, H) {
  const pages = []; let y0 = 0;
  for (let guard = 0; guard < 300; guard++) {
    const rt = root.getBoundingClientRect().top, at = [];
    const add = (el, keep, tag) => { const r = el.getBoundingClientRect(); at.push({ el, top: r.top - rt, bottom: r.bottom - rt, keep, tag }); };
    for (const el of root.children) {
      if (el.tagName === 'TABLE') { if (el.tHead) add(el.tHead, true, 'thead'); [...el.tBodies].forEach(tb => [...tb.rows].forEach(r => add(r, false, 'row'))); if (el.tFoot) add(el.tFoot, false, 'blk'); }
      else add(el, el.tagName === 'H2' || el.classList.contains('ph'), 'blk');
    }
    const i0 = at.findIndex(a => a.top >= y0 - 1);
    if (i0 < 0) break;
    let j = i0;
    while (j + 1 < at.length && at[j + 1].bottom <= y0 + H) j++;
    if (j === at.length - 1) { pages.push({ y0, y1: at[j].bottom }); break; }
    while (j > i0 && at[j].keep) j--;
    pages.push({ y0, y1: at[j].bottom });
    const nx = at[j + 1];
    if (nx.tag === 'row') {
      const tbl = nx.el.closest('table');
      if (tbl.tHead) { const rep = tbl.tHead.rows[0].cloneNode(true); nx.el.parentNode.insertBefore(rep, nx.el); y0 = rep.getBoundingClientRect().top - root.getBoundingClientRect().top; }
      else y0 = nx.top;
    } else y0 = nx.top;
  }
  return pages;
}
let pdfSibuk = false;
/** blok: [{h2, html}] — html boleh mengandungi satu atau lebih jadual. */
async function janaPdf(btn, tajuk, subtajuk, blok, namaFail, landskap) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = landskap ? 1060 : 718, H = landskap ? 690 : 1030, MM = (landskap ? 277 : 190) / W;
  const tarikh = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  try {
    await sediaPdf();
    let body = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>${esc(tajuk)}</h1><p class="sb">${SEKOLAH} &middot; ${esc(subtajuk)} &middot; dijana ${esc(tkh(tarikh))}</p></div></div>`;
    blok.forEach(b => { if (b.h2) body += '<h2>' + esc(b.h2) + '</h2>'; body += b.html; });
    root.innerHTML = body; root.style.width = W + 'px'; root.classList.add('on');
    await Promise.all([...root.querySelectorAll('img')].map(im => new Promise(res => {
      const t = setTimeout(() => { im.remove(); res(); }, 4000);
      const x = new Image(); x.crossOrigin = 'anonymous';
      x.onload = () => { try { const c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); im.src = c.toDataURL('image/png'); } catch (e) { im.remove(); } clearTimeout(t); res(); };
      x.onerror = () => { im.remove(); clearTimeout(t); res(); };
      x.src = im.getAttribute('src');
    })));
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    await new Promise(r => setTimeout(r, 60));
    const pages = potongHalaman(root, H);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: landskap ? 'landscape' : 'portrait', compress: true });
    const lebar = landskap ? 277 : 190, tinggi = landskap ? 180 : 272, kakiY = landskap ? 203 : 290, kanan = landskap ? 287 : 200;
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i], hh = Math.max(4, Math.round(pg.y1 - pg.y0));
      const cv = await window.html2canvas(root, { scale: 2.5, x: 0, y: Math.round(pg.y0), width: W, height: hh, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
      if (i > 0) pdf.addPage('a4', landskap ? 'landscape' : 'portrait');
      let wm = lebar, hm = hh * MM; if (hm > tinggi) { wm = lebar * tinggi / hm; hm = tinggi; }
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, wm, hm, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(110);
      pdf.text(SEKOLAH + '  |  ' + tajuk, 10, kakiY);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, kanan, kakiY, { align: 'right' });
      cv.width = cv.height = 0;
    }
    const nama = namaFail.replace(/[^\w\-]+/g, '_') + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama);
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.classList.remove('on'); root.innerHTML = ''; root.style.width = ''; pdfSibuk = false; sibuk(btn, false); }
}

mula();
})();
