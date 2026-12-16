/* Portal SMK Lajau: paparan sahaja untuk guru tanpa akses urus relief, dan panel "Relief anda"
 * yang menunjukkan relief guru yang sedang log masuk (untuk semua pengguna). */
(function () {
'use strict';
const app = window.__app;
if (!app) return;
const A = app.A, RO = app.RO;
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/* ---------- Paparan sahaja ---------- */
// Butang yang masih dibenarkan: navigasi tarikh, cetak, salin, muat turun, tema, susun jadual rekod.
const AKSI_BOLEH = ['closeModal', 'copyModal', 'dlModal', 'tip', 'theme', 'dayPrev', 'dayNext', 'dayToday',
  'exWaTime', 'exWaTeacher', 'exTsv', 'print', 'dlPdf', 'sortB'];
function inputBoleh(t) {
  if (!t || !t.dataset) return false;
  if (t.closest && t.closest('.rf-saya')) return true;
  return t.id === 'dateIn' || t.id === 'tFilter' || t.id === 'modalText' || t.dataset.rf !== undefined || t.dataset.gridonly !== undefined;
}
function kunci() {
  document.querySelectorAll('#view input, #view select, #view textarea, #modalHost input, #modalHost select').forEach(el => {
    if (!inputBoleh(el) && !el.disabled) el.disabled = true;
  });
  document.querySelectorAll('[data-act]').forEach(el => {
    if (AKSI_BOLEH.indexOf(el.dataset.act) < 0) el.classList.add('rf-sorok');
  });
}
if (RO) {
  // Halang semua tindakan mengubah data sebelum kod relief menerimanya.
  const halang = e => {
    const t = e.target;
    if (!t || !t.closest) return;
    if (t.closest('.rf-saya')) return;
    if (e.type === 'click') {
      const ac = t.closest('[data-act]');
      if (ac && AKSI_BOLEH.indexOf(ac.dataset.act) >= 0) return;
      const tab = t.closest('[data-tab]');
      if (tab && tab.dataset.tab !== 'tetapan') return;
      if (t.closest('[data-sub], [data-stab]')) return;
      if (ac || tab || t.closest('[data-pick], [data-lockcol], td[data-gi]')) { e.preventDefault(); e.stopImmediatePropagation(); }
      return;
    }
    if (e.type === 'dragover' || e.type === 'dragenter' || e.type === 'drop') { if (t.closest('[data-drop]')) { e.preventDefault(); e.stopImmediatePropagation(); } return; }
    if (t.matches && t.matches('input, select, textarea') && !inputBoleh(t) && t.id !== 'filterIn' && t.id !== 'cfilterIn') { e.preventDefault(); e.stopImmediatePropagation(); }
  };
  ['click', 'change', 'input', 'dragover', 'dragenter', 'drop'].forEach(ev => window.addEventListener(ev, halang, true));
  new MutationObserver(() => { clearTimeout(kunci._t); kunci._t = setTimeout(kunci, 0); })
    .observe(document.body, { childList: true, subtree: true });
  kunci();
}

/* ---------- Relief anda ---------- */
const BUANG = { BIN: 1, BINTI: 1, BT: 1, BTE: 1, B: 1, AL: 1, AP: 1, 'A/L': 1, 'A/P': 1, HJ: 1, HAJI: 1, HAJAH: 1, HJH: 1, CIKGU: 1, CG: 1, PN: 1, EN: 1, CIK: 1, PUAN: 1, ENCIK: 1, DR: 1 };
const token = s => String(s || '').toUpperCase().replace(/[^A-Z0-9/ ]+/g, ' ').split(/\s+/).filter(w => w && !BUANG[w]);
const norm = s => token(s).join(' ');
function cariSaya() {
  if (!A.M) return null;
  const T = A.M.teachers;
  let pilih = null;
  try { pilih = localStorage.getItem('rf:saya'); } catch (e) {}
  if (pilih && T.some(t => t.key === pilih)) return pilih;
  const nama = window.RELIEF_NAMA || '';
  if (!nama) return null;
  const n = norm(nama);
  let c = T.filter(t => norm(t.name) === n);
  if (c.length === 1) return c[0].key;
  // semua perkataan nama dalam jadual ada dalam nama portal (atau sebaliknya), sekurang-kurangnya 2 perkataan
  const tp = token(nama);
  c = T.filter(t => {
    const tt = token(t.name);
    if (Math.min(tt.length, tp.length) < 2) return false;
    return tt.every(w => tp.indexOf(w) >= 0) || tp.every(w => tt.indexOf(w) >= 0);
  });
  return c.length === 1 ? c[0].key : null;
}
function masa(p1, p2) {
  const P = A.M.periodByN;
  return P[p1] && P[p2] ? app.fmt(P[p1].start) + ' - ' + app.fmt(P[p2].end) : '';
}
function panelSaya() {
  const el = $('#result');
  if (!el || A.tab !== 'relief' || !A.M || !A.rows || $('.rf-saya', el)) return;
  const key = cariSaya();
  let h = '<section class="panel rf-saya"><div class="panel-head"><h2>Relief anda</h2>';
  if (!key) {
    h += '</div><p class="small muted" style="margin:0 0 8px">Pilih nama anda dalam jadual sekali sahaja untuk melihat relief anda di sini.</p>' +
      '<select id="rfSayaPilih" aria-label="Nama anda dalam jadual"><option value="">Pilih nama anda</option>' +
      A.M.teachers.slice().sort((a, b) => a.name.localeCompare(b.name)).map(t => '<option value="' + esc(t.key) + '">' + esc(t.name) + '</option>').join('') + '</select></section>';
  } else {
    let items = [];
    try { const x = app.teacherItems().find(i => i.key === key); items = x ? x.items : []; } catch (e) { items = []; }
    h += '<span class="small muted">' + esc(app.tName(key)) + ' <button type="button" class="linkb" id="rfSayaTukar">Bukan anda?</button></span></div>';
    if (!items.length) h += '<p style="margin:0">Tiada relief untuk anda pada tarikh ini.</p>';
    else h += '<div class="tablewrap"><table><thead><tr><th>Masa</th><th>Waktu</th><th>Kelas</th><th>Subjek</th><th>Jenis</th><th>Catatan</th></tr></thead><tbody>' +
      items.map(i => '<tr><td class="time">' + esc(masa(i.p1, i.p2)) + '</td><td class="mono">' + i.p1 + (i.p2 > i.p1 ? '-' + i.p2 : '') + '</td><td><b>' + esc(i.cls) + '</b></td><td>' + esc(i.subj) + '</td><td>' + esc(i.kind) + '</td><td>' + esc(i.note || '') + '</td></tr>').join('') +
      '</tbody></table></div>';
    h += '</section>';
  }
  el.insertAdjacentHTML('afterbegin', h);
}
function notaRO() {
  if (!RO) return;
  const v = $('#view');
  if (v && !$('.rf-nota', v) && A.tab === 'relief') v.insertAdjacentHTML('afterbegin', '<div class="banner info small rf-nota">Paparan sahaja. Anda boleh melihat dan mencetak jadual relief. Hanya pengurus relief boleh mengubahnya.</div>');
}
const res = new MutationObserver(() => { clearTimeout(res._t); res._t = setTimeout(() => { notaRO(); panelSaya(); }, 0); });
res.observe(document.getElementById('view'), { childList: true, subtree: true });
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'rfSayaPilih' && e.target.value) {
    try { localStorage.setItem('rf:saya', e.target.value); } catch (x) {}
    const p = $('.rf-saya'); if (p) p.remove();
    panelSaya();
  }
});
document.addEventListener('click', e => {
  if (e.target && e.target.id === 'rfSayaTukar') {
    try { localStorage.removeItem('rf:saya'); } catch (x) {}
    window.RELIEF_NAMA = '';
    const p = $('.rf-saya'); if (p) p.remove();
    panelSaya();
  }
});
notaRO(); panelSaya();
})();
