/* Portal SMK Lajau: Semakan Buku
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Guru menanda murid yang sudah menghantar buku: grid bab bagi setiap kelas (Kelas saya) atau semakan biasa.
 * Guru hanya melihat semakan sendiri.
 * Pengguna dengan suis "Pantau semakan buku" melihat ringkasan semua guru (baca sahaja).
 * Semua data disimpan di pelayan portal (Buku.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const LABEL = { H: 'Hantar', L: 'Hantar lewat', B: 'Belum', K: 'Dikecualikan' };
const HURUF = { H: '✓', L: 'L', B: '✗', K: '-' };
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { mula: null, tab: 'kelas', grid: null, gUbah: {}, fokus: '', edit: null, gMenyimpan: false, gSimpanT: null, lainKelas: false, buka: null, ubah: {}, borang: false, lain: false, rekod: null, rekodPilih: '', pantau: null, bulan: '', dari: 'saya', simpanT: null, menyimpan: false };
window.__buku = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'buku', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_buku' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Semakan Buku. Tampal Buku.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'buka', 'rekod', 'pantau', 'grid', 'pek'], dariPek: ['buka', 'rekod', 'grid'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function tarikhLabel(d) { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return dd + ' ' + BULAN[m - 1].slice(0, 3) + ' ' + y; }
function tarikhPendek(d) { const [, m, dd] = d.split('-'); return dd + '/' + m; }
function bulanLabel(b) { const [y, m] = b.split('-').map(Number); return BULAN[m - 1] + ' ' + y; }
const pctTxt = p => p == null ? '-' : p + '%';
function pctPill(p) { return p == null ? '<span class="pill">-</span>' : `<span class="pill ${p >= 80 ? 'ok' : (p >= 50 ? '' : 'amb')}">${p}% hantar</span>`; }
const tajukSemakan = s => s.jenis + (s.tajuk ? ': ' + s.tajuk : '');
const lewat = s => S.mula && S.mula.hari > s.tarikh;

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
  try {
    terima(await Pantas.mula('buku', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); lukis(); }));
    $('#tabs').hidden = false;
    lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.mula = j;
  $('#hSub').textContent = j.saya.nama || '';
  $('[data-tab=pantau]').hidden = !j.saya.pantau;
}
function adaUbah() { return Object.keys(S.ubah).length > 0 || S.menyimpan || gAdaUbah() || S.gMenyimpan || !!S.edit; }
async function pergiTab(t) {
  if (t === S.tab && !S.buka && !S.grid) return;
  if (!(await lepas())) return;
  S.buka = null; S.grid = null; S.fokus = ''; S.edit = null; S.tab = t; S.borang = false;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  lukis(); window.scrollTo(0, 0);
}
/** Simpan tanda yang belum dihantar sebelum meninggalkan skrin semakan. */
async function lepas() {
  if (S.edit && !confirm('Perubahan senarai bab belum disimpan. Tinggalkan tanpa menyimpan?')) return false;
  if (!Object.keys(S.ubah).length && !gAdaUbah()) return true;
  try { await simpan(); await gSimpan(); return true; } catch (e) { return confirm('Tanda terakhir belum disimpan (' + e.message + '). Tinggalkan juga?'); }
}
function lukis() {
  const v = $('#view');
  if (S.buka) v.innerHTML = htmlSemak();
  else if (S.grid) v.innerHTML = htmlGrid();
  else if (S.tab === 'kelas') v.innerHTML = htmlKelas();
  else if (S.tab === 'saya') v.innerHTML = htmlSaya();
  else if (S.tab === 'rekod') lukisRekod();
  else if (S.tab === 'pantau') lukisPantau();
}

/* ---------- Semakan saya ---------- */
function htmlSaya() {
  const M = S.mula;
  let h = '<p class="sub">Semakan sekali sahaja, contohnya buku nota pada satu tarikh. Untuk menanda mengikut bab, guna <b>Kelas saya</b>.</p>';
  h += `<div class="alat"><h2 style="margin:0">Semakan biasa</h2><span class="sp"></span>${S.borang ? '' : '<button class="btn b" type="button" data-x="borang">+ Semakan baharu</button>'}</div>`;
  if (S.borang) h += htmlBorang();
  if (!M.semakan.length) h += `<div class="kosong">Belum ada semakan buku. Tekan <b>Semakan baharu</b>, pilih kelas, kemudian tanda murid yang sudah menghantar buku.</div>`;
  else {
    let bln = '';
    h += M.semakan.map(s => {
      const b = s.tarikh.slice(0, 7); let x = '';
      if (b !== bln) { x = `<h3 class="sub" style="margin:18px 0 8px">${esc(bulanLabel(b))}</h3>`; bln = b; }
      return x + kadSemakan(s);
    }).join('');
  }
  return h;
}
function kadSemakan(s, guru) {
  const k = s.kira;
  return `<button class="kk" type="button" data-x="buka" data-id="${esc(s.id)}" style="width:100%;margin:0 0 8px">
    <b>${esc(s.kelas)} &middot; ${esc(s.subjek)}</b>
    <span class="m">${esc(tajukSemakan(s))} &middot; ${esc(tarikhLabel(s.tarikh))}${guru ? ' &middot; ' + esc(s.guru) : ''}</span>
    <span class="chip"><span class="penuh">${k.H + k.L} hantar</span>${k.B ? `<span class="sedikit">${k.B} belum</span>` : ''}${k.K ? `<span>${k.K} dikecualikan</span>` : ''}${pctPill(k.pct)}</span></button>`;
}
function htmlBorang() {
  const M = S.mula;
  const pilihan = M.kelasSaya.map((x, i) => `<option value="${i}">${esc(x.kelas)} &middot; ${esc(x.subjek)} (${x.bil} murid)</option>`).join('');
  const lain = S.lain || !M.kelasSaya.length;
  return `<div class="kad"><h3 style="margin:0">Semakan baharu</h3>
   <div class="borang">
    ${M.kelasSaya.length ? `<div><label class="f" for="fPilih">Kelas dan subjek</label><select id="fPilih">${pilihan}<option value="lain"${lain ? ' selected' : ''}>Kelas lain...</option></select></div>` : ''}
    ${lain ? `<div><label class="f" for="fKelas">Kelas</label><select id="fKelas"><option value="">Pilih kelas</option>${M.kelasSemua.map(k => `<option>${esc(k)}</option>`).join('')}</select></div>
    <div><label class="f" for="fSubjek">Subjek</label><input id="fSubjek" maxlength="60" list="dlSubjek" placeholder="Contoh: Matematik"><datalist id="dlSubjek">${M.subjekSemua.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>` : ''}
    <div><label class="f" for="fJenis">Jenis buku</label><select id="fJenis">${M.jenis.map(j => `<option>${esc(j)}</option>`).join('')}</select></div>
    <div><label class="f" for="fTajuk">Tajuk (pilihan)</label><input id="fTajuk" maxlength="80" placeholder="Contoh: Latihan Bab 3"></div>
    <div><label class="f" for="fTarikh">Tarikh semakan</label><input id="fTarikh" type="date" value="${esc(M.hari)}" max="${esc(M.hari)}"></div>
   </div>
   <div class="alat" style="margin:14px 0 0"><button class="btn b" type="button" data-x="cipta">Mula semak</button><button class="btn" type="button" data-x="batalBorang">Batal</button></div>
   <p class="petunjuk">Senarai murid diambil daripada Kehadiran Kelas. Buku yang ditanda selepas tarikh semakan direkod sebagai hantar lewat.</p></div>`;
}
async function cipta(btn) {
  const M = S.mula, p = $('#fPilih');
  let kelas, subjek;
  if (p && p.value !== 'lain') { const x = M.kelasSaya[Number(p.value)]; kelas = x.kelas; subjek = x.subjek; }
  else { kelas = $('#fKelas').value; subjek = $('#fSubjek').value.trim(); }
  if (!kelas) return toast('Pilih kelas.', 'no');
  if (!subjek) return toast('Isi subjek.', 'no');
  sibuk(btn, true);
  try {
    const j = await panggil('baharu', { kelas, subjek, jenis: $('#fJenis').value, tajuk: $('#fTajuk').value.trim(), tarikh: $('#fTarikh').value });
    S.borang = false; S.lain = false; S.dari = 'saya';
    bukaDari(j); segarSenarai(j);
    toast('Semakan dibuat. Tekan nama murid untuk menanda.');
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
function segarSenarai(j) {
  const s = j.semakan; if (!s || !j.bolehUbah) return;
  const L = S.mula.semakan, i = L.findIndex(x => x.id === s.id);
  const r = { id: s.id, tarikh: s.tarikh, kelas: s.kelas, subjek: s.subjek, jenis: s.jenis, tajuk: s.tajuk, guru: s.guru, email: s.email, dikemas: s.dikemas, kira: s.kira };
  if (i >= 0) L[i] = r; else L.unshift(r);
  L.sort((a, b) => b.tarikh.localeCompare(a.tarikh));
  S.rekod = null;
}

/* ---------- skrin tanda ---------- */
function bukaDari(j) { S.buka = j; S.ubah = {}; lukis(); window.scrollTo(0, 0); }
async function buka(id, dari) {
  if (!(await lepas())) return;
  $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Membuka semakan...</div>';
  try { S.dari = dari || S.tab; bukaDari(await panggil('buka', { id })); }
  catch (e) { toast(e.message, 'no'); S.buka = null; lukis(); }
}
function kodPapar(m) { return S.ubah[m.nama] !== undefined ? S.ubah[m.nama] : m.k; }
function kodLukis(k) { return k === 'H' && (S.buka.semakan.set ? S.buka.semakan.lewat : lewat(S.buka.semakan)) ? 'L' : k; }
function kiraKini() {
  const c = { H: 0, L: 0, B: 0, K: 0 };
  S.buka.murid.forEach(m => { c[kodLukis(kodPapar(m))]++; });
  const patut = c.H + c.L + c.B;
  return Object.assign(c, { pct: patut ? Math.round((c.H + c.L) * 100 / patut) : null });
}
function htmlSemak() {
  const B = S.buka, s = B.semakan, k = kiraKini(), ro = !B.bolehUbah;
  const balik = S.dari === 'pantau' ? 'Pantau' : (S.dari === 'rekod' ? 'Rekod kelas' : 'Semakan biasa');
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutup">&lsaquo; ${balik}</button><span class="sp"></span><span class="simpan-st" id="simpanSt">${simpanTeks()}</span></div>
  <div class="kad"><h2 style="margin:0">${esc(s.kelas)} &middot; ${esc(s.subjek)}</h2>
   <p class="sub" style="margin:4px 0 0">${esc(tajukSemakan(s))} &middot; ${esc(tarikhLabel(s.tarikh))}${ro ? ' &middot; ' + esc(s.guru) : ''}</p>
   <div class="kiraan" id="kiraan">${htmlKira(k)}</div>
   ${s.set ? '<p class="petunjuk">Bab ini sebahagian daripada grid bab guru.</p>' : ''}${ro ? '<p class="petunjuk">Paparan sahaja. Hanya guru yang membuat semakan ini boleh menandanya.</p>' : `<p class="petunjuk">Tekan nama murid untuk menukar: Belum, Hantar, Dikecualikan.${!s.set && lewat(s) ? ' Semakan ini bertarikh ' + esc(tarikhLabel(s.tarikh)) + ', jadi buku yang ditanda hari ini direkod sebagai hantar lewat.' : ''}</p>`}
   <div class="alat" style="margin:12px 0 0">
    ${ro ? '' : '<button class="btn b" type="button" data-x="semua">Tanda semua hantar</button>'}
    <button class="btn" type="button" data-x="salin">Salin nama belum hantar</button>
    <button class="btn emas" type="button" data-x="pdfSemak">PDF</button>
    ${ro || s.set ? '' : '<span class="sp"></span><button class="btn s" type="button" data-x="padam">Padam semakan</button>'}
   </div></div>`;
  if (!B.murid.length) h += '<div class="kosong">Tiada murid dalam senarai kelas ini. Semak senarai murid dalam Kehadiran Kelas.</div>';
  h += '<div class="murid" id="murid">' + B.murid.map((m, i) => htmlMurid(m, i, ro)).join('') + '</div>';
  return h;
}
function htmlKira(k) {
  return `<span class="h">${k.H + k.L} hantar${k.L ? ' (' + k.L + ' lewat)' : ''}</span><span class="b">${k.B} belum</span>${k.K ? `<span>${k.K} dikecualikan</span>` : ''}<span>${pctTxt(k.pct)} hantar</span>`;
}
function htmlMurid(m, i, ro) {
  const k = kodLukis(kodPapar(m));
  return `<button class="mr ${k}" type="button" data-x="tanda" data-i="${i}"${ro ? ' disabled' : ''}><span class="no">${i + 1}</span><span class="nm">${esc(m.nama)}${m.keluar ? '<small>Tiada lagi dalam senarai kelas</small>' : ''}</span><span class="st ${k}">${LABEL[k]}</span></button>`;
}
function kemasSkrinTanda() {
  $('#kiraan').innerHTML = htmlKira(kiraKini());
  const st = $('#simpanSt'); if (st) st.textContent = simpanTeks();
}
function simpanTeks() { return S.menyimpan ? 'Menyimpan...' : (Object.keys(S.ubah).length ? 'Belum disimpan' : (S.buka && S.buka.bolehUbah ? 'Semua tanda disimpan' : '')); }
function tanda(i) {
  const B = S.buka, m = B.murid[i];
  const kini = kodPapar(m), seterus = { B: 'H', H: 'K', L: 'K', K: 'B' }[kini] || 'H';
  if (seterus === m.k || (seterus === 'H' && m.k === 'L')) delete S.ubah[m.nama]; else S.ubah[m.nama] = seterus;
  const el = $(`#murid [data-i="${i}"]`); if (el) el.outerHTML = htmlMurid(m, i, false);
  kemasSkrinTanda(); jadualSimpan();
}
function tandaSemua() {
  S.buka.murid.forEach(m => { if (m.keluar) return; const k = kodPapar(m); if (k === 'B') { if (m.k === 'H' || m.k === 'L') delete S.ubah[m.nama]; else S.ubah[m.nama] = 'H'; } });
  $('#murid').innerHTML = S.buka.murid.map((m, i) => htmlMurid(m, i, false)).join('');
  kemasSkrinTanda(); jadualSimpan();
}
function jadualSimpan() { clearTimeout(S.simpanT); S.simpanT = setTimeout(() => simpan().catch(e => toast('Tanda belum disimpan: ' + e.message, 'no')), 1200); }
let janjiSimpan = null;
async function simpan(asalan) {
  if (asalan && S.buka !== asalan) return;
  clearTimeout(S.simpanT);
  if (janjiSimpan) await janjiSimpan.catch(() => {});
  if (asalan && S.buka !== asalan) return;
  const ubah = Object.assign({}, S.ubah);
  if (!Object.keys(ubah).length || !S.buka) return;
  const id = S.buka.semakan.id;
  S.menyimpan = true; kemasSkrinTanda();
  janjiSimpan = (async () => {
    try {
      const j = await panggil('tanda', { id, ubah });
      if (!S.buka || S.buka.semakan.id !== id) { segarSenarai(j); return; }
      // kekalkan tanda yang dibuat semasa menyimpan
      Object.keys(ubah).forEach(n => { if (S.ubah[n] === ubah[n]) delete S.ubah[n]; });
      S.buka.murid = j.murid; S.buka.semakan = j.semakan; segarSenarai(j);
      Object.keys(S.ubah).forEach(n => { const m = j.murid.find(x => x.nama === n); if (m && (m.k === S.ubah[n] || (S.ubah[n] === 'H' && m.k === 'L'))) delete S.ubah[n]; });
    } finally { S.menyimpan = false; }
  })();
  try { await janjiSimpan; } finally { janjiSimpan = null; if (S.buka && S.buka.semakan.id === id) { $('#murid').innerHTML = S.buka.murid.map((m, i) => htmlMurid(m, i, !S.buka.bolehUbah)).join(''); kemasSkrinTanda(); if (Object.keys(S.ubah).length) jadualSimpan(); } }
}
async function tutup() {
  if (!(await lepas())) return;
  S.buka = null; S.tab = S.dari === 'pantau' && S.mula.saya.pantau ? 'pantau' : (S.dari === 'rekod' ? 'rekod' : 'saya');
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  lukis(); window.scrollTo(0, 0);
}
function belumNama() { return S.buka.murid.filter(m => !m.keluar && kodLukis(kodPapar(m)) === 'B').map(m => m.nama); }
async function salin() {
  const s = S.buka.semakan, n = belumNama();
  if (!n.length) return toast('Semua murid sudah menghantar buku.');
  const teks = `Belum hantar ${s.jenis.toLowerCase()}${s.tajuk ? ' (' + s.tajuk + ')' : ''}, ${s.kelas} ${s.subjek}, semakan ${tarikhLabel(s.tarikh)}:\n` + n.map((x, i) => (i + 1) + '. ' + x).join('\n');
  try { await navigator.clipboard.writeText(teks); }
  catch (e) { const t = document.createElement('textarea'); t.value = teks; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) {} t.remove(); }
  toast(n.length + ' nama disalin. Tampal dalam WhatsApp atau Google Classroom.');
}
async function padam(btn) {
  const s = S.buka.semakan;
  if (!confirm(`Padam semakan ${s.kelas} ${s.subjek} (${tajukSemakan(s)}, ${tarikhLabel(s.tarikh)})? Semua tanda bagi semakan ini akan hilang.`)) return;
  sibuk(btn, true);
  try { S.ubah = {}; const j = await panggil('padam', { id: s.id }); terima(j); S.buka = null; S.rekod = null; S.tab = 'saya'; $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === 'saya')); lukis(); toast('Semakan dipadam.'); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Rekod kelas ---------- */
function pilihanRekod() {
  const ada = {}, out = [];
  const add = (k, s) => { const key = k + '|' + s; if (!ada[key]) { ada[key] = 1; out.push(key); } };
  S.mula.kelasSaya.forEach(x => add(x.kelas, x.subjek));
  S.mula.semakan.forEach(x => add(x.kelas, x.subjek));
  return out;
}
async function lukisRekod() {
  const v = $('#view'), P = pilihanRekod();
  if (!P.length) { v.innerHTML = '<div class="kosong">Belum ada kelas. Buat semakan pertama dalam <b>Semakan saya</b>.</div>'; return; }
  if (!P.includes(S.rekodPilih)) S.rekodPilih = (S.mula.semakan[0] ? S.mula.semakan[0].kelas + '|' + S.mula.semakan[0].subjek : P[0]);
  const [kelas, subjek] = S.rekodPilih.split('|');
  let h = `<div class="alat"><select id="rPilih">${P.map(p => `<option value="${esc(p)}"${p === S.rekodPilih ? ' selected' : ''}>${esc(p.replace('|', ' · '))}</option>`).join('')}</select><span class="sp"></span><button class="btn emas" type="button" data-x="pdfRekod"${S.rekod && S.rekod.semakan.length ? '' : ' disabled'}>PDF</button></div>`;
  if (!S.rekod || S.rekod.kelas !== kelas || S.rekod.subjek !== subjek) {
    v.innerHTML = h + '<div class="muat"><span class="spin"></span>Memuatkan rekod...</div>';
    try { S.rekod = await panggil('rekod', { kelas, subjek }); } catch (e) { v.innerHTML = h + `<div class="msg no">${esc(e.message)}</div>`; return; }
    if (S.tab !== 'rekod' || S.buka) return;
    return lukisRekod();
  }
  v.innerHTML = h + htmlRekod(false);
}
function htmlRekod(pdf) {
  const R = S.rekod;
  if (!R.semakan.length) return '<div class="kosong">Belum ada semakan bagi kelas dan subjek ini tahun ini.</div>';
  const th = R.semakan.map(s => `<th class="s" title="${esc(tajukSemakan(s))}">${pdf ? esc(tarikhPendek(s.tarikh)) : `<button class="pautan" type="button" data-x="buka" data-id="${esc(s.id)}" data-dari="rekod">${esc(tarikhPendek(s.tarikh))}</button>`}</th>`).join('');
  const rows = R.baris.map((b, i) => `<tr><td class="n">${i + 1}</td><td>${esc(b.nama)}</td>${[...b.s].map(c => c === '.' ? '<td class="s"></td>' : `<td class="s ${c}">${HURUF[c]}</td>`).join('')}<td class="c">${b.patut ? Math.round(b.hantar * 100 / b.patut) + '%' : '-'}</td></tr>`).join('');
  const kaki = `<tr><td></td><td><b>% hantar</b></td>${R.semakan.map(s => `<td class="s">${pctTxt(s.kira.pct)}</td>`).join('')}<td></td></tr>`;
  const t = `<table class="grid"><thead><tr><th>#</th><th>Nama murid</th>${th}<th class="c">%</th></tr></thead><tbody>${rows}</tbody><tfoot>${kaki}</tfoot></table>`;
  if (pdf) return t;
  return `<div class="tbw">${t}</div><p class="petunjuk">✓ hantar, L hantar lewat, ✗ belum, - dikecualikan. Tekan tarikh untuk membuka semakan itu.</p>`;
}

/* ---------- Pantau ---------- */
async function lukisPantau() {
  const v = $('#view');
  if (!S.pantau || (S.bulan && S.pantau.bulan !== S.bulan)) {
    v.innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan ringkasan...</div>';
    try { S.pantau = await panggil('pantau', { bulan: S.bulan }); S.bulan = S.pantau.bulan; }
    catch (e) { v.innerHTML = `<div class="msg no">${esc(e.message)}</div>`; return; }
    if (S.tab !== 'pantau' || S.buka) return;
  }
  v.innerHTML = htmlPantau(false);
}
function htmlPantau(pdf) {
  const P = S.pantau, ada = P.guru.filter(g => g.bil > 0), tiada = P.guru.filter(g => !g.bil);
  const kad = pdf ? '' : 'kad';
  let h = pdf ? '' : `<div class="alat"><select id="pBulan">${P.bulanAda.map(b => `<option value="${b}"${b === P.bulan ? ' selected' : ''}>${esc(bulanLabel(b))}</option>`).join('')}</select><span class="sp"></span><button class="btn emas" type="button" data-x="pdfPantau">PDF</button><button class="btn" type="button" data-x="segarPantau">Muat semula</button></div>`;
  h += `<div class="${kad}"><h3>Semakan mengikut guru</h3>`;
  h += ada.length ? `<table><thead><tr><th>Guru</th><th class="c">Semakan</th><th class="c">Purata % hantar</th><th class="c">Terakhir</th></tr></thead><tbody>${ada.map(g => `<tr><td>${esc(g.nama)}</td><td class="c">${g.bil}</td><td class="c">${pctTxt(g.pct)}</td><td class="c">${esc(tarikhLabel(g.akhir))}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Belum ada semakan bulan ini.</p>';
  h += `</div><div class="${kad}"><h3>Guru tanpa semakan (${tiada.length})</h3>${tiada.length ? (pdf ? `<table><tbody>${tiada.map(g => `<tr><td>${esc(g.nama)}</td></tr>`).join('')}</tbody></table>` : `<p class="sub">${tiada.map(g => esc(g.nama)).join(', ')}</p>`) : '<p class="sub">Semua guru ada semakan bulan ini.</p>'}</div>`;
  h += `<div class="${kad}"><h3>Murid belum hantar ${P.kerapMin} kali atau lebih</h3>`;
  h += P.kerap.length ? `<table><thead><tr><th>Kelas</th><th>Nama murid</th><th class="c">Kali</th><th>Subjek</th></tr></thead><tbody>${P.kerap.map(k => `<tr><td>${esc(k.kelas)}</td><td>${esc(k.nama)}</td><td class="c">${k.kali}</td><td>${esc(k.subjek.join(', '))}</td></tr>`).join('')}</tbody></table>` : '<p class="sub">Tiada murid yang kerap belum menghantar buku bulan ini.</p>';
  h += '</div>';
  if (!pdf) h += `<div class="kad"><h3>Semua semakan (${P.semakan.length})</h3>${P.semakan.length ? P.semakan.map(s => kadSemakan(s, true).replace('data-x="buka"', 'data-x="buka" data-dari="pantau"')).join('') : '<p class="sub">Tiada.</p>'}</div>`;
  return h;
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
async function janaPdf(btn, tajuk, subtajuk, blok, namaFail, landskap, draf = false) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = landskap ? 1060 : 718, H = landskap ? 690 : 1030, MM = (landskap ? 277 : 190) / W;
  const tarikh = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  try {
    await sediaPdf();
    let body = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>${esc(tajuk)}</h1><p class="sb">${SEKOLAH} &middot; ${esc(subtajuk)} &middot; dijana ${esc(tarikhLabel(tarikh))}</p></div></div>`;
    if (draf) body += '<h2 style="color:#9f1239">DRAF - Ada tanda belum disahkan disimpan</h2>';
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
      if (draf) { pdf.setTextColor(159, 18, 57); pdf.text('DRAF - Ada tanda belum disahkan disimpan', 10, kakiY - 5); pdf.setTextColor(110); }
      pdf.text(SEKOLAH + '  |  ' + tajuk, 10, kakiY);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, kanan, kakiY, { align: 'right' });
      cv.width = cv.height = 0;
    }
    const nama = (draf ? 'DRAF_' : '') + namaFail.replace(/[^\w\-]+/g, '_') + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama);
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.classList.remove('on'); root.innerHTML = ''; root.style.width = ''; pdfSibuk = false; sibuk(btn, false); }
}
// Keselamatan eksport: status PDF merujuk kepada tanda yang benar-benar terkandung dalam salinan ini.
let pdfSediaSibuk = false;
async function pdfDenganSemak(btn, grid, bina) {
  const asal = grid ? S.grid : S.buka;
  if (!asal || pdfSibuk || pdfSediaSibuk) return;
  const sama = () => (grid ? S.grid : S.buka) === asal;
  const belum = () => grid ? gAdaUbah() || S.gMenyimpan : Object.keys(S.ubah).length > 0 || S.menyimpan;
  const simpanSekali = async () => {
    try { await (grid ? gSimpan(asal) : simpan(asal)); return true; }
    catch (e) { return false; }
  };
  const semakAsal = () => { if (sama()) return true; toast('Semakan telah berubah. Buka semula PDF pada semakan yang dikehendaki.', 'no'); return false; };
  pdfSediaSibuk = true; sibuk(btn, true);
  try {
    let sah = await simpanSekali();
    if (!semakAsal()) return;
    if (!sah || belum()) {
      if (confirm('Ada tanda yang belum disahkan disimpan. Cuba simpan semula?\n\nOK: Cuba simpan semula.\nBatal: Pilihan PDF draf.')) {
        sah = await simpanSekali();
        if (!semakAsal()) return;
      }
    }
    const draf = !sah || belum();
    if (draf && !confirm('Tanda terkini belum disahkan disimpan. Muat turun PDF berlabel DRAF?\n\nOK: Muat turun draf.\nBatal: Jangan muat turun.')) return;
    if (!semakAsal() || pdfSibuk) return;
    // bina() menyalin kandungan terus kepada rentetan sebelum janaPdf menunggu pustaka.
    // Perubahan selepas ini tidak boleh menukar isi atau label salinan yang sedang dijana.
    await bina(draf);
  } finally { pdfSediaSibuk = false; sibuk(btn, false); }
}
function pdfSemak(btn) {
  return pdfDenganSemak(btn, false, async draf => {
  const B = S.buka, s = B.semakan, k = kiraKini();
  const rows = B.murid.map((m, i) => { const c = kodLukis(kodPapar(m)); return `<tr><td>${i + 1}</td><td style="text-align:left">${esc(m.nama)}${m.keluar ? ' (tiada lagi dalam kelas)' : ''}</td><td>${LABEL[c]}</td></tr>`; }).join('');
  return janaPdf(btn, `Semakan Buku: ${s.kelas} ${s.subjek}`, `${tajukSemakan(s)} · ${tarikhLabel(s.tarikh)} · ${s.guru}`,
    [{ h2: `${k.H + k.L} hantar${k.L ? ' (' + k.L + ' lewat)' : ''}, ${k.B} belum, ${k.K} dikecualikan, ${pctTxt(k.pct)} hantar`, html: `<table><thead><tr><th>#</th><th style="text-align:left">Nama murid</th><th>Status</th></tr></thead><tbody>${rows}</tbody></table>` }],
    `Semakan_Buku_${s.kelas}_${s.subjek}_${s.tarikh}`, false, draf);
  });
}
function pdfRekod(btn) {
  const R = S.rekod; if (!R || !R.semakan.length) return;
  janaPdf(btn, `Rekod Semakan Buku: ${R.kelas} ${R.subjek}`, `${S.mula.saya.nama} · ✓ hantar, L lewat, ✗ belum, - dikecualikan`,
    [{ h2: '', html: htmlRekod(true) }], `Rekod_Semakan_Buku_${R.kelas}_${R.subjek}`, R.semakan.length > 12);
}
function pdfPantau(btn) {
  const tmp = document.createElement('div'); tmp.innerHTML = htmlPantau(true);
  const blok = [...tmp.children].map(d => ({ h2: (d.querySelector('h3') || {}).textContent || '', html: [...d.querySelectorAll('table')].map(t => t.outerHTML).join('') || `<p>${esc((d.querySelector('p') || {}).textContent || '')}</p>` }));
  janaPdf(btn, `Pantau Semakan Buku: ${bulanLabel(S.pantau.bulan)}`, `${S.pantau.semakan.length} semakan`, blok, `Pantau_Semakan_Buku_${S.pantau.bulan}`);
}

/* ---------- Kelas saya: grid bab ---------- */
function senaraiKelas() {
  const M = S.mula, ada = {}, out = [];
  const add = (k, s, bil) => { const key = k + '|' + s; if (ada[key]) return; ada[key] = { kelas: k, subjek: s, bil }; out.push(ada[key]); };
  M.kelasSaya.forEach(x => add(x.kelas, x.subjek, x.bil));
  M.set.forEach(x => add(x.kelas, x.subjek, null));
  return out;
}
function htmlKelas() {
  const M = S.mula;
  let h = M.amaran.map(a => `<div class="msg amb">${esc(a)}</div>`).join('');
  h += `<div class="alat"><h2 style="margin:0">Kelas saya</h2><span class="sp"></span><button class="btn" type="button" data-x="lainKelas">${S.lainKelas ? 'Tutup' : '+ Kelas lain'}</button></div>`;
  if (S.lainKelas) h += `<div class="kad"><div class="borang" style="margin:0">
    <div><label class="f" for="lkKelas">Kelas</label><select id="lkKelas"><option value="">Pilih kelas</option>${M.kelasSemua.map(k => `<option>${esc(k)}</option>`).join('')}</select></div>
    <div><label class="f" for="lkSubjek">Subjek</label><input id="lkSubjek" maxlength="60" list="dlSubjek2" placeholder="Contoh: Matematik"><datalist id="dlSubjek2">${M.subjekSemua.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
   </div><div class="alat" style="margin:12px 0 0"><button class="btn b" type="button" data-x="lainBuka">Buka grid</button></div></div>`;
  const L = senaraiKelas();
  if (!L.length) return h + '<div class="kosong">Tiada kelas daripada jadual waktu. Tekan <b>+ Kelas lain</b> untuk memilih kelas.</div>';
  h += '<p class="sub">Tekan kelas untuk membuka grid bab: nama murid di kiri, bab di atas. Tekan petak untuk menanda.</p>';
  h += L.map(x => {
    const sets = M.set.filter(z => z.kelas === x.kelas && z.subjek === x.subjek);
    const chip = sets.length ? sets.map(z => `<span class="${z.pct == null ? '' : (z.pct >= 80 ? 'penuh' : 'sedikit')}">${esc(z.jenis)}: ${z.bab.length} bab${z.pct == null ? '' : ', ' + z.pct + '% hantar'}</span>`).join('') : '<span>Grid bab belum disediakan</span>';
    return `<button class="kk" type="button" data-x="kelasBuka" data-k="${esc(x.kelas)}" data-s="${esc(x.subjek)}" data-j="${esc(sets[0] ? sets[0].jenis : '')}" style="width:100%;margin:0 0 8px">
      <b>${esc(x.kelas)} &middot; ${esc(x.subjek)}</b>${x.bil != null ? `<span class="m">${x.bil} murid</span>` : ''}<span class="chip">${chip}</span></button>`;
  }).join('');
  return h;
}
async function bukaGrid(q) {
  if (!(await lepas())) return;
  const jenis = q.jenis || 'Buku latihan';
  $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Membuka grid...</div>';
  try { const j = await panggil('grid', { kelas: q.kelas, subjek: q.subjek, jenis, set: q.set || '' }); S.grid = j; S.gUbah = {}; S.fokus = ''; S.edit = null; lukis(); window.scrollTo(0, 0); }
  catch (e) { toast(e.message, 'no'); S.grid = null; lukis(); }
}
function gAdaUbah() { return Object.keys(S.gUbah).some(b => Object.keys(S.gUbah[b]).length); }
function gKod(babId, nama) { const u = S.gUbah[babId]; if (u && u[nama] !== undefined) return u[nama]; const c = S.grid.sel[babId]; return (c && c.st[nama]) || 'B'; }
function gLukisKod(babId, k) { return k === 'H' && S.grid.sel[babId] && S.grid.sel[babId].lewat ? 'L' : k; }
function gAktif(babId) { const c = S.grid.sel[babId]; if (c && c.aktif) return true; const u = S.grid.murid.concat(S.grid.keluar).some(n => gKod(babId, n) !== 'B'); return u; }
function gNama() { return S.grid.murid.map(n => ({ nama: n })).concat(S.grid.keluar.map(n => ({ nama: n, keluar: true }))); }
function gKira(babId) {
  const c = { H: 0, L: 0, B: 0, K: 0 };
  gNama().forEach(m => { if (m.keluar && gKod(babId, m.nama) === 'B') return; c[gLukisKod(babId, gKod(babId, m.nama))]++; });
  const patut = c.H + c.L + c.B;
  return Object.assign(c, { pct: patut ? Math.round((c.H + c.L) * 100 / patut) : null, patut });
}
function gSimpanTeks() { return S.gMenyimpan ? 'Menyimpan...' : (gAdaUbah() ? 'Belum disimpan' : (S.grid && S.grid.bolehUbah && S.grid.grid.bab.length ? 'Semua tanda disimpan' : '')); }
function htmlGrid() {
  const G = S.grid, g = G.grid, ro = !G.bolehUbah;
  if (S.edit) return htmlEdit();
  if (S.fokus) return htmlFokus();
  const sets = S.mula.set.filter(z => z.kelas === g.kelas && z.subjek === g.subjek);
  let h = `<div class="alat"><button class="btn s" type="button" data-x="gTutup">&lsaquo; Kelas saya</button><span class="sp"></span><span class="simpan-st" id="gSimpanSt">${gSimpanTeks()}</span></div>
  <div class="kad"><h2 style="margin:0">${esc(g.kelas)} &middot; ${esc(g.subjek)}</h2>${ro ? `<p class="sub" style="margin:4px 0 0">${esc(g.guru)} &middot; paparan sahaja</p>` : ''}
   ${ro ? `<p class="sub" style="margin:4px 0 0">${esc(g.jenis)}</p>` : `<div class="jenis-p">${S.mula.jenis.map(j => `<button type="button" data-x="gJenis" data-j="${esc(j)}" aria-pressed="${j === g.jenis}">${esc(j)}${sets.some(z => z.jenis === j) ? '<span class="ada"></span>' : ''}</button>`).join('')}</div>`}`;
  if (!g.bab.length) {
    if (ro) return h + '<p class="petunjuk">Grid ini belum disediakan.</p></div>';
    const lain = S.mula.set.filter(z => !(z.kelas === g.kelas && z.subjek === g.subjek && z.jenis === g.jenis));
    lain.sort((a, b) => (b.subjek === g.subjek) - (a.subjek === g.subjek));
    h += `<h3 style="margin:16px 0 4px">Sediakan grid ${esc(g.jenis.toLowerCase())}</h3><div class="borang">
      <div><label class="f" for="gBil">Berapa bab?</label><input id="gBil" type="number" min="1" max="${S.mula.babMaks}" value="10"></div>
      ${lain.length ? `<div><label class="f" for="gSalin">Atau salin senarai bab daripada</label><select id="gSalin"><option value="">Tidak</option>${lain.map(z => `<option value="${esc(z.id)}">${esc(z.kelas)} &middot; ${esc(z.subjek)} &middot; ${esc(z.jenis)} (${z.bab.length} bab)</option>`).join('')}</select></div>` : ''}
     </div><div class="alat" style="margin:14px 0 0"><button class="btn b" type="button" data-x="gSedia">Sediakan grid</button></div>
     <p class="petunjuk">Bab dinamakan Bab 1, Bab 2 dan seterusnya. Selepas itu anda boleh menukar nama, menambah tarikh akhir, atau menambah dan membuang bab.</p></div>`;
    return h;
  }
  h += `<div class="alat" style="margin:12px 0 0">${ro ? '' : '<button class="btn" type="button" data-x="gEdit">Ubah senarai bab</button>'}<button class="btn emas" type="button" data-x="pdfGrid">PDF</button></div></div>`;
  h += `<div class="tbw" id="gWrap">${htmlJadual(false)}</div>
   <p class="petunjuk">${ro ? '' : 'Tekan petak untuk menukar: kosong atau ✗ belum, ✓ hantar, - dikecualikan. '}L bermaksud hantar selepas tarikh akhir. Tekan nama bab untuk menanda satu bab dengan butang besar. Bab yang belum dimulakan dipaparkan pudar dan belum dikira dalam laporan.</p>`;
  return h;
}
function htmlJadual(pdf) {
  const G = S.grid, bab = G.grid.bab, ro = !G.bolehUbah || pdf, nama = gNama();
  const aktif = {}; bab.forEach(b => { aktif[b.id] = gAktif(b.id); });
  const th = bab.map(b => `<th class="${aktif[b.id] ? '' : 'pudar'}">${pdf ? esc(b.n) : `<button class="bh" type="button" data-x="fokus" data-b="${esc(b.id)}">${esc(b.n)}</button>`}${b.akhir ? `<small>${esc(tarikhPendek(b.akhir))}</small>` : ''}</th>`).join('');
  const kira = bab.map(b => { const k = gKira(b.id); return `<th class="${aktif[b.id] ? '' : 'pudar'}">${aktif[b.id] ? (k.H + k.L) + '/' + k.patut : '-'}</th>`; }).join('');
  const rows = nama.map((m, i) => {
    let h = 0, p = 0;
    const sel = bab.map(b => {
      const k = gLukisKod(b.id, gKod(b.id, m.nama)), a = aktif[b.id];
      if (a) { if (k === 'H' || k === 'L') { h++; p++; } else if (k === 'B') p++; }
      const papar = k === 'B' && !a ? '' : HURUF[k];
      const cls = (k === 'B' && !a ? '' : k) + (a ? '' : ' pudar');
      return pdf ? `<td>${papar}</td>` : `<td><button class="sel ${cls}" type="button" data-x="sel" data-b="${esc(b.id)}" data-i="${i}"${ro ? ' disabled' : ''} title="${esc(m.nama)}: ${esc(b.n)}">${papar}</button></td>`;
    }).join('');
    return `<tr><td>${esc(m.nama)}${m.keluar ? '<small>Tiada lagi dalam kelas</small>' : ''}</td>${sel}<td class="jum">${p ? h + '/' + p : '-'}</td></tr>`;
  }).join('');
  return `<table class="gt"><thead><tr><th>Nama murid</th>${th}<th>Jumlah</th></tr><tr class="kira"><th>Hantar</th>${kira}<th></th></tr></thead><tbody>${rows}</tbody></table>`;
}
function gKemasPaparan() {
  if (S.fokus) { const v = $('#view'); const y = window.scrollY; v.innerHTML = htmlFokus(); window.scrollTo(0, y); return; }
  const w = $('#gWrap'); if (w) { const x = w.scrollLeft; w.innerHTML = htmlJadual(false); w.scrollLeft = x; }
  const st = $('#gSimpanSt'); if (st) st.textContent = gSimpanTeks();
}
function gTanda(babId, i) {
  if (!S.grid.bolehUbah) return;
  const m = gNama()[i]; if (!m) return;
  const asal = (S.grid.sel[babId] && S.grid.sel[babId].st[m.nama]) || 'B', kini = gKod(babId, m.nama);
  const seterus = { B: 'H', H: 'K', L: 'K', K: 'B' }[kini] || 'H';
  const u = S.gUbah[babId] = S.gUbah[babId] || {};
  if (seterus === asal || (seterus === 'H' && asal === 'L')) delete u[m.nama]; else u[m.nama] = seterus;
  gKemasPaparan(); gJadualSimpan();
}
function gJadualSimpan() { clearTimeout(S.gSimpanT); S.gSimpanT = setTimeout(() => gSimpan().catch(e => toast('Tanda belum disimpan: ' + e.message, 'no')), 1200); }
let gJanji = null;
async function gSimpan(asalan) {
  if (asalan && S.grid !== asalan) return;
  clearTimeout(S.gSimpanT);
  if (gJanji) await gJanji.catch(() => {});
  if (asalan && S.grid !== asalan) return;
  if (!S.grid || !gAdaUbah()) return;
  const id = S.grid.grid.id, ubah = JSON.parse(JSON.stringify(S.gUbah));
  S.gMenyimpan = true; gKemasPaparan();
  gJanji = (async () => {
    try {
      const j = await panggil('gridTanda', { set: id, ubah });
      if (!S.grid || S.grid.grid.id !== id) return;
      Object.keys(ubah).forEach(b => Object.keys(ubah[b]).forEach(n => { if (S.gUbah[b] && S.gUbah[b][n] === ubah[b][n]) delete S.gUbah[b][n]; }));
      S.grid.sel = j.sel; S.grid.keluar = j.keluar; S.grid.murid = j.murid;
      Object.keys(S.gUbah).forEach(b => Object.keys(S.gUbah[b]).forEach(n => { const k = (j.sel[b] && j.sel[b].st[n]) || 'B'; if (k === S.gUbah[b][n] || (S.gUbah[b][n] === 'H' && k === 'L')) delete S.gUbah[b][n]; }));
      gSegarSet(j);
    } finally { S.gMenyimpan = false; }
  })();
  try { await gJanji; } finally { gJanji = null; if (S.grid && S.grid.grid.id === id) { gKemasPaparan(); if (gAdaUbah()) gJadualSimpan(); } }
}
/** Kemas kini ringkasan grid dalam Kelas saya selepas menyimpan. */
function gSegarSet(j) {
  if (!j.bolehUbah || !j.grid.id) return;
  let h = 0, p = 0, mula = 0;
  j.grid.bab.forEach(b => { const c = j.sel[b.id]; if (!c || !c.aktif) return; mula++; Object.keys(c.st).forEach(n => { const k = c.st[n]; if (k === 'H' || k === 'L') { h++; p++; } else if (k === 'B') p++; }); });
  const r = { id: j.grid.id, kelas: j.grid.kelas, subjek: j.grid.subjek, jenis: j.grid.jenis, bab: j.grid.bab, mula, pct: p ? Math.round(h * 100 / p) : null };
  const L = S.mula.set, i = L.findIndex(x => x.id === r.id);
  if (i >= 0) L[i] = r; else L.push(r);
}
async function gTutup() { if (!(await lepas())) return; S.grid = null; S.fokus = ''; S.edit = null; S.tab = 'kelas'; lukis(); window.scrollTo(0, 0); }
async function gTukarJenis(j) {
  if (j === S.grid.grid.jenis) return;
  const g = S.grid.grid;
  await bukaGrid({ kelas: g.kelas, subjek: g.subjek, jenis: j });
}
async function gSedia(btn) {
  const g = S.grid.grid, salin = $('#gSalin') && $('#gSalin').value;
  let bab;
  if (salin) { const z = S.mula.set.find(x => x.id === salin); bab = z.bab.map(b => ({ n: b.n, akhir: '' })); }
  else {
    const n = Math.round(Number($('#gBil').value));
    if (!(n >= 1 && n <= S.mula.babMaks)) return toast('Bilangan bab mesti 1 hingga ' + S.mula.babMaks + '.', 'no');
    bab = Array.from({ length: n }, (_, i) => ({ n: 'Bab ' + (i + 1) }));
  }
  sibuk(btn, true);
  try { const j = await panggil('setSimpan', { kelas: g.kelas, subjek: g.subjek, jenis: g.jenis, bab }); S.grid = j; S.gUbah = {}; gSegarSet(j); lukis(); toast('Grid disediakan. Tekan petak untuk menanda.'); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
/* satu bab dengan butang besar */
function htmlFokus() {
  const G = S.grid, b = G.grid.bab.find(z => z.id === S.fokus), ro = !G.bolehUbah;
  if (!b) { S.fokus = ''; return htmlGrid(); }
  const k = gKira(b.id), nama = gNama();
  return `<div class="alat"><button class="btn s" type="button" data-x="fokusTutup">&lsaquo; Grid ${esc(G.grid.kelas)}</button><span class="sp"></span><span class="simpan-st" id="gSimpanSt">${gSimpanTeks()}</span></div>
  <div class="kad"><h2 style="margin:0">${esc(b.n)}</h2><p class="sub" style="margin:4px 0 0">${esc(G.grid.kelas)} &middot; ${esc(G.grid.subjek)} &middot; ${esc(G.grid.jenis)}${b.akhir ? ' &middot; tarikh akhir ' + esc(tarikhLabel(b.akhir)) : ''}</p>
   <div class="kiraan">${htmlKira(k)}</div>
   <div class="alat" style="margin:12px 0 0">${ro ? '' : '<button class="btn b" type="button" data-x="fSemua">Tanda semua hantar</button>'}<button class="btn" type="button" data-x="fSalin">Salin nama belum hantar</button></div></div>
  <div class="murid">${nama.map((m, i) => { const c = gLukisKod(b.id, gKod(b.id, m.nama)); return `<button class="mr ${c}" type="button" data-x="fSel" data-i="${i}"${ro ? ' disabled' : ''}><span class="no">${i + 1}</span><span class="nm">${esc(m.nama)}${m.keluar ? '<small>Tiada lagi dalam senarai kelas</small>' : ''}</span><span class="st ${c}">${LABEL[c]}</span></button>`; }).join('')}</div>`;
}
function gSemua() {
  const b = S.fokus, u = S.gUbah[b] = S.gUbah[b] || {};
  S.grid.murid.forEach(n => { if (gKod(b, n) !== 'B') return; const asal = (S.grid.sel[b] && S.grid.sel[b].st[n]) || 'B'; if (asal === 'H' || asal === 'L') delete u[n]; else u[n] = 'H'; });
  gKemasPaparan(); gJadualSimpan();
}
async function gSalin() {
  const G = S.grid, b = G.grid.bab.find(z => z.id === S.fokus);
  const n = G.murid.filter(x => gKod(b.id, x) === 'B');
  if (!n.length) return toast('Semua murid sudah menghantar buku.');
  const teks = `Belum hantar ${G.grid.jenis.toLowerCase()} ${b.n}, ${G.grid.kelas} ${G.grid.subjek}:\n` + n.map((x, i) => (i + 1) + '. ' + x).join('\n');
  try { await navigator.clipboard.writeText(teks); }
  catch (e) { const t = document.createElement('textarea'); t.value = teks; document.body.appendChild(t); t.select(); try { document.execCommand('copy'); } catch (x) {} t.remove(); }
  toast(n.length + ' nama disalin. Tampal dalam WhatsApp atau Google Classroom.');
}
/* ubah senarai bab */
function htmlEdit() {
  const g = S.grid.grid;
  return `<div class="alat"><h2 style="margin:0">Senarai bab: ${esc(g.kelas)} &middot; ${esc(g.subjek)} &middot; ${esc(g.jenis)}</h2></div>
  <div class="kad"><div class="bab-ed" style="margin-bottom:4px"><span></span><b style="font-size:12px">Nama bab</b><b style="font-size:12px">Tarikh akhir (pilihan)</b><span></span></div>
   ${S.edit.map((b, i) => `<div class="bab-ed"><span class="no">${i + 1}</span><input data-e="n" data-i="${i}" maxlength="60" value="${esc(b.n)}"><input data-e="akhir" data-i="${i}" type="date" value="${esc(b.akhir || '')}"><button class="btn s" type="button" data-x="eBuang" data-i="${i}" title="Buang bab ini" aria-label="Buang bab ini">&times;</button></div>`).join('')}
   <div class="alat" style="margin:10px 0 0"><button class="btn" type="button" data-x="eTambah"${S.edit.length >= S.mula.babMaks ? ' disabled' : ''}>+ Tambah bab</button></div>
   <p class="petunjuk">Tarikh akhir: buku yang ditanda selepas tarikh itu direkod sebagai hantar lewat, dan bab itu dikira dalam laporan mulai tarikh itu. Membuang bab akan memadam tanda bab itu.</p>
   <div class="alat" style="margin:14px 0 0"><button class="btn b" type="button" data-x="eSimpan">Simpan senarai bab</button><button class="btn" type="button" data-x="eBatal">Batal</button><span class="sp"></span><button class="btn s" type="button" data-x="gPadam">Padam grid ini</button></div></div>`;
}
function eBaca() { $$('[data-e]').forEach(el => { const b = S.edit[Number(el.dataset.i)]; if (b) b[el.dataset.e] = el.value; }); }
async function eSimpan(btn) {
  eBaca();
  if (!S.edit.length) return toast('Tambah sekurang-kurangnya satu bab.', 'no');
  const kekal = {}; S.edit.forEach(b => { if (b.id) kekal[b.id] = 1; });
  const hilang = S.grid.grid.bab.filter(b => !kekal[b.id] && S.grid.sel[b.id] && Object.keys(S.grid.sel[b.id].st).some(n => S.grid.sel[b.id].st[n] !== 'B'));
  if (hilang.length && !confirm('Tanda bagi ' + hilang.map(b => b.n).join(', ') + ' akan dipadam. Teruskan?')) return;
  sibuk(btn, true);
  try {
    await gSimpan();
    const j = await panggil('setSimpan', { set: S.grid.grid.id, bab: S.edit.map(b => ({ id: b.id || '', n: String(b.n || '').trim(), akhir: b.akhir || '' })) });
    S.edit = null; S.grid = j; S.gUbah = {}; gSegarSet(j); lukis(); toast('Senarai bab disimpan.');
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function gPadam(btn) {
  const g = S.grid.grid;
  if (!confirm(`Padam grid ${g.jenis.toLowerCase()} ${g.kelas} ${g.subjek}? Semua bab dan tandanya akan hilang.`)) return;
  sibuk(btn, true);
  try { S.gUbah = {}; const j = await panggil('setPadam', { set: g.id }); terima(j); S.edit = null; S.grid = null; S.tab = 'kelas'; lukis(); toast('Grid dipadam.'); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
function pdfGrid(btn) {
  return pdfDenganSemak(btn, true, async draf => {
  const g = S.grid.grid;
  return janaPdf(btn, `Semakan Buku: ${g.kelas} ${g.subjek}`, `${g.jenis} · ${g.guru} · ✓ hantar, L lewat, ✗ belum, - dikecualikan`,
    [{ h2: '', html: htmlJadual(true) }], `Grid_Semakan_Buku_${g.kelas}_${g.subjek}_${g.jenis}`, g.bab.length > 8, draf);
  });
}

/* ---------- peristiwa ---------- */
function klik(e) {
  const b = e.target.closest('[data-x]'); if (!b || b.disabled) return;
  const x = b.dataset.x;
  if (x === 'borang') { S.borang = true; S.lain = !S.mula.kelasSaya.length; lukis(); }
  else if (x === 'batalBorang') { S.borang = false; S.lain = false; lukis(); }
  else if (x === 'cipta') cipta(b);
  else if (x === 'buka') buka(b.dataset.id, b.dataset.dari);
  else if (x === 'tutup') tutup();
  else if (x === 'tanda') tanda(Number(b.dataset.i));
  else if (x === 'semua') tandaSemua();
  else if (x === 'salin') salin();
  else if (x === 'padam') padam(b);
  else if (x === 'pdfSemak') pdfSemak(b);
  else if (x === 'pdfRekod') pdfRekod(b);
  else if (x === 'pdfPantau') pdfPantau(b);
  else if (x === 'segarPantau') { S.pantau = null; lukisPantau(); }
  else if (x === 'kelasBuka') bukaGrid({ kelas: b.dataset.k, subjek: b.dataset.s, jenis: b.dataset.j || '' });
  else if (x === 'lainKelas') { S.lainKelas = !S.lainKelas; lukis(); }
  else if (x === 'lainBuka') { const k = $('#lkKelas').value, sj = $('#lkSubjek').value.trim(); if (!k) return toast('Pilih kelas.', 'no'); if (!sj) return toast('Isi subjek.', 'no'); bukaGrid({ kelas: k, subjek: sj, jenis: '' }); }
  else if (x === 'gTutup') gTutup();
  else if (x === 'gJenis') gTukarJenis(b.dataset.j);
  else if (x === 'gSedia') gSedia(b);
  else if (x === 'sel') gTanda(b.dataset.b, Number(b.dataset.i));
  else if (x === 'fokus') { S.fokus = b.dataset.b; lukis(); window.scrollTo(0, 0); }
  else if (x === 'fokusTutup') { S.fokus = ''; lukis(); }
  else if (x === 'fSel') gTanda(S.fokus, Number(b.dataset.i));
  else if (x === 'fSemua') gSemua();
  else if (x === 'fSalin') gSalin();
  else if (x === 'gEdit') { S.edit = S.grid.grid.bab.map(z => Object.assign({}, z)); lukis(); }
  else if (x === 'eTambah') { eBaca(); S.edit.push({ id: '', n: 'Bab ' + (S.edit.length + 1), akhir: '' }); lukis(); }
  else if (x === 'eBuang') { eBaca(); S.edit.splice(Number(b.dataset.i), 1); lukis(); }
  else if (x === 'eBatal') { S.edit = null; lukis(); }
  else if (x === 'eSimpan') eSimpan(b);
  else if (x === 'gPadam') gPadam(b);
  else if (x === 'pdfGrid') pdfGrid(b);
}
function tukar(e) {
  const t = e.target;
  if (t.id === 'fPilih') { const simpan = { jenis: $('#fJenis').value, tajuk: $('#fTajuk').value, tarikh: $('#fTarikh').value, pilih: t.value }; S.lain = t.value === 'lain'; lukis(); $('#fJenis').value = simpan.jenis; $('#fTajuk').value = simpan.tajuk; $('#fTarikh').value = simpan.tarikh; if ($('#fPilih')) $('#fPilih').value = simpan.pilih; }
  else if (t.id === 'rPilih') { S.rekodPilih = t.value; lukisRekod(); }
  else if (t.id === 'pBulan') { S.bulan = t.value; lukisPantau(); }
}

mula();
})();
