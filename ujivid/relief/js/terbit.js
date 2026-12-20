/* Portal SMK Lajau: butang "Simpan & Terbitkan" untuk pengurus relief.
 * Perubahan PIC ialah draf (dikongsi antara pengurus relief sahaja). Guru biasa hanya melihat
 * salinan yang diterbitkan di sini, bersama nama PIC dan masa terbit.
 * Status: draf belum diterbitkan / diterbitkan (sama dengan draf) / ada perubahan belum diterbitkan. */
(function () {
'use strict';
const app = window.__app, RF = window.__rf;
if (!app || !RF) return;
const A = app.A, esc = app.esc;
const $ = (s, r) => (r || document).querySelector(s);
const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const BULAN3 = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

const S = { indeks: RF.mula.terbit || [], stamp: RF.mula.stampTerbit || '', sibuk: false };

// Cincang ringkas (cyrb53) untuk membandingkan draf dengan salinan terbit
function cincang(str) {
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < str.length; i++) { const ch = str.charCodeAt(i); h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677); }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}
function labelMasa(ms) {
  if (!ms) return '';
  const d = new Date(Number(ms) + 8 * 3600e3);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  const bah = h < 12 ? 'pagi' : (h < 14 ? 'tengah hari' : (h < 19 ? 'petang' : 'malam'));
  const hariIni = new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10) === d.toISOString().slice(0, 10);
  return (hariIni ? '' : HARI[d.getUTCDay()] + ' ' + d.getUTCDate() + ' ' + BULAN3[d.getUTCMonth()] + ', ') + (h % 12 === 0 ? 12 : h % 12) + ':' + String(m).padStart(2, '0') + ' ' + bah;
}

/* Draf semasa untuk tarikh yang dipilih: HTML cetakan dan relief setiap guru */
function draf() {
  if (!A.M || !A.rows || !A.ctx) return null;
  let html;
  try { html = app.buildPrintHtml(); } catch (e) { return null; }
  // buang atribut skrip (contoh onerror pada logo) kerana pelayan menolak kandungan berskrip
  html = html.replace(/\son[a-z]+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  const P = A.M.periodByN || {};
  const masa = (p1, p2) => P[p1] && P[p2] ? app.fmt(P[p1].start) + ' - ' + app.fmt(P[p2].end) : '';
  let guru = [];
  try {
    guru = app.teacherItems().map(t => ({ nama: t.name, items: t.items.map(i => ({ masa: masa(i.p1, i.p2), waktu: i.p1 + (i.p2 > i.p1 ? '-' + i.p2 : ''), kelas: i.cls, subjek: i.subj, jenis: i.kind, catatan: i.note || '' })) }));
  } catch (e) { guru = []; }
  return { html, guru, hash: cincang(html + JSON.stringify(guru)) };
}
function entri() { return S.indeks.find(x => x.tarikh === A.date) || null; }

function status() {
  const e = entri(), d = draf();
  if (A.stale) return { k: 'warn', pill: 'Belum dijana', t: 'Senarai guru tidak hadir berubah. Tekan Jana relief dahulu, kemudian terbitkan.', d: null, e };
  if (!e && !d) return { k: 'muted', pill: 'Belum diterbitkan', t: 'Pilih guru tidak hadir dan jana relief. Guru hanya melihat jadual selepas anda menerbitkannya.', d, e };
  if (!e) return { k: 'warn', pill: 'Draf, belum diterbitkan', t: 'Guru belum boleh melihat jadual ' + (A.date === hariIni() ? 'hari ini' : 'tarikh ini') + '. Tekan Simpan & Terbitkan apabila jadual sudah siap.', d, e };
  const oleh = e.oleh ? ' oleh ' + e.oleh : '';
  if (d && d.hash === e.hash) return { k: 'good', pill: 'Diterbitkan', t: 'Diterbitkan ' + labelMasa(e.masa) + oleh + (e.versi > 1 ? ' (versi ' + e.versi + ')' : '') + '. Guru melihat versi ini.', d, e };
  return { k: 'warn', pill: 'Ada perubahan belum diterbitkan', t: 'Guru masih melihat versi ' + labelMasa(e.masa) + oleh + '. Tekan Simpan & Terbitkan untuk menghantar perubahan.', d, e };
}
function hariIni() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }

function htmlBar(st) {
  const boleh = !!st.d && !S.sibuk && !A.stale;
  return '<div class="rf-tbar rf-' + st.k + '"><div class="rf-tteks"><span class="pill rf-tp rf-' + st.k + '">' + esc(st.pill) + '</span><span class="small">' + esc(st.t) + '</span></div>' +
    '<div class="rf-tbtn">' +
    '<button class="btn small primary" type="button" data-rft="terbit"' + (boleh ? '' : ' disabled') + '>' + (S.sibuk === 'terbit' ? 'Menerbitkan...' : 'Simpan & Terbitkan') + '</button>' +
    (st.e ? '<button class="btn small" type="button" data-rft="tarik"' + (S.sibuk ? ' disabled' : '') + '>' + (S.sibuk === 'tarik' ? 'Menarik balik...' : 'Tarik balik') + '</button>' : '') +
    '<a class="btn small" href="./?lihat=1" target="_blank" rel="noopener">Lihat seperti guru</a></div></div>';
}
let akhir = '';
function kemas() {
  // pil kecil di bahagian atas (sentiasa kelihatan)
  const row = $('.status-row');
  const st = status();
  if (row) {
    let p = $('#rfTPill');
    if (!p) { p = document.createElement('button'); p.type = 'button'; p.id = 'rfTPill'; p.dataset.rft = 'pergi'; row.appendChild(p); }
    p.className = 'pill rf-tp rf-' + st.k;
    p.textContent = 'Terbit: ' + st.pill;
  }
  const res = $('#result');
  if (!res || A.tab !== 'relief') return;
  const h = htmlBar(st);
  let bar = $('#rfTerbit', res);
  if (!bar) {
    bar = document.createElement('section');
    bar.id = 'rfTerbit'; bar.className = 'panel rf-terbit';
    res.insertBefore(bar, res.firstChild);
    akhir = '';
  }
  if (h !== akhir) { bar.innerHTML = '<div class="panel-head"><h2>Terbit kepada guru</h2><span class="small muted">' + esc(app.dateLabel(A.date)) + '</span></div>' + h; akhir = h; }
}
let tunda = null;
function jadual() { clearTimeout(tunda); tunda = setTimeout(kemas, 150); }

async function terbit() {
  const st = status();
  if (!st.d || S.sibuk) return;
  const tiada = (A.rows || []).filter(r => r.assign && r.assign.type === 'NONE').length;
  if (tiada && !confirm(tiada + ' blok masih belum ada guru ganti. Terbitkan juga?')) return;
  S.sibuk = 'terbit'; kemas();
  try {
    const j = await RF.panggil('terbit', {
      tarikh: A.date, label: app.dateLabel(A.date), html: st.d.html, guru: st.d.guru, hash: st.d.hash,
      nama: (A.M.teachers || []).map(t => t.name), tidakHadir: (A.ctx && A.ctx.absent ? A.ctx.absent.length : 0)
    });
    S.indeks = j.terbit || S.indeks; S.stamp = j.stampTerbit || S.stamp;
    app.toast('Jadual relief ' + app.dateLabel(A.date) + ' diterbitkan' + (j.versi > 1 ? ' (versi ' + j.versi + ')' : '') + '. Guru kini boleh melihatnya.');
  } catch (e) { app.toast(e.message || 'Jadual tidak dapat diterbitkan. Cuba lagi.'); }
  S.sibuk = false; kemas();
}
async function tarik() {
  if (S.sibuk || !entri()) return;
  if (!confirm('Tarik balik jadual relief ' + app.dateLabel(A.date) + '? Guru tidak lagi dapat melihatnya. Draf anda tidak terjejas.')) return;
  S.sibuk = 'tarik'; kemas();
  try {
    const j = await RF.panggil('tarikBalik', { tarikh: A.date });
    S.indeks = j.terbit || []; S.stamp = j.stampTerbit || S.stamp;
    app.toast('Jadual relief ' + app.dateLabel(A.date) + ' ditarik balik.');
  } catch (e) { app.toast(e.message || 'Tidak dapat menarik balik. Cuba lagi.'); }
  S.sibuk = false; kemas();
}
async function muatIndeks() {
  try { const j = await RF.panggil('indeksTerbit', {}); S.indeks = j.terbit || []; S.stamp = j.stampTerbit || ''; kemas(); } catch (e) {}
}

document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-rft]');
  if (!b) return;
  if (b.dataset.rft === 'terbit') terbit();
  else if (b.dataset.rft === 'tarik') tarik();
  else if (b.dataset.rft === 'pergi') {
    if (A.tab !== 'relief') { const t = document.querySelector('[data-tab="relief"]'); if (t) t.click(); }
    setTimeout(() => { const x = $('#rfTerbit'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 60);
  }
});
// Pengurus lain menerbitkan: pelayan memberi cop masa baharu semasa semakan berkala
window.addEventListener('rf-terbit', e => { if (e.detail !== S.stamp) muatIndeks(); });
setInterval(() => { if (!document.hidden) muatIndeks(); }, 60000);
new MutationObserver(muts => {
  if (muts.every(m => m.target.closest && m.target.closest('#rfTerbit, #rfTPill'))) return;
  jadual();
}).observe(document.getElementById('view'), { childList: true, subtree: true });
kemas();
window.__terbit = { S, status, draf, kemas, terbit, tarik };
})();
