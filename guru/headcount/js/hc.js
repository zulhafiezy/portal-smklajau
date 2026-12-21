/* Portal SMK Lajau: Headcount
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Guru mengisi TOV, ETR dan keputusan bagi kelas dan subjek sendiri. Analisis GP, dan tetapan untuk pengurus headcount.
 * Semua data disimpan di pelayan portal (Headcount.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const JENIS = { asas: 'Asas (TOV)', sasaran: 'Sasaran (ETR)', keputusan: 'Keputusan' };

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { mula: null, tab: 'kelas', buka: null, ubah: {}, an: null, anT: null, anC: null, anS: null, tet: null, tetUbah: false, semuaT: '', semuaS: '', pilihNama: false };
window.__hc = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'headcount', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_tindakan' && aksi === 'mula' || j.kod === 'tiada_headcount') throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Headcount. Tampal Headcount.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'kelas', 'analisis', 'pek'], dariPek: ['kelas', 'analisis'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function masaLabel(iso) {
  if (!iso) return '';
  const [d, t] = iso.split('T'); const [y, m, dd] = d.split('-').map(Number);
  const bln = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'][m - 1];
  let [h, mi] = (t || '00:00').split(':').map(Number); const pg = h < 12 ? 'pagi' : (h < 14 ? 'tengah hari' : (h < 19 ? 'petang' : 'malam'));
  const h12 = h % 12 || 12;
  return dd + ' ' + bln + ' ' + y + ', ' + h12 + ':' + String(mi).padStart(2, '0') + ' ' + pg;
}
const tet = () => S.mula.tetapan;
const kolum = () => tet().kolum;
const sasaranK = () => kolum().find(c => c.jenis === 'sasaran');
const skalaOf = t => tet().skala[t >= 4 ? 'atas' : 'rendah'];
const namaT = t => t ? 'Tingkatan ' + t : 'Lain-lain';
function gredDari(v, skala) {
  if (v === '' || v == null) return null;
  const s = String(v).trim().toUpperCase().replace(',', '.');
  if (s === 'TH') return null;
  if (/^\d+(\.\d+)?$/.test(s)) { const n = Number(s); for (const g of skala) if (n >= g.min) return g; return skala[skala.length - 1]; }
  return skala.find(g => g.g === s) || null;
}
/** null jika sah, mesej jika salah */
function semakNilai(v, skala) {
  const s = String(v ?? '').trim().toUpperCase().replace(',', '.');
  if (!s || s === 'TH' || s === 'T/H') return null;
  if (/^\d{1,3}(\.\d{1,2})?$/.test(s)) return Number(s) <= 100 ? null : 'Markah mesti 0 hingga 100';
  return skala.some(g => g.g === s) ? null : 'Taip markah 0-100, gred (' + skala.map(g => g.g).join(', ') + ') atau TH';
}
/** GP, bilangan calon dan peratus lulus daripada bilangan gred */
function statistik(bil, skala) {
  let n = 0, mata = 0, lulus = 0;
  skala.forEach(g => { const c = bil[g.g] || 0; n += c; mata += c * g.m; if (g.l) lulus += c; });
  return { n, gp: n ? mata / n : null, lulus: n ? lulus * 100 / n : null };
}
const f2 = x => x == null ? '-' : x.toFixed(2);
const f1 = x => x == null ? '-' : (Math.round(x * 10) / 10) + '%';

/* ---------- mula ---------- */
async function mula() {
  if (!token) { keRuangGuru(); return; }
  $('#bTema').onclick = () => {
    const gelap = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const t = gelap ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('smklajau-tema', t); } catch (e) {}
  };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => pergiTab(b.dataset.tab));
  window.addEventListener('beforeunload', e => { if (adaUbah()) { e.preventDefault(); e.returnValue = ''; } });
  try {
    terima(await Pantas.mula('headcount', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); lukis(); }));
    $('#tabs').hidden = false;
    lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.mula = j;
  $('#hTahun').textContent = 'Tahun ' + j.tetapan.tahun;
  $('[data-tab=tetapan]').hidden = !j.saya.urus;
}
function adaUbah() { return Object.keys(S.ubah).length > 0 || S.tetUbah; }
function pergiTab(t) {
  if (t === S.tab && !S.buka) return;
  if (adaUbah() && !confirm('Ada perubahan yang belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  S.ubah = {}; S.tetUbah = false; S.buka = null; S.tab = t;
  if (t === 'tetapan') S.tet = null;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  lukis();
  window.scrollTo(0, 0);
}
function lukis() {
  const v = $('#view');
  if (S.tab === 'kelas') { if (S.buka) lukisMarkah(); else v.innerHTML = htmlKelasSaya(); }
  else if (S.tab === 'analisis') lukisAnalisis();
  else if (S.tab === 'tetapan') lukisTetapan();
}

/* ---------- Kelas saya ---------- */
function chipIsi(x) {
  return kolum().map(c => {
    const n = (x.isi || {})[c.id] || 0;
    const kls = x.bil && n >= x.bil ? 'penuh' : (n ? 'sedikit' : '');
    return `<span class="${kls}">${esc(c.label)} ${n}/${x.bil || 0}</span>`;
  }).join('');
}
function kadKelas(x) {
  return `<button class="kk" type="button" data-buka="${esc(x.kelas)}" data-s="${esc(x.subjek)}"><b>${esc(x.kelas)}</b><span class="m">${esc(x.subjek)} &middot; ${x.bil || 0} murid${x.sumber === 'tambah' ? ' &middot; ditambah sendiri' : ''}</span><span class="chip">${chipIsi(x)}</span></button>`;
}
function ikutTingkatan(senarai) {
  const g = {};
  senarai.forEach(x => (g[x.t] = g[x.t] || []).push(x));
  return Object.keys(g).map(Number).sort((a, b) => (a || 99) - (b || 99)).map(t => `<div class="grp">${namaT(t)}</div><div class="kg">${g[t].sort((a, b) => a.kelas.localeCompare(b.kelas, 'ms', { numeric: true }) || a.subjek.localeCompare(b.subjek)).map(kadKelas).join('')}</div>`).join('');
}
function htmlKelasSaya() {
  const j = S.mula;
  let h = `<div class="masuk"><h2>Kelas saya</h2><p class="sub">Isi ${kolum().map(c => esc(c.label)).join(', ')} bagi setiap murid. Tekan kelas untuk mula.</p>`;
  (j.amaran || []).forEach(a => { h += `<div class="msg amb">${esc(a)}</div>`; });
  if (j.asc.ada) {
    if (!j.asc.nama || S.pilihNama) {
      h += `<div class="kad"><h3>${j.asc.nama ? 'Tukar nama anda dalam jadual waktu' : 'Pilih nama anda dalam jadual waktu'}</h3><p class="sub" style="margin-bottom:10px">${j.asc.nama ? '' : 'Nama akaun anda tidak sepadan dengan mana-mana nama dalam jadual waktu. '}Pilih nama anda supaya kelas yang anda ajar dipaparkan.</p>
       <div class="baris"><div><select id="pilihAsc"><option value="">Pilih nama...</option>${j.asc.guru.map(n => `<option${n === j.asc.nama ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></div><button class="btn b" type="button" data-x="simpanNama">Simpan</button>${j.asc.nama ? '<button class="btn" type="button" data-x="batalNama">Batal</button>' : ''}${!j.asc.auto ? '<button class="pautan" type="button" data-x="autoNama">Padan secara automatik</button>' : ''}</div></div>`;
    } else h += `<p class="nama-asc">Kelas anda diambil daripada jadual waktu sebagai <b>${esc(j.asc.nama)}</b>. <button class="pautan" type="button" data-x="tukarNama">Bukan anda?</button></p>`;
  }
  const nampak = j.agihan.filter(x => !x.sembunyi), sembunyi = j.agihan.filter(x => x.sembunyi);
  h += nampak.length ? ikutTingkatan(nampak) : `<div class="kosong">Tiada kelas lagi. ${j.asc.ada ? 'Pilih nama anda dalam jadual waktu, atau tambah kelas di bawah.' : 'Tambah kelas yang anda ajar di bawah.'}</div>`;
  if (sembunyi.length) h += `<details class="sem"><summary>Kelas disembunyikan (${sembunyi.length})</summary>${sembunyi.map(x => `<div class="semb"><span>${esc(x.kelas)} &middot; ${esc(x.subjek)}</span><button class="btn s" type="button" data-x="pulih" data-k="${esc(x.kelas)}" data-s="${esc(x.subjek)}">Tunjuk semula</button></div>`).join('')}</details>`;
  h += `<div class="kad" style="margin-top:20px"><h3>Tambah kelas lain</h3><p class="sub" style="margin-bottom:10px">Untuk kelas yang anda ajar tetapi tiada dalam senarai di atas.</p>
   <div class="baris"><div><label class="f" for="tKelas">Kelas</label><select id="tKelas"><option value="">Pilih kelas...</option>${j.kelasKK.map(k => `<option>${esc(k)}</option>`).join('')}</select></div>
   <div><label class="f" for="tSubjek">Subjek</label><input id="tSubjek" list="senaraiSubjek" maxlength="60" placeholder="cth. Matematik"><datalist id="senaraiSubjek">${j.subjek.map(s => `<option value="${esc(s)}">`).join('')}</datalist></div>
   <button class="btn b" type="button" data-x="tambah">Tambah</button></div></div>`;
  if (j.semua) {
    const ts = [...new Set(j.semua.map(x => x.t))].sort((a, b) => (a || 99) - (b || 99));
    const ss = [...new Set(j.semua.map(x => x.subjek))].sort();
    let L = j.semua.filter(x => (S.semuaT === '' || String(x.t) === S.semuaT) && (!S.semuaS || x.subjek === S.semuaS));
    h += `<h2 style="margin-top:28px">Semua kelas</h2><p class="sub">${j.saya.urus ? 'Sebagai pengurus headcount, anda boleh membuka dan mengisi mana-mana kelas.' : 'Anda boleh melihat semua kelas. Hanya guru subjek dan pengurus headcount boleh mengisi.'}</p>
     <div class="alat"><select id="sT"><option value="">Semua tingkatan</option>${ts.map(t => `<option value="${t}"${String(t) === S.semuaT ? ' selected' : ''}>${namaT(t)}</option>`).join('')}</select>
     <select id="sS"><option value="">Semua subjek</option>${ss.map(s => `<option${s === S.semuaS ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select><span class="pill">${L.length} kelas/subjek</span></div>`;
    h += L.length ? ikutTingkatan(L.slice(0, 400)) : '<div class="kosong">Tiada kelas dalam pilihan ini.</div>';
  }
  return h + '</div>';
}

/* ---------- Isi markah ---------- */
async function bukaKelas(kelas, subjek) {
  S.ubah = {};
  $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan senarai murid...</div>';
  try {
    S.buka = await panggil('kelas', { kelas, subjek });
    lukisMarkah();
    window.scrollTo(0, 0);
  } catch (e) { S.buka = null; toast(e.message, 'no'); lukis(); }
}
function bolehLajur(c) { const d = S.buka; return d.bolehUbah && (!c.kunci || d.urus); }
function nilaiKini(i, c) {
  const k = i + '|' + c.id;
  if (k in S.ubah) return S.ubah[k];
  const v = S.buka.murid[i].n[c.id]; return v == null ? '' : String(v);
}
function kelasSel(i, c) {
  if (c.jenis !== 'keputusan') return '';
  const sk = sasaranK(); if (!sk) return '';
  const skala = skalaOf(S.buka.t);
  const g = gredDari(nilaiKini(i, c), skala), gs = gredDari(nilaiKini(i, sk), skala);
  if (!g || !gs) return '';
  return g.m > gs.m ? 'bawah' : 'capai';
}
function lukisMarkah() {
  const d = S.buka, K = kolum(), skala = skalaOf(d.t);
  const sk = sasaranK();
  const ag = S.mula.agihan.find(x => x.kelas === d.kelas && x.subjek === d.subjek);
  let h = `<div class="masuk"><div class="alat"><button class="btn s" type="button" data-x="kembali">&lsaquo; Kelas saya</button></div>
   <h2>${esc(d.kelas)} &middot; ${esc(d.subjek)}</h2>
   <p class="sub">${namaT(d.t)} &middot; gred ${d.skala === 'atas' ? 'SPM' : 'Tingkatan 1 hingga 3'} &middot; ${d.murid.length} murid${d.masa ? ' &middot; dikemas kini ' + esc(masaLabel(d.masa)) : ''}</p>`;
  if (!d.bolehUbah) h += '<div class="msg amb">Lihat sahaja. Hanya guru subjek kelas ini dan pengurus headcount boleh mengisi.</div>';
  else if (K.some(c => c.kunci) && !d.urus) h += `<div class="msg amb">Lajur ${K.filter(c => c.kunci).map(c => esc(c.label)).join(', ')} sudah dikunci oleh pengurus headcount.</div>`;
  if (!d.murid.length) h += '<div class="msg no">Tiada murid dalam senarai kelas ini. Senarai murid diurus dalam Kehadiran Kelas.</div>';
  h += `<div class="alat">${d.bolehUbah ? '<button class="btn b" type="button" data-x="simpan" id="bSimpan" disabled>Simpan</button>' : ''}
   <button class="btn" type="button" data-x="csv">Muat turun templat CSV</button>
   ${d.bolehUbah ? '<label class="btn" for="failCsv" tabindex="0">Muat naik CSV</label><input type="file" id="failCsv" accept=".csv,text/csv,text/plain" hidden>' : ''}
   <span class="sp"></span>
   ${ag ? (ag.sumber === 'tambah' ? '<button class="btn s no" type="button" data-x="buangKelas">Buang dari senarai saya</button>' : '<button class="btn s" type="button" data-x="sembunyiKelas">Sembunyikan (bukan kelas saya)</button>') : ''}</div>
   <p class="tolong">Taip markah (0-100), gred (${skala.map(g => esc(g.g)).join(', ')}) atau TH untuk tidak hadir. Biarkan kosong jika murid tidak mengambil subjek ini.${sk ? ' Keputusan di bawah ' + esc(sk.label) + ' ditanda merah, yang mencapai sasaran ditanda hijau.' : ''} Tekan Enter untuk turun ke murid seterusnya.</p>
   <div class="tbw"><table class="markah"><thead><tr><th>#</th><th>Nama murid</th>${K.map(c => `<th class="c${c.kunci ? ' kunci' : ''}">${esc(c.label)}<span class="jn">${esc(JENIS[c.jenis])}</span></th>`).join('')}</tr></thead><tbody>`;
  d.murid.forEach((m, i) => {
    h += `<tr><td class="n">${i + 1}</td><td class="nm">${esc(m.nama)}${m.dari ? ` <span class="pill" title="Markah dibawa dari kelas lama">dari ${esc(m.dari)}</span>` : ''}</td>${K.map(c => {
      const v = nilaiKini(i, c), g = gredDari(v, skala);
      return `<td class="c ${kelasSel(i, c)}" data-sel="${i}|${c.id}"><input value="${esc(v)}" data-i="${i}" data-c="${c.id}" inputmode="text" autocomplete="off" aria-label="${esc(c.label)} ${esc(m.nama)}"${bolehLajur(c) ? '' : ' readonly tabindex="-1"'}><span class="g">${g ? esc(g.g) : (String(v).toUpperCase() === 'TH' ? 'TH' : '')}</span></td>`;
    }).join('')}</tr>`;
  });
  h += `</tbody><tfoot>${['Bil. calon', 'GP', '% Lulus'].map((l, r) => `<tr><td></td><td>${l}</td>${K.map(c => `<td class="c" data-st="${r}|${c.id}"></td>`).join('')}</tr>`).join('')}</tfoot></table></div></div>`;
  $('#view').innerHTML = h;
  kemasStat();
}
function kemasStat() {
  const d = S.buka, skala = skalaOf(d.t);
  kolum().forEach(c => {
    const bil = {};
    d.murid.forEach((m, i) => { const g = gredDari(nilaiKini(i, c), skala); if (g) bil[g.g] = (bil[g.g] || 0) + 1; });
    const st = statistik(bil, skala);
    const set = (r, t) => { const el = $(`[data-st="${r}|${c.id}"]`); if (el) el.textContent = t; };
    set(0, st.n || '-'); set(1, f2(st.gp)); set(2, f1(st.lulus));
  });
  const b = $('#bSimpan');
  if (b) {
    const n = Object.keys(S.ubah).length, salah = $$('td.c input.salah').length;
    b.disabled = !n || !!salah;
    b.textContent = salah ? 'Betulkan ' + salah + ' nilai' : (n ? 'Simpan (' + n + ')' : 'Simpan');
  }
}
function tetapNilai(inp, v) {
  const d = S.buka, i = Number(inp.dataset.i), c = kolum().find(x => x.id === inp.dataset.c);
  if (!c || !bolehLajur(c)) return false;
  const skala = skalaOf(d.t), asal = d.murid[i].n[c.id] == null ? '' : String(d.murid[i].n[c.id]);
  v = String(v).trim().toUpperCase().replace(',', '.');
  if (v === 'T/H') v = 'TH';
  inp.value = v;
  const k = i + '|' + c.id;
  if (v.toUpperCase() === asal.toUpperCase()) delete S.ubah[k]; else S.ubah[k] = v;
  const salah = semakNilai(v, skala);
  inp.classList.toggle('salah', !!salah); inp.title = salah || '';
  inp.classList.toggle('ubah', k in S.ubah);
  const g = gredDari(v, skala), td = inp.parentNode;
  td.querySelector('.g').textContent = g ? g.g : (v === 'TH' ? 'TH' : '');
  // warna sel keputusan dalam baris ini (sasaran mungkin berubah)
  kolum().forEach(cc => { const t = $(`[data-sel="${i}|${cc.id}"]`); if (t) { t.classList.remove('bawah', 'capai'); const kl = kelasSel(i, cc); if (kl) t.classList.add(kl); } });
  return true;
}
async function simpanMarkah() {
  const d = S.buka, b = $('#bSimpan');
  const ubah = Object.keys(S.ubah).map(k => { const [i, c] = k.split('|'); return { murid: d.murid[Number(i)].nama, c, v: S.ubah[k] }; });
  if (!ubah.length) return;
  sibuk(b, true);
  try {
    const r = await panggil('simpan', { kelas: d.kelas, subjek: d.subjek, ubah });
    Object.keys(S.ubah).forEach(k => {
      const [i, c] = k.split('|'), v = S.ubah[k], n = d.murid[Number(i)].n;
      if (v === '') delete n[c]; else n[c] = /^\d+(\.\d+)?$/.test(v) ? Number(v) : v;
    });
    S.ubah = {}; d.masa = r.masa || d.masa;
    toast(r.disimpan + ' nilai disimpan untuk ' + d.kelas + ' ' + d.subjek);
    lukisMarkah();
    S.an = null;
    panggil('mula').then(terima).catch(() => {});
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); kemasStat(); }
}

/* ---------- CSV ---------- */
function csvSel(v) { v = String(v ?? ''); return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function muatTurunCsv() {
  const d = S.buka, K = kolum();
  const rows = [['Bil', 'Nama murid'].concat(K.map(c => c.label))];
  d.murid.forEach((m, i) => rows.push([i + 1, m.nama].concat(K.map(c => nilaiKini(i, c)))));
  const csv = '﻿' + rows.map(r => r.map(csvSel).join(',')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = ('Headcount_' + d.kelas + '_' + d.subjek + '_' + tet().tahun).replace(/[^\w\-]+/g, '_') + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function bacaCsv(teks) {
  teks = teks.replace(/^﻿/, '');
  const baris1 = teks.split(/\r?\n/)[0] || '';
  const pem = [',', ';', '\t'].map(p => [p, baris1.split(p).length]).sort((a, b) => b[1] - a[1])[0][0];
  const out = []; let row = [], sel = '', petik = false;
  for (let i = 0; i < teks.length; i++) {
    const ch = teks[i];
    if (petik) { if (ch === '"') { if (teks[i + 1] === '"') { sel += '"'; i++; } else petik = false; } else sel += ch; }
    else if (ch === '"') petik = true;
    else if (ch === pem) { row.push(sel); sel = ''; }
    else if (ch === '\n' || ch === '\r') { if (ch === '\r' && teks[i + 1] === '\n') i++; row.push(sel); out.push(row); row = []; sel = ''; }
    else sel += ch;
  }
  if (sel || row.length) { row.push(sel); out.push(row); }
  return out.filter(r => r.some(x => String(x).trim()));
}
const normNama = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
function muatNaikCsv(fail) {
  const rd = new FileReader();
  rd.onload = () => {
    const rows = bacaCsv(String(rd.result || ''));
    if (rows.length < 2) { toast('Fail CSV kosong.', 'no'); return; }
    const hd = rows[0].map(x => String(x).trim().toUpperCase());
    let iNama = hd.findIndex(x => /NAMA/.test(x)); if (iNama < 0) iNama = hd.length > 1 ? 1 : 0;
    const peta = kolum().map(c => [c, hd.indexOf(c.label.toUpperCase())]).filter(x => x[1] >= 0);
    if (!peta.length) { toast('Tajuk lajur dalam CSV tidak sepadan (' + kolum().map(c => c.label).join(', ') + '). Guna templat yang dimuat turun.', 'no'); return; }
    const idx = {}; S.buka.murid.forEach((m, i) => { idx[normNama(m.nama)] = i; });
    let dikemas = 0, nilai = 0, dikunci = 0; const tiada = [];
    rows.slice(1).forEach(r => {
      const nm = normNama(r[iNama]); if (!nm) return;
      const i = idx[nm]; if (i === undefined) { tiada.push(String(r[iNama]).trim()); return; }
      let ada = false;
      peta.forEach(([c, j]) => {
        const v = String(r[j] ?? '').trim();
        const inp = $(`input[data-i="${i}"][data-c="${c.id}"]`); if (!inp) return;
        if (!bolehLajur(c)) { if (v && v.toUpperCase() !== String(nilaiKini(i, c)).toUpperCase()) dikunci++; return; }
        if (v.toUpperCase() !== String(nilaiKini(i, c)).toUpperCase()) { tetapNilai(inp, v); nilai++; ada = true; }
      });
      if (ada) dikemas++;
    });
    kemasStat();
    let m = dikemas + ' murid diisi daripada CSV (' + nilai + ' nilai). Semak dan tekan Simpan.';
    if (dikunci) m += ' ' + dikunci + ' nilai dalam lajur dikunci tidak diubah.';
    if (tiada.length) m += ' ' + tiada.length + ' nama tidak dijumpai: ' + tiada.slice(0, 4).join(', ') + (tiada.length > 4 ? ', ...' : '') + '.';
    toast(m, tiada.length || !nilai ? 'no' : '');
  };
  rd.readAsText(fail);
}

/* ---------- Analisis ---------- */
async function lukisAnalisis(paksa) {
  const v = $('#view');
  if (!S.an || paksa) {
    v.innerHTML = '<div class="muat"><span class="spin"></span>Mengira analisis...</div>';
    try { S.an = await panggil('analisis'); } catch (e) { v.innerHTML = `<div class="msg no">${esc(e.message)}</div>`; return; }
  }
  const A = S.an;
  const ts = [...new Set(Object.values(A.kelasT))].sort((a, b) => (a || 99) - (b || 99));
  if (!A.sel.length) { v.innerHTML = `<div class="masuk"><h2>Analisis</h2><p class="sub">Tahun ${A.tahun}</p><div class="kosong">Belum ada markah untuk dianalisis.</div></div>`; return; }
  if (S.anT == null || !ts.includes(S.anT)) S.anT = ts[0];
  const adaData = c => A.sel.some(s => s[2] === c.id && A.kelasT[s[0]] === S.anT);
  if (!S.anC || !A.kolum.some(c => c.id === S.anC)) {
    const kep = A.kolum.filter(c => c.jenis === 'keputusan' && adaData(c));
    S.anC = (kep[kep.length - 1] || A.kolum.find(adaData) || A.kolum[0]).id;
  }
  v.innerHTML = `<div class="masuk an">${htmlAnalisis(false)}</div>`;
}
/** Gabung bilangan gred mengikut kunci */
function gabung(tapis, kunciFn) {
  const out = {};
  S.an.sel.forEach(s => {
    if (!tapis(s)) return;
    const k = kunciFn(s), o = out[k] = out[k] || {};
    const c = o[s[2]] = o[s[2]] || { bil: {}, th: 0, bawah: 0 };
    Object.keys(s[3]).forEach(g => { c.bil[g] = (c.bil[g] || 0) + s[3][g]; });
    c.th += s[4]; c.bawah += s[5];
  });
  return out;
}
function htmlAnalisis(pdf) {
  const A = S.an, T = S.anT, skala = A.skala[T >= 4 ? 'atas' : 'rendah'], K = A.kolum, kc = K.find(c => c.id === S.anC) || K[0];
  const sk = K.find(c => c.jenis === 'sasaran');
  const ts = [...new Set(Object.values(A.kelasT))].sort((a, b) => (a || 99) - (b || 99));
  const tdGp = (x, sk2) => { const st = x ? statistik(x.bil, sk2 || skala) : { gp: null, n: 0 }; return `<td>${f2(st.gp)}</td>`; };
  let h = '';
  if (!pdf) {
    h += `<h2>Analisis</h2><p class="sub">Tahun ${A.tahun}${A.semua ? ' &middot; seluruh sekolah' : ' &middot; kelas dan subjek anda sahaja'}. GP lebih rendah lebih baik.</p>
     <div class="alat"><select id="anT">${ts.map(t => `<option value="${t}"${t === T ? ' selected' : ''}>${namaT(t)}</option>`).join('')}</select>
     <select id="anC">${K.map(c => `<option value="${c.id}"${c.id === S.anC ? ' selected' : ''}>${esc(c.label)}</option>`).join('')}</select>
     <button class="btn emas" type="button" data-x="pdf">Muat turun PDF</button><button class="btn" type="button" data-x="muatAn">Kira semula</button></div>`;
  }
  // 1. GPS mengikut tingkatan
  const gT = gabung(() => true, s => A.kelasT[s[0]]);
  h += `<div class="${pdf ? '' : 'kad'}"><h3>GPS mengikut tingkatan</h3><table class="blk"><thead><tr><th>Tingkatan</th>${K.map(c => `<th>${esc(c.label)}</th>`).join('')}<th>Calon (${esc(kc.label)})</th></tr></thead><tbody>${ts.map(t => {
    const sk2 = A.skala[t >= 4 ? 'atas' : 'rendah'], x = gT[t] || {};
    return `<tr><td>${namaT(t)}</td>${K.map(c => tdGp(x[c.id], sk2)).join('')}<td>${x[kc.id] ? statistik(x[kc.id].bil, sk2).n : 0}</td></tr>`;
  }).join('')}</tbody></table>${pdf ? '' : '<p class="nota">GPS dikira daripada semua subjek dalam tingkatan itu.</p>'}</div>`;
  // 2. GP mata pelajaran
  const gS = gabung(s => A.kelasT[s[0]] === T, s => s[1]);
  const subjek = Object.keys(gS).sort();
  h += `<div class="${pdf ? '' : 'kad'}"><h3>GP mata pelajaran, ${namaT(T)}</h3><table class="blk"><thead><tr><th>Subjek</th><th>Calon</th>${K.map(c => `<th>GP ${esc(c.label)}</th>`).join('')}<th>% Lulus ${esc(kc.label)}</th>${sk && kc.jenis === 'keputusan' ? `<th>Bawah ${esc(sk.label)}</th>` : ''}</tr></thead><tbody>${subjek.map(s => {
    const x = gS[s], st = x[kc.id] ? statistik(x[kc.id].bil, skala) : { n: 0, lulus: null };
    const gpE = sk && x[sk.id] ? statistik(x[sk.id].bil, skala).gp : null;
    return `<tr><td>${esc(s)}</td><td>${st.n}</td>${K.map(c => {
      const g = x[c.id] ? statistik(x[c.id].bil, skala).gp : null;
      const kls = c.jenis === 'keputusan' && g != null && gpE != null ? (g <= gpE ? 'baik' : 'lemah') : '';
      return `<td class="${kls}">${f2(g)}</td>`;
    }).join('')}<td>${f1(st.lulus)}</td>${sk && kc.jenis === 'keputusan' ? `<td>${x[kc.id] ? x[kc.id].bawah : 0}</td>` : ''}</tr>`;
  }).join('')}${(() => {
    const x = gT[T] || {}, st = x[kc.id] ? statistik(x[kc.id].bil, skala) : { n: 0, lulus: null };
    return `<tr><td><b>GPS ${namaT(T)}</b></td><td><b>${st.n}</b></td>${K.map(c => `<td><b>${f2(x[c.id] ? statistik(x[c.id].bil, skala).gp : null)}</b></td>`).join('')}<td><b>${f1(st.lulus)}</b></td>${sk && kc.jenis === 'keputusan' ? `<td><b>${x[kc.id] ? x[kc.id].bawah : 0}</b></td>` : ''}</tr>`;
  })()}</tbody></table>${pdf ? '' : `<p class="nota">Hijau: GP keputusan mencapai GP ${sk ? esc(sk.label) : 'sasaran'}. Merah: belum mencapai.</p>`}</div>`;
  // 3. Taburan gred
  h += `<div class="${pdf ? '' : 'kad'}"><h3>Taburan gred ${esc(kc.label)}, ${namaT(T)}</h3><div class="tbw" style="border:0"><table class="blk"><thead><tr><th>Subjek</th>${skala.map(g => `<th>${esc(g.g)}</th>`).join('')}<th>TH</th><th>Calon</th></tr></thead><tbody>${subjek.map(s => {
    const x = gS[s][kc.id] || { bil: {}, th: 0 };
    return `<tr><td>${esc(s)}</td>${skala.map(g => `<td>${x.bil[g.g] || 0}</td>`).join('')}<td>${x.th || 0}</td><td>${statistik(x.bil, skala).n}</td></tr>`;
  }).join('')}</tbody></table></div></div>`;
  // 4. Mengikut kelas
  const gK = gabung(s => A.kelasT[s[0]] === T, s => s[1] + '|' + s[0]);
  const senaraiS = pdf ? subjek : [S.anS && subjek.includes(S.anS) ? S.anS : subjek[0]];
  senaraiS.forEach(sj => {
    if (!sj) return;
    const kelas = Object.keys(gK).filter(k => k.startsWith(sj + '|')).map(k => k.slice(sj.length + 1)).sort((a, b) => a.localeCompare(b, 'ms', { numeric: true }));
    h += `<div class="${pdf ? '' : 'kad'}"><h3>${pdf ? esc(sj) + ': mengikut kelas' : 'Mengikut kelas'}</h3>${pdf ? '' : `<div class="alat"><select id="anS">${subjek.map(s => `<option${s === sj ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div>`}
     <table class="blk"><thead><tr><th>Kelas</th><th>Calon</th>${K.map(c => `<th>GP ${esc(c.label)}</th>`).join('')}<th>% Lulus ${esc(kc.label)}</th>${sk && kc.jenis === 'keputusan' ? `<th>Bawah ${esc(sk.label)}</th>` : ''}</tr></thead><tbody>${kelas.map(k => {
      const x = gK[sj + '|' + k], st = x[kc.id] ? statistik(x[kc.id].bil, skala) : { n: 0, lulus: null };
      return `<tr><td>${esc(k)}</td><td>${st.n}</td>${K.map(c => tdGp(x[c.id])).join('')}<td>${f1(st.lulus)}</td>${sk && kc.jenis === 'keputusan' ? `<td>${x[kc.id] ? x[kc.id].bawah : 0}</td>` : ''}</tr>`;
    }).join('')}</tbody></table></div>`;
  });
  return h;
}

/* ---------- PDF analisis (seperti Muat turun PDF jadual relief) ---------- */
function muatSkrip(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Tidak dapat memuat pustaka PDF.')); document.head.appendChild(s); }); }
async function sediaPdf() {
  if (!window.html2canvas) await muatSkrip(H2C_CDN);
  if (!(window.jspdf && window.jspdf.jsPDF)) await muatSkrip(JSPDF_CDN);
}
/** Potong halaman pada sempadan baris jadual atau tajuk; tajuk jadual diulang pada halaman baharu. */
function potongHalaman(root, H) {
  const pages = []; let y0 = 0;
  for (let guard = 0; guard < 300; guard++) {
    const rt = root.getBoundingClientRect().top, at = [];
    const add = (el, keep, tag) => { const r = el.getBoundingClientRect(); at.push({ el, top: r.top - rt, bottom: r.bottom - rt, keep, tag }); };
    for (const el of root.children) {
      if (el.tagName === 'TABLE') { if (el.tHead) add(el.tHead, true, 'thead'); [...el.tBodies].forEach(tb => [...tb.rows].forEach(r => add(r, false, 'row'))); }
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
async function muatTurunPdf(btn) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = 718, H = 1030, MM = 190 / W;
  const A = S.an, T = S.anT;
  const tarikh = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  try {
    await sediaPdf();
    // gabungkan tajuk, jadual analisis (tanpa kad) sebagai blok rata supaya mudah dipotong
    const tmp = document.createElement('div'); tmp.innerHTML = htmlAnalisis(true);
    let body = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>Analisis Headcount ${A.tahun}: ${esc(namaT(T))}</h1><p class="sb">${SEKOLAH} &middot; ${esc((A.kolum.find(c => c.id === S.anC) || {}).label || '')} dipilih untuk peratus lulus dan taburan gred &middot; dijana ${esc(tarikh)}</p></div></div>`;
    tmp.querySelectorAll(':scope > div').forEach(d => { const h3 = d.querySelector('h3'); body += '<h2>' + (h3 ? h3.innerHTML : '') + '</h2>'; d.querySelectorAll('table').forEach(t => { body += t.outerHTML; }); });
    root.innerHTML = body; root.classList.add('on');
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
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i], hh = Math.max(4, Math.round(pg.y1 - pg.y0));
      const cv = await window.html2canvas(root, { scale: 2.5, x: 0, y: Math.round(pg.y0), width: W, height: hh, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
      if (i > 0) pdf.addPage('a4');
      let wm = 190, hm = hh * MM; if (hm > 272) { wm = 190 * 272 / hm; hm = 272; }
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, wm, hm, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(110);
      pdf.text(SEKOLAH + '  |  Analisis Headcount ' + A.tahun + ' ' + namaT(T), 10, 290);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, 200, 290, { align: 'right' });
      cv.width = cv.height = 0;
    }
    const nama = ('Analisis_Headcount_' + A.tahun + '_' + namaT(T)).replace(/[^\w\-]+/g, '_') + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama + ' (' + pages.length + ' muka surat)');
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.classList.remove('on'); root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}

/* ---------- Tetapan (pengurus headcount) ---------- */
function lukisTetapan() {
  if (!S.mula.saya.urus) { $('#view').innerHTML = '<div class="msg no">Hanya pengurus headcount boleh membuka tetapan.</div>'; return; }
  if (!S.tet) S.tet = JSON.parse(JSON.stringify(tet()));
  const T = S.tet, U = S.mula.urusData || {}, kk = S.mula.kelasKK;
  const pakai = T.kolum.map(c => c.id);
  let h = `<div class="masuk tet"><h2>Tetapan headcount</h2><p class="sub">Perubahan hanya berkuat kuasa selepas anda tekan Simpan tetapan.</p>
   <div class="kad"><h3>Tahun</h3><p class="sub" style="margin-bottom:10px">Tukar tahun untuk memulakan headcount baharu. Markah tahun lepas kekal disimpan.</p><input type="number" id="tTahun" min="2020" max="2100" value="${T.tahun}" style="width:120px"></div>
   <div class="kad"><h3>Lajur</h3><p class="sub" style="margin-bottom:10px">Satu lajur sahaja boleh menjadi sasaran (ETR). Lajur yang dikunci tidak boleh diubah oleh guru. Membuang lajur hanya menyembunyikannya; markah yang sudah diisi kekal.</p>
   <div class="tbw"><table><thead><tr><th>Nama lajur</th><th>Jenis</th><th>Kunci</th><th></th></tr></thead><tbody>${T.kolum.map((c, i) => `<tr data-ki="${i}"><td><input data-kl="${i}" value="${esc(c.label)}" maxlength="14"></td><td><select data-kj="${i}">${Object.keys(JENIS).map(j => `<option value="${j}"${j === c.jenis ? ' selected' : ''}>${JENIS[j]}</option>`).join('')}</select></td><td><label class="cb"><input type="checkbox" data-kk="${i}"${c.kunci ? ' checked' : ''}> Kunci</label></td><td style="white-space:nowrap"><button class="btn s" type="button" data-x="kNaik" data-i="${i}"${i ? '' : ' disabled'} aria-label="Naik">&uarr;</button> <button class="btn s" type="button" data-x="kTurun" data-i="${i}"${i < T.kolum.length - 1 ? '' : ' disabled'} aria-label="Turun">&darr;</button> <button class="btn s no" type="button" data-x="kBuang" data-i="${i}"${T.kolum.length > 1 ? '' : ' disabled'}>Buang</button></td></tr>`).join('')}</tbody></table></div>
   <div class="alat" style="margin:10px 0 0"><button class="btn s" type="button" data-x="kTambah"${pakai.length >= 8 ? ' disabled' : ''}>Tambah lajur</button><button class="btn s" type="button" data-x="kKunciSemua">Kunci semua</button><button class="btn s" type="button" data-x="kBukaSemua">Buka semua</button></div></div>`;
  ['atas', 'rendah'].forEach(sk => {
    h += `<div class="kad"><h3>Julat gred ${sk === 'atas' ? 'Tingkatan 4 dan 5 (SPM)' : 'Tingkatan 1 hingga 3'}</h3><p class="sub" style="margin-bottom:10px">Markah minimum untuk setiap gred. Mata digunakan untuk mengira GP (lebih rendah lebih baik).</p>
     <div class="tbw"><table><thead><tr><th>Gred</th><th>Markah minimum</th><th>Mata</th><th>Lulus</th><th></th></tr></thead><tbody>${T.skala[sk].map((g, i) => `<tr><td><input data-sg="${sk}|${i}" value="${esc(g.g)}" maxlength="2" style="width:70px"></td><td><input type="number" data-smin="${sk}|${i}" value="${g.min}" min="0" max="100" style="width:100px"></td><td><input type="number" data-sm="${sk}|${i}" value="${g.m}" min="0" max="20" step="0.5" style="width:90px"></td><td><label class="cb"><input type="checkbox" data-sl="${sk}|${i}"${g.l ? ' checked' : ''}> Lulus</label></td><td><button class="btn s no" type="button" data-x="sBuang" data-sk="${sk}" data-i="${i}"${T.skala[sk].length > 2 ? '' : ' disabled'}>Buang</button></td></tr>`).join('')}</tbody></table></div>
     <div class="alat" style="margin:10px 0 0"><button class="btn s" type="button" data-x="sTambah" data-sk="${sk}">Tambah gred</button><button class="btn s" type="button" data-x="sLalai" data-sk="${sk}">Set semula ke lalai</button></div></div>`;
  });
  if ((U.subjekSemua || []).length) {
    h += `<div class="kad"><h3>Subjek dalam headcount</h3><p class="sub" style="margin-bottom:10px">Subjek daripada jadual waktu. Nyahtanda subjek yang tidak dikira (contoh: Rehat, Kokurikulum).${T.subjekAbai === null ? ' <span class="tanda">Kini dipilih secara automatik.</span>' : ''}</p>
     <div class="subjek-l">${U.subjekSemua.map(s => { const dikira = Array.isArray(T.subjekAbai) ? T.subjekAbai.indexOf(s.s) < 0 : s.dikira; return `<label class="cb"><input type="checkbox" data-subj="${esc(s.s)}"${dikira ? ' checked' : ''}> ${esc(s.s)}</label>`; }).join('')}</div>
     <div class="alat" style="margin:10px 0 0"><button class="btn s" type="button" data-x="subjAuto">Guna pilihan automatik</button></div></div>`;
  }
  if ((U.kelasAsc || []).length) {
    h += `<div class="kad"><h3>Padanan kelas</h3><p class="sub" style="margin-bottom:10px">Nama kelas dalam jadual waktu dipadankan dengan senarai murid Kehadiran Kelas.${(U.tidakDipadan || []).length ? ` <span class="tanda">${U.tidakDipadan.length} kelas belum dipadankan.</span>` : ''}</p>
     <div class="tbw"><table><thead><tr><th>Kelas dalam jadual waktu</th><th>Senarai murid</th></tr></thead><tbody>${U.kelasAsc.map(x => {
      const pilih = T.petaKelas && T.petaKelas[x.k] != null ? T.petaKelas[x.k] : '';
      const auto = x.auto && x.ke ? x.ke : '';
      return `<tr><td>${esc(x.k)}${!x.ke && !pilih ? ' <span class="tanda">belum dipadankan</span>' : ''}</td><td><select data-peta="${esc(x.k)}"><option value="">${auto ? 'Automatik: ' + esc(auto) : 'Pilih kelas...'}</option>${kk.map(k => `<option${k === pilih ? ' selected' : ''}>${esc(k)}</option>`).join('')}<option value="-"${pilih === '-' ? ' selected' : ''}>Abaikan kelas ini</option></select></td></tr>`;
    }).join('')}</tbody></table></div></div>`;
  }
  if ((U.tingkatan || []).length) {
    h += `<div class="kad"><h3>Tingkatan setiap kelas</h3><p class="sub" style="margin-bottom:10px">Dibaca daripada nombor di awal nama kelas. Tukar jika salah. Tingkatan menentukan julat gred yang digunakan.</p>
     <div class="subjek-l">${U.tingkatan.map(x => { const v = T.tingkatan && T.tingkatan[x.k] != null ? T.tingkatan[x.k] : x.t; return `<label class="cb" style="justify-content:space-between">${esc(x.k)} <select data-ting="${esc(x.k)}">${[0, 1, 2, 3, 4, 5, 6].map(n => `<option value="${n}"${n === Number(v) ? ' selected' : ''}>${n ? 'T' + n : 'Lain'}</option>`).join('')}</select></label>`; }).join('')}</div></div>`;
  }
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanTet" id="bSimpanTet">Simpan tetapan</button><button class="btn" type="button" data-x="batalTet">Buang perubahan</button><span class="sp" style="flex:1"></span><button class="btn s" type="button" data-x="muatSemula">Muat semula jadual waktu</button></div></div>`;
  $('#view').innerHTML = h;
}
function kumpulTetapan() {
  const T = S.tet;
  T.tahun = Number($('#tTahun').value);
  $$('[data-kl]').forEach(el => { T.kolum[+el.dataset.kl].label = el.value.trim(); });
  $$('[data-kj]').forEach(el => { T.kolum[+el.dataset.kj].jenis = el.value; });
  $$('[data-kk]').forEach(el => { T.kolum[+el.dataset.kk].kunci = el.checked; });
  ['atas', 'rendah'].forEach(sk => T.skala[sk].forEach((g, i) => {
    const k = sk + '|' + i;
    g.g = ($(`[data-sg="${k}"]`).value || '').trim().toUpperCase();
    g.min = Number($(`[data-smin="${k}"]`).value); g.m = Number($(`[data-sm="${k}"]`).value); g.l = $(`[data-sl="${k}"]`).checked;
  }));
  const sj = $$('[data-subj]');
  if (sj.length && !T._subjAuto) {
    const ubahSubj = sj.some(el => el.checked !== (S.mula.urusData.subjekSemua.find(s => s.s === el.dataset.subj) || {}).dikira) || Array.isArray(T.subjekAbai);
    if (ubahSubj) T.subjekAbai = sj.filter(el => !el.checked).map(el => el.dataset.subj);
  }
  const p = {}; $$('[data-peta]').forEach(el => { if (el.value) p[el.dataset.peta] = el.value; }); T.petaKelas = p;
  const t = {}; $$('[data-ting]').forEach(el => {
    const auto = (S.mula.urusData.tingkatan.find(x => x.k === el.dataset.ting) || {}).t;
    const ada = S.tet.tingkatan && S.tet.tingkatan[el.dataset.ting] != null;
    if (Number(el.value) !== Number(auto) || ada) t[el.dataset.ting] = Number(el.value);
  }); T.tingkatan = t;
  return T;
}
const LALAI_SKALA = {
  atas: [['A+', 90, 0], ['A', 80, 1], ['A-', 70, 2], ['B+', 65, 3], ['B', 60, 4], ['C+', 55, 5], ['C', 50, 6], ['D', 45, 7], ['E', 40, 8], ['G', 0, 9]].map(x => ({ g: x[0], min: x[1], m: x[2], l: x[0] !== 'G' })),
  rendah: [['A', 82, 1], ['B', 66, 2], ['C', 50, 3], ['D', 35, 4], ['E', 20, 5], ['F', 0, 6]].map(x => ({ g: x[0], min: x[1], m: x[2], l: x[0] !== 'F' }))
};
async function simpanTetapan(b) {
  const T = kumpulTetapan();
  const hantar = { tahun: T.tahun, kolum: T.kolum, skala: T.skala, petaKelas: T.petaKelas, tingkatan: T.tingkatan };
  if (T._subjAuto) hantar.subjekAbai = null; else if (T.subjekAbai !== undefined) hantar.subjekAbai = T.subjekAbai;
  if (T.tahun !== tet().tahun && !confirm('Tukar tahun headcount kepada ' + T.tahun + '? Guru akan mula mengisi dengan senarai kosong untuk tahun ini. Markah tahun ' + tet().tahun + ' kekal disimpan.')) return;
  sibuk(b, true);
  try {
    terima(await panggil('tetapan', { tetapan: hantar }));
    S.tet = null; S.tetUbah = false; S.an = null;
    toast('Tetapan headcount disimpan');
    lukisTetapan();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}

/* ---------- klik dan input ---------- */
document.addEventListener('click', async e => {
  const kk = e.target.closest('[data-buka]');
  if (kk) { bukaKelas(kk.dataset.buka, kk.dataset.s); return; }
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  const ubahAgihan = async (jenis, kelas, subjek, mesej) => { sibuk(b, true); try { terima(await panggil('agihan', { jenis, kelas, subjek })); toast(mesej); S.buka = null; S.ubah = {}; lukis(); } catch (err) { toast(err.message, 'no'); sibuk(b, false); } };
  if (x === 'kembali') { if (adaUbah() && !confirm('Ada perubahan yang belum disimpan. Tinggalkan tanpa menyimpan?')) return; S.ubah = {}; S.buka = null; lukis(); window.scrollTo(0, 0); }
  else if (x === 'simpan') simpanMarkah();
  else if (x === 'csv') muatTurunCsv();
  else if (x === 'tukarNama') { S.pilihNama = true; lukis(); }
  else if (x === 'batalNama') { S.pilihNama = false; lukis(); }
  else if (x === 'simpanNama' || x === 'autoNama') {
    const n = x === 'autoNama' ? '' : $('#pilihAsc').value;
    if (x === 'simpanNama' && !n) { toast('Pilih nama anda dahulu.', 'no'); return; }
    sibuk(b, true);
    try { terima(await panggil('pilihNama', { nama: n })); S.pilihNama = false; toast(n ? 'Nama jadual waktu disimpan' : 'Nama dipadankan secara automatik'); lukis(); } catch (err) { toast(err.message, 'no'); sibuk(b, false); }
  }
  else if (x === 'tambah') {
    const k = $('#tKelas').value, s = $('#tSubjek').value.trim();
    if (!k || !s) { toast('Pilih kelas dan isi subjek.', 'no'); return; }
    ubahAgihan('tambah', k, s, k + ' ' + s + ' ditambah ke senarai anda');
  }
  else if (x === 'pulih') ubahAgihan('pulih', b.dataset.k, b.dataset.s, 'Kelas dipaparkan semula');
  else if (x === 'sembunyiKelas' || x === 'buangKelas') {
    const d = S.buka;
    if (!confirm(x === 'buangKelas' ? 'Buang ' + d.kelas + ' ' + d.subjek + ' dari senarai anda? Markah yang sudah disimpan tidak dipadam.' : 'Sembunyikan ' + d.kelas + ' ' + d.subjek + ' dari senarai anda? Anda boleh tunjuk semula kemudian.')) return;
    ubahAgihan('buang', d.kelas, d.subjek, x === 'buangKelas' ? 'Dibuang dari senarai anda' : 'Kelas disembunyikan');
  }
  else if (x === 'pdf') muatTurunPdf(b);
  else if (x === 'muatAn') lukisAnalisis(true);
  else if (x === 'simpanTet') simpanTetapan(b);
  else if (x === 'batalTet') { S.tet = null; S.tetUbah = false; lukisTetapan(); }
  else if (x === 'muatSemula') { sibuk(b, true); try { terima(await panggil('muatSemula')); S.tet = null; S.tetUbah = false; toast('Jadual waktu dimuat semula'); lukisTetapan(); } catch (err) { toast(err.message, 'no'); sibuk(b, false); } }
  else if (/^(k|s)(Naik|Turun|Buang|Tambah|KunciSemua|BukaSemua|Lalai)$/.test(x) || x === 'subjAuto') {
    const T = kumpulTetapan(), i = Number(b.dataset.i);
    if (x === 'kNaik') [T.kolum[i - 1], T.kolum[i]] = [T.kolum[i], T.kolum[i - 1]];
    else if (x === 'kTurun') [T.kolum[i + 1], T.kolum[i]] = [T.kolum[i], T.kolum[i + 1]];
    else if (x === 'kBuang') T.kolum.splice(i, 1);
    else if (x === 'kTambah') { const id = ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8'].find(c => !T.kolum.some(k => k.id === c)); if (id) T.kolum.push({ id, label: 'Lajur ' + id.slice(1), jenis: 'keputusan', kunci: false }); }
    else if (x === 'kKunciSemua' || x === 'kBukaSemua') T.kolum.forEach(c => { c.kunci = x === 'kKunciSemua'; });
    else if (x === 'sBuang') T.skala[b.dataset.sk].splice(i, 1);
    else if (x === 'sTambah') T.skala[b.dataset.sk].push({ g: '', min: 0, m: 0, l: true });
    else if (x === 'sLalai') T.skala[b.dataset.sk] = JSON.parse(JSON.stringify(LALAI_SKALA[b.dataset.sk]));
    else if (x === 'subjAuto') { T._subjAuto = true; T.subjekAbai = null; }
    S.tetUbah = true; lukisTetapan();
    if (x === 'subjAuto') { $$('[data-subj]').forEach(el => { el.checked = (S.mula.urusData.subjekSemua.find(s => s.s === el.dataset.subj) || {}).dikira; }); toast('Subjek akan dipilih secara automatik selepas disimpan'); }
  }
});
document.addEventListener('input', e => {
  const inp = e.target.closest('td.c input');
  if (inp && S.buka) { tetapNilai(inp, inp.value); kemasStat(); return; }
  if (e.target.closest('.tet')) {
    S.tetUbah = true;
    if (e.target.matches('[data-subj]')) S.tet._subjAuto = false;
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'failCsv' && t.files && t.files[0]) { muatNaikCsv(t.files[0]); t.value = ''; return; }
  if (t.id === 'sT') { S.semuaT = t.value; lukis(); }
  else if (t.id === 'sS') { S.semuaS = t.value; lukis(); }
  else if (t.id === 'anT') { S.anT = Number(t.value); S.anC = null; lukisAnalisis(); }
  else if (t.id === 'anC') { S.anC = t.value; lukisAnalisis(); }
  else if (t.id === 'anS') { S.anS = t.value; lukisAnalisis(); }
  else if (t.closest('.tet')) { S.tetUbah = true; if (t.matches('[data-subj]')) S.tet._subjAuto = false; }
});
document.addEventListener('keydown', e => {
  const inp = e.target.closest('td.c input'); if (!inp) return;
  const i = Number(inp.dataset.i), c = inp.dataset.c;
  let ke = null;
  if (e.key === 'Enter' || e.key === 'ArrowDown') ke = i + 1;
  else if (e.key === 'ArrowUp') ke = i - 1;
  if (ke == null) return;
  const n = $(`input[data-i="${ke}"][data-c="${c}"]`);
  if (n) { e.preventDefault(); n.focus(); n.select(); }
  else if (e.key === 'Enter') e.preventDefault();
});

document.addEventListener('DOMContentLoaded', mula);
})();
