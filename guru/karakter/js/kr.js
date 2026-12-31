/* Portal SMK Lajau: Laporan Pembentukan Karakter (Kurikulum Persekolahan 2027)
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * SATU ALIRAN: setiap pagi guru yang dijadualkan (jadual aSc) mengisi laporan harian dan memberi skor murid
 * bagi nilai yang diterapkan. Skor harian menjadi tahap cadangan dalam Laporan murid; guru kelas menyemak,
 * menulis ulasan dan mencetak slip. Penyelaras memantau dan menetapkan semuanya dalam satu halaman Tetapan.
 * Data disimpan di pelayan portal (Karakter.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const ULASAN_MAKS = 600;
const HARI_N = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const H_CATATAN_MAKS = 300, NOTA_MAKS = 150, GAMBAR_PX = 1024;
const MSG_PELAYAN = 'Pelayan portal belum dikemas kini untuk Pembentukan Karakter. Tampal Karakter.gs baharu dalam Apps Script, kemudian deploy versi baharu.';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { mula: null, tab: 'harian', sesi: '', kls: null, kelas: '', i: 0, ubah: {}, paparan: 'satu', rk: null, rkF: '', edit: null,
  h: null, hF: null, g: null, gBulan: '', gSel: null, pv: 'laksana',
  hv: '', kv: '', sl: null, slBulan: '', slF: { kelas: '', status: '', guru: '' }, slBuka: '' };
window.__kr = S;
/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'karakter', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_karakter' || (j.kod === 'tiada_tindakan' && (aksi === 'mula' || aksi === 'senaraiHarian' || aksi === 'semakHarian'))) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Pembentukan Karakter. Tampal Karakter.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'kelas', 'harian', 'borangHarian', 'senaraiHarian', 'gridHarian', 'ringkasan', 'murid', 'catatanSaya', 'peringatan', 'pek'], dariPek: ['kelas', 'harian'] }) : panggilAsal;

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
const namaT = t => t ? 'Tingkatan ' + t : 'Lain-lain';
const susunK = (a, b) => String(a).localeCompare(String(b), 'ms', { numeric: true });
const K = () => S.mula.konfig;
const semuaNilai = () => K().teras.flatMap(t => t.nilai.map(v => Object.assign({ teras: t.nama }, v)));
const sesiKini = () => K().sesi.find(s => s.id === S.sesi) || K().sesi[0];
function statusSesi(s) {
  if (s.status === 'buka') return `<span class="pill ok">Dibuka${s.tutup ? ' hingga ' + esc(tkh(s.tutup)) : ''}</span>`;
  if (s.status === 'belum') return `<span class="pill amb">Dibuka ${esc(tkh(s.buka))}</span>`;
  return `<span class="pill">Ditutup ${esc(tkh(s.tutup))}</span>`;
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

/* ---------- mula ---------- */
const hariSenarai = L => L.map(n => HARI_N[n]).join(', ');
function bacaHash() {
  const o = {}; String(location.hash || '').replace(/^#/, '').split('&').forEach(x => { const [k, v] = x.split('='); if (k) o[k] = decodeURIComponent(v || ''); });
  return o;
}
function tulisHash() {
  const h = 't=' + S.tab + (S.sesi && (S.tab === 'kelas' || (S.tab === 'pantau' && (S.pv === 'laporan' || S.pv === 'analisis'))) ? '&s=' + encodeURIComponent(S.sesi) : '')
    + (S.tab === 'kelas' && S.kelas ? '&k=' + encodeURIComponent(S.kelas) : '') + (S.tab === 'pantau' ? '&v=' + S.pv : '') + (S.tab === 'harian' && S.hv ? '&v=' + S.hv : '') + (S.tab === 'kelas' && !S.kelas && S.kv ? '&v=' + S.kv : '');
  try { history.replaceState(null, '', '#' + h); } catch (e) {}
}
function bolehTab(t) {
  if (!S.mula) return false;
  if (t === 'harian') return true;
  if (t === 'kelas') return S.mula.saya.urus || S.mula.kelasSaya.length > 0;
  if (t === 'pantau' || t === 'tetapan') return S.mula.saya.urus;
  return false;
}
function terima(r) {
  if (!r.harian) throw new Error(MSG_PELAYAN);
  S.mula = r;
  if(!bolehTab(S.tab)){S.tab='harian';S.pv='laksana';S.kv='';S.hF=null;V4.raw=null;V4.model=null;V4.confirm='';}
  if (!K().sesi.some(s => s.id === S.sesi)) S.sesi = (K().sesi.find(s => s.status === 'buka') || K().sesi[0]).id;
  $$('#tabs [data-tab]').forEach(b => { b.hidden = !bolehTab(b.dataset.tab); });
  $('#hNama').textContent = r.saya.nama + (r.saya.urus ? ' · penyelaras' : '');
}
/** Pautan lama (#t=catatan, #t=ringkasan, #t=harian&v=grid atau v=tet) dibawa ke tab baharu. */
function tabDariHash(h) {
  let t = h.t || '', v = h.v || '';
  if (t === 'catatan') t = 'harian';
  else if (t === 'ringkasan' || (t === 'pantau' && v === 'laporan')) { t = 'kelas'; v = ''; }
  else if (t === 'harian' && v === 'grid') { t = 'pantau'; v = 'laksana'; }
  else if (t === 'harian' && v === 'tet') t = 'tetapan';
  return { t, v };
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
    const h = bacaHash(), x = tabDariHash(h);
    if (h.s) S.sesi = h.s;
    terima(await Pantas.mula('karakter', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); lukis(); }));
    S.tab = 'harian';
    if (x.t && bolehTab(x.t)) S.tab = x.t;
    if (S.tab === 'pantau') S.pv = ['senarai','analisis'].includes(x.v) ? x.v : 'laksana';
    if (S.tab === 'kelas' && x.v === 'taburan' && S.mula.saya.urus && !h.k) S.kv = 'taburan';
    if (S.tab === 'harian' && x.v === 'senarai') { if (S.mula.saya.urus) { S.tab = 'pantau'; S.pv = 'senarai'; } else S.hv = 'senarai'; }
    if (h.k && S.tab === 'kelas') S.kelas = h.k;
    $('#tabs').hidden = false;
    lukis();
  } catch (e) {
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function adaUbah() { return Object.keys(S.ubah).length > 0 || !!(S.edit && S.edit._ubah) || !!(S.hF && S.hF.ubah); }
function bolehTinggal() {
  if (!adaUbah()) return true;
  if (!confirm('Ada perubahan yang belum disimpan. Tinggalkan tanpa menyimpan?')) return false;
  S.ubah = {}; S.edit = null; S.hF = null;
  return true;
}
function pergiTab(t) {
  if (t === S.tab || !bolehTinggal()) return;
  S.tab = t; S.hF = null; S.gSel = null; S.hv = ''; S.kv = ''; V4.serial++; V4.model=null; V4.raw=null;
  lukis(); window.scrollTo(0, 0);
}
function lukis() {
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  tulisHash();
  if (S.tab === 'kelas') { if (S.kelas) bukaKelas(S.kelas); else if (S.kv === 'taburan') lukisTaburan(); else lukisSenaraiKelas(); }
  else if (S.tab === 'pantau') lukisPantau();
  else if (S.tab === 'tetapan') lukisTetapan();
  else lukisHarian();
}
function htmlAmaran() { return (S.mula.amaran || []).map(a => `<div class="msg amb">${esc(a)}</div>`).join(''); }
function htmlSesi(id) {
  const s = sesiKini();
  return `<div class="sesi-p"><select id="${id || 'sesiP'}" aria-label="Sesi laporan">${K().sesi.map(x => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.nama)}</option>`).join('')}</select>${statusSesi(s)}</div>`;
}
/** Pengenalan satu baris; penerangan penuh dalam butang Cara guna. */
function htmlIntro(tajuk, baris, cara, ringan) {
  if (ringan) return `<h2>${tajuk}</h2>${cara || baris ? `<details class="cara"><summary>Cara guna</summary><div>${baris ? `<p>${baris}</p>` : ''}${cara || ''}</div></details>` : ''}`;
  return `<h2>${tajuk}</h2><p class="sub">${baris}</p>${cara ? `<details class="cara"><summary>Cara guna</summary><div>${cara}</div></details>` : ''}`;
}
function htmlMenu(label, isi) { return `<details class="lagi"><summary class="btn">${label}</summary><div class="menu">${isi}</div></details>`; }
function htmlLagi(isi) { return `<details class="lagi"><summary class="btn">Lagi</summary><div class="menu">${isi}</div></details>`; }
const skalaN = () => K().skala.length;
const tahapLalai = () => Math.min(3, skalaN());
function namaNilai(id) { for (const t of K().teras) for (const v of t.nilai) if (v.id === id) return v.nama; return id; }
function terasNilai(id) { for (const t of K().teras) for (const v of t.nilai) if (v.id === id) return t.nama; return ''; }
/** Nilai bersama terasnya, contohnya "Kerohanian: Amanah". */
function namaNilaiT(id) { const t = terasNilai(id); return (t ? t + ': ' : '') + namaNilai(id); }
const namaNilaiH = namaNilaiT;
function htmlNilaiSel(id) { const t = terasNilai(id); return `${esc(namaNilai(id))}${t ? `<span class="lemah tr">${esc(t)}</span>` : ''}`; }

/* ---------- Laporan murid (guru kelas) ---------- */
function lukisSenaraiKelas() {
  const M = S.mula, s = sesiKini(), kem = M.kemajuan[s.id] || {};
  const L = M.saya.urus ? M.kelas : M.kelas.filter(k => k.saya);
  let h = htmlIntro('Laporan murid', `${esc(s.nama)}. Tahap setiap nilai sudah diisi daripada skor harian; semak, tulis ulasan dan cetak slip.`,
    `<p>Tahap cadangan ialah tahap yang paling kerap diberi dalam laporan harian sejak laporan murid yang lepas (jika seri, yang paling akhir). Anda boleh menukar mana-mana tahap; tahap yang anda tetapkan menggantikan cadangan.</p><p>Nilai yang belum pernah diberi skor dipaparkan sebagai Belum dinilai. Seorang murid lengkap apabila semua nilai ada tahap dan ulasan sudah ditulis. Tiada markah dan tiada gred.</p>`, M.saya.urus);
  h += htmlAmaran() + htmlSesi();
  if (M.saya.urus && L.length) {
    const tot = L.reduce((a, k) => { const p = kem[k.k] || { bil: k.bil, siap: 0 }; return { bil: a.bil + (p.bil || 0), siap: a.siap + (p.siap || 0) }; }, { bil: 0, siap: 0 });
    h += `<div class="ringkas"><div><b>${L.length}</b><span>kelas</span></div><div><b>${tot.bil}</b><span>murid</span></div><div><b>${tot.siap}</b><span>murid lengkap</span></div><div><b>${tot.bil ? Math.round(tot.siap * 100 / tot.bil) : 0}%</b><span>siap</span></div></div>`;
    h += `<div class="alat"><span class="sp"></span><button class="btn s" type="button" data-x="kTaburan">Taburan tahap mengikut nilai</button></div>`;
  }
  if (!K().disimpan && M.saya.urus) h += '<div class="msg amb">Tetapan masih lalai. Semak dan simpan dalam tab Tetapan supaya tarikh laporan ditetapkan dan peringatan dihantar.</div>';
  if (!L.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada kelas untuk anda dalam laporan ini. Guru kelas diambil daripada senarai guru kelas dalam Peperiksaan.</div>');
  const kum = {};
  L.forEach(k => { (kum[k.t] = kum[k.t] || []).push(k); });
  Object.keys(kum).sort((a, b) => a - b).forEach(t => {
    h += `<div class="grp">${namaT(Number(t))}</div><div class="kg">`;
    kum[t].forEach(k => {
      const p = kem[k.k] || { bil: k.bil, siap: 0, separuh: 0 };
      const pc = p.bil ? Math.round(p.siap * 100 / p.bil) : 0;
      h += `<button class="kk" type="button" data-x="bukaK" data-k="${esc(k.k)}"><b>${esc(k.k)}</b><span class="m">${k.gk.length ? esc(k.gk.join(' / ')) : 'Guru kelas belum ditetapkan'}</span>
        <span class="m">${p.siap} / ${p.bil} murid lengkap${p.separuh ? ' &middot; ' + p.separuh + ' separuh' : ''}</span><span class="bar"><i style="width:${pc}%"></i></span></button>`;
    });
    h += '</div>';
  });
  $('#view').innerHTML = h;
}
async function bukaKelas(kelas, paksa) {
  S.kelas = kelas; tulisHash();
  if (!paksa && S.kls && S.kls.kelas === kelas && S.kls.sesi.id === S.sesi) return lukisKelas();
  $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan kelas...</div>';
  try {
    S.kls = await panggil('kelas', { sesi: S.sesi, kelas }); S.ubah = {};
    S.kls.murid.forEach(m => { m.auto = m.auto || {}; m.n = m.n || {}; });
    if (S.i >= S.kls.murid.length) S.i = 0;
    lukisKelas();
  } catch (e) {
    S.kelas = ''; S.kls = null; tulisHash();
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="keSenarai">&lsaquo; Senarai kelas</button>`;
  }
}
/** Tahap yang ditetapkan guru kelas (termasuk perubahan belum disimpan) dan ulasan. */
function semasa(i) {
  const m = S.kls.murid[i], u = S.ubah[m.nama];
  return u ? u : { n: m.n || {}, ulasan: m.ulasan || '' };
}
function tahapAuto(m, vid) { const a = m.auto && m.auto[vid]; return a && a.c ? a.c : 0; }
function gabung(m, n) { const o = {}; semuaNilai().forEach(v => { const x = (n && n[v.id]) || tahapAuto(m, v.id); if (x) o[v.id] = x; }); return o; }
/** Tahap yang dipakai: tetapan guru kelas, jika tiada, cadangan daripada skor harian. */
function efektif(i) { return gabung(S.kls.murid[i], semasa(i).n); }
function efektifSimpan(m) { return gabung(m, m.n); }
function statusMurid(i) {
  const e = efektif(i), c = semasa(i), nv = semuaNilai(), ada = nv.filter(v => e[v.id] >= 1).length;
  if (ada === nv.length && c.ulasan.trim()) return 'siap';
  return ada || c.ulasan.trim() ? 'separuh' : '';
}
function ubahMurid(i, f) {
  const m = S.kls.murid[i], c = semasa(i);
  const baru = { n: Object.assign({}, c.n), ulasan: c.ulasan };
  f(baru);
  Object.keys(baru.n).forEach(k => { if (!baru.n[k]) delete baru.n[k]; });
  const sama = JSON.stringify(sortObj(baru.n)) === JSON.stringify(sortObj(m.n || {})) && baru.ulasan.trim() === (m.ulasan || '').trim();
  if (sama) delete S.ubah[m.nama]; else S.ubah[m.nama] = baru;
}
function sortObj(o) { const r = {}; Object.keys(o).sort().forEach(k => { r[k] = o[k]; }); return r; }
function kemasSimpanBtn() {
  const n = Object.keys(S.ubah).length;
  $$('[data-x="simpanK"]').forEach(b => { b.disabled = !n; b.textContent = n ? 'Simpan (' + n + ' murid)' : 'Simpan'; });
  const t = $('#kTanda'); if (t) t.textContent = n ? 'Ada perubahan belum disimpan' : '';
  $$('.kr-sen button[data-i]').forEach(b => {
    const i = Number(b.dataset.i), st = statusMurid(i);
    b.querySelector('.dot').className = 'dot ' + st;
    b.querySelector('.nmx').classList.toggle('ub', !!S.ubah[S.kls.murid[i].nama]);
  });
}
function lukisKelas() {
  const k = S.kls, s = k.sesi, kem = { siap: 0, separuh: 0 };
  k.murid.forEach((m, i) => { const st = statusMurid(i); if (st) kem[st]++; });
  let h = `<div class="alat"><button class="btn s" type="button" data-x="keSenarai">&lsaquo; Senarai kelas</button><span class="sp"></span></div>
   <h2>${esc(k.kelas)}</h2><p class="sub">${esc(s.nama)} &middot; guru kelas ${esc(k.guruKelasL.join(' / ') || 'belum ditetapkan')} &middot; ${kem.siap} / ${k.murid.length} murid lengkap</p>`;
  h += htmlSesi();
  if (k.tempoh) h += `<p class="lemah" style="margin:-6px 0 12px">Tahap cadangan daripada ${k.bilHarian || 0} laporan harian, ${esc(tkh(k.tempoh.dari))} hingga ${esc(tkh(k.tempoh.hingga))}.</p>`;
  if (!k.bolehUbah) h += `<div class="msg amb">${s.status === 'belum' ? 'Laporan ini belum dibuka (dibuka ' + esc(tkh(s.buka)) + ').' : 'Laporan ini sudah ditutup. Hubungi penyelaras jika perlu membetulkan.'} Anda boleh melihat dan mencetak slip sahaja.</div>`;
  h += `<div class="alat"><button class="btn s${S.paparan === 'satu' ? ' b' : ''}" type="button" data-x="paparan" data-v="satu">Satu murid</button><button class="btn s${S.paparan === 'jadual' ? ' b' : ''}" type="button" data-x="paparan" data-v="jadual">Jadual kelas</button>
    <span class="sp"></span>${htmlLagi((k.bolehUbah ? '<button type="button" data-x="cadangSemua">Cadangan ulasan untuk yang kosong</button>' : '') + '<button type="button" data-x="slip">Slip kelas (PDF)</button><button type="button" data-x="csvK">Muat turun CSV</button>')}</div>`;
  h += `<div class="legend">${K().skala.map((x, i) => `<span><b>${i + 1}</b> ${esc(x)}</span>`).join('')}</div>`;
  if (!k.murid.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada murid dalam senarai kelas ini.</div>');
  h += S.paparan === 'jadual' ? htmlJadual() : htmlSatu();
  if (k.bolehUbah) h += '<div class="melekat"><button class="btn b" type="button" data-x="simpanK" disabled>Simpan</button><span class="tanda" id="kTanda"></span></div>';
  $('#view').innerHTML = h;
  kemasSimpanBtn();
}
function htmlTahapNilai(i, v, ro) {
  const m = S.kls.murid[i], c = semasa(i), ov = c.n[v.id] || 0, au = tahapAuto(m, v.id), ef = ov || au, a = m.auto[v.id], sk = K().skala;
  const asal = ov ? (au ? (ov === au ? 'ditetapkan guru kelas' : 'ditukar; harian ' + au) : 'ditetapkan guru kelas') : au ? 'dari harian, ' + a.n + ' skor' : '';
  return `<div class="nl"><div class="nlh"><span class="nn">${esc(v.nama)}</span><span class="nlab${ef ? '' : ' kos'}">${ef ? esc(sk[ef - 1]) : 'Belum dinilai'}</span>${asal ? `<span class="src">${esc(asal)}</span>` : ''}${ov && au && !ro ? `<button class="pautan" type="button" data-x="ikutH" data-v="${esc(v.id)}">ikut harian</button>` : ''}</div>
    <div class="sk n" role="group" aria-label="${esc(v.nama)}">${sk.map((x, j) => `<button type="button" data-x="tahap" data-v="${esc(v.id)}" data-l="${j + 1}" aria-pressed="${ef === j + 1}"${!ov && au === j + 1 ? ' class="auto"' : ''} title="${esc(x)}"${ro ? ' disabled' : ''}>${j + 1}</button>`).join('')}</div></div>`;
}
function htmlSatu() {
  const k = S.kls, i = Math.min(S.i, k.murid.length - 1), m = k.murid[i], c = semasa(i), ro = !k.bolehUbah;
  let h = '<div class="kr-ed"><div class="kr-sen" role="list">';
  k.murid.forEach((x, j) => { h += `<button type="button" data-x="pilihM" data-i="${j}" aria-current="${j === i}"><span class="dot ${statusMurid(j)}"></span><span class="nmx">${esc(x.nama)}</span></button>`; });
  h += `</div><div class="kad"><div class="alat" style="margin:0 0 6px"><h3 style="margin:0">${esc(m.nama)}</h3><span class="sp"></span><button class="btn s emas" type="button" data-x="slip1" data-i="${i}">Slip</button></div>`;
  K().teras.forEach(t => {
    h += `<div class="teras"><h4>${esc(t.nama)}</h4>`;
    t.nilai.forEach(v => { h += htmlTahapNilai(i, v, ro); });
    h += '</div>';
  });
  if (m.catatan && m.catatan.length) h += `<details class="catd"${m.catatan.length <= 3 ? ' open' : ''}><summary>Nota guru tentang murid ini (${m.catatan.length})</summary><ul class="catl">${m.catatan.map(x => `<li>${esc(x.teks)}<small>${esc(x.oleh)} &middot; ${esc(tkh(String(x.masa).slice(0, 10)))}${x.harian ? ' &middot; laporan harian' : ''}</small></li>`).join('')}</ul></details>`;
  h += `<div class="kr-ul"><label class="f" for="ulT">Ulasan guru kelas (untuk slip)</label><textarea id="ulT" maxlength="${ULASAN_MAKS}" placeholder="Ulasan keseluruhan tentang perkembangan karakter murid ini"${ro ? ' readonly' : ''}>${esc(c.ulasan)}</textarea>
    ${ro ? '' : '<div class="alat" style="margin:6px 0 0"><button class="btn s" type="button" data-x="cadang1">Cadangan ulasan</button><span class="lemah">Dibina daripada tahap di atas. Semak dan ubah sebelum menyimpan.</span></div>'}</div>`;
  h += `<div class="nav2"><button class="btn" type="button" data-x="pilihM" data-i="${i - 1}"${i ? '' : ' disabled'}>&lsaquo; Sebelum</button><button class="btn" type="button" data-x="pilihM" data-i="${i + 1}"${i < k.murid.length - 1 ? '' : ' disabled'}>Seterusnya &rsaquo;</button></div></div></div>`;
  return h;
}
function htmlJadual() {
  const k = S.kls, nv = semuaNilai(), ro = !k.bolehUbah;
  let h = `<p class="tolong">Angka bertanda * ialah tahap daripada skor harian. Pilih angka lain untuk menukarnya. Ulasan ditulis dalam paparan Satu murid.</p><div class="tbw"><table class="grid"><thead><tr><th class="nm">Nama murid</th>${nv.map(v => `<th class="c nv" title="${esc(v.teras)}">${esc(v.nama)}</th>`).join('')}<th class="c">Ulasan</th></tr></thead><tbody>`;
  k.murid.forEach((m, i) => {
    const c = semasa(i);
    h += `<tr><td class="nm">${i + 1}. ${esc(m.nama)}</td>${nv.map(v => {
      const ov = c.n[v.id] || 0, au = tahapAuto(m, v.id);
      if (ro) return `<td class="c">${ov || (au ? au + '*' : '-')}</td>`;
      const ub = S.ubah[m.nama] && (S.ubah[m.nama].n[v.id] || 0) !== ((m.n || {})[v.id] || 0);
      return `<td class="c"><select data-gi="${i}" data-v="${esc(v.id)}" aria-label="${esc(m.nama + ', ' + v.nama)}"${ub ? ' class="ubah"' : ''}><option value="0">${au ? au + '*' : '-'}</option>${K().skala.map((s, j) => `<option value="${j + 1}"${ov === j + 1 ? ' selected' : ''}>${j + 1}</option>`).join('')}</select></td>`;
    }).join('')}<td class="c">${c.ulasan.trim() ? '<span class="pill ok">Ada</span>' : '<span class="pill">Belum</span>'}</td></tr>`;
  });
  return h + '</tbody></table></div>';
}
/* ---------- Bank frasa ulasan (tiada AI) ---------- */
function namaPendek(n) {
  const a = String(n || '').split(/\s+(?:BIN|BINTI|BT\.?|B\.|A\/L|A\/P|ANAK|AK\.?)\s+/i)[0].trim();
  const w = a.split(/\s+/).slice(0, 2).join(' ');
  return w.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, x => x.toUpperCase());
}
function senaraiNilai(L) { L = L.map(x => x.toLowerCase()); const s = L.some(x => / dan /.test(x)) ? ' serta ' : ' dan '; return L.length > 1 ? L.slice(0, -1).join(', ') + s + L[L.length - 1] : (L[0] || ''); }
function pilih(L, seed) { let h = 0; for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return L[h % L.length]; }
function cadangan(m, c) {
  const nv = semuaNilai(), maks = K().skala.length;
  const dinilai = nv.filter(v => c.n[v.id] >= 1);
  if (!dinilai.length) return '';
  const nm = namaPendek(m.nama), purata = dinilai.reduce((a, v) => a + c.n[v.id], 0) / dinilai.length, rel = (purata - 1) / Math.max(1, maks - 1);
  const ayat = [];
  if (rel >= 0.84) ayat.push(pilih([nm + ' menunjukkan sahsiah yang sangat baik dan menjadikan nilai-nilai murni sebagai amalan harian.', nm + ' seorang murid yang berakhlak mulia dan konsisten mengamalkan nilai-nilai murni.'], m.nama));
  else if (rel >= 0.58) ayat.push(pilih([nm + ' menunjukkan sahsiah yang baik dalam kebanyakan nilai yang diperhatikan.', nm + ' semakin matang dan menunjukkan perkembangan karakter yang baik.'], m.nama));
  else if (rel >= 0.3) ayat.push(pilih([nm + ' mula menunjukkan nilai-nilai murni dan sedang berkembang secara positif.', nm + ' menunjukkan usaha untuk mengamalkan nilai-nilai murni dalam pergaulan seharian.'], m.nama));
  else ayat.push(nm + ' masih memerlukan bimbingan dan dorongan untuk membentuk nilai-nilai murni.');
  const tinggi = Math.max(...dinilai.map(v => c.n[v.id]));
  const kuat = dinilai.filter(v => c.n[v.id] === tinggi && tinggi >= Math.max(2, maks - 1)).map(v => v.nama);
  if (kuat.length && kuat.length < dinilai.length) ayat.push('Beliau menonjol dalam nilai ' + senaraiNilai(kuat.slice(0, 3)) + '.');
  else if (kuat.length && tinggi === maks) ayat.push('Beliau konsisten dalam semua nilai yang diperhatikan.');
  const teras = K().teras.map(t => { const L = t.nilai.filter(v => c.n[v.id] >= 1); return { n: t.nama, p: L.length ? L.reduce((a, v) => a + c.n[v.id], 0) / L.length : 0, bil: L.length }; }).filter(t => t.bil);
  if (teras.length > 1) {
    const best = teras.slice().sort((a, b) => b.p - a.p)[0];
    if (best.p > purata + 0.2) ayat.push('Teras ' + best.n.toLowerCase() + ' merupakan kekuatan utama beliau.');
  }
  const rendah = Math.min(...dinilai.map(v => c.n[v.id]));
  const lemah = dinilai.filter(v => c.n[v.id] === rendah && rendah <= Math.ceil(maks / 2) && rendah < tinggi).map(v => v.nama);
  if (lemah.length) ayat.push(pilih(['Beliau digalakkan untuk terus memupuk nilai ', 'Beliau perlu diberi dorongan untuk mengukuhkan nilai '], m.nama + 'x') + senaraiNilai(lemah.slice(0, 2)) + '.');
  ayat.push(rel >= 0.58 ? pilih(['Teruskan usaha yang baik dan jadilah contoh kepada rakan-rakan.', 'Semoga terus menjadi teladan kepada rakan-rakan.', 'Tahniah, teruskan amalan yang baik ini.'], m.nama + 'z')
    : pilih(['Sokongan dan bimbingan ibu bapa di rumah amat dihargai.', 'Dengan bimbingan berterusan, beliau mampu berkembang dengan lebih baik.'], m.nama + 'z'));
  return ayat.join(' ').slice(0, ULASAN_MAKS);
}

async function simpanKelas(b) {
  const k = S.kls, nv = semuaNilai();
  const baris = Object.keys(S.ubah).map(nama => {
    const u = S.ubah[nama], n = {};
    nv.forEach(v => { n[v.id] = u.n[v.id] || 0; });
    return { murid: nama, n, ulasan: u.ulasan };
  });
  if (!baris.length) return;
  sibuk(b, true);
  try {
    const r = await panggil('simpan', { sesi: k.sesi.id, kelas: k.kelas, baris });
    baris.forEach(x => { const m = k.murid.find(y => y.nama === x.murid); if (m) { m.n = Object.assign({}, S.ubah[x.murid].n); m.ulasan = S.ubah[x.murid].ulasan.trim(); } });
    S.ubah = {};
    if (r.kemajuan && S.mula.kemajuan[k.sesi.id]) S.mula.kemajuan[k.sesi.id][k.kelas] = r.kemajuan;
    S.rk = null;
    toast(r.disimpan + ' murid disimpan'); lukisKelas();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function csvKelas() {
  const k = S.kls, nv = semuaNilai();
  const rows = [['Bil', 'Nama murid'].concat(nv.map(v => v.teras + ': ' + v.nama), ['Ulasan'])];
  k.murid.forEach((m, i) => { const c = semasa(i), e = efektif(i); rows.push([i + 1, m.nama].concat(nv.map(v => e[v.id] ? e[v.id] + ' ' + K().skala[e[v.id] - 1] : 'Belum dinilai'), [c.ulasan])); });
  simpanCsv(failNama('Karakter_' + k.sesi.nama + '_' + k.kelas) + '.csv', rows);
}
/* ---------- Slip (PDF, satu muka surat setiap murid) ---------- */
function htmlSlip(m, k, logo) {
  const sk = K().skala, gk = k.guruKelasL || [];
  const lebar = Math.max(64, Math.floor(330 / sk.length));
  let jad = `<table class="s-kr"><thead><tr><th style="width:34px">Bil</th><th>Nilai</th>${sk.map(x => `<th style="width:${lebar}px">${esc(x)}</th>`).join('')}</tr></thead><tbody>`;
  let bil = 0;
  K().teras.forEach(t => {
    jad += `<tr class="tr"><td colspan="${2 + sk.length}">${esc(t.nama)}</td></tr>`;
    t.nilai.forEach(v => { bil++; jad += `<tr><td>${bil}</td><td class="l">${esc(v.nama)}</td>${sk.map((x, j) => `<td class="${m.n[v.id] === j + 1 ? 'on' : ''}">${m.n[v.id] === j + 1 ? '&#10003;' : ''}</td>`).join('')}</tr>`; });
  });
  jad += '</tbody></table>';
  return `<div class="slip">
   <div class="s-kep"><img src="${logo}" alt=""><div><div class="s-sek">${SEKOLAH}</div><div class="s-jud">LAPORAN PEMBENTUKAN KARAKTER</div><div class="s-pp">${esc(k.sesi.nama)}</div></div></div>
   <table class="s-info"><tr><td>Nama</td><td><b>${esc(m.nama)}</b></td></tr><tr><td>Kelas</td><td>${esc(k.kelas)} (${namaT(k.t)}) &middot; ${k.tahun}</td></tr></table>
   ${jad}
   <div class="s-ul"><div class="s-ulh">Ulasan guru kelas</div><div class="s-ult">${esc(m.ulasan || '')}</div></div>
   <div class="s-tt${gk.length > 1 ? ' t4' : ''}">
    ${(gk.length ? gk : ['']).map((n, i) => `<div><div class="s-gs"></div><b>${esc(n)}</b><span>Guru Kelas${gk.length > 1 ? ' ' + (i + 1) : ''}</span></div>`).join('')}
    <div><div class="s-gs"></div><b>${esc(k.pengetua || '')}</b><span>Pengetua</span></div>
    <div><div class="s-gs"></div><b>&nbsp;</b><span>Tandatangan ibu bapa / penjaga</span></div>
   </div>
   <div class="s-kaki">Penilaian berdasarkan pemerhatian guru sepanjang sesi persekolahan; tiada markah atau gred. Skala: ${sk.map((x, i) => (i + 1) + ' ' + esc(x)).join(', ')}. Laporan ini dijana melalui Portal SMK Lajau.</div>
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
  const k = S.kls;
  const L = (hanya != null ? [k.murid[hanya]] : k.murid).map(m => ({ nama: m.nama, n: efektifSimpan(m), ulasan: m.ulasan }));
  if (Object.keys(S.ubah).length && !confirm('Ada perubahan yang belum disimpan. Slip akan menggunakan maklumat yang sudah disimpan sahaja. Teruskan?')) return;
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
    const nama = failNama('Karakter_' + k.sesi.nama + '_' + k.kelas + (hanya != null ? '_' + L[0].nama : '')) + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama + ' (' + L.length + ' muka surat)');
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { if (t0) t0.remove(); root.className = ''; root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}

/* ---------- Pantau (penyelaras) ---------- */
function htmlPNav() {
  const b = (v, t) => `<button type="button" data-x="pView" data-v="${v}" aria-pressed="${S.pv === v}">${t}</button>`;
  return `<div class="seg" role="group" aria-label="Paparan pantau">${b('laksana', 'Jadual bulanan')}${b('senarai', 'Senarai laporan')}${b('analisis', 'Prestasi & analisis')}</div>`;
}
function lukisPantau(paksa) {
  if (S.hF) return lukisBorangH();
  if (S.pv === 'analisis') return lukisV4(paksa);
  if (S.pv === 'senarai') return lukisSenarai(paksa);
  return lukisGridH(paksa);
}
async function lukisTaburan(paksa) {
  const kep = `<div class="alat"><button class="btn s" type="button" data-x="kTutup">&lsaquo; Semua kelas</button></div>`;
  if (paksa || !S.rk || S.rk.sesi.id !== S.sesi) {
    $('#view').innerHTML = kep + '<div class="muat"><span class="spin"></span>Memuatkan taburan...</div>';
    try { const sesi=S.sesi,R=await panggil('ringkasan',{sesi});if(S.tab!=='kelas'||S.kv!=='taburan'||S.sesi!==sesi)return;S.rk=R; }
    catch (e) { if(S.tab!=='kelas'||S.kv!=='taburan')return; $('#view').innerHTML = kep + `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="muatRk">Cuba lagi</button>`; return; }
  }
  const R = S.rk, sk = K().skala, nv = semuaNilai();
  let h = kep + htmlIntro('Taburan tahap', `${esc(R.sesi.nama)}: bilangan murid pada setiap tahap bagi setiap nilai.`, '<p>Taburan dikira daripada tahap yang dipakai dalam slip: tahap yang ditetapkan guru kelas, jika tiada, tahap daripada skor harian.</p><p>PDF analisis menggunakan sesi dan tapisan yang dipilih, dengan data terkini daripada portal. Bilangan belum dinilai tidak dianggap tahap rendah.</p>', true);
  h += htmlSesi();
  h += '<div class="alat"><button class="btn b" type="button" data-x="keV4">Prestasi &amp; analisis V4</button></div>';
  const tk = [...new Set(R.kelas.map(k => k.t))].sort((a, b) => a - b);
  h += `<div class="alat"><select id="rkF" aria-label="Tapis"><option value="">Semua kelas</option>${tk.map(t => `<option value="t${t}"${S.rkF === 't' + t ? ' selected' : ''}>${namaT(t)}</option>`).join('')}${R.kelas.map(k => `<option value="k${esc(k.k)}"${S.rkF === 'k' + k.k ? ' selected' : ''}>${esc(k.k)}</option>`).join('')}</select><span class="aksi"><button class="btn" type="button" data-x="muatRk">Muat semula</button>${htmlMenu('Muat turun', '<button type="button" data-x="pdfAnalisis">PDF analisis keseluruhan</button><button type="button" data-x="csvRk">CSV (Excel)</button>')}</span></div>`;
  const pilihK = R.kelas.filter(k => !S.rkF || (S.rkF[0] === 't' ? 't' + k.t === S.rkF : 'k' + k.k === S.rkF));
  h += `<div class="tbw"><table><thead><tr><th class="nm">Nilai</th>${sk.map((x, i) => `<th class="c" title="${esc(x)}">${i + 1}</th>`).join('')}<th class="c">Dinilai</th><th class="c">Tahap ${sk.length - 1}-${sk.length}</th></tr></thead><tbody>`;
  nv.forEach(v => {
    const a = new Array(sk.length).fill(0);
    pilihK.forEach(k => { (k.taburan[v.id] || []).forEach((c, i) => { if (i < a.length) a[i] += c; }); });
    const n = a.reduce((x, y) => x + y, 0), atas = n ? Math.round((a[a.length - 1] + (a[a.length - 2] || 0)) * 100 / n) : null;
    h += `<tr><td class="nm">${esc(v.nama)}<span class="lemah" style="display:block">${esc(v.teras)}</span></td>${a.map(c => `<td class="c">${c || '-'}</td>`).join('')}<td class="c">${n}</td><td class="c"><b>${atas == null ? '-' : atas + '%'}</b></td></tr>`;
  });
  h += `</tbody></table></div><p class="lemah" style="margin-top:8px">Skala: ${sk.map((x, i) => (i + 1) + ' ' + esc(x)).join(', ')}.</p>`;
  $('#view').innerHTML = h;
}
// PDF analisis menggunakan ringkasan agregat yang sedia ada; tiada nama/rekod individu.
function pilihKelasAnalisis(R, tapis) {
  return R.kelas.filter(k => !tapis || (tapis[0] === 't' ? 't' + k.t === tapis : 'k' + k.k === tapis));
}
const peratusAnalisis = (n,d) => d ? Math.round(n*100/d)+'%' : '—';
function dataAnalisis(R, sk, nv, tapis) {
  if (!R || !R.sesi || !Array.isArray(R.kelas) || !Array.isArray(sk) || sk.length<2 || !nv.length) throw new Error('Data analisis belum lengkap. Muat semula taburan tahap.');
  const L=pilihKelasAnalisis(R,tapis);
  if (!L.length) throw new Error('Tiada kelas bagi pilihan ini. Semak semula tapisan.');
  const angka = x => Number.isSafeInteger(x) && x>=0;
  const atasMula = Math.max(0, sk.length===2 ? 1 : sk.length-2);
  const atasLabel = sk.length===2 ? 'Tahap 2' : 'Tahap '+(atasMula+1)+'–'+sk.length;
  const nilai = nv.map(v => ({id:v.id,nama:v.nama,teras:v.teras,a:new Array(sk.length).fill(0)}));
  let bil=0,siap=0,separuh=0,dinilai=0,atas=0;
  const kelas = L.map(k => {
    if (![k.bil,k.siap,k.separuh].every(angka) || k.siap+k.separuh>k.bil) throw new Error('Jumlah murid tidak sepadan. Muat semula taburan tahap.');
    if (!k.taburan || typeof k.taburan !== 'object' || Object.keys(k.taburan).some(id=>!nv.some(v=>v.id===id))) throw new Error('Konfigurasi nilai telah berubah. Muat semula modul.');
    let d=0,h=0;
    nilai.forEach(v => {
      const a=k.taburan[v.id] || new Array(sk.length).fill(0);
      if (!Array.isArray(a) || a.length!==sk.length || !a.every(angka) || a.reduce((x,y)=>x+y,0)>k.bil) throw new Error('Skala atau nilai penilaian telah berubah. Muat semula modul sebelum menjana PDF.');
      a.forEach((c,i)=>{v.a[i]+=c;d+=c;if(i>=atasMula)h+=c;});
    });
    bil+=k.bil;siap+=k.siap;separuh+=k.separuh;dinilai+=d;atas+=h;
    return {k:k.k,t:k.t,bil:k.bil,siap:k.siap,separuh:k.separuh,baki:k.bil-k.siap-k.separuh,dinilai:d,atas:h,maks:k.bil*nv.length};
  });
  nilai.forEach(v=>{v.dinilai=v.a.reduce((x,y)=>x+y,0);v.belum=bil-v.dinilai;v.atas=v.a.slice(atasMula).reduce((x,y)=>x+y,0);});
  const skop = !tapis ? 'Semua kelas terlibat' : tapis[0]==='t' ? namaT(L[0].t) : L[0].k;
  return {sesi:R.sesi.nama,status:({buka:'Sesi dibuka',belum:'Sesi belum dibuka',tutup:'Sesi ditutup'})[R.sesi.status] || 'Status sesi belum disahkan',skop,sk:sk.slice(),nilai,kelas,bil,siap,separuh,baki:bil-siap-separuh,dinilai,atas,maks:bil*nv.length,atasLabel};
}
function masaAnalisis(now = new Date()) {
  return new Intl.DateTimeFormat('ms-MY',{timeZone:'Asia/Kuala_Lumpur',day:'2-digit',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(now)+' MYT';
}
function halamanAnalisis(A) {
  const pages=[];
  const had=A.nilai.some(v=>String(v.nama).length>42||String(v.teras).length>30)?11:14;
  for(let i=0;i<A.nilai.length;i+=had) pages.push({jenis:'nilai',rows:A.nilai.slice(i,i+had)});
  for(let i=0;i<A.kelas.length;i+=12) pages.push({jenis:'kelas',rows:A.kelas.slice(i,i+12)});
  return pages;
}
function htmlPdfAnalisis(A, page, no, bil, logo, masa) {
  const labelAtas=esc(A.atasLabel), n=A.sk.length;
  const pan = (v,l,s) => `<div><b>${esc(v)}</b><span>${esc(l)}</span><small>${esc(s)}</small></div>`;
  const kep=`<div class="ph"><img src="${esc(logo)}" alt=""><div><div class="s-sek">${SEKOLAH}</div><h1>ANALISIS PEMBENTUKAN KARAKTER</h1><p class="sb">${esc(A.sesi)} &middot; ${esc(A.skop)} &middot; ${A.kelas.length} kelas &middot; ${esc(A.status)}</p></div></div>`;
  const metrics=`<div class="an-metrik">${pan(A.bil,'Jumlah murid',A.kelas.length+' kelas')}${pan(A.siap,'Laporan lengkap',peratusAnalisis(A.siap,A.bil)+' murid')}${pan(A.bil-A.siap,'Laporan belum lengkap',A.separuh+' separuh · '+A.baki+' belum mula')}${pan(peratusAnalisis(A.dinilai,A.maks),'Liputan penilaian',A.dinilai+' / '+A.maks+' nilai-murid')}</div>`;
  let body='';
  if(page.jenis==='nilai'){
    body=`<h2>Taburan tahap mengikut nilai</h2><table class="an-v"><colgroup><col style="width:15%"><col style="width:26%"><col span="${n}" style="width:${30/n}%"><col style="width:9%"><col style="width:10%"><col style="width:10%"></colgroup><thead><tr><th>Teras</th><th>Nilai</th>${A.sk.map((_,i)=>`<th>T${i+1}</th>`).join('')}<th>Dinilai</th><th>Belum dinilai</th><th>${labelAtas}</th></tr></thead><tbody>${page.rows.map(v=>`<tr><td>${esc(v.teras)}</td><td><b>${esc(v.nama)}</b></td>${v.a.map(c=>`<td>${c}</td>`).join('')}<td>${v.dinilai}</td><td class="an-miss">${v.belum}</td><td class="an-high">${esc(peratusAnalisis(v.atas,v.dinilai))}</td></tr>`).join('')}</tbody></table><p class="an-nota"><b>Skala:</b> ${A.sk.map((v,i)=>'T'+(i+1)+' '+esc(v)).join(' &middot; ')}</p><p class="an-nota">Peratus ${labelAtas} dikira daripada murid yang dinilai bagi nilai berkenaan sahaja. Belum dinilai tidak dianggap tahap rendah.</p>`;
  } else {
    body=`<h2>Kemajuan laporan mengikut kelas</h2><table class="an-k"><colgroup><col style="width:23%"><col span="4" style="width:9%"><col style="width:11%"><col style="width:16%"><col style="width:14%"></colgroup><thead><tr><th>Kelas</th><th>Murid</th><th>Lengkap</th><th>Separuh</th><th>Belum mula</th><th>% lengkap</th><th>Liputan nilai</th><th>${labelAtas}</th></tr></thead><tbody>${page.rows.map(k=>`<tr><td><b>${esc(k.k)}</b></td><td>${k.bil}</td><td>${k.siap}</td><td>${k.separuh}</td><td>${k.baki}</td><td class="an-high">${esc(peratusAnalisis(k.siap,k.bil))}</td><td>${esc(peratusAnalisis(k.dinilai,k.maks))} <small>(${k.dinilai}/${k.maks})</small></td><td class="an-high">${esc(peratusAnalisis(k.atas,k.dinilai))}</td></tr>`).join('')}</tbody></table><p class="an-nota">Laporan lengkap bermaksud semua nilai mempunyai tahap dan ulasan guru kelas tersedia. Liputan nilai merupakan bilangan pasangan nilai-murid yang dinilai berbanding jumlah pasangan yang dijangka; bukan peratus murid lengkap. ${labelAtas} ialah peratus daripada nilai-murid yang dinilai, bukan peratus murid.</p>`;
  }
  return `<div class="slipL krAnalisis">${kep}${metrics}${body}<div class="an-kaki"><span>Data ringkasan pada ${esc(masa)} &middot; Untuk kegunaan penyelaras dan pentadbir. Tiada markah atau gred individu.</span><b>${no} / ${bil}</b></div></div>`;
}
async function pdfAnalisis(btn) {
  if (pdfSibuk || !S.mula || !S.mula.saya.urus || S.tab!=='kelas' || S.kv!=='taburan') return;
  const sesi=S.sesi,tapis=S.rkF,sk=K().skala.slice(),nv=semuaNilai().map(v=>({id:v.id,nama:v.nama,teras:v.teras}));
  pdfSibuk=true;sibuk(btn,true);
  const t0=toast('Menyemak data terkini dan menyediakan PDF...'),root=$('#pdfStage');
  try {
    // Ringkasan read-only yang baharu untuk sesi/tapisan yang dipilih ketika butang ditekan.
    const R=await panggilAsal('ringkasan',{sesi});
    if (!S.mula?.saya.urus || S.sesi!==sesi || S.rkF!==tapis || S.tab!=='kelas' || S.kv!=='taburan') throw new Error('Pilihan laporan berubah. Pilih sesi dan tapisan semula.');
    if (JSON.stringify(K().skala)!==JSON.stringify(sk) || JSON.stringify(semuaNilai().map(v=>({id:v.id,nama:v.nama,teras:v.teras})))!==JSON.stringify(nv)) throw new Error('Konfigurasi penilaian berubah. Muat semula modul.');
    if (!R.sesi || R.sesi.id!==sesi) throw new Error('Sesi laporan tidak sepadan. Muat semula taburan tahap.');
    const A=dataAnalisis(R,sk,nv,tapis),masa=masaAnalisis(),pages=halamanAnalisis(A);
    await sediaPdf();const logo=await logoData();
    try { if(document.fonts && document.fonts.ready) await document.fonts.ready; } catch(e) {}
    const {jsPDF}=window.jspdf;
    const pdf=new jsPDF({unit:'mm',format:'a4',orientation:'landscape',compress:true});
    for(let i=0;i<pages.length;i++){
      if(t0)t0.textContent='Menjana analisis '+(i+1)+' / '+pages.length+'...';
      await halamanPdf(pdf,root,htmlPdfAnalisis(A,pages[i],i+1,pages.length,logo||LOGO,masa),true,i===0,logo);
    }
    pdf.save(failNama('Analisis_karakter_'+A.sesi+'_'+A.skop)+'.pdf');
    toast('PDF analisis dimuat turun ('+pages.length+' muka surat).');
  } catch(e) {toast('PDF analisis tidak dijana: '+(e.message||'Semak sambungan dan cuba lagi.'),'no');}
  finally {if(t0)t0.remove();root.className='';root.innerHTML='';pdfSibuk=false;sibuk(btn,false);}
}

/* ---------- Analisis prestasi V4: agregat slip, bukan skor harian mentah ---------- */
const v4Sum = a => a.reduce((s,n)=>s+n,0);
const v4Mean = a => a.length && a.every(Number.isFinite) ? v4Sum(a)/a.length : null;
const v4Round = n => Number.isFinite(n) ? Math.round((n+Number.EPSILON)*10)/10 : null;
const v4Num = n => Number.isFinite(n) ? v4Round(n).toFixed(1) : '—';
const v4Pct = (a,b) => b>0 ? v4Num(a*100/b)+'%' : '—';
const v4Delta = n => Number.isFinite(n) ? (v4Round(n)>0?'+':'')+v4Num(n) : '—';
const v4Key = c=>JSON.stringify([String(c.t),String(c.k)]);
const v4Slice = (a,n)=>Array.from({length:Math.ceil(a.length/n)},(_,i)=>a.slice(i*n,(i+1)*n));
function v4Config(K0) {
  if(!Array.isArray(K0.skala)||K0.skala.length<2||K0.skala.length>6||K0.skala.some(x=>typeof x!=='string'||!x.trim())||!Array.isArray(K0.teras)||!K0.teras.length) throw Error('Tetapan teras dan skala belum lengkap.');
  const sk=K0.skala.slice(), ids=new Set(), tids=new Set(), ts=K0.teras.map(t=>{
    if(!t.id||tids.has(t.id)||!t.nama||!Array.isArray(t.nilai)||!t.nilai.length) throw Error('Tetapan teras belum lengkap atau bertindih.');
    tids.add(t.id);
    return {id:String(t.id),nama:String(t.nama),nilai:t.nilai.map(v=>{
      if(!v.id||ids.has(v.id)||!v.nama)throw Error('Tetapan nilai belum lengkap atau bertindih.');
      ids.add(v.id);return {id:String(v.id),nama:String(v.nama),teras:String(t.nama),tid:String(t.id)};
    })};
  });
  return {sk,ts,nv:ts.flatMap(t=>t.nilai),sig:JSON.stringify([sk,ts])};
}
function v4Prior(sesi,L){
  const cur=L.find(s=>s.id===sesi),date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s);
  if(!cur||cur.status==='belum'||!date(cur.buka))return null;
  // Only an earlier closed period with a real preceding date. No future or overlapping periods.
  const prev=L.filter(s=>s.id!==sesi&&s.status==='tutup'&&date(s.buka)&&date(s.tutup)&&s.buka<=s.tutup&&s.tutup<cur.buka).sort((a,b)=>b.tutup.localeCompare(a.tutup));
  return prev[0] && (!prev[1]||prev[0].tutup!==prev[1].tutup) ? prev[0] : null;
}
function v4Model(R,C,tapis){
  if(!R||!R.sesi||!R.sesi.id||!Array.isArray(R.kelas))throw Error('Ringkasan sesi tidak sah.');
  if(!['buka','tutup','belum'].includes(R.sesi.status))throw Error('Status sesi tidak dapat disahkan.');
  const keys=new Set();for(const k of R.kelas){const key=v4Key(k);if(keys.has(key)||!k.k)throw Error('Kelas dalam ringkasan tidak sepadan.');keys.add(key);}
  // Do not interpret auto-derived data for a period that has not started.
  if(R.sesi.status==='belum')return {belum:true,sesi:R.sesi,C,all:R.kelas};
  const A=dataAnalisis(R,C.sk,C.nv,tapis), L=pilihKelasAnalisis(R,tapis);
  const profile=(rows)=>{
    const bil=v4Sum(rows.map(k=>k.bil)), V=C.nv.map(v=>{
      const a=C.sk.map((_,i)=>v4Sum(rows.map(k=>k.taburan[v.id]?.[i]||0)));
      const n=v4Sum(a),score=n?v4Sum(a.map((x,i)=>x*i))*100/(n*(C.sk.length-1)):null;
      return {...v,a,n,maks:bil,score,cover:bil?n/bil:null};
    });
    const T=C.ts.map(t=>{
      const vals=V.filter(v=>v.tid===t.id), a=C.sk.map((_,i)=>v4Sum(vals.map(v=>v.a[i]))),n=v4Sum(a),maks=bil*vals.length;
      return {id:t.id,nama:t.nama,vals,a,n,maks,score:v4Mean(vals.map(v=>v.score)),cover:maks?n/maks:null,observed:vals.filter(v=>v.n>0).length,ok:bil>0&&vals.every(v=>v.cover>=.8)};
    });
    const n=v4Sum(V.map(v=>v.n)),maks=bil*V.length,cover=maks?n/maks:null;
    const score=v4Mean(T.map(t=>t.score));
    const eligible=Number.isFinite(score)&&cover>=.9&&T.every(t=>t.ok);
    return {bil,V,T,n,maks,cover,score,eligible};
  };
  const school=profile(L), classes=L.map(k=>({...profile([k]),k:k.k,t:k.t,key:v4Key(k)}));
  const ranked=classes.filter(c=>c.eligible).sort((a,b)=>v4Round(b.score)-v4Round(a.score)||susunK(a.k,b.k));
  ranked.forEach((c,i)=>{c.rank=i&&v4Round(c.score)===v4Round(ranked[i-1].score)?ranked[i-1].rank:i+1;});
  const unranked=classes.filter(c=>!c.eligible).sort((a,b)=>susunK(a.k,b.k));
  return {belum:false,sesi:R.sesi,C,A,school,classes,ranked,unranked,all:R.kelas,skop:A.skop,ranking:ranked.length>=2};
}
function v4Compare(now,prior,confirmed){
  if(!confirmed||!prior||now.belum||prior.belum||now.C.sig!==prior.C.sig)return {prior:null,note:'Perbandingan tidak ditunjukkan: teras, nilai dan skala bagi kedua-dua sesi perlu disahkan sama.'};
  if(prior.sesi.status!=='tutup'||!v4Prior(now.sesi.id,[now.sesi,prior.sesi]))return {prior:null,note:'Tiada sesi terdahulu yang ditutup sebelum sesi ini bermula.'};
  // Composition changes cannot be interpreted as improvement. Require same selected class keys and numbers,
  // but even identical counts do not prove matched individuals.
  const same=now.classes.length===prior.classes.length&&now.classes.every(c=>prior.classes.some(p=>p.key===c.key&&p.bil===c.bil));
  if(!same)return {prior:null,note:'Perbandingan tidak dibuat: kelas atau bilangan murid dalam skop berubah antara sesi.'};
  if(!now.school.n||!prior.school.n)return {prior:null,note:'Belum cukup data daripada kedua-dua sesi untuk perbandingan.'};
  return {prior,note:'Perbandingan agregat sesi: penyelaras mengesahkan tetapan teras, nilai dan skala sama. Bukan perubahan individu atau bukti sebab-akibat.'};
}
function v4Before(M,item,type,P){
  if(!P)return null;
  const row=(type==='T'?P.school.T:P.school.V).find(x=>x.id===item.id);
  const ok=x=>type==='T'?x.ok:x.cover>=.8;
  return row&&ok(item)&&ok(row)&&Number.isFinite(item.score)&&Number.isFinite(row.score)?row.score:null;
}
function v4Overall(M,P){
  if(!P||!M.school.T.every(t=>t.ok)||!P.school.T.every(t=>t.ok)||!Number.isFinite(M.school.score)||!Number.isFinite(P.school.score))return null;
  return M.school.score-P.school.score;
}
function v4Extremes(L,score=x=>x.score){
  const a=L.filter(x=>Number.isFinite(score(x))).sort((a,b)=>v4Round(score(b))-v4Round(score(a)));
  if(a.length<2||v4Round(score(a[0]))===v4Round(score(a[a.length-1])))return {best:[],low:[]};
  return {best:a.filter(x=>v4Round(score(x))===v4Round(score(a[0]))),low:a.filter(x=>v4Round(score(x))===v4Round(score(a[a.length-1])))};
}
const v4Joined = a=>a.slice(0,4).map(x=>esc(x.nama||x.k)).join(', ')+(a.length>4?' dan '+(a.length-4)+' lagi':'');
function v4Meaning(M,P){
  const strong=v4Extremes(M.school.T.filter(t=>t.ok));
  const eligible=M.school.T.filter(t=>t.ok);
  const gains=M.school.T.map(t=>({...t,delta:Number.isFinite(v4Before(M,t,'T',P))?t.score-v4Before(M,t,'T',P):null})).filter(t=>Number.isFinite(t.delta));
  const bestGain=gains.length?Math.max(...gains.map(x=>v4Round(x.delta))):null;
  const greatest=gains.filter(t=>v4Round(t.delta)===bestGain);
  const incomplete=M.school.T.filter(t=>!t.ok), observations=M.school.T.filter(t=>t.observed>0).length;
  const b=strong.best.length? v4Joined(strong.best)+' · '+v4Num(strong.best[0].score)+'/100':'Belum cukup perbandingan';
  const l=strong.low.length? v4Joined(strong.low)+' · '+v4Num(strong.low[0].score)+'/100':'Belum cukup perbandingan';
  const gain=greatest.length&&bestGain>0 ?v4Joined(greatest)+' · '+v4Delta(bestGain)+' mata':greatest.length&&bestGain<0?'Semua teras yang boleh dibandingkan menurun.':greatest.length?'Tiada peningkatan positif yang dapat ditunjukkan.':'Tiada perbandingan sah';
  const lead=strong.best.length
    ? (incomplete.length?'Antara teras dengan data memadai, ':'')+'teras '+v4Joined(strong.best)+' mencatat skor tertinggi. '+v4Joined(strong.low)+' terendah dalam kumpulan yang sama.'
    : 'Teras belum boleh dibezakan dengan yakin berdasarkan data tersedia.';
  return {b,l,gain,lead,observations,incomplete,eligible};
}
const v4LevelColors=['#c9d8eb','#e5b477','#86c5b5','#13877e','#3566a6','#21409a'];
function v4LevelColor(i,n){return n===4?['#c9d8eb','#e5b477','#79bfb0','#13877e'][i]:v4LevelColors[Math.round(i*5/(n-1))]||'#21409a';}
function v4PctCss(x){return Number.isFinite(x)?Math.min(100,Math.max(0,x)).toFixed(3)+'%':'0%';}
function v4Tile(v,l,s){return '<div class="v4-metric"><span>'+esc(l)+'</span><b>'+esc(v)+'</b><small>'+esc(s)+'</small></div>';}
function v4Hint(title,body,warning=false){return '<div class="v4-hint'+(warning?' warning':'')+'"><b>'+title+'</b><p>'+body+'</p></div>';}
function v4Legend(P){return '<div class="v4-legend">'+(P?'<span><i class="v4-mid"></i>'+esc(P.sesi.nama)+'</span>':'')+'<span><i class="v4-end"></i>Sesi dipilih</span></div>';}
function v4Metrics(M,P){
  const d=v4Overall(M,P);
  return '<div class="v4-metrics">'+v4Tile(v4Num(M.school.score)+(Number.isFinite(M.school.score)?'/100':''),'Indeks 4 teras'.replace('4',String(M.C.ts.length)),'Purata teras sama berat')+
  v4Tile(v4Delta(d),'Perubahan mata',Number.isFinite(d)?'Sesi terdahulu: '+v4Num(P.school.score):'Belum boleh dibandingkan')+
  v4Tile(v4Pct(M.school.n,M.school.maks),'Liputan penilaian',M.school.n+' / '+M.school.maks+' rekod nilai-murid')+
  v4Tile(M.ranked.length+'/'+M.classes.length,'Kelas cukup data',M.ranking?'Layak ranking':'Ranking belum tersedia')+'</div>';
}
function v4Notice(M,P,note){
  const m=v4Meaning(M,P);
  return '<div class="v4-status'+(M.school.eligible?'':' warning')+'"><b>'+(M.school.eligible?'Data melepasi ambang cadangan.':'Keputusan sementara / data belum mencukupi.')+'</b> '+m.observations+'/'+M.C.ts.length+' teras ada pemerhatian. '+M.unranked.length+' kelas belum cukup data untuk ranking. '+esc(note||'')+'</div>';
}
function v4CoreChart(M,P,rows,interactive=false){
  if(!rows.length)return '<p>Tiada teras ditetapkan.</p>';
  return v4Legend(P)+'<div class="v4-plot v4-core-plot"><div class="v4-y">'+[100,75,50,25,0].map(x=>'<span>'+x+'</span>').join('')+'</div><div class="v4-columns">'+rows.map((t)=>{
    const before=v4Before(M,t,'T',P), now=t.score;
    const pairs=(P?[{n:before,c:'mid'}]:[]).concat([{n:now,c:'end'}]);
    const btn=interactive?'<button class="v4-core-select" type="button" data-x="v4Teras" data-v="'+esc(t.id)+'" aria-label="Lihat nilai '+esc(t.nama)+', indeks '+v4Num(t.score)+', liputan '+v4Pct(t.n,t.maks)+'"></button>':'';
    return '<div class="v4-col"><div class="v4-barfield">'+pairs.map(o=>'<div class="v4-barwrap">'+(Number.isFinite(o.n)?'<div class="v4-vbar '+o.c+'" style="height:'+v4PctCss(o.n)+'"><b>'+v4Num(o.n)+'</b></div>':'<div class="v4-barna">—</div>')+'</div>').join('')+'</div><div class="v4-x"><b>'+esc(t.nama)+'</b><small>'+v4Pct(t.n,t.maks)+' dinilai'+(!t.ok?' *':'')+'</small>'+(P?'<em>'+v4Delta(Number.isFinite(before)&&Number.isFinite(now)?now-before:null)+' mata</em>':'')+'</div>'+btn+'</div>';
  }).join('')+'</div></div>';
}
function v4Radar(M,P){
  const T=M.school.T,N=T.length;
  if(N!==4||!T.every(t=>Number.isFinite(t.score)&&t.ok))return '<p class="v4-sub">Profil radar hanya dipaparkan apabila empat teras mempunyai data mencukupi.</p>';
  const center=140,r=74,pt=(v,i)=>[center+r*v/100*Math.cos(i*Math.PI/2-Math.PI/2),116+r*v/100*Math.sin(i*Math.PI/2-Math.PI/2)],poly=a=>a.map((v,i)=>pt(v,i).map(x=>x.toFixed(1)).join(',')).join(' ');
  const B=T.map(t=>v4Before(M,t,'T',P)),labels=T.map((t,i)=>{const p=pt(115,i);const chunks=t.nama.split(' ');let lines=chunks.length>1?[chunks.slice(0,-1).join(' '),chunks[chunks.length-1]]:[t.nama];return '<text x="'+p[0].toFixed(1)+'" y="'+(p[1]-((lines.length-1)*5)).toFixed(1)+'" font-size="9" text-anchor="middle" fill="currentColor">'+lines.map((s,j)=>'<tspan x="'+p[0].toFixed(1)+'" dy="'+(j?11:0)+'">'+esc(s)+'</tspan>').join('')+'</text>';});
  return '<svg class="v4-radar" viewBox="0 0 280 235" role="img" aria-label="Profil empat teras, skala 0 hingga 100">'+[25,50,75,100].map(v=>'<polygon points="'+poly(Array(N).fill(v))+'" fill="none" stroke="#a6b7cc" stroke-opacity=".65"/>').join('')+(B.every(Number.isFinite)?'<polygon points="'+poly(B)+'" fill="#9db8e7" fill-opacity=".19" stroke="#91aadc" stroke-width="2"/>':'')+'<polygon points="'+poly(T.map(t=>t.score))+'" fill="#13877e" fill-opacity=".17" stroke="#13877e" stroke-width="2.5"/>'+labels.join('')+'</svg>'+v4Legend(B.every(Number.isFinite)?P:null);
}
function v4RankChart(M,rows){
  if(!M.ranking)return '<div class="v4-empty">Sekurang-kurangnya dua kelas dengan data mencukupi diperlukan untuk ranking.</div>';
  return '<div class="v4-ranking">'+rows.map(c=>'<div class="v4-rankrow"><b>#'+c.rank+' '+esc(c.k)+'</b><div class="v4-ranktrack"><i style="width:'+v4PctCss(c.score)+'"></i><span style="left:'+v4PctCss(c.score)+'"></span></div><strong>'+v4Num(c.score)+'</strong></div>').join('')+'<div class="v4-axis"><span>0</span><span>25</span><span>50</span><span>75</span><span>100</span></div></div>';
}
function v4HeatStyle(x,ok){return !ok?' v4-incomplete':!Number.isFinite(x)?' v4-incomplete':x>=80?' v4-high':x>=65?' v4-med':' v4-low';}
function v4Heat(M,rows,items,type){
  return '<div class="v4-table v4-heat"><table style="min-width:'+ (type==='V'?Math.max(360,rows.length*71+140):Math.max(340,items.length*65+80))+'px"><thead><tr><th>'+(type==='T'?'Kelas':'Teras / nilai')+'</th>'+(type==='T'?items.map(t=>'<th>'+esc(t.nama)+'</th>').join(''):rows.map(c=>'<th>'+esc(c.k)+'<small>'+v4Pct(c.n,c.maks)+(c.eligible?'':'*')+'</small></th>').join(''))+'</tr></thead><tbody>'+
  (type==='T'? rows.map(c=>'<tr><th>'+esc(c.k)+'</th>'+items.map(t=>{const x=c.T.find(y=>y.id===t.id);return '<td class="'+v4HeatStyle(x.score,c.eligible&&x.ok)+'">'+v4Num(x.score)+(!c.eligible||!x.ok?'*':'')+'</td>';}).join('')+'</tr>').join(''):
    items.map(v=>'<tr><th><small>'+esc(v.teras)+'</small>'+esc(v.nama)+'</th>'+rows.map(c=>{const x=c.V.find(y=>y.id===v.id);return '<td class="'+v4HeatStyle(x.score,c.eligible&&x.cover>=.8)+'">'+v4Num(x.score)+(!c.eligible||!(x.cover>=.8)?'*':'')+'</td>';}).join('')+'</tr>').join(''))+
  '</tbody></table></div><p class="v4-sub">* Data belum mencukupi; skor yang ada sementara, bukan sifar. Warna: 80–100 · 65–79.9 · bawah 65 (panduan visual, bukan gred).</p>';
}
function v4Values(M,P,vals){
  return v4Legend(P)+'<div class="v4-values">'+vals.map(v=>{
    const prev=v4Before(M,v,'V',P),n=v.score,delta=Number.isFinite(prev)&&Number.isFinite(n)?n-prev:null;
    const a=Number.isFinite(prev)&&Number.isFinite(n)?Math.min(prev,n):0,w=Number.isFinite(delta)?Math.abs(delta):0;
    return '<div class="v4-valrow"><div class="v4-vname"><small>'+esc(v.teras)+'</small><b>'+esc(v.nama)+'</b><small>'+v4Pct(v.n,v.maks)+' dinilai'+(v.cover>=.8?'':' *')+'</small></div><div class="v4-vtrack">'+(Number.isFinite(delta)?'<i style="left:'+v4PctCss(a)+';width:'+v4PctCss(w)+'"></i><span class="mid" style="left:'+v4PctCss(prev)+'"></span>':'')+(Number.isFinite(n)?'<span class="end" style="left:'+v4PctCss(n)+'"></span>':'')+'</div><div class="v4-vnums">'+(P?'<small>'+v4Num(prev)+' → </small>':'')+'<b>'+v4Num(n)+'</b>'+(P?'<small>'+v4Delta(delta)+' mata</small>':'')+'</div></div>';
  }).join('')+'</div>';
}
function v4Stack(M,rows){
  return '<div class="v4-plot v4-stack-plot"><div class="v4-y">'+[100,75,50,25,0].map(x=>'<span>'+x+'%</span>').join('')+'</div><div class="v4-columns">'+rows.map(t=>'<div class="v4-col"><div class="v4-barfield">'+(t.n?'<div class="v4-stackbar">'+t.a.map((n,i)=>'<div style="height:'+v4PctCss(100*n/t.n)+';background:'+v4LevelColor(i,M.C.sk.length)+'" title="'+esc(M.C.sk[i])+': '+n+' rekod">'+(n/t.n>=.09?Math.round(n*100/t.n)+'%':'')+'</div>').reverse().join('')+'</div>':'<div class="v4-barna">—</div>')+'</div><div class="v4-x"><b>'+esc(t.nama)+'</b><small>'+t.n+' rekod</small></div></div>').join('')+'</div></div><div class="v4-legend">'+M.C.sk.map((x,i)=>'<span><i style="background:'+v4LevelColor(i,M.C.sk.length)+'"></i>'+esc(x)+'</span>').join('')+'</div><p class="v4-sub">Agihan daripada rekod nilai-murid yang telah dinilai, bukan bilangan murid unik. Rekod belum dinilai tidak dianggap tahap rendah.</p>';
}
function v4Coverage(M,rows){
  return '<div class="v4-table"><table><thead><tr><th>Teras</th><th>Dinilai</th><th>Dijangka</th><th>Liputan</th></tr></thead><tbody>'+rows.map(t=>'<tr><th>'+esc(t.nama)+'</th><td>'+t.n+'</td><td>'+t.maks+'</td><td>'+v4Pct(t.n,t.maks)+'</td></tr>').join('')+'</tbody></table></div>';
}
function v4RankNote(M){
  const E=v4Extremes(M.ranked);
  const ok=M.ranking&&E.best.length;const help=ok?E.low.flatMap(c=>{const X=v4Extremes(c.T.filter(t=>t.ok));return X.low.length?[esc(c.k)+': '+v4Joined(X.low)+' ('+v4Num(X.low[0].score)+')']:[]}):[];
  return (ok?v4Hint('Kelas tertinggi: '+v4Joined(E.best),'Skor '+v4Num(E.best[0].score)+'/100. '+(help.length?'Fokus sokongan: '+help.join('; ')+'.':'') ):v4Hint('Ranking / keutamaan kelas','Belum cukup perbezaan dalam kelas yang layak; tidak menetapkan kelas paling lemah.'))+
    (M.unranked.length?v4Hint('Kelas belum boleh diranking ('+M.unranked.length+')',M.unranked.slice(0,10).map(c=>esc(c.k)+' ('+v4Pct(c.n,c.maks)+')').join(', ')+(M.unranked.length>10?' dan '+(M.unranked.length-10)+' lagi':'')+'. Lengkapkan penilaian setiap nilai.',true):'');
}
const V4 = {f:'',core:'',confirm:'',raw:null,serial:0,model:null};
const v4Active = ()=>!!(S.mula?.saya.urus&&S.tab==='pantau'&&S.pv==='analisis'&&!S.hF);
function v4Ctx(){
  const C=v4Config(K()),s=sesiKini(),prior=v4Prior(s.id,K().sesi);
  const ck=prior?JSON.stringify([C.sig,s.id,s.buka,s.tutup,prior.id,prior.buka,prior.tutup]):'';
  return {C,s,prior,ck,confirmed:!!ck&&V4.confirm===ck,f:V4.f,identity:JSON.stringify([C.sig,s.id,s.buka,s.tutup,prior?.id,prior?.buka,prior?.tutup,V4.f,V4.confirm])};
}
function v4Still(ctx){try{return v4Active()&&v4Ctx().identity===ctx.identity;}catch(e){return false;}}
async function v4Fetch(ctx,force=false){
  const rawKey=JSON.stringify([ctx.C.sig,ctx.s.id,ctx.s.buka,ctx.s.tutup,ctx.prior?.id,ctx.confirmed]);
  if(!force&&V4.raw?.key===rawKey)return V4.raw;
  // Read fresh config and role before querying aggregate data; never export with outdated settings.
  const fresh=await panggilAsal('mula');
  if(!fresh.saya?.urus)throw Error('Akses penyelaras tidak lagi tersedia.');
  const freshC=v4Config(fresh.konfig),freshS=fresh.konfig.sesi.find(s=>s.id===ctx.s.id),freshP=v4Prior(ctx.s.id,fresh.konfig.sesi);
  if(freshC.sig!==ctx.C.sig||!freshS||JSON.stringify([freshS.buka,freshS.tutup,freshS.status,freshP?.id,freshP?.buka,freshP?.tutup])!==JSON.stringify([ctx.s.buka,ctx.s.tutup,ctx.s.status,ctx.prior?.id,ctx.prior?.buka,ctx.prior?.tutup]))throw Error('Tetapan atau status sesi telah berubah. Muat semula halaman sebelum membuat analisis.');
  if(!v4Still(ctx))throw Error('Pilihan analisis telah berubah.');
  const R=await panggilAsal('ringkasan',{sesi:ctx.s.id});
  if(R.sesi?.id!==ctx.s.id||R.sesi?.status!==ctx.s.status)throw Error('Sesi ringkasan tidak sepadan. Muat semula halaman.');
  if(!v4Still(ctx))throw Error('Pilihan analisis telah berubah.');
  let prev=null,warning='';
  if(ctx.confirmed&&ctx.prior&&R.sesi.status!=='belum'){
    try {
      prev=await panggilAsal('ringkasan',{sesi:ctx.prior.id});
      if(prev.sesi?.id!==ctx.prior.id||prev.sesi?.status!=='tutup')throw Error('Sesi perbandingan tidak sepadan.');
    }catch(e){if(e.kod)throw e;prev=null;warning='Data sesi terdahulu tidak dapat disahkan. Analisis hanya untuk sesi dipilih.';}
  }
  return {key:rawKey,R,prev,warning,masa:masaAnalisis()};
}
function v4Pair(raw,ctx){
  const M=v4Model(raw.R,ctx.C,ctx.f);
  let prior=null, warning=raw.warning;
  if(raw.prev&&!M.belum){
    try{prior=v4Model(raw.prev,ctx.C,ctx.f);}
    catch(e){warning='Data sesi terdahulu tidak serasi dengan tetapan semasa. Analisis sesi dipilih sahaja.';}
  }
  const Q=v4Compare(M,prior,ctx.confirmed),note=warning||(!ctx.prior?'Tiada sesi terdahulu yang telah ditutup sebelum sesi ini.':!ctx.confirmed?'Sahkan tetapan yang sama untuk perbandingan sesi.':Q.note);
  return {M,P:Q.prior,note};
}
function v4Head(ctx,raw,ready){
  const L=raw?.R?.kelas||[];
  const tk=[...new Set(L.map(k=>k.t))].sort((a,b)=>a-b);
  const filters=L.length?'<select id="v4F" aria-label="Tapisan kelas"><option value="">Semua kelas</option>'+tk.map(t=>'<option value="t'+esc(t)+'"'+(V4.f==='t'+t?' selected':'')+'>'+esc(namaT(t))+'</option>').join('')+L.map(k=>'<option value="k'+esc(k.k)+'"'+(V4.f==='k'+k.k?' selected':'')+'>'+esc(k.k)+'</option>').join('')+'</select>':'';
  return '<h2>Analisis pembentukan karakter</h2><p class="sub">Semak perkembangan teras dan nilai murid. Untuk penyelaras dan pentadbir.</p>'+htmlPNav()+
    '<div class="alat v4-tools">'+htmlSesi()+filters+'<span class="sp"></span><button class="btn" data-x="v4Muat" type="button">Muat semula</button><button class="btn b" data-x="v4Pdf" type="button"'+(ready?'':' disabled')+'>↓ PDF analisis penuh</button></div>'+
    (ctx.prior?'<div class="v4-compare"><label><input type="checkbox" id="v4Compare"'+(ctx.confirmed?' checked':'')+'> Bandingkan dengan '+esc(ctx.prior.nama)+' — saya sahkan teras, nilai dan skala tidak berubah antara kedua-dua sesi.</label><small>Sejarah tetapan lama tidak disimpan dalam ringkasan. Sahkan hanya jika benar; jika tidak, analisis sesi semasa sahaja.</small></div>':'');
}
function v4Panel(t,sub,body,cls=''){return '<section class="v4-panel '+cls+'"><h3>'+t+'</h3>'+(sub?'<p class="v4-sub">'+sub+'</p>':'')+body+'</section>';}
function v4Dashboard(M,P,note,masa){
  const I=v4Meaning(M,P);
  const core= M.school.T.find(t=>t.id===V4.core)||M.school.T[0]; V4.core=core.id;
  const top=v4Slice(M.school.T,4).map(rows=>v4CoreChart(M,P,rows,true)).join('');
  const summaries=v4Hint('Teras paling kukuh',I.b)+v4Hint('Teras paling perlu perhatian',I.l,true)+(P?v4Hint('Perubahan terbesar',I.gain):'');
  const ranks=v4RankChart(M,M.ranked), heat=v4Heat(M,M.ranked.concat(M.unranked),M.school.T,'T');
  const chips='<div class="v4-chips">'+M.school.T.map(t=>'<button type="button" data-x="v4Teras" data-v="'+esc(t.id)+'" aria-pressed="'+(t.id===core.id)+'">'+esc(t.nama)+'</button>').join('')+'</div>';
  const V=core.vals,ex=v4Extremes(V.filter(v=>v.cover>=.8));
  const context=ex.low.length?v4Hint('Fokus nilai: '+v4Joined(ex.low),v4Num(ex.low[0].score)+'/100 dalam teras '+esc(core.nama)+'. Gunakan sebagai panduan aktiviti dan bimbingan.'):v4Hint('Fokus nilai','Belum cukup perbezaan nilai untuk menetapkan keutamaan. Semak data yang belum lengkap.');
  return '<div class="v4">'+v4Notice(M,P,note)+v4Metrics(M,P)+'<div class="v4-grid v4-main">'+v4Panel('Perkembangan '+M.C.ts.length+' TERAS','Indeks /100 · Tekan teras untuk melihat nilai berkaitan.',top+v4Hint('Apa yang guru perlu tahu',I.lead))+
    v4Panel('Profil teras','Gambaran keseimbangan (0–100), bukan penentuan ranking.',v4Radar(M,P)+summaries)+'</div>'+
    '<div class="v4-grid">'+v4Panel('Kedudukan kelas','Indeks teras sama berat · hanya kelas dengan data mencukupi.',ranks+v4RankNote(M))+v4Panel('Peta prestasi kelas × teras','Skor /100; kelas yang belum cukup data dilabel.',heat)+'</div>'+
    '<div class="v4-grid" id="v4Detail">'+v4Panel('Perincian nilai','Nilai mengikut teras yang dipilih.',chips+v4Values(M,P,V)+context)+v4Panel('Agihan tahap amalan','Agihan tahap berdasarkan penilaian sesi dipilih.',v4Slice(M.school.T,4).map(rows=>v4Stack(M,rows)).join('')+v4Coverage(M,M.school.T))+'</div>'+
    '<details class="v4-panel"><summary>Perincian nilai mengikut kelas</summary>'+v4Heat(M,M.ranked.concat(M.unranked),V,'V')+'</details>'+
    '<p class="v4-sub">Indeks dalaman cadangan, bukan markah atau gred rasmi KPM. Tahap ditukar ke skala 0–100; purata nilai sama berat membentuk teras, setiap teras sama berat. Ranking: minimum 90% keseluruhan dan 80% setiap nilai; skor dibundarkan 1 perpuluhan, seri berkongsi kedudukan. Data penilaian slip (tahap guru kelas / tahap cadangan harian), bukan kadar penghantaran laporan harian. Paparan disemak '+esc(masa)+'.</p></div>';
}
async function lukisV4(force=false){
  if(!v4Active())return;
  let ctx;const serial=++V4.serial;
  try{ctx=v4Ctx();}catch(e){$('#view').innerHTML=htmlPNav()+'<div class="msg no">'+esc(e.message)+'</div>';return;}
  const still=()=>serial===V4.serial&&v4Still(ctx);
  // Retain controls while fetching to allow switching tabs and sessions; no old response may repaint a newer view.
  $('#view').innerHTML=v4Head(ctx,V4.raw,false)+'<div class="muat"><span class="spin"></span>Memuatkan analisis prestasi...</div>';
  try{
    const raw=await v4Fetch(ctx,force);
    if(!still())return;
    V4.raw=raw;
    const {M,P,note}=v4Pair(raw,ctx);V4.model={M,P,note,masa:raw.masa};
    if(M.belum){$('#view').innerHTML=v4Head(ctx,raw,false)+'<div class="msg amb">Sesi ini belum dibuka. Tiada skor prestasi atau ranking sehingga sesi bermula.</div>';return;}
    $('#view').innerHTML=v4Head(ctx,raw,true)+v4Dashboard(M,P,note,raw.masa);
  }catch(e){if(still())$('#view').innerHTML=v4Head(ctx,V4.raw,false)+'<div class="msg no">'+esc(e.message)+'</div><button type="button" class="btn" data-x="v4Muat">Cuba lagi</button>';}
}
function v4ChooseCore(id){
  if(!v4Active()||!V4.model||!V4.model.M.school?.T.some(t=>t.id===id))return;
  V4.core=id;
  const {M,P,note,masa}=V4.model,el=$('.v4');if(!el)return;
  // Replace only detail so user keeps position and can choose other teras.
  const temp=document.createElement('div');temp.innerHTML=v4Dashboard(M,P,note,masa);
  const old=$('#v4Detail'),next=temp.querySelector('#v4Detail');if(old&&next)old.replaceWith(next);
  const oldD=$('.v4 details'),newD=temp.querySelector('details');if(oldD&&newD)oldD.replaceWith(newD);
  const d=$('#v4Detail');if(d?.scrollIntoView)d.scrollIntoView({block:'start'});
}
function v4PageList(M){
  const T=v4Slice(M.school.T,4), V=v4Slice(M.school.V,M.school.V.some(v=>v.nama.length>44||v.teras.length>30)?10:14);
  const ranked=M.ranked, all=ranked.concat(M.unranked),pages=[];
  T.forEach(rows=>pages.push({type:'core',rows}));
  // Each page pairs rank chart and heatmap for the classes in the same slice, including unranked.
  v4Slice(all,7).forEach(classes=>T.forEach(rows=>pages.push({type:'class',classes,rows})));
  T.forEach(rows=>pages.push({type:'stack',rows}));
  V.forEach(rows=>pages.push({type:'value',rows}));
  v4Slice(all,6).forEach(classes=>V.forEach(rows=>pages.push({type:'heat',classes,rows})));
  // Preserve the staged detailed taburan and progress appendix.
  halamanAnalisis(M.A).forEach(p=>pages.push({type:'appendix',page:p}));
  return pages;
}
function v4PdfPage(M,P,note,page,no,total,logo,masa){
  if(page.type==='appendix')return htmlPdfAnalisis(M.A,page.page,no,total,logo,masa);
  const I=v4Meaning(M,P);
  const title={core:'Bagaimana perkembangan teras karakter?',class:'Kelas mana perlu diberi perhatian?',stack:'Sejauh mana nilai menjadi amalan?',value:'Perkembangan setiap nilai mengikut teras',heat:'Perincian nilai mengikut kelas'}[page.type];
  let body='';
  if(page.type==='core'){
    body=v4Metrics(M,P)+'<div class="v4-grid v4-main">'+v4Panel('Prestasi teras','Indeks /100',v4CoreChart(M,P,page.rows))+v4Panel('Ringkasan','',v4Hint('Teras paling kukuh',I.b)+v4Hint('Teras paling perlu perhatian',I.l,true)+(P?v4Hint('Perubahan terbesar',I.gain):''))+'</div>'+v4Hint('Apa yang guru perlu tahu',I.lead);
  }else if(page.type==='class'){
    const rr=page.classes.filter(c=>c.eligible);
    body='<div class="v4-grid">'+v4Panel('Kedudukan kelas','Indeks teras sama berat',v4RankChart(M,rr)+(rr.length?'':'<p>Tiada kelas layak pada halaman ini.</p>'))+v4Panel('Prestasi teras setiap kelas','Skor /100',v4Heat(M,page.classes,page.rows,'T'))+'</div>'+v4RankNote({...M,unranked:page.classes.filter(c=>!c.eligible)});
  }else if(page.type==='stack'){
    const a=M.C.sk.map((_,i)=>v4Sum(M.school.T.map(t=>t.a[i])));
    body='<div class="v4-grid v4-main">'+v4Panel('Agihan tahap amalan','Rekod nilai-murid yang dinilai',v4Stack(M,page.rows))+v4Panel('Liputan dan agihan keseluruhan','',v4Coverage(M,page.rows)+'<div class="v4-table"><table><thead><tr><th>Tahap</th><th>Rekod</th><th>%</th></tr></thead><tbody>'+a.map((v,i)=>'<tr><th>'+esc(M.C.sk[i])+'</th><td>'+v+'</td><td>'+v4Pct(v,M.school.n)+'</td></tr>').join('')+'</tbody></table></div>')+'</div>';
  }else if(page.type==='value'){
    const E=v4Extremes(M.school.V.filter(v=>v.cover>=.8));
    body=v4Hint('Nilai untuk diberi perhatian',E.low.length?v4Joined(E.low)+' · '+v4Num(E.low[0].score)+'/100':'Belum cukup data yang boleh dibezakan.')+v4Values(M,P,page.rows);
  }else{
    const E=v4Extremes(M.ranked),focus=E.low.flatMap(c=>v4Extremes(c.T.filter(t=>t.ok)).low.map(t=>{const V=v4Extremes(t.vals.filter(v=>v.cover>=.8));return esc(c.k)+' / '+esc(t.nama)+(V.low.length?': '+v4Joined(V.low):'');}));
    body=v4Hint('Cadangan fokus bimbingan',focus.length?focus.slice(0,3).join('; '):'Belum cukup perbandingan untuk menetapkan kelas dan nilai paling rendah.')+v4Heat(M,page.classes,page.rows,'V');
  }
  return '<div class="slipL krAnalisis v4 v4-paper"><div class="ph"><img src="'+esc(logo)+'" alt=""><div><div class="s-sek">'+SEKOLAH+'</div><h1>'+title+'</h1><div class="sb">'+esc(M.sesi.nama)+' · '+esc(M.skop)+' · '+esc(M.A.status)+'</div></div></div>'+v4Notice(M,P,note)+body+'<p class="v4-sub">Indeks dalaman sekolah, bukan markah rasmi KPM. Minimum ranking: 90% liputan keseluruhan dan 80% setiap nilai; nilai belum dinilai tidak dikira sifar. Perbandingan adalah agregat sesi, bukan bukti sebab-akibat.</p><div class="an-kaki"><span>Disemak '+esc(masa)+' · Untuk kegunaan penyelaras / pentadbir · Tiada nama murid</span><b>'+no+' / '+total+'</b></div></div>';
}
async function pdfV4(btn){
  if(pdfSibuk||!v4Active())return;
  let ctx;try{ctx=v4Ctx();}catch(e){return void toast(e.message,'no');}
  pdfSibuk=true;sibuk(btn,true);const t0=toast('Menyemak data terkini dan menyediakan PDF...'),root=$('#pdfStage');
  try{
    const raw=await v4Fetch(ctx,true);
    if(!v4Still(ctx))throw Error('Pilihan laporan berubah. Pilih semula.');
    const {M,P,note}=v4Pair(raw,ctx);
    if(M.belum)throw Error('Sesi belum dibuka.');
    // If comparison was requested but read failed, make the fallback explicit in every page.
    await sediaPdf();const logo=await logoData();
    try{if(document.fonts?.ready)await document.fonts.ready;}catch(e){}
    if(!v4Still(ctx))throw Error('Pilihan laporan berubah. Pilih semula.');
    const pages=v4PageList(M),{jsPDF}=window.jspdf,pdf=new jsPDF({unit:'mm',format:'a4',orientation:'landscape',compress:true});
    for(let i=0;i<pages.length;i++){
      if(!v4Still(ctx))throw Error('Pilihan laporan berubah. PDF tidak disimpan.');
      if(t0)t0.textContent='Menjana analisis '+(i+1)+' / '+pages.length+'...';
      await halamanPdf(pdf,root,v4PdfPage(M,P,note,pages[i],i+1,pages.length,logo||LOGO,raw.masa),true,i===0,logo);
    }
    if(!v4Still(ctx))throw Error('Pilihan laporan berubah. PDF tidak disimpan.');
    pdf.save(failNama('Analisis_karakter_'+M.sesi.nama+'_'+M.skop)+'.pdf');
    toast('PDF analisis dimuat turun ('+pages.length+' muka surat).'+(ctx.confirmed&&!P?' Perbandingan tidak tersedia; sesi dipilih sahaja.':''));
  }catch(e){toast('PDF analisis tidak dijana: '+(e.message||'Semak sambungan dan cuba lagi.'),'no');}
  finally{if(t0)t0.remove();root.className='';root.innerHTML='';pdfSibuk=false;sibuk(btn,false);}
}

function csvRingkasan() {
  const R = S.rk, sk = K().skala, nv = semuaNilai();
  const rows = [['Kelas', 'Tingkatan', 'Guru kelas', 'Murid', 'Lengkap', 'Separuh', 'Teras', 'Nilai'].concat(sk.map((x, i) => (i + 1) + ' ' + x))];
  R.kelas.forEach(k => nv.forEach(v => { const a = k.taburan[v.id] || []; rows.push([k.k, k.t, k.gk.join(' / '), k.bil, k.siap, k.separuh, v.teras, v.nama].concat(sk.map((x, i) => a[i] || 0))); }));
  simpanCsv(failNama('Ringkasan_karakter_' + R.sesi.nama) + '.csv', rows);
}
async function lukisGridH(paksa) {
  if(S.tab!=='pantau'||S.pv!=='laksana')return;
  if (!S.gBulan) S.gBulan = String(S.mula.hari || '').slice(0, 7);
  if (paksa || !S.g || S.g.bulan !== S.gBulan) {
    $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan rekod pelaksanaan...</div>';
    try { const bulan=S.gBulan,G=(await panggil('gridHarian', { bulan })).grid; if(S.tab!=='pantau'||S.pv!=='laksana'||S.gBulan!==bulan)return; S.g=G; }
    catch (e) { if(S.tab!=='pantau'||S.pv!=='laksana')return; $('#view').innerHTML = `<h2>Pantau</h2>${htmlPNav()}<div class="msg no">${esc(e.message)}</div>`; return; }
  }
  const G = S.g;
  let h = htmlIntro('Pantau', 'Laporan harian setiap kelas bagi bulan dipilih. Tekan petak untuk butiran atau untuk mengisi bagi pihak guru.',
    `<p>&#10003; dilaksanakan, &#10007; tidak dilaksanakan, &ndash; belum diisi, R guru relief. Petak kosong bermaksud tiada kelas dalam jadual aSc atau tingkatan tersebut tiada sesi. Rujuk senarai tarikh pengecualian di bawah.</p>${G.waktu ? `<p>Sesi dipadankan dengan waktu ${G.waktu.n} dalam jadual aSc (${esc(G.waktu.mula)} hingga ${esc(G.waktu.tamat)}).</p>` : ''}`, true);
  h += htmlPNav();
  h += `<div class="alat"><input type="month" id="gBulan" value="${esc(G.bulan)}" aria-label="Bulan"><span class="aksi"><button class="btn" type="button" data-x="gMuat">Muat semula</button>${htmlMenu('Muat turun', '<button type="button" data-x="gPdf">PDF bulanan</button><button type="button" data-x="gCsv">CSV (Excel)</button>')}</span></div>`;
  h += htmlPengecualian(G.tiada, G.hariIni, G.takwimSah);
  if (!G.konfig.mula) return void ($('#view').innerHTML = h + '<div class="msg amb">Laporan harian belum bermula. Tetapkan tarikh mula dalam Tetapan.</div>');
  if (!G.jadual) h += '<div class="msg amb">Jadual waktu aSc belum dimuat naik dalam Jadual Relief, jadi guru bagi setiap kelas belum diketahui.</div>';
  else if (!G.waktu) h += `<div class="msg amb">Tiada waktu dalam jadual aSc yang meliputi ${esc(G.konfig.masa)}. Semak masa sesi dalam Tetapan.</div>`;
  if (!G.hari.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada hari sesi dalam bulan ini.</div>');
  const tot = G.kelas.reduce((a, k) => { const j = G.kelasJ[k]; return { j: a.j + j.j, ya: a.ya + j.ya, tidak: a.tidak + j.tidak, belum: a.belum + j.belum }; }, { j: 0, ya: 0, tidak: 0, belum: 0 });
  h += `<div class="ringkas"><div><b>${G.hari.length}</b><span>hari sesi</span></div><div><b>${tot.ya}</b><span>dilaksanakan</span></div><div><b>${tot.tidak}</b><span>tidak dilaksanakan</span></div><div><b>${tot.belum}</b><span>belum diisi</span></div><div><b>${tot.j ? Math.round(tot.ya * 100 / tot.j) : 0}%</b><span>kadar pelaksanaan</span></div></div>`;
  h += htmlBelum(G);
  h += htmlGridJadual(G, false);
  h += '<div id="gDet"></div>';
  h += `<details class="sem"><summary>Mengikut guru (${G.guru.length})</summary><div class="tbw"><table><thead><tr><th class="nm">Guru</th><th class="c">Sesi</th><th class="c">Dilaksanakan</th><th class="c">Tidak</th><th class="c">Belum diisi</th><th class="c">Kadar</th></tr></thead><tbody>${G.guru.map(g => `<tr><td class="nm">${esc(g.n)}</td><td class="c">${g.j}</td><td class="c">${g.ya}</td><td class="c">${g.tidak}</td><td class="c${g.belum ? ' merahT' : ''}">${g.belum}</td><td class="c"><b>${g.j ? Math.round(g.ya * 100 / g.j) : 0}%</b></td></tr>`).join('') || '<tr><td colspan="6" class="lemah">Tiada rekod lagi.</td></tr>'}</tbody></table></div></details>`;
  $('#view').innerHTML = h;
  if (S.gSel) lukisDetG();
}
/** Siapa dan kelas mana yang belum mengisi laporan bulan ini, paling banyak dahulu. */
function htmlBelum(G) {
  const m = {};
  G.kelas.forEach(k => Object.keys(G.sel[k] || {}).forEach(t => {
    const c = G.sel[k][t]; if (!c || c.s !== 'belum') return;
    const nm = c.g.length ? c.g.join(', ') : 'Tiada guru dalam jadual';
    (m[nm] = m[nm] || []).push({ k, t });
  }));
  const L = Object.keys(m).map(n => ({ n, a: m[n].sort((x, y) => x.t < y.t ? -1 : 1) })).sort((x, y) => y.a.length - x.a.length || x.n.localeCompare(y.n));
  if (!L.length) return '<div class="msg ok">Semua laporan bulan ini sudah diisi.</div>';
  const MAX = 6, bil = L.reduce((s, x) => s + x.a.length, 0);
  const baris = x => `<li><b>${esc(x.n)}</b> &middot; ${x.a.length} laporan<span class="lemah">${x.a.slice(0, 6).map(y => esc(y.k) + ' ' + esc(tkh(y.t).replace(/ \d{4}$/, ''))).join(', ')}${x.a.length > 6 ? ', ...' : ''}</span></li>`;
  return `<div class="kad belum"><h3 class="bhg" style="margin-top:0">Belum diisi (${bil})</h3><ul>${L.slice(0, MAX).map(baris).join('')}</ul>${L.length > MAX ? `<details class="sem"><summary>${L.length - MAX} guru lagi</summary><ul>${L.slice(MAX).map(baris).join('')}</ul></details>` : ''}</div>`;
}
function simbolH(c) { return !c ? '' : c.s === 'ya' ? '&#10003;' : c.s === 'tidak' ? '&#10007;' : '&ndash;'; }
function lukisDetG() {
  const d = $('#gDet'); if (!d || !S.gSel) return;
  const G = S.g, c = G.sel[S.gSel.k] && G.sel[S.gSel.k][S.gSel.t], r = c && c.r;
  let h = `<div class="kad det"><div class="alat" style="margin:0 0 8px"><h3 style="margin:0">${esc(S.gSel.k)}, ${esc(tkh(S.gSel.t))}</h3><span class="sp"></span><button class="btn s" type="button" data-x="gTutup">Tutup</button></div>`;
  h += `<p style="margin:0 0 6px">Guru: <b>${esc(c && c.g.length ? c.g.join(', ') : 'tiada dalam jadual')}</b>${c && c.rl ? ' <span class="pill">Relief</span>' : ''}</p>`;
  h += `<p style="margin:0 0 6px">${htmlStatusH(r, false)}</p>`;
  if (r) {
    if (r.status === 'ya') h += `<p style="margin:0 0 6px">Nilai: ${esc(r.nilai.map(namaNilaiT).join(', '))}<br>Aktiviti: ${esc(r.aktiviti)}${r.hadir !== '' ? ' &middot; ' + esc(r.hadir) + ' murid hadir' : ''} &middot; ${r.bilSkor || 0} murid diberi skor</p>`;
    if (r.catatan) h += `<p style="margin:0 0 6px">Catatan: ${esc(r.catatan)}</p>`;
    h += `<p class="lemah" style="margin:0 0 8px">Diisi oleh ${esc(r.oleh)} pada ${esc(tkh(String(r.masa).slice(0, 10)))} ${esc(String(r.masa).slice(11, 16))}${r.lewat ? ' (lewat)' : ''}</p>`;
    h += htmlSemak(r, S.gSel.t, S.gSel.k);
  }
  h += `<div class="alat" style="margin:0">${r && r.gambar ? `<button class="btn s" type="button" data-x="hLihatG" data-t="${esc(S.gSel.t)}" data-k="${esc(S.gSel.k)}">Lihat gambar</button>` : ''}<button class="btn s b" type="button" data-x="gIsi">${r ? 'Kemas kini bagi pihak guru' : 'Isi bagi pihak guru'}</button></div><div id="hGb"></div></div>`;
  d.innerHTML = h;
}
function htmlGridJadual(G, cetak) {
  let h = `<div class="${cetak ? '' : 'tbw '}gh"><table class="gridH"><thead><tr><th>Kelas</th>${G.hari.map(d => `<th class="c"><span>${esc(d.hari.slice(0, 3))}</span>${Number(d.t.slice(8))}</th>`).join('')}<th class="c">&#10003;</th><th class="c">%</th></tr></thead><tbody>`;
  G.kelas.forEach(k => {
    const j = G.kelasJ[k];
    h += `<tr><td class="nm">${esc(k)}</td>${G.hari.map(d => {
      const c = G.sel[k][d.t], cls = !c ? (d.depan ? 'dp' : '') : c.s, pilih = S.gSel && S.gSel.k === k && S.gSel.t === d.t;
      const isi = simbolH(c) + (c && c.rl ? '<sup>R</sup>' : '');
      return cetak ? `<td class="c ${cls}">${isi}</td>` : `<td class="c ${cls}${pilih ? ' pilih' : ''}"><button type="button" data-x="gSel" data-k="${esc(k)}" data-t="${esc(d.t)}"${d.depan ? ' disabled' : ''} aria-label="${esc(k + ' ' + d.t)}">${isi || '&nbsp;'}</button></td>`;
    }).join('')}<td class="c">${j.ya}/${j.j}</td><td class="c"><b>${j.j ? Math.round(j.ya * 100 / j.j) + '%' : '-'}</b></td></tr>`;
  });
  return h + '</tbody></table></div>';
}
function csvGridH() {
  const G = S.g, rows = [['Tarikh', 'Hari', 'Kelas', 'Guru', 'Relief', 'Status', 'Sebab', 'Nilai', 'Aktiviti', 'Murid hadir', 'Catatan', 'Diisi oleh', 'Masa diisi', 'Lewat']];
  G.hari.forEach(d => G.kelas.forEach(k => {
    const c = G.sel[k][d.t]; if (!c) return;
    const r = c.r || {};
    rows.push([d.t, d.hari, k, c.g.join(' / '), c.rl ? 'Ya' : '', c.s === 'ya' ? 'Dilaksanakan' : c.s === 'tidak' ? 'Tidak dilaksanakan' : 'Belum diisi', r.sebab || '',
      (r.nilai || []).map(namaNilaiH).join('; '), r.aktiviti || '', r.hadir ?? '', r.catatan || '', r.oleh || '', r.masa || '', r.lewat ? 'Ya' : '']);
  }));
  simpanCsv('Pelaksanaan_karakter_' + G.bulan + '.csv', rows);
}
function namaBulan(b) { const [y, m] = b.split('-').map(Number); return ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'][m - 1] + ' ' + y; }
function htmlPdfGrid(G, logo, bah, bil) {
  const tot = G.kelas.reduce((a, k) => { const j = G.kelasJ[k]; return { j: a.j + j.j, ya: a.ya + j.ya, tidak: a.tidak + j.tidak, belum: a.belum + j.belum }; }, { j: 0, ya: 0, tidak: 0, belum: 0 });
  const kep = `<div class="ph"><img src="${logo}" alt=""><div><div class="s-sek">${SEKOLAH}</div><h1>LAPORAN PELAKSANAAN PEMBENTUKAN KARAKTER</h1><div class="sb">${esc(namaBulan(G.bulan))} &middot; ${esc(G.konfig.masa)} hingga ${esc(G.konfig.tamat)} (${esc(hariSenarai(G.konfig.hari))})${bil > 1 ? ' &middot; muka surat ' + (bah + 1) + ' / ' + bil : ''}</div></div></div>`;
  if (bah === 0) {
    return `<div class="slipL">${kep}<p class="sb">${G.hari.length} hari sesi &middot; ${tot.ya} dilaksanakan, ${tot.tidak} tidak dilaksanakan, ${tot.belum} belum diisi &middot; kadar pelaksanaan ${tot.j ? Math.round(tot.ya * 100 / tot.j) : 0}%</p>${htmlGridJadual(G, true)}
      <p class="sb" style="margin-top:6px">&#10003; dilaksanakan &middot; &#10007; tidak dilaksanakan &middot; &ndash; belum diisi &middot; R guru relief &middot; petak kosong: tiada kelas dalam jadual pada waktu itu.</p>
      ${bil === 1 ? htmlTtH(G) : ''}</div>`;
  }
  return `<div class="slipL">${kep}<h2>Mengikut guru</h2><table><thead><tr><th>Guru</th><th>Sesi</th><th>Dilaksanakan</th><th>Tidak</th><th>Belum diisi</th><th>Kadar</th></tr></thead><tbody>${G.guru.map(g => `<tr><td>${esc(g.n)}</td><td>${g.j}</td><td>${g.ya}</td><td>${g.tidak}</td><td>${g.belum}</td><td>${g.j ? Math.round(g.ya * 100 / g.j) : 0}%</td></tr>`).join('')}</tbody></table>${htmlTtH(G)}</div>`;
}
function htmlTtH(G) {
  return `<div class="s-tt"><div><div class="s-gs"></div><b>${esc(S.mula.saya.nama)}</b><span>Disediakan oleh (penyelaras)</span></div><div><div class="s-gs"></div><b>${esc(G.pengetua || '')}</b><span>Disahkan oleh (Pengetua)</span></div><div><div class="s-gs"></div><b>&nbsp;</b><span>Tarikh</span></div></div>`;
}
async function pdfGridH(btn) {
  if (pdfSibuk) return;
  const G = S.g;
  pdfSibuk = true; sibuk(btn, true);
  const t0 = toast('Menyediakan PDF bulanan...'), root = $('#pdfStage');
  try {
    await sediaPdf();
    const logo = await logoData();
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    root.className = 'on slipM landskap';
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape', compress: true });
    const bil = G.guru.length ? 2 : 1;
    for (let i = 0; i < bil; i++) {
      root.innerHTML = htmlPdfGrid(G, logo || LOGO, i, bil);
      if (!logo) root.querySelectorAll('img').forEach(im => im.remove());
      await new Promise(r => setTimeout(r, 20));
      const el = root.firstElementChild, hh = Math.max(794, el.scrollHeight);
      const cv = await window.html2canvas(el, { scale: 2, width: 1123, height: hh, windowWidth: 1123, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
      if (i > 0) pdf.addPage('a4', 'landscape');
      const tinggi = Math.min(210, 297 * hh / 1123), lebar = tinggi < 210 ? 297 : 297 * 794 / hh;
      pdf.addImage(cv.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, lebar, tinggi, undefined, 'FAST');
      cv.width = cv.height = 0;
    }
    const nama = 'Pelaksanaan_karakter_' + G.bulan + '.pdf';
    pdf.save(nama); toast('PDF dimuat turun: ' + nama);
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { if (t0) t0.remove(); root.className = ''; root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}

/* ---------- Tetapan (penyelaras): satu halaman ---------- */
function salinKonfig() {
  const k = K(), hk = S.mula.harian;
  return { tingkatan: k.tingkatan.slice(), skala: k.skala.slice(), teras: JSON.parse(JSON.stringify(k.teras)), sesi: k.sesi.map(s => ({ id: s.id, nama: s.nama, buka: s.buka, tutup: s.tutup })),
    h: { mula: hk.mula, hari: hk.hari.slice(), masa: hk.masa, tamat: hk.tamat, tenggang: hk.tenggang, nilaiMaks: hk.nilaiMaks || 3, tiada: hk.tiada.map(x => ({ t: x.t, sebab: x.sebab })) }, _ubah: false };
}
function lukisTetapan() {
  if (!S.edit) S.edit = salinKonfig();
  const E = S.edit, H = E.h;
  let h = htmlIntro(`Tetapan ${S.mula.tahun}`, 'Satu tetapan untuk laporan harian dan laporan murid.',
    '<p>Penyelaras ialah guru dengan suis Urus pembentukan karakter dalam Senarai guru (Pangkalan data) (lalai: PK, PK Pentadbiran dan Pengetua). Teras dan nilai lalai diambil daripada ringkasan modul Pendidikan Karakter Kurikulum 2027; ubah mengikut panduan sekolah.</p><p>Guru bagi setiap kelas diambil daripada jadual waktu aSc pada masa mula sesi. Relief yang diterbitkan menggantikan guru asal.</p>');
  if (!K().disimpan) h += '<div class="msg amb">Tetapan ini belum disimpan. Peringatan di Ruang Guru hanya dihantar selepas tetapan disimpan dengan tarikh.</div>';
  if (!H.mula) h += '<div class="msg amb">Laporan harian belum bermula. Tiada tugasan atau peringatan sehingga tarikh mula ditetapkan dan disimpan.</div>';
  h += `<div class="tet ted"><h3 class="bhg">Laporan harian</h3><div class="kad"><div class="baris">
    <div><label class="f" for="eMula">Tarikh mula</label><input type="date" id="eMula" data-eh="mula" value="${esc(H.mula)}"></div>
    <div><label class="f" for="eMasa">Masa mula</label><input type="time" id="eMasa" data-eh="masa" value="${esc(H.masa)}"></div>
    <div><label class="f" for="eTamat">Masa tamat</label><input type="time" id="eTamat" data-eh="tamat" value="${esc(H.tamat)}"></div>
    <div><label class="f" for="eTg">Tempoh mengisi (hari sesi)</label><input type="number" id="eTg" data-eh="tenggang" min="0" max="10" value="${esc(H.tenggang)}" style="width:110px"></div>
    <div><label class="f" for="eNm">Nilai setiap sesi</label><select id="eNm" data-eh="nilaiMaks">${[1, 2, 3, 4, 5].map(n => `<option value="${n}"${Number(H.nilaiMaks) === n ? ' selected' : ''}>Paling banyak ${n}</option>`).join('')}</select></div></div>
    <p class="lemah" style="margin:8px 0 0">Guru memberi skor setiap murid bagi setiap nilai yang dipilih, jadi lebih sedikit nilai bermakna lebih cepat diisi. Laporan selepas tempoh mengisi ditanda lewat.</p>
    <label class="f" style="margin-top:14px">Hari sesi</label><div class="baris">${[1, 2, 3, 4, 5].map(d => `<label class="cb"><input type="checkbox" data-eh="hari" value="${d}"${H.hari.includes(d) ? ' checked' : ''}> ${HARI_N[d]}</label>`).join('')}</div></div>`;
  h += `<div class="kad"><h3>Pengecualian sesi tambahan</h3><div class="msg ok"><b>Disambungkan dengan Takwim Sekolah</b><br>Cuti umum, cuti sekolah dan hari tiada sesi dalam takwim dikecualikan secara automatik. Peperiksaan hanya mengecualikan tingkatan yang terlibat. Tiada laporan diwajibkan bagi tarikh dan tingkatan yang dikecualikan.</div><p class="lemah" style="margin:0 0 8px">Tambah tarikh di sini hanya jika sesi dibatalkan untuk semua tingkatan yang terlibat (contohnya program khas sekolah). Tidak perlu memasukkan semula tarikh yang sudah dikecualikan melalui takwim.</p>`;
  H.tiada.forEach((x, i) => { h += `<div class="row"><input type="date" data-eht="t" data-i="${i}" value="${esc(x.t)}" aria-label="Tarikh" style="flex:none"><input data-eht="sebab" data-i="${i}" value="${esc(x.sebab)}" maxlength="60" placeholder="Sebab, contohnya Hari Sukan" aria-label="Sebab"><button class="btn s no" type="button" data-x="buangTiada" data-i="${i}">Buang</button></div>`; });
  h += '<button class="btn s" type="button" data-x="tambahTiada">Tambah tarikh</button></div>';
  h += `<h3 class="bhg">Laporan murid</h3><div class="kad"><h3>Sesi laporan</h3><p class="lemah" style="margin:0 0 8px">Tarikh kosong bermaksud sentiasa dibuka. Tarikh tutup juga memisahkan skor harian: skor selepas tarikh tutup sesi pertama dikira untuk sesi seterusnya. Selepas ditutup, hanya penyelaras boleh membetulkan.</p>`;
  E.sesi.forEach((s, i) => { h += `<div class="ses"><input data-es="nama" data-i="${i}" value="${esc(s.nama)}" maxlength="60" aria-label="Nama sesi"><input type="date" data-es="buka" data-i="${i}" value="${esc(s.buka)}" aria-label="Tarikh buka"><input type="date" data-es="tutup" data-i="${i}" value="${esc(s.tutup)}" aria-label="Tarikh tutup"><button class="btn s no" type="button" data-x="buangSesi" data-i="${i}"${E.sesi.length > 1 ? '' : ' disabled'}>Buang</button></div>`; });
  h += `${E.sesi.length < 4 ? '<button class="btn s" type="button" data-x="tambahSesi">Tambah sesi</button>' : ''}</div>`;
  h += `<h3 class="bhg">Untuk kedua-duanya</h3><div class="kad"><h3>Tingkatan terlibat</h3><div class="baris">${[1, 2, 3, 4, 5, 6].map(t => `<label class="cb"><input type="checkbox" data-et="tk" value="${t}"${E.tingkatan.includes(t) ? ' checked' : ''}> ${namaT(t)}</label>`).join('')}</div><p class="lemah" style="margin:8px 0 0">Kurikulum 2027 bermula dengan Tingkatan 1 pada 2027.</p></div>`;
  h += `<div class="kad"><h3>Skala pemerhatian</h3><p class="lemah" style="margin:0 0 8px">Dari tahap paling rendah ke paling tinggi (2 hingga 6 tahap). Skala yang sama dipakai untuk skor harian.</p>`;
  E.skala.forEach((s, i) => { h += `<div class="row"><b style="width:20px">${i + 1}</b><input data-esk="${i}" value="${esc(s)}" maxlength="40" aria-label="Tahap ${i + 1}"><button class="btn s no" type="button" data-x="buangSkala" data-i="${i}"${E.skala.length > 2 ? '' : ' disabled'}>Buang</button></div>`; });
  h += `${E.skala.length < 6 ? '<button class="btn s" type="button" data-x="tambahSkala">Tambah tahap</button>' : ''}</div>`;
  h += `<div class="kad"><h3>Teras dan nilai</h3><p class="lemah" style="margin:0 0 8px">Nilai yang dibuang tidak memadam rekod lama; ia cuma tidak dipaparkan lagi.</p>`;
  E.teras.forEach((t, i) => {
    h += `<div class="blok"><div class="row"><input data-ett="${i}" value="${esc(t.nama)}" maxlength="40" aria-label="Nama teras"><button class="btn s no" type="button" data-x="buangTeras" data-i="${i}"${E.teras.length > 1 ? '' : ' disabled'}>Buang teras</button></div>`;
    t.nilai.forEach((v, j) => { h += `<div class="row" style="padding-left:18px"><input data-etv="${i}" data-j="${j}" value="${esc(v.nama)}" maxlength="60" aria-label="Nilai"><button class="btn s no" type="button" data-x="buangNilai" data-i="${i}" data-j="${j}"${t.nilai.length > 1 ? '' : ' disabled'}>Buang</button></div>`; });
    h += `<button class="btn s" type="button" data-x="tambahNilai" data-i="${i}" style="margin-left:18px">Tambah nilai</button></div>`;
  });
  h += '<button class="btn s" type="button" data-x="tambahTeras">Tambah teras</button></div>';
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanTet">Simpan tetapan</button><button class="btn" type="button" data-x="batalTet">Batal perubahan</button><span class="tanda" id="eTanda">${E._ubah ? 'Ada perubahan belum disimpan' : ''}</span></div></div>`;
  $('#view').innerHTML = h;
}
async function simpanTetapan(b) {
  const E = S.edit, H = E.h;
  if (E.sesi.some(s => !s.nama.trim())) return void toast('Setiap sesi perlu nama.', 'no');
  if (E.skala.some(s => !s.trim())) return void toast('Setiap tahap skala perlu nama.', 'no');
  if (E.teras.some(t => !t.nama.trim() || t.nilai.some(v => !v.nama.trim()))) return void toast('Isi nama setiap teras dan nilai, atau buang yang kosong.', 'no');
  if (!E.tingkatan.length) return void toast('Pilih sekurang-kurangnya satu tingkatan.', 'no');
  if (!H.hari.length) return void toast('Pilih sekurang-kurangnya satu hari sesi.', 'no');
  if (H.tiada.some(x => !x.t)) return void toast('Isi tarikh bagi setiap baris tiada sesi, atau buang baris kosong.', 'no');
  sibuk(b, true);
  try {
    await panggil('tetapan', {
      konfig: { tingkatan: E.tingkatan, skala: E.skala, teras: E.teras, sesi: E.sesi },
      harian: { mula: H.mula, hari: H.hari, masa: H.masa, tamat: H.tamat, tenggang: Number(H.tenggang), nilaiMaks: Number(H.nilaiMaks), tiada: H.tiada }
    });
    S.edit = null; S.kls = null; S.rk = null; S.h = null; S.g = null; V4.raw=null;V4.confirm='';V4.f='';V4.model=null;
    terima(await panggil('mula'));
    toast('Tetapan disimpan'); lukisTetapan();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function ubahTet(t) {
  if (!S.edit) return false;
  const E = S.edit;
  if (t.dataset.es) E.sesi[Number(t.dataset.i)][t.dataset.es] = t.value;
  else if (t.dataset.esk !== undefined) E.skala[Number(t.dataset.esk)] = t.value;
  else if (t.dataset.ett !== undefined) E.teras[Number(t.dataset.ett)].nama = t.value;
  else if (t.dataset.etv !== undefined) E.teras[Number(t.dataset.etv)].nilai[Number(t.dataset.j)].nama = t.value;
  else if (t.dataset.et === 'tk') E.tingkatan = $$('[data-et="tk"]').filter(c => c.checked).map(c => Number(c.value));
  else if (t.dataset.eh === 'hari') E.h.hari = $$('[data-eh="hari"]').filter(c => c.checked).map(c => Number(c.value));
  else if (t.dataset.eh) E.h[t.dataset.eh] = t.value;
  else if (t.dataset.eht) E.h.tiada[Number(t.dataset.i)][t.dataset.eht] = t.value;
  else return false;
  E._ubah = true;
  const tn = $('#eTanda'); if (tn) tn.textContent = 'Ada perubahan belum disimpan';
  return true;
}

/* ---------- Laporan harian: pelaksanaan dan skor murid ---------- */
function htmlStatusH(r, lewat) {
  if (!r) return `<span class="pill ${lewat ? 'merah' : 'amb'}">${lewat ? 'Belum diisi (lewat)' : 'Belum diisi'}</span>`;
  if (r.status === 'ya') return `<span class="pill ok">Dilaksanakan</span>${r.lewat ? ' <span class="pill">Diisi lewat</span>' : ''}`;
  return `<span class="pill merah">Tidak dilaksanakan</span>${r.sebab ? ' <span class="pill">' + esc(r.sebab) + '</span>' : ''}`;
}
// Senarai hanya daripada keputusan takwim pelayan, bukan anggaran tarikh dalam pelayar.
function htmlPengecualian(L, hariIni, takwimSah) {
  if (!Array.isArray(L) || L.some(x => !('sumber' in x))) return '<div class="msg amb">Senarai pengecualian mengikut tingkatan belum dapat disahkan. Semak semula selepas portal dikemas kini.</div>';
  const biasa = L.filter(x => x.sumber !== 'semak' && Array.isArray(x.tingkatan) && x.tingkatan.length);
  const semak = L.filter(x => x.sumber === 'semak');
  const gred = x => 'Tingkatan ' + x.tingkatan.join(', ');
  const sebab = x => esc(x.sebab) + ' (' + (x.sumber === 'tambahan' ? 'tambahan' : 'Takwim Sekolah') + ')';
  const hari = biasa.filter(x => x.t === hariIni);
  let h = '<div class="kad"><h3 style="margin-top:0">Tarikh tidak wajib laporan</h3><p class="lemah" style="margin:0 0 8px">Takwim Sekolah disambungkan. Laporan tidak wajib bagi tarikh dan tingkatan yang disenaraikan sahaja. Jika tingkatan anda masih ada sesi, laporan tetap wajib.</p>';
  if (takwimSah === false) h += '<div class="msg amb">Takwim hari ini belum dapat disahkan. Semak dengan penyelaras sebelum menganggap sesi dibatalkan.</div>';
  if (hari.length) h += '<div class="msg ok"><b>Hari ini: pengecualian sesi</b><br>' + hari.map(x => esc(gred(x)) + ' &middot; ' + sebab(x)).join('<br>') + '</div>';
  h += biasa.length ? '<details class="sem"><summary>Lihat tarikh tidak wajib (' + biasa.length + ' catatan)</summary><div class="tbw"><table><thead><tr><th>Tarikh</th><th>Tingkatan</th><th>Sebab</th></tr></thead><tbody>' + biasa.map(x => '<tr><td>' + esc(tkh(x.t)) + '</td><td>' + esc(gred(x)) + '</td><td>' + sebab(x) + '</td></tr>').join('') + '</tbody></table></div></details>' : '<p class="lemah">Tiada pengecualian disenaraikan bagi hari sesi dalam tempoh dipaparkan.</p>';
  if (semak.length) h += '<details class="sem"><summary>Peperiksaan yang perlu disahkan skop (' + semak.length + ')</summary><p class="lemah">Tajuk peperiksaan ini tidak menyatakan tingkatan dengan jelas. Laporan tidak dikecualikan secara automatik; rujuk penyelaras.</p><ul>' + semak.map(x => '<li>' + esc(tkh(x.t)) + ' &middot; ' + esc(x.sebab) + '</li>').join('') + '</ul></details>';
  return h + '</div>';
}
async function muatH() { S.h = (await panggil('harian')).harian; if (!S.h.murid) throw new Error(MSG_PELAYAN); return S.h; }
async function lukisHarian(paksa) {
  if (paksa || !S.h) {
    $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan laporan harian...</div>';
    try { await muatH(); }
    catch (e) { $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="hMuat">Cuba lagi</button>`; return; }
  }
  if (S.hF) return lukisBorangH();
  if (S.hv === 'senarai') return lukisSenarai(paksa);
  const H = S.h, k = H.konfig, nm = k.nilaiMaks || 3;
  let h = htmlIntro('Laporan harian', `Sesi ${esc(k.masa)} hingga ${esc(k.tamat)} (${esc(hariSenarai(k.hari))}). Isi pelaksanaan dan beri skor murid bagi nilai yang diterapkan.`,
    `<p>Kelas anda diambil daripada jadual waktu aSc pada waktu sesi. Jika ada relief yang diterbitkan, guru relief yang mengisi.</p>
     <p>Pilih paling banyak ${nm} nilai, kemudian beri skor 1 hingga ${skalaN()} kepada setiap murid yang hadir. Tekan Semua ${tahapLalai()} untuk memberi tahap yang sama kepada semua murid, kemudian tukar yang berbeza. Tandakan Tidak hadir bagi murid yang tiada. Skor ini menjadi tahap cadangan dalam laporan murid.</p>
     <p>Laporan yang diisi selepas ${esc(k.tenggang)} hari sesi ditanda lewat. Guru boleh mengisi sehingga 31 hari ke belakang.</p>
     <p>Tekan Laporan yang dihantar untuk melihat laporan yang sudah diisi dan memuat turun PDF.</p>`);
  h += `<div class="alat"><span class="sp"></span><button class="btn s" type="button" data-x="hSenarai">Laporan yang dihantar</button></div>`;
  h += htmlPengecualian(H.pengecualian, H.hariIni, H.takwimSah);
  if (!k.mula) {
    h += `<div class="msg amb">Laporan harian belum bermula. ${H.urus ? 'Tetapkan tarikh mula dalam tab Tetapan. Tiada tugasan atau peringatan dihantar sebelum itu.' : 'Penyelaras belum menetapkan tarikh mula.'}</div>`;
    return void ($('#view').innerHTML = h);
  }
  if (!H.jadual) {
    h += `<div class="msg amb">Jadual waktu aSc belum dimuat naik dalam Jadual Relief, jadi sistem belum tahu guru bagi setiap kelas.${H.urus ? ' Penyelaras masih boleh mengisi laporan dalam Pantau.' : ''}</div>`;
    return void ($('#view').innerHTML = h);
  }
  if (!H.waktu) h += `<div class="msg amb">Tiada waktu dalam jadual aSc yang meliputi ${esc(k.masa)}.${H.urus ? ' Semak masa sesi dalam Tetapan.' : ' Penyelaras perlu menyemak masa sesi.'}</div>`;
  else if (H.urus) h += `<p class="lemah" style="margin:-6px 0 12px">Waktu ${H.waktu.n} dalam jadual aSc (${esc(H.waktu.mula)} hingga ${esc(H.waktu.tamat)}). Mula ${esc(tkh(k.mula))}.</p>`;
  if (!H.sekolah) h += '<div class="msg">Hari ini bukan hari sesi Pembentukan Karakter.</div>';
  if (!H.tugas.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada kelas Pembentukan Karakter untuk anda dalam 10 hari sesi yang lepas.</div>');
  const baris = x => {
    const tanda = x.r ? htmlStatusH(x.r) : x.t === H.hariIni ? '<span class="pill amb">Hari ini</span>' : x.lewat ? '<span class="pill merah">Lewat</span>' : '<span class="pill amb">Belum diisi</span>';
    return `<button class="hr${!x.r && x.lewat ? ' lewat' : ''}" type="button" data-x="hBuka" data-t="${esc(x.t)}" data-k="${esc(x.kelas)}"><b>${esc(x.kelas)}</b><span class="hd">${esc(x.hari)}, ${esc(tkh(x.t))}${x.relief ? ' &middot; relief' : ''}</span><span class="hs">${tanda}</span></button>`;
  };
  const perlu = H.tugas.filter(x => !x.r), sudah = H.tugas.filter(x => x.r);
  h += `<h3>Perlu diisi (${perlu.length})</h3>`;
  h += perlu.length ? `<div class="hl">${perlu.map(baris).join('')}</div>` : '<div class="msg ok">Semua laporan anda sudah diisi. Terima kasih.</div>';
  if (sudah.length) h += `<details class="sem"><summary>Sudah diisi (${sudah.length})</summary><div class="hl">${sudah.map(baris).join('')}</div></details>`;
  $('#view').innerHTML = h;
}
function salinSkor(o) { const r = {}; Object.keys(o || {}).forEach(m => { r[m] = Object.assign({}, o[m]); }); return r; }
function bukaBorangH(x, dari) {
  const r = x.r || null;
  S.hF = { t: x.t, kelas: x.kelas, hari: x.hari || HARI_N[new Date(x.t + 'T00:00:00Z').getUTCDay()], relief: !!x.relief, guru: x.guru || [], lewat: !!x.lewat,
    murid: x.murid || S.h.murid[x.kelas] || [], dari: dari || 'saya', r,
    status: r ? r.status : '', nilai: r ? r.nilai.slice() : [], aktiviti: r ? r.aktiviti : '', sebab: r ? r.sebab : '', catatan: r ? r.catatan : '',
    skor: salinSkor(r && r.skor), th: r && r.th ? r.th.slice() : [], nota: Object.assign({}, r && r.nota), vi: 0, notaBuka: -1, tunjukKurang: false,
    adaGambar: !!(r && r.gambar), gambarBaru: '', buangGambar: false, ubah: false };
  lukisBorangH(); window.scrollTo(0, 0);
}
function lukisBorangH() {
  const F = S.hF, H = S.h, nm = H.konfig.nilaiMaks || 3;
  let h = `<div class="alat"><button class="btn s" type="button" data-x="hTutup">&lsaquo; ${F.dari === 'grid' ? 'Pantau' : 'Laporan harian'}</button><span class="sp"></span></div>
    <h2>${esc(F.kelas)}</h2><p class="sub">${esc(F.hari)}, ${esc(tkh(F.t))} &middot; ${esc(H.konfig.masa)} hingga ${esc(H.konfig.tamat)}${F.relief ? ' &middot; relief' : ''}${F.dari === 'grid' && F.guru.length ? ' &middot; guru ' + esc(F.guru.join(', ')) : ''}</p>`;
  if (F.dari === 'grid') h += '<div class="msg">Anda mengisi sebagai penyelaras. Nama anda direkodkan sebagai pengisi.</div>';
  if (F.r) h += `<div class="msg ok">Sudah diisi oleh ${esc(F.r.oleh)} pada ${esc(tkh(String(F.r.masa).slice(0, 10)))} ${esc(String(F.r.masa).slice(11, 16))}. Anda boleh mengemas kini. <button class="btn s" type="button" data-x="hPdf" style="margin-left:6px">PDF laporan ini</button></div>`;
  else if (F.lewat) h += '<div class="msg amb">Laporan ini sudah melepasi tempoh mengisi dan akan ditanda sebagai diisi lewat.</div>';
  h += `<div class="kad hf"><label class="f">Adakah sesi dilaksanakan?</label><div class="sk hs"><button type="button" data-x="hStatus" data-v="ya" aria-pressed="${F.status === 'ya'}">Ya, dilaksanakan</button><button type="button" data-x="hStatus" data-v="tidak" aria-pressed="${F.status === 'tidak'}">Tidak</button></div>`;
  if (F.status === 'tidak') {
    h += `<label class="f" for="hSebab" style="margin-top:14px">Sebab</label><select id="hSebab"><option value="">Pilih sebab</option>${H.sebab.map(s => `<option${s === F.sebab ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
  } else if (F.status === 'ya') {
    h += `<label class="f" style="margin-top:14px">Nilai yang diterapkan <span class="lemah" id="hNb">(${F.nilai.length} / ${nm})</span></label>`;
    K().teras.forEach(t => {
      h += `<div class="teras"><h4>${esc(t.nama)}</h4><div class="chips">${t.nilai.map(v => `<button type="button" data-x="hNilai" data-v="${esc(v.id)}" aria-pressed="${F.nilai.includes(v.id)}">${esc(v.nama)}</button>`).join('')}</div></div>`;
    });
    h += '</div><div class="kad hf" id="hSkor"></div><div class="kad hf">';
    h += `<label class="f" for="hAkt">Aktiviti</label><select id="hAkt"><option value="">Pilih aktiviti</option>${H.aktiviti.map(s => `<option${s === F.aktiviti ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
  }
  if (F.status) {
    h += `<label class="f" for="hCat" style="margin-top:14px">Catatan ${F.status === 'tidak' && F.sebab === 'Lain-lain' ? '(wajib untuk Lain-lain)' : '(pilihan)'}</label><textarea id="hCat" maxlength="${H_CATATAN_MAKS}" placeholder="${F.status === 'ya' ? 'Contoh: Murid berkongsi pengalaman membantu keluarga.' : 'Sebab ringkas'}">${esc(F.catatan)}</textarea><div class="lemah" id="hCn">${F.catatan.length} / ${H_CATATAN_MAKS}</div>`;
    h += '<label class="f" style="margin-top:14px">Gambar bukti (pilihan, satu gambar)</label><div class="gb">';
    if (F.gambarBaru) h += `<img src="${F.gambarBaru}" alt="Gambar baharu"><button class="btn s no" type="button" data-x="hBuangBaru">Buang gambar ini</button>`;
    else if (F.adaGambar && !F.buangGambar) h += `<span class="pill ok">Gambar sudah dimuat naik</span><button class="btn s" type="button" data-x="hLihatG" data-t="${esc(F.t)}" data-k="${esc(F.kelas)}">Lihat</button><button class="btn s no" type="button" data-x="hBuangG">Buang</button><label class="btn s">Tukar<input type="file" accept="image/*" id="hFail" hidden></label>`;
    else h += `<label class="btn s">Pilih gambar<input type="file" accept="image/*" id="hFail" hidden></label>${F.buangGambar ? '<span class="lemah">Gambar lama akan dibuang semasa disimpan.</span>' : '<span class="lemah">Gambar dikecilkan secara automatik sebelum dihantar.</span>'}`;
    h += '</div>';
  }
  h += '</div><div id="hGb"></div>';
  h += `<div class="melekat"><button class="btn b" type="button" data-x="hSimpan"${F.status ? '' : ' disabled'}>Simpan laporan</button><span class="tanda" id="hTanda">${F.ubah ? 'Ada perubahan belum disimpan' : ''}</span></div>`;
  $('#view').innerHTML = h;
  lukisSkor();
}
const kecil = () => !!(window.matchMedia && window.matchMedia('(max-width: 640px)').matches);
const hadirH = F => F.murid.filter(m => !F.th.includes(m));
const lengkapH = (F, m) => F.nilai.every(v => (F.skor[m] || {})[v] >= 1);
function tandaUbahH() { S.hF.ubah = true; const t = $('#hTanda'); if (t) t.textContent = 'Ada perubahan belum disimpan'; }
/** Bahagian skor murid: jadual di skrin lebar, satu nilai pada satu masa di telefon. */
function lukisSkor() {
  const box = $('#hSkor'), F = S.hF; if (!box || !F || F.status !== 'ya') return;
  const sk = K().skala, nv = F.nilai, M = F.murid, tl = tahapLalai();
  let h = '<div class="skh"><b>Skor murid</b>';
  if (!nv.length) return void (box.innerHTML = h + '</div><p class="lemah" style="margin:6px 0 0">Pilih nilai di atas dahulu, kemudian beri skor setiap murid.</p>');
  if (!M.length) return void (box.innerHTML = h + '</div><div class="msg amb" style="margin:8px 0 0">Senarai murid kelas ini belum ada dalam portal, jadi skor tidak dapat diberi. Laporan pelaksanaan masih boleh disimpan.</div>');
  const hadir = hadirH(F), siap = hadir.filter(m => lengkapH(F, m)).length;
  h += `<span class="lemah" id="hSkN">${siap} / ${hadir.length} murid lengkap${F.th.length ? ' &middot; ' + F.th.length + ' tidak hadir' : ''}</span></div>`;
  h += `<div class="legend">${sk.map((x, i) => `<span><b>${i + 1}</b> ${esc(x)}</span>`).join('')}</div>`;
  const btnL = (i, v) => sk.map((x, j) => `<button type="button" data-x="hSkor" data-m="${i}" data-v="${esc(v)}" data-l="${j + 1}" aria-pressed="${(F.skor[M[i]] || {})[v] === j + 1}" title="${esc(x)}">${j + 1}</button>`).join('');
  const nota = i => F.notaBuka === i ? `<div class="nota"><input data-nota="${i}" maxlength="${NOTA_MAKS}" value="${esc(F.nota[M[i]] || '')}" placeholder="Nota ringkas untuk guru kelas, contohnya membantu rakan" aria-label="Nota ${esc(M[i])}"></div>` : '';
  const alatM = (i, ab) => `<button class="ik${F.nota[M[i]] ? ' ada' : ''}" type="button" data-x="hNota" data-m="${i}" title="Nota untuk guru kelas" aria-label="Nota ${esc(M[i])}">&#9998;</button><button class="thb" type="button" data-x="hTh" data-m="${i}" aria-pressed="${ab}">Tidak hadir</button>`;
  if (kecil()) {
    if (F.vi >= nv.length) F.vi = 0;
    const v = nv[F.vi];
    if (nv.length > 1) h += `<div class="seg" role="group" aria-label="Nilai">${nv.map((x, i) => `<button type="button" data-x="hVi" data-i="${i}" aria-pressed="${i === F.vi}">${esc(namaNilai(x))}</button>`).join('')}</div>`;
    h += `<div class="alat" style="margin:8px 0"><b>${esc(namaNilai(v))}</b><span class="sp"></span><button class="btn s" type="button" data-x="hSemua" data-v="${esc(v)}">Semua ${tl}</button></div><div class="smL">`;
    M.forEach((m, i) => {
      const ab = F.th.includes(m), kr = F.tunjukKurang && !ab && !lengkapH(F, m);
      h += `<div class="sm${ab ? ' th' : ''}${kr ? ' kurang' : ''}"><div class="smn"><span>${i + 1}. ${esc(m)}</span>${alatM(i, ab)}</div>${ab ? '' : `<div class="sk n">${btnL(i, v)}</div>`}${nota(i)}</div>`;
    });
    h += '</div>';
    if (nv.length > 1 && F.vi < nv.length - 1) h += `<div class="alat" style="margin:10px 0 0"><span class="sp"></span><button class="btn s" type="button" data-x="hVi" data-i="${F.vi + 1}">Nilai seterusnya: ${esc(namaNilai(nv[F.vi + 1]))} &rsaquo;</button></div>`;
  } else {
    h += `<div class="tbw"><table class="skT"><thead><tr><th class="nm">Murid</th>${nv.map(v => `<th class="c"><span class="vn">${esc(namaNilai(v))}</span><button class="btn s" type="button" data-x="hSemua" data-v="${esc(v)}">Semua ${tl}</button></th>`).join('')}<th></th></tr></thead><tbody>`;
    M.forEach((m, i) => {
      const ab = F.th.includes(m), kr = F.tunjukKurang && !ab && !lengkapH(F, m);
      h += `<tr class="${ab ? 'th' : ''}${kr ? ' kurang' : ''}"><td class="nm">${i + 1}. ${esc(m)}</td>${ab ? `<td class="c lemah" colspan="${nv.length}">Tidak hadir</td>` : nv.map(v => `<td class="c"><div class="sk n">${btnL(i, v)}</div></td>`).join('')}<td class="c al">${alatM(i, ab)}</td></tr>`;
      if (F.notaBuka === i) h += `<tr class="notaR"><td colspan="${nv.length + 2}">${nota(i)}</td></tr>`;
    });
    h += '</tbody></table></div>';
  }
  box.innerHTML = h;
  if (F.fokusNota) { F.fokusNota = false; const inp = $('[data-nota]', box); if (inp) inp.focus(); }
}
async function simpanH(b) {
  const F = S.hF;
  if (F.status === 'tidak' && !F.sebab) return void toast('Pilih sebab dahulu.', 'no');
  if (F.status === 'tidak' && F.sebab === 'Lain-lain' && !F.catatan.trim()) return void toast('Tulis sebab ringkas dalam catatan.', 'no');
  const d = { tarikh: F.t, kelas: F.kelas, status: F.status, catatan: F.catatan.trim() };
  if (F.status === 'ya') {
    if (!F.nilai.length) return void toast('Pilih sekurang-kurangnya satu nilai.', 'no');
    const hadir = hadirH(F), kurang = hadir.filter(m => !lengkapH(F, m));
    if (kurang.length) {
      F.tunjukKurang = true; lukisSkor();
      const el = $('#hSkor .kurang'); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center' });
      return void toast(kurang.length + ' murid belum diberi skor bagi semua nilai yang dipilih. Tandakan Tidak hadir bagi murid yang tiada.', 'no');
    }
    if (!F.aktiviti) return void toast('Pilih jenis aktiviti.', 'no');
    const skor = {}, nota = {};
    hadir.forEach(m => { skor[m] = {}; F.nilai.forEach(v => { skor[m][v] = F.skor[m][v]; }); });
    F.murid.forEach(m => { const x = String(F.nota[m] || '').trim(); if (x) nota[m] = x.slice(0, NOTA_MAKS); });
    Object.assign(d, { nilai: F.nilai, aktiviti: F.aktiviti, skor, th: F.th.filter(m => F.murid.includes(m)), nota });
  } else d.sebab = F.sebab;
  if (F.gambarBaru) d.gambar = F.gambarBaru; else if (F.buangGambar) d.buangGambar = true;
  sibuk(b, true);
  try {
    const r = await panggil('simpanHarian', d);
    const x = S.h.tugas.find(y => y.t === F.t && y.kelas === F.kelas); if (x) x.r = r.rekod;
    const dari = F.dari; S.hF = null; S.sl = null;
    if (dari === 'grid') { S.g = null; S.gSel = { k: d.kelas, t: d.tarikh }; }
    S.kls = null; S.rk = null;
    toast('Laporan harian disimpan'); lukis();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
async function isiDariGrid(b) {
  sibuk(b, true);
  try {
    if (!S.h) await muatH();
    const x = (await panggil('borangHarian', { tarikh: S.gSel.t, kelas: S.gSel.k })).borang;
    x.kelas = x.kelas || S.gSel.k;
    bukaBorangH(x, 'grid');
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function kecilkanGambar(file) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      try {
        const s = Math.min(1, GAMBAR_PX / Math.max(im.naturalWidth, im.naturalHeight));
        const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        let q = 0.8, d = c.toDataURL('image/jpeg', q);
        while (d.length > 1400000 && q > 0.35) { q -= 0.15; d = c.toDataURL('image/jpeg', q); }
        URL.revokeObjectURL(url); res(d);
      } catch (e) { rej(e); }
    };
    im.onerror = () => { URL.revokeObjectURL(url); rej(new Error('Fail ini bukan gambar yang boleh dibaca.')); };
    im.src = url;
  });
}
async function lihatGambarH(b) {
  sibuk(b, true);
  try {
    const r = await panggil('gambarHarian', { tarikh: b.dataset.t, kelas: b.dataset.k });
    const d = $('#hGb'); if (d) { d.innerHTML = `<div class="kad gbz"><img src="${r.data}" alt="Gambar pelaksanaan ${esc(b.dataset.k)}"><button class="btn s" type="button" data-x="hTutupG">Tutup gambar</button></div>`; d.scrollIntoView && d.scrollIntoView({ block: 'nearest' }); }
  } catch (e) { toast(e.message, 'no'); }
  sibuk(b, false);
}

/* ---------- Senarai laporan yang dihantar + PDF bukti pelaksanaan ---------- */
const SL_BAHAGIAN = 60;
function slKunci(x) { return x.t + '|' + x.kelas; }
function slBulanLalai() { return (S.mula.hari || '').slice(0, 7); }
async function muatSenarai(paksa) {
  const bulan = S.slBulan || slBulanLalai();
  if (paksa || !S.sl || S.sl.bulan !== bulan) {
    const r = await panggil('senaraiHarian', { bulan });
    if (!r.senarai) throw new Error(MSG_PELAYAN);
    S.sl = r.senarai; S.slBulan = S.sl.bulan;
  }
  return S.sl;
}
function slTapis() {
  const F = S.slF;
  const st = x => !F.status || (F.status === 'bs' ? !x.r.semak : F.status === 'ss' ? !!x.r.semak : x.r.status === F.status);
  return S.sl.rekod.filter(x => (!F.kelas || x.kelas === F.kelas) && st(x) && (!F.guru || x.guru.includes(F.guru) || x.r.oleh === F.guru));
}
function slGuruSemua() {
  const s = new Set(); S.sl.rekod.forEach(x => { x.guru.forEach(n => s.add(n)); if (x.r.oleh) s.add(x.r.oleh); });
  return [...s].sort((a, b) => a.localeCompare(b));
}
/** Kiraan murid pada setiap tahap bagi setiap nilai. */
function ringkasSkor(x) {
  const n = skalaN(), sk = x.r.skor || {}, out = [];
  (x.r.nilai || []).forEach(v => {
    const c = new Array(n).fill(0);
    Object.keys(sk).forEach(m => { const l = Number(sk[m][v]); if (l >= 1 && l <= n) c[l - 1]++; });
    const j = c.reduce((a, b) => a + b, 0), atas = n >= 2 ? c[n - 1] + c[n - 2] : c[n - 1];
    out.push({ v, c, j, pc: j ? Math.round(atas * 100 / j) : null });
  });
  return out;
}
function slHadir(x) {
  const th = x.r.th || [];
  if (x.r.status !== 'ya') return '';
  const bil = x.bil || 0, hadir = x.r.hadir !== '' && x.r.hadir != null ? Number(x.r.hadir) : bil - th.length;
  return bil ? `${hadir} / ${bil} murid hadir` : `${hadir} murid hadir`;
}
function htmlSkorRingkas(x) {
  const sk = K().skala, R = ringkasSkor(x);
  if (!R.length) return '';
  return `<div class="tbw"><table><thead><tr><th class="nm">Nilai</th>${sk.map((s, i) => `<th class="c" title="${esc(s)}">${i + 1}</th>`).join('')}<th class="c">Murid</th><th class="c">Tahap ${sk.length - 1}-${sk.length}</th></tr></thead><tbody>${R.map(o => `<tr><td class="nm">${htmlNilaiSel(o.v)}</td>${o.c.map(n => `<td class="c">${n || '-'}</td>`).join('')}<td class="c">${o.j}</td><td class="c"><b>${o.pc == null ? '-' : o.pc + '%'}</b></td></tr>`).join('')}</tbody></table></div>`;
}
function htmlSlDet(x) {
  const r = x.r, th = r.th || [];
  let h = '<div class="det">';
  if (r.status === 'ya') {
    h += `<p style="margin:0 0 6px">Nilai: <b>${esc(r.nilai.map(namaNilaiT).join(', '))}</b><br>Aktiviti: ${esc(r.aktiviti)} &middot; ${esc(slHadir(x))}</p>`;
    if (th.length) h += `<p style="margin:0 0 6px">Tidak hadir: ${esc(th.join(', '))}</p>`;
    h += htmlSkorRingkas(x);
  } else h += `<p style="margin:0 0 6px">Sebab: ${esc(r.sebab || '-')}</p>`;
  if (r.catatan) h += `<p style="margin:8px 0 6px">Catatan: ${esc(r.catatan)}</p>`;
  h += `<p class="lemah" style="margin:8px 0">Diisi oleh ${esc(r.oleh)} pada ${esc(tkh(String(r.masa).slice(0, 10)))} ${esc(String(r.masa).slice(11, 16))}${r.lewat ? ' (lewat)' : ''}</p>`;
  h += htmlSemak(r, x.t, x.kelas);
  h += `<div class="alat" style="margin:0">${r.gambar ? `<button class="btn s" type="button" data-x="hLihatG" data-t="${esc(x.t)}" data-k="${esc(x.kelas)}">Lihat gambar</button>` : '<span class="lemah">Tiada gambar</span>'}<button class="btn s b" type="button" data-x="slPdf1" data-key="${esc(slKunci(x))}">PDF laporan ini</button></div><div id="hGb"></div></div>`;
  return h;
}
async function lukisSenarai(paksa) {
  const pantau = S.tab === 'pantau';
  const still=()=>pantau?S.tab==='pantau'&&S.pv==='senarai':S.tab==='harian'&&S.hv==='senarai';
  if(!still())return;
  const kep = pantau
    ? htmlIntro('Pantau', 'Semua laporan harian yang dihantar. Muat turun PDF sebagai bukti pelaksanaan.', '<p>Tapis mengikut kelas, status atau guru, kemudian pilih PDF bukti dalam menu Lagi. Fail mengandungi jadual bulanan (jika semua kelas), indeks laporan, dan satu muka surat bagi setiap laporan dengan gambar. Fail besar dipecahkan kepada bahagian ' + SL_BAHAGIAN + ' laporan.</p><p>Tekan Lihat, kemudian Tandakan disemak selepas anda menyemak laporan. Nama anda dan tarikh dicetak pada ruang Disemak oleh dalam PDF. Jika guru mengemas kini laporan selepas itu, tanda disemak dibuang.</p>', true) + htmlPNav()
    : `<div class="alat"><button class="btn s" type="button" data-x="hKembali">&lsaquo; Laporan harian</button></div>` + htmlIntro('Laporan yang dihantar', S.sl && !S.sl.urus ? 'Laporan yang anda isi atau dijadualkan untuk anda, dan laporan kelas anda sebagai guru kelas.' : 'Laporan harian yang sudah dihantar.', '');
  if (paksa || !S.sl || S.sl.bulan !== (S.slBulan || slBulanLalai())) {
    $('#view').innerHTML = kep + '<div class="muat"><span class="spin"></span>Memuatkan laporan...</div>';
    try { await muatSenarai(paksa); if(!still())return; }
    catch (e) { if(!still())return; $('#view').innerHTML = kep + `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="slMuat">Cuba lagi</button>`; return; }
  }
  const D = S.sl, F = S.slF, kelas = [...new Set(D.rekod.map(x => x.kelas))], guru = slGuruSemua();
  if (F.kelas && !kelas.includes(F.kelas)) F.kelas = '';
  if (F.guru && !guru.includes(F.guru)) F.guru = '';
  const L = slTapis(), ya = L.filter(x => x.r.status === 'ya').length;
  let h = kep + `<div class="alat">
    <input type="month" id="slBulan" value="${esc(D.bulan)}" aria-label="Bulan">
    ${kelas.length > 1 ? `<select id="slKelas" aria-label="Kelas"><option value="">Semua kelas</option>${kelas.map(k => `<option${k === F.kelas ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select>` : ''}
    <select id="slStatus" aria-label="Status"><option value="">Semua status</option><option value="ya"${F.status === 'ya' ? ' selected' : ''}>Dilaksanakan</option><option value="tidak"${F.status === 'tidak' ? ' selected' : ''}>Tidak dilaksanakan</option><option value="bs"${F.status === 'bs' ? ' selected' : ''}>Belum disemak</option><option value="ss"${F.status === 'ss' ? ' selected' : ''}>Sudah disemak</option></select>
    ${guru.length > 1 ? `<select id="slGuru" aria-label="Guru"><option value="">Semua guru</option>${guru.map(g => `<option${g === F.guru ? ' selected' : ''}>${esc(g)}</option>`).join('')}</select>` : ''}
    <span class="aksi">${D.urus ? `<button class="btn b" type="button" data-x="slSemakSemua"${L.some(x => !x.r.semak) ? '' : ' disabled'}>Tandakan disemak (${L.filter(x => !x.r.semak).length} laporan)</button>` : ''}<button class="btn" type="button" data-x="slMuat">Muat semula</button>${htmlMenu('Muat turun', `<button type="button" data-x="slPdf"${L.length ? '' : ' disabled'}>PDF bukti (${L.length} laporan)</button><button type="button" data-x="slCsv"${L.length ? '' : ' disabled'}>CSV (Excel)</button>`)}</span></div>`;
  h += `<p class="lemah" style="margin:-4px 0 10px">${L.length} laporan &middot; ${ya} dilaksanakan, ${L.length - ya} tidak dilaksanakan &middot; ${L.filter(x => x.r.semak).length} disemak</p>`;
  if (!L.length) { $('#view').innerHTML = h + `<div class="kosong">Tiada laporan dihantar bagi ${esc(namaBulan(D.bulan))}${F.kelas || F.status || F.guru ? ' dengan tapisan ini' : ''}.</div>`; return; }
  h += '<div class="tbw"><table class="slT"><thead><tr><th class="nm">Laporan</th><th>Guru</th><th>Status</th><th></th></tr></thead><tbody>';
  L.forEach(x => {
    const k = slKunci(x), buka = S.slBuka === k;
    h += `<tr${buka ? ' class="buka"' : ''}><td class="nm"><b>${esc(x.kelas)}</b><span class="lemah" style="display:block">${esc(x.hari)}, ${esc(tkh(x.t))}</span></td><td>${esc(x.guru.join(', ') || x.r.oleh)}${x.relief ? ' <span class="pill">Relief</span>' : ''}</td><td>${htmlStatusH(x.r)}${x.r.semak ? ' <span class="pill ok">Disemak</span>' : ''}</td>
      <td class="c al"><button class="btn s" type="button" data-x="slLihat" data-key="${esc(k)}" aria-expanded="${buka}">${buka ? 'Tutup' : 'Lihat'}</button> <button class="btn s" type="button" data-x="slPdf1" data-key="${esc(k)}">PDF</button></td></tr>`;
    if (buka) h += `<tr class="notaR"><td colspan="4">${htmlSlDet(x)}</td></tr>`;
  });
  h += '</tbody></table></div>';
  $('#view').innerHTML = h;
}
function csvSenarai() {
  const L = slTapis();
  const rows = [['Tarikh', 'Hari', 'Kelas', 'Guru', 'Relief', 'Status', 'Sebab', 'Nilai', 'Aktiviti', 'Murid hadir', 'Jumlah murid', 'Tidak hadir', 'Purata skor', 'Catatan', 'Diisi oleh', 'Masa diisi', 'Lewat', 'Gambar', 'Disemak oleh', 'Masa disemak']];
  L.forEach(x => {
    const r = x.r, R = ringkasSkor(x);
    const pur = R.map(o => { const t = o.c.reduce((a, n, i) => a + n * (i + 1), 0); return namaNilaiT(o.v) + ' ' + (o.j ? (t / o.j).toFixed(1) : '-'); }).join('; ');
    rows.push([x.t, x.hari, x.kelas, x.guru.join(' / '), x.relief ? 'Ya' : '', r.status === 'ya' ? 'Dilaksanakan' : 'Tidak dilaksanakan', r.sebab || '',
      (r.nilai || []).map(namaNilaiT).join('; '), r.aktiviti || '', r.status === 'ya' ? (r.hadir ?? '') : '', x.bil || '', (r.th || []).join('; '), pur, r.catatan || '', r.oleh || '', r.masa || '', r.lewat ? 'Ya' : '', r.gambar ? 'Ada' : '', r.semak ? r.semak.oleh : '', r.semak ? r.semak.masa : '']);
  });
  simpanCsv(failNama('Laporan_harian_karakter_' + S.sl.bulan + (S.slF.kelas ? '_' + S.slF.kelas : '')) + '.csv', rows);
}

/* ---- PDF ---- */
function htmlPdfLaporan(x, logo, gambar) {
  const r = x.r, sk = K().skala, kf = (S.sl && S.sl.konfig) || (S.h && S.h.konfig) || {}, th = r.th || [];
  const baris = (a, b) => `<tr><td>${a}</td><td>${b}</td></tr>`;
  let info = baris('Kelas', `<b>${esc(x.kelas)}</b>`) + baris('Tarikh', `${esc(x.hari)}, ${esc(tkh(x.t))}${kf.masa ? ' &middot; ' + esc(kf.masa) + ' hingga ' + esc(kf.tamat) : ''}`)
    + baris('Guru', esc(x.guru.join(', ') || r.oleh) + (x.relief ? ' (guru relief)' : ''))
    + baris('Status', r.status === 'ya' ? '<b>Dilaksanakan</b>' : `<b>Tidak dilaksanakan</b>${r.sebab ? ': ' + esc(r.sebab) : ''}`);
  if (r.status === 'ya') {
    info += baris('Nilai', r.nilai.map(v => esc(namaNilaiT(v))).join('<br>')) + baris('Aktiviti', esc(r.aktiviti || '-')) + baris('Kehadiran', esc(slHadir(x)));
    if (th.length) info += baris('Tidak hadir', esc(th.join(', ')));
  }
  let jad = '';
  if (r.status === 'ya') {
    const R = ringkasSkor(x);
    jad = `<div class="s-ulh">Skor murid (bilangan murid pada setiap tahap)</div><table class="s-mp s-kr"><thead><tr><th style="text-align:left">Nilai</th>${sk.map((s, i) => `<th>${i + 1}<br>${esc(s)}</th>`).join('')}<th>Murid</th><th>Tahap ${sk.length - 1}-${sk.length}</th></tr></thead><tbody>${R.map(o => `<tr><td class="l"><b>${esc(namaNilai(o.v))}</b><span class="tr">${esc(terasNilai(o.v))}</span></td>${o.c.map(n => `<td>${n || '-'}</td>`).join('')}<td>${o.j}</td><td><b>${o.pc == null ? '-' : o.pc + '%'}</b></td></tr>`).join('')}</tbody></table>`;
  }
  const masa = String(r.masa || '');
  return `<div class="slip slipH">
   <div class="s-kep"><img class="lg" src="${logo}" alt=""><div><div class="s-sek">${SEKOLAH}</div><div class="s-jud">LAPORAN PELAKSANAAN PEMBENTUKAN KARAKTER</div><div class="s-pp">Laporan harian sesi pagi</div></div></div>
   <table class="s-info">${info}</table>
   ${jad}
   ${r.catatan ? `<div class="s-ul s-ulk"><div class="s-ulh">Catatan guru</div><div class="s-ult">${esc(r.catatan)}</div></div>` : ''}
   <div class="s-gbr">${gambar ? `<img src="${gambar}" alt="">` : `<span>${r.gambar ? 'Gambar tidak dapat dimuatkan.' : 'Tiada gambar bukti dimuat naik.'}</span>`}</div>
   <div class="s-tt">
    <div><div class="s-gs"></div><b>${esc(r.oleh)}</b><span>Disediakan oleh, ${esc(tkh(masa.slice(0, 10)))} ${esc(masa.slice(11, 16))}${r.lewat ? ' (lewat)' : ''}</span></div>
    <div><div class="s-gs"></div><b>${r.semak ? esc(r.semak.oleh) : '&nbsp;'}</b><span>Disemak oleh (penyelaras)</span></div>
    <div><div class="s-gs"></div><b>${r.semak ? esc(tkh(String(r.semak.masa).slice(0, 10))) : '&nbsp;'}</b><span>Tarikh disemak</span></div>
   </div>
   <div class="s-kaki">Skala: ${sk.map((s, i) => (i + 1) + ' ' + esc(s)).join(', ')}. Dijana melalui Portal SMK Lajau.</div>
  </div>`;
}
const SL_INDEKS = 24;
function htmlPdfIndeks(L, logo, bah, bil, tajuk) {
  const ya = L.filter(x => x.r.status === 'ya').length, D = L.slice(bah * SL_INDEKS, (bah + 1) * SL_INDEKS);
  return `<div class="slip">
   <div class="s-kep"><img class="lg" src="${logo}" alt=""><div><div class="s-sek">${SEKOLAH}</div><div class="s-jud">LAPORAN PELAKSANAAN PEMBENTUKAN KARAKTER</div><div class="s-pp">${esc(tajuk)}${bil > 1 ? ' &middot; indeks ' + (bah + 1) + ' / ' + bil : ''}</div></div></div>
   ${bah === 0 ? `<div class="s-rg"><div><span>Laporan</span><b>${L.length}</b></div><div><span>Dilaksanakan</span><b>${ya}</b></div><div><span>Tidak dilaksanakan</span><b>${L.length - ya}</b></div></div>` : ''}
   <table class="s-mp"><thead><tr><th style="width:34px">Bil</th><th>Tarikh</th><th>Kelas</th><th>Guru</th><th>Status</th><th>Nilai</th></tr></thead><tbody>
   ${D.map((x, i) => `<tr><td>${bah * SL_INDEKS + i + 1}</td><td class="l">${esc(x.hari.slice(0, 3))} ${esc(tkh(x.t))}</td><td class="l">${esc(x.kelas)}</td><td class="l">${esc(x.guru.join(', ') || x.r.oleh)}</td><td>${x.r.status === 'ya' ? 'Ya' : 'Tidak'}</td><td class="l">${x.r.status === 'ya' ? esc(x.r.nilai.map(namaNilaiT).join(', ')) : esc(x.r.sebab || '')}</td></tr>`).join('')}
   </tbody></table>
   <div class="s-kaki" style="margin-top:auto">Setiap laporan disertakan pada muka surat berikutnya mengikut susunan indeks.</div>
  </div>`;
}
async function halamanPdf(pdf, root, html, landskap, pertama, logo) {
  root.className = 'on slipM' + (landskap ? ' landskap' : '');
  root.innerHTML = html;
  if (!logo) root.querySelectorAll('img.lg, .ph img').forEach(im => im.remove());
  await Promise.all([...root.querySelectorAll('img')].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; setTimeout(r, 4000); })));
  await new Promise(r => setTimeout(r, 20));
  const el = root.firstElementChild, W = landskap ? 1123 : 794, H0 = landskap ? 794 : 1123, hh = Math.max(H0, el.scrollHeight || 0);
  const cv = await window.html2canvas(el, { scale: 2, width: W, height: hh, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
  if (!pertama) pdf.addPage('a4', landskap ? 'landscape' : 'portrait');
  const pw = landskap ? 297 : 210, ph = landskap ? 210 : 297, tinggi = Math.min(ph, pw * hh / W), lebar = tinggi < ph ? pw : pw * H0 / hh;
  pdf.addImage(cv.toDataURL('image/jpeg', 0.85), 'JPEG', 0, 0, lebar, tinggi, undefined, 'FAST');
  cv.width = cv.height = 0;
}
async function gambarUntuk(x) {
  if (!x.r.gambar) return '';
  try { return (await panggil('gambarHarian', { tarikh: x.t, kelas: x.kelas })).data || ''; } catch (e) { return ''; }
}
/** Jana PDF: satu laporan (L.length 1) atau fail bukti (grid + indeks + satu muka surat setiap laporan). */
async function pdfLaporan(btn, L, bukti) {
  if (pdfSibuk || !L.length) return;
  pdfSibuk = true; sibuk(btn, true);
  const t0 = toast('Menyediakan PDF, sila tunggu...'), root = $('#pdfStage');
  const bulan = L[0].t.slice(0, 7), kls = bukti ? S.slF.kelas : L[0].kelas;
  try {
    await sediaPdf();
    const logo = await logoData();
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    const { jsPDF } = window.jspdf;
    let G = null;
    if (bukti && S.sl.urus && !S.slF.kelas && !S.slF.status && !S.slF.guru) {
      try { G = (await panggil('gridHarian', { bulan })).grid; } catch (e) { G = null; }
    }
    const bah = bukti ? Math.ceil(L.length / SL_BAHAGIAN) : 1;
    const tajuk = namaBulan(bulan) + (kls ? ' · ' + kls : ' · semua kelas') + (S.slF.status && bukti ? (S.slF.status === 'ya' ? ' · dilaksanakan' : ' · tidak dilaksanakan') : '') + (S.slF.guru && bukti ? ' · ' + S.slF.guru : '');
    let n = 0;
    for (let p = 0; p < bah; p++) {
      const D = L.slice(p * SL_BAHAGIAN, (p + 1) * SL_BAHAGIAN);
      const pertamaL = !!(p === 0 && G);
      const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: pertamaL ? 'landscape' : 'portrait', compress: true });
      let pertama = true;
      if (p === 0 && G) { await halamanPdf(pdf, root, htmlPdfGrid(G, logo || LOGO, 0, 1), true, true, logo); pertama = false; }
      if (p === 0 && bukti) {
        const bi = Math.ceil(L.length / SL_INDEKS);
        for (let i = 0; i < bi; i++) { await halamanPdf(pdf, root, htmlPdfIndeks(L, logo || LOGO, i, bi, tajuk), false, pertama, logo); pertama = false; }
      }
      for (const x of D) {
        n++; if (t0) t0.textContent = 'Menjana laporan ' + n + ' / ' + L.length + '...';
        const gb = await gambarUntuk(x);
        await halamanPdf(pdf, root, htmlPdfLaporan(x, logo || LOGO, gb), false, pertama, logo); pertama = false;
      }
      const nama = failNama(bukti ? 'Bukti_pelaksanaan_karakter_' + bulan + (kls ? '_' + kls : '') + (bah > 1 ? '_bahagian' + (p + 1) : '') : 'Laporan_karakter_' + L[0].t + '_' + L[0].kelas) + '.pdf';
      pdf.save(nama);
      if (p < bah - 1) await new Promise(r => setTimeout(r, 600));
    }
    toast(bah > 1 ? 'PDF dimuat turun dalam ' + bah + ' bahagian (' + L.length + ' laporan).' : 'PDF dimuat turun (' + L.length + ' laporan).');
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { if (t0) t0.remove(); root.className = ''; root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}
/** PDF dari borang (laporan yang sudah disimpan). */
function pdfDariBorang(b) {
  const F = S.hF; if (!F || !F.r) return;
  if (F.ubah && !confirm('Ada perubahan yang belum disimpan. PDF akan menggunakan laporan yang sudah disimpan. Teruskan?')) return;
  const x = { t: F.t, hari: F.hari, kelas: F.kelas, guru: F.guru.length ? F.guru : (F.dari === 'saya' ? [S.mula.saya.nama] : []), relief: F.relief, bil: F.murid.length, r: F.r };
  pdfLaporan(b, [x], false);
}

/* ---- Disemak (penyelaras) ---- */
function htmlSemak(r, t, k) {
  const urus = S.mula.saya.urus, sm = r.semak;
  if (!sm && !urus) return '';
  let h = '<p class="semak">';
  if (sm) h += `<span class="pill ok">Disemak</span> oleh ${esc(sm.oleh)} pada ${esc(tkh(String(sm.masa).slice(0, 10)))}`;
  if (urus) h += ` <button class="btn s${sm ? '' : ' b'}" type="button" data-x="hSemak" data-t="${esc(t)}" data-k="${esc(k)}" data-v="${sm ? '0' : '1'}">${sm ? 'Batal semakan' : 'Tandakan disemak'}</button>`;
  return h + '</p>';
}
async function tandaSemak(b, L, semak) {
  if (!L.length) return;
  sibuk(b, true);
  try {
    const r = await panggil('semakHarian', { senarai: L.map(x => ({ t: x.t, k: x.k })), semak });
    const kunci = new Set(L.map(x => x.t + '|' + x.k));
    if (S.sl) S.sl.rekod.forEach(x => { if (kunci.has(slKunci(x))) x.r.semak = r.semak; });
    if (S.g) L.forEach(x => { const c = S.g.sel[x.k] && S.g.sel[x.k][x.t]; if (c && c.r) c.r.semak = r.semak; });
    toast(semak ? (L.length > 1 ? r.bil + ' laporan ditanda disemak.' : 'Laporan ditanda disemak.') : 'Tanda disemak dibuang.');
    if (S.tab === 'pantau' && S.pv === 'laksana') lukisDetG(); else lukisSenarai();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}

/* ---------- acara ---------- */
function tutupLagi(b) { const d = b.closest('details.lagi'); if (d) d.open = false; }
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  tutupLagi(b);
  /* laporan murid */
  if (x === 'bukaK' || x === 'keKelas') {
    if (x === 'keKelas') { S.tab = 'kelas'; $$('#tabs [data-tab]').forEach(t => t.setAttribute('aria-pressed', t.dataset.tab === 'kelas')); window.scrollTo(0, 0); }
    S.i = 0; bukaKelas(b.dataset.k);
  }
  else if (x === 'keSenarai') { if (!bolehTinggal()) return; S.kelas = ''; S.kv = ''; S.kls = null; lukis(); }
  else if (x === 'paparan') { S.paparan = b.dataset.v; lukisKelas(); }
  else if (x === 'pilihM') { const i = Number(b.dataset.i); if (i < 0 || i >= S.kls.murid.length) return; S.i = i; lukisKelas(); const s = $('.kr-sen [aria-current="true"]'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' }); }
  else if (x === 'tahap' || x === 'ikutH') {
    const v = b.dataset.v, m = S.kls.murid[S.i];
    if (x === 'ikutH') ubahMurid(S.i, c => { c.n[v] = 0; });
    else {
      const l = Number(b.dataset.l), ov = semasa(S.i).n[v] || 0, au = tahapAuto(m, v);
      if (ov === l) ubahMurid(S.i, c => { c.n[v] = 0; });
      else if (!ov && au === l) return;
      else ubahMurid(S.i, c => { c.n[v] = l; });
    }
    const nl = b.closest('.nl'), vv = semuaNilai().find(y => y.id === v);
    if (nl && vv) { const t = document.createElement('div'); t.innerHTML = htmlTahapNilai(S.i, vv, false); nl.replaceWith(t.firstElementChild); }
    kemasSimpanBtn();
  }
  else if (x === 'cadang1') {
    const m = S.kls.murid[S.i], c = semasa(S.i), t = cadangan(m, { n: efektif(S.i), ulasan: c.ulasan });
    if (!t) return void toast('Tiada tahap lagi untuk murid ini. Pilih tahap dahulu.', 'no');
    if (c.ulasan.trim() && !confirm('Gantikan ulasan sedia ada dengan cadangan?')) return;
    ubahMurid(S.i, u => { u.ulasan = t; }); $('#ulT').value = t; kemasSimpanBtn();
  }
  else if (x === 'cadangSemua') {
    let n = 0;
    S.kls.murid.forEach((m, i) => { const c = semasa(i); if (c.ulasan.trim()) return; const t = cadangan(m, { n: efektif(i), ulasan: '' }); if (t) { ubahMurid(i, u => { u.ulasan = t; }); n++; } });
    toast(n ? n + ' ulasan cadangan diisi. Semak, ubah jika perlu, dan tekan Simpan.' : 'Tiada ulasan kosong yang boleh diisi (murid perlu ada tahap dahulu).');
    lukisKelas();
  }
  else if (x === 'simpanK') simpanKelas(b);
  else if (x === 'slip') slipPdf(b);
  else if (x === 'slip1') slipPdf(b, Number(b.dataset.i));
  else if (x === 'csvK') csvKelas();
  /* pantau */
  else if (x === 'pView') { if (!S.mula?.saya.urus||S.tab!=='pantau'||S.pv === b.dataset.v||!['laksana','senarai','analisis'].includes(b.dataset.v)||!bolehTinggal()) return; S.pv = b.dataset.v; S.gSel = null; S.hF=null; V4.serial++; V4.model=null; if(S.pv==='analisis')V4.raw=null; tulisHash(); lukisPantau(); }
  else if(x==='v4Muat'&&v4Active())lukisV4(true);
  else if(x==='v4Teras')v4ChooseCore(b.dataset.v);
  else if(x==='v4Pdf')pdfV4(b);
  else if(x==='keV4'&&S.mula?.saya.urus&&bolehTinggal()){S.tab='pantau';S.pv='analisis';S.kelas='';S.kv='';V4.raw=null;V4.model=null;lukis();window.scrollTo(0,0);}
  else if (x === 'muatRk') lukisTaburan(true);
  else if (x === 'kTaburan') { S.kv = 'taburan'; S.kelas = ''; lukis(); window.scrollTo(0, 0); }
  else if (x === 'kTutup') { S.kv = ''; lukis(); window.scrollTo(0, 0); }
  else if (x === 'pdfAnalisis') pdfAnalisis(b);
  else if (x === 'csvRk') csvRingkasan();
  else if (x === 'gMuat') lukisGridH(true);
  else if (x === 'gCsv') csvGridH();
  else if (x === 'gPdf') pdfGridH(b);
  else if (x === 'gSel') { S.gSel = { k: b.dataset.k, t: b.dataset.t }; $$('table.gridH td.pilih').forEach(c => c.classList.remove('pilih')); b.parentElement.classList.add('pilih'); lukisDetG(); const d = $('#gDet'); if (d && d.scrollIntoView) d.scrollIntoView({ block: 'nearest' }); }
  else if (x === 'gTutup') { S.gSel = null; $$('table.gridH td.pilih').forEach(c => c.classList.remove('pilih')); $('#gDet').innerHTML = ''; }
  else if (x === 'gIsi') isiDariGrid(b);
  /* laporan harian */
  else if (x === 'hMuat') lukisHarian(true);
  else if (x === 'hBuka') { const y = S.h.tugas.find(z => z.t === b.dataset.t && z.kelas === b.dataset.k); if (y) bukaBorangH(y, 'saya'); }
  else if (x === 'hSenarai') { if (S.mula.saya.urus) { S.tab = 'pantau'; S.pv = 'senarai'; } else S.hv = 'senarai'; S.slBuka = ''; lukis(); window.scrollTo(0, 0); }
  else if (x === 'hKembali') { S.hv = ''; lukis(); window.scrollTo(0, 0); }
  else if (x === 'slLihat') { S.slBuka = S.slBuka === b.dataset.key ? '' : b.dataset.key; lukisSenarai(); }
  else if (x === 'slMuat') lukisSenarai(true);
  else if (x === 'slCsv') csvSenarai();
  else if (x === 'slPdf') pdfLaporan(b, slTapis(), true);
  else if (x === 'slPdf1') { const y = S.sl && S.sl.rekod.find(z => slKunci(z) === b.dataset.key); if (y) pdfLaporan(b, [y], false); }
  else if (x === 'hPdf') pdfDariBorang(b);
  else if (x === 'hSemak') tandaSemak(b, [{ t: b.dataset.t, k: b.dataset.k }], b.dataset.v === '1');
  else if (x === 'slSemakSemua') {
    const L = slTapis().filter(y => !y.r.semak);
    if (L.length && confirm('Tandakan ' + L.length + ' laporan sebagai disemak? Nama anda akan dicetak pada ruang Disemak oleh.')) tandaSemak(b, L.map(y => ({ t: y.t, k: y.kelas })), true);
  }
  else if (x === 'hTutup') { if (!bolehTinggal()) return; S.hF = null; lukis(); }
  else if (x === 'hStatus') { S.hF.status = b.dataset.v; tandaUbahH(); lukisBorangH(); }
  else if (x === 'hNilai') {
    const F = S.hF, v = b.dataset.v, i = F.nilai.indexOf(v), nm = S.h.konfig.nilaiMaks || 3;
    if (i >= 0) F.nilai.splice(i, 1);
    else { if (F.nilai.length >= nm) return void toast('Pilih paling banyak ' + nm + ' nilai.', 'no'); F.nilai.push(v); }
    tandaUbahH(); b.setAttribute('aria-pressed', F.nilai.includes(v));
    const n = $('#hNb'); if (n) n.textContent = '(' + F.nilai.length + ' / ' + nm + ')';
    lukisSkor();
  }
  else if (x === 'hSkor') {
    const F = S.hF, m = F.murid[Number(b.dataset.m)], v = b.dataset.v, l = Number(b.dataset.l), o = F.skor[m] = F.skor[m] || {};
    if (o[v] === l) delete o[v]; else o[v] = l;
    tandaUbahH();
    $$(`#hSkor button[data-x="hSkor"][data-m="${b.dataset.m}"]`).filter(y => y.dataset.v === v).forEach(y => y.setAttribute('aria-pressed', Number(y.dataset.l) === o[v]));
    const row = b.closest('tr,.sm'); if (row && F.tunjukKurang) row.classList.toggle('kurang', !lengkapH(F, m));
    const hadir = hadirH(F), n = $('#hSkN'); if (n) n.innerHTML = hadir.filter(y => lengkapH(F, y)).length + ' / ' + hadir.length + ' murid lengkap' + (F.th.length ? ' &middot; ' + F.th.length + ' tidak hadir' : '');
  }
  else if (x === 'hSemua') {
    const F = S.hF, v = b.dataset.v, tl = tahapLalai(), hadir = hadirH(F);
    const lain = hadir.filter(m => (F.skor[m] || {})[v] && F.skor[m][v] !== tl).length;
    if (lain && !confirm(lain + ' murid sudah diberi skor lain bagi nilai ini. Tukar semua kepada ' + tl + '?')) return;
    hadir.forEach(m => { (F.skor[m] = F.skor[m] || {})[v] = tl; });
    tandaUbahH(); lukisSkor();
  }
  else if (x === 'hTh') { const F = S.hF, m = F.murid[Number(b.dataset.m)], i = F.th.indexOf(m); if (i >= 0) F.th.splice(i, 1); else F.th.push(m); tandaUbahH(); lukisSkor(); }
  else if (x === 'hNota') { const F = S.hF, i = Number(b.dataset.m); F.notaBuka = F.notaBuka === i ? -1 : i; F.fokusNota = F.notaBuka === i; lukisSkor(); }
  else if (x === 'hVi') { S.hF.vi = Number(b.dataset.i); lukisSkor(); const d = $('#hSkor'); if (d && d.scrollIntoView) d.scrollIntoView({ block: 'start' }); }
  else if (x === 'hBuangBaru') { S.hF.gambarBaru = ''; lukisBorangH(); }
  else if (x === 'hBuangG') { S.hF.buangGambar = true; tandaUbahH(); lukisBorangH(); }
  else if (x === 'hLihatG') lihatGambarH(b);
  else if (x === 'hTutupG') { const d = $('#hGb'); if (d) d.innerHTML = ''; }
  else if (x === 'hSimpan') simpanH(b);
  /* tetapan */
  else if (S.edit && /^(tambah|buang)/.test(x)) {
    const E = S.edit, i = Number(b.dataset.i), j = Number(b.dataset.j);
    if (x === 'tambahSesi') E.sesi.push({ id: '', nama: 'Laporan ' + (E.sesi.length + 1), buka: '', tutup: '' });
    else if (x === 'buangSesi') { if (!confirm('Buang sesi ini? Penilaian yang sudah disimpan untuk sesi ini tidak dipadam tetapi tidak dipaparkan lagi.')) return; E.sesi.splice(i, 1); }
    else if (x === 'tambahSkala') E.skala.push('');
    else if (x === 'buangSkala') E.skala.splice(i, 1);
    else if (x === 'tambahTeras') E.teras.push({ id: '', nama: '', nilai: [{ id: '', nama: '' }] });
    else if (x === 'buangTeras') { if (!confirm('Buang teras ini dan semua nilainya?')) return; E.teras.splice(i, 1); }
    else if (x === 'tambahNilai') E.teras[i].nilai.push({ id: '', nama: '' });
    else if (x === 'buangNilai') E.teras[i].nilai.splice(j, 1);
    else if (x === 'tambahTiada') E.h.tiada.push({ t: '', sebab: '' });
    else if (x === 'buangTiada') E.h.tiada.splice(i, 1);
    else return;
    E._ubah = true; lukisTetapan();
  }
  else if (x === 'simpanTet') simpanTetapan(b);
  else if (x === 'batalTet') { S.edit = null; lukisTetapan(); }
});
document.addEventListener('input', e => {
  const t = e.target, F = S.hF;
  if (t.id === 'ulT' && S.kls) { ubahMurid(S.i, u => { u.ulasan = t.value; }); kemasSimpanBtn(); return; }
  if (F && t.id === 'hCat') { F.catatan = t.value; tandaUbahH(); const n = $('#hCn'); if (n) n.textContent = t.value.length + ' / ' + H_CATATAN_MAKS; return; }
  if (F && t.dataset.nota !== undefined) {
    const m = F.murid[Number(t.dataset.nota)]; F.nota[m] = t.value; tandaUbahH();
    const ik = $(`#hSkor button[data-x="hNota"][data-m="${t.dataset.nota}"]`); if (ik) ik.classList.toggle('ada', !!t.value.trim());
    return;
  }
  if (S.tab === 'tetapan') ubahTet(t);
});
document.addEventListener('change', async e => {
  const t = e.target, F = S.hF;
  if (t.id === 'sesiP') {
    if (!bolehTinggal()) { t.value = S.sesi; return; }
    S.sesi = t.value; S.kls = null; tulisHash();
    if(v4Active()){V4.f='';V4.confirm='';V4.raw=null;V4.model=null;lukisV4(true);return;}
    if (S.tab === 'kelas') { if (S.kelas) bukaKelas(S.kelas, true); else if (S.kv === 'taburan') lukisTaburan(true); else lukisSenaraiKelas(); }
  }
  else if (t.matches('select[data-gi]') && S.kls) {
    const i = Number(t.dataset.gi), v = t.dataset.v, l = Number(t.value);
    ubahMurid(i, c => { c.n[v] = l; });
    const m = S.kls.murid[i];
    t.classList.toggle('ubah', !!S.ubah[m.nama] && (S.ubah[m.nama].n[v] || 0) !== ((m.n || {})[v] || 0));
    kemasSimpanBtn();
  }
  else if (t.id === 'slBulan' && /^\d{4}-\d{2}$/.test(t.value)) { S.slBulan = t.value; S.slBuka = ''; lukisSenarai(); }
  else if (t.id === 'slKelas' || t.id === 'slStatus' || t.id === 'slGuru') { S.slF[{ slKelas: 'kelas', slStatus: 'status', slGuru: 'guru' }[t.id]] = t.value; S.slBuka = ''; lukisSenarai(); }
  else if(t.id==='v4F'&&v4Active()){V4.f=t.value;V4.model=null;lukisV4();}
  else if(t.id==='v4Compare'&&v4Active()){const c=v4Ctx();V4.confirm=t.checked&&c.ck?c.ck:'';V4.raw=null;V4.model=null;lukisV4(true);}
  else if (t.id === 'rkF') { S.rkF = t.value; lukisTaburan(); }
  else if (t.id === 'gBulan' && /^\d{4}-\d{2}$/.test(t.value)) { S.gBulan = t.value; S.gSel = null; lukisGridH(); }
  else if (F && t.id === 'hSebab') { F.sebab = t.value; tandaUbahH(); lukisBorangH(); }
  else if (F && t.id === 'hAkt') { F.aktiviti = t.value; tandaUbahH(); }
  else if (F && t.id === 'hFail' && t.files && t.files[0]) {
    try { F.gambarBaru = await kecilkanGambar(t.files[0]); F.buangGambar = false; tandaUbahH(); lukisBorangH(); }
    catch (err) { toast(err.message || 'Gambar tidak dapat dibaca.', 'no'); }
  }
  else if (S.tab === 'tetapan') ubahTet(t);
});
let lebarLama = kecil();
window.addEventListener('resize', () => {
  const k = kecil();
  if (k !== lebarLama) { lebarLama = k; if (S.hF && S.hF.status === 'ya') lukisSkor(); }
});

window.__krUji = { cadangan, namaPendek, htmlSlip, htmlPdfGrid, tabDariHash, htmlPdfLaporan, ringkasSkor, pdfLaporan };
document.addEventListener('DOMContentLoaded', mula);
})();
