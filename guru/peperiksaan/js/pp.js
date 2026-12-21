/* Portal SMK Lajau: Peperiksaan
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Guru mengisi markah peperiksaan, guru kelas melihat keputusan dan mencetak slip, SU/PK/Pengetua melihat analisis.
 * Semua data disimpan di pelayan portal (Peperiksaan.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();
const LS = { get: k => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} } };

const S = { mula: null, tab: 'isi', pid: '', buka: null, ubah: {}, semuaT: '', semuaS: '', kep: null, kepKelas: '', kepSusun: 'nama', ulUbah: {}, an: null, anT: null, anS: '', anJejak: false, edit: null, gkUbah: {}, imp: null };
window.__pp = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'peperiksaan', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_tindakan' && aksi === 'mula' || j.kod === 'tiada_peperiksaan') throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Peperiksaan. Tampal Peperiksaan.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'kelas', 'keputusan', 'analisis', 'peringatan', 'pek'], dariPek: ['kelas', 'keputusan'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
  return t;
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
const BLN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
function tkh(s) { if (!s) return ''; const [y, m, d] = s.split('-').map(Number); return d + ' ' + BLN[m - 1] + ' ' + y; }
function masaLabel(iso) {
  if (!iso) return '';
  const [d, t] = iso.split('T');
  let [h, mi] = (t || '00:00').split(':').map(Number); const pg = h < 12 ? 'pagi' : (h < 14 ? 'tengah hari' : (h < 19 ? 'petang' : 'malam'));
  return tkh(d) + ', ' + (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + ' ' + pg;
}
const namaT = t => t ? 'Tingkatan ' + t : 'Lain-lain';
const skalaOf = t => S.mula.skala[t >= 4 ? 'atas' : 'rendah'];
function gredDari(v, skala) {
  const s = String(v ?? '').trim().toUpperCase().replace(',', '.');
  if (!s || s === 'TH') return null;
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s); for (const g of skala) if (n >= g.min) return g; return skala[skala.length - 1];
}
function semakNilai(v) {
  const s = String(v ?? '').trim().toUpperCase().replace(',', '.');
  if (!s || s === 'TH' || s === 'T/H') return null;
  if (/^\d{1,3}(\.\d{1,2})?$/.test(s)) return Number(s) <= 100 ? null : 'Markah mesti 0 hingga 100';
  return 'Taip markah 0 hingga 100 atau TH';
}
/** GP, bilangan calon, peratus lulus daripada bilangan gred */
function statistik(bil, skala) {
  let n = 0, mata = 0, lulus = 0;
  skala.forEach(g => { const c = bil[g.g] || 0; n += c; mata += c * g.m; if (g.l) lulus += c; });
  return { n, gp: n ? mata / n : null, lulus: n ? lulus * 100 / n : null };
}
const f2 = x => x == null ? '-' : x.toFixed(2);
const f1 = x => x == null ? '-' : (Math.round(x * 10) / 10) + '%';
const fP = x => x == null ? '-' : (Math.round(x * 10) / 10).toString();
const susunK = (a, b) => String(a).localeCompare(String(b), 'ms', { numeric: true });
const pp = () => S.mula.pp.find(p => p.id === S.pid) || null;
function statusTeks(p) {
  if (p.arkib) return '<span class="pill">Arkib</span>';
  if (p.status === 'buka') return `<span class="pill ok">Isian dibuka hingga ${esc(tkh(p.tutup))}</span>`;
  if (p.status === 'belum') return `<span class="pill amb">Isian dibuka ${esc(tkh(p.buka))}</span>`;
  return `<span class="pill">Isian ditutup ${esc(tkh(p.tutup))}</span>`;
}
function muatSkrip(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Tidak dapat memuat pustaka PDF.')); document.head.appendChild(s); }); }
async function sediaPdf() {
  if (!window.html2canvas) await muatSkrip(H2C_CDN);
  if (!(window.jspdf && window.jspdf.jsPDF)) await muatSkrip(JSPDF_CDN);
}
function muatTurun(nama, blob) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
function csvSel(v) { v = String(v ?? ''); return /[",;\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
function simpanCsv(nama, rows) { muatTurun(nama, new Blob(['\ufeff' + rows.map(r => r.map(csvSel).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' })); }
const failNama = s => s.replace(/[^\w\-]+/g, '_');
const normNama = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();

/* ---------- mula ---------- */
function bacaHash() {
  const o = {}; String(location.hash || '').replace(/^#/, '').split('&').forEach(x => { const [k, v] = x.split('='); if (k) o[k] = decodeURIComponent(v || ''); });
  return o;
}
async function mula() {
  if (!token) { keRuangGuru(); return; }
  $('#bTema').onclick = () => {
    const gelap = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const t = gelap ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('smklajau-tema', t); } catch (e) {}
  };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => pergiTab(b.dataset.tab));
  window.addEventListener('beforeunload', e => { if (adaUbah()) { e.preventDefault(); e.returnValue = ''; } });
  try {
    terima(await Pantas.mula('peperiksaan', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); lukis(); }));
    const h = bacaHash();
    if (h.p && S.mula.pp.some(p => p.id === h.p)) S.pid = h.p;
    if (h.t && !$(`[data-tab="${h.t}"]`).hidden) S.tab = h.t;
    if (h.k) S.kepKelas = h.k;
    $('#tabs').hidden = false;
    $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
    lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.mula = j;
  if (!j.pp.some(p => p.id === S.pid)) {
    const simpan = LS.get('pp-pid');
    const aktif = j.pp.filter(p => !p.arkib);
    S.pid = (j.pp.find(p => p.id === simpan) || aktif.find(p => p.status === 'buka') || aktif[0] || j.pp[0] || {}).id || '';
  }
  const gk = j.pp.some(p => p.guruKelas && p.guruKelas.length);
  $('[data-tab=keputusan]').hidden = !(gk || j.saya.semua);
  $('[data-tab=analisis]').hidden = !j.saya.semua;
  $('[data-tab=tetapan]').hidden = !j.saya.urus;
}
function adaUbah() { return Object.keys(S.ubah).length > 0 || Object.keys(S.ulUbah).length > 0 || Object.keys(S.gkUbah).length > 0 || !!S.imp || !!(S.edit && S.edit._ubah); }
function bolehTinggal() { return !adaUbah() || confirm('Ada perubahan yang belum disimpan. Tinggalkan tanpa menyimpan?'); }
function buangUbah() { S.ubah = {}; S.ulUbah = {}; S.gkUbah = {}; S.imp = null; if (S.edit) S.edit._ubah = false; }
function pergiTab(t) {
  if (t === S.tab && !S.buka) return;
  if (!bolehTinggal()) return;
  buangUbah(); S.buka = null; S.tab = t; S.edit = null;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  history.replaceState(null, '', location.pathname + location.search + (S.pid ? '#p=' + encodeURIComponent(S.pid) + (t !== 'isi' ? '&t=' + t : '') : ''));
  lukis(); window.scrollTo(0, 0);
}
function pilihPp(id) {
  if (!bolehTinggal()) { lukis(); return; }
  buangUbah(); S.pid = id; S.buka = null; S.kep = null; S.an = null; LS.set('pp-pid', id);
  history.replaceState(null, '', location.pathname + location.search + '#p=' + encodeURIComponent(id) + (S.tab !== 'isi' ? '&t=' + S.tab : ''));
  lukis();
}
function lukis() {
  const p = pp();
  $('#hNama').textContent = p ? p.nama + ' ' + p.tahun : '';
  if (S.tab === 'isi') { if (S.buka) lukisMarkah(); else $('#view').innerHTML = htmlIsi(); }
  else if (S.tab === 'keputusan') lukisKeputusan();
  else if (S.tab === 'analisis') lukisAnalisis();
  else if (S.tab === 'tetapan') lukisTetapan();
}
function pemilih(senarai) {
  const L = senarai || S.mula.pp;
  if (!L.length) return '';
  return `<div class="alat pilih-pp"><label class="f" for="pPilih" style="margin:0">Peperiksaan</label><select id="pPilih">${L.map(p => `<option value="${esc(p.id)}"${p.id === S.pid ? ' selected' : ''}>${esc(p.nama)} ${p.tahun}${p.arkib ? ' (arkib)' : ''}</option>`).join('')}</select>${pp() ? statusTeks(pp()) : ''}</div>`;
}

/* ---------- Isi markah ---------- */
function chip(x) { const kls = x.bil && x.isi >= x.bil ? 'penuh' : (x.isi ? 'sedikit' : ''); return `<span class="chip"><span class="${kls}">${x.isi}/${x.bil || 0} diisi</span></span>`; }
function kad(x) { return `<button class="kk" type="button" data-buka="${esc(x.kelas)}" data-s="${esc(x.subjek)}"><b>${esc(x.kelas)}</b><span class="m">${esc(x.subjek)} &middot; ${x.bil || 0} murid</span>${chip(x)}</button>`; }
function ikutT(L) {
  const g = {}; L.forEach(x => (g[x.t] = g[x.t] || []).push(x));
  return Object.keys(g).map(Number).sort((a, b) => (a || 99) - (b || 99)).map(t => `<div class="grp">${namaT(t)}</div><div class="kg">${g[t].sort((a, b) => susunK(a.kelas, b.kelas) || a.subjek.localeCompare(b.subjek)).map(kad).join('')}</div>`).join('');
}
function htmlIsi() {
  const j = S.mula, p = pp();
  let h = '<div class="masuk">';
  (j.amaran || []).forEach(a => { h += `<div class="msg amb">${esc(a)}</div>`; });
  if (!p) return h + `<h2>Peperiksaan</h2><div class="kosong">Belum ada peperiksaan. ${j.saya.urus ? 'Cipta peperiksaan dalam tab Tetapan.' : 'SU Peperiksaan akan mencipta peperiksaan dan membuka isian markah.'}</div></div>`;
  h += pemilih(j.pp.filter(x => !x.arkib || j.saya.semua));
  h += `<h2>Isi markah</h2><p class="sub">${esc(p.nama)} ${p.tahun} &middot; ${p.tingkatan.map(namaT).join(', ')}${p.hc ? ' &middot; markah disalin ke lajur ' + esc((j.hcKolum.find(c => c.id === p.hc) || {}).label || p.hc) + ' dalam Headcount' : ''}</p>`;
  if (p.status === 'belum') h += `<div class="msg amb">Isian markah dibuka pada ${esc(tkh(p.buka))}. Anda boleh melihat senarai kelas sekarang.</div>`;
  else if (p.status === 'tutup' && !j.saya.urus) h += `<div class="msg amb">Isian markah sudah ditutup pada ${esc(tkh(p.tutup))}. Hubungi SU Peperiksaan untuk pembetulan.</div>`;
  const T = p.tugas || [];
  const belum = T.filter(x => x.bil && x.isi < x.bil).length;
  if (T.length) h += `<div class="ringkas"><div><b>${T.length}</b><span>kelas/subjek anda</span></div><div><b>${T.length - belum}</b><span>sudah lengkap</span></div><div><b>${belum}</b><span>belum lengkap</span></div></div>` + ikutT(T);
  else h += '<div class="kosong">Tiada kelas anda dalam peperiksaan ini. Kelas diambil daripada senarai Headcount anda (jadual waktu dan kelas yang anda tambah). Jika kelas anda tiada, tambah dalam Headcount.</div>';
  if (p.semua) {
    const ts = [...new Set(p.semua.map(x => x.t))].sort((a, b) => a - b), ss = [...new Set(p.semua.map(x => x.subjek))].sort();
    const L = p.semua.filter(x => (S.semuaT === '' || String(x.t) === S.semuaT) && (!S.semuaS || x.subjek === S.semuaS));
    h += `<h2 style="margin-top:28px">Semua kelas</h2><p class="sub">${p.lengkap} daripada ${p.jumlah} kelas/subjek lengkap. ${j.saya.urus ? 'Sebagai SU Peperiksaan, anda boleh membuka dan membetulkan mana-mana kelas walaupun isian sudah ditutup.' : 'Anda boleh melihat semua kelas. Hanya guru subjek dan SU Peperiksaan boleh mengisi.'}</p>
     <div class="alat"><select id="sT"><option value="">Semua tingkatan</option>${ts.map(t => `<option value="${t}"${String(t) === S.semuaT ? ' selected' : ''}>${namaT(t)}</option>`).join('')}</select>
     <select id="sS"><option value="">Semua subjek</option>${ss.map(s => `<option${s === S.semuaS ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select><span class="pill">${L.length} kelas/subjek</span></div>`;
    h += L.length ? ikutT(L.slice(0, 400)) : '<div class="kosong">Tiada kelas dalam pilihan ini.</div>';
  }
  return h + '</div>';
}
async function bukaKelas(kelas, subjek) {
  S.ubah = {};
  $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan senarai murid...</div>';
  try { S.buka = await panggil('kelas', { pid: S.pid, kelas, subjek }); lukisMarkah(); window.scrollTo(0, 0); }
  catch (e) { S.buka = null; toast(e.message, 'no'); lukis(); }
}
function nilaiKini(i) { return i in S.ubah ? S.ubah[i] : String(S.buka.murid[i].v ?? ''); }
function lukisMarkah() {
  const d = S.buka, skala = skalaOf(d.t), p = d.pp;
  let h = `<div class="masuk"><div class="alat"><button class="btn s" type="button" data-x="kembali">&lsaquo; Senarai kelas</button></div>
   <h2>${esc(d.kelas)} &middot; ${esc(d.subjek)}</h2>
   <p class="sub">${esc(p.nama)} ${p.tahun} &middot; ${namaT(d.t)} &middot; gred ${d.skala === 'atas' ? 'SPM' : 'Tingkatan 1 hingga 3'} &middot; ${d.murid.length} murid${d.masa ? ' &middot; dikemas kini ' + esc(masaLabel(d.masa)) : ''}</p>`;
  if (!d.bolehUbah) h += `<div class="msg amb">${p.status === 'tutup' ? 'Isian markah sudah ditutup pada ' + esc(tkh(p.tutup)) + '. Lihat sahaja.' : p.status === 'belum' ? 'Isian markah dibuka pada ' + esc(tkh(p.buka)) + '. Lihat sahaja buat masa ini.' : 'Lihat sahaja. Hanya guru subjek kelas ini dan SU Peperiksaan boleh mengisi.'}</div>`;
  else if (p.status !== 'buka') h += `<div class="msg amb">Isian untuk guru ${p.status === 'tutup' ? 'sudah ditutup' : 'belum dibuka'}. Sebagai SU Peperiksaan, anda masih boleh membetulkan markah.</div>`;
  if (!d.murid.length) h += '<div class="msg no">Tiada murid dalam senarai kelas ini. Senarai murid diurus dalam Kehadiran Kelas.</div>';
  h += `<div class="alat">${d.bolehUbah ? '<button class="btn b" type="button" data-x="simpan" id="bSimpan" disabled>Simpan</button>' : ''}<button class="btn" type="button" data-x="csvKelas">Muat turun CSV</button></div>
   <p class="tolong">Taip markah 0 hingga 100, atau TH jika murid tidak hadir. Biarkan kosong jika murid tidak mengambil subjek ini. Tekan Enter untuk turun ke murid seterusnya. Anda juga boleh menyalin satu lajur markah dari Excel atau Google Sheets dan tampal pada murid pertama; jika lajur nama turut disalin, markah dipadankan mengikut nama.</p>
   <div class="tbw"><table class="markah"><thead><tr><th>#</th><th>Nama murid</th><th class="c">Markah</th><th class="c">Gred</th></tr></thead><tbody>`;
  d.murid.forEach((m, i) => {
    const v = nilaiKini(i), g = gredDari(v, skala);
    h += `<tr><td class="n">${i + 1}</td><td class="nm">${esc(m.nama)}${m.pindah ? ` <span class="pill amb" title="Dipindahkan selepas markah peperiksaan ini diisi. Markah kekal dalam kelas ini.">pindah ke ${esc(m.pindah)}</span>` : ''}</td><td class="c"><input value="${esc(v)}" data-i="${i}" inputmode="decimal" autocomplete="off" aria-label="Markah ${esc(m.nama)}"${d.bolehUbah ? '' : ' readonly tabindex="-1"'}></td><td class="c gr${g && !g.l ? ' gagal' : ''}" data-g="${i}">${g ? esc(g.g) : (v.toUpperCase() === 'TH' ? 'TH' : '')}</td></tr>`;
  });
  h += `</tbody><tfoot><tr><td></td><td colspan="3" id="stat"></td></tr></tfoot></table></div></div>`;
  $('#view').innerHTML = h;
  kemasStat();
}
function kemasStat() {
  const d = S.buka, skala = skalaOf(d.t), bil = {};
  let th = 0, jum = 0, n = 0;
  d.murid.forEach((m, i) => {
    const v = nilaiKini(i);
    if (v.toUpperCase() === 'TH') { th++; return; }
    const g = gredDari(v, skala); if (!g) return;
    bil[g.g] = (bil[g.g] || 0) + 1; jum += Number(v); n++;
  });
  const st = statistik(bil, skala), el = $('#stat');
  if (el) el.innerHTML = `Calon ${st.n}${th ? ' &middot; TH ' + th : ''} &middot; Purata ${n ? fP(jum / n) : '-'} &middot; GPMP ${f2(st.gp)} &middot; Lulus ${f1(st.lulus)} &middot; ${skala.map(g => bil[g.g] ? `${esc(g.g)}: ${bil[g.g]}` : '').filter(Boolean).join(', ') || 'tiada gred'}`;
  const b = $('#bSimpan');
  if (b) {
    const k = Object.keys(S.ubah).length, salah = $$('td.c input.salah').length;
    b.disabled = !k || !!salah;
    b.textContent = salah ? 'Betulkan ' + salah + ' nilai' : (k ? 'Simpan (' + k + ')' : 'Simpan');
  }
}
function tetapNilai(inp, v) {
  const d = S.buka, i = Number(inp.dataset.i);
  if (!d.bolehUbah) return;
  v = String(v ?? '').trim().toUpperCase().replace(',', '.');
  if (v === 'T/H') v = 'TH';
  inp.value = v;
  const asal = String(d.murid[i].v ?? '');
  if (v === asal.toUpperCase()) delete S.ubah[i]; else S.ubah[i] = v;
  const salah = semakNilai(v);
  inp.classList.toggle('salah', !!salah); inp.title = salah || '';
  inp.classList.toggle('ubah', i in S.ubah);
  const g = gredDari(v, skalaOf(d.t)), td = $(`[data-g="${i}"]`);
  if (td) { td.textContent = g ? g.g : (v === 'TH' ? 'TH' : ''); td.classList.toggle('gagal', !!(g && !g.l)); }
}
/** Tampal dari Excel: satu lajur markah, atau nama + markah (dipadankan mengikut nama). */
function tampal(inp, teks) {
  const d = S.buka, mula = Number(inp.dataset.i);
  const baris = String(teks).replace(/\r/g, '').split('\n'); while (baris.length && !baris[baris.length - 1].trim()) baris.pop();
  if (baris.length < 2 && baris[0] && baris[0].indexOf('\t') < 0) return false;
  const idx = {}; d.murid.forEach((m, i) => { idx[normNama(m.nama)] = i; });
  let n = 0, ikutNama = 0; const tiada = [];
  baris.forEach((b, k) => {
    const sel = b.split('\t').map(x => x.trim());
    const j = sel.findIndex(x => idx[normNama(x)] !== undefined && /[A-Za-z]/.test(x));
    let i, v;
    if (j >= 0) { i = idx[normNama(sel[j])]; v = sel.slice(j + 1).find(x => x !== '') || ''; ikutNama++; }
    else if (sel.length > 1 && sel.some(x => /[A-Za-z]{3,}/.test(x) && x.toUpperCase() !== 'TH')) { tiada.push(sel.find(x => /[A-Za-z]{3,}/.test(x))); return; }
    else { i = mula + k; v = sel.filter(x => x !== '').pop() || ''; }
    const el = $(`td.c input[data-i="${i}"]`); if (!el) return;
    tetapNilai(el, v); n++;
  });
  kemasStat();
  let m = n + ' markah ditampal' + (ikutNama ? ' (dipadankan mengikut nama)' : '') + '. Semak dan tekan Simpan.';
  if (tiada.length) m += ' ' + tiada.length + ' nama tidak dijumpai: ' + tiada.slice(0, 3).join(', ') + (tiada.length > 3 ? ', ...' : '') + '.';
  toast(m, tiada.length ? 'no' : '');
  return true;
}
async function simpanMarkah() {
  const d = S.buka, b = $('#bSimpan');
  const ubah = Object.keys(S.ubah).map(i => ({ murid: d.murid[Number(i)].nama, v: S.ubah[i] }));
  if (!ubah.length) return;
  sibuk(b, true);
  try {
    const r = await panggil('simpan', { pid: S.pid, kelas: d.kelas, subjek: d.subjek, ubah });
    Object.keys(S.ubah).forEach(i => { d.murid[Number(i)].v = S.ubah[i]; });
    S.ubah = {}; d.masa = r.masa || d.masa;
    toast(r.disimpan + ' markah disimpan untuk ' + d.kelas + ' ' + d.subjek + (r.hc ? '. Headcount turut dikemas kini.' : ''));
    lukisMarkah(); S.kep = null; S.an = null;
    panggil('mula').then(terima).catch(() => {});
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); kemasStat(); }
}
function csvKelas() {
  const d = S.buka, skala = skalaOf(d.t);
  const rows = [['Bil', 'Nama murid', 'Markah', 'Gred']];
  d.murid.forEach((m, i) => { const v = nilaiKini(i), g = gredDari(v, skala); rows.push([i + 1, m.nama, v, g ? g.g : (v === 'TH' ? 'TH' : '')]); });
  simpanCsv(failNama(d.pp.nama + '_' + d.pp.tahun + '_' + d.kelas + '_' + d.subjek) + '.csv', rows);
}

/* ---------- Keputusan kelas ---------- */
function kelasKeputusan(p) {
  if (S.mula.saya.semua) return (S.mula.kelasKK || []).filter(x => p.tingkatan.includes(x.t)).map(x => x.k).sort(susunK);
  return (p.guruKelas || []).slice();
}
async function lukisKeputusan(paksa) {
  const v = $('#view'), p = pp();
  if (!p) { v.innerHTML = '<div class="kosong">Belum ada peperiksaan.</div>'; return; }
  const senarai = S.mula.pp.filter(x => S.mula.saya.semua || (x.guruKelas && x.guruKelas.length));
  const K = kelasKeputusan(p);
  if (!K.length) { v.innerHTML = `<div class="masuk">${pemilih(senarai)}<h2>Keputusan kelas</h2><div class="kosong">Anda bukan guru kelas bagi mana-mana kelas dalam peperiksaan ini. Guru kelas diambil daripada jadual waktu; SU Peperiksaan boleh menukar dalam Tetapan.</div></div>`; return; }
  if (!K.includes(S.kepKelas)) S.kepKelas = K[0];
  if (!S.kep || paksa || S.kep.kelas !== S.kepKelas || S.kep.pp.id !== p.id) {
    v.innerHTML = '<div class="muat"><span class="spin"></span>Mengira keputusan...</div>';
    try { S.kep = await panggil('keputusan', { pid: p.id, kelas: S.kepKelas }); S.ulUbah = {}; }
    catch (e) { v.innerHTML = `<div class="masuk">${pemilih(senarai)}<div class="msg no">${esc(e.message)}</div></div>`; return; }
  }
  v.innerHTML = `<div class="masuk">${pemilih(senarai)}${htmlKeputusan(K)}</div>`;
  kemasUlasanBtn();
}
function susunMurid(L) {
  const a = L.slice();
  if (S.kepSusun === 'kdd') a.sort((x, y) => (x.kk ?? 1e9) - (y.kk ?? 1e9) || x.nama.localeCompare(y.nama));
  return a;
}
function ringkasKelas(k) {
  const skala = skalaOf(k.t), sub = {}, bilSemua = {};
  k.murid.forEach(m => Object.keys(m.n).forEach(s => {
    const o = sub[s] = sub[s] || { bil: {}, th: 0, jum: 0, n: 0 };
    const v = m.n[s]; if (v === 'TH') { o.th++; return; }
    const g = gredDari(v, skala); o.bil[g.g] = (o.bil[g.g] || 0) + 1; bilSemua[g.g] = (bilSemua[g.g] || 0) + 1; o.jum += Number(v); o.n++;
  }));
  const ada = k.murid.filter(m => m.gp != null);
  return { sub, gpk: statistik(bilSemua, skala).gp, calon: ada.length, lulusSemua: ada.filter(m => !m.gagal).length };
}
function htmlKeputusan(K) {
  const k = S.kep, p = k.pp, skala = skalaOf(k.t), R = ringkasKelas(k);
  let h = `<h2>Keputusan ${esc(k.kelas)}</h2><p class="sub">${esc(p.nama)} ${p.tahun} &middot; ${namaT(k.t)} &middot; guru kelas ${esc(k.guruKelas || 'belum ditetapkan')}. GP lebih rendah lebih baik. Kedudukan ikut GP, kemudian purata markah.</p>`;
  if (p.status !== 'tutup' && !p.arkib) h += `<div class="msg amb">Isian markah ${p.status === 'buka' ? 'masih dibuka hingga ' + esc(tkh(p.tutup)) : 'belum dibuka'}. Keputusan ini mungkin berubah.</div>`;
  h += `<div class="alat"><select id="kK">${K.map(x => `<option${x === k.kelas ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select>
    <select id="kSusun"><option value="nama"${S.kepSusun === 'nama' ? ' selected' : ''}>Susun ikut nama</option><option value="kdd"${S.kepSusun === 'kdd' ? ' selected' : ''}>Susun ikut kedudukan</option></select>
    ${k.bolehUlas ? '<button class="btn b" type="button" data-x="simpanUl" id="bUl" disabled>Simpan ulasan</button><button class="btn s" type="button" data-x="cadangUl">Cadangan ulasan untuk yang kosong</button>' : ''}
    <span class="sp"></span><button class="btn emas" type="button" data-x="slip">Slip keputusan (PDF)</button><button class="btn" type="button" data-x="csvKep">CSV</button></div>`;
  h += `<div class="ringkas"><div><b>${k.murid.length}</b><span>murid</span></div><div><b>${R.calon}</b><span>calon ada markah</span></div><div><b>${f2(R.gpk)}</b><span>GPK (gred purata kelas)</span></div><div><b>${R.lulusSemua}</b><span>lulus semua subjek</span></div></div>`;
  if (!k.subjek.length) return h + '<div class="kosong">Belum ada markah untuk kelas ini.</div>';
  h += `<div class="tbw"><table class="kep"><thead><tr><th>#</th><th>Nama murid</th>${k.subjek.map(s => `<th class="c sj" title="${esc(s)}">${esc(s)}</th>`).join('')}<th class="c">Bil.</th><th class="c">Jumlah</th><th class="c">Purata</th><th class="c">GP</th><th class="c">Kdd. kelas</th><th class="c">Kdd. ting.</th><th>Ulasan guru kelas</th><th></th></tr></thead><tbody>`;
  susunMurid(k.murid).forEach((m, i) => {
    const iAsal = k.murid.indexOf(m), ul = iAsal in S.ulUbah ? S.ulUbah[iAsal] : m.ulasan;
    h += `<tr><td class="n">${i + 1}</td><td class="nm">${esc(m.nama)}${m.pindah ? ` <span class="pill amb">pindah ke ${esc(m.pindah)}</span>` : ''}</td>${k.subjek.map(s => {
      const v = m.n[s]; if (v === undefined) return '<td class="c kos">-</td>';
      if (v === 'TH') return '<td class="c">TH</td>';
      const g = gredDari(v, skala);
      return `<td class="c${g && !g.l ? ' gagal' : ''}"><b>${esc(g ? g.g : '')}</b><span class="mk">${esc(v)}</span></td>`;
    }).join('')}<td class="c">${m.bil}</td><td class="c">${m.gp == null ? '-' : fP(m.jumlah)}</td><td class="c">${fP(m.purata)}</td><td class="c"><b>${f2(m.gp)}</b></td><td class="c">${m.kk ? m.kk + '/' + m.nk : '-'}</td><td class="c">${m.kt ? m.kt + '/' + m.nt : '-'}</td>
     <td class="ul">${k.bolehUlas ? `<textarea rows="2" maxlength="400" data-ul="${iAsal}" placeholder="Ulasan untuk slip">${esc(ul)}</textarea>` : `<span class="ulT">${esc(ul) || '<span class="lemah">-</span>'}</span>`}</td>
     <td><button class="btn s" type="button" data-x="slip1" data-i="${iAsal}">Slip</button></td></tr>`;
  });
  h += `</tbody><tfoot>${[['GPMP', s => f2(statistik(R.sub[s] ? R.sub[s].bil : {}, skala).gp)], ['% Lulus', s => f1(statistik(R.sub[s] ? R.sub[s].bil : {}, skala).lulus)], ['Purata', s => R.sub[s] && R.sub[s].n ? fP(R.sub[s].jum / R.sub[s].n) : '-']].map(([l, f]) => `<tr><td></td><td>${l}</td>${k.subjek.map(s => `<td class="c">${f(s)}</td>`).join('')}<td colspan="8"></td></tr>`).join('')}</tfoot></table></div>`;
  return h;
}
function kemasUlasanBtn() {
  const b = $('#bUl'); if (!b) return;
  const n = Object.keys(S.ulUbah).length; b.disabled = !n; b.textContent = n ? 'Simpan ulasan (' + n + ')' : 'Simpan ulasan';
}
function cadangan(m) {
  if (m.gp == null) return m.bil ? 'Tidak menduduki peperiksaan. Sila berjumpa guru kelas.' : '';
  const x = m.purata;
  if (m.gagal === 0 && x >= 80) return 'Cemerlang. Tahniah atas usaha yang ditunjukkan. Teruskan prestasi ini.';
  if (x >= 65) return 'Baik. Tingkatkan usaha dan ulang kaji secara konsisten untuk mencapai keputusan cemerlang.';
  if (x >= 50) return 'Memuaskan. Perlu lebih fokus di dalam kelas dan banyakkan latihan.';
  return 'Perlu usaha yang lebih gigih. Hadiri kelas tambahan dan dapatkan bimbingan guru mata pelajaran.';
}
async function simpanUlasan(b) {
  const k = S.kep, ulasan = Object.keys(S.ulUbah).map(i => ({ murid: k.murid[Number(i)].nama, teks: S.ulUbah[i] }));
  if (!ulasan.length) return;
  sibuk(b, true);
  try {
    const r = await panggil('ulasan', { pid: k.pp.id, kelas: k.kelas, ulasan });
    Object.keys(S.ulUbah).forEach(i => { k.murid[Number(i)].ulasan = S.ulUbah[i].trim(); });
    S.ulUbah = {}; toast(r.disimpan + ' ulasan disimpan'); lukisKeputusan();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function csvKeputusan() {
  const k = S.kep, skala = skalaOf(k.t);
  const rows = [['Bil', 'Nama murid'].concat(k.subjek.flatMap(s => [s + ' (markah)', s + ' (gred)']), ['Bil. subjek', 'Jumlah', 'Purata', 'GP', 'Kedudukan kelas', 'Kedudukan tingkatan', 'Ulasan'])];
  susunMurid(k.murid).forEach((m, i) => rows.push([i + 1, m.nama].concat(k.subjek.flatMap(s => { const v = m.n[s]; const g = gredDari(v, skala); return [v ?? '', g ? g.g : (v === 'TH' ? 'TH' : '')]; }), [m.bil, m.gp == null ? '' : m.jumlah, m.purata ?? '', m.gp ?? '', m.kk ? m.kk + '/' + m.nk : '', m.kt ? m.kt + '/' + m.nt : '', m.ulasan || ''])));
  simpanCsv(failNama('Keputusan_' + k.pp.nama + '_' + k.pp.tahun + '_' + k.kelas) + '.csv', rows);
}

/* ---------- Slip keputusan (PDF, satu muka surat setiap murid) ---------- */
function htmlSlip(m, k, logo) {
  const skala = skalaOf(k.t), p = k.pp;
  const sj = k.subjek.filter(s => m.n[s] !== undefined);
  const gkL = k.guruKelasL || (k.guruKelas ? [k.guruKelas] : []);
  return `<div class="slip">
   <div class="s-kep"><img src="${logo}" alt=""><div><div class="s-sek">${SEKOLAH}</div><div class="s-jud">SLIP KEPUTUSAN PEPERIKSAAN</div><div class="s-pp">${esc(p.nama)} ${p.tahun}</div></div></div>
   <table class="s-info"><tr><td>Nama</td><td><b>${esc(m.nama)}</b></td></tr><tr><td>Kelas</td><td>${esc(k.kelas)} (${namaT(k.t)})</td></tr></table>
   <table class="s-mp"><thead><tr><th style="width:44px">Bil</th><th>Mata pelajaran</th><th style="width:110px">Markah</th><th style="width:90px">Gred</th></tr></thead><tbody>
   ${sj.length ? sj.map((s, i) => { const v = m.n[s], g = gredDari(v, skala); return `<tr><td>${i + 1}</td><td class="l">${esc(s)}</td><td>${v === 'TH' ? 'TH' : esc(v)}</td><td><b>${v === 'TH' ? 'TH' : esc(g ? g.g : '')}</b></td></tr>`; }).join('') : '<tr><td colspan="4">Tiada markah</td></tr>'}
   </tbody></table>
   <div class="s-rg">
    <div><span>Bilangan subjek</span><b>${m.bil}</b></div>
    <div><span>Jumlah markah</span><b>${m.gp == null ? '-' : fP(m.jumlah)}</b></div>
    <div><span>Purata</span><b>${fP(m.purata)}</b></div>
    <div><span>Gred purata (GP)</span><b>${f2(m.gp)}</b></div>
    <div><span>Kedudukan dalam kelas</span><b>${m.kk ? m.kk + ' / ' + m.nk : '-'}</b></div>
    <div><span>Kedudukan dalam tingkatan</span><b>${m.kt ? m.kt + ' / ' + m.nt : '-'}</b></div>
   </div>
   ${m.ringkas ? `<div class="s-gr">Pencapaian gred: <b>${esc(m.ringkas)}</b>${m.th ? ' &middot; tidak hadir ' + m.th + ' subjek' : ''}</div>` : ''}
   <div class="s-ul"><div class="s-ulh">Ulasan guru kelas</div><div class="s-ult">${esc(m.ulasan || '')}</div></div>
   <div class="s-tt${gkL.length > 1 ? ' t4' : ''}">
    ${(gkL.length ? gkL : ['']).map((n, i) => `<div><div class="s-gs"></div><b>${esc(n)}</b><span>Guru Kelas${gkL.length > 1 ? ' ' + (i + 1) : ''}</span></div>`).join('')}
    <div><div class="s-gs"></div><b>${esc(k.pengetua || '')}</b><span>Pengetua</span></div>
    <div><div class="s-gs"></div><b>&nbsp;</b><span>Tandatangan ibu bapa / penjaga</span></div>
   </div>
   <div class="s-kaki">Gred: ${skala.map(g => `${esc(g.g)} (${g.min}${g === skala[0] ? '-100' : '+'})`).join(', ')}. TH: tidak hadir. Slip ini dijana melalui Portal SMK Lajau.</div>
  </div>`;
}
async function logoData() {
  return new Promise(res => {
    const t = setTimeout(() => res(''), 4000), x = new Image(); x.crossOrigin = 'anonymous';
    x.onload = () => { try { const c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); res(c.toDataURL('image/png')); } catch (e) { res(''); } clearTimeout(t); };
    x.onerror = () => { clearTimeout(t); res(''); };
    x.src = LOGO;
  });
}
let pdfSibuk = false;
async function slipPdf(btn, hanya) {
  if (pdfSibuk) return;
  const k = S.kep;
  const L = hanya != null ? [k.murid[hanya]] : susunMurid(k.murid);
  if (Object.keys(S.ulUbah).length && !confirm('Ada ulasan yang belum disimpan. Slip akan menggunakan ulasan yang sudah disimpan sahaja. Teruskan?')) return;
  pdfSibuk = true; sibuk(btn, true);
  const t0 = toast('Menyediakan slip, sila tunggu...');
  const root = $('#pdfStage');
  try {
    await sediaPdf();
    const logo = await logoData();
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    root.className = 'on slipM';
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < L.length; i++) {
      root.innerHTML = htmlSlip(L[i], k, logo || LOGO);
      if (!logo) root.querySelectorAll('img').forEach(im => im.remove());
      if (t0) t0.textContent = 'Menjana slip ' + (i + 1) + ' / ' + L.length + '...';
      await new Promise(r => setTimeout(r, 20));
      const cv = await window.html2canvas(root.firstElementChild, { scale: 2, width: 794, height: 1123, windowWidth: 794, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
      if (i > 0) pdf.addPage('a4');
      pdf.addImage(cv.toDataURL('image/jpeg', 0.88), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
      cv.width = cv.height = 0;
    }
    const nama = failNama('Slip_' + k.pp.nama + '_' + k.pp.tahun + '_' + k.kelas + (hanya != null ? '_' + L[0].nama : '')) + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama + ' (' + L.length + ' muka surat)');
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { if (t0) t0.remove(); root.className = ''; root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}

/* ---------- Analisis ---------- */
async function lukisAnalisis(paksa) {
  const v = $('#view'), p = pp();
  if (!p) { v.innerHTML = '<div class="kosong">Belum ada peperiksaan.</div>'; return; }
  if (!S.an || paksa || S.an.pp.id !== p.id) {
    v.innerHTML = '<div class="muat"><span class="spin"></span>Mengira analisis...</div>';
    try { S.an = await panggil('analisis', { pid: p.id }); } catch (e) { v.innerHTML = `<div class="masuk">${pemilih()}<div class="msg no">${esc(e.message)}</div></div>`; return; }
  }
  const A = S.an;
  if (S.anT == null || !A.pp.tingkatan.includes(S.anT)) S.anT = A.pp.tingkatan[0];
  v.innerHTML = `<div class="masuk an">${pemilih()}${htmlAnalisis(false)}</div>`;
}
/** Gabung bilangan gred sel analisis mengikut kunci */
function gabungAn(tapis, kunciFn) {
  const out = {};
  S.an.sel.forEach(s => {
    if (!tapis(s)) return;
    const k = kunciFn(s), o = out[k] = out[k] || { bil: {}, th: 0, jum: 0, n: 0 };
    Object.keys(s[2]).forEach(g => { o.bil[g] = (o.bil[g] || 0) + s[2][g]; });
    o.th += s[3]; o.jum += s[4]; o.n += s[5];
  });
  return out;
}
function htmlAnalisis(pdf) {
  const A = S.an, T = S.anT, skA = t => A.skala[t >= 4 ? 'atas' : 'rendah'], skala = skA(T), p = A.pp;
  const kad = pdf ? '' : 'kad';
  let h = '';
  if (!pdf) {
    h += `<h2>Analisis ${esc(p.nama)} ${p.tahun}</h2><p class="sub">GP lebih rendah lebih baik. GPMP: gred purata mata pelajaran. GPK: gred purata kelas. GPS: gred purata sekolah.</p>
     <div class="alat"><select id="anT">${p.tingkatan.map(t => `<option value="${t}"${t === T ? ' selected' : ''}>${namaT(t)}</option>`).join('')}</select>
     <button class="btn emas" type="button" data-x="pdfAn">Muat turun PDF</button><button class="btn" type="button" data-x="csvAn">CSV</button><button class="btn" type="button" data-x="muatAn">Kira semula</button></div>`;
  }
  // 1. GPS mengikut tingkatan dan sekolah
  const gT = gabungAn(() => true, s => A.kelasT[s[0]]);
  const peringkat = [['Menengah rendah', t => t <= 3], ['Menengah atas', t => t >= 4]].map(([n, f]) => {
    const ts = p.tingkatan.filter(f); if (!ts.length) return null;
    const bil = {}; let th = 0; ts.forEach(t => { const x = gT[t]; if (!x) return; th += x.th; Object.keys(x.bil).forEach(g => { bil[g] = (bil[g] || 0) + x.bil[g]; }); });
    return { n, st: statistik(bil, skA(ts[0])), th };
  }).filter(Boolean);
  h += `<div class="${kad}"><h3>GPS mengikut tingkatan</h3><table class="blk"><thead><tr><th>Tingkatan</th><th>Calon</th><th>Penyertaan subjek</th><th>GPS</th><th>% Lulus</th></tr></thead><tbody>${p.tingkatan.map(t => {
    const x = gT[t], st = x ? statistik(x.bil, skA(t)) : { n: 0, gp: null, lulus: null };
    return `<tr><td>${namaT(t)}</td><td>${A.calonT[t] || 0}</td><td>${st.n}</td><td><b>${f2(st.gp)}</b></td><td>${f1(st.lulus)}</td></tr>`;
  }).join('')}${peringkat.map(x => `<tr><td><b>GPS ${esc(x.n)}</b></td><td></td><td><b>${x.st.n}</b></td><td><b>${f2(x.st.gp)}</b></td><td><b>${f1(x.st.lulus)}</b></td></tr>`).join('')}</tbody></table>${pdf ? '' : '<p class="nota">GPS menengah rendah (gred A hingga F) dan menengah atas (gred SPM) dikira berasingan kerana julat gred berbeza.</p>'}</div>`;
  // 2. GPMP mengikut subjek
  const gS = gabungAn(s => A.kelasT[s[0]] === T, s => s[1]);
  const subjek = Object.keys(gS).sort();
  h += `<div class="${kad}"><h3>GPMP dan taburan gred, ${namaT(T)}</h3>${pdf ? '' : '<div class="tbw" style="border:0">'}<table class="blk"><thead><tr><th>Subjek</th><th>Calon</th>${skala.map(g => `<th>${esc(g.g)}</th>`).join('')}<th>TH</th><th>Purata</th><th>% Lulus</th><th>GPMP</th></tr></thead><tbody>${subjek.map(s => {
    const x = gS[s], st = statistik(x.bil, skala);
    return `<tr><td>${esc(s)}</td><td>${st.n}</td>${skala.map(g => `<td>${x.bil[g.g] || 0}</td>`).join('')}<td>${x.th}</td><td>${x.n ? fP(x.jum / x.n) : '-'}</td><td>${f1(st.lulus)}</td><td><b>${f2(st.gp)}</b></td></tr>`;
  }).join('') || `<tr><td colspan="${skala.length + 6}">Belum ada markah.</td></tr>`}</tbody></table>${pdf ? '' : '</div>'}</div>`;
  // 3. GPK mengikut kelas
  const gK = gabungAn(s => A.kelasT[s[0]] === T, s => s[0]);
  const kelasL = Object.keys(A.bilMurid).filter(k => A.kelasT[k] === T).sort(susunK);
  h += `<div class="${kad}"><h3>GPK mengikut kelas, ${namaT(T)}</h3><table class="blk"><thead><tr><th>Kelas</th><th>Murid</th><th>Penyertaan subjek</th><th>TH</th><th>% Lulus</th><th>GPK</th></tr></thead><tbody>${kelasL.map(k => {
    const x = gK[k] || { bil: {}, th: 0 }, st = statistik(x.bil, skala);
    return `<tr><td>${esc(k)}</td><td>${A.bilMurid[k]}</td><td>${st.n}</td><td>${x.th}</td><td>${f1(st.lulus)}</td><td><b>${f2(st.gp)}</b></td></tr>`;
  }).join('')}</tbody></table></div>`;
  // 4. Subjek mengikut kelas
  const gSK = gabungAn(s => A.kelasT[s[0]] === T, s => s[1] + '|' + s[0]);
  const senaraiS = pdf ? subjek : [subjek.includes(S.anS) ? S.anS : subjek[0]];
  senaraiS.forEach(sj => {
    if (!sj) return;
    const kl = Object.keys(gSK).filter(k => k.startsWith(sj + '|')).map(k => k.slice(sj.length + 1)).sort(susunK);
    h += `<div class="${kad}"><h3>${esc(sj)}: mengikut kelas</h3>${pdf ? '' : `<div class="alat"><select id="anS">${subjek.map(s => `<option${s === sj ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div>`}
     <table class="blk"><thead><tr><th>Kelas</th><th>Calon</th>${skala.map(g => `<th>${esc(g.g)}</th>`).join('')}<th>TH</th><th>Purata</th><th>% Lulus</th><th>GPMP</th></tr></thead><tbody>${kl.map(k => {
      const x = gSK[sj + '|' + k], st = statistik(x.bil, skala);
      return `<tr><td>${esc(k)}</td><td>${st.n}</td>${skala.map(g => `<td>${x.bil[g.g] || 0}</td>`).join('')}<td>${x.th}</td><td>${x.n ? fP(x.jum / x.n) : '-'}</td><td>${f1(st.lulus)}</td><td><b>${f2(st.gp)}</b></td></tr>`;
    }).join('')}</tbody></table></div>`;
  });
  // 5. Murid terbaik
  const tb = A.terbaik[T] || [];
  h += `<div class="${kad}"><h3>Murid terbaik, ${namaT(T)}</h3>${tb.length ? `<table class="blk"><thead><tr><th>Kedudukan</th><th>Nama</th><th>Kelas</th><th>Bil. subjek</th><th>Gred</th><th>Purata</th><th>GP</th></tr></thead><tbody>${tb.map(m => `<tr><td>${m.kt}</td><td>${esc(m.nama)}</td><td>${esc(m.kelas)}</td><td>${m.bil}</td><td>${esc(m.ringkas)}</td><td>${fP(m.purata)}</td><td><b>${f2(m.gp)}</b></td></tr>`).join('')}</tbody></table>` : '<p class="nota">Belum ada markah.</p>'}</div>`;
  // 6. Jejak markah
  const J = A.jejak.filter(x => x.t === T), belum = J.filter(x => x.bil && x.isi < x.bil);
  const tunjuk = pdf ? belum : (S.anJejak ? J : belum);
  h += `<div class="${kad}"><h3>Status isian markah, ${namaT(T)}: ${J.length - belum.length} daripada ${J.length} lengkap</h3>${pdf ? '' : `<div class="alat"><label class="cb"><input type="checkbox" id="anJejak"${S.anJejak ? ' checked' : ''}> Tunjuk yang sudah lengkap juga</label></div>`}
   ${tunjuk.length ? `<table class="blk"><thead><tr><th>Kelas</th><th>Subjek</th><th>Guru</th><th>Diisi</th></tr></thead><tbody>${tunjuk.map(x => `<tr class="${x.isi >= x.bil ? '' : 'belum'}"><td>${esc(x.kelas)}</td><td>${esc(x.subjek)}</td><td>${esc(x.guru.join(', ') || '-')}</td><td>${x.isi}/${x.bil}</td></tr>`).join('')}</tbody></table>` : '<p class="nota">Semua kelas/subjek sudah lengkap.</p>'}</div>`;
  return h;
}
function csvAnalisis() {
  const A = S.an, rows = [['Tingkatan', 'Kelas', 'Subjek', 'Calon', 'TH', 'Purata markah', '% Lulus', 'GPMP', 'Taburan gred']];
  A.sel.slice().sort((a, b) => (A.kelasT[a[0]] - A.kelasT[b[0]]) || a[1].localeCompare(b[1]) || susunK(a[0], b[0])).forEach(s => {
    const sk = A.skala[A.kelasT[s[0]] >= 4 ? 'atas' : 'rendah'], st = statistik(s[2], sk);
    rows.push([A.kelasT[s[0]], s[0], s[1], st.n, s[3], s[5] ? (Math.round(s[4] / s[5] * 10) / 10) : '', st.lulus == null ? '' : Math.round(st.lulus * 10) / 10, st.gp == null ? '' : st.gp.toFixed(2), sk.filter(g => s[2][g.g]).map(g => g.g + ':' + s[2][g.g]).join(' ')]);
  });
  simpanCsv(failNama('Analisis_' + A.pp.nama + '_' + A.pp.tahun) + '.csv', rows);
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
async function pdfAnalisis(btn) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = 718, H = 1030, MM = 190 / W, A = S.an, T = S.anT;
  const tarikh = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10);
  try {
    await sediaPdf();
    const logo = await logoData();
    const tmp = document.createElement('div'); tmp.innerHTML = htmlAnalisis(true);
    let body = `<div class="ph">${logo ? `<img src="${logo}" alt="">` : ''}<div><h1>Analisis ${esc(A.pp.nama)} ${A.pp.tahun}: ${esc(namaT(T))}</h1><p class="sb">${SEKOLAH} &middot; dijana ${esc(tkh(tarikh))}</p></div></div>`;
    tmp.querySelectorAll(':scope > div').forEach(d => { const h3 = d.querySelector('h3'); body += '<h2>' + (h3 ? h3.innerHTML : '') + '</h2>'; d.querySelectorAll('table').forEach(t => { body += t.outerHTML; }); d.querySelectorAll('p.nota').forEach(n => { body += n.outerHTML; }); });
    root.innerHTML = body; root.className = 'on';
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
      pdf.text(SEKOLAH + '  |  Analisis ' + A.pp.nama + ' ' + A.pp.tahun + ' ' + namaT(T), 10, 290);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, 200, 290, { align: 'right' });
      cv.width = cv.height = 0;
    }
    const nama = failNama('Analisis_' + A.pp.nama + '_' + A.pp.tahun + '_' + namaT(T)) + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama + ' (' + pages.length + ' muka surat)');
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.className = ''; root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}

/* ---------- Tetapan (SU Peperiksaan) ---------- */
function ppBaru() {
  const j = S.mula, ts = [...new Set((j.kelasKK || []).map(x => x.t).filter(Boolean))].sort();
  return { id: '', nama: '', tahun: j.tahunHc, tingkatan: ts, abai: [], buka: j.hari, tutup: j.hari, hc: '', arkib: false, _ubah: false };
}
function lukisTetapan() {
  const j = S.mula, U = j.urusData;
  if (!j.saya.urus) { $('#view').innerHTML = '<div class="msg no">Hanya SU Peperiksaan boleh membuka tetapan.</div>'; return; }
  let h = '<div class="masuk tet">';
  if (S.edit) h += htmlBorangPp();
  else {
    h += `<h2>Tetapan peperiksaan</h2><p class="sub">SU Peperiksaan ialah guru yang suis Urus headcount dihidupkan dalam Senarai guru (Pangkalan data).</p>
     <div class="alat"><button class="btn b" type="button" data-x="ppBaru">+ Peperiksaan baharu</button></div>`;
    h += j.pp.length ? `<div class="tbw"><table><thead><tr><th>Peperiksaan</th><th>Tingkatan</th><th>Isian markah</th><th>Headcount</th><th>Lengkap</th><th></th></tr></thead><tbody>${j.pp.map(p => `<tr><td><b>${esc(p.nama)}</b> ${p.tahun}${p.arkib ? ' <span class="pill">arkib</span>' : ''}</td><td>${p.tingkatan.join(', ')}</td><td>${esc(tkh(p.buka))} hingga ${esc(tkh(p.tutup))}<br>${statusTeks(p)}</td><td>${p.hc ? esc((j.hcKolum.find(c => c.id === p.hc) || {}).label || p.hc) : '-'}</td><td>${p.lengkap ?? 0}/${p.jumlah ?? 0}</td><td><button class="btn s" type="button" data-x="ppEdit" data-id="${esc(p.id)}">Ubah</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="kosong">Belum ada peperiksaan. Tekan Peperiksaan baharu untuk bermula.</div>';
    // guru kelas
    h += htmlGuruKelas(j, U);
  }
  $('#view').innerHTML = h + '</div>';
}
function gkNilai(x) {
  if (x.kelas in S.gkUbah) return S.gkUbah[x.kelas];
  return x.sumber === 'tetapan' ? [x.e || '-', x.e2 || ''] : ['', ''];
}
/** Amaran apabila kelas "ikut jadual waktu" tetapi jadual tidak memberi guru kelas. */
function amaranJadual(U) {
  const ikut = U.guruKelas.filter(x => x.t && x.sumber !== 'tetapan');
  if (!ikut.length) return '';
  const dapat = ikut.filter(x => x.sumber === 'jadual' && x.e).length;
  if (dapat === ikut.length) return '';
  if (!U.guruKelas.some(x => x.sumber === 'jadual')) return `<div class="msg amb">Jadual waktu dalam Jadual Relief belum ada guru kelas, jadi ${ikut.length} kelas yang "ikut jadual waktu" tiada guru kelas. Muat naik semula fail jadual (PDF jadual kelas dan Excel) dalam Jadual Relief, atau pilih guru kelas di bawah.</div>`;
  return `<div class="msg amb">${ikut.length - dapat} daripada ${ikut.length} kelas yang "ikut jadual waktu" belum ada guru kelas yang sepadan dengan akaun portal. Pilih guru kelas bagi kelas itu di bawah.</div>`;
}
function htmlGuruKelas(j, U) {
  const pilihan = U.guru, opsi = (nilai) => pilihan.map(g => `<option value="${esc(g.e)}"${g.e === nilai ? ' selected' : ''}>${esc(g.n)}</option>`).join('');
  let h = `<div class="kad" style="margin-top:22px"><h3>Guru kelas ${j.tahunHc}</h3><p class="sub" style="margin-bottom:10px">Guru kelas 1 dan guru kelas 2 sama-sama boleh melihat keputusan kelas, menulis ulasan dan mencetak slip. Lalai diambil daripada lajur guru kelas dalam jadual waktu aSc. Tukar di sini, atau import senarai HEM di bawah.</p>
     ${amaranJadual(U)}<div class="tbw"><table><thead><tr><th>Kelas</th><th>Guru kelas 1</th><th>Guru kelas 2</th><th>Sumber</th></tr></thead><tbody>${U.guruKelas.filter(x => x.t).sort((a, b) => susunK(a.kelas, b.kelas)).map(x => {
      const v = gkNilai(x), mati = !v[0] || v[0] === '-';
      return `<tr><td><b>${esc(x.kelas)}</b></td><td><select data-gk="${esc(x.kelas)}" data-gi="0"><option value="">Ikut jadual waktu${x.sumber === 'jadual' ? ' (' + esc(x.n || x.asc || 'tiada padanan') + ')' : ''}</option>${opsi(v[0])}<option value="-"${v[0] === '-' ? ' selected' : ''}>Tiada guru kelas</option></select></td><td><select data-gk="${esc(x.kelas)}" data-gi="1"${mati ? ' disabled' : ''}><option value="">Tiada</option>${opsi(v[1])}</select></td><td>${x.sumber === 'tetapan' ? '<span class="pill amb">ditetapkan</span>' : x.sumber === 'jadual' ? (x.e ? '<span class="pill ok">jadual</span>' : `<span class="pill">jadual: ${esc(x.asc)} tiada akaun</span>`) : '<span class="pill">tiada</span>'}</td></tr>`;
    }).join('')}</tbody></table></div>
     <div class="alat" style="margin-top:12px"><button class="btn b" type="button" data-x="simpanGk" id="bGk"${Object.keys(S.gkUbah).length ? '' : ' disabled'}>Simpan guru kelas</button></div></div>`;
  h += S.imp ? htmlImpSemak(U) : htmlImpBorang(j);
  const lain = U.gkLain || [];
  if (lain.length) {
    const th = [...new Set(lain.map(x => x.tahun))];
    h += th.map(t => `<div class="kad"><h3>Guru kelas ${t} (sudah disimpan)</h3><p class="sub" style="margin-bottom:10px">Digunakan apabila tahun headcount ditukar kepada ${t} dan untuk peperiksaan tahun ${t}. Import sekali lagi untuk menukar.</p><div class="tbw"><table><thead><tr><th>Kelas</th><th>Guru kelas 1</th><th>Guru kelas 2</th></tr></thead><tbody>${lain.filter(x => x.tahun === t).map(x => `<tr><td><b>${esc(x.kelas)}</b></td><td>${esc(x.n || '-')}</td><td>${esc(x.n2 || '-')}</td></tr>`).join('')}</tbody></table></div></div>`).join('');
  }
  return h;
}
function tahunImpLalai(j) { const b = Number(String(j.hari || '').slice(5, 7)); return b >= 10 ? j.tahunHc + 1 : j.tahunHc; }
function htmlImpBorang(j) {
  return `<div class="kad imp"><h3>Import guru kelas daripada senarai HEM</h3><p class="sub" style="margin-bottom:10px">Salin lajur KELAS, GURU KELAS 1 dan GURU KELAS 2 daripada Google Sheets, kemudian tampal di sini. Nama guru dipadankan dengan akaun portal dan kod kelas dengan nama kelas. Anda semak dahulu sebelum simpan.</p>
   <div class="alat"><label>Tahun <input id="gkTahun" type="number" min="2020" max="2100" value="${tahunImpLalai(j)}" style="width:90px"></label></div>
   <textarea id="gkTeks" rows="7" placeholder="1A&#9;NAMA GURU KELAS 1&#9;NAMA GURU KELAS 2" style="width:100%;margin-top:8px;padding:8px 10px;border:1px solid var(--garis);border-radius:10px;background:var(--kad2);font:13px/1.4 monospace;color:inherit"></textarea>
   <div class="alat" style="margin-top:10px"><button class="btn b" type="button" data-x="padanGk">Padankan</button></div></div>`;
}
/* ---- padanan nama (sama seperti hcToken_/hcPadanNama_ di pelayan) ---- */
const GELARAN = /^\s*(CIKGU|CG\.?|PN\.?|EN\.?|PUAN|ENCIK|CIK|DR\.?|USTAZ|USTAZAH|USTAZAH\.?|UST\.?|TUAN|HJ\.?|HAJI|HJH\.?|HAJAH|MR\.?|MRS\.?|MS\.?|MISS|MDM\.?|MADAM)\s+/;
function tokenNama(s) {
  let t = String(s || '').toUpperCase(), lama;
  do { lama = t; t = t.replace(GELARAN, ''); } while (t !== lama);
  return t.replace(/[^A-Z0-9@\s]/g, ' ').split(/\s+/).filter(w => w && !['BIN', 'BINTI', 'BT', 'B', 'AL', 'AP', 'A', 'L', 'P', 'ANAK', 'AK'].includes(w));
}
function padanNama(nama, guru) {
  const a = tokenNama(nama);
  if (!a.length) return '';
  const sama = guru.filter(g => tokenNama(g.n).join(' ') === a.join(' '));
  if (sama.length === 1) return sama[0].e;
  const subset = (x, y) => x.length >= 2 && x.every(w => y.includes(w));
  const c = guru.filter(g => { const b = tokenNama(g.n); return subset(a, b) || subset(b, a); });
  return c.length === 1 ? c[0].e : '';
}
const normK = s => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
function padanKelas(kod, kelas) {
  const n = normK(kod);
  if (!n) return '';
  const sama = kelas.filter(k => normK(k) === n);
  if (sama.length === 1) return sama[0];
  // 4/5 SAINS, 4S, 5S ialah kelas yang sama dengan 4/5 AMANAH
  const sains = n.match(/^([45])(SAINS?|S)$/);
  const m = sains ? [n, sains[1], 'A'] : n.match(/^([1-6])([A-Z])/);
  if (!m) return '';
  const c = kelas.filter(k => { const x = normK(k).match(/^(?:T|TING(?:KATAN)?)?([1-6])([A-Z])/); return x && x[1] === m[1] && x[2] === m[2]; });
  return c.length === 1 ? c[0] : '';
}
function bacaTampal(teks) {
  const out = [];
  String(teks || '').replace(/\r/g, '').split('\n').forEach(baris => {
    if (!baris.trim()) return;
    const c = (baris.includes('\t') ? baris.split('\t') : baris.split(',')).map(x => x.replace(/\s+/g, ' ').trim());
    const kod = c[0] || '';
    if (!kod || /^(BIL|NO\.?|KELAS)$/i.test(kod) || /GURU\s*KELAS/i.test(kod)) return;
    let g1 = c[1] || '', g2 = c[2] || '';
    if (g2 && tokenNama(g2).join(' ') === tokenNama(g1).join(' ')) g2 = '';
    if (!g1 && g2) { g1 = g2; g2 = ''; }
    out.push({ kod: kod.slice(0, 30), g1: g1.slice(0, 80), g2: g2.slice(0, 80) });
  });
  return out.slice(0, 150);
}
function mulaImport(j, U) {
  const tahun = Number($('#gkTahun').value), L = bacaTampal($('#gkTeks').value);
  if (!(tahun >= 2020 && tahun <= 2100)) { toast('Tahun tidak sah.', 'no'); return; }
  if (!L.length) { toast('Tiada baris untuk dipadankan. Tampal lajur KELAS dan nama guru kelas.', 'no'); return; }
  const kelas = U.guruKelas.map(x => x.kelas);
  S.imp = { tahun, baris: L.map(r => {
    const k = padanKelas(r.kod, kelas);
    return { kod: r.kod, g1: r.g1, g2: r.g2, kelas: k ? k : '=' , e1: padanNama(r.g1, U.guru), e2: padanNama(r.g2, U.guru) };
  }) };
  lukisTetapan();
}
function htmlImpSemak(U) {
  const I = S.imp, kelas = U.guruKelas.map(x => x.kelas).sort(susunK);
  const tGuru = I.baris.reduce((n, r) => n + (r.g1 && !r.e1 ? 1 : 0) + (r.g2 && !r.e2 ? 1 : 0), 0);
  const opsi = (nilai) => U.guru.map(g => `<option value="${esc(g.e)}"${g.e === nilai ? ' selected' : ''}>${esc(g.n)}</option>`).join('');
  return `<div class="kad imp"><h3>Semak import guru kelas ${I.tahun}</h3><p class="sub" style="margin-bottom:10px">${I.baris.length} baris. ${tGuru ? tGuru + ' nama guru tiada padanan akaun portal (pilih sendiri atau biarkan Tiada).' : 'Semua nama guru dipadankan.'} Kelas yang tiada dalam senarai murid sekarang disimpan dengan kod HEM; tukar jika nama kelas berbeza.</p>
   <div class="tbw"><table><thead><tr><th>Senarai HEM</th><th>Kelas portal</th><th>Guru kelas 1</th><th>Guru kelas 2</th></tr></thead><tbody>${I.baris.map((r, i) => `<tr${r.kelas === '' ? ' class="belum"' : ''}><td><b>${esc(r.kod)}</b></td>
     <td><select data-imp="${i}" data-f="kelas"><option value="="${r.kelas === '=' ? ' selected' : ''}>Simpan sebagai ${esc(r.kod)}</option>${kelas.map(k => `<option${k === r.kelas ? ' selected' : ''}>${esc(k)}</option>`).join('')}<option value=""${r.kelas === '' ? ' selected' : ''}>Langkau baris ini</option></select></td>
     <td><div class="hem">${esc(r.g1 || '-')}${r.g1 && !r.e1 ? ' <span class="pill amb">tiada padanan</span>' : ''}</div><select data-imp="${i}" data-f="e1"><option value="">Tiada</option>${opsi(r.e1)}</select></td>
     <td><div class="hem">${esc(r.g2 || '-')}${r.g2 && !r.e2 ? ' <span class="pill amb">tiada padanan</span>' : ''}</div><select data-imp="${i}" data-f="e2"><option value="">Tiada</option>${opsi(r.e2)}</select></td></tr>`).join('')}</tbody></table></div>
   <div class="alat" style="margin-top:12px"><button class="btn b" type="button" data-x="simpanImp">Simpan guru kelas ${I.tahun}</button><button class="btn" type="button" data-x="batalImp">Batal</button></div></div>`;
}
function htmlBorangPp() {
  const j = S.mula, E = S.edit, U = j.urusData;
  const tsAda = [...new Set((j.kelasKK || []).map(x => x.t).filter(Boolean))].sort();
  const subjek = {};
  E.tingkatan.forEach(t => (U.subjekT[t] || []).forEach(s => { (subjek[s] = subjek[s] || []).push(t); }));
  E.abai.forEach(s => { if (!subjek[s]) subjek[s] = []; });
  const sNama = Object.keys(subjek).sort();
  const asal = E.id ? j.pp.find(p => p.id === E.id) : null;
  return `<h2>${E.id ? 'Ubah ' + esc(asal ? asal.nama : '') : 'Peperiksaan baharu'}</h2><p class="sub">Isian markah dibuka kepada guru dari tarikh buka hingga tarikh tutup. Selepas itu hanya SU Peperiksaan boleh membetulkan.</p>
   <div class="kad"><div class="baris">
    <div style="flex:1;min-width:220px"><label class="f" for="eNama">Nama peperiksaan</label><input id="eNama" maxlength="60" value="${esc(E.nama)}" placeholder="cth. Peperiksaan Pertengahan Tahun"></div>
    <div><label class="f" for="eTahun">Tahun</label><input id="eTahun" type="number" min="2020" max="2100" value="${E.tahun}" style="width:110px"></div>
    <div><label class="f" for="eBuka">Isian dibuka</label><input id="eBuka" type="date" value="${esc(E.buka)}"></div>
    <div><label class="f" for="eTutup">Isian ditutup</label><input id="eTutup" type="date" value="${esc(E.tutup)}"></div></div></div>
   <div class="kad"><h3>Tingkatan</h3><div class="baris">${(tsAda.length ? tsAda : [1, 2, 3, 4, 5]).map(t => `<label class="cb"><input type="checkbox" data-et="${t}"${E.tingkatan.includes(t) ? ' checked' : ''}> ${namaT(t)}</label>`).join('')}</div></div>
   <div class="kad"><h3>Subjek</h3><p class="sub" style="margin-bottom:10px">Subjek diambil daripada senarai Headcount bagi tingkatan yang dipilih. Buang tanda pada subjek yang tidak diuji; subjek itu tidak dipaparkan kepada guru dan tidak dikira dalam keputusan.</p>
    ${sNama.length ? `<div class="subjek-l">${sNama.map(s => `<label class="cb"><input type="checkbox" data-es="${esc(s)}"${E.abai.includes(s) ? '' : ' checked'}> ${esc(s)}${subjek[s].length ? ` <span class="lemah">T${subjek[s].join(', T')}</span>` : ''}</label>`).join('')}</div>` : '<p class="nota">Tiada subjek bagi tingkatan yang dipilih. Pastikan jadual waktu sudah dimuat naik dalam Jadual Relief.</p>'}</div>
   <div class="kad"><h3>Salin ke Headcount</h3><p class="sub" style="margin-bottom:10px">Jika dipautkan, markah yang diisi di sini disalin terus ke lajur Headcount yang dipilih (tahun ${j.tahunHc}) dan lajur itu dikunci dalam Headcount supaya guru tidak mengisi dua kali.</p>
    <select id="eHc"><option value="">Tidak dipautkan</option>${j.hcKolum.map(c => `<option value="${esc(c.id)}"${c.id === E.hc ? ' selected' : ''}>${esc(c.label)}${c.jenis === 'keputusan' ? '' : ' (' + esc(c.jenis) + ')'}</option>`).join('')}</select>
    ${Number(E.tahun) !== j.tahunHc ? `<p class="nota">Tahun peperiksaan berbeza dengan tahun Headcount (${j.tahunHc}); markah disalin ke tahun ${esc(E.tahun)} dan lajur tidak dikunci.</p>` : ''}</div>
   ${E.id ? `<div class="kad"><label class="cb"><input type="checkbox" id="eArkib"${E.arkib ? ' checked' : ''}> Arkibkan (disorok daripada guru; markah kekal disimpan dan masih boleh dilihat oleh SU, PK dan Pengetua)</label></div>` : ''}
   <div class="melekat"><button class="btn b" type="button" data-x="simpanPp">Simpan peperiksaan</button><button class="btn" type="button" data-x="batalPp">Batal</button><span class="sp" style="flex:1"></span>${E.id ? '<button class="btn s no" type="button" data-x="padamPp">Padam</button>' : ''}</div>`;
}
function kumpulPp() {
  const E = S.edit;
  E.nama = $('#eNama').value.trim(); E.tahun = Number($('#eTahun').value); E.buka = $('#eBuka').value; E.tutup = $('#eTutup').value;
  E.tingkatan = $$('[data-et]').filter(x => x.checked).map(x => Number(x.dataset.et));
  const nampak = $$('[data-es]'); const tanda = new Set(nampak.map(x => x.dataset.es));
  E.abai = E.abai.filter(s => !tanda.has(s)).concat(nampak.filter(x => !x.checked).map(x => x.dataset.es));
  E.hc = $('#eHc').value; const a = $('#eArkib'); if (a) E.arkib = a.checked;
  return E;
}
async function simpanPp(b) {
  const E = kumpulPp();
  if (!E.nama) { toast('Isi nama peperiksaan.', 'no'); return; }
  if (!E.tingkatan.length) { toast('Pilih sekurang-kurangnya satu tingkatan.', 'no'); return; }
  if (!E.buka || !E.tutup || E.tutup < E.buka) { toast('Semak tarikh buka dan tarikh tutup.', 'no'); return; }
  sibuk(b, true);
  try {
    const r = await panggil('simpanPp', { pp: { id: E.id, nama: E.nama, tahun: E.tahun, tingkatan: E.tingkatan, abai: E.abai, buka: E.buka, tutup: E.tutup, hc: E.hc, arkib: E.arkib } });
    terima(r); S.pid = r.simpan.id; LS.set('pp-pid', S.pid); S.edit = null; S.an = null; S.kep = null;
    let m = 'Peperiksaan disimpan.';
    if (r.simpan.disalin) m += ' ' + r.simpan.disalin + ' markah disalin ke Headcount.';
    if (r.simpan.dikunci) m += ' Lajur Headcount dikunci.';
    toast(m); lukisTetapan();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}

/* ---------- klik dan input ---------- */
document.addEventListener('click', async e => {
  const kk = e.target.closest('[data-buka]');
  if (kk) { bukaKelas(kk.dataset.buka, kk.dataset.s); return; }
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  if (x === 'kembali') { if (!bolehTinggal()) return; S.ubah = {}; S.buka = null; lukis(); window.scrollTo(0, 0); }
  else if (x === 'simpan') simpanMarkah();
  else if (x === 'csvKelas') csvKelas();
  else if (x === 'simpanUl') simpanUlasan(b);
  else if (x === 'cadangUl') {
    let n = 0;
    S.kep.murid.forEach((m, i) => { const kini = i in S.ulUbah ? S.ulUbah[i] : m.ulasan; if (!String(kini || '').trim()) { const c = cadangan(m); if (c) { S.ulUbah[i] = c; n++; } } });
    toast(n ? n + ' ulasan cadangan diisi. Semak, ubah jika perlu, dan tekan Simpan ulasan.' : 'Tiada ulasan kosong untuk diisi.');
    lukisKeputusan();
  }
  else if (x === 'slip') slipPdf(b);
  else if (x === 'slip1') slipPdf(b, Number(b.dataset.i));
  else if (x === 'csvKep') csvKeputusan();
  else if (x === 'pdfAn') pdfAnalisis(b);
  else if (x === 'csvAn') csvAnalisis();
  else if (x === 'muatAn') lukisAnalisis(true);
  else if (x === 'ppBaru') { if (!bolehTinggal()) return; S.gkUbah = {}; S.edit = ppBaru(); lukisTetapan(); window.scrollTo(0, 0); }
  else if (x === 'ppEdit') {
    if (!bolehTinggal()) return; S.gkUbah = {};
    const p = S.mula.pp.find(q => q.id === b.dataset.id); if (!p) return;
    S.edit = { id: p.id, nama: p.nama, tahun: p.tahun, tingkatan: p.tingkatan.slice(), abai: p.abai.slice(), buka: p.buka, tutup: p.tutup, hc: p.hc, arkib: p.arkib, _ubah: false };
    lukisTetapan(); window.scrollTo(0, 0);
  }
  else if (x === 'batalPp') { if (!bolehTinggal()) return; S.edit = null; lukisTetapan(); }
  else if (x === 'simpanPp') simpanPp(b);
  else if (x === 'padamPp') {
    if (!confirm('Padam peperiksaan ini? Peperiksaan yang sudah ada markah tidak boleh dipadam; arkibkan sahaja.')) return;
    sibuk(b, true);
    try { terima(await panggil('padamPp', { pid: S.edit.id })); S.edit = null; toast('Peperiksaan dipadam'); lukisTetapan(); } catch (err) { toast(err.message, 'no'); sibuk(b, false); }
  }
  else if (x === 'simpanGk') {
    sibuk(b, true);
    try { terima(await panggil('guruKelas', { peta: S.gkUbah })); S.gkUbah = {}; S.kep = null; toast('Guru kelas disimpan'); lukisTetapan(); } catch (err) { toast(err.message, 'no'); sibuk(b, false); }
  }
  else if (x === 'padanGk') mulaImport(S.mula, S.mula.urusData);
  else if (x === 'batalImp') { S.imp = null; lukisTetapan(); }
  else if (x === 'simpanImp') {
    const I = S.imp, baris = I.baris.filter(r => r.kelas !== '').map(r => ({ kelas: r.kelas === '=' ? r.kod : r.kelas, e1: r.e1, e2: r.e2 }));
    const kosong = baris.filter(r => !r.e1 && !r.e2).length;
    if (!baris.length) { toast('Semua baris dilangkau.', 'no'); return; }
    const dua = {}; for (const r of baris) { if (dua[r.kelas]) { toast('Kelas ' + r.kelas + ' dipilih dua kali.', 'no'); return; } dua[r.kelas] = 1; }
    if (kosong && !confirm(kosong + ' kelas tiada guru kelas dipilih dan tidak akan disimpan. Teruskan?')) return;
    sibuk(b, true);
    try {
      const r = await panggil('importGk', { tahun: I.tahun, baris });
      S.imp = null; S.kep = null; terima(r);
      toast('Guru kelas ' + r.importOk.tahun + ' disimpan: ' + r.importOk.bil + ' kelas dikemas kini');
      lukisTetapan();
    } catch (err) { toast(err.message, 'no'); sibuk(b, false); }
  }
});
document.addEventListener('input', e => {
  const inp = e.target.closest('td.c input[data-i]');
  if (inp && S.buka) { tetapNilai(inp, inp.value); kemasStat(); return; }
  const ul = e.target.closest('[data-ul]');
  if (ul && S.kep) { const i = Number(ul.dataset.ul), asal = S.kep.murid[i].ulasan || ''; if (ul.value.trim() === asal.trim()) delete S.ulUbah[i]; else S.ulUbah[i] = ul.value; kemasUlasanBtn(); return; }
  if (S.edit && e.target.closest('.tet')) S.edit._ubah = true;
});
document.addEventListener('paste', e => {
  const inp = e.target.closest('td.c input[data-i]');
  if (!inp || !S.buka || !S.buka.bolehUbah) return;
  const t = (e.clipboardData || window.clipboardData).getData('text');
  if (/[\n\t]/.test(t.replace(/[\r\n]+$/, '')) && tampal(inp, t)) e.preventDefault();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'pPilih') pilihPp(t.value);
  else if (t.id === 'sT') { S.semuaT = t.value; lukis(); }
  else if (t.id === 'sS') { S.semuaS = t.value; lukis(); }
  else if (t.id === 'kK') { if (!bolehTinggal()) { t.value = S.kepKelas; return; } S.ulUbah = {}; S.kepKelas = t.value; lukisKeputusan(); }
  else if (t.id === 'kSusun') { S.kepSusun = t.value; lukisKeputusan(); }
  else if (t.id === 'anT') { S.anT = Number(t.value); lukisAnalisis(); }
  else if (t.id === 'anS') { S.anS = t.value; lukisAnalisis(); }
  else if (t.id === 'anJejak') { S.anJejak = t.checked; lukisAnalisis(); }
  else if (t.matches('[data-gk]')) {
    const k = t.dataset.gk, x = S.mula.urusData.guruKelas.find(y => y.kelas === k);
    const v = gkNilai(x).slice(); v[Number(t.dataset.gi)] = t.value;
    S.gkUbah[k] = v;
    const s2 = $$('select[data-gi="1"]').find(e => e.dataset.gk === k); if (s2) s2.disabled = !v[0] || v[0] === '-';
    const b = $('#bGk'); if (b) b.disabled = false;
  }
  else if (t.matches('[data-imp]') && S.imp) { S.imp.baris[Number(t.dataset.imp)][t.dataset.f] = t.value; if (t.dataset.f === 'kelas') t.closest('tr').classList.toggle('belum', t.value === ''); }
  else if (S.edit && t.matches('[data-et]')) { kumpulPp(); S.edit._ubah = true; lukisTetapan(); }
  else if (S.edit && t.closest('.tet')) { S.edit._ubah = true; if (t.id === 'eTahun') { kumpulPp(); lukisTetapan(); } }
});
document.addEventListener('keydown', e => {
  const inp = e.target.closest('td.c input[data-i]'); if (!inp) return;
  const i = Number(inp.dataset.i);
  let ke = null;
  if (e.key === 'Enter' || e.key === 'ArrowDown') ke = i + 1;
  else if (e.key === 'ArrowUp') ke = i - 1;
  if (ke == null) return;
  const n = $(`td.c input[data-i="${ke}"]`);
  if (n) { e.preventDefault(); n.focus(); n.select(); }
  else if (e.key === 'Enter') e.preventDefault();
});
window.addEventListener('hashchange', () => {
  const h = bacaHash();
  if (h.p && h.p !== S.pid && S.mula && S.mula.pp.some(p => p.id === h.p)) pilihPp(h.p);
});

document.addEventListener('DOMContentLoaded', mula);
})();
