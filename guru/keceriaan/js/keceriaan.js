/* Portal SMK Lajau: Keceriaan Kelas
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Setiap minggu ada satu pasukan penilai (ketua dan ahli). Pasukan memberi markah 1 hingga 5 bagi setiap item keceriaan kelas.
 * Ketua mesti menetapkan pasukan minggu depan sebelum mengumumkan keputusan (3 kelas terbaik dan 3 kelas terendah).
 * Pengguna dengan suis "Urus keceriaan kelas" boleh menetapkan jadual, membetulkan markah dan menukar item penilaian.
 * Semua data disimpan di pelayan portal (Keceriaan.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const SKALA_TXT = ['', 'Sangat lemah', 'Lemah', 'Sederhana', 'Baik', 'Cemerlang'];

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { mula: null, tab: 'nilai', pilih: '', mg: null, mgMuat: false, skor: null, pasukan: null, jadual: null, jadualLepas: false, sejarah: null, tet: null, kpPilih: '', kp: null };
window.__kc = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'keceriaan', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_keceriaan' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Keceriaan Kelas. Tampal Keceriaan.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'peringatan', 'minggu', 'jadual', 'sejarah', 'pek'], dariPek: ['minggu', 'jadual', 'sejarah'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function tarikhLabel(d) { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return dd + ' ' + BULAN[m - 1].slice(0, 3) + ' ' + y; }
function tambahHari(s, n) { const [y, m, d] = s.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); }
/** "4 - 8 Jan 2027" (Isnin hingga Jumaat) */
function julat(mon) {
  if (!mon) return '';
  const j = tambahHari(mon, 4), [y1, m1, d1] = mon.split('-').map(Number), [y2, m2, d2] = j.split('-').map(Number);
  if (m1 === m2) return `${d1} - ${d2} ${BULAN[m2 - 1].slice(0, 3)} ${y2}`;
  return `${d1} ${BULAN[m1 - 1].slice(0, 3)}${y1 !== y2 ? ' ' + y1 : ''} - ${d2} ${BULAN[m2 - 1].slice(0, 3)} ${y2}`;
}
const namaMg = w => w ? (w.label ? 'Minggu ' + w.label : 'Minggu ' + tarikhLabel(w.minggu)) : '';
const lbl = w => w && w.label ? w.label : tarikhLabel(w && w.minggu);
const pct = p => p == null ? '-' : (Math.round(p * 10) / 10) + '%';
const susunKelas = (a, b) => String(a).localeCompare(String(b), 'ms', { numeric: true });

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
  document.addEventListener('keydown', kekunci);
  try {
    terima(await Pantas.mula('keceriaan', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); lukis(); }));
    $('#tabs').hidden = false;
    const M = S.mula, h = (location.hash.match(/m=(\d{4}-\d{2}-\d{2})/) || [])[1];
    S.pilih = (h && M.minggu.some(w => w.minggu === h)) ? h : (M.tugas || (M.saya.lihatSemua ? M.kini.minggu : (M.terakhirUmum || M.kini.minggu)));
    if (!M.tugas && !M.saya.lihatSemua && !h && M.terakhirUmum) { S.tab = 'keputusan'; S.kpPilih = M.terakhirUmum; tandaTab(); }
    lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.mula = j;
  $('#hSub').textContent = j.saya.nama || '';
  $('[data-tab=sejarah]').hidden = !j.saya.lihatSemua;
  $('[data-tab=tetapan]').hidden = !j.saya.urus;
}
function adaUbah() { return !!(S.skor && S.skor.ubah) || !!(S.pasukan && S.pasukan.ubah) || !!(S.tet && S.tet.ubah); }
function tandaTab() { $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab)); }
async function pergiTab(t) {
  if (t === S.tab && !S.skor && !S.pasukan) return;
  if (adaUbah() && !confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  S.skor = null; S.pasukan = null; S.tet = null; S.tab = t;
  tandaTab(); lukis(); window.scrollTo(0, 0);
}
function lukis() {
  const v = $('#view');
  if (S.pasukan) { v.innerHTML = htmlPasukan(); const i = $('[data-cari]'); if (i) i.focus(); return; }
  if (S.tab === 'nilai') { if (S.skor) v.innerHTML = htmlSkor(); else lukisMinggu(); }
  else if (S.tab === 'keputusan') lukisKeputusan();
  else if (S.tab === 'jadual') lukisJadual();
  else if (S.tab === 'sejarah') lukisSejarah();
  else if (S.tab === 'tetapan') v.innerHTML = htmlTetapan();
}
const muatHtml = t => `<div class="muat"><span class="spin"></span>${esc(t)}</div>`;
const ralatHtml = (e, x) => `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="${x}">Cuba lagi</button>`;

/* ---------- Penilaian ---------- */
async function muatMinggu(mon, paksa) {
  if (!paksa && S.mg && S.mg.minggu === mon) return S.mg;
  const j = await panggil('minggu', { minggu: mon });
  S.mg = j.minggu; return S.mg;
}
function pilihMinggu(nilai, data) {
  const M = S.mula, L = M.minggu.slice();
  if (nilai && !L.some(w => w.minggu === nilai)) L.unshift({ minggu: nilai, label: (S.mg && S.mg.minggu === nilai) ? S.mg.label : '' });
  return `<div class="mg-p"><label class="f" style="margin:0">Minggu</label><select data-pilih="${data}">${L.map(w => {
    const tag = w.umum ? ' · diumumkan' : (w.saya === 'ketua' ? ' · anda ketua' : (w.saya ? ' · anda penilai' : ''));
    const kini = w.minggu === M.kini.minggu ? ' · minggu ini' : (M.seterus && w.minggu === M.seterus.minggu ? ' · minggu depan' : '');
    return `<option value="${w.minggu}"${w.minggu === nilai ? ' selected' : ''}>${esc((w.label ? w.label + ': ' : '') + julat(w.minggu) + kini + tag)}</option>`;
  }).join('')}</select></div>`;
}
async function lukisMinggu(paksa) {
  const v = $('#view');
  v.innerHTML = pilihMinggu(S.pilih, 'nilai') + muatHtml('Memuatkan minggu...');
  try { await muatMinggu(S.pilih, paksa); if (S.tab === 'nilai' && !S.skor && !S.pasukan) v.innerHTML = pilihMinggu(S.pilih, 'nilai') + htmlMinggu(); }
  catch (e) { v.innerHTML = pilihMinggu(S.pilih, 'nilai') + ralatHtml(e, 'muatSemula'); }
}
function htmlOrg(p, buang) {
  if (!p) return '<span class="sub" style="margin:0">Belum ditetapkan.</span>';
  const e = S.mula.saya.email;
  return `<span class="org k${p.ketua.e === e ? ' saya' : ''}">${esc(p.ketua.n)}</span>` + p.ahli.map(a => `<span class="org${a.e === e ? ' saya' : ''}">${esc(a.n)}${buang ? `<button type="button" data-x="buangAhli" data-e="${esc(a.e)}" aria-label="Keluarkan ${esc(a.n)}">×</button>` : ''}</span>`).join('');
}
/** Ringkasan setiap kelas daripada senarai markah. */
function ringkasKelas(W) {
  const peta = {};
  (W.markah || []).forEach(m => { (peta[m.kelas] = peta[m.kelas] || []).push(m); });
  const kelas = W.kelas.slice();
  Object.keys(peta).forEach(k => { if (kelas.indexOf(k) < 0) kelas.push(k); });
  return kelas.map(k => {
    const r = peta[k] || [];
    return { kelas: k, n: r.length, purata: r.length ? r.reduce((s, m) => s + m.pct, 0) / r.length : null, saya: r.find(m => m.milik) || null, rows: r };
  });
}
function htmlMinggu() {
  const W = S.mg, M = S.mula;
  let h = '';
  const status = W.umum ? '<span class="pill ok">Keputusan diumumkan</span>' : (W.minggu > M.hari ? '<span class="pill">Belum bermula</span>' : '<span class="pill amb">Belum diumumkan</span>');
  h += `<div class="kad"><div class="kepala"><div><h2>${esc(namaMg(W))}</h2><p class="sub">${esc(julat(W.minggu))}${W.saya ? ' · Anda ' + (W.saya === 'ketua' ? 'ketua penilai' : 'penilai') + ' minggu ini' : ''}</p></div>${status}</div>
    <div class="pasukan">${htmlOrg(W.pasukan)}</div>
    ${W.bolehPasukan ? `<div style="margin-top:12px"><button class="btn s" type="button" data-x="ubahPasukan" data-m="${W.minggu}">${W.pasukan ? (W.bolehPasukan === 'ahli' ? 'Tambah atau tukar ahli' : 'Ubah pasukan') : 'Tetapkan pasukan'}</button></div>` : ''}</div>`;
  if (!W.lihat) {
    if (W.umum) h += `<div class="msg ok">Keputusan minggu ini sudah diumumkan.</div><button class="btn b" type="button" data-x="lihatKeputusan" data-m="${W.minggu}">Lihat keputusan</button>`;
    else h += `<div class="kosong">Anda bukan penilai minggu ini. Keputusan dipaparkan di sini selepas ketua penilai mengumumkannya.</div>`;
    return h;
  }
  const R = ringkasKelas(W), siap = R.filter(r => r.n).length;
  h += `<div class="kad"><div class="alat" style="margin:0"><h3 style="margin:0">Kelas dinilai: ${siap} / ${R.length}</h3><span class="sp"></span>${W.bolehMarkah ? '<span class="sub" style="margin:0">Tekan kelas untuk memberi markah.</span>' : ''}</div>
    <div class="kemajuan"><i style="width:${R.length ? Math.round(siap * 100 / R.length) : 0}%"></i></div>
    ${R.length ? `<div class="kl">${R.map(r => `<button class="kc ${r.n ? 'sudah' : 'belum'}${r.saya ? ' saya-sudah' : ''}" type="button" data-x="bukaKelas" data-k="${esc(r.kelas)}"${(W.bolehMarkah || r.n) ? '' : ' disabled'}><b>${esc(r.kelas)}</b><span class="pc">${r.n ? pct(r.purata) : 'Belum dinilai'}</span>${r.n ? `<small>${r.n} penilai</small>` : ''}</button>`).join('')}</div>` : '<p class="sub">Senarai kelas belum ada.</p>'}
    ${R.some(r => r.n > 1) ? '<p class="petunjuk">Jika lebih daripada seorang penilai memberi markah kepada kelas yang sama, markah kelas itu ialah purata.</p>' : ''}</div>`;
  h += htmlSerah(W, R);
  if (W.bolehBuka) h += `<div class="kad"><h3>Buka semula keputusan</h3><p class="sub">Keputusan diumumkan oleh ${esc(W.pasukan.umumOleh || '-')}. Buka semula jika markah perlu dibetulkan.</p><button class="btn" type="button" data-x="bukaSemula">Buka semula</button></div>`;
  return h;
}
function htmlSerah(W, R) {
  if (W.umum || !(W.bolehUmum || (W.seterus && W.seterus.bolehPasukan))) return '';
  const sn = W.seterus, adaSn = !sn || !!(sn.pasukan && sn.pasukan.ketua), siap = R.filter(r => r.n).length, belum = R.length - siap;
  let h = `<div class="kad serah${adaSn && siap ? ' siap' : ''}"><h3>Umumkan keputusan</h3>`;
  if (sn) h += `<div class="langkah${adaSn ? ' ok' : ''}"><span class="nb">${adaSn ? '✓' : '1'}</span><div><b>Penilai minggu depan (${esc(lbl(sn))}, ${esc(julat(sn.minggu))})</b>
    <div class="pasukan">${htmlOrg(sn.pasukan)}</div>
    ${sn.bolehPasukan ? `<button class="btn s${adaSn ? '' : ' b'}" type="button" data-x="ubahPasukan" data-m="${sn.minggu}" style="margin-top:8px">${adaSn ? 'Ubah penilai minggu depan' : 'Tetapkan penilai minggu depan'}</button>` : ''}
    ${adaSn ? '' : '<p class="petunjuk">Butang Umumkan dibuka selepas ketua dan ahli minggu depan ditetapkan.</p>'}</div></div>`;
  h += `<div class="langkah${siap ? ' ok' : ''}"><span class="nb">${siap ? '✓' : (sn ? '2' : '1')}</span><div><b>Markah kelas</b><p class="sub" style="margin:2px 0 0">${siap} kelas sudah dinilai${belum ? `, ${belum} belum` : ''}.</p></div></div>`;
  if (W.bolehUmum) h += `<button class="btn b" type="button" data-x="umum"${adaSn && siap ? '' : ' disabled'}>Umumkan keputusan</button><p class="petunjuk">Selepas diumumkan, markah dikunci dan semua guru boleh melihat 3 kelas terbaik dan 3 kelas terendah.</p>`;
  return h + '</div>';
}

/* ---------- skrin markah satu kelas ---------- */
function bukaKelas(k) {
  const W = S.mg, row = (W.markah || []).find(m => m.kelas === k && m.milik);
  if (!W.bolehMarkah) { S.skor = { kelas: k, baca: true, m: {}, nota: '' }; lukis(); window.scrollTo(0, 0); return; }
  const m = {};
  if (row) W.item.forEach(it => { if (row.m[it.id]) m[it.id] = row.m[it.id]; });
  S.skor = { kelas: k, m, nota: row ? row.nota || '' : '', id: row ? row.id : '', ubah: false };
  lukis(); window.scrollTo(0, 0);
}
function kiraSkor() {
  const W = S.mg, K = S.skor, diisi = W.item.filter(it => K.m[it.id]);
  const jum = diisi.reduce((s, it) => s + K.m[it.id], 0), maks = W.item.length * S.mula.skala;
  return { diisi: diisi.length, jum, maks, pct: maks ? Math.round(jum * 1000 / maks) / 10 : 0 };
}
function htmlSkor() {
  const W = S.mg, K = S.skor, sk = S.mula.skala;
  const lain = (W.markah || []).filter(m => m.kelas === K.kelas && (K.baca || !m.milik));
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutupSkor">&lsaquo; Kembali</button><span class="sp"></span><span class="sub" style="margin:0">${esc(namaMg(W))}</span></div>`;
  if (!K.baca) {
    const k = kiraSkor();
    h += `<div class="kad"><div class="kepala"><div><h2>${esc(K.kelas)}</h2><p class="sub">Beri markah 1 hingga ${sk} bagi setiap item. 1 sangat lemah, ${sk} cemerlang.</p></div><div style="text-align:right"><div class="jumlah" id="skJum">${k.diisi ? pct(k.pct) : '-'}</div><small class="sub" id="skInfo">${k.jum} / ${k.maks} markah</small></div></div>
      <div class="item-l">${W.item.map((it, i) => `<div class="it" data-it="${esc(it.id)}"><div class="nm">${i + 1}. ${esc(it.n)}<small>${K.m[it.id] ? esc(SKALA_TXT[K.m[it.id]] || '') : 'Belum diberi markah'}</small></div><div class="skala" role="group" aria-label="Markah ${esc(it.n)}">${Array.from({ length: sk }, (_, j) => j + 1).map(n => `<button type="button" data-x="beriMarkah" data-i="${esc(it.id)}" data-n="${n}" aria-pressed="${K.m[it.id] === n}">${n}</button>`).join('')}</div></div>`).join('')}</div>
      <label class="f" for="skNota">Catatan untuk guru kelas (pilihan)</label><textarea id="skNota" maxlength="300" placeholder="cth. Papan kenyataan kemas, tingkap berhabuk.">${esc(K.nota)}</textarea>
      <div class="melekat"><button class="btn b" type="button" data-x="simpanSkor">${K.id ? 'Simpan perubahan' : 'Simpan markah'}</button>${K.id ? '<button class="btn no" type="button" data-x="padamSkor">Padam markah saya</button>' : ''}<span class="simpan-st" id="skSt">${K.id ? 'Anda sudah menilai kelas ini. Ubah markah dan simpan semula jika perlu.' : ''}</span></div></div>`;
  } else h += `<div class="kad"><h2>${esc(K.kelas)}</h2><p class="sub">Markah minggu ini (baca sahaja).</p></div>`;
  if (lain.length) h += `<div class="kad"><h3>${K.baca ? 'Markah penilai' : 'Penilai lain bagi kelas ini'}</h3>${lain.map(m => `<div class="semb"><div><b>${esc(m.guru)}</b>${m.nota ? `<div class="sub" style="margin:2px 0 0">${esc(m.nota)}</div>` : ''}</div><div style="display:flex;gap:8px;align-items:center"><b>${pct(m.pct)}</b>${S.mula.saya.urus && W.bolehMarkah ? `<button class="btn s no" type="button" data-x="padamLain" data-id="${esc(m.id)}">Padam</button>` : ''}</div></div>`).join('')}</div>`;
  return h;
}
function kemasSkor() {
  const k = kiraSkor(), K = S.skor;
  const j = $('#skJum'); if (j) j.textContent = k.diisi ? pct(k.pct) : '-';
  const inf = $('#skInfo'); if (inf) inf.textContent = k.jum + ' / ' + k.maks + ' markah';
  $$('.it').forEach(el => {
    const id = el.dataset.it, v = K.m[id];
    $$('.skala button', el).forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.n) === v)));
    $('.nm small', el).textContent = v ? SKALA_TXT[v] || '' : 'Belum diberi markah';
    el.classList.remove('kosong-m');
  });
  const st = $('#skSt'); if (st && K.ubah) st.textContent = 'Belum disimpan.';
}
async function simpanSkor(btn) {
  const W = S.mg, K = S.skor, kosong = W.item.filter(it => !K.m[it.id]);
  if (kosong.length) {
    kosong.forEach(it => { const el = $(`.it[data-it="${CSS.escape(it.id)}"]`); if (el) el.classList.add('kosong-m'); });
    const el = $(`.it[data-it="${CSS.escape(kosong[0].id)}"]`); if (el && el.scrollIntoView) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    toast(`${kosong.length} item belum diberi markah.`, 'no'); return;
  }
  sibuk(btn, true);
  try {
    const j = await panggil('markah', { minggu: W.minggu, kelas: K.kelas, markah: K.m, nota: K.nota });
    S.mg = j.minggu; S.skor = null;
    toast('Markah ' + K.kelas + ' disimpan.');
    lukis(); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function padamMarkah(btn, id, nama) {
  if (!confirm(nama ? 'Padam markah ' + nama + ' bagi kelas ini?' : 'Padam markah anda bagi kelas ini?')) return;
  sibuk(btn, true);
  try {
    const j = await panggil('padamMarkah', { id });
    S.mg = j.minggu;
    if (S.skor && S.skor.id === id) S.skor = null;
    toast('Markah dipadam.'); lukis();
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- pasukan penilai ---------- */
function senaraiGuru() { return (S.jadual && S.jadual.guru && S.jadual.guru.length) ? S.jadual.guru : (S.mula.guru || []); }
async function ubahPasukan(mon, dari) {
  let w = null, mode = '';
  if (S.mg && S.mg.minggu === mon) { w = S.mg; mode = S.mg.bolehPasukan; }
  else if (S.mg && S.mg.seterus && S.mg.seterus.minggu === mon) { w = S.mg.seterus; mode = w.bolehPasukan; }
  if (dari === 'jadual' || !w) { w = (S.jadual && S.jadual.jadual.find(x => x.minggu === mon)) || w; mode = w ? w.boleh || w.bolehPasukan : ''; }
  if (!w || !mode) { toast('Anda tidak boleh menetapkan penilai bagi minggu ini.', 'no'); return; }
  if (!senaraiGuru().length) {
    try { S.jadual = await panggil('jadual'); } catch (e) { toast(e.message, 'no'); return; }
  }
  const p = w.pasukan;
  S.pasukan = { minggu: mon, label: w.label, mode, dari: dari || S.tab, ketua: p ? { e: p.ketua.e, n: p.ketua.n } : null, ahli: p ? p.ahli.map(a => ({ e: a.e, n: a.n })) : [], medan: p && p.ketua ? 'ahli' : 'ketua', ubah: false };
  lukis(); window.scrollTo(0, 0);
}
function htmlPasukan() {
  const P = S.pasukan, w = { minggu: P.minggu, label: P.label };
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutupPasukan">&lsaquo; Kembali</button></div>`;
  h += `<div class="kad"><h2>Penilai ${esc(namaMg(w))}</h2><p class="sub">${esc(julat(P.minggu))}. Pilih guru daripada senarai guru aktif dalam portal.</p>`;
  if (P.mode === 'penuh') {
    h += `<label class="f">Ketua penilai</label>`;
    h += P.ketua ? `<div class="pasukan" style="margin:0 0 6px"><span class="org k">${esc(P.ketua.n)}<button type="button" data-x="buangKetua" aria-label="Tukar ketua">×</button></span></div>` : '';
    if (!P.ketua || P.medan === 'ketua') h += htmlCari('ketua', 'Taip nama ketua...');
  } else h += `<label class="f">Ketua penilai</label><div class="pasukan" style="margin:0 0 6px"><span class="org k">${esc(P.ketua ? P.ketua.n : '-')}</span></div><p class="petunjuk">Anda boleh menambah, membuang atau menukar ahli. Ketua hanya boleh ditukar oleh pengurus keceriaan.</p>`;
  h += `<label class="f" style="margin-top:16px">Ahli (${P.ahli.length})</label><div class="pasukan" style="margin:0 0 8px">${P.ahli.length ? P.ahli.map(a => `<span class="org">${esc(a.n)}<button type="button" data-x="buangAhli" data-e="${esc(a.e)}" aria-label="Keluarkan ${esc(a.n)}">×</button></span>`).join('') : '<span class="sub" style="margin:0">Belum ada ahli.</span>'}</div>`;
  if (P.ketua) h += htmlCari('ahli', 'Taip nama untuk menambah ahli...');
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanPasukan"${P.ketua ? '' : ' disabled'}>Simpan pasukan</button><button class="btn" type="button" data-x="tutupPasukan">Batal</button></div></div>`;
  return h;
}
function htmlCari(medan, ph) { return `<div class="pilih"><input type="search" data-cari="${medan}" placeholder="${esc(ph)}" autocomplete="off" aria-label="${esc(ph)}"><div class="cadang" id="cadang" hidden></div></div>`; }
function cariGuru(q) {
  const P = S.pasukan, ambil = new Set([P.ketua && P.ketua.e].concat(P.ahli.map(a => a.e)).filter(Boolean));
  const t = String(q || '').toLowerCase().split(/\s+/).filter(Boolean);
  if (!t.length) return [];
  return senaraiGuru().filter(g => !ambil.has(g.email) && t.every(x => String(g.nama).toLowerCase().includes(x))).slice(0, 8);
}
function lukisCadang(inp) {
  const c = $('#cadang'); if (!c) return;
  const L = cariGuru(inp.value);
  if (!inp.value.trim()) { c.hidden = true; c.innerHTML = ''; return; }
  c.innerHTML = L.length ? L.map(g => `<button type="button" data-x="pilihGuru" data-e="${esc(g.email)}">${esc(g.nama)}</button>`).join('') : '<div class="sub" style="padding:10px 12px;margin:0">Tiada guru aktif dengan nama ini.</div>';
  c.hidden = false;
}
function pilihGuru(e) {
  const P = S.pasukan, g = senaraiGuru().find(x => x.email === e); if (!g) return;
  const medan = ($('[data-cari]') || {}).dataset ? $('[data-cari]').dataset.cari : 'ahli';
  if (medan === 'ketua' && P.mode === 'penuh') { P.ketua = { e: g.email, n: g.nama }; P.ahli = P.ahli.filter(a => a.e !== g.email); P.medan = 'ahli'; }
  else if (P.ahli.length >= 15) { toast('Paling banyak 15 ahli.', 'no'); return; }
  else P.ahli.push({ e: g.email, n: g.nama });
  P.ubah = true; lukis();
}
async function simpanPasukan(btn) {
  const P = S.pasukan; if (!P.ketua) return;
  sibuk(btn, true);
  try {
    await panggil('pasukan', { minggu: P.minggu, ketua: P.ketua.e, ahli: P.ahli.map(a => a.e) });
    toast('Penilai ' + (P.label || julat(P.minggu)) + ' disimpan.');
    const dari = P.dari; S.pasukan = null;
    if (dari === 'jadual') { S.jadual = null; S.tab = 'jadual'; }
    else S.tab = 'nilai';
    S.mg = null; tandaTab();
    try { terima(await panggil('mula')); } catch (e) {}
    lukis(); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function umum(btn) {
  const W = S.mg, k = W.keputusan || { atas: [], bawah: [] };
  const atas = k.atas.map(x => x.kelas + ' ' + pct(x.pct)).join(', ');
  if (!confirm(`Umumkan keputusan ${namaMg(W)}?\n\nTerbaik: ${atas || '-'}\n\nMarkah akan dikunci dan semua guru boleh melihat keputusan.`)) return;
  sibuk(btn, true);
  try {
    const j = await panggil('umum', { minggu: W.minggu });
    S.mg = j.minggu; toast('Keputusan ' + namaMg(W) + ' diumumkan.');
    try { terima(await panggil('mula')); } catch (e) {}
    S.tab = 'keputusan'; S.kpPilih = W.minggu; S.kp = S.mg; tandaTab(); lukis(); window.scrollTo(0, 0);
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function bukaSemula(btn) {
  if (!confirm('Buka semula keputusan ' + namaMg(S.mg) + '? Penilai boleh mengubah markah semula dan keputusan perlu diumumkan sekali lagi.')) return;
  sibuk(btn, true);
  try { const j = await panggil('bukaSemula', { minggu: S.mg.minggu }); S.mg = j.minggu; S.kp = null; toast('Keputusan dibuka semula.'); try { terima(await panggil('mula')); } catch (e) {} lukis(); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Keputusan ---------- */
function mingguKeputusan() { const M = S.mula; return M.minggu.filter(w => w.umum || (M.saya.lihatSemua && w.minggu <= M.hari) || (w.saya && w.minggu <= M.hari)); }
async function lukisKeputusan(paksa) {
  const v = $('#view'), L = mingguKeputusan();
  if (!L.length) { v.innerHTML = '<div class="kosong">Belum ada keputusan keceriaan kelas yang diumumkan.</div>'; return; }
  if (!S.kpPilih || !L.some(w => w.minggu === S.kpPilih)) S.kpPilih = (L.find(w => w.umum) || L[0]).minggu;
  const sel = `<div class="mg-p"><label class="f" style="margin:0">Minggu</label><select data-pilih="kp">${L.map(w => `<option value="${w.minggu}"${w.minggu === S.kpPilih ? ' selected' : ''}>${esc((w.label ? w.label + ': ' : '') + julat(w.minggu) + (w.umum ? '' : ' · belum diumumkan'))}</option>`).join('')}</select></div>`;
  if (paksa || !S.kp || S.kp.minggu !== S.kpPilih) {
    v.innerHTML = sel + muatHtml('Memuatkan keputusan...');
    try { const j = await panggil('minggu', { minggu: S.kpPilih }); S.kp = j.minggu; if (S.mg && S.mg.minggu === S.kp.minggu) S.mg = S.kp; }
    catch (e) { v.innerHTML = sel + ralatHtml(e, 'muatSemula'); return; }
  }
  if (S.tab === 'keputusan') v.innerHTML = sel + htmlKeputusan(S.kp);
}
function htmlPodium(k) {
  const ped = x => `<div class="ped"><span class="no">${x.no}</span><span class="nm">${esc(x.kelas)}</span><span class="pc">${pct(x.pct)}</span></div>`;
  return `<div class="podium"><div class="kad"><h3>3 kelas terbaik</h3>${k.atas.length ? k.atas.map(ped).join('') : '<p class="sub">Tiada.</p>'}</div>
    <div class="kad bawah"><h3>3 kelas terendah</h3>${k.bawah.length ? k.bawah.map(ped).join('') : '<p class="sub">Perlu lebih daripada 3 kelas dinilai.</p>'}</div></div>`;
}
/** Butiran kelas guru kelas: daripada pelayan (selepas diumumkan) atau dikira daripada markah jika pengguna boleh melihat markah. */
function butiranKelasSaya(W) {
  if (W.kelasSaya) return W.kelasSaya;
  const mine = S.mula.kelasSaya || [];
  if (!W.markah || !mine.length) return [];
  return mine.map(k => {
    const rows = W.markah.filter(m => m.kelas === k), item = [], ada = {};
    rows.forEach(o => (o.item || []).forEach(it => { if (!ada[it.id]) { ada[it.id] = { n: it.n, s: 0, c: 0 }; item.push(ada[it.id]); } if (o.m[it.id]) { ada[it.id].s += o.m[it.id]; ada[it.id].c++; } }));
    return { kelas: k, item: item.map(x => ({ n: x.n, purata: x.c ? Math.round(x.s / x.c * 10) / 10 : null })), nota: rows.filter(o => o.nota).map(o => ({ n: o.guru, t: o.nota })) };
  }).filter(x => x.item.length);
}
function htmlKeputusan(W) {
  if (!W.keputusan) return '<div class="kosong">Keputusan minggu ini belum diumumkan.</div>';
  const k = W.keputusan;
  if (!k.senarai.length) return '<div class="kosong">Belum ada kelas yang dinilai minggu ini.</div>';
  let h = `<div class="kad"><div class="kepala"><div><h2>Keputusan ${esc(namaMg(W))}</h2><p class="sub">${esc(julat(W.minggu))} · ${k.senarai.length} kelas dinilai${W.pasukan ? ' · Ketua penilai: ' + esc(W.pasukan.ketua.n) : ''}</p></div>${W.umum ? '<span class="pill ok">Diumumkan</span>' : '<span class="pill amb">Sementara, belum diumumkan</span>'}</div>
    <div class="alat" style="margin:12px 0 0"><button class="btn b s" type="button" data-x="salinWa">Salin untuk WhatsApp</button><button class="btn s" type="button" data-x="pdfKp">Muat turun PDF</button></div></div>`;
  h += htmlPodium(k);
  const B = butiranKelasSaya(W);
  B.forEach(b => {
    h += `<div class="kad"><h3>Kelas anda: ${esc(b.kelas)}</h3><div class="tbw"><table><thead><tr><th>Item</th><th class="c">Purata (1-${S.mula.skala})</th></tr></thead><tbody>${b.item.map(it => `<tr><td>${esc(it.n)}</td><td class="c ${it.purata != null && it.purata >= 4 ? 'baik' : (it.purata != null && it.purata < 3 ? 'lemah' : '')}">${it.purata == null ? '-' : it.purata}</td></tr>`).join('')}</tbody></table></div>
      ${b.nota.length ? `<p class="f" style="margin:12px 0 4px">Catatan penilai</p>${b.nota.map(n => `<div class="semb"><span>${esc(n.t)}</span>${n.n ? `<small class="sub" style="margin:0">${esc(n.n)}</small>` : ''}</div>`).join('')}` : ''}</div>`;
  });
  h += `<div class="kad"><h3>Kedudukan semua kelas</h3><div class="tbw"><table><thead><tr><th class="c">#</th><th>Kelas</th><th class="c">Markah</th><th class="c">Penilai</th></tr></thead><tbody>${k.senarai.map(x => `<tr><td class="c">${x.no}</td><td>${esc(x.kelas)}</td><td class="c"><b>${pct(x.pct)}</b></td><td class="c">${x.n}</td></tr>`).join('')}</tbody></table></div></div>`;
  return h;
}
function teksWa(W) {
  const k = W.keputusan, L = [];
  L.push(`*Keputusan Keceriaan Kelas ${W.label ? W.label + ' ' : ''}(${julat(W.minggu)})*`);
  L.push('', '*3 kelas terbaik*');
  k.atas.forEach(x => L.push(`${x.no}. ${x.kelas}: ${pct(x.pct)}`));
  if (k.bawah.length) { L.push('', '*3 kelas terendah*'); k.bawah.forEach(x => L.push(`${x.no}. ${x.kelas}: ${pct(x.pct)}`)); }
  if (W.pasukan) L.push('', 'Penilai: ' + [W.pasukan.ketua.n + ' (ketua)'].concat(W.pasukan.ahli.map(a => a.n)).join(', '));
  if (W.seterus && W.seterus.pasukan) L.push('Penilai minggu depan: ' + W.seterus.pasukan.ketua.n + ' (ketua)' + (W.seterus.pasukan.ahli.length ? ', ' + W.seterus.pasukan.ahli.map(a => a.n).join(', ') : ''));
  L.push('', SEKOLAH);
  return L.join('\n');
}
async function salin(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  const ta = document.createElement('textarea'); ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
  let ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); return ok;
}
function pdfKp(btn) {
  const W = S.kp, k = W.keputusan;
  const jad = (L) => `<table><thead><tr><th>#</th><th style="text-align:left">Kelas</th><th>Markah</th></tr></thead><tbody>${L.map(x => `<tr><td>${x.no}</td><td style="text-align:left">${esc(x.kelas)}</td><td>${pct(x.pct)}</td></tr>`).join('')}</tbody></table>`;
  const blok = [{ h2: '3 kelas terbaik', html: jad(k.atas) }];
  if (k.bawah.length) blok.push({ h2: '3 kelas terendah', html: jad(k.bawah) });
  blok.push({ h2: 'Kedudukan semua kelas', html: `<table><thead><tr><th>#</th><th style="text-align:left">Kelas</th><th>Markah</th><th>Penilai</th></tr></thead><tbody>${k.senarai.map(x => `<tr><td>${x.no}</td><td style="text-align:left">${esc(x.kelas)}</td><td>${pct(x.pct)}</td><td>${x.n}</td></tr>`).join('')}</tbody></table>` });
  if (W.pasukan) blok.push({ h2: 'Penilai', html: `<p>${esc(W.pasukan.ketua.n)} (ketua)${W.pasukan.ahli.length ? ', ' + esc(W.pasukan.ahli.map(a => a.n).join(', ')) : ''}</p>` });
  janaPdf(btn, `Keputusan Keceriaan Kelas ${W.label || ''}`.trim(), julat(W.minggu) + (W.umum ? '' : ' · sementara, belum diumumkan'), blok, `Keceriaan_Kelas_${W.label || W.minggu}`);
}

/* ---------- Jadual penilai ---------- */
async function lukisJadual(paksa) {
  const v = $('#view');
  if (paksa || !S.jadual) {
    v.innerHTML = muatHtml('Memuatkan jadual penilai...');
    try { S.jadual = await panggil('jadual'); } catch (e) { v.innerHTML = ralatHtml(e, 'muatSemula'); return; }
  }
  if (S.tab === 'jadual' && !S.pasukan) v.innerHTML = htmlJadual();
}
function htmlJadual() {
  const J = S.jadual, kini = J.kini, M = S.mula;
  const L = J.jadual.filter(w => S.jadualLepas || w.minggu >= tambahHari(kini, -7));
  const lepas = J.jadual.length - L.length;
  let h = `<p class="sub">${M.saya.urus ? 'Anda boleh menetapkan penilai bagi mana-mana minggu.' : 'Ketua penilai menetapkan pasukan minggu depan sebelum mengumumkan keputusan. PK HEM dan pengurus keceriaan boleh menetapkan mana-mana minggu.'}</p>`;
  if (lepas || S.jadualLepas) h += `<div class="alat"><button class="pautan" type="button" data-x="togolLepas">${S.jadualLepas ? 'Sembunyikan minggu lepas' : 'Tunjuk minggu lepas (' + lepas + ')'}</button></div>`;
  h += `<div class="tbw jd"><table><thead><tr><th>Minggu</th><th>Penilai</th><th></th></tr></thead><tbody>${L.map(w => `<tr class="${w.minggu === kini ? 'kini' : ''}"><td class="mg">${esc(w.label || '-')}<small>${esc(julat(w.minggu))}${w.minggu === kini ? ' · minggu ini' : ''}</small></td><td>${w.pasukan ? htmlOrg(w.pasukan) + (w.pasukan.umum ? ' <span class="pill ok">Diumumkan</span>' : '') : '<span class="sub" style="margin:0">Belum ditetapkan</span>'}</td><td class="c">${w.boleh ? `<button class="btn s" type="button" data-x="ubahPasukanJ" data-m="${w.minggu}">${w.pasukan ? 'Ubah' : 'Tetapkan'}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  if (!L.length) h += '<div class="kosong">Tiada minggu persekolahan dalam takwim.</div>';
  return h;
}

/* ---------- Sejarah ---------- */
async function lukisSejarah(paksa) {
  const v = $('#view');
  if (paksa || !S.sejarah) {
    v.innerHTML = muatHtml('Memuatkan sejarah...');
    try { S.sejarah = await panggil('sejarah'); } catch (e) { v.innerHTML = ralatHtml(e, 'muatSemula'); return; }
  }
  if (S.tab !== 'sejarah') return;
  const H = S.sejarah;
  if (!H.sejarah.length) { v.innerHTML = '<div class="kosong">Belum ada keputusan yang diumumkan.</div>'; return; }
  const ulang = H.kelas.filter(k => k.bawah >= 2);
  let h = `<p class="sub">${H.sejarah.length} minggu diumumkan. Kelas yang kerap berada dalam 3 terendah disenaraikan dahulu.</p>`;
  if (ulang.length) h += `<div class="msg amb">${ulang.length} kelas berada dalam 3 terendah dua kali atau lebih: ${esc(ulang.map(k => k.kelas + ' (' + k.bawah + ' kali)').join(', '))}.</div>`;
  h += `<div class="kad"><h3>Kekerapan setiap kelas</h3><div class="tbw an"><table><thead><tr><th>Kelas</th><th>Kali 3 terendah</th><th>Kali 3 terbaik</th></tr></thead><tbody>${H.kelas.map(k => `<tr><td>${esc(k.kelas)}</td><td class="${k.bawah >= 2 ? 'lemah' : ''}">${k.bawah}</td><td class="${k.atas >= 2 ? 'baik' : ''}">${k.atas}</td></tr>`).join('')}</tbody></table></div></div>`;
  h += `<div class="kad"><h3>Keputusan mingguan</h3><div class="tbw"><table><thead><tr><th>Minggu</th><th>3 terbaik</th><th>3 terendah</th></tr></thead><tbody>${H.sejarah.map(w => `<tr><td class="mg" style="white-space:nowrap"><b>${esc(w.label || '-')}</b><br><small class="sub">${esc(julat(w.minggu))}</small></td><td>${esc(w.atas.map(x => x.kelas + ' ' + pct(x.pct)).join(', '))}</td><td>${esc(w.bawah.map(x => x.kelas + ' ' + pct(x.pct)).join(', ') || '-')}</td></tr>`).join('')}</tbody></table></div></div>`;
  v.innerHTML = h;
}

/* ---------- Tetapan ---------- */
function htmlTetapan() {
  const M = S.mula;
  if (!S.tet) S.tet = { item: M.item.map(i => ({ id: i.id, n: i.n })), abai: M.kelasAbai.slice(), ubah: false };
  const T = S.tet;
  let h = `<div class="kad"><h3>Item penilaian</h3><p class="sub">Setiap item diberi markah 1 hingga ${M.skala}. Perubahan hanya digunakan untuk markah baharu. Markah lama kekal dengan item asalnya.</p>
    ${T.item.map((it, i) => `<div class="tet-i"><span class="no">${i + 1}</span><input data-ti="${i}" value="${esc(it.n)}" maxlength="80" aria-label="Item ${i + 1}"><button class="btn s no" type="button" data-x="buangItem" data-i="${i}" aria-label="Buang item ${i + 1}"${T.item.length < 2 ? ' disabled' : ''}>×</button></div>`).join('')}
    <button class="btn s" type="button" data-x="tambahItem"${T.item.length >= 20 ? ' disabled' : ''}>+ Tambah item</button></div>`;
  h += `<div class="kad"><h3>Kelas yang dinilai</h3><p class="sub">Buang tanda bagi kelas yang tidak perlu dinilai.</p>${M.kelasSemua.length ? `<div class="cbg">${M.kelasSemua.slice().sort(susunKelas).map(k => `<label><input type="checkbox" data-abai="${esc(k)}"${T.abai.indexOf(k) < 0 ? ' checked' : ''}>${esc(k)}</label>`).join('')}</div>` : '<p class="sub">Senarai kelas belum ada. Senarai kelas diambil daripada Kehadiran Kelas.</p>'}</div>`;
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanTet">Simpan tetapan</button><span class="simpan-st">${T.ubah ? 'Belum disimpan.' : ''}</span></div>`;
  return h;
}
async function simpanTet(btn) {
  const T = S.tet, item = T.item.filter(it => it.n.trim());
  if (!item.length) { toast('Sekurang-kurangnya satu item penilaian.', 'no'); return; }
  sibuk(btn, true);
  try {
    const j = await panggil('tetapan', { item, kelasAbai: T.abai });
    Object.assign(S.mula, { item: j.item, kelasAbai: j.kelasAbai, kelas: j.kelas });
    S.tet = null; S.mg = null; S.kp = null; toast('Tetapan disimpan.'); lukis();
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- peristiwa ---------- */
async function klik(e) {
  const b = e.target.closest('[data-x]');
  if (!b) { if (!e.target.closest('.pilih')) { const c = $('#cadang'); if (c) c.hidden = true; } return; }
  const x = b.dataset.x;
  if (x === 'muatSemula') { if (S.tab === 'nilai') lukisMinggu(true); else if (S.tab === 'keputusan') lukisKeputusan(true); else if (S.tab === 'jadual') lukisJadual(true); else if (S.tab === 'sejarah') lukisSejarah(true); }
  else if (x === 'bukaKelas') bukaKelas(b.dataset.k);
  else if (x === 'tutupSkor') { if (S.skor && S.skor.ubah && !confirm('Markah belum disimpan. Tinggalkan?')) return; S.skor = null; lukis(); }
  else if (x === 'beriMarkah') { S.skor.m[b.dataset.i] = Number(b.dataset.n); S.skor.ubah = true; kemasSkor(); }
  else if (x === 'simpanSkor') simpanSkor(b);
  else if (x === 'padamSkor') padamMarkah(b, S.skor.id);
  else if (x === 'padamLain') { const m = (S.mg.markah || []).find(r => r.id === b.dataset.id); padamMarkah(b, b.dataset.id, m ? m.guru : 'penilai ini'); }
  else if (x === 'ubahPasukan') ubahPasukan(b.dataset.m, 'nilai');
  else if (x === 'ubahPasukanJ') ubahPasukan(b.dataset.m, 'jadual');
  else if (x === 'tutupPasukan') { if (S.pasukan && S.pasukan.ubah && !confirm('Pasukan belum disimpan. Tinggalkan?')) return; const d = S.pasukan.dari; S.pasukan = null; S.tab = d === 'jadual' ? 'jadual' : 'nilai'; tandaTab(); lukis(); }
  else if (x === 'buangKetua') { S.pasukan.ketua = null; S.pasukan.medan = 'ketua'; S.pasukan.ubah = true; lukis(); }
  else if (x === 'buangAhli') { S.pasukan.ahli = S.pasukan.ahli.filter(a => a.e !== b.dataset.e); S.pasukan.ubah = true; lukis(); }
  else if (x === 'pilihGuru') pilihGuru(b.dataset.e);
  else if (x === 'simpanPasukan') simpanPasukan(b);
  else if (x === 'umum') umum(b);
  else if (x === 'bukaSemula') bukaSemula(b);
  else if (x === 'lihatKeputusan') { S.tab = 'keputusan'; S.kpPilih = b.dataset.m; S.kp = S.mg && S.mg.minggu === b.dataset.m ? S.mg : null; tandaTab(); lukis(); }
  else if (x === 'salinWa') { const ok = await salin(teksWa(S.kp)); toast(ok ? 'Teks keputusan disalin. Tampal dalam WhatsApp.' : 'Tidak dapat menyalin. Cuba pelayar lain.', ok ? '' : 'no'); }
  else if (x === 'pdfKp') pdfKp(b);
  else if (x === 'togolLepas') { S.jadualLepas = !S.jadualLepas; lukis(); }
  else if (x === 'tambahItem') { S.tet.item.push({ id: '', n: '' }); S.tet.ubah = true; lukis(); const i = $$('[data-ti]').pop(); if (i) i.focus(); }
  else if (x === 'buangItem') { S.tet.item.splice(Number(b.dataset.i), 1); S.tet.ubah = true; lukis(); }
  else if (x === 'simpanTet') simpanTet(b);
}
function tukar(e) {
  const t = e.target;
  if (t.dataset.pilih === 'nilai') { S.pilih = t.value; S.skor = null; try { history.replaceState(null, '', '#m=' + t.value); } catch (x) {} lukisMinggu(); }
  else if (t.dataset.pilih === 'kp') { S.kpPilih = t.value; lukisKeputusan(); }
  else if (t.dataset.abai !== undefined) { const k = t.dataset.abai; S.tet.abai = S.tet.abai.filter(x => x !== k); if (!t.checked) S.tet.abai.push(k); S.tet.ubah = true; const st = $('.melekat .simpan-st'); if (st) st.textContent = 'Belum disimpan.'; }
}
function taip(e) {
  const t = e.target;
  if (t.dataset.cari) lukisCadang(t);
  else if (t.id === 'skNota' && S.skor) { S.skor.nota = t.value; S.skor.ubah = true; }
  else if (t.dataset.ti !== undefined && S.tet) { S.tet.item[Number(t.dataset.ti)].n = t.value; S.tet.ubah = true; const st = $('.melekat .simpan-st'); if (st) st.textContent = 'Belum disimpan.'; }
}
function kekunci(e) {
  const t = e.target;
  if (t.dataset && t.dataset.cari && e.key === 'Enter') { e.preventDefault(); const f = $('#cadang button[data-e]'); if (f) pilihGuru(f.dataset.e); }
  else if (t.dataset && t.dataset.cari && e.key === 'Escape') { const c = $('#cadang'); if (c) c.hidden = true; }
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
    let body = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>${esc(tajuk)}</h1><p class="sb">${SEKOLAH} &middot; ${esc(subtajuk)} &middot; dijana ${esc(tarikhLabel(tarikh))}</p></div></div>`;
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
