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
const LOGO = 'https://i.imgur.com/6RGFP81.png';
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
async function panggil(aksi, data) {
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
    terima(await panggil('mula'));
    const h = location.hash;
    const t = (h.match(/t=(\w+)/) || [])[1], a = (h.match(/a=(\w+)/) || [])[1], s = (h.match(/s=(\w+)/) || [])[1];
    if (t && TABS.indexOf(t) >= 0 && (urus() || TABS.indexOf(t) < 2)) S.tab = t;
    if (s && ST[s]) { S.tab = 'semua'; S.f.status = s; }
    if (a && cariAk(a)) S.lihat = a;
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
function adaUbah() { return !!(S.borang && S.borang.ubah) || !!(S.tet && S.tet.ubah) || !!(S.imp && S.imp.teks.trim() && !S.imp.siap); }
function tandaTab() { $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab)); }
function setHash() {
  try { history.replaceState(null, '', S.lihat ? '#a=' + S.lihat : '#t=' + S.tab); } catch (x) {}
}
function pergiTab(t) {
  if (t === S.tab && !S.borang && !S.lihat && !S.imp) return;
  if (adaUbah() && !confirm('Perubahan belum disimpan. Tinggalkan tanpa menyimpan?')) return;
  S.borang = null; S.lihat = ''; S.imp = null; S.tet = null; S.semakBuka = false; S.tab = t;
  setHash(); tandaTab(); lukis(); window.scrollTo(0, 0);
}
function lukis() {
  const v = $('#view');
  if (S.borang) v.innerHTML = htmlBorang();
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
  h += `<div class="kad opr-k"><h3>OPR</h3>`;
  const ket = ketAkhir(a);
  if (ket) h += `<p class="tolong">${esc(ket)}.</p>`;
  if (a.opr) h += `<p><a class="pautan-o" href="${esc(a.opr)}" target="_blank" rel="noopener noreferrer">Buka OPR</a>${a.oprOleh ? ` <span class="tolong">dihantar oleh ${esc(a.oprOleh)}${a.oprPada ? ', ' + esc(tkh(a.oprPada)) : ''}</span>` : ''}</p>`;
  else if (!a.boleh) h += `<p class="tolong">OPR belum dihantar.</p>`;
  if (a.semakNota || (a.status === 'disemak' && a.semakOleh)) {
    h += `<div class="nota-k ${a.status === 'dikembalikan' ? 'no' : 'ok'}"><b>${a.status === 'dikembalikan' ? 'Dikembalikan' : 'Disemak'} oleh ${esc(a.semakOleh || '')}${a.semakPada ? ', ' + esc(tkh(a.semakPada)) : ''}</b>${a.semakNota ? `<br>${esc(a.semakNota)}` : ''}</div>`;
  }
  const bolehHantar = a.boleh && a.status !== 'akan' && (a.status !== 'disemak' || u);
  if (a.boleh && a.status === 'akan') h += `<p class="tolong">Anda boleh menghantar OPR selepas aktiviti bermula pada ${esc(tkh(a.mula))}.</p>`;
  if (bolehHantar) {
    h += `<div class="baris" style="margin-top:12px"><div style="flex:1;min-width:220px"><label class="f">${a.opr ? 'Tukar pautan OPR' : 'Pautan OPR'}</label>
      <input type="url" data-opr value="${esc(a.opr || '')}" placeholder="https://drive.google.com/..." style="width:100%"></div>
      <button class="btn b" type="button" data-x="hantarOpr">${a.opr ? (a.status === 'dikembalikan' ? 'Hantar semula' : 'Simpan pautan') : 'Hantar OPR'}</button>
      ${a.opr && a.status !== 'disemak' ? '<button class="btn" type="button" data-x="tarikOpr">Tarik balik</button>' : ''}</div>
      <p class="tolong" style="margin-top:8px">Pastikan fail OPR boleh dibuka oleh guru SMK Lajau (Kongsi kepada sesiapa dalam organisasi yang ada pautan).</p>`;
  }
  if (u && a.opr) {
    h += `<div style="margin-top:14px;border-top:1px solid var(--garis);padding-top:12px"><h3>Semakan</h3>`;
    if (a.status === 'dihantar') {
      h += S.semakBuka ? `<label class="f">Apa yang perlu dibetulkan?</label><textarea data-semak maxlength="400" placeholder="Contoh: tambah gambar aktiviti dan bilangan peserta."></textarea>
        <div class="alat" style="margin-top:8px"><button class="btn b" type="button" data-x="semakKembali">Kembalikan OPR</button><button class="btn" type="button" data-x="semakBatal">Batal</button></div>`
        : `<div class="alat"><button class="btn b" type="button" data-x="semakTerima">Terima OPR</button><button class="btn" type="button" data-x="semakBukaK">Kembalikan untuk dibetulkan</button></div>`;
    } else if (a.status === 'disemak' || a.status === 'dikembalikan') h += `<button class="btn" type="button" data-x="semakBukaSemula">Buka semula semakan</button>`;
    h += '</div>';
  }
  return h + '</div>';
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
  else if (x === 'semakBukaK') { S.semakBuka = true; lukis(); const t = $('[data-semak]'); if (t) t.focus(); }
  else if (x === 'semakBatal') { S.semakBuka = false; lukis(); }
  else if (x === 'semakKembali' && a) {
    const n = ($('[data-semak]').value || '').trim();
    if (!n) { toast('Tulis apa yang perlu dibetulkan.', 'no'); return; }
    laku(b, 'semak', { id: a.id, keputusan: 'kembali', nota: n }, 'OPR dikembalikan kepada guru');
  }
  else if (x === 'semakBukaSemula' && a) laku(b, 'semak', { id: a.id, keputusan: 'buka' }, 'Semakan dibuka semula');
  else if (x === 'import') { S.imp = { teks: '', baris: [], siap: false }; lukis(); window.scrollTo(0, 0); }
  else if (x === 'tutupImport') { if (S.imp.teks.trim() && !confirm('Tinggalkan import?')) return; S.imp = null; lukis(); }
  else if (x === 'hantarImport') hantarImport(b);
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
  if (t.dataset.pilih === 'tahun') {
    const v = t.value; $('#view').innerHTML = muatHtml('Memuatkan aktiviti ' + v + '...');
    try { const j = await panggil('mula', { tahun: v }); S.lihat = ''; segar(j); } catch (er) { toast(er.message, 'no'); lukis(); }
  }
  else if (t.dataset.f && t.dataset.f !== 'cari') { S.f[t.dataset.f] = t.value; const s = $('#senaraiSemua'); if (s) s.innerHTML = htmlSenaraiSemua(); }
  else if (t.dataset.b === 'mula' && S.borang) { const m = $('[data-b=tamat]'); if (m) m.min = t.value; }
  else if (t.hasAttribute('data-picCari') || t.hasAttribute('data-piccari')) tambahPic(t);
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
