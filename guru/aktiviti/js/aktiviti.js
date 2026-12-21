/* Portal SMK Lajau: Senarai Aktiviti dan Status OPR
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Semua guru melihat senarai aktiviti sekolah dan menambah aktiviti sendiri. Guru bertanggungjawab menghantar pautan OPR
 * selepas aktiviti; Urus aktiviti menyemak OPR (terima atau kembalikan dengan catatan), menambah aktiviti bagi guru lain,
 * mengimport senarai dari Excel, melihat ringkasan mengikut unit (PDF dan CSV) dan menukar tetapan.
 * Semua data disimpan di pelayan portal (Aktiviti.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const ST = {
  akan: ['Akan datang', ''], belum: ['OPR belum dihantar', 'amb'], lewat: ['OPR lewat', 'no'], dihantar: ['Menunggu semakan', 'biru'],
  disemak: ['OPR disemak', 'ok'], dikembalikan: ['OPR dikembalikan', 'no'], batal: ['Dibatalkan', 'kel']
};
const TABS = ['saya', 'semua', 'ringkasan', 'tetapan'];

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { d: null, tab: 'saya', lihat: '', borang: null, imp: null, tet: null, f: { bulan: '', unit: '', status: '', cari: '' }, sayaTapis: 'perlu', semakBuka: false };
window.__ak = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'aktiviti', aksi, token, tahun: S.d ? S.d.tahun : '' }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_aktiviti' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Aktiviti. Tampal Aktiviti.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'peringatan', 'oprBaca', 'pek'], dariPek: ['oprBaca'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function tkh(d) { if (!d) return ''; const [y, m, dd] = String(d).slice(0, 10).split('-').map(Number); return dd + ' ' + BULAN[m - 1].slice(0, 3) + ' ' + y; }
function julat(a, b) {
  if (!b || a === b) return tkh(a);
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  if (y1 === y2 && m1 === m2) return d1 + ' hingga ' + d2 + ' ' + BULAN[m1 - 1].slice(0, 3) + ' ' + y1;
  return tkh(a) + ' hingga ' + tkh(b);
}
const urus = () => !!(S.d && S.d.saya.urus);
const muatHtml = t => `<div class="muat"><span class="spin"></span>${esc(t)}</div>`;
const kosongHtml = t => `<div class="kosong">${esc(t)}</div>`;
const cariAk = id => (S.d.aktiviti || []).find(a => a.id === id);
const namaGuru = e => { const g = (S.d.guru || []).find(x => x.e === e); return g ? g.n : e; };
function pillSt(a) { const s = ST[a.status] || ['-', '']; return `<span class="pill ${s[1]}">${s[0]}</span>`; }
function ketAkhir(a) {
  if (a.status === 'belum') return a.baki === 0 ? 'Tarikh akhir hari ini' : `Tarikh akhir ${tkh(a.akhir)} (${a.baki} hari lagi)`;
  if (a.status === 'lewat') return `Tarikh akhir ${tkh(a.akhir)} (lewat ${-a.baki} hari)`;
  if (a.status === 'dikembalikan') return 'Perlu dibetulkan dan dihantar semula';
  if (a.status === 'akan') return `OPR perlu dihantar selepas aktiviti`;
  if (a.status === 'dihantar') return a.oprPada ? 'Dihantar ' + tkh(a.oprPada) : '';
  return '';
}
const PERLU = ['dikembalikan', 'lewat', 'belum'];
function susunPerlu(a, b) {
  const r = s => { const i = PERLU.indexOf(s); return i < 0 ? 9 : i; };
  return r(a.status) - r(b.status) || String(a.akhir || a.mula).localeCompare(String(b.akhir || b.mula));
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
    terima(await Pantas.mula('aktiviti', () => panggil('mula'), j => { if (Pantas.sibuk(typeof adaUbah === 'function' ? adaUbah : null)) return; terima(j); tandaTab(); lukis(); }));
    const h = location.hash;
    const t = (h.match(/t=(\w+)/) || [])[1], a = (h.match(/a=(\w+)/) || [])[1], s = (h.match(/s=(\w+)/) || [])[1];
    if (t && TABS.indexOf(t) >= 0 && (urus() || TABS.indexOf(t) < 2)) S.tab = t;
    if (s && ST[s]) { S.tab = 'semua'; S.f.status = s; }
    if (a && cariAk(a)) S.lihat = a;
    const o = (h.match(/o=(\w+)/) || [])[1];
    if (o) { tandaTab(); bukaOpr(o, 'lihat'); return; }
    tandaTab(); lukis();
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function terima(j) {
  S.d = j;
  $('#hSub').textContent = j.saya.nama || '';
  $$('#tabs [data-urus]').forEach(b => b.hidden = !j.saya.urus);
}
function adaUbah() { return !!(S.opr && S.opr.ubah) || !!(S.borang && S.borang.ubah) || !!(S.tet && S.tet.ubah) || !!(S.imp && S.imp.teks.trim() && !S.imp.siap); }
function tandaTab() { $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab)); }
function setHash() {
  try { history.replaceState(null, '', S.opr && S.opr.mode === 'lihat' && !S.opr.pratonton ? '#o=' + S.opr.id : S.lihat ? '#a=' + S.lihat : '#t=' + S.tab); } catch (x) {}
}
function pergiTab(t) {
  if (t === S.tab && !S.borang && !S.lihat && !S.imp) return;
  if (adaUbah() && !confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  S.borang = null; S.lihat = ''; S.imp = null; S.tet = null; S.opr = null; S.semakBuka = false; S.tab = t;
  setHash(); tandaTab(); lukis(); window.scrollTo(0, 0);
}
function lukis() {
  const v = $('#view');
  if (S.opr) { v.innerHTML = htmlOpr(); if (S.opr.mode === 'lihat' && !S.opr.muat) skalaOpr(); }
  else if (S.borang) v.innerHTML = htmlBorang();
  else if (S.imp) v.innerHTML = htmlImport();
  else if (S.lihat && cariAk(S.lihat)) v.innerHTML = htmlLihat(cariAk(S.lihat));
  else {
    S.lihat = '';
    if (S.tab === 'saya') v.innerHTML = htmlSaya();
    else if (S.tab === 'semua') v.innerHTML = htmlSemua();
    else if (S.tab === 'ringkasan') v.innerHTML = htmlRingkasan();
    else if (S.tab === 'tetapan') v.innerHTML = htmlTetapan();
  }
}
function segar(j) { terima(j); lukis(); }
function pilihTahun() {
  const d = S.d;
  return `<select data-pilih="tahun" aria-label="Tahun">${d.tahunList.map(t => `<option${t === d.tahun ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`;
}

/* ---------- kad aktiviti ---------- */
function htmlKad(a) {
  const [, m, dd] = String(a.mula).split('-').map(Number);
  const meta = [a.tamat && a.tamat !== a.mula ? julat(a.mula, a.tamat) : '', a.masa, a.tempat, a.unit].filter(Boolean).map(esc).join(' · ');
  return `<button type="button" class="ak ${esc(a.status)}" data-x="lihat" data-id="${esc(a.id)}">
    <span class="tk"><b>${dd}</b><span>${BULAN[m - 1].slice(0, 3)}</span></span>
    <span class="nm"><b>${esc(a.nama)}</b>${meta ? `<small>${meta}</small>` : ''}<small>${esc(a.picNama.join(', '))}</small></span>
    <span class="st">${pillSt(a)}<span>${esc(ketAkhir(a))}</span></span></button>`;
}
function ringkasan(L) {
  const k = s => L.filter(a => s.indexOf(a.status) >= 0).length;
  return { perlu: k(PERLU), lewat: k(['lewat']), kembali: k(['dikembalikan']), tunggu: k(['dihantar']), siap: k(['disemak']), akan: k(['akan']) };
}

/* ---------- Aktiviti saya ---------- */
function htmlSaya() {
  const d = S.d, L = d.aktiviti.filter(a => a.saya), r = ringkasan(L);
  let h = `<div class="kepala"><div><h2>Aktiviti saya</h2><p class="sub">Aktiviti yang anda menjadi guru bertanggungjawab. OPR perlu dihantar dalam ${d.oprHari} hari selepas aktiviti tamat.</p></div>
    <div class="alat" style="margin:0">${pilihTahun()}<button class="btn b" type="button" data-x="baru">Tambah aktiviti</button></div></div>`;
  h += `<div class="ringkas"><div class="kl ${r.perlu ? 'amb' : ''}" data-x="sayaTapis" data-k="perlu"><b>${r.perlu}</b><span>Perlu OPR${r.lewat ? `, ${r.lewat} lewat` : ''}</span></div>
    <div class="kl" data-x="sayaTapis" data-k="dihantar"><b>${r.tunggu}</b><span>Menunggu semakan</span></div>
    <div class="kl ok" data-x="sayaTapis" data-k="disemak"><b>${r.siap}</b><span>OPR disemak</span></div>
    <div class="kl" data-x="sayaTapis" data-k="akan"><b>${r.akan}</b><span>Akan datang</span></div></div>`;
  if (!L.length) return h + kosongHtml(`Tiada aktiviti anda dalam tahun ${d.tahun}. Tekan "Tambah aktiviti" untuk merekod aktiviti yang anda kendalikan.`);
  const T = { perlu: ['Perlu OPR', PERLU], dihantar: ['Menunggu semakan', ['dihantar']], disemak: ['Disemak', ['disemak']], akan: ['Akan datang', ['akan']], semua: ['Semua', null] };
  h += `<div class="penapis">${Object.keys(T).map(k => `<button type="button" data-x="sayaTapis" data-k="${k}" aria-pressed="${S.sayaTapis === k}">${T[k][0]}</button>`).join('')}</div>`;
  const f = T[S.sayaTapis] || T.semua;
  const M = L.filter(a => !f[1] || f[1].indexOf(a.status) >= 0).sort(S.sayaTapis === 'perlu' ? susunPerlu : (a, b) => String(a.mula).localeCompare(String(b.mula)));
  if (!M.length) return h + kosongHtml(S.sayaTapis === 'perlu' ? 'Tiada OPR yang perlu dihantar. Bagus!' : 'Tiada aktiviti dalam senarai ini.');
  return h + `<div class="senarai">${M.map(htmlKad).join('')}</div>`;
}

/* ---------- Semua aktiviti ---------- */
function tapisSemua() {
  const f = S.f, q = f.cari.trim().toLowerCase();
  return S.d.aktiviti.filter(a => (!f.bulan || String(a.mula).slice(5, 7) === f.bulan || String(a.tamat).slice(5, 7) === f.bulan)
    && (!f.unit || a.unit === f.unit) && (!f.status || a.status === f.status)
    && (!q || (a.nama + ' ' + a.tempat + ' ' + a.unit + ' ' + a.picNama.join(' ')).toLowerCase().indexOf(q) >= 0));
}
function htmlSemua() {
  const d = S.d, f = S.f;
  let h = `<div class="kepala"><div><h2>Semua aktiviti ${esc(d.tahun)}</h2><p class="sub">${d.aktiviti.length} aktiviti direkodkan.</p></div>
    <div class="alat" style="margin:0">${pilihTahun()}${urus() ? '<button class="btn" type="button" data-x="import">Import dari Excel</button>' : ''}<button class="btn b" type="button" data-x="baru">Tambah aktiviti</button></div></div>`;
  h += `<div class="alat"><input class="cari" type="search" data-f="cari" value="${esc(f.cari)}" placeholder="Cari nama aktiviti, tempat atau guru">
    <select data-f="bulan" aria-label="Bulan"><option value="">Semua bulan</option>${BULAN.map((b, i) => { const v = String(i + 1).padStart(2, '0'); return `<option value="${v}"${f.bulan === v ? ' selected' : ''}>${b}</option>`; }).join('')}</select>
    <select data-f="unit" aria-label="Unit"><option value="">Semua unit</option>${d.unitSemua.map(u => `<option${f.unit === u ? ' selected' : ''}>${esc(u)}</option>`).join('')}</select>
    <select data-f="status" aria-label="Status OPR"><option value="">Semua status</option>${Object.keys(ST).map(k => `<option value="${k}"${f.status === k ? ' selected' : ''}>${ST[k][0]}</option>`).join('')}</select></div>
    <div id="senaraiSemua">${htmlSenaraiSemua()}</div>`;
  return h;
}
function htmlSenaraiSemua() {
  const L = tapisSemua();
  if (!S.d.aktiviti.length) return kosongHtml('Belum ada aktiviti direkodkan bagi tahun ini.');
  if (!L.length) return kosongHtml('Tiada aktiviti yang sepadan dengan tapisan.');
  let h = '', bln = '';
  L.forEach(a => {
    const m = String(a.mula).slice(0, 7);
    if (m !== bln) { if (bln) h += '</div>'; bln = m; h += `<div class="bln">${BULAN[Number(m.slice(5)) - 1]} ${m.slice(0, 4)}</div><div class="senarai">`; }
    h += htmlKad(a);
  });
  return h + '</div>';
}

/* ---------- Lihat satu aktiviti ---------- */
function htmlLihat(a) {
  const u = urus();
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutup">&lsaquo; Kembali</button><span class="sp"></span>
    ${a.boleh ? `<button class="btn s" type="button" data-x="ubah">Ubah</button>
    <button class="btn s" type="button" data-x="batal">${a.batal ? 'Aktiviti tidak dibatalkan' : 'Tanda dibatalkan'}</button>
    ${u || (a.oleh === S.d.saya.email && !a.opr) ? '<button class="btn s no" type="button" data-x="padam">Padam</button>' : ''}` : ''}</div>
    <div class="kepala"><div><h2>${esc(a.nama)}</h2><p class="sub">${esc(julat(a.mula, a.tamat))}${a.masa ? ', ' + esc(a.masa) : ''}</p></div>${pillSt(a)}</div>
    <div class="kad"><div class="butir">
      <div><span>Tempat</span><b>${esc(a.tempat || '-')}</b></div>
      <div><span>Unit</span><b>${esc(a.unit || '-')}</b></div>
      <div><span>Sasaran</span><b>${esc(a.sasaran || '-')}</b></div>
      <div><span>Guru bertanggungjawab</span><b>${esc(a.picNama.join(', '))}</b></div>
      ${a.catatan ? `<div style="grid-column:1/-1"><span>Catatan</span><b>${esc(a.catatan)}</b></div>` : ''}
    </div></div>`;
  if (a.batal) return h + `<div class="msg amb">Aktiviti ini dibatalkan. OPR tidak diperlukan.</div>`;
  if (a.hrmisBil) h += htmlSurat(a) + htmlHrmis(a);   // pelayan lama tiada surat/HRMIS
  h += `<div class="kad opr-k"><h3>OPR</h3>`;
  const ket = ketAkhir(a);
  if (ket) h += `<p class="tolong">${esc(ket)}.</p>`;
  if (a.opr && a.oprPortal) h += `<p><button class="btn b s" type="button" data-x="lihatOpr">Buka OPR</button>${a.oprOleh ? ` <span class="tolong">dihantar oleh ${esc(a.oprOleh)}${a.oprPada ? ', ' + esc(tkh(a.oprPada)) : ''}</span>` : ''}</p>`;
  else if (a.opr) h += `<p><a class="pautan-o" href="${esc(a.opr)}" target="_blank" rel="noopener noreferrer">Buka OPR</a>${a.oprOleh ? ` <span class="tolong">dihantar oleh ${esc(a.oprOleh)}${a.oprPada ? ', ' + esc(tkh(a.oprPada)) : ''}</span>` : ''}</p>`;
  else if (!a.boleh) h += `<p class="tolong">OPR belum dihantar.</p>`;
  if (a.papar && !u) h += `<p class="aw-st">Aktiviti ini dipaparkan di laman utama sekolah.</p>`;
  if (a.semakNota || (a.status === 'disemak' && a.semakOleh)) {
    h += `<div class="nota-k ${a.status === 'dikembalikan' ? 'no' : 'ok'}"><b>${a.status === 'dikembalikan' ? 'Dikembalikan' : 'Disemak'} oleh ${esc(a.semakOleh || '')}${a.semakPada ? ', ' + esc(tkh(a.semakPada)) : ''}</b>${a.semakNota ? `<br>${esc(a.semakNota)}` : ''}</div>`;
  }
  const bolehHantar = a.boleh && a.status !== 'akan' && (a.status !== 'disemak' || u);
  if (a.boleh && a.status === 'akan') h += `<p class="tolong">Anda boleh menghantar OPR selepas aktiviti bermula pada ${esc(tkh(a.mula))}. Draf OPR boleh disediakan lebih awal.</p>`;
  if (a.boleh && (a.status !== 'disemak' || u)) {
    h += `<div class="jana-k"><button class="btn b" type="button" data-x="janaOpr">${a.oprPortal ? 'Ubah OPR' : a.oprDraf ? 'Sambung draf OPR' : 'Isi OPR dalam portal'}</button>
      <span class="tolong" style="margin:0">Isi borang ringkas dan tambah gambar. Portal menyusun Laporan Satu Muka dan PDF untuk anda.</span></div>`;
  }
  if (bolehHantar) {
    h += `<details class="pautan-d"${a.opr && !a.oprPortal ? ' open' : ''}><summary>Atau tampal pautan OPR sendiri (Drive, Canva atau Docs)</summary><div class="baris" style="margin-top:12px"><div style="flex:1;min-width:220px"><label class="f">${a.opr ? 'Tukar pautan OPR' : 'Pautan OPR'}</label>
      <input type="url" data-opr value="${esc(a.oprPortal ? '' : (a.opr || ''))}" placeholder="https://drive.google.com/..." style="width:100%"></div>
      <button class="btn b" type="button" data-x="hantarOpr">${a.opr ? (a.status === 'dikembalikan' ? 'Hantar semula' : 'Simpan pautan') : 'Hantar OPR'}</button>
      ${a.opr && a.status !== 'disemak' ? '<button class="btn" type="button" data-x="tarikOpr">Tarik balik</button>' : ''}</div>
      <p class="tolong" style="margin-top:8px">Pastikan fail OPR boleh dibuka oleh guru SMK Lajau (Kongsi kepada sesiapa dalam organisasi yang ada pautan).</p></details>`;
  }
  if (u && a.opr) {
    h += `<div style="margin-top:14px;border-top:1px solid var(--garis);padding-top:12px"><h3>Semakan</h3>`;
    if (a.status === 'dihantar') {
      h += S.semakBuka ? `<label class="f">Apa yang perlu dibetulkan?</label><textarea data-semak maxlength="400" placeholder="Contoh: tambah gambar aktiviti dan bilangan peserta."></textarea>
        <div class="alat" style="margin-top:8px"><button class="btn b" type="button" data-x="semakKembali">Kembalikan OPR</button><button class="btn" type="button" data-x="semakBatal">Batal</button></div>`
        : a.awamMinta ? `<p class="tolong" style="margin:0 0 8px">Guru meminta aktiviti ini dipaparkan di laman utama sekolah. Semak gambar dan kapsyen dalam Buka OPR.</p>
          <div class="alat"><button class="btn b" type="button" data-x="semakTerimaPapar">Terima dan papar</button><button class="btn" type="button" data-x="semakTerima">Terima sahaja</button><button class="btn" type="button" data-x="semakBukaK">Kembalikan untuk dibetulkan</button></div>`
        : `<div class="alat"><button class="btn b" type="button" data-x="semakTerima">Terima OPR</button><button class="btn" type="button" data-x="semakBukaK">Kembalikan untuk dibetulkan</button></div>`;
    } else if (a.status === 'disemak' || a.status === 'dikembalikan') {
      if (a.status === 'disemak' && a.papar) h += `<p class="aw-st">Dipaparkan di laman utama sekolah.</p>`;
      h += `<div class="alat">${a.status === 'disemak' && a.papar ? '<button class="btn" type="button" data-x="awSorok">Sorok dari laman awam</button>'
        : a.status === 'disemak' && a.awamMinta ? '<button class="btn b" type="button" data-x="awPapar">Papar di laman awam</button>' : ''}<button class="btn" type="button" data-x="semakBukaSemula">Buka semula semakan</button></div>`;
    }
    h += '</div>';
  }
  return h + '</div>';
}

/* ---------- Surat aktiviti dan HRMIS ---------- */
function saizFail(n) { return n >= 1048576 ? (n / 1048576).toFixed(1).replace('.0', '') + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
function htmlSurat(a) {
  const s = a.surat, inp = '<input type="file" accept="application/pdf,image/*" data-surat hidden>';
  let h = `<div class="kad sr-k"><h3>Surat aktiviti</h3>`;
  if (S.suratSibuk === a.id) return h + `<p class="tolong" style="margin:0">Memuat naik surat...</p></div>`;
  if (s && s.ada) {
    h += `<div class="sr-f"><span class="sr-i" aria-hidden="true">${s.jenis === 'application/pdf' ? 'PDF' : 'IMG'}</span><span class="sr-n"><b>${esc(s.nama)}</b><small>${esc(saizFail(s.saiz))}${s.olehNama ? ' · dimuat naik oleh ' + esc(s.olehNama) : ''}${s.masa ? ', ' + esc(tkh(s.masa)) : ''}</small></span>
      <button class="btn b s" type="button" data-x="suratBuka">Buka</button></div>`;
    if (a.boleh) h += `<div class="alat" style="margin:10px 0 0"><label class="btn s">Tukar surat${inp}</label><button class="btn s no" type="button" data-x="suratBuang">Buang</button></div>`;
  } else if (s && s.tiada) {
    h += `<p class="tolong" style="margin:0">Aktiviti ini tiada surat.</p>`;
    if (a.boleh) h += `<div class="alat" style="margin:10px 0 0"><label class="btn s">Muat naik surat${inp}</label><button class="btn s" type="button" data-x="suratAda">Batal tanda tiada surat</button></div>`;
  } else {
    h += `<p class="tolong" style="margin:0">${a.boleh ? 'Surat belum dimuat naik.' : 'Guru bertanggungjawab belum memuat naik surat.'}</p>`;
    if (a.boleh) h += `<div class="alat" style="margin:10px 0 0"><label class="btn b s">Muat naik surat${inp}</label><button class="btn s" type="button" data-x="suratTiada">Tiada surat</button></div>`;
  }
  if (a.boleh) h += `<p class="tolong" style="margin:10px 0 0">PDF atau gambar, paling besar 5 MB. Semua guru boleh membuka surat ini.</p>`;
  return h + '</div>';
}
function htmlHrmis(a) {
  const mula = String(a.mula) <= S.d.hari, b = a.hrmisBil || { sudah: 0, jumlah: 0 };
  let h = `<div class="kad hr-k"><h3>HRMIS</h3>`;
  if (a.hrmisSaya === 'sudah') {
    h += `<div class="hr-s ok"><b>Anda sudah mengisi aktiviti ini dalam HRMIS.</b></div>
      <div class="alat" style="margin:10px 0 0"><button class="btn s" type="button" data-x="hrmisBelum">Belum sebenarnya</button></div>`;
  } else if (a.hrmisSaya === 'belum') {
    h += mula ? `<p class="tolong">Sudah merekod aktiviti ini dalam HRMIS? Tandakan supaya anda tidak diingatkan lagi.</p>
      <div class="alat" style="margin:0"><button class="btn b" type="button" data-x="hrmisSudah">Saya sudah isi dalam HRMIS</button>${a.hrmisPic ? '' : '<button class="btn s" type="button" data-x="hrmisKeluar">Saya tidak terlibat</button>'}</div>`
      : `<p class="tolong" style="margin:0">Anda akan diingatkan untuk mengisi HRMIS selepas aktiviti ini tamat.</p>${a.hrmisPic ? '' : '<div class="alat" style="margin:10px 0 0"><button class="btn s" type="button" data-x="hrmisKeluar">Saya tidak terlibat</button></div>'}`;
  } else {
    h += `<p class="tolong">Turut terlibat dalam aktiviti ini? Tambah diri anda supaya anda diingatkan untuk mengisi HRMIS.</p>
      <div class="alat" style="margin:0"><button class="btn s" type="button" data-x="hrmisSertai">Saya turut terlibat</button></div>`;
  }
  if (a.hrmis && a.hrmis.length) {
    h += `<p class="tolong" style="margin:14px 0 6px">${b.sudah} daripada ${b.jumlah} guru sudah mengisi HRMIS</p><ul class="hr-l">${a.hrmis.map(x =>
      `<li><span>${esc(x.n)}</span><span class="pill ${x.sudah ? 'ok' : ''}">${x.sudah ? 'Sudah' : 'Belum'}</span></li>`).join('')}</ul>`;
  } else if (b.jumlah) h += `<p class="tolong" style="margin:12px 0 0">${b.sudah} daripada ${b.jumlah} guru sudah mengisi HRMIS.</p>`;
  return h + '</div>';
}
function bacaDataUrl(file) {
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = () => rej(new Error('Fail tidak dapat dibaca.')); r.readAsDataURL(file); });
}
/** Gambar surat dikecilkan (tulisan masih jelas); PDF dihantar seperti asal. */
function kecilkanSurat(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const M = 2200, k = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', 0.85));
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Gambar ' + file.name + ' tidak dapat dibaca. Cuba PDF atau JPG.')); };
    im.src = u;
  });
}
async function muatSurat(inp) {
  const a = S.lihat ? cariAk(S.lihat) : null, f = inp.files && inp.files[0];
  inp.value = '';
  if (!a || !f) return;
  const pdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name);
  if (!pdf && !/^image\//.test(f.type)) { toast('Pilih fail PDF atau gambar.', 'no'); return; }
  if (pdf && f.size > 5 * 1048576) { toast('Fail PDF terlalu besar. Paling besar 5 MB.', 'no'); return; }
  if (!pdf && f.size > 25 * 1048576) { toast('Gambar terlalu besar.', 'no'); return; }
  S.suratSibuk = a.id; lukis();
  try {
    let data = pdf ? await bacaDataUrl(f) : await kecilkanSurat(f);
    if (pdf) data = data.replace(/^data:[^;]*;/, 'data:application/pdf;');
    const nama = pdf ? f.name : f.name.replace(/\.[^.]+$/, '') + '.jpg';
    const j = await panggil('surat', { id: a.id, data, nama });
    S.suratSibuk = ''; segar(j); toast('Surat dimuat naik');
  } catch (e) { S.suratSibuk = ''; lukis(); toast(e.message, 'no'); }
}
async function bukaSurat(btn, a) {
  const w = window.open('', '_blank');
  if (w) { try { w.document.title = 'Membuka surat...'; w.document.body.innerHTML = '<p style="font:16px system-ui;padding:24px">Membuka surat...</p>'; } catch (e) {} }
  sibuk(btn, true);
  try {
    const j = await panggil('suratBaca', { id: a.id }), s = j.surat;
    const bin = atob(s.data.split(',')[1]), u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const url = URL.createObjectURL(new Blob([u8], { type: s.jenis }));
    if (w && !w.closed) w.location.href = url;
    else { const l = document.createElement('a'); l.href = url; l.download = s.nama || 'surat'; document.body.appendChild(l); l.click(); l.remove(); }
    setTimeout(() => URL.revokeObjectURL(url), 120000);
  } catch (e) { if (w) w.close(); toast(e.message, 'no'); }
  sibuk(btn, false);
}

/* ---------- Borang tambah / ubah ---------- */
function bukaBorang(a) {
  const saya = S.d.saya.email;
  S.borang = a ? { id: a.id, nama: a.nama, mula: a.mula, tamat: a.tamat, masa: a.masa, tempat: a.tempat, unit: a.unit, sasaran: a.sasaran, catatan: a.catatan, pic: a.pic.slice(), kekal: !urus() && a.pic.indexOf(saya) >= 0 ? saya : '', ubah: false }
    : { id: '', nama: '', mula: S.d.hari, tamat: '', masa: '', tempat: '', unit: '', sasaran: '', catatan: '', pic: [saya], kekal: urus() ? '' : saya, ubah: false };
  lukis(); window.scrollTo(0, 0);
  const n = $('[data-b=nama]'); if (n) n.focus();
}
function htmlPic() {
  const B = S.borang;
  return B.pic.map(e => `<span${e === B.kekal ? ' class="kekal" title="Anda kekal sebagai guru bertanggungjawab"' : ''}>${esc(namaGuru(e))}${e === B.kekal ? '' : `<button type="button" data-x="buangPic" data-e="${esc(e)}" aria-label="Buang">&times;</button>`}</span>`).join('') || '<em class="tolong">Belum dipilih</em>';
}
function htmlBorang() {
  const B = S.borang, d = S.d;
  const inp = (k, lbl, attr) => `<div><label class="f" for="b_${k}">${lbl}</label><input id="b_${k}" data-b="${k}" value="${esc(B[k])}" ${attr || ''}></div>`;
  return `<div class="alat"><button class="btn s" type="button" data-x="tutupBorang">&lsaquo; Batal</button></div>
    <h2>${B.id ? 'Ubah aktiviti' : 'Tambah aktiviti'}</h2><p class="sub">${urus() ? 'Anda boleh memilih mana-mana guru sebagai guru bertanggungjawab.' : 'Anda direkodkan sebagai guru bertanggungjawab. Tambah guru lain jika aktiviti dikendalikan bersama.'}</p>
    <div class="kad"><div class="borang-p">
      <div class="penuh"><label class="f" for="b_nama">Nama aktiviti</label><input id="b_nama" data-b="nama" value="${esc(B.nama)}" maxlength="150" placeholder="Contoh: Kem Kecemerlangan Matematik"></div>
      ${inp('mula', 'Tarikh mula', 'type="date"')}${inp('tamat', 'Tarikh tamat (jika lebih sehari)', `type="date" min="${esc(B.mula)}"`)}
      ${inp('masa', 'Masa', 'maxlength="40" placeholder="Contoh: 8.00 pagi hingga 12.30 tengah hari"')}${inp('tempat', 'Tempat', 'maxlength="100" placeholder="Contoh: Dewan Sekolah"')}
      <div><label class="f" for="b_unit">Unit, panitia atau kelab</label><input id="b_unit" data-b="unit" value="${esc(B.unit)}" maxlength="80" list="dlUnit"><datalist id="dlUnit">${d.unitSemua.map(u => `<option value="${esc(u)}">`).join('')}</datalist></div>
      ${inp('sasaran', 'Sasaran', 'maxlength="120" placeholder="Contoh: Murid Tingkatan 5"')}
      <div class="penuh"><label class="f">Guru bertanggungjawab</label><div class="pic-l" id="picL">${htmlPic()}</div>
        <input data-picCari list="dlGuru" placeholder="Taip nama guru untuk menambah" style="width:100%;max-width:420px"><datalist id="dlGuru">${d.guru.map(g => `<option value="${esc(g.n)}">`).join('')}</datalist></div>
      <div class="penuh"><label class="f" for="b_catatan">Catatan (pilihan)</label><textarea id="b_catatan" data-b="catatan" maxlength="500">${esc(B.catatan)}</textarea></div>
    </div>
    <div class="alat" style="margin:0"><button class="btn b" type="button" data-x="simpan">${B.id ? 'Simpan perubahan' : 'Tambah aktiviti'}</button></div></div>`;
}
function tambahPic(el) {
  const v = el.value.trim().toLowerCase(); if (!v) return;
  const g = S.d.guru.find(x => x.n.toLowerCase() === v) || (S.d.guru.filter(x => x.n.toLowerCase().indexOf(v) >= 0).length === 1 ? S.d.guru.find(x => x.n.toLowerCase().indexOf(v) >= 0) : null);
  if (!g) return;
  if (S.borang.pic.indexOf(g.e) < 0) { S.borang.pic.push(g.e); S.borang.ubah = true; }
  el.value = ''; $('#picL').innerHTML = htmlPic();
}
async function simpan(btn) {
  const B = S.borang;
  if (!B.nama.trim()) { toast('Isi nama aktiviti.', 'no'); return; }
  if (!B.mula) { toast('Pilih tarikh mula.', 'no'); return; }
  if (B.tamat && B.tamat < B.mula) { toast('Tarikh tamat tidak boleh sebelum tarikh mula.', 'no'); return; }
  if (!B.pic.length) { toast('Pilih sekurang-kurangnya seorang guru bertanggungjawab.', 'no'); return; }
  sibuk(btn, true);
  try {
    const tahun = B.mula.slice(0, 4);
    const j = await panggil('simpan', { tahun, aktiviti: { id: B.id, nama: B.nama, mula: B.mula, tamat: B.tamat || B.mula, masa: B.masa, tempat: B.tempat, unit: B.unit, sasaran: B.sasaran, catatan: B.catatan, pic: B.pic } });
    S.borang = null; S.lihat = j.simpan; terima(j); setHash(); lukis(); window.scrollTo(0, 0);
    toast(B.id ? 'Aktiviti dikemas kini' : 'Aktiviti ditambah');
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Import ---------- */
function htmlImport() {
  const I = S.imp;
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutupImport">&lsaquo; Kembali</button></div>
    <h2>Import aktiviti dari Excel</h2>
    <p class="sub">Salin baris dari Excel atau Google Sheets dan tampal di bawah. Susunan lajur: <b>Tarikh mula, Tarikh tamat, Nama aktiviti, Unit, Tempat, Guru bertanggungjawab</b>. Tarikh boleh ditulis 15/03/2027 atau 2027-03-15. Asingkan nama guru dengan koma. Baris tajuk dilangkau.</p>
    <div class="kad imp"><textarea data-imp placeholder="15/03/2027&#9;15/03/2027&#9;Kem Matematik&#9;Panitia Matematik&#9;Dewan&#9;Nancy Yung, Cikgu Peter">${esc(I.teks)}</textarea>`;
  if (I.baris.length) {
    const salah = I.baris.filter(b => b.ralat).length;
    h += `<p class="tolong" style="margin-top:12px">${I.baris.length} baris dibaca${salah ? `, <b style="color:var(--no)">${salah} perlu dibetulkan</b>` : ', semua baik'}.</p>
      <div class="tbw"><table><thead><tr><th>#</th><th>Tarikh</th><th>Nama aktiviti</th><th>Unit</th><th>Tempat</th><th>Guru bertanggungjawab</th><th></th></tr></thead><tbody>${I.baris.map((b, i) =>
      `<tr class="${b.ralat ? 'salah' : ''}"><td>${i + 1}</td><td>${esc(b.mula ? julat(b.mula, b.tamat) : b.mulaAsal)}</td><td>${esc(b.nama)}</td><td>${esc(b.unit)}</td><td>${esc(b.tempat)}</td><td>${esc(b.pic.map(namaGuru).join(', '))}</td><td class="ral">${esc(b.ralat || '')}</td></tr>`).join('')}</tbody></table></div>
      <div class="alat" style="margin-top:12px"><button class="btn b" type="button" data-x="hantarImport"${salah ? ' disabled' : ''}>Import ${I.baris.length} aktiviti</button>
      <span class="tolong" style="margin:0">Aktiviti dengan nama dan tarikh mula yang sama dengan rekod sedia ada akan dilangkau.</span></div>`;
  }
  return h + '</div>';
}
function tarikhImport(s) {
  s = String(s || '').trim(); if (!s) return '';
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0');
  m = s.match(/^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2,4})$/);
  if (m) { const y = m[3].length === 2 ? '20' + m[3] : m[3]; return y + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0'); }
  return null;
}
function sahTarikh(s) { if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false; const d = new Date(s + 'T00:00:00Z'); return !isNaN(d) && d.toISOString().slice(0, 10) === s; }
function cariGuruNama(n) {
  const v = n.trim().toLowerCase(); if (!v) return null;
  const G = S.d.guru;
  const tepat = G.find(g => g.n.toLowerCase() === v); if (tepat) return tepat;
  const L = G.filter(g => g.n.toLowerCase().indexOf(v) >= 0);
  return L.length === 1 ? L[0] : null;
}
function bacaImport() {
  const I = S.imp;
  I.baris = I.teks.split(/\r?\n/).map(l => l.replace(/\s+$/, '')).filter(l => l.trim()).map(l => {
    const c = (l.indexOf('\t') >= 0 ? l.split('\t') : l.split(';')).map(x => x.trim());
    return c;
  }).filter(c => !/tarikh/i.test(c[0] || '')).map(c => {
    const b = { mulaAsal: c[0] || '', mula: tarikhImport(c[0]), tamat: tarikhImport(c[1]) || '', nama: c[2] || '', unit: c[3] || '', tempat: c[4] || '', pic: [], ralat: '' };
    if (!b.mula || !sahTarikh(b.mula)) { b.ralat = 'Tarikh mula tidak sah'; b.mula = ''; }
    else if (b.tamat && !sahTarikh(b.tamat)) b.ralat = 'Tarikh tamat tidak sah';
    else if (b.tamat && b.tamat < b.mula) b.ralat = 'Tarikh tamat sebelum tarikh mula';
    if (!b.tamat) b.tamat = b.mula;
    if (!b.ralat && !b.nama) b.ralat = 'Tiada nama aktiviti';
    const tak = [];
    String(c[5] || '').split(/[,\/]|\bdan\b/).map(x => x.trim()).filter(Boolean).forEach(n => { const g = cariGuruNama(n); if (g) { if (b.pic.indexOf(g.e) < 0) b.pic.push(g.e); } else tak.push(n); });
    if (!b.ralat && tak.length) b.ralat = 'Guru tidak dikenali: ' + tak.join(', ');
    if (!b.ralat && !b.pic.length) b.ralat = 'Tiada guru bertanggungjawab';
    return b;
  });
}
async function hantarImport(btn) {
  const I = S.imp; if (!I.baris.length || I.baris.some(b => b.ralat)) return;
  sibuk(btn, true);
  try {
    const j = await panggil('import', { baris: I.baris.map(b => ({ nama: b.nama, mula: b.mula, tamat: b.tamat, unit: b.unit, tempat: b.tempat, pic: b.pic })) });
    I.siap = true; S.imp = null; S.tab = 'semua'; S.f = { bulan: '', unit: '', status: '', cari: '' }; tandaTab(); segar(j); setHash();
    toast(`${j.import.baru} aktiviti diimport${j.import.langkau ? `, ${j.import.langkau} sudah ada dan dilangkau` : ''}.`);
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- Ringkasan OPR ---------- */
function dataRingkasan() {
  const L = S.d.aktiviti.filter(a => a.status !== 'batal' && a.status !== 'akan');
  const unit = {};
  L.forEach(a => {
    const k = a.unit || 'Tiada unit';
    const u = unit[k] = unit[k] || { unit: k, jumlah: 0, hantar: 0, disemak: 0, lewat: 0, belum: 0 };
    u.jumlah++;
    if (['dihantar', 'disemak', 'dikembalikan'].indexOf(a.status) >= 0) u.hantar++;
    if (a.status === 'disemak') u.disemak++;
    if (a.status === 'lewat') u.lewat++;
    if (a.status === 'belum') u.belum++;
  });
  const U = Object.keys(unit).map(k => unit[k]).sort((a, b) => a.unit.localeCompare(b.unit));
  const tot = U.reduce((s, u) => ({ jumlah: s.jumlah + u.jumlah, hantar: s.hantar + u.hantar, disemak: s.disemak + u.disemak, lewat: s.lewat + u.lewat, belum: s.belum + u.belum }), { jumlah: 0, hantar: 0, disemak: 0, lewat: 0, belum: 0 });
  return { U, tot, lewat: L.filter(a => a.status === 'lewat').sort((a, b) => String(a.akhir).localeCompare(String(b.akhir))), tunggu: L.filter(a => a.status === 'dihantar') };
}
const peratus = (a, b) => b ? Math.round(a * 100 / b) : 0;
function htmlJadualUnit(R, pdf) {
  return `<table><thead><tr><th>Unit</th><th>Aktiviti selesai</th><th>OPR dihantar</th><th>Disemak</th><th>Belum</th><th>Lewat</th><th>% OPR</th></tr></thead><tbody>${R.U.map(u =>
    `<tr><td>${esc(u.unit)}</td><td>${u.jumlah}</td><td>${u.hantar}</td><td>${u.disemak}</td><td>${u.belum || '-'}</td><td class="${u.lewat ? 'lewat' : ''}">${u.lewat || '-'}</td><td>${pdf ? peratus(u.hantar, u.jumlah) + '%' : `<span class="unitbar"><span class="lt"><i style="width:${peratus(u.hantar, u.jumlah)}%"></i></span>${peratus(u.hantar, u.jumlah)}%</span>`}</td></tr>`).join('')}
    <tr><td><b>Jumlah</b></td><td><b>${R.tot.jumlah}</b></td><td><b>${R.tot.hantar}</b></td><td><b>${R.tot.disemak}</b></td><td><b>${R.tot.belum}</b></td><td><b>${R.tot.lewat}</b></td><td><b>${peratus(R.tot.hantar, R.tot.jumlah)}%</b></td></tr></tbody></table>`;
}
function htmlJadualLewat(L) {
  return `<table><thead><tr><th>Aktiviti</th><th>Tarikh</th><th>Unit</th><th>Guru bertanggungjawab</th><th>Tarikh akhir OPR</th></tr></thead><tbody>${L.map(a =>
    `<tr class="klik" data-x="lihat" data-id="${esc(a.id)}"><td><b>${esc(a.nama)}</b></td><td>${esc(julat(a.mula, a.tamat))}</td><td>${esc(a.unit || '-')}</td><td>${esc(a.picNama.join(', '))}</td><td class="lewat">${esc(tkh(a.akhir))}</td></tr>`).join('')}</tbody></table>`;
}
function htmlRingkasan() {
  const d = S.d, R = dataRingkasan();
  let h = `<div class="kepala"><div><h2>Ringkasan OPR ${esc(d.tahun)}</h2><p class="sub">Aktiviti yang sudah bermula dan tidak dibatalkan, setakat ${esc(tkh(d.hari))}.</p></div>
    <div class="alat" style="margin:0">${pilihTahun()}<button class="btn" type="button" data-x="csv">CSV</button><button class="btn b" type="button" data-x="pdf">PDF</button></div></div>
    <div class="ringkas"><div><b>${peratus(R.tot.hantar, R.tot.jumlah)}%</b><span>OPR dihantar (${R.tot.hantar} daripada ${R.tot.jumlah})</span></div>
    <div class="kl" data-x="keSemua" data-k="dihantar"><b>${R.tunggu.length}</b><span>Menunggu semakan</span></div>
    <div class="kl no" data-x="keSemua" data-k="lewat"><b>${R.tot.lewat}</b><span>OPR lewat</span></div>
    <div class="kl amb" data-x="keSemua" data-k="belum"><b>${R.tot.belum}</b><span>Belum, dalam tempoh</span></div></div>`;
  if (!R.tot.jumlah) return h + kosongHtml('Belum ada aktiviti yang sudah berlangsung dalam tahun ini.');
  h += `<h3>Mengikut unit</h3><div class="tbw" style="margin-bottom:18px">${htmlJadualUnit(R)}</div>`;
  if (R.lewat.length) h += `<h3>OPR lewat (${R.lewat.length})</h3><div class="tbw">${htmlJadualLewat(R.lewat)}</div>`;
  return h;
}
function csv() {
  const q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const rows = [['Tarikh mula', 'Tarikh tamat', 'Masa', 'Nama aktiviti', 'Unit', 'Tempat', 'Sasaran', 'Guru bertanggungjawab', 'Status OPR', 'Tarikh akhir OPR', 'Pautan OPR', 'Catatan semakan']];
  S.d.aktiviti.forEach(a => rows.push([a.mula, a.tamat, a.masa, a.nama, a.unit, a.tempat, a.sasaran, a.picNama.join(', '), ST[a.status][0], a.akhir, a.opr || '', a.semakNota || '']));
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const u = URL.createObjectURL(blob), l = document.createElement('a');
  l.href = u; l.download = 'Aktiviti_OPR_' + S.d.tahun + '.csv'; document.body.appendChild(l); l.click(); l.remove();
  setTimeout(() => URL.revokeObjectURL(u), 2000);
  toast('CSV dimuat turun');
}
function pdf(btn) {
  const R = dataRingkasan(), d = S.d;
  const blok = [{ h2: 'Ringkasan', html: `<p>${R.tot.hantar} daripada ${R.tot.jumlah} OPR dihantar (${peratus(R.tot.hantar, R.tot.jumlah)}%). ${R.tot.disemak} disemak, ${R.tunggu.length} menunggu semakan, ${R.tot.belum} belum dalam tempoh, ${R.tot.lewat} lewat.</p>` },
    { h2: 'Mengikut unit', html: htmlJadualUnit(R, true) }];
  if (R.lewat.length) blok.push({ h2: 'OPR lewat', html: htmlJadualLewat(R.lewat).replace(/ class="klik"[^>]*>/g, '>') });
  janaPdf(btn, 'Ringkasan OPR Aktiviti ' + d.tahun, 'setakat ' + tkh(d.hari), blok, 'Ringkasan_OPR_' + d.tahun);
}

/* ---------- Tetapan ---------- */
function htmlTetapan() {
  const d = S.d;
  if (!S.tet) S.tet = { oprHari: d.oprHari, unit: d.unit.join('\n'), ubah: false };
  const T = S.tet;
  return `<h2>Tetapan</h2><p class="sub">Tetapan ini digunakan untuk semua aktiviti.</p>
    <div class="kad"><div class="borang-p">
      <div><label class="f" for="t_hari">Tempoh hantar OPR (hari selepas aktiviti tamat)</label><input id="t_hari" type="number" min="1" max="60" data-t="oprHari" value="${esc(T.oprHari)}"></div>
      <div class="penuh"><label class="f" for="t_unit">Senarai unit, panitia dan kelab (satu setiap baris)</label><textarea id="t_unit" data-t="unit" style="min-height:200px">${esc(T.unit)}</textarea>
      <p class="tolong" style="margin-top:6px">Senarai ini muncul sebagai cadangan semasa guru menambah aktiviti. Guru masih boleh menaip unit lain.</p></div>
    </div><button class="btn b" type="button" data-x="simpanTet">Simpan tetapan</button></div>`;
}

/* ---------- peristiwa ---------- */
async function laku(btn, aksi, data, mesej) {
  sibuk(btn, true);
  try { const j = await panggil(aksi, data); S.semakBuka = false; segar(j); if (mesej) toast(mesej); }
  catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
async function klik(e) {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x, a = S.lihat ? cariAk(S.lihat) : null;
  if (x === 'lihat') { S.lihat = b.dataset.id; S.semakBuka = false; setHash(); lukis(); window.scrollTo(0, 0); }
  else if (x === 'tutup') { S.lihat = ''; S.semakBuka = false; setHash(); lukis(); }
  else if (x === 'baru') bukaBorang(null);
  else if (x === 'ubah' && a) bukaBorang(a);
  else if (x === 'tutupBorang') { if (S.borang.ubah && !confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return; S.borang = null; lukis(); }
  else if (x === 'buangPic') { S.borang.pic = S.borang.pic.filter(p => p !== b.dataset.e); S.borang.ubah = true; $('#picL').innerHTML = htmlPic(); }
  else if (x === 'simpan') simpan(b);
  else if (x === 'sayaTapis') { S.sayaTapis = b.dataset.k; lukis(); }
  else if (x === 'keSemua') { S.f = { bulan: '', unit: '', status: b.dataset.k, cari: '' }; S.tab = 'semua'; tandaTab(); setHash(); lukis(); window.scrollTo(0, 0); }
  else if (x === 'batal' && a) {
    if (a.batal) return laku(b, 'batal', { id: a.id, batal: false }, 'Pembatalan ditarik balik');
    const n = prompt('Tanda "' + a.nama + '" sebagai dibatalkan? OPR tidak diperlukan.\nSebab (pilihan):', '');
    if (n === null) return;
    laku(b, 'batal', { id: a.id, nota: n }, 'Aktiviti ditanda dibatalkan');
  }
  else if (x === 'padam' && a) { if (!confirm('Padam aktiviti "' + a.nama + '"? Tindakan ini tidak boleh dibatalkan.')) return; S.lihat = ''; setHash(); laku(b, 'padam', { id: a.id }, 'Aktiviti dipadam'); }
  else if (x === 'hantarOpr' && a) {
    const p = ($('[data-opr]').value || '').trim();
    if (!/^https:\/\/\S+\.\S+$/.test(p)) { toast('Tampal pautan OPR yang bermula dengan https://', 'no'); return; }
    laku(b, 'opr', { id: a.id, pautan: p }, 'OPR dihantar');
  }
  else if (x === 'tarikOpr' && a) { if (!confirm('Tarik balik OPR bagi "' + a.nama + '"?')) return; laku(b, 'opr', { id: a.id, pautan: '' }, 'OPR ditarik balik'); }
  else if (x === 'semakTerima' && a) laku(b, 'semak', { id: a.id, keputusan: 'terima' }, 'OPR diterima');
  else if (x === 'semakTerimaPapar' && a) laku(b, 'semak', { id: a.id, keputusan: 'terimaPapar' }, 'OPR diterima dan dipaparkan di laman awam');
  else if (x === 'awPapar' && a) laku(b, 'papar', { id: a.id, papar: true }, 'Dipaparkan di laman awam');
  else if (x === 'awSorok' && a) { if (!confirm('Sorok "' + a.nama + '" dari laman utama sekolah?')) return; laku(b, 'papar', { id: a.id, papar: false }, 'Disorok dari laman awam'); }
  else if (x === 'semakBukaK') { S.semakBuka = true; lukis(); const t = $('[data-semak]'); if (t) t.focus(); }
  else if (x === 'semakBatal') { S.semakBuka = false; lukis(); }
  else if (x === 'semakKembali' && a) {
    const n = ($('[data-semak]').value || '').trim();
    if (!n) { toast('Tulis apa yang perlu dibetulkan.', 'no'); return; }
    laku(b, 'semak', { id: a.id, keputusan: 'kembali', nota: n }, 'OPR dikembalikan kepada guru');
  }
  else if (x === 'semakBukaSemula' && a) laku(b, 'semak', { id: a.id, keputusan: 'buka' }, 'Semakan dibuka semula');
  else if (x === 'suratBuka' && a) bukaSurat(b, a);
  else if (x === 'suratBuang' && a) { if (!confirm('Buang surat bagi "' + a.nama + '"?')) return; laku(b, 'suratBuang', { id: a.id }, 'Surat dibuang'); }
  else if (x === 'suratTiada' && a) laku(b, 'suratTiada', { id: a.id, tiada: true }, 'Ditanda tiada surat');
  else if (x === 'suratAda' && a) laku(b, 'suratTiada', { id: a.id, tiada: false }, 'Tanda tiada surat dibatalkan');
  else if (x === 'hrmisSudah' && a) laku(b, 'hrmis', { id: a.id, status: 'sudah' }, 'Ditanda sudah diisi dalam HRMIS');
  else if (x === 'hrmisBelum' && a) laku(b, 'hrmis', { id: a.id, status: 'belum' }, 'Ditanda belum diisi');
  else if (x === 'hrmisSertai' && a) laku(b, 'hrmis', { id: a.id, status: 'sertai' }, 'Anda ditambah. Anda akan diingatkan untuk mengisi HRMIS.');
  else if (x === 'hrmisKeluar' && a) laku(b, 'hrmis', { id: a.id, status: 'keluar' }, 'Anda dikeluarkan daripada senarai HRMIS aktiviti ini');
  else if (x === 'import') { S.imp = { teks: '', baris: [], siap: false }; lukis(); window.scrollTo(0, 0); }
  else if (x === 'tutupImport') { if (S.imp.teks.trim() && !confirm('Tinggalkan import?')) return; S.imp = null; lukis(); }
  else if (x === 'hantarImport') hantarImport(b);
  else if (oprKlik(x, b)) return;
  else if (x === 'csv') csv();
  else if (x === 'pdf') pdf(b);
  else if (x === 'simpanTet') {
    const T = S.tet, unit = T.unit.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    sibuk(b, true);
    try { const j = await panggil('tetapan', { oprHari: Number(T.oprHari), unit }); S.tet = null; segar(j); toast('Tetapan disimpan'); }
    catch (er) { toast(er.message, 'no'); sibuk(b, false); }
  }
}
let impT = 0;
function taip(e) {
  const t = e.target;
  if (S.opr && oprTaip(t)) return;
  if (t.dataset.b !== undefined && S.borang) { S.borang[t.dataset.b] = t.value; S.borang.ubah = true; }
  else if (t.dataset.f === 'cari') { S.f.cari = t.value; const s = $('#senaraiSemua'); if (s) s.innerHTML = htmlSenaraiSemua(); }
  else if (t.dataset.t !== undefined && S.tet) { S.tet[t.dataset.t] = t.value; S.tet.ubah = true; }
  else if (t.dataset.imp !== undefined && S.imp) {
    S.imp.teks = t.value; clearTimeout(impT);
    impT = setTimeout(() => { bacaImport(); const pos = t.selectionStart; lukis(); const n = $('[data-imp]'); if (n) { n.focus(); try { n.setSelectionRange(pos, pos); } catch (x) {} } }, 400);
  }
  else if (t.hasAttribute('data-picCari') || t.hasAttribute('data-piccari')) { if (S.d.guru.some(g => g.n.toLowerCase() === t.value.trim().toLowerCase())) tambahPic(t); }
}
async function tukar(e) {
  const t = e.target;
  if (t.dataset.ogambar !== undefined && S.opr) { tambahGambar(t); return; }
  if (t.dataset.surat !== undefined) { muatSurat(t); return; }
  if (t.dataset.openyemak !== undefined && S.opr) { oprTaip(t); return; }
  if (t.dataset.awminta !== undefined && S.opr && S.opr.aw) { S.opr.aw.minta = t.checked; S.opr.ubah = true; lukisAwam(); const c = $('[data-awminta]'); if (c) c.focus(); return; }
  if (t.dataset.pilih === 'tahun') {
    const v = t.value; $('#view').innerHTML = muatHtml('Memuatkan aktiviti ' + v + '...');
    try { const j = await panggil('mula', { tahun: v }); S.lihat = ''; segar(j); } catch (er) { toast(er.message, 'no'); lukis(); }
  }
  else if (t.dataset.f && t.dataset.f !== 'cari') { S.f[t.dataset.f] = t.value; const s = $('#senaraiSemua'); if (s) s.innerHTML = htmlSenaraiSemua(); }
  else if (t.dataset.b === 'mula' && S.borang) { const m = $('[data-b=tamat]'); if (m) m.min = t.value; }
  else if (t.hasAttribute('data-picCari') || t.hasAttribute('data-piccari')) tambahPic(t);
}

/* ---------- Penjana OPR ---------- */
const OPR_MEDAN = [['objektif', 'Objektif', true], ['ringkasan', 'Ringkasan aktiviti', false], ['kekuatan', 'Kekuatan', true], ['kelemahan', 'Kelemahan', true], ['cadangan', 'Cadangan penambahbaikan', true]];
const CONTOH = {
  objektif: ['Meningkatkan minat murid terhadap mata pelajaran melalui aktiviti yang menyeronokkan.', 'Memberi pendedahan kepada murid tentang teknik menjawab soalan peperiksaan.', 'Memupuk semangat kerja berpasukan dan kepimpinan dalam kalangan murid.', 'Mengukuhkan hubungan antara guru, murid dan ibu bapa.'],
  ringkasan: ['Program ini telah dijalankan dengan jayanya dan disertai oleh murid yang disasarkan.', 'Aktiviti dimulakan dengan taklimat ringkas, diikuti sesi aktiviti berkumpulan dan diakhiri dengan rumusan.', 'Murid memberikan kerjasama yang baik sepanjang program berlangsung.'],
  kekuatan: ['Murid menunjukkan minat dan penglibatan yang aktif.', 'Kerjasama yang baik antara guru dan AJK pelaksana.', 'Aktiviti berjalan mengikut jadual yang dirancang.', 'Bahan dan peralatan mencukupi.'],
  kelemahan: ['Masa pelaksanaan agak terhad.', 'Sebilangan murid lewat hadir ke lokasi aktiviti.', 'Peralatan yang disediakan kurang mencukupi.'],
  cadangan: ['Masa pelaksanaan program dipanjangkan pada masa akan datang.', 'Taklimat kepada murid diadakan lebih awal.', 'Program ini dijadikan aktiviti tahunan.', 'Bilangan fasilitator ditambah.']
};
const GEMINI_URL = 'https://gemini.google.com/app';
const teksBr = t => esc(t || '').replace(/\n/g, '<br>');

async function bukaOpr(id, mode) {
  S.opr = { id, mode, muat: true, ubah: false, nota: '', tampal: '', langkah: 1, gambarSibuk: 0 };
  setHash(); lukis(); window.scrollTo(0, 0);
  try {
    const j = await panggil('oprBaca', { id });
    if (!S.opr || S.opr.id !== id) return;
    const o = j.oprBaca;
    S.bantuKunci = j.bantuKunci;
    Object.assign(S.opr, { muat: false, a: o.aktiviti, ada: o.ada, f: { objektif: o.opr.objektif, ringkasan: o.opr.ringkasan, peserta: o.opr.peserta, kekuatan: o.opr.kekuatan, kelemahan: o.opr.kelemahan, cadangan: o.opr.cadangan },
      olehNama: o.opr.olehNama || '', dikemas: o.opr.dikemas || '', penyemak: o.opr.penyemak || '', penyemakNama: o.opr.penyemakNama || '', gambar: o.opr.gambar.filter(g => g.data),
      aw: { minta: !!o.opr.awam, gambar: (o.opr.awamGambar || []).slice(), kapsyen: o.opr.awamKapsyen || '' }, papar: !!o.opr.papar, awamAda: o.opr.awam !== undefined });
    if (mode === 'borang' && !(o.aktiviti.boleh && (o.aktiviti.status !== 'disemak' || (S.d && S.d.saya.urus)))) S.opr.mode = 'lihat';
    lukis();
  } catch (e) {
    toast(e.message, 'no');
    S.opr = null; setHash(); lukis();
  }
}
function tutupOpr() {
  if (S.opr && S.opr.ubah && !confirm('Perubahan OPR belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  const id = S.opr && S.opr.id;
  S.opr = null; S.lihat = id && cariAk(id) ? id : ''; setHash(); lukis(); window.scrollTo(0, 0);
}
function htmlOpr() {
  const O = S.opr;
  if (O.muat) return muatHtml('Memuatkan OPR...');
  return O.mode === 'borang' ? htmlOprBorang() : htmlOprLihat();
}
const TEMA_OPR = [['biru', 'Biru', '#21409a'], ['maroon', 'Maroon', '#9f0e45'], ['hijau', 'Hijau', '#0f7a45'], ['ungu', 'Ungu', '#6b2fb3'], ['jingga', 'Jingga', '#d4541c']];
const temaOpr = () => { let t = ''; try { t = localStorage.getItem('opr-tema') || ''; } catch (e) {} return TEMA_OPR.some(x => x[0] === t) ? t : 'biru'; };
const IKON = {
  tarikh: '<path d="M7 3v3M17 3v3M4 9h16M5 5h14a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1z"/>',
  masa: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  tempat: '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>',
  anjuran: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6M3 20h18"/>',
  sasaran: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1"/>',
  peserta: '<circle cx="9" cy="8" r="3.2"/><path d="M3 19c.6-3.3 3-5 6-5s5.4 1.7 6 5M16 5.2a3 3 0 0 1 0 5.6M18 14c1.6.6 2.7 2.4 3 5"/>',
  objektif: '<path d="M5 21V4M5 4h11l-2 4 2 4H5"/>',
  ringkasan: '<path d="M7 3h7l5 5v12a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1zM14 3v5h5M9 13h7M9 17h7"/>',
  kekuatan: '<path d="M7 11v9H4v-9zM7 11l4-8c1.5 0 2.5 1 2.5 2.5V9h5a2 2 0 0 1 2 2.3l-1.2 7A2 2 0 0 1 17.3 20H7"/>',
  kelemahan: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5M12 17.2v.3"/>',
  cadangan: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.4 1.1 2.2h5c0-.8.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>'
};
const ikon = k => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IKON[k]}</svg>`;
/** Teks berbaris: baris bernombor atau bertitik menjadi senarai dengan inden tergantung. */
function teksOpr(t) {
  t = String(t || '').trim();
  if (!t) return '<p class="od-k">-</p>';
  return t.split(/\n+/).map(l => l.trim()).filter(Boolean).map(l => {
    const m = l.match(/^(\d{1,2}[.)]|[•\-–*])\s+(.*)$/);
    return m ? `<div class="li"><span>${/\d/.test(m[1]) ? esc(m[1].replace(')', '.')) : '•'}</span><p>${esc(m[2])}</p></div>` : `<p>${esc(l)}</p>`;
  }).join('');
}
const BULAN_P = ['JAN', 'FEB', 'MAC', 'APR', 'MEI', 'JUN', 'JUL', 'OGO', 'SEP', 'OKT', 'NOV', 'DIS'];
/** Laporan Satu Muka gaya poster, saiz tetap A4 (794 x 1123 piksel). */
function htmlDocOpr() {
  const O = S.opr, a = O.a, f = O.f, g = O.gambar.slice(0, 4);
  const semak = O.penyemakNama || (a.status === 'disemak' ? a.semakOleh || '' : '');
  const hb = a.mula ? `<div class="od-hb"><b>${Number(a.mula.slice(8, 10))}</b><span>${BULAN_P[Number(a.mula.slice(5, 7)) - 1] || ''} ${a.mula.slice(0, 4)}</span></div>` : '';
  const info = [['tarikh', 'Tarikh', julat(a.mula, a.tamat)], ['masa', 'Masa', a.masa], ['tempat', 'Tempat', a.tempat], ['anjuran', 'Anjuran', a.unit], ['sasaran', 'Sasaran', a.sasaran], ['peserta', 'Peserta', f.peserta]];
  const kad = (k, l, c) => `<div class="od-kad ${c}"><div class="od-kh">${ikon(k)}<span>${l}</span></div><div class="od-kb">${teksOpr(f[k])}</div></div>`;
  return `<div class="oprDoc tema-${temaOpr()}" lang="ms">
    <div class="od-band"><i class="b1"></i><i class="b2"></i>
      <img class="od-logo" src="${LOGO}" alt="" crossorigin="anonymous">
      <div class="od-bt"><span class="od-sk">${SEKOLAH}</span><span class="od-lbl">Laporan Satu Muka &middot; One Page Report</span></div>${hb}</div>
    <div class="od-tw"><h1 class="od-t">${esc(a.nama)}</h1><i class="od-garis"></i></div>
    <div class="od-info">${info.map(([k, l, v]) => `<div>${ikon(k)}<span><small>${l}</small><b>${esc(v || '-')}</b></span></div>`).join('')}</div>
    <div class="od-2">
      <div class="od-sek"><div class="od-sh">${ikon('objektif')}<span>Objektif</span></div><div class="od-sb">${teksOpr(f.objektif)}</div></div>
      <div class="od-sek"><div class="od-sh">${ikon('ringkasan')}<span>Ringkasan aktiviti</span></div><div class="od-sb">${teksOpr(f.ringkasan)}</div></div>
    </div>
    ${g.length ? `<div class="od-g n${g.length}">${g.map(x => `<div class="gi" style="background-image:url('${x.data}')"></div>`).join('')}</div>` : ''}
    <div class="od-3${g.length ? '' : ' isi'}">${kad('kekuatan', 'Kekuatan', 'hj')}${kad('kelemahan', 'Kelemahan', 'kn')}${kad('cadangan', 'Cadangan penambahbaikan', 'bi')}</div>
    <div class="od-f">
      <div><small>Disediakan oleh</small><i></i><b>${esc(a.picNama.join(', '))}</b></div>
      <div><small>Disemak oleh</small><i></i><b>${esc(semak) || '&nbsp;'}</b></div>
    </div>
    <div class="od-kaki"><span>${SEKOLAH}</span><span>Portal SMK Lajau</span></div>
  </div>`;
}
/** Kecilkan saiz tulisan sehingga laporan muat satu muka A4. */
function muatSatuMuka(doc) {
  if (!doc) return;
  let s = 1; doc.style.setProperty('--s', s);
  for (let i = 0; i < 12 && doc.scrollHeight > doc.clientHeight + 1; i++) { s = Math.round((s - 0.04) * 100) / 100; doc.style.setProperty('--s', s); }
  doc.classList.toggle('padat', s < 0.86);
  const g = doc.querySelector('.od-g');
  if (g) g.classList.toggle('kotak', (g.classList.contains('n4') && g.clientHeight > 330) || (g.classList.contains('n3') && g.clientHeight > 300));
  return doc.scrollHeight <= doc.clientHeight + 1;
}
/** Paparan skrin: laporan A4 dikecilkan mengikut lebar skrin. */
function skalaOpr() {
  const L = $('.od-luar'), d = L && L.querySelector('.oprDoc'); if (!d) return;
  d.style.transform = ''; const muat = muatSatuMuka(d), m = $('#oLebih'); if (m) m.hidden = muat;
  const k = Math.min(1, (L.clientWidth || 794) / 794);
  d.style.transform = 'scale(' + k + ')'; L.style.height = Math.ceil(1123 * k) + 'px';
}
window.addEventListener('resize', () => { if (S.opr && S.opr.mode === 'lihat') skalaOpr(); });
function htmlOprLihat() {
  const O = S.opr, a = O.a, t = temaOpr();
  const bolehUbah = a.boleh && !a.batal && (a.status !== 'disemak' || (S.d && S.d.saya.urus));
  let h = `<div class="alat"><button class="btn s" type="button" data-x="${O.pratonton ? 'kembaliBorang' : 'tutupOpr'}">&lsaquo; ${O.pratonton ? 'Kembali ke borang' : 'Kembali'}</button><span class="sp"></span>
    ${!O.pratonton && bolehUbah ? '<button class="btn s" type="button" data-x="ubahOpr">Ubah OPR</button>' : ''}
    <button class="btn s b" type="button" data-x="pdfOpr">Muat turun PDF</button></div>
    <div class="tema-p"><span>Warna</span>${TEMA_OPR.map(([k, l, c]) => `<button type="button" data-x="temaOpr" data-k="${k}" class="${k === t ? 'on' : ''}" style="background:${c}" title="${l}" aria-label="Warna ${l}"></button>`).join('')}</div>`;
  if (O.pratonton) h += `<div class="msg amb">Pratonton${O.ubah ? '. Perubahan belum disimpan.' : ''}</div>`;
  else if (!O.ada) h += `<div class="msg amb">OPR bagi aktiviti ini belum diisi dalam portal.</div>`;
  else if (a.status !== 'dihantar' && a.status !== 'disemak' && a.status !== 'dikembalikan') h += `<div class="msg amb">Draf OPR. Belum dihantar untuk semakan.</div>`;
  h += htmlAwamLihat();
  return h + `<div class="msg amb" id="oLebih" hidden>Teks terlalu panjang untuk satu muka. Ringkaskan sedikit ringkasan atau senarai supaya semua teks kelihatan.</div><div class="od-luar">${htmlDocOpr()}</div>`;
}
/** PDF satu muka A4: laporan poster dirakam terus tanpa pengepala tambahan. */
async function pdfOpr(btn) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), O = S.opr;
  try {
    await sediaPdf();
    root.innerHTML = htmlDocOpr(); root.style.width = '794px'; root.classList.add('on', 'opr');
    await Promise.all([...root.querySelectorAll('img')].filter(im => !/^data:/.test(im.getAttribute('src') || '')).map(im => new Promise(res => {
      const t = setTimeout(() => { im.remove(); res(); }, 4000);
      const x = new Image(); x.crossOrigin = 'anonymous';
      x.onload = () => { try { const c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); im.src = c.toDataURL('image/png'); } catch (e) { im.remove(); } clearTimeout(t); res(); };
      x.onerror = () => { im.remove(); clearTimeout(t); res(); };
      x.src = im.getAttribute('src');
    })));
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    const doc = root.querySelector('.oprDoc'); muatSatuMuka(doc);
    doc.querySelectorAll('svg').forEach(sv => { const c = getComputedStyle(sv), r = sv.getBoundingClientRect(); sv.setAttribute('stroke', c.color); sv.setAttribute('width', Math.round(r.width)); sv.setAttribute('height', Math.round(r.height)); });
    await new Promise(r => setTimeout(r, 80));
    const cv = await window.html2canvas(doc, { scale: 2.5, width: 794, height: 1123, windowWidth: 794, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 });
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait', compress: true });
    pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
    cv.width = cv.height = 0;
    const nama = ('OPR_' + O.a.nama + '_' + O.a.mula).replace(/[^\w\-]+/g, '_') + '.pdf';
    pdf.save(nama);
    toast('PDF dimuat turun: ' + nama);
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.classList.remove('on', 'opr'); root.innerHTML = ''; root.style.width = ''; pdfSibuk = false; sibuk(btn, false); }
}
function htmlOprBorang() {
  const O = S.opr, a = O.a, f = O.f;
  const bolehHantar = a.mula <= S.d.hari;
  const dahHantar = a.oprPortal && ['dihantar', 'disemak', 'dikembalikan'].indexOf(a.status) >= 0;
  let h = `<div class="alat"><button class="btn s" type="button" data-x="tutupOpr">&lsaquo; Kembali</button></div>
    <div class="kepala"><div><h2>OPR: ${esc(a.nama)}</h2><p class="sub">${esc(julat(a.mula, a.tamat))}${a.tempat ? ' · ' + esc(a.tempat) : ''}${a.unit ? ' · ' + esc(a.unit) : ''}</p></div>${pillSt(a)}</div>`;
  if (a.status === 'dikembalikan' && a.semakNota) h += `<div class="nota-k no"><b>Dikembalikan oleh ${esc(a.semakOleh || '')}</b><br>${esc(a.semakNota)}</div>`;
  h += `<div class="kad bantu-k"><h3>Bantu tulis dengan Gemini</h3>
    <p class="tolong">Tulis nota ringkas tentang aktiviti. Portal menyediakan arahan untuk Gemini akaun DELIMa anda (percuma). Pastikan Gemini dibuka dengan akaun DELIMa.</p>
    <textarea data-onota maxlength="2000" placeholder="Contoh: kem 2 hari untuk 40 murid T5, latihan kertas 2, murid seronok, masa sesi petang singkat, cadang buat 3 hari tahun depan.">${esc(O.nota)}</textarea>
    <p class="tolong" style="margin:6px 0 10px">Jangan tulis nombor kad pengenalan atau maklumat peribadi murid.</p>
    <div class="alat" style="margin:0"><button class="btn b" type="button" data-x="salinGemini">Salin arahan dan buka Gemini</button>
    ${S.bantuKunci ? '<button class="btn" type="button" data-x="tulisTerus">Tulis terus</button>' : ''}</div>`;
  if (O.langkah === 2) h += `<div class="tampal-k"><label class="f">Tampal jawapan Gemini di sini</label>
    <textarea data-otampal placeholder="Salin seluruh jawapan Gemini, kemudian tampal di sini.">${esc(O.tampal)}</textarea>
    <div class="alat" style="margin:8px 0 0"><button class="btn b" type="button" data-x="isiGemini">Isi borang dari jawapan</button></div></div>`;
  h += `<details class="arahan-d"><summary>Lihat arahan untuk Gemini</summary><textarea readonly data-oarahan>${esc(arahanOpr())}</textarea></details></div>`;
  h += `<div class="kad"><div class="borang-p">
    <div><label class="f" for="o_penyemak">Disemak oleh</label><select id="o_penyemak" data-openyemak><option value="">Pilih guru penyemak</option>${(S.d.guru || []).slice().sort((x, y) => x.n.localeCompare(y.n)).map(g => `<option value="${esc(g.e)}"${g.e === O.penyemak ? ' selected' : ''}>${esc(g.n)}</option>`).join('')}</select></div>
    <div class="penuh"><label class="f" for="o_peserta">Bilangan peserta</label><input id="o_peserta" data-o="peserta" maxlength="120" value="${esc(f.peserta)}" placeholder="Contoh: 40 murid Tingkatan 5 dan 4 guru"></div>
    ${OPR_MEDAN.map(([k, l]) => `<div class="penuh"><label class="f" for="o_${k}">${l}</label>
      <textarea id="o_${k}" data-o="${k}" maxlength="${k === 'ringkasan' ? 2000 : 1200}"${k === 'ringkasan' ? ' style="min-height:120px"' : ''}>${esc(f[k])}</textarea>
      <details class="contoh"><summary>Contoh ayat</summary><div>${CONTOH[k].map((c, i) => `<button type="button" data-x="contoh" data-k="${k}" data-i="${i}">${esc(c)}</button>`).join('')}</div></details></div>`).join('')}
  </div></div>`;
  h += `<div class="kad"><h3>Gambar (hingga 4)</h3><p class="tolong">Gambar dikecilkan dan disimpan terus. Hanya guru yang log masuk portal boleh melihatnya, kecuali gambar yang anda pilih untuk laman awam di bawah.</p><div id="oGal">${htmlGaleri()}</div></div>`;
  if (O.awamAda) h += `<div class="kad aw-k" id="oAw">${htmlAwamBorang()}</div>`;
  h += `<div class="alat"><button class="btn" type="button" data-x="simpanOpr">Simpan draf</button><button class="btn" type="button" data-x="pratonton">Pratonton</button>
    <button class="btn b" type="button" data-x="hantarOprPortal"${bolehHantar ? '' : ' disabled'}>${dahHantar ? (a.status === 'dikembalikan' ? 'Simpan dan hantar semula' : 'Simpan perubahan') : 'Hantar OPR'}</button></div>`;
  if (!bolehHantar) h += `<p class="tolong">OPR boleh dihantar selepas aktiviti bermula pada ${esc(tkh(a.mula))}. Simpan draf dahulu.</p>`;
  return h;
}
function htmlGaleri() {
  const O = S.opr;
  return `<div class="galeri">${O.gambar.map(g => `<div class="gm"><img src="${g.data}" alt=""><button type="button" data-x="buangGambar" data-f="${esc(g.id)}" aria-label="Buang gambar">&times;</button></div>`).join('')}
    ${O.gambarSibuk ? `<div class="gm sibuk-g"><span class="spin"></span></div>` : ''}</div>
    ${O.gambar.length + O.gambarSibuk < 4 ? `<label class="btn s" style="margin-top:10px">Tambah gambar<input type="file" accept="image/*" multiple data-ogambar hidden></label>` : ''}`;
}
/* ---------- Laman awam: permintaan guru dalam borang OPR ---------- */
const AW_MAKS = 3, AW_KAPSYEN = 300;
function htmlAwamBorang() {
  const O = S.opr, w = O.aw;
  w.gambar = w.gambar.filter(id => O.gambar.some(g => g.id === id));
  let h = `<h3>Laman awam (pilihan)</h3>
    <label class="ckL"><input type="checkbox" data-awminta${w.minta ? ' checked' : ''}> Papar aktiviti ini dalam Aktiviti terkini di laman utama sekolah</label>`;
  if (O.papar) h += `<p class="aw-st">Sedang dipaparkan di laman utama sekolah.${w.minta ? '' : ' Simpan tanpa tanda ini untuk menyoroknya.'}</p>`;
  if (!w.minta) return h + `<p class="tolong" style="margin:8px 0 0">PK akan menyemak sebelum aktiviti dipaparkan. Orang ramai hanya melihat nama aktiviti, tarikh, unit, kapsyen dan gambar yang anda pilih.</p>`;
  h += `<p class="tolong" style="margin:10px 0 6px">Tekan gambar untuk dipilih, paling banyak ${AW_MAKS}. Gambar pertama menjadi gambar utama.</p>`;
  h += O.gambar.length ? `<div class="aw-g">${O.gambar.map(gm => { const n = w.gambar.indexOf(gm.id);
      return `<button type="button" class="aw-p${n >= 0 ? ' on' : ''}" data-x="awGambar" data-f="${esc(gm.id)}" aria-pressed="${n >= 0}" aria-label="${n >= 0 ? 'Gambar dipilih, nombor ' + (n + 1) : 'Pilih gambar ini'}"><img src="${gm.data}" alt="">${n >= 0 ? `<b>${n + 1}</b>` : ''}</button>`; }).join('')}</div>`
    : `<p class="msg amb" style="margin:0">Tambah gambar aktiviti di atas dahulu.</p>`;
  h += `<label class="f" for="o_awk" style="margin-top:12px">Kapsyen untuk orang ramai</label>
    <textarea id="o_awk" data-awkap maxlength="${AW_KAPSYEN}" placeholder="Contoh: Murid Tingkatan 4 bertanding dalam acara balapan pada Hari Sukan Tahunan.">${esc(w.kapsyen)}</textarea>
    <p class="tolong" style="margin:6px 0 0"><span id="awBil">${w.kapsyen.length}</span>/${AW_KAPSYEN} aksara. Jangan tulis nama murid atau maklumat peribadi.</p>
    <p class="laNota">Dapatkan kebenaran pengetua atau jurugambar sebelum memaparkan gambar murid kepada umum.</p>`;
  return h;
}
function lukisAwam() { const el = $('#oAw'); if (el) el.innerHTML = htmlAwamBorang(); }
/** Ralat permintaan awam sebelum menyimpan, atau '' jika lengkap. */
function semakAwam() {
  const w = S.opr && S.opr.aw;
  if (!w || !w.minta) return '';
  if (!w.gambar.length) return 'Pilih sekurang-kurangnya satu gambar untuk laman awam, atau buang tanda Papar di laman awam.';
  if (!w.kapsyen.trim()) return 'Tulis kapsyen ringkas untuk laman awam.';
  return '';
}
function htmlAwamLihat() {
  const O = S.opr, w = O.aw;
  if (!O.awamAda || !w.minta || !O.a.boleh) return '';
  const pilih = w.gambar.map(id => O.gambar.find(g => g.id === id)).filter(Boolean);
  return `<div class="kad aw-k"><h3>Untuk laman awam${O.papar ? ' <span class="pill ok">Dipaparkan</span>' : ''}</h3>
    <p style="margin:0 0 10px">${esc(w.kapsyen)}</p>
    <div class="aw-g">${pilih.map((gm, i) => `<span class="aw-p on"><img src="${gm.data}" alt=""><b>${i + 1}</b></span>`).join('')}</div>
    ${O.papar ? '' : '<p class="tolong" style="margin:8px 0 0">Belum dipaparkan. PK memaparkannya semasa menerima OPR.</p>'}</div>`;
}
function arahanOpr() {
  const O = S.opr, a = O.a, t = a.tamat && a.tamat !== a.mula ? a.mula + ' hingga ' + a.tamat : a.mula;
  return ['Anda membantu seorang guru sekolah menengah di Malaysia menulis Laporan Satu Muka (OPR) dalam Bahasa Melayu baku yang ringkas dan formal.',
    'Gunakan hanya maklumat di bawah. Jangan reka nama, angka atau peristiwa yang tidak disebut. Jika sesuatu tidak disebut, tulis secara umum.', '',
    'Butiran aktiviti:', '- Nama aktiviti: ' + (a.nama || ''), '- Tarikh: ' + t + (a.masa ? ', ' + a.masa : ''), '- Tempat: ' + (a.tempat || '-'),
    '- Anjuran: ' + (a.unit || '-'), '- Sasaran: ' + (a.sasaran || '-'), '- Bilangan peserta: ' + (O.f.peserta || '-'), '',
    'Nota guru:', O.nota.trim() || '(tiada nota)', '',
    'Tulis tepat lima bahagian dengan tajuk berikut, dalam susunan ini, tanpa pendahuluan atau penutup:',
    'OBJEKTIF:', '(2 hingga 3 objektif bernombor, setiap satu satu baris)', 'RINGKASAN AKTIVITI:', '(satu perenggan 60 hingga 100 patah perkataan)',
    'KEKUATAN:', '(2 hingga 3 perkara bernombor)', 'KELEMAHAN:', '(1 hingga 2 perkara bernombor)', 'CADANGAN PENAMBAHBAIKAN:', '(1 hingga 2 perkara bernombor)',
    'Jangan guna jadual, emoji atau huruf tebal.'].join('\n');
}
function pecahJawapan(t) {
  const T = { 'OBJEKTIF': 'objektif', 'RINGKASAN AKTIVITI': 'ringkasan', 'RINGKASAN': 'ringkasan', 'KEKUATAN': 'kekuatan', 'KELEMAHAN': 'kelemahan', 'CADANGAN PENAMBAHBAIKAN': 'cadangan', 'CADANGAN': 'cadangan' };
  const out = {}; let kini = null;
  String(t || '').replace(/\r/g, '').split('\n').forEach(l => {
    const bersih = l.replace(/[*_#]/g, '').trim();
    const m = bersih.match(/^(OBJEKTIF|RINGKASAN AKTIVITI|RINGKASAN|KEKUATAN|KELEMAHAN|CADANGAN PENAMBAHBAIKAN|CADANGAN)\s*:?\s*(.*)$/i);
    if (m && T[m[1].toUpperCase()]) { kini = T[m[1].toUpperCase()]; out[kini] = m[2] ? [m[2]] : []; return; }
    if (kini) out[kini].push(bersih.replace(/^[-•]\s+/, '• '));
  });
  Object.keys(out).forEach(k => { out[k] = out[k].join('\n').replace(/\n{3,}/g, '\n\n').trim(); });
  return out;
}
function isiBorangDari(x) {
  const O = S.opr, ada = OPR_MEDAN.some(([k]) => (O.f[k] || '').trim());
  if (ada && !confirm('Gantikan teks yang sudah ada dalam borang dengan jawapan Gemini?')) return false;
  OPR_MEDAN.forEach(([k]) => { if (x[k]) O.f[k] = x[k].slice(0, k === 'ringkasan' ? 2000 : 1200); });
  O.ubah = true; return true;
}
function kecilkan(file) {
  return new Promise((res, rej) => {
    const u = URL.createObjectURL(file), im = new Image();
    im.onload = () => {
      const M = 1280, k = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u);
      res(c.toDataURL('image/jpeg', 0.8));
    };
    im.onerror = () => { URL.revokeObjectURL(u); rej(new Error('Fail ' + file.name + ' bukan gambar yang boleh dibaca.')); };
    im.src = u;
  });
}
async function tambahGambar(inp) {
  const O = S.opr, fail = [...(inp.files || [])].slice(0, Math.max(0, 4 - O.gambar.length - O.gambarSibuk));
  inp.value = '';
  if (!fail.length) { toast('Paling banyak 4 gambar.', 'no'); return; }
  O.gambarSibuk += fail.length; $('#oGal').innerHTML = htmlGaleri();
  for (const f of fail) {
    try {
      const data = await kecilkan(f);
      const j = await panggil('gambar', { id: O.id, data });
      if (S.opr !== O) return;
      O.gambar.push(j.gambar);
    } catch (e) { toast(e.message, 'no'); }
    O.gambarSibuk--; const g = $('#oGal'); if (g) g.innerHTML = htmlGaleri(); lukisAwam();
  }
}
function tambahContoh(k, i) {
  const O = S.opr, el = $('[data-o="' + k + '"]'), ayat = CONTOH[k][i];
  let v = (O.f[k] || '').replace(/\s+$/, '');
  if (k === 'ringkasan') v = v ? v + ' ' + ayat : ayat;
  else { const n = v ? v.split('\n').filter(l => /^\d+\./.test(l.trim())).length : 0; v = (v ? v + '\n' : '') + (n || !v ? (n + 1) + '. ' : '') + ayat; }
  O.f[k] = v; O.ubah = true; if (el) el.value = v;
}
async function simpanOpr(btn, hantar) {
  const O = S.opr, f = O.f;
  if (hantar && (!f.objektif.trim() || !f.ringkasan.trim())) { toast('Isi sekurang-kurangnya objektif dan ringkasan aktiviti.', 'no'); return; }
  if (O.gambarSibuk) { toast('Tunggu gambar selesai dimuat naik.', 'no'); return; }
  const ra = semakAwam();
  if (ra) { toast(ra, 'no'); const k = $('#oAw'); if (k) k.scrollIntoView({ block: 'center' }); return; }
  sibuk(btn, true);
  try {
    const d = { id: O.id, hantar: !!hantar, opr: f, penyemak: O.penyemak };
    if (O.awamAda) d.awam = { minta: O.aw.minta, gambar: O.aw.gambar, kapsyen: O.aw.kapsyen };
    const j = await panggil('oprSimpan', d);
    O.ubah = false;
    if (hantar) { S.opr = null; S.lihat = O.id; terima(j); setHash(); lukis(); window.scrollTo(0, 0); toast('OPR dihantar untuk semakan'); }
    else { terima(j); O.ada = true; const x = cariAk(O.id); if (x) { O.a = Object.assign(O.a, { status: x.status, oprPortal: x.oprPortal, oprDraf: true }); if (x.papar !== undefined) O.papar = x.papar; } lukisAwam(); sibuk(btn, false); toast('Draf OPR disimpan'); }
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}
function oprKlik(x, b) {
  const O = S.opr;
  if (x === 'janaOpr' && S.lihat) { bukaOpr(S.lihat, 'borang'); return true; }
  if (x === 'lihatOpr' && S.lihat) { bukaOpr(S.lihat, 'lihat'); return true; }
  if (!O) return false;
  if (x === 'tutupOpr') tutupOpr();
  else if (x === 'ubahOpr') { O.mode = 'borang'; O.pratonton = false; setHash(); lukis(); window.scrollTo(0, 0); }
  else if (x === 'pratonton') { O.mode = 'lihat'; O.pratonton = true; lukis(); window.scrollTo(0, 0); }
  else if (x === 'kembaliBorang') { O.mode = 'borang'; O.pratonton = false; lukis(); window.scrollTo(0, 0); }
  else if (x === 'contoh') tambahContoh(b.dataset.k, Number(b.dataset.i));
  else if (x === 'awGambar' && O.aw) {
    const id = b.dataset.f, L = O.aw.gambar, n = L.indexOf(id);
    if (n >= 0) L.splice(n, 1);
    else if (L.length >= AW_MAKS) { toast('Paling banyak ' + AW_MAKS + ' gambar untuk laman awam.', 'no'); return true; }
    else L.push(id);
    O.ubah = true; lukisAwam();
    const nb = $('[data-x="awGambar"][data-f="' + id + '"]'); if (nb) nb.focus();
  }
  else if (x === 'buangGambar') {
    if (!confirm('Buang gambar ini?')) return true;
    sibuk(b, true);
    panggil('gambarBuang', { id: O.id, fail: b.dataset.f }).then(() => { O.gambar = O.gambar.filter(g => g.id !== b.dataset.f); if (O.aw) O.aw.gambar = O.aw.gambar.filter(id => id !== b.dataset.f); $('#oGal').innerHTML = htmlGaleri(); lukisAwam(); })
      .catch(e => { toast(e.message, 'no'); sibuk(b, false); });
  }
  else if (x === 'salinGemini') {
    const t = arahanOpr(), d = $('[data-oarahan]'); if (d) d.value = t;
    const buka = () => { O.langkah = 2; lukis(); const p = $('[data-otampal]'); if (p) p.scrollIntoView({ block: 'center' }); window.open(GEMINI_URL, '_blank', 'noopener'); };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(t).then(() => { toast('Arahan disalin. Tampal dalam Gemini.'); buka(); }, () => { toast('Salin arahan di bawah secara manual.', 'no'); O.langkah = 2; lukis(); const det = $('.arahan-d'); if (det) det.open = true; });
    else { toast('Salin arahan di bawah secara manual.', 'no'); O.langkah = 2; lukis(); const det = $('.arahan-d'); if (det) det.open = true; }
  }
  else if (x === 'isiGemini') {
    const r = pecahJawapan(O.tampal);
    if (!r.objektif && !r.ringkasan) { toast('Jawapan tidak dapat dibaca. Pastikan tajuk OBJEKTIF dan RINGKASAN AKTIVITI ada.', 'no'); return true; }
    if (isiBorangDari(r)) { O.tampal = ''; O.langkah = 1; lukis(); toast('Borang diisi. Semak dan ubah jika perlu.'); }
  }
  else if (x === 'tulisTerus') {
    sibuk(b, true);
    panggil('bantu', { id: O.id, nota: O.nota, peserta: O.f.peserta }).then(j => { if (isiBorangDari(j.bantu)) { lukis(); toast('Borang diisi. Semak dan ubah jika perlu.'); } else sibuk(b, false); })
      .catch(e => { toast(e.message, 'no'); sibuk(b, false); });
  }
  else if (x === 'simpanOpr') simpanOpr(b, false);
  else if (x === 'hantarOprPortal') simpanOpr(b, true);
  else if (x === 'pdfOpr') pdfOpr(b);
  else if (x === 'temaOpr') { try { localStorage.setItem('opr-tema', b.dataset.k); } catch (e) {} lukis(); }
  else return false;
  return true;
}
function oprTaip(t) {
  const O = S.opr;
  if (t.dataset.o !== undefined) { O.f[t.dataset.o] = t.value; O.ubah = true; return true; }
  if (t.dataset.onota !== undefined) { O.nota = t.value; const d = $('[data-oarahan]'); if (d) d.value = arahanOpr(); return true; }
  if (t.dataset.otampal !== undefined) { O.tampal = t.value; return true; }
  if (t.dataset.awkap !== undefined && O.aw) { O.aw.kapsyen = t.value; O.ubah = true; const c = $('#awBil'); if (c) c.textContent = t.value.length; return true; }
  if (t.dataset.openyemak !== undefined) { O.penyemak = t.value; const g = (S.d.guru || []).find(x => x.e === t.value); O.penyemakNama = g ? g.n : ''; O.ubah = true; return true; }
  return false;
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
    await Promise.all([...root.querySelectorAll('img')].filter(im => !/^data:/.test(im.getAttribute('src') || '')).map(im => new Promise(res => {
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
