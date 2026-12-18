/* Portal SMK Lajau: Laporan Pembentukan Karakter (Kurikulum Persekolahan 2027)
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Guru kelas menilai nilai karakter setiap murid dan menulis ulasan, semua guru boleh menulis catatan pemerhatian,
 * penyelaras menetapkan teras, nilai, skala dan sesi serta melihat ringkasan. Data disimpan di pelayan portal (Karakter.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = 'https://i.imgur.com/6RGFP81.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const ULASAN_MAKS = 600, CATATAN_MAKS = 300;

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { h: null, hv: 'saya', hF: null, hE: null, g: null, gBulan: '', gSel: null, mula: null, tab: 'kelas', sesi: '', kls: null, kelas: '', i: 0, ubah: {}, paparan: 'satu', rk: null, rkF: '', edit: null, cat: null, catKelas: '', catMurid: null };
window.__kr = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggil(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'karakter', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_karakter' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Laporan Karakter. Tampal Karakter.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}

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
function bacaHash() {
  const o = {}; String(location.hash || '').replace(/^#/, '').split('&').forEach(x => { const [k, v] = x.split('='); if (k) o[k] = decodeURIComponent(v || ''); });
  return o;
}
function tulisHash() {
  const h = 't=' + S.tab + (S.sesi ? '&s=' + encodeURIComponent(S.sesi) : '') + (S.tab === 'kelas' && S.kelas ? '&k=' + encodeURIComponent(S.kelas) : '') + (S.tab === 'harian' && S.hv !== 'saya' ? '&v=' + S.hv : '');
  try { history.replaceState(null, '', '#' + h); } catch (e) {}
}
function bolehTab(t) {
  if (!S.mula) return false;
  if (t === 'kelas') return S.mula.saya.urus || S.mula.kelasSaya.length > 0;
  if (t === 'ringkasan' || t === 'tetapan') return S.mula.saya.urus;
  return t === 'catatan' || t === 'harian';
}
function terima(r) {
  S.mula = r;
  if (!K().sesi.some(s => s.id === S.sesi)) S.sesi = (K().sesi.find(s => s.status === 'buka') || K().sesi[0]).id;
  $$('#tabs [data-tab]').forEach(b => { b.hidden = !bolehTab(b.dataset.tab); });
  $('#hNama').textContent = r.saya.nama + (r.saya.urus ? ' · penyelaras' : '');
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
    const h = bacaHash();
    if (h.s) S.sesi = h.s;
    terima(await panggil('mula'));
    S.tab = bolehTab('kelas') ? 'kelas' : 'harian';
    if (h.t && bolehTab(h.t)) S.tab = h.t;
    if (h.k && S.tab === 'kelas') S.kelas = h.k;
    if (h.v === 'grid' && S.tab === 'harian' && S.mula.saya.urus) S.hv = 'grid';
    $('#tabs').hidden = false;
    lukis();
  } catch (e) {
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function adaUbah() { return Object.keys(S.ubah).length > 0 || !!(S.edit && S.edit._ubah) || !!(S.hF && S.hF.ubah) || !!(S.hE && S.hE._ubah); }
function bolehTinggal() {
  if (!adaUbah()) return true;
  if (!confirm('Ada perubahan yang belum disimpan. Tinggalkan tanpa menyimpan?')) return false;
  S.ubah = {}; if (S.edit) S.edit = null; S.hF = null; S.hE = null;
  return true;
}
function pergiTab(t) {
  if (t === S.tab || !bolehTinggal()) return;
  S.tab = t; S.hF = null;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  lukis(); window.scrollTo(0, 0);
}
function lukis() {
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  tulisHash();
  if (S.tab === 'kelas') { if (S.kelas) bukaKelas(S.kelas); else lukisSenaraiKelas(); }
  else if (S.tab === 'catatan') lukisCatatan();
  else if (S.tab === 'ringkasan') lukisRingkasan();
  else if (S.tab === 'tetapan') lukisTetapan();
  else if (S.tab === 'harian') lukisHarian();
}
function htmlAmaran() { return (S.mula.amaran || []).map(a => `<div class="msg amb">${esc(a)}</div>`).join(''); }
function htmlSesi(id) {
  const s = sesiKini();
  return `<div class="sesi-p"><select id="${id || 'sesiP'}" aria-label="Sesi laporan">${K().sesi.map(x => `<option value="${esc(x.id)}"${x.id === s.id ? ' selected' : ''}>${esc(x.nama)}</option>`).join('')}</select>${statusSesi(s)}</div>`;
}

/* ---------- Kelas saya ---------- */
function lukisSenaraiKelas() {
  const M = S.mula, s = sesiKini(), kem = M.kemajuan[s.id] || {};
  const L = M.saya.urus ? M.kelas : M.kelas.filter(k => k.saya);
  let h = `<h2>Laporan karakter</h2><p class="sub">${esc(s.nama)} &middot; Tingkatan ${K().tingkatan.join(', ')}. Nilai setiap murid mengikut pemerhatian anda, kemudian tulis satu ulasan keseluruhan. Tiada markah dan tiada gred.</p>`;
  h += htmlAmaran() + htmlSesi();
  if (!K().disimpan && M.saya.urus) h += '<div class="msg amb">Teras, nilai dan sesi masih ikut tetapan lalai. Semak dan simpan dalam tab Tetapan supaya tarikh buka dan tutup ditetapkan dan peringatan dihantar kepada guru kelas.</div>';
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
    if (S.i >= S.kls.murid.length) S.i = 0;
    lukisKelas();
  } catch (e) {
    S.kelas = ''; S.kls = null; tulisHash();
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="keSenarai">&lsaquo; Senarai kelas</button>`;
  }
}
/** Nilai semasa seorang murid (termasuk perubahan belum disimpan). */
function semasa(i) {
  const m = S.kls.murid[i], u = S.ubah[m.nama];
  return u ? u : { n: m.n || {}, ulasan: m.ulasan || '' };
}
function statusMurid(i) {
  const c = semasa(i), nv = semuaNilai(), ada = nv.filter(v => c.n[v.id] >= 1).length;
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
   <h2>${esc(k.kelas)}</h2><p class="sub">${esc(s.nama)} &middot; ${namaT(k.t)} &middot; guru kelas ${esc(k.guruKelasL.join(' / ') || 'belum ditetapkan')} &middot; ${kem.siap} / ${k.murid.length} murid lengkap</p>`;
  h += htmlSesi();
  if (!k.bolehUbah) h += `<div class="msg amb">${s.status === 'belum' ? 'Laporan ini belum dibuka (dibuka ' + esc(tkh(s.buka)) + ').' : 'Laporan ini sudah ditutup. Hubungi penyelaras jika perlu membetulkan.'} Anda boleh melihat dan mencetak slip sahaja.</div>`;
  h += `<div class="alat"><button class="btn s${S.paparan === 'satu' ? ' b' : ''}" type="button" data-x="paparan" data-v="satu">Satu murid</button><button class="btn s${S.paparan === 'jadual' ? ' b' : ''}" type="button" data-x="paparan" data-v="jadual">Jadual kelas</button>
    <span class="sp"></span>${k.bolehUbah ? '<button class="btn" type="button" data-x="cadangSemua">Cadangan ulasan untuk yang kosong</button><button class="btn b" type="button" data-x="simpanK" disabled>Simpan</button>' : ''}
    <button class="btn emas" type="button" data-x="slip">Slip kelas (PDF)</button><button class="btn" type="button" data-x="csvK">CSV</button></div>`;
  h += `<div class="legend">${K().skala.map((x, i) => `<span><b>${i + 1}</b> ${esc(x)}</span>`).join('')}</div>`;
  if (!k.murid.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada murid dalam senarai kelas ini.</div>');
  h += S.paparan === 'jadual' ? htmlJadual() : htmlSatu();
  $('#view').innerHTML = h;
  kemasSimpanBtn();
}
function htmlSatu() {
  const k = S.kls, i = Math.min(S.i, k.murid.length - 1), m = k.murid[i], c = semasa(i), ro = !k.bolehUbah;
  let h = '<div class="kr-ed"><div class="kr-sen" role="list">';
  k.murid.forEach((x, j) => { h += `<button type="button" data-x="pilihM" data-i="${j}" aria-current="${j === i}"><span class="dot ${statusMurid(j)}"></span><span class="nmx">${esc(x.nama)}</span></button>`; });
  h += `</div><div class="kad"><div class="alat" style="margin:0 0 6px"><h3 style="margin:0">${esc(m.nama)}</h3><span class="sp"></span><button class="btn s emas" type="button" data-x="slip1" data-i="${i}">Slip</button></div>`;
  K().teras.forEach(t => {
    h += `<div class="teras"><h4>${esc(t.nama)}</h4>`;
    t.nilai.forEach(v => {
      h += `<div class="nl"><span>${esc(v.nama)}</span><div class="sk" role="group" aria-label="${esc(v.nama)}">${K().skala.map((x, j) => `<button type="button" data-x="tahap" data-v="${esc(v.id)}" data-l="${j + 1}" aria-pressed="${c.n[v.id] === j + 1}" title="${esc(x)}"${ro ? ' disabled' : ''}>${j + 1} ${esc(x)}</button>`).join('')}</div></div>`;
    });
    h += '</div>';
  });
  h += `<div class="kr-ul"><label class="f" for="ulT">Ulasan guru kelas (untuk slip)</label><textarea id="ulT" maxlength="${ULASAN_MAKS}" placeholder="Ulasan keseluruhan tentang perkembangan karakter murid ini"${ro ? ' readonly' : ''}>${esc(c.ulasan)}</textarea>
    ${ro ? '' : '<div class="alat" style="margin:6px 0 0"><button class="btn s" type="button" data-x="cadang1">Cadangan ulasan daripada penilaian</button><span class="lemah">Cadangan dibina daripada tahap yang dipilih. Semak dan ubah sebelum menyimpan.</span></div>'}</div>`;
  if (m.catatan.length) h += `<h3 style="margin-top:14px">Catatan pemerhatian guru</h3><ul class="catl">${m.catatan.map(x => `<li>${esc(x.teks)}<small>${esc(x.oleh)} &middot; ${esc(tkh(String(x.masa).slice(0, 10)))}</small></li>`).join('')}</ul>`;
  h += `<div class="nav2"><button class="btn" type="button" data-x="pilihM" data-i="${i - 1}"${i ? '' : ' disabled'}>&lsaquo; Sebelum</button><button class="btn" type="button" data-x="pilihM" data-i="${i + 1}"${i < k.murid.length - 1 ? '' : ' disabled'}>Seterusnya &rsaquo;</button></div></div></div>`;
  return h;
}
function htmlJadual() {
  const k = S.kls, nv = semuaNilai(), ro = !k.bolehUbah;
  let h = `<p class="tolong">Pilih tahap 1 hingga ${K().skala.length} bagi setiap nilai. Ulasan ditulis dalam paparan Satu murid.</p><div class="tbw"><table class="grid"><thead><tr><th>#</th><th>Nama murid</th>${nv.map(v => `<th class="c nv" title="${esc(v.teras)}">${esc(v.nama)}</th>`).join('')}<th class="c">Ulasan</th></tr></thead><tbody>`;
  k.murid.forEach((m, i) => {
    const c = semasa(i);
    h += `<tr><td class="n">${i + 1}</td><td class="nm">${esc(m.nama)}</td>${nv.map(v => {
      const x = c.n[v.id] || 0;
      if (ro) return `<td class="c">${x || '-'}</td>`;
      return `<td class="c"><select data-gi="${i}" data-v="${esc(v.id)}" aria-label="${esc(m.nama + ', ' + v.nama)}"${S.ubah[m.nama] && (S.ubah[m.nama].n[v.id] || 0) !== ((m.n || {})[v.id] || 0) ? ' class="ubah"' : ''}><option value="0">-</option>${K().skala.map((s, j) => `<option value="${j + 1}"${x === j + 1 ? ' selected' : ''}>${j + 1}</option>`).join('')}</select></td>`;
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
    toast(r.disimpan + ' murid disimpan'); lukisKelas();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function csvKelas() {
  const k = S.kls, nv = semuaNilai();
  const rows = [['Bil', 'Nama murid'].concat(nv.map(v => v.teras + ': ' + v.nama), ['Ulasan'])];
  k.murid.forEach((m, i) => { const c = semasa(i); rows.push([i + 1, m.nama].concat(nv.map(v => c.n[v.id] ? c.n[v.id] + ' ' + K().skala[c.n[v.id] - 1] : ''), [c.ulasan])); });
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
  const L = hanya != null ? [k.murid[hanya]] : k.murid;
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

/* ---------- Catatan pemerhatian ---------- */
async function lukisCatatan() {
  const M = S.mula;
  const kelasL = M.kelas.map(k => k.k);
  if (!S.catKelas && kelasL.length) S.catKelas = kelasL[0];
  let h = `<h2>Catatan pemerhatian</h2><p class="sub">Tulis pemerhatian ringkas tentang sikap atau tingkah laku seorang murid, contohnya membantu rakan atau menunjukkan kepimpinan. Catatan hanya dilihat oleh guru kelas murid itu dan penyelaras, untuk membantu mereka menulis laporan.</p>`;
  h += htmlAmaran();
  if (!kelasL.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada kelas dalam laporan karakter tahun ini.</div>');
  h += `<div class="kad cat-f"><div class="baris" style="margin-bottom:10px"><div><label class="f" for="cK">Kelas</label><select id="cK">${kelasL.map(k => `<option${k === S.catKelas ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></div>
    <div style="flex:1;min-width:220px"><label class="f" for="cM">Murid</label><select id="cM"${S.catMurid ? '' : ' disabled'}>${S.catMurid ? '<option value="">Pilih murid</option>' + S.catMurid.map(n => `<option>${esc(n)}</option>`).join('') : '<option>Memuatkan...</option>'}</select></div></div>
    <label class="f" for="cT">Catatan</label><textarea id="cT" maxlength="${CATATAN_MAKS}" placeholder="Contoh: Membantu rakan mengemas makmal tanpa disuruh."></textarea>
    <div class="alat" style="margin:8px 0 0"><span class="lemah" id="cN">0 / ${CATATAN_MAKS}</span><span class="sp"></span><button class="btn b" type="button" data-x="simpanCat">Simpan catatan</button></div></div>`;
  h += '<h3>Catatan saya tahun ini</h3><div id="catSaya"><div class="muat"><span class="spin"></span>Memuatkan...</div></div>';
  $('#view').innerHTML = h;
  if (!S.catMurid) muatMuridCat();
  try { if (!S.cat) S.cat = (await panggil('catatanSaya')).catatan; lukisCatSaya(); }
  catch (e) { const d = $('#catSaya'); if (d) d.innerHTML = `<div class="msg no">${esc(e.message)}</div>`; }
}
async function muatMuridCat() {
  const k = S.catKelas;
  try {
    const r = await panggil('murid', { kelas: k });
    if (S.catKelas !== k) return;
    S.catMurid = r.murid;
    const s = $('#cM'); if (!s) return;
    s.innerHTML = '<option value="">Pilih murid</option>' + r.murid.map(n => `<option>${esc(n)}</option>`).join(''); s.disabled = false;
  } catch (e) { toast(e.message, 'no'); }
}
function lukisCatSaya() {
  const d = $('#catSaya'); if (!d) return;
  if (!S.cat.length) { d.innerHTML = '<div class="kosong">Belum ada catatan.</div>'; return; }
  d.innerHTML = `<ul class="catl">${S.cat.map(c => `<li><b>${esc(c.murid)}</b> (${esc(c.kelas)}): ${esc(c.teks)}<small>${esc(tkh(String(c.masa).slice(0, 10)))} &middot; <button class="pautan" type="button" data-x="padamCat" data-id="${esc(c.id)}">Padam</button></small></li>`).join('')}</ul>`;
}

/* ---------- Ringkasan (penyelaras) ---------- */
async function lukisRingkasan(paksa) {
  if (paksa || !S.rk || S.rk.sesi.id !== S.sesi) {
    $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan ringkasan...</div>';
    try { S.rk = await panggil('ringkasan', { sesi: S.sesi }); }
    catch (e) { $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div>`; return; }
  }
  const R = S.rk, sk = K().skala, nv = semuaNilai();
  const tot = R.kelas.reduce((a, k) => ({ bil: a.bil + k.bil, siap: a.siap + k.siap, separuh: a.separuh + k.separuh }), { bil: 0, siap: 0, separuh: 0 });
  let h = `<h2>Ringkasan</h2><p class="sub">${esc(R.sesi.nama)}. Kemajuan setiap kelas dan taburan tahap bagi setiap nilai.</p>${htmlSesi()}`;
  h += `<div class="ringkas"><div><b>${R.kelas.length}</b><span>kelas</span></div><div><b>${tot.bil}</b><span>murid</span></div><div><b>${tot.siap}</b><span>murid lengkap</span></div><div><b>${tot.bil ? Math.round(tot.siap * 100 / tot.bil) : 0}%</b><span>siap</span></div></div>`;
  h += `<div class="alat"><span class="sp"></span><button class="btn" type="button" data-x="muatRk">Muat semula</button><button class="btn" type="button" data-x="csvRk">CSV untuk laporan</button></div>`;
  h += '<h3>Kemajuan kelas</h3><div class="tbw" style="margin-bottom:18px"><table><thead><tr><th>Kelas</th><th>Guru kelas</th><th class="c">Murid</th><th class="c">Lengkap</th><th class="c">Separuh</th><th class="c">Belum</th><th style="min-width:120px">Siap</th><th></th></tr></thead><tbody>';
  R.kelas.forEach(k => {
    const pc = k.bil ? Math.round(k.siap * 100 / k.bil) : 0;
    h += `<tr><td class="nm">${esc(k.k)}</td><td>${esc(k.gk.join(' / ') || '-')}</td><td class="c">${k.bil}</td><td class="c">${k.siap}</td><td class="c">${k.separuh}</td><td class="c">${k.bil - k.siap - k.separuh}</td><td>${pc}%<div class="bar"><i style="width:${pc}%"></i></div></td><td><button class="btn s" type="button" data-x="keKelas" data-k="${esc(k.k)}">Buka</button></td></tr>`;
  });
  h += '</tbody></table></div>';
  const tk = [...new Set(R.kelas.map(k => k.t))].sort((a, b) => a - b);
  h += `<div class="alat"><h3 style="margin:0">Taburan tahap mengikut nilai</h3><span class="sp"></span><select id="rkF" aria-label="Tapis"><option value="">Semua kelas</option>${tk.map(t => `<option value="t${t}"${S.rkF === 't' + t ? ' selected' : ''}>${namaT(t)}</option>`).join('')}${R.kelas.map(k => `<option value="k${esc(k.k)}"${S.rkF === 'k' + k.k ? ' selected' : ''}>${esc(k.k)}</option>`).join('')}</select></div>`;
  const pilihK = R.kelas.filter(k => !S.rkF || (S.rkF[0] === 't' ? 't' + k.t === S.rkF : 'k' + k.k === S.rkF));
  h += `<div class="tbw"><table><thead><tr><th>Teras</th><th>Nilai</th>${sk.map((x, i) => `<th class="c" title="${esc(x)}">${i + 1}</th>`).join('')}<th class="c">Dinilai</th><th class="c">Tahap ${sk.length - 1}-${sk.length}</th></tr></thead><tbody>`;
  nv.forEach(v => {
    const a = new Array(sk.length).fill(0);
    pilihK.forEach(k => { (k.taburan[v.id] || []).forEach((c, i) => { if (i < a.length) a[i] += c; }); });
    const n = a.reduce((x, y) => x + y, 0), atas = n ? Math.round((a[a.length - 1] + (a[a.length - 2] || 0)) * 100 / n) : null;
    h += `<tr><td class="lemah">${esc(v.teras)}</td><td>${esc(v.nama)}</td>${a.map(c => `<td class="c">${c || '-'}</td>`).join('')}<td class="c">${n}</td><td class="c"><b>${atas == null ? '-' : atas + '%'}</b></td></tr>`;
  });
  h += `</tbody></table></div><p class="lemah" style="margin-top:8px">Skala: ${sk.map((x, i) => (i + 1) + ' ' + esc(x)).join(', ')}.</p>`;
  $('#view').innerHTML = h;
}
function csvRingkasan() {
  const R = S.rk, sk = K().skala, nv = semuaNilai();
  const rows = [['Kelas', 'Tingkatan', 'Guru kelas', 'Murid', 'Lengkap', 'Separuh', 'Teras', 'Nilai'].concat(sk.map((x, i) => (i + 1) + ' ' + x))];
  R.kelas.forEach(k => nv.forEach(v => { const a = k.taburan[v.id] || []; rows.push([k.k, k.t, k.gk.join(' / '), k.bil, k.siap, k.separuh, v.teras, v.nama].concat(sk.map((x, i) => a[i] || 0))); }));
  simpanCsv(failNama('Ringkasan_karakter_' + R.sesi.nama) + '.csv', rows);
}

/* ---------- Tetapan (penyelaras) ---------- */
function salinKonfig() { const k = K(); return { tingkatan: k.tingkatan.slice(), skala: k.skala.slice(), teras: JSON.parse(JSON.stringify(k.teras)), sesi: k.sesi.map(s => ({ id: s.id, nama: s.nama, buka: s.buka, tutup: s.tutup })), _ubah: false }; }
function lukisTetapan() {
  if (!S.edit) S.edit = salinKonfig();
  const E = S.edit;
  let h = `<h2>Tetapan laporan karakter ${S.mula.tahun}</h2><p class="sub">Penyelaras ialah guru dengan suis Urus laporan karakter dalam Urus guru (lalai: PK, PK Pentadbiran dan Pengetua). Teras dan nilai lalai diambil daripada ringkasan modul Pendidikan Karakter Kurikulum 2027; ubah mengikut panduan sekolah.</p>`;
  if (!K().disimpan) h += '<div class="msg amb">Tetapan ini belum disimpan. Guru kelas boleh mula mengisi, tetapi peringatan di Ruang Guru hanya dihantar selepas tetapan disimpan dengan tarikh buka.</div>';
  h += `<div class="tet ted"><div class="kad"><h3>Tingkatan terlibat</h3><div class="baris">${[1, 2, 3, 4, 5, 6].map(t => `<label class="cb"><input type="checkbox" data-et="tk" value="${t}"${E.tingkatan.includes(t) ? ' checked' : ''}> ${namaT(t)}</label>`).join('')}</div><p class="lemah" style="margin:8px 0 0">Kurikulum 2027 bermula dengan Tingkatan 1 pada 2027.</p></div>`;
  h += `<div class="kad"><h3>Sesi laporan</h3><p class="lemah" style="margin:0 0 8px">Tarikh kosong bermaksud sentiasa dibuka. Selepas tarikh tutup, hanya penyelaras boleh membetulkan.</p>`;
  E.sesi.forEach((s, i) => { h += `<div class="ses"><input data-es="nama" data-i="${i}" value="${esc(s.nama)}" maxlength="60" aria-label="Nama sesi"><input type="date" data-es="buka" data-i="${i}" value="${esc(s.buka)}" aria-label="Tarikh buka"><input type="date" data-es="tutup" data-i="${i}" value="${esc(s.tutup)}" aria-label="Tarikh tutup"><button class="btn s no" type="button" data-x="buangSesi" data-i="${i}"${E.sesi.length > 1 ? '' : ' disabled'}>Buang</button></div>`; });
  h += `${E.sesi.length < 4 ? '<button class="btn s" type="button" data-x="tambahSesi">Tambah sesi</button>' : ''}</div>`;
  h += `<div class="kad"><h3>Skala pemerhatian</h3><p class="lemah" style="margin:0 0 8px">Dari tahap paling rendah ke paling tinggi (2 hingga 6 tahap).</p>`;
  E.skala.forEach((s, i) => { h += `<div class="row"><b style="width:20px">${i + 1}</b><input data-esk="${i}" value="${esc(s)}" maxlength="40" aria-label="Tahap ${i + 1}"><button class="btn s no" type="button" data-x="buangSkala" data-i="${i}"${E.skala.length > 2 ? '' : ' disabled'}>Buang</button></div>`; });
  h += `${E.skala.length < 6 ? '<button class="btn s" type="button" data-x="tambahSkala">Tambah tahap</button>' : ''}</div>`;
  h += `<div class="kad"><h3>Teras dan nilai</h3><p class="lemah" style="margin:0 0 8px">Nilai yang dibuang tidak memadam penilaian lama; ia cuma tidak dipaparkan lagi.</p>`;
  E.teras.forEach((t, i) => {
    h += `<div class="blok"><div class="row"><input data-ett="${i}" value="${esc(t.nama)}" maxlength="40" aria-label="Nama teras"><button class="btn s no" type="button" data-x="buangTeras" data-i="${i}"${E.teras.length > 1 ? '' : ' disabled'}>Buang teras</button></div>`;
    t.nilai.forEach((v, j) => { h += `<div class="row" style="padding-left:18px"><input data-etv="${i}" data-j="${j}" value="${esc(v.nama)}" maxlength="60" aria-label="Nilai"><button class="btn s no" type="button" data-x="buangNilai" data-i="${i}" data-j="${j}"${t.nilai.length > 1 ? '' : ' disabled'}>Buang</button></div>`; });
    h += `<button class="btn s" type="button" data-x="tambahNilai" data-i="${i}" style="margin-left:18px">Tambah nilai</button></div>`;
  });
  h += '<button class="btn s" type="button" data-x="tambahTeras">Tambah teras</button></div>';
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanTet">Simpan tetapan</button><button class="btn" type="button" data-x="batalTet">Batal perubahan</button>${E._ubah ? '<span class="tanda">Ada perubahan belum disimpan</span>' : ''}</div></div>`;
  $('#view').innerHTML = h;
}
async function simpanTetapan(b) {
  const E = S.edit;
  if (E.sesi.some(s => !s.nama.trim())) { toast('Setiap sesi perlu nama.', 'no'); return; }
  if (E.skala.some(s => !s.trim())) { toast('Setiap tahap skala perlu nama.', 'no'); return; }
  if (E.teras.some(t => !t.nama.trim() || t.nilai.some(v => !v.nama.trim()))) { toast('Isi nama setiap teras dan nilai, atau buang yang kosong.', 'no'); return; }
  sibuk(b, true);
  try {
    const r = await panggil('tetapan', { konfig: { tingkatan: E.tingkatan, skala: E.skala, teras: E.teras, sesi: E.sesi } });
    S.edit = null; S.kls = null; S.rk = null;
    terima(await panggil('mula'));
    toast('Tetapan disimpan'); lukisTetapan();
    return r;
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}

/* ---------- acara ---------- */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  if (x === 'bukaK' || x === 'keKelas') { if (x === 'keKelas') { S.tab = 'kelas'; } S.i = 0; bukaKelas(b.dataset.k); if (x === 'keKelas') { $$('#tabs [data-tab]').forEach(t => t.setAttribute('aria-pressed', t.dataset.tab === 'kelas')); window.scrollTo(0, 0); } }
  else if (x === 'keSenarai') { if (!bolehTinggal()) return; S.kelas = ''; S.kls = null; lukis(); }
  else if (x === 'paparan') { S.paparan = b.dataset.v; lukisKelas(); }
  else if (x === 'pilihM') { const i = Number(b.dataset.i); if (i < 0 || i >= S.kls.murid.length) return; S.i = i; lukisKelas(); const s = $('.kr-sen [aria-current="true"]'); if (s && s.scrollIntoView) s.scrollIntoView({ block: 'nearest' }); }
  else if (x === 'tahap') {
    const v = b.dataset.v, l = Number(b.dataset.l);
    ubahMurid(S.i, c => { c.n[v] = c.n[v] === l ? 0 : l; });
    const c = semasa(S.i);
    $$(`.sk button[data-v="${v}"]`).forEach(y => y.setAttribute('aria-pressed', Number(y.dataset.l) === c.n[v]));
    kemasSimpanBtn();
  }
  else if (x === 'cadang1') {
    const m = S.kls.murid[S.i], c = semasa(S.i), t = cadangan(m, c);
    if (!t) { toast('Pilih tahap bagi beberapa nilai dahulu.', 'no'); return; }
    if (c.ulasan.trim() && !confirm('Gantikan ulasan sedia ada dengan cadangan?')) return;
    ubahMurid(S.i, u => { u.ulasan = t; }); $('#ulT').value = t; kemasSimpanBtn();
  }
  else if (x === 'cadangSemua') {
    let n = 0;
    S.kls.murid.forEach((m, i) => { const c = semasa(i); if (c.ulasan.trim()) return; const t = cadangan(m, c); if (t) { ubahMurid(i, u => { u.ulasan = t; }); n++; } });
    toast(n ? n + ' ulasan cadangan diisi. Semak, ubah jika perlu, dan tekan Simpan.' : 'Tiada ulasan kosong yang boleh diisi (pilih tahap nilai dahulu).');
    lukisKelas();
  }
  else if (x === 'simpanK') simpanKelas(b);
  else if (x === 'slip') slipPdf(b);
  else if (x === 'slip1') slipPdf(b, Number(b.dataset.i));
  else if (x === 'csvK') csvKelas();
  else if (x === 'simpanCat') {
    const m = $('#cM').value, t = $('#cT').value.trim();
    if (!m) { toast('Pilih murid dahulu.', 'no'); return; }
    if (!t) { toast('Tulis catatan dahulu.', 'no'); return; }
    sibuk(b, true);
    try {
      const r = await panggil('catatan', { kelas: S.catKelas, murid: m, teks: t });
      (S.cat = S.cat || []).unshift(r.catatan); $('#cT').value = ''; $('#cN').textContent = '0 / ' + CATATAN_MAKS;
      toast('Catatan disimpan'); lukisCatSaya();
      if (S.kls && S.kls.kelas === S.catKelas) S.kls = null;
    } catch (err) { toast(err.message, 'no'); }
    sibuk(b, false);
  }
  else if (x === 'padamCat') {
    if (!confirm('Padam catatan ini?')) return;
    try { await panggil('padamCatatan', { id: b.dataset.id }); S.cat = S.cat.filter(c => c.id !== b.dataset.id); S.kls = null; toast('Catatan dipadam'); lukisCatSaya(); }
    catch (err) { toast(err.message, 'no'); }
  }
  else if (x === 'muatRk') lukisRingkasan(true);
  else if (x === 'csvRk') csvRingkasan();
  else if (S.edit && x.startsWith('tambah') || S.edit && x.startsWith('buang')) {
    const E = S.edit, i = Number(b.dataset.i), j = Number(b.dataset.j);
    if (x === 'tambahSesi') E.sesi.push({ id: '', nama: 'Laporan ' + (E.sesi.length + 1), buka: '', tutup: '' });
    else if (x === 'buangSesi') { if (!confirm('Buang sesi ini? Penilaian yang sudah disimpan untuk sesi ini tidak dipadam tetapi tidak dipaparkan lagi.')) return; E.sesi.splice(i, 1); }
    else if (x === 'tambahSkala') E.skala.push('');
    else if (x === 'buangSkala') E.skala.splice(i, 1);
    else if (x === 'tambahTeras') E.teras.push({ id: '', nama: '', nilai: [{ id: '', nama: '' }] });
    else if (x === 'buangTeras') { if (!confirm('Buang teras ini dan semua nilainya?')) return; E.teras.splice(i, 1); }
    else if (x === 'tambahNilai') E.teras[i].nilai.push({ id: '', nama: '' });
    else if (x === 'buangNilai') E.teras[i].nilai.splice(j, 1);
    E._ubah = true; lukisTetapan();
  }
  else if (x === 'simpanTet') simpanTetapan(b);
  else if (x === 'batalTet') { S.edit = null; lukisTetapan(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'ulT' && S.kls) { ubahMurid(S.i, u => { u.ulasan = t.value; }); kemasSimpanBtn(); return; }
  if (t.id === 'cT') { const n = $('#cN'); if (n) n.textContent = t.value.length + ' / ' + CATATAN_MAKS; return; }
  ubahTet(t);
});
function ubahTet(t) {
  if (!S.edit) return;
  const E = S.edit;
  if (t.dataset.es) { E.sesi[Number(t.dataset.i)][t.dataset.es] = t.value; E._ubah = true; }
  else if (t.dataset.esk !== undefined) { E.skala[Number(t.dataset.esk)] = t.value; E._ubah = true; }
  else if (t.dataset.ett !== undefined) { E.teras[Number(t.dataset.ett)].nama = t.value; E._ubah = true; }
  else if (t.dataset.etv !== undefined) { E.teras[Number(t.dataset.etv)].nilai[Number(t.dataset.j)].nama = t.value; E._ubah = true; }
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'sesiP') {
    if (!bolehTinggal()) { t.value = S.sesi; return; }
    S.sesi = t.value; S.kls = null; tulisHash();
    if (S.tab === 'kelas') { if (S.kelas) bukaKelas(S.kelas, true); else lukisSenaraiKelas(); }
    else if (S.tab === 'ringkasan') lukisRingkasan(true);
  }
  else if (t.matches('select[data-gi]') && S.kls) {
    const i = Number(t.dataset.gi), v = t.dataset.v, l = Number(t.value);
    ubahMurid(i, c => { c.n[v] = l; });
    const m = S.kls.murid[i];
    t.classList.toggle('ubah', !!S.ubah[m.nama] && (S.ubah[m.nama].n[v] || 0) !== ((m.n || {})[v] || 0));
    kemasSimpanBtn();
  }
  else if (t.id === 'cK') { S.catKelas = t.value; S.catMurid = null; const s = $('#cM'); s.innerHTML = '<option>Memuatkan...</option>'; s.disabled = true; muatMuridCat(); }
  else if (t.id === 'rkF') { S.rkF = t.value; lukisRingkasan(); }
  else if (S.edit && t.dataset.et === 'tk') { S.edit.tingkatan = $$('[data-et="tk"]').filter(c => c.checked).map(c => Number(c.value)); S.edit._ubah = true; }
  else ubahTet(t);
});

/* ---------- Pelaksanaan harian (laporan sesi pagi) ---------- */
const HARI_N = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const H_CATATAN_MAKS = 300, H_NILAI_MAKS = 5, GAMBAR_PX = 1024;
const hariSenarai = L => L.map(n => HARI_N[n]).join(', ');
function htmlHNav() {
  if (!S.h || !S.h.urus) return '';
  const b = (v, t) => `<button class="btn s${S.hv === v ? ' b' : ''}" type="button" data-x="hView" data-v="${v}">${t}</button>`;
  return `<div class="alat">${b('saya', 'Tugasan saya')}${b('grid', 'Pantau kelas')}${b('tet', 'Tetapan harian')}</div>`;
}
function htmlStatusH(r, lewat) {
  if (!r) return `<span class="pill ${lewat ? 'merah' : 'amb'}">${lewat ? 'Belum diisi (lewat)' : 'Belum diisi'}</span>`;
  if (r.status === 'ya') return `<span class="pill ok">Dilaksanakan</span>${r.lewat ? ' <span class="pill">Diisi lewat</span>' : ''}`;
  return `<span class="pill merah">Tidak dilaksanakan</span>${r.sebab ? ' <span class="pill">' + esc(r.sebab) + '</span>' : ''}`;
}
async function lukisHarian(paksa) {
  if (paksa || !S.h) {
    $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan pelaksanaan harian...</div>';
    try { S.h = (await panggil('harian')).harian; }
    catch (e) { $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="hMuat">Cuba lagi</button>`; return; }
  }
  if (!S.h.urus && S.hv !== 'saya') S.hv = 'saya';
  if (S.hF) return lukisBorangH();
  if (S.hv === 'grid') return lukisGridH();
  if (S.hv === 'tet') return lukisTetH();
  const H = S.h, k = H.konfig;
  let h = `<h2>Pelaksanaan harian</h2><p class="sub">Laporan ringkas setiap sesi Pembentukan Karakter (${esc(k.masa)} hingga ${esc(k.tamat)}, ${esc(hariSenarai(k.hari))}) sebagai bukti pelaksanaan. Kelas anda diambil daripada jadual waktu aSc pada waktu itu; jika ada relief yang diterbitkan, guru relief yang mengisi.</p>`;
  h += htmlHNav();
  if (!k.mula) {
    h += `<div class="msg amb">Laporan pelaksanaan harian belum bermula. ${H.urus ? 'Tetapkan tarikh mula dalam Tetapan harian. Tiada tugasan atau peringatan dihantar sebelum itu.' : 'Penyelaras belum menetapkan tarikh mula.'}</div>`;
    return void ($('#view').innerHTML = h);
  }
  if (!H.jadual) {
    h += `<div class="msg amb">Jadual waktu aSc belum dimuat naik dalam Jadual Relief, jadi sistem belum tahu guru bagi setiap kelas.${H.urus ? ' Penyelaras masih boleh mengisi laporan dalam Pantau kelas.' : ''}</div>`;
    return void ($('#view').innerHTML = h);
  }
  if (!H.waktu) h += `<div class="msg amb">Tiada waktu dalam jadual aSc yang meliputi ${esc(k.masa)}. Semak masa sesi dalam Tetapan harian.</div>`;
  else h += `<p class="lemah" style="margin:-6px 0 12px">Waktu ${H.waktu.n} dalam jadual aSc (${esc(H.waktu.mula)} hingga ${esc(H.waktu.tamat)}). Mula ${esc(tkh(k.mula))}.</p>`;
  if (!H.sekolah) h += `<div class="msg">Hari ini bukan hari sesi Pembentukan Karakter.</div>`;
  if (!H.tugas.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada kelas Pembentukan Karakter untuk anda dalam 10 hari sesi yang lepas.</div>');
  const kum = {};
  H.tugas.forEach(x => { (kum[x.t] = kum[x.t] || []).push(x); });
  Object.keys(kum).sort().reverse().forEach(t => {
    h += `<div class="grp">${esc(kum[t][0].hari)}, ${esc(tkh(t))}${t === H.hariIni ? ' &middot; hari ini' : ''}</div><div class="kg">`;
    kum[t].forEach(x => {
      h += `<button class="kk hk${x.r ? '' : ' belum'}" type="button" data-x="hBuka" data-t="${esc(x.t)}" data-k="${esc(x.kelas)}"><b>${esc(x.kelas)}${x.relief ? ' <span class="pill">Relief</span>' : ''}</b>
        <span class="m">${htmlStatusH(x.r, x.lewat)}</span><span class="m">${x.r ? (x.r.status === 'ya' ? esc(x.r.aktiviti) + ' &middot; ' + x.r.nilai.length + ' nilai' : 'Diisi oleh ' + esc(x.r.oleh)) : 'Tekan untuk mengisi'}</span></button>`;
    });
    h += '</div>';
  });
  $('#view').innerHTML = h;
}
function namaNilaiH(id) { for (const t of S.h.teras) for (const v of t.nilai) if (v.id === id) return v.nama; return id; }
function bukaBorangH(t, kelas, r, dari) {
  r = r || null;
  S.hF = { t, kelas, dari: dari || 'saya', r, status: r ? r.status : '', nilai: r ? r.nilai.slice() : [], aktiviti: r ? r.aktiviti : '', sebab: r ? r.sebab : '',
    catatan: r ? r.catatan : '', hadir: r && r.hadir !== '' ? String(r.hadir) : '', adaGambar: !!(r && r.gambar), gambarBaru: '', buangGambar: false, ubah: false };
  lukisBorangH(); window.scrollTo(0, 0);
}
function lukisBorangH() {
  const F = S.hF, H = S.h, x = H.tugas.find(y => y.t === F.t && y.kelas === F.kelas);
  let h = `<div class="alat"><button class="btn s" type="button" data-x="hTutup">&lsaquo; ${F.dari === 'grid' ? 'Pantau kelas' : 'Tugasan saya'}</button><span class="sp"></span></div>
    <h2>${esc(F.kelas)}</h2><p class="sub">${esc(HARI_N[new Date(F.t + 'T00:00:00Z').getUTCDay()])}, ${esc(tkh(F.t))} &middot; ${esc(H.konfig.masa)} hingga ${esc(H.konfig.tamat)}${x && x.relief ? ' &middot; relief' : ''}</p>`;
  if (F.dari === 'grid') h += '<div class="msg">Anda mengisi sebagai penyelaras. Nama anda direkodkan sebagai pengisi.</div>';
  if (F.r) h += `<div class="msg ok">Sudah diisi oleh ${esc(F.r.oleh)} pada ${esc(tkh(String(F.r.masa).slice(0, 10)))} ${esc(String(F.r.masa).slice(11, 16))}. Anda boleh mengemas kini.</div>`;
  else if (x && x.lewat) h += '<div class="msg amb">Laporan ini sudah melepasi tempoh mengisi dan akan ditanda sebagai diisi lewat.</div>';
  h += `<div class="kad hf"><label class="f">Adakah sesi dilaksanakan?</label><div class="sk hs"><button type="button" data-x="hStatus" data-v="ya" aria-pressed="${F.status === 'ya'}">Dilaksanakan</button><button type="button" data-x="hStatus" data-v="tidak" aria-pressed="${F.status === 'tidak'}">Tidak dilaksanakan</button></div>`;
  if (F.status === 'tidak') {
    h += `<label class="f" for="hSebab" style="margin-top:14px">Sebab</label><select id="hSebab"><option value="">Pilih sebab</option>${H.sebab.map(s => `<option${s === F.sebab ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select>`;
  } else if (F.status === 'ya') {
    h += `<label class="f" style="margin-top:14px">Nilai yang diterapkan <span class="lemah" id="hNb">(${F.nilai.length} / ${H_NILAI_MAKS})</span></label>`;
    H.teras.forEach(t => {
      h += `<div class="teras"><h4>${esc(t.nama)}</h4><div class="chips">${t.nilai.map(v => `<button type="button" data-x="hNilai" data-v="${esc(v.id)}" aria-pressed="${F.nilai.includes(v.id)}">${esc(v.nama)}</button>`).join('')}</div></div>`;
    });
    h += `<div class="baris"><div style="flex:1;min-width:200px"><label class="f" for="hAkt">Aktiviti</label><select id="hAkt"><option value="">Pilih aktiviti</option>${H.aktiviti.map(s => `<option${s === F.aktiviti ? ' selected' : ''}>${esc(s)}</option>`).join('')}</select></div>
      <div><label class="f" for="hHadir">Murid hadir (pilihan)</label><input id="hHadir" type="number" min="0" max="80" inputmode="numeric" value="${esc(F.hadir)}" style="width:120px"></div></div>`;
  }
  if (F.status) {
    h += `<label class="f" for="hCat" style="margin-top:14px">Catatan ${F.status === 'tidak' && F.sebab === 'Lain-lain' ? '(wajib untuk Lain-lain)' : '(pilihan)'}</label><textarea id="hCat" maxlength="${H_CATATAN_MAKS}" placeholder="${F.status === 'ya' ? 'Contoh: Murid berkongsi pengalaman membantu keluarga.' : 'Sebab ringkas'}">${esc(F.catatan)}</textarea><div class="lemah" id="hCn">${F.catatan.length} / ${H_CATATAN_MAKS}</div>`;
    h += `<label class="f" style="margin-top:14px">Gambar bukti (pilihan, satu gambar)</label><div class="gb">`;
    if (F.gambarBaru) h += `<img src="${F.gambarBaru}" alt="Gambar baharu"><button class="btn s no" type="button" data-x="hBuangBaru">Buang gambar ini</button>`;
    else if (F.adaGambar && !F.buangGambar) h += `<span class="pill ok">Gambar sudah dimuat naik</span><button class="btn s" type="button" data-x="hLihatG" data-t="${esc(F.t)}" data-k="${esc(F.kelas)}">Lihat</button><button class="btn s no" type="button" data-x="hBuangG">Buang</button><label class="btn s">Tukar<input type="file" accept="image/*" id="hFail" hidden></label>`;
    else h += `<label class="btn s">Pilih gambar<input type="file" accept="image/*" id="hFail" hidden></label>${F.buangGambar ? '<span class="lemah">Gambar lama akan dibuang semasa disimpan.</span>' : '<span class="lemah">Gambar dikecilkan secara automatik sebelum dihantar.</span>'}`;
    h += '</div>';
  }
  h += `<div class="alat" style="margin:16px 0 0"><span class="sp"></span><button class="btn b" type="button" data-x="hSimpan"${F.status ? '' : ' disabled'}>Simpan laporan</button></div></div>`;
  h += '<div id="hGb"></div>';
  $('#view').innerHTML = h;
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
async function simpanH(b) {
  const F = S.hF;
  if (F.status === 'tidak' && !F.sebab) return void toast('Pilih sebab dahulu.', 'no');
  if (F.status === 'tidak' && F.sebab === 'Lain-lain' && !F.catatan.trim()) return void toast('Tulis sebab ringkas dalam catatan.', 'no');
  if (F.status === 'ya' && !F.nilai.length) return void toast('Pilih sekurang-kurangnya satu nilai.', 'no');
  if (F.status === 'ya' && !F.aktiviti) return void toast('Pilih jenis aktiviti.', 'no');
  sibuk(b, true);
  try {
    const d = { tarikh: F.t, kelas: F.kelas, status: F.status, catatan: F.catatan.trim() };
    if (F.status === 'ya') Object.assign(d, { nilai: F.nilai, aktiviti: F.aktiviti, hadir: F.hadir });
    else d.sebab = F.sebab;
    if (F.gambarBaru) d.gambar = F.gambarBaru; else if (F.buangGambar) d.buangGambar = true;
    const r = await panggil('simpanHarian', d);
    const x = S.h.tugas.find(y => y.t === F.t && y.kelas === F.kelas); if (x) x.r = r.rekod;
    const dari = F.dari; S.hF = null;
    if (dari === 'grid') { S.g = null; S.gSel = { k: d.kelas, t: d.tarikh }; }
    toast('Laporan pelaksanaan disimpan'); lukisHarian();
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
async function lihatGambarH(b) {
  sibuk(b, true);
  try {
    const r = await panggil('gambarHarian', { tarikh: b.dataset.t, kelas: b.dataset.k });
    const d = $('#hGb'); if (d) { d.innerHTML = `<div class="kad gbz"><img src="${r.data}" alt="Gambar pelaksanaan ${esc(b.dataset.k)}"><button class="btn s" type="button" data-x="hTutupG">Tutup gambar</button></div>`; d.scrollIntoView && d.scrollIntoView({ block: 'nearest' }); }
  } catch (e) { toast(e.message, 'no'); }
  sibuk(b, false);
}

/* --- Pantau kelas (penyelaras) --- */
async function lukisGridH(paksa) {
  if (!S.gBulan) S.gBulan = S.h.hariIni.slice(0, 7);
  if (paksa || !S.g || S.g.bulan !== S.gBulan) {
    $('#view').innerHTML = '<div class="muat"><span class="spin"></span>Memuatkan rekod pelaksanaan...</div>';
    try { S.g = (await panggil('gridHarian', { bulan: S.gBulan })).grid; }
    catch (e) { $('#view').innerHTML = htmlHNav() + `<div class="msg no">${esc(e.message)}</div>`; return; }
  }
  const G = S.g;
  let h = `<h2>Pantau pelaksanaan</h2><p class="sub">Rekod setiap kelas bagi bulan dipilih. &#10003; dilaksanakan, &#10007; tidak dilaksanakan, &ndash; belum diisi, R relief. Tekan petak untuk butiran atau untuk mengisi bagi pihak guru.</p>${htmlHNav()}`;
  h += `<div class="alat"><input type="month" id="gBulan" value="${esc(G.bulan)}" aria-label="Bulan"><span class="sp"></span><button class="btn" type="button" data-x="gMuat">Muat semula</button><button class="btn emas" type="button" data-x="gPdf">PDF bulanan</button><button class="btn" type="button" data-x="gCsv">CSV</button></div>`;
  if (!G.konfig.mula) return void ($('#view').innerHTML = h + '<div class="msg amb">Tetapkan tarikh mula dalam Tetapan harian dahulu.</div>');
  if (!G.jadual) h += '<div class="msg amb">Jadual waktu aSc belum dimuat naik, jadi guru bagi setiap kelas belum diketahui.</div>';
  if (!G.hari.length) return void ($('#view').innerHTML = h + '<div class="kosong">Tiada hari sesi dalam bulan ini.</div>');
  const tot = G.kelas.reduce((a, k) => { const j = G.kelasJ[k]; return { j: a.j + j.j, ya: a.ya + j.ya, tidak: a.tidak + j.tidak, belum: a.belum + j.belum }; }, { j: 0, ya: 0, tidak: 0, belum: 0 });
  h += `<div class="ringkas"><div><b>${G.hari.length}</b><span>hari sesi</span></div><div><b>${tot.ya}</b><span>dilaksanakan</span></div><div><b>${tot.tidak}</b><span>tidak dilaksanakan</span></div><div><b>${tot.belum}</b><span>belum diisi</span></div><div><b>${tot.j ? Math.round(tot.ya * 100 / tot.j) : 0}%</b><span>kadar pelaksanaan</span></div></div>`;
  h += htmlGridJadual(G, false);
  h += '<div id="gDet"></div>';
  h += `<h3 style="margin-top:18px">Mengikut guru</h3><div class="tbw"><table><thead><tr><th>Guru</th><th class="c">Sesi</th><th class="c">Dilaksanakan</th><th class="c">Tidak</th><th class="c">Belum diisi</th><th class="c">Kadar</th></tr></thead><tbody>${G.guru.map(g => `<tr><td class="nm">${esc(g.n)}</td><td class="c">${g.j}</td><td class="c">${g.ya}</td><td class="c">${g.tidak}</td><td class="c${g.belum ? ' merahT' : ''}">${g.belum}</td><td class="c"><b>${g.j ? Math.round(g.ya * 100 / g.j) : 0}%</b></td></tr>`).join('') || '<tr><td colspan="6" class="lemah">Tiada rekod lagi.</td></tr>'}</tbody></table></div>`;
  $('#view').innerHTML = h;
  if (S.gSel) lukisDetG();
}
function simbolH(c) { return !c ? '' : c.s === 'ya' ? '&#10003;' : c.s === 'tidak' ? '&#10007;' : '&ndash;'; }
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
function lukisDetG() {
  const d = $('#gDet'); if (!d || !S.gSel) return;
  const G = S.g, c = G.sel[S.gSel.k] && G.sel[S.gSel.k][S.gSel.t], r = c && c.r;
  let h = `<div class="kad det"><div class="alat" style="margin:0 0 8px"><h3 style="margin:0">${esc(S.gSel.k)}, ${esc(tkh(S.gSel.t))}</h3><span class="sp"></span><button class="btn s" type="button" data-x="gTutup">Tutup</button></div>`;
  h += `<p style="margin:0 0 6px">Guru: <b>${esc(c && c.g.length ? c.g.join(', ') : 'tiada dalam jadual')}</b>${c && c.rl ? ' <span class="pill">Relief</span>' : ''}</p>`;
  h += `<p style="margin:0 0 6px">${htmlStatusH(r, false)}</p>`;
  if (r) {
    if (r.status === 'ya') h += `<p style="margin:0 0 6px">Nilai: ${esc(r.nilai.map(namaNilaiH).join(', '))}<br>Aktiviti: ${esc(r.aktiviti)}${r.hadir !== '' ? ' &middot; ' + esc(r.hadir) + ' murid hadir' : ''}</p>`;
    if (r.catatan) h += `<p style="margin:0 0 6px">Catatan: ${esc(r.catatan)}</p>`;
    h += `<p class="lemah" style="margin:0 0 8px">Diisi oleh ${esc(r.oleh)} pada ${esc(tkh(String(r.masa).slice(0, 10)))} ${esc(String(r.masa).slice(11, 16))}${r.lewat ? ' (lewat)' : ''}</p>`;
  }
  h += `<div class="alat" style="margin:0">${r && r.gambar ? `<button class="btn s" type="button" data-x="hLihatG" data-t="${esc(S.gSel.t)}" data-k="${esc(S.gSel.k)}">Lihat gambar</button>` : ''}<button class="btn s b" type="button" data-x="gIsi">${r ? 'Kemas kini bagi pihak guru' : 'Isi bagi pihak guru'}</button></div><div id="hGb"></div></div>`;
  d.innerHTML = h;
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

/* --- Tetapan harian (penyelaras) --- */
function lukisTetH() {
  const k = S.h.konfig;
  if (!S.hE) S.hE = { mula: k.mula, hari: k.hari.slice(), masa: k.masa, tamat: k.tamat, tingkatan: k.tingkatan.slice(), tenggang: k.tenggang, tiada: k.tiada.map(x => ({ t: x.t, sebab: x.sebab })), _ubah: false };
  const E = S.hE;
  let h = `<h2>Tetapan pelaksanaan harian ${S.mula.tahun}</h2><p class="sub">Sistem mencari waktu dalam jadual aSc yang meliputi masa mula sesi, kemudian menugaskan guru yang mengajar setiap kelas pada waktu itu. Relief yang diterbitkan menggantikan guru asal.</p>${htmlHNav()}`;
  if (!k.mula) h += '<div class="msg amb">Laporan harian belum bermula. Tiada tugasan atau peringatan sehingga tarikh mula ditetapkan dan disimpan.</div>';
  h += `<div class="tet ted"><div class="kad"><h3>Tarikh dan masa</h3><div class="baris">
    <div><label class="f" for="eMula">Tarikh mula</label><input type="date" id="eMula" data-eh="mula" value="${esc(E.mula)}"></div>
    <div><label class="f" for="eMasa">Masa mula</label><input type="time" id="eMasa" data-eh="masa" value="${esc(E.masa)}"></div>
    <div><label class="f" for="eTamat">Masa tamat</label><input type="time" id="eTamat" data-eh="tamat" value="${esc(E.tamat)}"></div>
    <div><label class="f" for="eTg">Tempoh mengisi (hari sesi)</label><input type="number" id="eTg" data-eh="tenggang" min="0" max="10" value="${esc(E.tenggang)}" style="width:110px"></div></div>
    <p class="lemah" style="margin:8px 0 0">Laporan yang diisi selepas tempoh ini ditanda lewat. Guru boleh mengisi sehingga 31 hari ke belakang; selepas itu hanya penyelaras.</p></div>`;
  h += `<div class="kad"><h3>Hari sesi</h3><div class="baris">${[1, 2, 3, 4, 5].map(d => `<label class="cb"><input type="checkbox" data-eh="hari" value="${d}"${E.hari.includes(d) ? ' checked' : ''}> ${HARI_N[d]}</label>`).join('')}</div></div>`;
  h += `<div class="kad"><h3>Tingkatan terlibat</h3><div class="baris">${[1, 2, 3, 4, 5, 6].map(t => `<label class="cb"><input type="checkbox" data-eh="tk" value="${t}"${E.tingkatan.includes(t) ? ' checked' : ''}> ${namaT(t)}</label>`).join('')}</div></div>`;
  h += `<div class="kad"><h3>Tarikh tiada sesi</h3><p class="lemah" style="margin:0 0 8px">Cuti, peperiksaan, hari sukan atau program sekolah. Tiada tugasan pada tarikh ini.</p>`;
  E.tiada.forEach((x, i) => { h += `<div class="row"><input type="date" data-eht="t" data-i="${i}" value="${esc(x.t)}" aria-label="Tarikh" style="flex:none"><input data-eht="sebab" data-i="${i}" value="${esc(x.sebab)}" maxlength="60" placeholder="Sebab, contohnya Hari Sukan" aria-label="Sebab"><button class="btn s no" type="button" data-x="hBuangTiada" data-i="${i}">Buang</button></div>`; });
  h += `<button class="btn s" type="button" data-x="hTambahTiada">Tambah tarikh</button></div>`;
  h += `<div class="melekat"><button class="btn b" type="button" data-x="hSimpanTet">Simpan tetapan harian</button><button class="btn" type="button" data-x="hBatalTet">Batal perubahan</button>${E._ubah ? '<span class="tanda">Ada perubahan belum disimpan</span>' : ''}</div></div>`;
  $('#view').innerHTML = h;
}
async function simpanTetH(b) {
  const E = S.hE;
  if (E.tiada.some(x => !x.t)) return void toast('Isi tarikh bagi setiap baris tiada sesi, atau buang baris kosong.', 'no');
  sibuk(b, true);
  try {
    await panggil('tetapanHarian', { konfig: { mula: E.mula, hari: E.hari, masa: E.masa, tamat: E.tamat, tingkatan: E.tingkatan, tenggang: Number(E.tenggang), tiada: E.tiada } });
    S.hE = null; S.g = null;
    toast('Tetapan harian disimpan'); lukisHarian(true);
  } catch (e) { toast(e.message, 'no'); sibuk(b, false); }
}
function ubahTetH(t) {
  if (!S.hE) return false;
  const E = S.hE;
  if (t.dataset.eh === 'hari') E.hari = $$('[data-eh="hari"]').filter(c => c.checked).map(c => Number(c.value));
  else if (t.dataset.eh === 'tk') E.tingkatan = $$('[data-eh="tk"]').filter(c => c.checked).map(c => Number(c.value));
  else if (t.dataset.eh) E[t.dataset.eh] = t.value;
  else if (t.dataset.eht) E.tiada[Number(t.dataset.i)][t.dataset.eht] = t.value;
  else return false;
  E._ubah = true; return true;
}
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  if (x === 'hMuat') lukisHarian(true);
  else if (x === 'hView') { if (!bolehTinggal()) return; S.hv = b.dataset.v; S.hF = null; tulisHash(); lukisHarian(); }
  else if (x === 'hBuka') { const y = S.h.tugas.find(z => z.t === b.dataset.t && z.kelas === b.dataset.k); bukaBorangH(b.dataset.t, b.dataset.k, y && y.r, 'saya'); }
  else if (x === 'hTutup') { if (!bolehTinggal()) return; S.hF = null; lukisHarian(); }
  else if (x === 'hStatus') { S.hF.status = b.dataset.v; S.hF.ubah = true; lukisBorangH(); }
  else if (x === 'hNilai') {
    const F = S.hF, v = b.dataset.v, i = F.nilai.indexOf(v);
    if (i >= 0) F.nilai.splice(i, 1);
    else { if (F.nilai.length >= H_NILAI_MAKS) return void toast('Pilih paling banyak ' + H_NILAI_MAKS + ' nilai.', 'no'); F.nilai.push(v); }
    F.ubah = true; b.setAttribute('aria-pressed', F.nilai.includes(v));
    const n = $('#hNb'); if (n) n.textContent = '(' + F.nilai.length + ' / ' + H_NILAI_MAKS + ')';
  }
  else if (x === 'hBuangBaru') { S.hF.gambarBaru = ''; lukisBorangH(); }
  else if (x === 'hBuangG') { S.hF.buangGambar = true; S.hF.ubah = true; lukisBorangH(); }
  else if (x === 'hLihatG') lihatGambarH(b);
  else if (x === 'hTutupG') { const d = $('#hGb'); if (d) d.innerHTML = ''; }
  else if (x === 'hSimpan') simpanH(b);
  else if (x === 'gMuat') lukisGridH(true);
  else if (x === 'gCsv') csvGridH();
  else if (x === 'gPdf') pdfGridH(b);
  else if (x === 'gSel') { S.gSel = { k: b.dataset.k, t: b.dataset.t }; $$('table.gridH td.pilih').forEach(c => c.classList.remove('pilih')); b.parentElement.classList.add('pilih'); lukisDetG(); }
  else if (x === 'gTutup') { S.gSel = null; $$('table.gridH td.pilih').forEach(c => c.classList.remove('pilih')); $('#gDet').innerHTML = ''; }
  else if (x === 'gIsi') { const c = S.g.sel[S.gSel.k][S.gSel.t]; bukaBorangH(S.gSel.t, S.gSel.k, c && c.r, 'grid'); }
  else if (x === 'hTambahTiada') { S.hE.tiada.push({ t: '', sebab: '' }); S.hE._ubah = true; lukisTetH(); }
  else if (x === 'hBuangTiada') { S.hE.tiada.splice(Number(b.dataset.i), 1); S.hE._ubah = true; lukisTetH(); }
  else if (x === 'hSimpanTet') simpanTetH(b);
  else if (x === 'hBatalTet') { S.hE = null; lukisTetH(); }
});
document.addEventListener('input', e => {
  const t = e.target, F = S.hF;
  if (F && t.id === 'hCat') { F.catatan = t.value; F.ubah = true; const n = $('#hCn'); if (n) n.textContent = t.value.length + ' / ' + H_CATATAN_MAKS; }
  else if (F && t.id === 'hHadir') { F.hadir = t.value; F.ubah = true; }
  else if (S.tab === 'harian' && S.hv === 'tet') ubahTetH(t);
});
document.addEventListener('change', async e => {
  const t = e.target, F = S.hF;
  if (F && t.id === 'hSebab') { F.sebab = t.value; F.ubah = true; lukisBorangH(); }
  else if (F && t.id === 'hAkt') { F.aktiviti = t.value; F.ubah = true; }
  else if (F && t.id === 'hFail' && t.files && t.files[0]) {
    try { F.gambarBaru = await kecilkanGambar(t.files[0]); F.buangGambar = false; F.ubah = true; lukisBorangH(); }
    catch (err) { toast(err.message || 'Gambar tidak dapat dibaca.', 'no'); }
  }
  else if (t.id === 'gBulan' && /^\d{4}-\d{2}$/.test(t.value)) { S.gBulan = t.value; S.gSel = null; lukisGridH(); }
  else if (S.tab === 'harian' && S.hv === 'tet') ubahTetH(t);
});

window.__krUji = { cadangan, namaPendek, htmlSlip, htmlPdfGrid };
document.addEventListener('DOMContentLoaded', mula);
})();
