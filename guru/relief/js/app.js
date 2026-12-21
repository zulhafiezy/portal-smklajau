(function () {
'use strict';
/* Portal SMK Lajau: kunci simpanan pelayar diberi awalan 'rf:' supaya tidak bercampur dengan laman lain di domain yang sama. */
const LS = {
  getItem: k => localStorage.getItem('rf:' + k),
  setItem: (k, v) => localStorage.setItem('rf:' + k, v),
  removeItem: k => localStorage.removeItem('rf:' + k)
};
/* Paparan sahaja: guru yang tiada akses urus relief tidak menyimpan apa-apa ke Google Sheet. */
const RO = !!window.RELIEF_RO;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const GAS = !!(window.google && google.script && google.script.run);
const SYNC_KEYS = { 'rg.settings': 1, 'rg.history': 1, 'rg.trades': 1, 'rg.data': 1, 'rg.today': 1 };
const store = {
  get(k, d) { try { const v = LS.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { if (RO && SYNC_KEYS[k]) return true; let ok = true; try { LS.setItem(k, JSON.stringify(v)); } catch (e) { ok = false; } if (GAS && SYNC_KEYS[k]) { queueSync(k, v); return true; } return ok; },
  del(k) { if (RO && SYNC_KEYS[k]) return; try { LS.removeItem(k); } catch (e) {} if (GAS && SYNC_KEYS[k]) queueSync(k, null); }
};
/* ---------- Penyegerakan dengan Google Sheet (Apps Script) ---------- */
const sync = { timers: {}, pending: {}, base: {}, polling: false, busy: 0, failed: false, stamps: (() => { try { return JSON.parse(LS.getItem('rg.stamps') || '{}'); } catch (e) { return {}; } })() };
function saveStamps() { try { LS.setItem('rg.stamps', JSON.stringify(sync.stamps)); } catch (e) {} }
function syncPill(state, text) {
  const el = document.getElementById('syncPill'); if (!el) return;
  el.hidden = !GAS; el.className = 'pill ' + state; el.textContent = text;
}
function queueSync(k, v) {
  if (RO) return;
  clearTimeout(sync.timers[k]);
  sync.pending[k] = true;
  syncPill('warn', 'Menyimpan...');
  sync.timers[k] = setTimeout(() => {
    sync.pending[k] = false;
    sync.busy++;
    const meta = k === 'rg.data' ? dataSummary() : null;
    const sent = v == null ? null : JSON.stringify(v);
    const base = k === 'rg.data' ? null : (sync.base[k] || null);
    google.script.run
      .withSuccessHandler(r => {
        sync.busy--; sync.failed = false;
        let applied = false;
        if (r && r.merged != null && !sync.pending[k] && !interacting()) { applyKey(k, r.merged); sync.base[k] = r.merged; applied = true; toast('Digabungkan dengan perubahan pengguna lain.'); render(); }
        else sync.base[k] = sent;
        if (r && r.stamp && (r.merged == null || applied)) { sync.stamps[k] = r.stamp; saveStamps(); }
        if (!sync.busy) syncPill('ok', 'Disimpan ke Google Sheet');
      })
      .withFailureHandler(err => { sync.busy--; sync.failed = true; syncPill('err', 'Gagal simpan'); toast('Gagal menyimpan ke Google Sheet: ' + (err && err.message ? err.message : err)); })
      .saveKey(k, sent, meta, base);
  }, k === 'rg.data' ? 150 : 1000);
}
function dataSummary() {
  try {
    const M = A.M; if (!M) return null;
    const tn = id => (M.tById[id] ? M.tById[id].name : '');
    const per = {}; Object.keys(M.lessonDays).forEach(lid => { per[lid] = Object.values(M.lessonDays[lid]).reduce((a, s) => a + (s ? s.size : 0), 0); });
    const teach = t => { let n = 0; M.tSched[t.id].forEach(day => day.forEach(lids => { if (lids.some(l => M.lessons[l] && M.lessons[l].classIds.length)) n++; })); return n; };
    return {
      files: [['PDF jadual guru', A.pdfMeta.t || '', A.pdfMeta.tAt || ''], ['PDF jadual kelas', A.pdfMeta.c || '', A.pdfMeta.cAt || ''], ['Excel (xlsx)', A.xlName || '', A.xlAt || ''], ['XML aSc', A.xmlName || '', A.xmlAt || '']].filter(f => f[1]),
      teachers: M.teachers.map(t => [t.name, t.short || '', teach(t), t.timeoff ? t.timeoff.size : 0]),
      classes: M.classes.map(c => [c.name, c.short || '', tn(c.teacherId)]),
      lessons: Object.keys(M.lessons).filter(lid => per[lid]).map(lid => { const L = M.lessons[lid], sj = M.sById[L.subjectId]; return [sj ? sj.name : '', L.classIds.map(id => M.cById[id] ? M.cById[id].name : '').join(', '), L.teacherIds.map(tn).join(', '), per[lid]]; }),
      issues: (A.issues || []).map(i => [i.level === 'error' ? 'Ralat' : (i.level === 'warn' ? 'Amaran' : 'OK'), i.title, (i.items || []).length])
    };
  } catch (e) { console.warn('ringkasan', e); return null; }
}
function applyKey(k, raw) {
  try { if (raw == null || raw === 'null') LS.removeItem(k); else LS.setItem(k, raw); } catch (e) {}
  const v = raw == null ? null : JSON.parse(raw);
  if (k === 'rg.settings') A.settings = Engine.mergeSettings(v);
  else if (k === 'rg.history') A.history = v || [];
  else if (k === 'rg.trades') A.trades = v || [];
  else if (k === 'rg.today') { A.today = pruneToday(v || {}); loadToday(); }
  else if (k === 'rg.data') { if (v && (v.xml || v.pdfX)) restoreData(v); }
}
function interacting() {
  if (A.busy || document.querySelector('#modalHost > *')) return true;
  const e = document.activeElement;
  if (!e) return false;
  if (e.tagName === 'TEXTAREA' || e.isContentEditable) return true;
  return e.tagName === 'INPUT' && !/^(checkbox|radio|button|submit|file)$/.test(e.type || '');
}
function applyRemote(res, quiet) {
  if (!res) return;
  const vals = res.values || {};
  let changed = false;
  Object.keys(vals).forEach(k => { applyKey(k, vals[k]); sync.base[k] = vals[k]; changed = true; });
  Object.keys(res.stamps || {}).forEach(k => {
    if (res.stamps[k]) { sync.stamps[k] = res.stamps[k]; if (!(k in vals) && sync.base[k] == null) { try { sync.base[k] = LS.getItem(k); } catch (e) {} } }
    else if (k !== 'rg.data' && sync.base[k] == null) sync.base[k] = (k === 'rg.history' || k === 'rg.trades') ? '[]' : '{}'; // pelayan masih kosong: asas = kosong, supaya tambahan dua pengguna tetap digabung
  });
  saveStamps();
  // data yang ada dalam pelayar ini tetapi belum ada di Google Sheet: hantar sekali
  Object.keys(SYNC_KEYS).forEach(k => {
    if (res.stamps && Object.prototype.hasOwnProperty.call(res.stamps, k) && !res.stamps[k]) { const local = store.get(k); if (local != null && (k !== 'rg.data' || local.xml || local.pdfX)) queueSync(k, local); }
  });
  if (changed) { render(); if (quiet) toast('Dikemas kini oleh pengguna lain.'); }
  syncPill('ok', 'Disegerakkan dengan Google Sheet');
}
/* Semak perubahan pengguna lain setiap 90 saat (dan apabila tab dibuka semula). Data jadual tidak disegarkan automatik. */
function pollRemote() {
  if (!GAS || sync.polling || document.hidden || sync.busy || interacting()) return;
  if (Object.keys(sync.pending).some(k => sync.pending[k])) return;
  sync.polling = true;
  google.script.run
    .withSuccessHandler(res => { sync.polling = false; if (sync.busy || interacting() || Object.keys(sync.pending).some(k => sync.pending[k])) return; applyRemote(res, true); })
    .withFailureHandler(() => { sync.polling = false; })
    .pollChanges(sync.stamps);
}
if (GAS) { setInterval(pollRemote, 90000); document.addEventListener('visibilitychange', () => { if (!document.hidden) pollRemote(); }); }
const SCHOOL = 'SMK LAJAU WP LABUAN';
const REASONS = ['Cuti Sakit (MC)', 'Cuti Rehat', 'Cuti Kecemasan', 'Cuti Bersalin / Paterniti', 'Kursus / Bengkel', 'Urusan Rasmi', 'Mesyuarat', 'Lain-lain'];
const MONTHS = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];

const A = {
  tab: 'relief', dataOpen: false, xml: null, xmlReal: null, pdfX: null, pdfIssues: [], pdfMeta: { t: '', tAt: '', c: '', cAt: '' }, tRaw: null, cRaw: null, src: '', busy: '', errT: '', errC: '',
  xl: null, xmlName: '', xlName: '', xmlAt: '', xlAt: '', errX: '', errL: '',
  M: null, issues: [], settings: Engine.mergeSettings(store.get('rg.settings')), history: store.get('rg.history', []) || [], trades: store.get('rg.trades', []) || [], tf: { date: '', seller: '', lesson: '', buyer: '' }, tradeRows: [],
  today: pruneToday(store.get('rg.today', {})), date: todayISO(), locks: [], closed: [], skipped: [], dirty: false, rf: null, bsort: { k: 'total', d: -1 }, absent: {}, pdpr: {}, cfilter: '', filter: '', rows: null, ctx: null, info: [], takeovers: [], sub: 'relief', stab: 0, auto: null, achieved: null, stats: null, stale: false, saved: false
};

function todayISO() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function dayIdx(iso) { const d = new Date(iso + 'T00:00:00'); const g = d.getDay(); return g === 0 ? -1 : (g === 6 ? -1 : g - 1); }
function dateLabel(iso) { const d = new Date(iso + 'T00:00:00'); return ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'][d.getDay()] + ', ' + d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(); }
const fmt = Engine.fmtTime;
function saveSettings() { store.set('rg.settings', A.settings); }
function saveTrades() { store.set('rg.trades', A.trades); }
function saveHistory() { store.set('rg.history', A.history); }
/* ---- Guru tidak hadir / kelas PdPR disimpan ikut tarikh, dipadam automatik apabila tarikhnya sudah lepas (waktu Malaysia) ---- */
function pruneToday(o) {
  const my = new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10), r = {};
  Object.keys(o || {}).forEach(d => { const e = o[d]; if (e && d >= my && ((e.absent && Object.keys(e.absent).length) || (e.pdpr && Object.keys(e.pdpr).length) || (e.locks && e.locks.length) || (e.closed && e.closed.length))) r[d] = e; });
  return r;
}
function saveToday() {
  A.today = pruneToday(A.today);
  if (Object.keys(A.absent).length || Object.keys(A.pdpr).length || (A.locks && A.locks.length) || (A.closed && A.closed.length)) {
    const names = {}, cn = {};
    if (A.M) { A.M.teachers.forEach(t => { if (A.absent[t.key]) names[t.key] = t.name; }); A.M.classes.forEach(c => { if (A.pdpr[c.key]) cn[c.key] = c.name; }); }
    A.today[A.date] = { at: Date.now(), absent: JSON.parse(JSON.stringify(A.absent)), pdpr: JSON.parse(JSON.stringify(A.pdpr)), names, cnames: cn, locks: JSON.parse(JSON.stringify(A.locks || [])), closed: (A.closed || []).slice() };
  } else delete A.today[A.date];
  store.set('rg.today', A.today);
}
function loadToday() {
  A.today = pruneToday(A.today);
  const e = A.today[A.date];
  A.absent = e ? JSON.parse(JSON.stringify(e.absent || {})) : {};
  A.pdpr = e ? JSON.parse(JSON.stringify(e.pdpr || {})) : {};
  A.locks = e ? JSON.parse(JSON.stringify(e.locks || [])) : [];
  A.closed = e ? (e.closed || []).slice() : [];
}
/* kunci disimpan ikut tarikh (kekal selepas refresh) */
function rowsLocks() { return (A.rows || []).filter(r => r.locked && r.assign.type !== 'NONE').map(r => ({ lid: r.lid, day: r.day, p1: r.p1, p2: r.p2, assign: JSON.parse(JSON.stringify(r.assign)) })); }
function syncLocks() {
  if (!A.rows) return;
  const nl = rowsLocks();
  if (JSON.stringify(nl) === JSON.stringify(A.locks || [])) return;
  A.locks = nl; saveToday();
}
function toast(msg) {
  const h = $('#toastHost'); h.innerHTML = '<div class="toast" role="status">' + esc(msg) + '</div>';
  clearTimeout(toast.t); toast.t = setTimeout(() => { h.innerHTML = ''; }, 3200);
}

/* ---------- Data ---------- */
function pdfCtx() {
  const xl = A.xl;
  return {
    classShorts: xl.Classes.rows.map(r => r['Short']).filter(Boolean),
    classNames: xl.Classes.rows.map(r => Parse.norm(r['Class'])).filter(Boolean),
    subjectKeys: new Set((xl.Subjects ? xl.Subjects.rows : []).flatMap(r => [PdfImport.compact(r['Short']), PdfImport.compact(r['Subject'])]).filter(Boolean))
  };
}
function rebuild() {
  A.pdfCp = null; A.pdfRep = null;
  if (!A.xmlReal && A.xl && A.tRaw) {
    try {
      const ctx = pdfCtx();
      const tp = A.tRaw.map(pg => PdfImport.readTeacherPage(pg, ctx)).filter(Boolean);
      const cp = A.cRaw ? A.cRaw.map(pg => PdfImport.readClassPage(pg, ctx)).filter(Boolean) : null;
      const r = PdfImport.buildFromPdf(Parse, tp, cp, A.xl);
      A.pdfX = r.x; A.pdfRep = r.rep; A.pdfCp = cp; A.errT = '';
    } catch (e) { A.pdfX = null; A.errT = 'Gagal membina jadual daripada PDF: ' + e.message; }
  }
  A.xml = A.xmlReal || A.pdfX;
  A.src = A.xmlReal ? 'xml' : (A.pdfX ? 'pdf' : '');
  if (A.xml) {
    try {
      A.M = Parse.buildModel(A.xml, A.xl); A.M.srcName = A.src === 'pdf' ? 'PDF' : 'XML';
      A.issues = Parse.crosscheck(A.M, A.xml, A.xl);
      if (A.src === 'pdf') {
        if (A.pdfRep) A.pdfIssues = PdfImport.pdfIssues(Parse, A.M, A.pdfRep, A.pdfCp);
        A.issues = A.issues.concat(A.pdfIssues);
      }
    } catch (e) { A.M = null; A.errX = 'Gagal membina model jadual: ' + e.message; }
  } else { A.M = null; A.issues = []; }
  A.rows = null; A.takeovers = []; A.tradeRows = []; A.ctx = null; A.stats = null;
}
function persistData() {
  const ok = store.set('rg.data', { xml: A.xmlReal, pdfX: A.pdfX, pdfIssues: A.pdfIssues, pdfMeta: A.pdfMeta, xl: A.xl, xmlName: A.xmlName, xlName: A.xlName, xmlAt: A.xmlAt, xlAt: A.xlAt });
  if (!ok) toast('Data tidak dapat disimpan dalam pelayar ini. Muat naik semula fail pada lawatan seterusnya.');
}
async function handleXml(file) {
  A.errX = '';
  try {
    const x = Parse.parseXml(Parse.decodeBytes(await file.arrayBuffer()));
    A.xmlReal = x; A.xmlName = file.name; A.xmlAt = new Date().toLocaleString('ms-MY');
    rebuild(); persistData();
  } catch (e) { A.errX = e.message; }
  render();
}
async function handleXlsx(file) {
  A.errL = '';
  try {
    const xl = await Parse.readXlsx(await file.arrayBuffer());
    A.xl = xl; A.xlName = file.name; A.xlAt = new Date().toLocaleString('ms-MY');
    if (A.pdfX && !A.tRaw) { A.pdfX = null; A.pdfIssues = []; A.pdfMeta = { t: '', tAt: '', c: '', cAt: '' }; toast('Fail xlsx baharu dimuat naik. Muat naik semula PDF jadual guru dan kelas.'); }
    rebuild(); persistData();
  } catch (e) { A.errL = e.message; }
  render();
}
/* ---------- PDF ---------- */
const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
function loadScript(src) {
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error('Tidak dapat memuat ' + src)); document.head.appendChild(sc); });
}
async function ensurePdfLib() {
  if (!window['pdfjs-dist/build/pdf']) await loadScript(PDFJS_CDN + 'pdf.min.js');
  if (!window.pdfjsWorker) {
    const inl = $('#pdfWorkerSrc') ? $('#pdfWorkerSrc').textContent : '';
    if (inl.trim()) { const sc = document.createElement('script'); sc.textContent = inl; document.head.appendChild(sc); }
    else await loadScript(PDFJS_CDN + 'pdf.worker.min.js');
  }
  const lib = window['pdfjs-dist/build/pdf'];
  if (!lib) throw new Error('Pembaca PDF tidak dapat dimuatkan dalam pelayar ini.');
  return lib;
}
async function readPdfPages(file, onProgress) {
  const lib = await ensurePdfLib();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true, isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    pages.push(await PdfImport.extractPage(lib, await doc.getPage(i)));
    onProgress(i, doc.numPages);
    await new Promise(r => setTimeout(r, 0));
  }
  return pages;
}
function pdfKind(pg) {
  const txt = pg.items.map(t => t.s).join(' ');
  if (/Class teacher/i.test(txt)) return 'C';
  if (/Teacher\s+\S/.test(txt)) return 'T';
  return '';
}
async function handlePdf(file, slot) {
  A.errT = A.errC = '';
  const setErr = m => { if (slot === 'C') A.errC = m; else A.errT = m; };
  try {
    A.busy = 'Membaca ' + file.name;
    render();
    const pages = await readPdfPages(file, (i, n) => { A.busy = 'Membaca ' + file.name + ' (halaman ' + i + ' daripada ' + n + ')'; const el = $('#busyMsg'); if (el) el.textContent = A.busy; });
    const kind = pdfKind(pages[0]);
    if (!kind) throw new Error('Fail ini tidak kelihatan seperti PDF jadual guru atau jadual kelas yang dicetak daripada aSc Timetables.');
    const at = new Date().toLocaleString('ms-MY');
    if (kind === 'T') { A.tRaw = pages; A.pdfMeta.t = file.name; A.pdfMeta.tAt = at; } else { A.cRaw = pages; A.pdfMeta.c = file.name; A.pdfMeta.cAt = at; }
    if (kind !== slot) toast('Fail ini ialah PDF jadual ' + (kind === 'T' ? 'guru' : 'kelas') + ', dimasukkan ke slot yang betul.');
    if (!A.xl) toast('PDF sudah dibaca. Muat naik fail xlsx juga supaya jadual boleh dibina.');
    rebuild(); persistData();
  } catch (e) { setErr(e.message); }
  A.busy = '';
  render();
}
function clearData() {
  A.xmlReal = A.xml = A.pdfX = A.tRaw = A.cRaw = A.xl = null; A.pdfIssues = []; A.pdfMeta = { t: '', tAt: '', c: '', cAt: '' };
  A.xmlName = A.xlName = ''; store.del('rg.data'); rebuild(); render();
}

/* ---------- Kerangka ---------- */
const ic = d => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
const TAB_ICON = {
  data: ic('<path d="M12 3v12"/><path d="m7 10 5 5 5-5"/><path d="M5 21h14"/>'),
  relief: ic('<rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/>'),
  jualbeli: ic('<path d="M7 7h13l-3-3"/><path d="M17 17H4l3 3"/>'),
  tetapan: ic('<path d="M4 6h10M18 6h2M4 12h2M10 12h10M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="8" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  rekod: ic('<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>')
};
const TABS = [['relief', 'Relief'], ['tetapan', 'Tetapan'], ['rekod', 'Rekod']].filter(t => !(RO && t[0] === 'tetapan'));
function render() {
  if (RO && A.tab === 'tetapan') A.tab = 'relief';
  $('#tabs').innerHTML = TABS.map(([k, l]) => '<button role="tab" aria-selected="' + (A.tab === k) + '" data-tab="' + k + '">' + (TAB_ICON[k] || '') + '<span>' + l + '</span></button>').join('');
  $('#schoolName').textContent = SCHOOL;
  const st = (ok, l) => '<span class="pill ' + (ok ? 'ok' : 'warn') + '">' + l + (ok ? ' dimuat' : ' belum') + '</span>';
  $('#fileStatus').innerHTML = (A.src === 'pdf' ? st(true, 'PDF guru') + ' ' + st(!!A.pdfMeta.c, 'PDF kelas') : st(!!A.xml, 'XML')) + ' ' + st(!!A.xl, 'xlsx');
  const v = $('#view');
  if (A.tab === 'relief') { v.innerHTML = viewRelief(); renderChips(); renderAbsent(); renderCChips(); renderResult(); autoGen(); }
  else if (A.tab === 'tetapan') v.innerHTML = viewSettings();
  else v.innerHTML = viewHistory();
  const dd = $('#dataBtn .dot'); if (dd) dd.hidden = !!A.M;
  if (A.dataOpen) renderDataModal();
}

/* ---------- Tab Data ---------- */
function viewData() {
  const M = A.M;
  const drop = (id, title, hint, name, at, err, accept) =>
    '<div class="drop' + (name ? ' done' : '') + '" data-drop="' + id + '"><h3>' + title + (name ? ' <span class="pill ok">dimuat</span>' : '') + '</h3>' +
    '<p class="small muted">' + hint + '</p>' +
    (name ? '<p class="small"><b>' + esc(name) + '</b><br><span class="muted">' + esc(at) + '</span></p>' : '') +
    (err ? '<p class="banner err small">' + esc(err) + '</p>' : '') +
    '<label class="btn small" style="cursor:pointer">Pilih fail<input type="file" accept="' + accept + '" data-file="' + id + '" hidden></label>' +
    '<span class="small muted">atau seret fail ke sini</span></div>';
  const any = A.xmlReal || A.xl || A.tRaw || A.cRaw || A.pdfX;
  let h = '<section class="panel"><div class="panel-head"><h2>1. Muat naik fail daripada aSc Timetables</h2>' +
    (any ? '<button class="btn small" data-act="clearData">Padam data jadual</button>' : '') + '</div>' +
    '<div class="grid2">' +
    drop('xlsx', 'Fail xlsx (data asas)', 'Eksport Excel. Senarai pelajaran, guru, kelas dan time-off guru.', A.xlName, A.xlAt, A.errL, '.xlsx') +
    drop('pdfT', 'PDF jadual guru', 'Cetak "Jadual guru" semua guru ke PDF. Satu halaman setiap guru.', A.pdfMeta.t || (A.tRaw ? 'dimuat' : ''), A.pdfMeta.tAt, A.errT, '.pdf,application/pdf') +
    drop('pdfC', 'PDF jadual kelas', 'Cetak "Jadual kelas" semua kelas ke PDF. Digunakan untuk semakan silang dan guru kelas.', A.pdfMeta.c || (A.cRaw ? 'dimuat' : ''), A.pdfMeta.cAt, A.errC, '.pdf,application/pdf') +
    '</div>' +
    (A.busy ? '<div class="banner info small" id="busyMsg" role="status">' + esc(A.busy) + '</div>' : '') +
    '<details' + (A.xmlReal ? ' open' : '') + '><summary class="small" style="cursor:pointer">Ada fail XML penuh daripada aSc? (pilihan, jika ada ia diutamakan)</summary><div style="margin-top:10px">' +
    drop('xml', 'Fail XML (jadual sebenar)', 'Eksport "aSc Timetables 2012 XML". Jika dimuat naik, sistem akan guna XML ini dan bukan PDF.', A.xmlName, A.xmlAt, A.errX, '.xml,text/xml') +
    '</div></details>' +
    '<p class="small muted">Semua pemprosesan berlaku dalam pelayar ini. Fail tidak dihantar ke mana-mana pelayan. E-mel dan nombor telefon guru dalam XML dibuang semasa dibaca.</p></section>';
  if (M) {
    const placed = M.cards.length, nt = M.teachers.filter(t => t.timeoff.size).length;
    h += '<section class="panel"><h2>Ringkasan data</h2><div class="stats">' +
      stat(M.teachers.length, 'Guru') + stat(M.classes.length, 'Kelas') + stat(Object.keys(M.lessons).length, 'Pelajaran') +
      stat(placed, 'Waktu diletakkan') + stat(A.xl ? nt : '-', 'Guru ada time-off') + '</div></section>';
    h += '<section class="panel"><div class="panel-head"><h2>2. Semakan silang ' + (A.src === 'pdf' ? 'PDF dan xlsx' : 'XML dan xlsx') + '</h2><span class="row">' +
      count('error', 'ralat') + count('warn', 'amaran') + '</span></div>' +
      A.issues.map(issueHtml).join('') + '</section>';
    h += '<div class="row"><button class="btn primary" data-act="closeData">Teruskan ke Relief</button></div>';
  } else if (!A.xml) {
    h += '<div class="empty">Muat naik fail xlsx dan PDF jadual guru (disarankan juga PDF jadual kelas). Jika ada XML penuh daripada aSc, itu juga boleh digunakan.</div>';
  }
  return h;
}
function renderDataModal() {
  const host = $('#modalHost'); if (!host) return;
  const old = host.querySelector('.modal.big'), top = old ? old.scrollTop : 0;
  host.innerHTML = '<div class="overlay" data-act="closeModal"><div class="modal big" role="dialog" aria-modal="true" aria-label="Data jadual" data-stop="1"><div class="panel-head"><h2>Data jadual (aSc Timetables)</h2><button class="btn small" data-act="closeData">Tutup</button></div>' + viewData() + '</div></div>';
  const nw = host.querySelector('.modal.big'); if (nw && top) nw.scrollTop = top;
}
function openData() { A.dataOpen = true; renderDataModal(); }
function closeData() { A.dataOpen = false; $('#modalHost').innerHTML = ''; }
const stat = (n, l, c) => '<div class="stat ' + (c || '') + '"><b>' + n + '</b><span>' + l + '</span></div>';
function count(level, label) {
  const n = A.issues.filter(i => i.level === level).length;
  return '<span class="pill ' + (level === 'error' ? (n ? 'err' : 'ok') : (n ? 'warn' : 'ok')) + '">' + n + ' ' + label + '</span>';
}
function issueHtml(i) {
  const tag = { error: 'Ralat', warn: 'Amaran', ok: 'Baik' }[i.level];
  return '<details class="issue ' + i.level + '"' + (i.level === 'error' && i.items.length < 6 ? ' open' : '') + '><summary><span class="pill ' + (i.level === 'error' ? 'err' : i.level) + '">' + tag + '</span><span><b>' + esc(i.area) + '.</b> ' + esc(i.title) + '</span></summary>' +
    (i.items.length ? '<ul>' + i.items.slice(0, 150).map(t => '<li>' + esc(t) + '</li>').join('') + (i.items.length > 150 ? '<li>dan ' + (i.items.length - 150) + ' lagi</li>' : '') + '</ul>' : '') + '</details>';
}

/* ---------- Tab Relief ---------- */
const isoOf = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
function shiftDay(iso, step) {
  const d = new Date(iso + 'T00:00:00');
  do { d.setDate(d.getDate() + step); } while (d.getDay() === 0 || d.getDay() === 6);
  return isoOf(d);
}
function dateParts(iso) {
  const d = new Date(iso + 'T00:00:00');
  return { day: ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'][d.getDay()], date: d.getDate() + ' ' + MONTHS[d.getMonth()] + ' ' + d.getFullYear(), wk: d.getDay() === 0 || d.getDay() === 6 };
}
/* Takwim Sekolah: amaran apabila tarikh yang dipilih ialah hari cuti */
let TK_CUTI = {};
function tandaCuti() {
  const p = $('#dayPill'), c = TK_CUTI[A.date];
  if (p && c) { p.textContent = 'Cuti: ' + c; p.className = 'pill err'; p.title = 'Tarikh ini cuti dalam Takwim Sekolah'; }
}
async function muatTakwimCuti() {
  try {
    const r = await fetch(API_URL, { method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ tindakan: 'takwim', aksi: 'cuti', token }) });
    const j = await r.json();
    if (j && j.ok && j.cuti && typeof j.cuti === 'object') { TK_CUTI = j.cuti; tandaCuti(); }
  } catch (e) {}
}
setTimeout(muatTakwimCuti, 1500);
function setDate(iso) {
  A.date = iso || todayISO(); A.rows = null; loadToday();
  const dp = dateParts(A.date);
  const x = $('#dateIn'); if (x) x.value = A.date;
  { const di = dayIdx(A.date), p = $('#dayPill'); if (p) { p.textContent = di < 0 ? 'Hujung minggu, tiada jadual' : Parse.DAY_NAME[di]; p.className = 'pill ' + (di < 0 ? 'err' : 'neutral'); } }
  tandaCuti();
  if ($('#dcDay')) { $('#dcDay').textContent = dp.day; $('#dcDate').textContent = dp.date; }
  const w = $('#dayWarn'); if (w) w.hidden = !dp.wk;
  const t = $('#dcToday'); if (t) t.hidden = A.date === todayISO();
  renderChips(); renderAbsent(); renderCChips(); markStale();
}
function isOpen(id, def) { A.fold = A.fold || {}; return A.fold[id] === undefined ? def : A.fold[id]; }
function foldSec(id, title, metaHtml, body, def) {
  return '<section class="panel"><details class="fold" data-fold="' + id + '"' + (isOpen(id, def) ? ' open' : '') + '><summary><h2>' + title + '</h2>' + (metaHtml || '') + '</summary><div class="fold-body">' + body + '</div></details></section>';
}
function viewRelief() {
  if (!A.M) return '<div class="empty">Belum ada data jadual. <button class="btn small primary" data-act="openData">Muat naik fail</button></div>';
  const di = dayIdx(A.date);
  const errs = A.issues.filter(i => i.level === 'error').length;
  const s1 = '<div class="daterow"><span class="dl">Tarikh</span><button class="btn small" data-act="dayPrev" aria-label="Hari sebelum">&lsaquo;</button><input type="date" id="dateIn" value="' + A.date + '" aria-label="Tarikh"><button class="btn small" data-act="dayNext" aria-label="Hari berikut">&rsaquo;</button>' +
    '<span class="pill ' + (di < 0 ? 'err' : 'neutral') + '" id="dayPill">' + (di < 0 ? 'Hujung minggu, tiada jadual' : Parse.DAY_NAME[di]) + '</span></div>' +
    (errs ? '<div class="banner warn small">Semakan silang data ada ' + errs + ' ralat. Keputusan relief mungkin tidak tepat. <a href="#" data-act="openData">Lihat semakan data</a></div>' : '') +
    '<div class="abs-split"><div class="as-l"><h3>Pilih guru yang tidak hadir</h3><div class="row"><input type="text" id="filterIn" placeholder="Cari nama guru" value="' + esc(A.filter) + '" style="min-width:200px"><button class="btn small" data-act="clearAbsent">Kosongkan pilihan</button></div><span class="small muted" id="absCount"></span>' +
    '<div class="chips" id="chips" role="group" aria-label="Senarai guru"></div></div>' +
    '<div class="as-r"><h3>Guru tidak hadir dan sebab</h3><div class="absent-list" id="absentList"></div></div></div>';
  const s2 = '<p class="small muted" style="margin:0">Pilih kelas yang dibatalkan atau tiada pengajaran (PdPR, program sekolah, peperiksaan SPM dan sebagainya). Secara asal kelas dibatalkan <b>sepanjang hari</b>. Untuk waktu tertentu sahaja, tukar pilihan pada senarai di bawah. Kelas ini tidak memerlukan relief pada waktu dibatalkan, dan gurunya dikira lapang untuk merelief kelas lain.</p>' +
    '<div class="row"><input type="text" id="cfilterIn" placeholder="Cari kelas" value="' + esc(A.cfilter) + '" style="min-width:220px"><span class="small muted" id="pdprCount"></span><button class="btn small" data-act="clearPdpr">Kosongkan pilihan kelas</button></div>' +
    '<div class="chips" id="cchips" role="group" aria-label="Senarai kelas dibatalkan"></div>' +
    '<div class="pd-list" id="pdprList"></div>';
  return foldSec('absent', '1. Guru tidak hadir', '<span class="meta" id="absMeta"></span>', s1, true) +
    '<div class="pair"><div>' + foldSec('pdpr', '2. Kelas dibatalkan / tiada PdP', '<span class="meta" id="pdprMeta"></span>', s2, false) + '</div><div>' + viewTrades() + '</div></div>' +
    '<div id="result"></div>';
}
function relControls() {
  const TIP_PK = 'Kelas PK ditetapkan di Tetapan, bahagian 3. Guru dahulu: PK hanya jika tiada guru. PK dahulu: kelas PK diisi dahulu, kemudian guru disusun.';
  const TIP_CAP = 'Sistem mencari had jumlah waktu sehari dan waktu berturut-turut yang paling rendah tetapi masih mencukupi (disyorkan).';
  const TIP_REG = A.dirty ? 'Kira semula bahagian yang tidak dikunci. Kunci dan waktu ditutup dikekalkan.' : 'Aktif selepas anda mengubah jadual secara manual.';
  const info = t => '<button type="button" class="tipb" data-act="tip" data-tip="' + esc(t) + '" aria-label="Maklumat" title="' + esc(t) + '">i</button>';
  return '<div class="reltb">' +
    '<label class="tbf">Susunan PK<select data-s="pkMode"><option value="akhir"' + (A.settings.pkMode !== 'awal' ? ' selected' : '') + '>Guru dahulu, PK jika tiada guru</option><option value="awal"' + (A.settings.pkMode === 'awal' ? ' selected' : '') + '>PK dahulu, kemudian guru</option></select></label>' + info(TIP_PK) +
    '<label class="tbc"><input type="checkbox" data-s="autoCap"' + (A.settings.autoCap !== false ? ' checked' : '') + '> Had automatik</label>' + info(TIP_CAP) +
    '<span class="tbsp"></span>' +
    '<button class="btn primary small" data-act="regen" id="regenBtn"' + (A.dirty ? '' : ' disabled') + ' title="' + esc(TIP_REG) + '">Seimbangkan semula</button>' +
    '<button class="btn small ghost" data-act="reset" title="Buka semua kunci dan waktu ditutup, kemudian susun semula secara asal">Reset</button></div>';
}
function pdAt(L, p) {
  return !!(L.classIds.length && L.classIds.every(id => {
    const c = A.M.cById[id]; if (!c) return false; const v = A.pdpr[c.key]; if (!v) return false;
    return !(v && typeof v === 'object' && Array.isArray(v.ranges) && v.ranges.length) || v.ranges.some(r => p >= r[0] && p <= r[1]);
  }));
}
function pdText(key) {
  const c = A.M.classes.find(x => x.key === key), v = A.pdpr[key], parts = [];
  if (v && typeof v === 'object' && Array.isArray(v.ranges) && v.ranges.length) parts.push('waktu ' + v.ranges.map(r => r[0] === r[1] ? r[0] : r[0] + '-' + r[1]).join(', '));
  if (v && typeof v === 'object' && v.note) parts.push(v.note);
  return (c ? c.short || c.name : key) + (parts.length ? ' (' + parts.join('; ') + ')' : '');
}
function pdList() { return Object.keys(A.pdpr).filter(k => A.M.classes.some(c => c.key === k)).map(pdText); }
function teachUnitsOn(t, di) {
  if (di < 0) return 0;
  let n = 0;
  A.M.tSched[t.id][di].forEach((lids, p) => { if (lids.some(l => { const L = A.M.lessons[l]; return L.classIds.length && !pdAt(L, p); })) n++; });
  return n;
}
function cancelAtT(i, p) {
  const ctx = A.ctx, t = A.M.teachers[i], m = A.M.tSched[t.id][ctx.day], lids = m && (m.get ? m.get(p) : m[p]);
  return !!(lids && lids.some(l => { const L = A.M.lessons[l]; return L.classIds.length && ctx.isPdprAt(L, p); }));
}
function renderChips() {
  const el = $('#chips'); if (!el) return;
  const di = dayIdx(A.date), f = Parse.norm(A.filter);
  el.innerHTML = A.M.teachers.filter(t => !f || t.key.indexOf(f) >= 0).map(t => {
    const on = !!A.absent[t.key], n = teachUnitsOn(t, di);
    return '<label class="chip' + (on ? ' on' : '') + (n === 0 && !on ? ' dim' : '') + '" title="' + esc(t.name) + '"><input type="checkbox" data-abs="' + esc(t.key) + '"' + (on ? ' checked' : '') + '>' + esc(t.short || t.name) + '<small>' + n + '</small></label>';
  }).join('') || '<span class="muted small">Tiada guru sepadan.</span>';
  $('#absCount').textContent = Object.keys(A.absent).length + ' guru dipilih. Nombor kecil ialah bilangan waktu mengajar pada hari itu.';
  const am = $('#absMeta'); if (am) am.textContent = dateLabel(A.date) + ' | ' + Object.keys(A.absent).length + ' guru tidak hadir';
}
function pdNorm(key) {
  const v = A.pdpr[key];
  if (v && typeof v === 'object' && Array.isArray(v.ranges) && v.ranges.length) return { part: true, ranges: v.ranges, note: v.note || '' };
  return { part: false, ranges: [], note: (v && typeof v === 'object' && v.note) || '' };
}
function pdSet(key, part, ranges, note) { A.pdpr[key] = part ? { ranges, note: note || '' } : (note ? { full: true, note } : 1); }
function pdSig() { const o = {}; Object.keys(A.pdpr).forEach(k => { const n = pdNorm(k); o[k] = n.part ? n.ranges : 1; }); return o; }
function renderPdList() {
  const el = $('#pdprList'); if (!el) return;
  const keys = Object.keys(A.pdpr).filter(k => A.M.classes.some(c => c.key === k));
  const NP = A.M.NP;
  const opts = sel => A.M.periods.map(p => '<option value="' + p.n + '"' + (p.n === sel ? ' selected' : '') + '>' + p.n + ' (' + fmt(p.start) + ')</option>').join('');
  const modeSel = (part, attr) => '<select ' + attr + ' aria-label="Tempoh"><option value="full"' + (!part ? ' selected' : '') + '>Sepanjang hari</option><option value="part"' + (part ? ' selected' : '') + '>Waktu tertentu</option></select>';
  const b = A.pdb || (A.pdb = { part: true, from: 1, to: Math.min(4, NP), note: '' });
  let h = '';
  if (keys.length >= 2) h += '<div class="pd-bulk"><b>Tetapkan sekali untuk semua ' + keys.length + ' kelas dipilih</b><div class="pd-bl">' + modeSel(b.part, 'data-pb="mode"') +
    (b.part ? '<div class="pd-r"><select data-pb="from" aria-label="Dari waktu">' + opts(b.from) + '</select><span class="small muted">hingga</span><select data-pb="to" aria-label="Hingga waktu">' + opts(b.to) + '</select></div>' : '') +
    '<input type="text" data-pb="note" placeholder="Sebab / program (pilihan)" value="' + esc(b.note) + '"><button class="btn small primary" data-act="pdBulk">Guna pada semua</button></div></div>';
  h += keys.map(key => {
    const c = A.M.classes.find(x => x.key === key), n = pdNorm(key);
    return '<div class="pd-item" data-key="' + esc(key) + '"><span class="nm">' + esc(c.name) + '</span>' + modeSel(n.part, 'data-pf="mode"') +
      (n.part ? '<div class="pd-ranges">' + n.ranges.map((r, ri) => '<div class="pd-r"><select data-pf="from" data-ri="' + ri + '" aria-label="Dari waktu">' + opts(r[0]) + '</select><span class="small muted">hingga</span><select data-pf="to" data-ri="' + ri + '" aria-label="Hingga waktu">' + opts(r[1]) + '</select>' +
        (n.ranges.length > 1 ? '<button class="btn small ghost pd-x" data-act="pdRmR" data-key="' + esc(key) + '" data-ri="' + ri + '" aria-label="Buang julat" title="Buang julat">&times;</button>' : '') + '</div>').join('') +
        '<button class="btn small ghost" data-act="pdAddR" data-key="' + esc(key) + '">+ Tambah julat</button></div>' : '') +
      '<input type="text" data-pf="note" placeholder="Sebab / program (pilihan)" value="' + esc(n.note) + '">' +
      '<button class="btn small" data-act="rmPd" data-key="' + esc(key) + '" aria-label="Buang">Buang</button></div>';
  }).join('');
  el.innerHTML = h;
}
function renderCChips() {
  const el = $('#cchips'); if (!el) return;
  const f = Parse.norm(A.cfilter);
  el.innerHTML = A.M.classes.filter(c => !f || c.key.indexOf(f) >= 0 || Parse.norm(c.name).indexOf(f) >= 0).map(c => {
    const on = !!A.pdpr[c.key];
    return '<label class="chip' + (on ? ' on' : '') + '" title="' + esc(c.name) + '"><input type="checkbox" data-pdpr="' + esc(c.key) + '"' + (on ? ' checked' : '') + '>' + esc(c.short || c.name) + '</label>';
  }).join('') || '<span class="muted small">Tiada kelas sepadan.</span>';
  $('#pdprCount').textContent = Object.keys(A.pdpr).length + ' kelas dipilih.';
  renderPdList();
  const pm = $('#pdprMeta'); if (pm) pm.textContent = Object.keys(A.pdpr).length ? Object.keys(A.pdpr).length + ' kelas dipilih' : 'tiada';
}
function renderAbsent() {
  const el = $('#absentList'); if (!el) return;
  const NP = A.M.NP;
  const opts = (sel) => A.M.periods.map(p => '<option value="' + p.n + '"' + (p.n === sel ? ' selected' : '') + '>' + p.n + ' (' + fmt(p.start) + ')</option>').join('');
  el.innerHTML = Object.entries(A.absent).map(([key, v]) => {
    const t = A.M.teachers.find(x => x.key === key);
    const full = v.from === 1 && v.to === NP;
    return '<div class="absent-item" data-key="' + esc(key) + '"><span class="nm">' + esc(t.name) + '</span>' +
      '<select data-af="reason" aria-label="Sebab">' + REASONS.map(r => '<option' + (r === v.reason ? ' selected' : '') + '>' + r + '</option>').join('') + '</select>' +
      '<select data-af="mode" aria-label="Tempoh"><option value="full"' + (full ? ' selected' : '') + '>Sepanjang hari</option><option value="part"' + (!full ? ' selected' : '') + '>Sebahagian hari</option></select>' +
      (full ? '' : '<div class="trange"><select data-af="from" aria-label="Dari waktu">' + opts(v.from) + '</select><span class="small muted">hingga</span><select data-af="to" aria-label="Hingga waktu">' + opts(v.to) + '</select></div>') +
      '<input type="text" data-af="note" placeholder="Catatan (pilihan)" value="' + esc(v.note) + '">' +
      '<button class="btn small" data-act="rmAbsent" data-key="' + esc(key) + '" aria-label="Buang">Buang</button></div>';
  }).join('') || '<div class="empty small">Belum ada guru dipilih. Tandakan nama guru di sebelah kiri.</div>';
}
function relSig() {
  if (!A.M) return '';
  return JSON.stringify([A.date, A.closed, A.absent, pdSig(), A.trades.filter(t => t.date === A.date), A.settings, cumulative(), A.M.teachers.length, A.M.lessons.length]);
}
/* Jadual dijana sendiri setiap kali input berubah (baris dikunci dikekalkan) */
function autoGen() {
  clearTimeout(A._ag);
  A._ag = setTimeout(() => {
    if (!A.M) return;
    if (A._sigM === A.M && A.sig === relSig() && (A.rows || A.sig === A.sigEmpty)) return;
    generate(true, true);
  }, 120);
}
function markStale() { autoGen(); }

function generate(keep, silent, forceLocks) {
  if (!A.M) return;
  if (!silent) window.track && window.track('jana_relief', { regen: keep ? 1 : 0 });
  const di = dayIdx(A.date);
  const sig = relSig(); A.sig = sig; A._sigM = A.M;
  const clear = () => { A.rows = null; A.skipped = []; if (A.locks && A.locks.length) { A.locks = []; saveToday(); } A.sigEmpty = sig; A.stale = false; renderResult(); };
  if (di < 0) { if (silent) return clear(); toast('Tarikh ini jatuh pada hujung minggu.'); return; }
  const entries = Object.entries(A.absent).map(([key, v]) => Object.assign({ key }, v));
  const dayTrades = A.trades.filter(t => t.date === A.date);
  if (!entries.length && !dayTrades.length && !silent) { toast('Pilih sekurang-kurangnya seorang guru yang tidak hadir, atau masukkan jual beli untuk tarikh ini.'); return; }
  let locks = forceLocks ? forceLocks.slice() : (keep ? (A.rows ? rowsLocks() : (A.locks || []).slice()) : []);
  { const ab = new Set(entries.map(e => e.key)), bad = locks.filter(l => l.assign.type === 'T' && ab.has(l.assign.key));
    if (bad.length) { locks = locks.filter(l => !bad.includes(l)); toast(bad.length + ' kunci dilepaskan kerana guru itu kini tidak hadir.'); } }
  if (!keep) A.locks = [];
  A.ctx = Engine.createContext(A.M, A.settings, cumulative(), di, entries, A.pdpr, dayTrades);
  A.ctx.closed = new Set(A.closed || []);
  const res = Engine.generate(A.ctx, locks);
  A.dirty = false; A.rows = res.rows; A.skipped = res.skipped || []; A.takeovers = res.takeovers || []; A.tradeRows = res.trades || []; A.auto = res.auto; A.achieved = res.achieved; A.info = res.info; A.stats = res.stats; A.stale = false; A.saved = false; A.rowsDate = A.date; A.sigEmpty = null;
  renderResult();
  if (!silent && !res.rows.length && !A.takeovers.length && !A.tradeRows.length) toast('Tiada pelajaran yang perlu diganti pada hari ini bagi guru yang dipilih.');
}
function cumulative() {
  const out = {}, ym = A.date.slice(0, 7);
  A.history.forEach(h => {
    if (h.date === A.date) return;
    if (A.settings.historyWindow === 'month' && h.date.slice(0, 7) !== ym) return;
    h.rows.forEach(r => { out[r.key] = (out[r.key] || 0) + r.units; });
  });
  return out;
}
const tLabel = r => fmt(A.M.periodByN[r.p1].start) + ' - ' + fmt(A.M.periodByN[r.p2].end);
const wLabel = r => 'Waktu ' + (r.p1 === r.p2 ? r.p1 : r.p1 + '-' + r.p2);
const tName = key => { const t = A.M.teachers.find(x => x.key === key); return t ? t.name : key; };

function rowTools(r) {
  const i = A.rows.indexOf(r), n = A.rows[i + 1];
  let h = '';
  if (r.len > 1) h += '<button class="btn small" data-act="splitRow" data-row="' + esc(r.id) + '" title="Tetapkan guru berbeza bagi setiap waktu">Pecah ikut waktu (' + r.len + ' waktu)</button> ';
  if (n && n.lid === r.lid && n.day === r.day && n.p1 === r.p2 + 1) h += '<button class="btn small" data-act="mergeRow" data-row="' + esc(r.id) + '" title="Gabungkan dengan baris waktu seterusnya">Gabung dengan waktu ' + n.p1 + (n.p2 > n.p1 ? '-' + n.p2 : '') + '</button>';
  return h ? '<div class="row" style="gap:6px;margin-top:6px">' + h + '</div>' : '';
}
function rowSelect(r) {
  const cands = Engine.candidatesFor(A.ctx, A.rows, r.id);
  const cur = r.assign.type === 'T' ? r.assign.key : r.assign.type;
  const o = (c) => '<option value="' + esc(c.key) + '"' + (cur === c.key ? ' selected' : '') + '>' + esc(c.name) + ' [ajar ' + c.teach + (c.relief ? ' + relief ' + c.relief : '') + ']' + (c.ok && c.why ? ' (' + esc(c.why.split(', ').slice(0, 1).join(', ')) + ')' : (!c.ok ? ' (' + esc(c.why) + ')' : '')) + '</option>';
  return '<select class="sel" data-row="' + esc(r.id) + '" aria-label="Guru ganti"><option value="NONE"' + (cur === 'NONE' ? ' selected' : '') + '>Belum ditetapkan</option>' +
    '<option value="PK"' + (cur === 'PK' ? ' selected' : '') + '>PK (pembelajaran kendiri)</option>' +
    '<optgroup label="Guru yang sesuai">' + cands.filter(c => c.ok).map(o).join('') + '</optgroup>' +
    '<optgroup label="Tidak sesuai (akan diberi amaran)">' + cands.filter(c => !c.ok).map(o).join('') + '</optgroup></select>';
}
function teacherItems() {
  const by = new Map();
  const add = (key, item) => { (by.get(key) || by.set(key, []).get(key)).push(item); };
  A.rows.forEach(r => { if (r.assign.type === 'T') add(r.assign.key, { p1: r.p1, p2: r.p2, len: r.len, kind: 'Relief', cls: r.classNames.join(', ') + (r.groupNames.length ? ' (' + r.groupNames.join(', ') + ')' : ''), subj: r.subjectShort, note: 'ganti ' + r.absent.map(a => a.name).join(', ') }); });
  A.tradeRows.filter(k => !k.invalid).forEach(k => add(k.buyer.key, { p1: k.p1, p2: k.p2, len: k.len, kind: 'Jual beli', cls: k.classNames.join(', '), subj: k.subjectShort, note: 'beli daripada ' + k.seller.name }));
  A.takeovers.forEach(k => k.cover.forEach(c => add(c.key, { p1: k.p1, p2: k.p2, len: k.len, kind: 'Ajar seluruh kelas', cls: k.classNames.join(', '), subj: k.subjectShort, note: tkAbs(k) + ' tidak hadir' })));
  return [...by.entries()].map(([key, items]) => ({ key, name: tName(key), items: items.sort((a, b) => a.p1 - b.p1) })).sort((a, b) => a.name.localeCompare(b.name));
}
function renderResult() {
  const el = $('#result'); if (!el) return;
  if (!A.rows) { el.innerHTML = '<div class="empty">' + (A.M && dayIdx(A.date) < 0 ? 'Tarikh ini jatuh pada hujung minggu, tiada jadual relief.' : (A.M ? 'Pilih guru yang tidak hadir. Jadual relief akan muncul di sini secara automatik.' : 'Muat naik data jadual (butang Data) untuk bermula.')) + '</div>'; return; }
  syncLocks();
  const gw0 = $('.gridwrap'), keep = gw0 ? [gw0.scrollLeft, gw0.scrollTop] : null, wy = window.scrollY;
  const c = A.stats.counts;
  let h = '';
  if (A.stale) h += '<div class="banner warn">Senarai guru tidak hadir telah berubah selepas relief dijana. Tekan <b>Jana relief</b> untuk mengemas kini.</div>';
  h += '<section class="panel"><div class="panel-head"><h2>4. Jadual relief, ' + esc(dateLabel(A.date)) + '</h2><span class="small muted">' + esc(SCHOOL) + '</span></div>' +
    (Object.keys(A.absent).length || A.tradeRows.length ? '<div class="stats">' + stat(c.total, 'Blok perlu diganti') + stat(c.teacher, 'Diganti guru', 'good') + stat(c.pk, 'PK', c.pk ? 'pkc' : '') + stat(c.none, 'Tiada guru', c.none ? 'bad' : '') + stat(c.units, 'Jumlah waktu (30 min)') + '</div>' : '');
  if (A.achieved && A.stats.perTeacher.length) {
    h += '<div class="banner info small"><b>Beban maksimum hari ini</b> (guru yang diberi relief): jumlah mengajar + relief paling banyak <b>' + A.achieved.maxTotal + ' waktu</b>, mengajar berturut-turut paling banyak <b>' + A.achieved.maxRun + ' waktu</b> (' + (A.achieved.maxRun * 30 / 60).toString().replace('.', ',') + ' jam).' +
      (A.auto ? ' Had yang dipilih sistem: jumlah sehari tidak melebihi ' + A.auto.total + ' waktu, berturut-turut tidak melebihi ' + A.auto.run + ' waktu.' : (A.settings.autoCap !== false ? ' Hari ini terlalu ramai guru tidak hadir untuk mengetatkan had, jadi had biasa digunakan.' : '')) + '</div>';
  }
  A.info.forEach(t => { h += '<div class="banner info small">' + esc(t) + '</div>'; });
  if ((A.closed || []).length) h += '<div class="banner info small"><b>Waktu ditutup: ' + A.closed.join(', ') + '.</b> ' + (A.skipped.length ? A.skipped.length + ' blok kelas pada waktu ini tidak diganti kerana sudah terlepas, tetapi tetap disenaraikan dalam WhatsApp, cetakan dan PDF.' : 'Tiada relief baharu diberikan pada waktu ini.') + '</div>';
  if (c.none) h += '<div class="banner err small"><b>' + c.none + ' blok belum ada guru ganti.</b> Lajur berwarna merah dalam grid di bawah menunjukkan waktu yang perlu ditetapkan. Tekan sel kosong guru yang lapang pada lajur itu untuk memilihnya, atau tandakan kelas yang boleh PK dalam Tetapan.</div>';
  if (!A.rows.length && !A.skipped.length) h += '<div class="empty">' + (A.takeovers.length || A.tradeRows.length ? 'Tiada relief diperlukan, hanya guru kongsi kelas di bawah yang perlu dimaklumkan.' : (Object.keys(A.absent).length || A.trades.some(t => t.date === A.date) ? 'Tiada pelajaran yang perlu diganti.' : 'Belum ada guru tidak hadir. Grid di bawah menunjukkan jadual mengajar semua guru pada hari ini. Pilih guru tidak hadir untuk melihat relief diisi di sini.')) + '</div>';
  h += '</section>';
  h += gridHtml();
  if (A.tradeRows.length) {
    h += foldSec('trade', 'Jual beli kelas hari ini (tiada relief)', '', '<p class="small muted" style="margin:0">Penjual kosong pada waktu itu (boleh diberi relief), pembeli mengajar kelas tersebut.</p><div class="tablewrap"><table><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru yang menjual</th><th>Guru yang membeli (masuk kelas)</th></tr></thead><tbody>' +
      A.tradeRows.map(k => '<tr><td class="time">' + (k.invalid ? '-' : tLabel(k) + '<span class="sub">' + wLabel(k) + '</span>') + '</td><td><b>' + esc(k.classNames.join(', ')) + '</b></td><td>' + esc(k.subjectShort) + '</td><td>' + esc(k.seller.name) + '</td><td><b>' + esc(k.buyer.name) + '</b>' + k.warns.map(w => '<span class="iss warn">' + esc(w) + '</span>').join('') + '</td></tr>').join('') + '</tbody></table></div>', true);
  }
  if (A.takeovers.length) {
    h += foldSec('tk', 'Guru kongsi kelas (tiada relief)', '', '<p class="small muted" style="margin:0">Rakan sekongsi tidak hadir, jadi guru di bawah mengajar seluruh kelas. Mereka dimasukkan dalam senarai cetak dan WhatsApp supaya dimaklumkan.</p><div class="tablewrap"><table><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru tidak hadir</th><th>Guru yang ajar seluruh kelas</th></tr></thead><tbody>' +
      A.takeovers.map(k => '<tr><td class="time">' + tLabel(k) + '<span class="sub">' + wLabel(k) + '</span></td><td><b>' + esc(k.classNames.join(', ')) + '</b></td><td>' + esc(k.subjectShort) + '</td><td>' + esc(tkAbs(k)) + '</td><td><b>' + esc(tkWho(k)) + '</b></td></tr>').join('') + '</tbody></table></div>', true);
  }
  if (A.rows.length || A.skipped.length) {
    h += loadsHtml();
    let t = '<div class="tablewrap"><table><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru tidak hadir</th><th style="min-width:250px">Guru ganti</th><th>Kunci</th></tr></thead><tbody>';
    allRows().forEach(r => {
      if (r.assign.type === 'LEPAS') { t += '<tr class="st-lps"><td class="time">' + tLabel(r) + '<span class="sub">' + wLabel(r) + '</span></td><td><b>' + esc(r.classNames.join(', ')) + '</b></td><td>' + esc(r.subjectShort) + '<span class="sub">' + esc(r.subject) + '</span></td><td>' + r.absent.map(a => esc(a.name) + '<span class="sub">' + esc(a.reason) + '</span>').join('') + '</td><td><i class="muted">Waktu terlepas, tiada guru ganti</i></td><td></td></tr>'; return; }
      const cls = r.assign.type === 'PK' ? 'st-pk' : (r.assign.type === 'NONE' ? 'st-none' : '');
      t += '<tr class="' + cls + '"><td class="time">' + tLabel(r) + '<span class="sub">' + wLabel(r) + '</span></td>' +
        '<td><b>' + esc(r.classNames.join(', ')) + '</b>' + (r.groupNames.length ? '<span class="sub">' + esc(r.groupNames.join(', ')) + '</span>' : '') + '</td>' +
        '<td>' + esc(r.subjectShort) + '<span class="sub">' + esc(r.subject) + '</span></td>' +
        '<td>' + r.absent.map(a => esc(a.name) + '<span class="sub">' + esc(a.reason) + (a.note ? ', ' + esc(a.note) : '') + '</span>').join('') + '</td>' +
        '<td>' + rowSelect(r) + rowTools(r) + (r.tags.length ? '<span class="sub">' + esc(r.tags.slice(0, 3).join(' | ')) + '</span>' : '') +
        r.issues.map(i => '<span class="iss ' + i.level + '">' + esc(i.text) + '</span>').join('') + '</td>' +
        '<td><label class="sw"><input type="checkbox" data-lock="' + esc(r.id) + '"' + (r.locked ? ' checked' : '') + ' aria-label="Kunci baris"></label></td></tr>';
    });
    t += '</tbody></table></div><p class="small muted">Menukar guru secara manual akan mengunci baris tersebut. Baris dikunci dikekalkan apabila anda menekan Jana semula. Perubahan di sini dan di grid sentiasa sama.</p>';
    h += foldSec('rows', 'Senarai penggantian (masa, kelas, subjek, guru ganti, kunci)', '<span class="meta">' + (A.rows.length + A.skipped.length) + ' baris' + (c.none ? ', ' + c.none + ' belum ada guru' : '') + '</span>', t, false);
  }
  if (A.rows.length || A.skipped.length || A.takeovers.length || A.tradeRows.length) h += exportHtml();
  el.innerHTML = h;
  const gw1 = $('.gridwrap'); if (keep && gw1) { gw1.scrollLeft = keep[0]; gw1.scrollTop = keep[1]; }
  if (Math.abs(window.scrollY - wy) > 2) window.scrollTo(0, wy);
}

function restSet() {
  const M = A.M, ctx = A.ctx, rest = new Set();
  Object.keys(M.lessonDays).forEach(lid => { const L = M.lessons[lid], sj = M.sById[L.subjectId]; if (sj && sj.key === 'REHAT' && L.classIds.length && !L.teacherIds.length) { const ps = M.lessonDays[lid][ctx.day]; if (ps) ps.forEach(p => rest.add(p)); } });
  return rest;
}
function gridHtml() {
  const ctx = A.ctx, M = A.M, NP = M.NP, T = M.teachers;
  const relief = T.map(() => new Array(NP + 2).fill(null));
  const pkCell = T.map(() => new Array(NP + 2).fill(null));
  const lkCell = T.map(() => new Array(NP + 2).fill(false));
  const needP = {}, rowsAtP = {};
  A.rows.forEach(r => {
    for (let p = r.p1; p <= r.p2; p++) { (rowsAtP[p] = rowsAtP[p] || []).push(r); if (r.assign.type === 'NONE') needP[p] = (needP[p] || 0) + 1; }
    if (r.assign.type === 'PK') r.absent.forEach(ab => { const ai = ctx.idx[ab.key]; if (ai == null) return; for (let p = r.p1; p <= r.p2; p++) { pkCell[ai][p] = r.classNames.join('/'); if (r.locked) lkCell[ai][p] = true; } });
    if (r.assign.type !== 'T') return; const i = ctx.idx[r.assign.key]; if (i == null) return;
    for (let p = r.p1; p <= r.p2; p++) { relief[i][p] = r.classNames.join('/'); if (r.locked) lkCell[i][p] = true; }
  });
  const maxRun = A.settings.maxRun;
  const rest = restSet();
  const onlyRel = A.gridOnly;
  const gotRelief = i => relief[i].some(Boolean);
  const absentI = new Set(ctx.absent.map(a => a.i));
  let list = T.map((t, i) => i).filter(i => ctx.tcfg[i].relief || gotRelief(i) || absentI.has(i));
  if (onlyRel) list = list.filter(gotRelief);
  list.sort((a, b) => (gotRelief(b) - gotRelief(a)) || T[a].name.localeCompare(T[b].name));
  const nNeed = Object.keys(needP).length;
  const colSt = p => (A.closed || []).includes(p) ? 'on' : 'off';
  const colOn = {}; for (let p = 1; p <= NP; p++) colOn[p] = colSt(p) === 'on';
  const LKS = { part: '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 5.6-1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', on: '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>', off: '<svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M5 7V5a3 3 0 0 1 5.6-1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>' };
  let h = '<div class="panel-head" style="margin:0"><label class="small"><input type="checkbox" data-gridonly' + (onlyRel ? ' checked' : '') + '> Guru yang dapat relief sahaja</label></div>' +
    '<p class="small muted" style="margin:0"><b>Boleh diubah terus:</b> tekan sel hijau untuk menukar atau membuang guru ganti, atau tekan sel kosong seorang guru untuk menjadikannya guru ganti pada waktu itu' + (nNeed ? '. <b style="color:var(--err)">Lajur merah</b> ialah waktu yang belum ada guru ganti' : '') + '. Garis merah di bawah sel bermaksud beban guru itu melebihi ' + maxRun + ' waktu setara.</p>' +
    '<div class="glegend"><span><i class="gc m"></i>Mengajar</span><span><i class="gc r"></i>Relief (kelas)</span><span><i class="gc x"></i>Tidak hadir</span><span><i class="gc o"></i>Rehat, tugas, time-off</span><span><i class="gc bt"></i>Kelas dibatalkan</span><span class="lgk"><svg viewBox="0 0 16 16" width="11" height="11" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5 7V5a3 3 0 0 1 6 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/></svg> Dikunci</span><span><i style="background:var(--bg)"></i>Kosong (boleh dipilih)</span><span><i class="gc need"></i>Perlu guru</span><span><i style="box-shadow:inset 0 -3px 0 var(--err)"></i>Beban terlalu tinggi</span></div>' +
    relControls() +
    '<div class="gridwrap"><table class="grid"><thead><tr><th class="tn">Guru</th>' +
    M.periods.map(p => { const cs = colSt(p.n); return '<th class="' + (needP[p.n] ? 'need' : '') + (cs === 'on' ? ' lkon fr cl cl-top' : '') + '"' + (needP[p.n] ? ' title="' + needP[p.n] + ' kelas belum ada guru ganti"' : '') + '>' + p.n + '<small>' + fmt(p.start) + '</small>' + (cs ? '<button class="lkb ' + cs + '" data-lockcol="' + p.n + '" title="' + (cs === 'on' ? 'Buka semula waktu ' + p.n : 'Tutup waktu ' + p.n + ' (sudah terlepas, tiada relief diperlukan)') + '" aria-label="Tutup waktu ' + p.n + '">' + LKS[cs] + '</button>' : '') + '</th>'; }).join('') + '<th>Ajar</th><th>Relief</th><th title="Beban puncak sepanjang hari (waktu setara)">Puncak</th></tr></thead><tbody>';
  list.forEach((i, li) => {
    const base = ctx.base, cells = [], run = [];
    for (let p = 1; p <= NP; p++) run[p] = !!(base.work[i][p] || relief[i][p]);
    const wk = Uint8Array.from(run.map(v => v ? 1 : 0));
    const F = Engine.fatigueTrace(wk, NP, A.settings.recovery);
    const long = F.map((f, p) => !!(p >= 1 && p <= NP && run[p] && f > maxRun));
    const mx = Math.max(0, ...F);
    let ajar = 0, rel = 0;
    for (let p = 1; p <= NP; p++) {
      let cls = 'gc', txt = '', tip = '', k = 'b';
      const why = base.why[i][p] || '';
      if (relief[i][p]) { cls += ' r'; txt = relief[i][p]; tip = 'Relief ' + relief[i][p] + ' (tekan untuk menukar)'; rel++; k = 'r'; }
      else if (pkCell[i][p]) { cls += ' pp'; txt = 'PK ' + pkCell[i][p]; tip = 'Kelas ' + pkCell[i][p] + ' diisi PK (tekan untuk menukar)'; k = 'pk'; }
      else if (why === 'Tidak hadir') { cls += ' x'; txt = 'X'; tip = 'Tidak hadir'; }
      else if (base.work[i][p]) { cls += ' m'; ajar++; tip = why; txt = why.replace(/^Mengajar /, '').replace(/ \(.*$/, ''); }
      else if (base.busy[i][p]) { cls += ' o'; tip = why; txt = /^Rehat/.test(why) ? 'R' : (/^Time-off/.test(why) ? 'T' : 'tugas'); }
      else if (rest.has(p)) { cls += ' o'; tip = 'Waktu rehat murid'; txt = 'R'; }
      else if (cancelAtT(i, p)) { cls += ' bt'; txt = 'Batal'; tip = 'Kelas dibatalkan, guru lapang'; if (rowsAtP[p]) { cls += ' pick'; k = 'f'; tip += ' (tekan untuk menjadikan guru ini pengganti)'; if (needP[p]) txt = '+'; } }
      else if (rowsAtP[p]) { cls += ' pick'; k = 'f'; tip = 'Tekan untuk menjadikan guru ini pengganti'; if (needP[p]) txt = '+'; }
      if (lkCell[i][p]) cls += ' lkd';
      if (colOn[p]) cls += ' fr cl' + (li === list.length - 1 ? ' cl-bot' : '');
      if (long[p]) cls += ' long';
      if (needP[p]) cls += ' need';
      cells.push('<td class="' + cls + '" data-gi="' + i + '" data-gp="' + p + '" data-gk="' + k + '" title="' + esc(T[i].name + ' | waktu ' + p + (tip ? ' | ' + tip : '')) + '">' + esc(txt) + '</td>');
    }
    h += '<tr><td class="tn" title="' + esc(T[i].name) + '"><span class="tnn">' + esc(T[i].name) + '</span></td>' + cells.join('') +
      '<td class="gc">' + ajar + '</td><td class="gc"><b>' + rel + '</b></td><td class="gc"' + (mx > maxRun ? ' style="color:var(--err);font-weight:700"' : '') + '>' + mx + '</td></tr>';
  });
  h += '</tbody></table></div>';
  return foldSec('grid', 'Paparan grid beban guru', nNeed ? '<span class="pill err">' + nNeed + ' waktu perlu guru</span>' : '<span class="meta">interaktif</span>', h, true);
}

/* ---- Grid interaktif: tukar guru ganti terus pada sel ---- */
function splitAt(rows, r, p) {
  const mk = (a, b) => Object.assign({}, r, { id: r.lid + '|' + r.day + '|' + a, p1: a, p2: b, len: b - a + 1, issues: [], tags: r.tags.slice() });
  const parts = [];
  if (p > r.p1) parts.push(mk(r.p1, p - 1));
  const piece = mk(p, p); parts.push(piece);
  if (p < r.p2) parts.push(mk(p + 1, r.p2));
  const out = rows.slice(); out.splice(rows.indexOf(r), 1, ...parts);
  return { rows: out, piece };
}
const sameAsg = (a, b) => a.type === b.type && (a.type !== 'T' || a.key === b.key);
function mergeAround(pc) {
  const can = (a, b) => a && b && a !== b && a.lid === b.lid && a.day === b.day && a.p2 + 1 === b.p1 && sameAsg(a.assign, b.assign) && !!a.locked === !!b.locked;
  let cur = pc;
  const prev = A.rows.find(x => can(x, cur));
  if (prev) { const m = Object.assign({}, prev, { p2: cur.p2, len: prev.len + cur.len, issues: [] }); A.rows.splice(A.rows.indexOf(cur), 1); A.rows[A.rows.indexOf(prev)] = m; cur = m; }
  const next = A.rows.find(x => can(cur, x));
  if (next) { const m = Object.assign({}, cur, { p2: next.p2, len: cur.len + next.len, issues: [] }); A.rows.splice(A.rows.indexOf(next), 1); A.rows[A.rows.indexOf(cur)] = m; }
}
function applyGrid(r, p, val) {
  const s = splitAt(A.rows, r, p); A.rows = s.rows;
  const pc = s.piece; pc.assign = val; pc.locked = val.type !== 'NONE';
  pc.tags = val.type === 'T' ? ['Ditetapkan manual'] : (val.type === 'PK' ? ['PK ditetapkan manual'] : []);
  mergeAround(pc);
  A.rows.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  A.stats = Engine.validate(A.ctx, A.rows).stats; A.saved = false; A.dirty = true; renderResult();
}
/* ---- Kunci dari grid: sel (satu waktu), baris (guru), lajur (waktu) ---- */
function mergeAll() {
  const can = (a, b) => a !== b && a.lid === b.lid && a.day === b.day && a.p2 + 1 === b.p1 && sameAsg(a.assign, b.assign) && !!a.locked === !!b.locked;
  let ch = true;
  while (ch) {
    ch = false;
    for (const a of A.rows) { const b = A.rows.find(x => can(a, x)); if (b) { const m = Object.assign({}, a, { p2: b.p2, len: a.len + b.len, issues: [] }); A.rows.splice(A.rows.indexOf(b), 1); A.rows[A.rows.indexOf(a)] = m; ch = true; break; } }
  }
  A.rows.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
}
const lockable = r => r.assign.type === 'T' || r.assign.type === 'PK';
function afterLock() { A.dirty = true; mergeAll(); A.stats = Engine.validate(A.ctx, A.rows).stats; renderResult(); }
function lockPeriod(r, p, on) { const s = splitAt(A.rows, r, p); A.rows = s.rows; s.piece.locked = on; return s.piece; }
function colRows(p) { return A.rows.filter(r => lockable(r) && r.p1 <= p && p <= r.p2); }
function closeLocal(p) {
  // kunci relief sedia ada pada waktu ini, dan tanda kelas yang belum ada guru sebagai terlepas (tanpa mengira semula)
  colRows(p).slice().forEach(r => { if (!r.locked) lockPeriod(r, p, true); });
  A.rows.filter(r => r.assign.type === 'NONE' && r.p1 <= p && p <= r.p2).slice().forEach(r => {
    const s2 = splitAt(A.rows, r, p); A.rows = s2.rows;
    const pc = s2.piece; A.rows.splice(A.rows.indexOf(pc), 1);
    pc.assign = { type: 'LEPAS' }; pc.tags = ['Waktu terlepas']; pc.locked = false; pc.issues = [];
    A.skipped.push(pc);
  });
  A.skipped.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  mergeAll();
  A.stats = Engine.validate(A.ctx, A.rows).stats; A.saved = false; A.dirty = true;
}
function reopenLocal() {
  // agihkan hanya kelas pada waktu yang dibuka semula; semua relief lain dikekalkan
  const rk = r => r.lid + '|' + r.day + '|' + r.p1 + '|' + r.p2;
  const was = new Set(A.rows.filter(r => r.locked).map(rk));
  const all = A.rows.filter(r => r.assign.type !== 'NONE').map(r => ({ lid: r.lid, day: r.day, p1: r.p1, p2: r.p2, assign: JSON.parse(JSON.stringify(r.assign)) }));
  generate(true, true, all);
  A.rows.forEach(r => { if (r.assign.type !== 'NONE') r.locked = was.has(rk(r)); });
  A.stats = Engine.validate(A.ctx, A.rows).stats; A.dirty = true; renderResult();
}
function toggleClosed(p) {
  A.closed = A.closed || [];
  const on = !A.closed.includes(p);
  if (on) A.closed.push(p); else A.closed = A.closed.filter(x => x !== p);
  A.closed.sort((x, y) => x - y);
  saveToday();
  if (!A.rows) generate(true, true);
  else if (on) { if (A.ctx) A.ctx.closed = new Set(A.closed); closeLocal(p); A.sig = relSig(); A._sigM = A.M; renderResult(); }
  else reopenLocal();
  toast(on ? 'Waktu ' + p + ' ditutup. Tiada relief baharu pada waktu ini.' : 'Waktu ' + p + ' dibuka semula.');
}
function toggleLockCell(r, p) {
  const on = !r.locked; lockPeriod(r, p, on); afterLock(); toast(on ? 'Waktu ' + p + ' dikunci.' : 'Kunci waktu ' + p + ' dibuka.');
}
function pickModal(title, sub, groups) {
  const reg = A._pick = [];
  let h = '<div class="overlay" data-act="closeModal"><div class="modal pick" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" data-stop="1"><div class="panel-head"><h2>' + esc(title) + '</h2><button class="btn small" data-act="closeModal">Batal</button></div>' + (sub ? '<p class="small muted" style="margin:0">' + esc(sub) + '</p>' : '');
  groups.forEach(g => {
    if (!g.items.length) return;
    h += (g.label ? '<h3 class="small" style="margin:8px 0 0">' + esc(g.label) + '</h3>' : '') + '<div class="pick-list">' + g.items.map(it => { reg.push(it.fn); return '<button class="pick-item ' + (it.cls || '') + '" data-pick="' + (reg.length - 1) + '"><b>' + esc(it.label) + '</b>' + (it.sub ? '<span>' + esc(it.sub) + '</span>' : '') + '</button>'; }).join('') + '</div>';
  });
  $('#modalHost').innerHTML = h + '</div></div>';
}
function whoNow(r) { return r.assign.type === 'T' ? tName(r.assign.key) : (r.assign.type === 'PK' ? 'PK' : 'belum ada guru'); }
function gridCell(i, p, k) {
  const T = A.M.teachers, ctx = A.ctx;
  if (k === 'b') { const w = ctx.base.why[i][p]; toast(T[i].name + ', waktu ' + p + (w ? ': ' + w : ': tidak boleh dipilih')); return; }
  const info = (r) => r.classNames.join(', ') + ' (' + r.subjectShort + ')';
  const candLine = (c) => '[ajar ' + c.teach + (c.relief ? ' + relief ' + c.relief : '') + ']' + (c.ok && c.why ? ' ' + c.why.split(', ')[0] : '');
  if (k === 'pk') {
    const r = A.rows.find(x => x.assign.type === 'PK' && x.absent.some(a => ctx.idx[a.key] === i) && x.p1 <= p && p <= x.p2);
    if (!r) return;
    const s = splitAt(A.rows, r, p), cands = Engine.candidatesFor(ctx, s.rows, s.piece.id);
    const act = [{ label: r.locked ? 'Buka kunci waktu ini' : 'Kunci waktu ini', fn: () => toggleLockCell(r, p) }, { label: 'Kosongkan (belum ada guru ganti)', cls: 'need', fn: () => applyGrid(r, p, { type: 'NONE' }) }];
    pickModal('Waktu ' + p + ': ' + info(r), 'Kini: PK (pembelajaran kendiri). Ganti ' + r.absent.map(a => a.name).join(', ') + '. Pilih guru ganti untuk waktu ini sahaja.', [
      { label: '', items: act },
      { label: 'Guru yang sesuai', items: cands.filter(c => c.ok).map(c => ({ label: c.name, sub: candLine(c), fn: () => applyGrid(r, p, { type: 'T', key: c.key }) })) },
      { label: 'Melebihi had (akan diberi amaran)', items: cands.filter(c => !c.ok && c.canRelief && /^(Had|Jumlah|Melebihi)/.test(c.why)).map(c => ({ label: c.name, sub: c.why, fn: () => applyGrid(r, p, { type: 'T', key: c.key }) })) }
    ]);
    return;
  }
  if (k === 'r') {
    const r = A.rows.find(x => x.assign.type === 'T' && ctx.idx[x.assign.key] === i && x.p1 <= p && p <= x.p2);
    if (!r) return;
    const s = splitAt(A.rows, r, p), cands = Engine.candidatesFor(ctx, s.rows, s.piece.id);
    const act = [{ label: r.locked ? 'Buka kunci waktu ini' : 'Kunci waktu ini', fn: () => toggleLockCell(r, p) }, { label: 'Kosongkan (belum ada guru ganti)', cls: 'need', fn: () => applyGrid(r, p, { type: 'NONE' }) }];
    if (r.pkAllowed) act.push({ label: 'Jadikan PK (pembelajaran kendiri)', fn: () => applyGrid(r, p, { type: 'PK' }) });
    pickModal('Waktu ' + p + ': ' + info(r), 'Kini: ' + T[i].name + '. Ganti ' + r.absent.map(a => a.name).join(', ') + '. Pilih guru lain untuk waktu ini sahaja.', [
      { label: '', items: act },
      { label: 'Guru yang sesuai', items: cands.filter(c => c.ok && c.key !== T[i].key).map(c => ({ label: c.name, sub: candLine(c), fn: () => applyGrid(r, p, { type: 'T', key: c.key }) })) },
      { label: 'Melebihi had (akan diberi amaran)', items: cands.filter(c => !c.ok && c.canRelief && /^(Had|Jumlah|Melebihi)/.test(c.why)).map(c => ({ label: c.name, sub: c.why, fn: () => applyGrid(r, p, { type: 'T', key: c.key }) })) }
    ]);
    return;
  }
  const here = A.rows.filter(r => r.p1 <= p && p <= r.p2 && !(r.assign.type === 'T' && ctx.idx[r.assign.key] === i));
  if (!here.length) { toast('Tiada kelas yang perlu diganti pada waktu ' + p + '.'); return; }
  const key = T[i].key;
  const warnOf = (r) => { const s = splitAt(A.rows, r, p), c = Engine.candidatesFor(ctx, s.rows, s.piece.id).find(x => x.key === key); return c && !c.ok ? c.why : ''; };
  const choose = (r) => { const w = warnOf(r); applyGrid(r, p, { type: 'T', key }); if (w) toast(T[i].name + ': ' + w); };
  if (here.length === 1 && here[0].assign.type === 'NONE') { choose(here[0]); return; }
  const mkItem = (r) => { const w = warnOf(r); return { label: info(r), cls: r.assign.type === 'NONE' ? 'need' : '', sub: 'Ganti ' + r.absent.map(a => a.name).join(', ') + ' | kini: ' + whoNow(r) + (w ? ' | amaran: ' + w : ''), fn: () => choose(r) }; };
  pickModal(T[i].name + ', waktu ' + p, 'Pilih kelas dan subjek yang akan diganti oleh guru ini pada waktu ' + p + '.', [
    { label: 'Belum ada guru ganti', items: here.filter(r => r.assign.type === 'NONE').map(mkItem) },
    { label: 'Sudah ada guru (akan dialihkan kepada ' + T[i].name + ')', items: here.filter(r => r.assign.type !== 'NONE').map(mkItem) }
  ]);
}
function loadsHtml() {
  const cum = cumulative();
  const per = A.stats.perTeacher;
  let h = '';
  if (!per.length) return foldSec('loads', 'Beban guru hari ini', '', '<p class="muted small">Tiada guru ditugaskan.</p>', true);
  h += '<div class="tablewrap"><table><thead><tr><th>Guru</th><th>Mengajar</th><th>Relief</th><th>Jumlah sehari</th><th>Beban puncak</th><th>Rekod terkumpul</th></tr></thead><tbody>';
  per.forEach(t => {
    const overR = t.units > t.max, overT = t.total > t.totalMax;
    h += '<tr><td>' + esc(t.name) + (t.limited ? ' <span class="pill pk">Terhad</span>' : '') + '</td><td class="mono">' + t.teach + '</td>' +
      '<td class="mono"' + (overR ? ' style="color:var(--err);font-weight:700"' : '') + '>' + t.units + (t.max >= 99 ? '' : ' / ' + t.max) + '</td>' +
      '<td><div class="bar" title="' + t.total + ' / ' + t.totalMax + '"><i class="' + (overT ? 'over' : '') + '" style="width:' + Math.min(100, Math.round(t.total / t.totalMax * 100)) + '%"></i></div><span class="small mono">' + t.total + ' / ' + t.totalMax + '</span></td>' +
      '<td class="mono">' + t.maxRun + ' setara' + (t.maxRun > A.settings.maxRun ? ' <span class="pill warn">tinggi</span>' : '') + '</td>' +
      '<td class="mono">' + (cum[t.key] || 0) + ' waktu</td></tr>';
  });
  return foldSec('loads', 'Beban guru hari ini', '<span class="meta">' + per.length + ' guru</span>', h + '</tbody></table></div><p class="small muted">Relief dan jumlah ditunjukkan dalam waktu (30 minit). Rekod terkumpul ialah relief yang telah disimpan (' + (A.settings.historyWindow === 'month' ? 'bulan ini' : 'semua tarikh') + '), tidak termasuk hari ini. Guru dengan rekod rendah diutamakan.</p>', true);
}
function exportHtml() {
  return '<section class="panel"><h2>Hantar dan simpan</h2><div class="sticky-actions">' +
    '<button class="btn" data-act="exWaTime">Salin teks WhatsApp (ikut masa)</button><button class="btn" data-act="exWaTeacher">Salin teks WhatsApp (ikut guru)</button>' +
    '<button class="btn" data-act="exTsv">Salin jadual untuk Excel</button><button class="btn gold" data-act="dlPdf">Muat turun PDF</button><button class="btn" data-act="print">Cetak</button>' +
    '<button class="btn primary" data-act="saveHist">' + (A.saved ? 'Disimpan ke rekod' : 'Simpan ke rekod') + '</button></div>' +
    '<p class="small muted">Tekan Simpan ke rekod selepas jadual muktamad supaya agihan relief hari ini diambil kira pada hari-hari berikutnya.</p></section>';
}

/* semua baris untuk eksport: termasuk kelas pada waktu terlepas (tiada guru ganti) */
function allRows() { return A.rows.concat(A.skipped || []).sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0])); }
const LEPAS_TXT = 'tiada guru ganti (waktu terlepas)';

/* ---------- Eksport teks ---------- */
function pdprLine() { const k = pdList(); return k.length ? '*Kelas dibatalkan (tiada relief):* ' + k.join(', ') + '\n' : ''; }
function absentSummary() { return A.ctx.absent.map(a => a.name + ' (' + a.reason + ')').join('; '); }
const tkWho = k => k.cover.map(c => c.name).join(', ');
const tkAbs = k => k.absent.map(a => a.name).join(', ');
function textByTime() {
  let s = '*JADUAL RELIEF GURU*\n' + dateLabel(A.date) + '\n' + SCHOOL + '\n\n*Guru tidak hadir:* ' + absentSummary() + '\n' + pdprLine();
  let last = '';
  allRows().forEach(r => {
    const k = tLabel(r);
    if (k !== last) { s += '\n*' + k + '* (' + wLabel(r) + ')\n'; last = k; }
    const who = r.assign.type === 'T' ? '*' + tName(r.assign.key) + '*' : (r.assign.type === 'PK' ? '_PK (pembelajaran kendiri)_' : (r.assign.type === 'LEPAS' ? '_' + LEPAS_TXT + '_' : '_belum ditetapkan_'));
    s += '- ' + r.classNames.join(', ') + ' | ' + r.subjectShort + ' | ganti ' + r.absent.map(a => a.name).join(', ') + ' > ' + who + '\n';
  });
  if (A.tradeRows.length) {
    s += '\n*JUAL BELI KELAS (tiada relief)*\n';
    A.tradeRows.filter(k => !k.invalid).forEach(k => { s += '- ' + tLabel(k) + ' | ' + k.classNames.join(', ') + ' | ' + k.subjectShort + ' | ' + k.seller.name + ' jual > *' + k.buyer.name + '* masuk kelas\n'; });
  }
  if (A.takeovers.length) {
    s += '\n*PERHATIAN: guru kongsi kelas (tiada relief, mengajar seluruh kelas)*\n';
    A.takeovers.forEach(k => { s += '- ' + tLabel(k) + ' | ' + k.classNames.join(', ') + ' | ' + k.subjectShort + ' | ' + tkAbs(k) + ' tidak hadir > *' + tkWho(k) + '* ajar seluruh kelas\n'; });
  }
  return s;
}
function textByTeacher() {
  let s = '*JADUAL RELIEF GURU*\n' + dateLabel(A.date) + '\n';
  const m = new Map();
  A.rows.filter(r => r.assign.type === 'T').forEach(r => { (m.get(r.assign.key) || m.set(r.assign.key, []).get(r.assign.key)).push(r); });
  [...m.entries()].sort((a, b) => tName(a[0]).localeCompare(tName(b[0]))).forEach(([k, rs]) => {
    s += '\n*' + tName(k) + '*\n';
    rs.forEach(r => { s += '- ' + tLabel(r) + ' | ' + r.classNames.join(', ') + ' | ' + r.subjectShort + ' (ganti ' + r.absent.map(a => a.name).join(', ') + ')\n'; });
  });
  if (A.tradeRows.length) {
    const tb = new Map();
    A.tradeRows.filter(k => !k.invalid).forEach(k => { (tb.get(k.buyer.key) || tb.set(k.buyer.key, []).get(k.buyer.key)).push(k); });
    s += '\n*JUAL BELI KELAS: guru yang membeli, sila masuk kelas berikut*\n';
    [...tb.entries()].sort((a, b) => tName(a[0]).localeCompare(tName(b[0]))).forEach(([key, ks]) => {
      s += '\n*' + tName(key) + '*\n';
      ks.forEach(k => { s += '- ' + tLabel(k) + ' | ' + k.classNames.join(', ') + ' | ' + k.subjectShort + ' (beli daripada ' + k.seller.name + ')\n'; });
    });
  }
  if (A.takeovers.length) {
    const tm = new Map();
    A.takeovers.forEach(k => k.cover.forEach(c => { (tm.get(c.key) || tm.set(c.key, []).get(c.key)).push(k); }));
    s += '\n*PERHATIAN: guru kongsi kelas yang tidak hadir (tiada relief, anda mengajar seluruh kelas)*\n';
    [...tm.entries()].sort((a, b) => tName(a[0]).localeCompare(tName(b[0]))).forEach(([key, ks]) => {
      s += '\n*' + tName(key) + '*\n';
      ks.forEach(k => { s += '- ' + tLabel(k) + ' | ' + k.classNames.join(', ') + ' | ' + k.subjectShort + ' (' + tkAbs(k) + ' tidak hadir)\n'; });
    });
  }
  const pk = A.rows.filter(r => r.assign.type === 'PK');
  if (pk.length) { s += '\n*Kelas PK (pembelajaran kendiri)*\n'; pk.forEach(r => { s += '- ' + tLabel(r) + ' | ' + r.classNames.join(', ') + ' | ' + r.subjectShort + '\n'; }); }
  const lps = (A.skipped || []);
  if (lps.length) { s += '\n*Waktu terlepas (tiada guru ganti)*\n'; lps.forEach(r => { s += '- ' + tLabel(r) + ' | ' + r.classNames.join(', ') + ' | ' + r.subjectShort + ' (ganti ' + r.absent.map(a => a.name).join(', ') + ')\n'; }); }
  const none = A.rows.filter(r => r.assign.type === 'NONE');
  if (none.length) { s += '\n*Belum ada guru ganti*\n'; none.forEach(r => { s += '- ' + tLabel(r) + ' | ' + r.classNames.join(', ') + ' | ' + r.subjectShort + '\n'; }); }
  return s;
}
function textTsv() {
  const head = ['Masa', 'Waktu', 'Kelas', 'Subjek', 'Guru tidak hadir', 'Sebab', 'Guru ganti'];
  const body = allRows().map(r => [tLabel(r), wLabel(r), r.classNames.join(', '), r.subjectShort, r.absent.map(a => a.name).join(', '), r.absent.map(a => a.reason).join(', '), r.assign.type === 'T' ? tName(r.assign.key) : (r.assign.type === 'PK' ? 'PK' : (r.assign.type === 'LEPAS' ? 'Tiada guru ganti (waktu terlepas)' : ''))]);
  const tk = A.takeovers.map(k => [tLabel(k), wLabel(k), k.classNames.join(', '), k.subjectShort, tkAbs(k), k.absent.map(a => a.reason).join(', '), tkWho(k) + ' (ajar seluruh kelas, tiada relief)']);
  const tb = A.tradeRows.filter(k => !k.invalid).map(k => [tLabel(k), wLabel(k), k.classNames.join(', '), k.subjectShort, k.seller.name, 'Jual beli', k.buyer.name + ' (beli, tiada relief)']);
  return [head].concat(body, tb, tk).map(l => l.join('\t')).join('\n');
}
function buildPrintHtml() {
  const T = (k) => '<td class="tm"><b>' + tLabel(k) + '</b><br><span>' + wLabel(k) + '</span></td>';
  const cls = k => '<td><b>' + esc(k.classNames.join(', ')) + '</b>' + (k.groupNames && k.groupNames.length ? '<br><span>' + esc(k.groupNames.join(', ')) + '</span>' : '') + '</td>';
  const absTd = k => '<td>' + k.absent.map(a => esc(a.name) + '<br><span>(' + esc(a.reason) + ')</span>').join('<div class="asp"></div>') + '</td>';
  const who = r => r.assign.type === 'T' ? '<td class="gn"><b>' + esc(tName(r.assign.key)) + '</b></td>' : (r.assign.type === 'PK' ? '<td class="pkc"><b>PK</b> <span>(pembelajaran kendiri)</span></td>' : (r.assign.type === 'LEPAS' ? '<td class="lps"><b>Tiada guru ganti</b> <span>(waktu terlepas)</span></td>' : '<td class="nn"><b>Belum ada guru ganti</b></td>'));
  const sig = '<td class="sg"></td>';
  const sec = (cl, t, sub) => '<h2 class="' + cl + '">' + t + '</h2>' + (sub ? '<p class="sub">' + sub + '</p>' : '');
  const absSorted = A.ctx.absent.slice().sort((a, b) => a.name.localeCompare(b.name));
  const cuti = '<div class="abl">' + absSorted.map(a => '<div class="ai"><b>' + esc(a.name) + '</b><i>' + esc(a.reason) + '</i></div>').join('') + '</div>';
  const pd = pdList();
  let h = '<div class="ph"><img src="' + location.origin + '/portal-smklajau/gambar/logo-sekolah.png' + '" alt="" onerror="this.remove()"><div><h1>JADUAL RELIEF GURU</h1><p><b>' + SCHOOL + '</b></p></div></div>' +
    '<div class="datebar">' + esc(dateLabel(A.date)) + '</div>' +
    (A.ctx.absent.length ? '<p class="abs abh"><b>Guru tidak hadir</b> <span>' + A.ctx.absent.length + ' orang</span></p>' + cuti : '<p class="abs"><b>Guru tidak hadir:</b> -</p>') + (A.achieved && A.stats.perTeacher.length ? '<p class="abs"><b>Beban maksimum guru ganti:</b> ' + A.achieved.maxTotal + ' waktu sehari (mengajar + relief), berturut-turut paling banyak ' + A.achieved.maxRun + ' waktu.</p>' : '') + (pd.length ? '<p class="abs"><b>Kelas dibatalkan (tiada relief):</b> ' + esc(pd.join(', ')) + '</p>' : '');
  // A. ikut masa
  h += sec('s1', 'A. Jadual relief mengikut masa');
  h += allRows().length ? '<table class="t1"><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru tidak hadir</th><th>Guru ganti</th><th>Tandatangan</th></tr></thead><tbody>' +
    allRows().map(r => '<tr class="' + (r.assign.type === 'PK' ? 'rpk' : (r.assign.type === 'NONE' ? 'rnn' : (r.assign.type === 'LEPAS' ? 'rlp' : ''))) + '">' + T(r) + cls(r) + '<td>' + esc(r.subjectShort) + '</td>' + absTd(r) + who(r) + sig + '</tr>').join('') + '</tbody></table>' : '<p class="sub">Tiada relief diperlukan.</p>';
  // jual beli dan kelas kongsi
  if (A.tradeRows.length) {
    h += sec('s2', 'Jual beli kelas', 'Penjual kosong pada waktu itu. Pembeli masuk mengajar kelas tersebut (bukan relief).');
    h += '<table class="t2"><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru yang menjual</th><th>Guru yang membeli</th><th>Tandatangan</th></tr></thead><tbody>' +
      A.tradeRows.filter(k => !k.invalid).map(k => '<tr>' + T(k) + cls(k) + '<td>' + esc(k.subjectShort) + '</td><td>' + esc(k.seller.name) + '</td><td class="gn"><b>' + esc(k.buyer.name) + '</b></td>' + sig + '</tr>').join('') + '</tbody></table>';
  }
  if (A.takeovers.length) {
    h += sec('s3', 'Perhatian: guru kongsi kelas (RBT, PAI, Pendidikan Moral dan lain-lain)', 'Tiada relief diberi. Guru di bawah mengajar <b>seluruh kelas</b> kerana rakan sekongsi tidak hadir.');
    h += '<table class="t3"><thead><tr><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Guru tidak hadir</th><th>Guru yang ajar seluruh kelas</th><th>Tandatangan</th></tr></thead><tbody>' +
      A.takeovers.map(k => '<tr>' + T(k) + cls(k) + '<td>' + esc(k.subjectShort) + '</td>' + absTd(k) + '<td class="gn"><b>' + esc(tkWho(k)) + '</b></td>' + sig + '</tr>').join('') + '</tbody></table>';
  }
  // B. ikut guru
  const by = new Map();
  const add = (key, item) => { (by.get(key) || by.set(key, []).get(key)).push(item); };
  A.rows.forEach(r => { if (r.assign.type === 'T') add(r.assign.key, { p1: r.p1, p2: r.p2, len: r.len, k: r, kind: 'Relief', cls: r.classNames.join(', ') + (r.groupNames.length ? ' (' + r.groupNames.join(', ') + ')' : ''), subj: r.subjectShort, note: 'ganti ' + r.absent.map(a => a.name).join(', ') }); });
  A.tradeRows.filter(k => !k.invalid).forEach(k => add(k.buyer.key, { p1: k.p1, p2: k.p2, len: k.len, k, kind: 'Jual beli', cls: k.classNames.join(', '), subj: k.subjectShort, note: 'beli daripada ' + k.seller.name }));
  A.takeovers.forEach(k => k.cover.forEach(c => add(c.key, { p1: k.p1, p2: k.p2, len: k.len, k, kind: 'Ajar seluruh kelas', cls: k.classNames.join(', '), subj: k.subjectShort, note: tkAbs(k) + ' tidak hadir' })));
  const names = [...by.keys()].sort((a, b) => tName(a).localeCompare(tName(b)));
  if (names.length) {
    h += sec('s4', 'B. Senarai mengikut guru', 'Cari nama anda untuk melihat semua masa dan kelas yang perlu dimasuki hari ini.');
    h += '<table class="t4">' + names.map((key, gi) => {
      const items = by.get(key).sort((a, b) => a.p1 - b.p1);
      const rel = items.filter(i => i.kind === 'Relief').reduce((a, i) => a + i.len, 0);
      const tot = items.reduce((a, i) => a + i.len, 0);
      return '<tbody class="g' + (gi % 2) + '"><tr class="gh"><th colspan="4">' + esc(tName(key)) + '</th><th class="gj">' + tot + ' waktu' + (rel !== tot ? ' (relief ' + rel + ')' : '') + '</th></tr>' +
        items.map(i => '<tr><td class="tm"><b>' + tLabel(i) + '</b><br><span>' + wLabel(i) + '</span></td><td><b>' + esc(i.cls) + '</b></td><td>' + esc(i.subj) + '</td><td>' + (i.kind !== 'Relief' ? '<em class="kd">' + esc(i.kind) + '</em> ' : '') + '<span>' + esc(i.note) + '</span></td>' + sig + '</tr>').join('') + '</tbody>';
    }).join('') + '</table>';
  }
  // C. jadual waktu guru (seperti papan grid)
  const pkOf = {};
  A.rows.forEach(r => { if (r.assign.type === 'PK') r.absent.forEach(ab => { const o = pkOf[ab.key] = pkOf[ab.key] || {}; for (let p = r.p1; p <= r.p2; p++) o[p] = r.classNames.join('/'); }); });
  const cKeys = [...new Set([...names, ...Object.keys(pkOf).filter(k => A.ctx.idx[k] != null)])].sort((a, b) => tName(a).localeCompare(tName(b)));
  if (cKeys.length) {
    const M = A.M, NP = M.NP, base = A.ctx.base, rest = restSet(), over = {};
    const put = (key, p1, p2, txt) => { over[key] = over[key] || {}; for (let p = p1; p <= p2; p++) over[key][p] = txt; };
    A.rows.forEach(r => { if (r.assign.type === 'T') put(r.assign.key, r.p1, r.p2, r.classNames.join('/')); });
    A.tradeRows.filter(k => !k.invalid).forEach(k => put(k.buyer.key, k.p1, k.p2, k.classNames.join('/')));
    A.takeovers.forEach(k => k.cover.forEach(c => put(c.key, k.p1, k.p2, k.classNames.join('/'))));
    h += sec('s5', 'C. Jadual waktu guru', 'Semua waktu guru yang terlibat hari ini. Sel hijau ialah kelas yang perlu dimasuki (relief atau ganti), biru ialah kelas yang diajar seperti biasa, dan ungu ialah kelas PK (guru tidak hadir, pembelajaran kendiri).');
    h += '<table class="t5"><thead><tr><th class="nm">Guru</th>' + M.periods.map(p => '<th>' + p.n + '<small>' + fmt(p.start) + '</small></th>').join('') + '<th>Ajar</th><th>Ganti</th></tr></thead><tbody>' +
      cKeys.map(key => {
        const i = A.ctx.idx[key]; if (i == null) return '';
        let ajar = 0, gan = 0, cells = '';
        for (let p = 1; p <= NP; p++) {
          const why = base.why[i][p] || '', o = over[key] && over[key][p];
          if (o) { gan++; cells += '<td class="gr">' + esc(o) + '</td>'; }
          else if (pkOf[key] && pkOf[key][p]) cells += '<td class="gp"><b>PK</b><br>' + esc(pkOf[key][p]) + '</td>';
          else if (why === 'Tidak hadir') cells += '<td class="ox">X</td>';
          else if (base.work[i][p]) { ajar++; cells += '<td class="gm">' + esc(why.replace(/^Mengajar /, '').replace(/ \(.*$/, '')) + '</td>'; }
          else if (base.busy[i][p]) cells += '<td class="go">' + (/^Rehat/.test(why) ? 'R' : (/^Time-off/.test(why) ? 'T' : 'tugas')) + '</td>';
          else if (rest.has(p)) cells += '<td class="go">R</td>';
          else if (cancelAtT(i, p)) cells += '<td class="gb">Batal</td>';
          else cells += '<td></td>';
        }
        return '<tr><td class="nm"><b>' + esc(tName(key)) + '</b></td>' + cells + '<td class="ct">' + ajar + '</td><td class="ct"><b>' + gan + '</b></td></tr>';
      }).join('') + '</tbody></table>';
  }
  h += '<div class="sign"><span>Disediakan oleh:<br><br><br>................................</span><span>Disahkan oleh:<br><br><br>................................</span></div><div class="credit">Sistem Penjana Jadual Relief disediakan oleh Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)</div>';
  return h;
}
function printDoc() { openPrint(buildPrintHtml()); }
function printCss(onlyDoc) {
  let css = '';
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch (e) { continue; }
    for (const r of rules) {
      if (r.type === CSSRule.MEDIA_RULE && /print/.test(r.media.mediaText)) for (const x of r.cssRules) { if (!onlyDoc || /^#printDoc/.test(x.cssText)) css += x.cssText + '\n'; }
      else if (r.type === CSSRule.PAGE_RULE) css += r.cssText + '\n';
    }
  }
  return css;
}
/* Cetakan dibuka dalam tetingkap sendiri dengan lebar A4 tetap, supaya hasil PDF di telefon sama seperti di komputer. */
function openPrint(h) {
  const title = 'Jadual Relief ' + A.date;
  const doc = '<!DOCTYPE html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=794"><title>' + title + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">' +
    '<style>html,body{margin:0;background:#e9edf5;color:#111;font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%}' +
    '.sheet{width:718px;margin:0 auto 40px;background:#fff;padding:38px;box-shadow:0 4px 24px rgba(0,0,0,.12)}' +
    '.bar{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;padding:12px;background:#0c1f4a;color:#fff;font-size:14px}' +
    '.bar button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 18px;cursor:pointer}.bar .p{background:#f5b82e;color:#0c1f4a}.bar .c{background:rgba(255,255,255,.15);color:#fff}.bar span{opacity:.85;font-size:12.5px;width:100%;text-align:center}' +
    printCss() +
    '#printDoc{display:block!important}' +
    '@media print{html,body{background:#fff;height:auto!important;min-height:0!important}.bar{display:none!important}.sheet{width:718px;margin:0;padding:0;box-shadow:none}}' +
    '</style></head><body><div class="bar"><button class="p" onclick="window.print()">Cetak / Simpan PDF</button><button class="c" onclick="window.close()">Tutup</button>' +
    '<span>Di iPhone: tekan Cetak, kemudian butang Kongsi dan pilih Simpan ke Fail untuk mendapatkan PDF.</span></div>' +
    '<div class="sheet"><div id="printDoc">' + h + '</div></div>' +
    '<script>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},500)});<\/script></body></html>';
  let w = null;
  try { w = window.open('', '_blank'); } catch (e) {}
  if (w && w.document) { w.document.open(); w.document.write(doc); w.document.close(); return; }
  $('#printDoc').innerHTML = h;
  try { window.print(); } catch (e) { toast('Cetak tidak tersedia di sini. Gunakan Salin untuk Excel.'); }
}


/* ---------- Muat turun PDF terus (A4, potongan kemas, nombor muka surat) ---------- */
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
async function ensurePdfOut() {
  const inject = async (id, cdn, test) => {
    if (test()) return;
    const inl = $('#' + id) ? $('#' + id).textContent : '';
    if (inl.trim()) { const sc = document.createElement('script'); sc.textContent = inl; document.head.appendChild(sc); }
    else await loadScript(cdn);
  };
  await inject('h2cSrc', H2C_CDN, () => window.html2canvas);
  await inject('jspdfSrc', JSPDF_CDN, () => window.jspdf && window.jspdf.jsPDF);
  if (!window.html2canvas || !(window.jspdf && window.jspdf.jsPDF)) throw new Error('Pustaka PDF tidak dapat dimuatkan.');
}
/* Unit yang tidak boleh dipotong: baris jadual, kumpulan guru, tajuk dan penerangannya. */
function pdfAtoms(root) {
  const rt = root.getBoundingClientRect().top, out = [];
  const add = (el, keep, tag) => { const r = el.getBoundingClientRect(); out.push({ el, top: r.top - rt, bottom: r.bottom - rt, keep: !!keep, tag }); };
  for (const el of root.children) {
    if (el.tagName === 'H2') add(el, true, 'h2');
    else if (el.tagName === 'P' && el.classList.contains('sub')) add(el, true, 'sub');
    else if (el.tagName === 'TABLE') {
      if (el.classList.contains('t4')) [...el.tBodies].forEach(tb => add(tb, false, 'grp'));
      else { if (el.tHead) add(el.tHead, true, 'thead'); [...el.tBodies].forEach(tb => [...tb.rows].forEach(r => add(r, false, 'row'))); }
    } else add(el, el.classList.contains('ph') || el.classList.contains('datebar') || el.classList.contains('sign'), 'blk');
  }
  return out;
}
function pdfPaginate(root, H) {
  const pages = [];
  let y0 = 0;
  for (let guard = 0; guard < 300; guard++) {
    const at = pdfAtoms(root);
    const i0 = at.findIndex(a => a.top >= y0 - 1);
    if (i0 < 0) break;
    const limit = y0 + H;
    let j = i0;
    while (j + 1 < at.length && at[j + 1].bottom <= limit) j++;
    if (j === at.length - 1) { pages.push({ y0, y1: at[j].bottom }); break; }
    // Bahagian B: mula muka surat baharu hanya jika ruang tinggal di muka surat ini sedikit
    const b = at.findIndex((a, k) => k > i0 && a.tag === 'h2' && a.el.classList.contains('s4'));
    if (b > 0 && b <= j && limit - at[b - 1].bottom < 0.4 * H) j = b - 1;
    // Bahagian C: jika tidak muat di baki muka surat ini tetapi muat dalam satu muka surat penuh, mulakan muka surat baharu
    const c = at.findIndex((a, k) => k > i0 && a.tag === 'h2' && a.el.classList.contains('s5'));
    if (c > 0 && c <= j) {
      let e = c; while (e + 1 < at.length && at[e + 1].tag !== 'blk') e++;
      if (at[e].bottom > limit && at[e].bottom - at[c].top <= H) j = c - 1;
    }
    while (j > i0 && at[j].keep) j--;
    pages.push({ y0, y1: at[j].bottom });
    const nx = at[j + 1];
    if (nx.tag === 'row') {
      const tbl = nx.el.closest('table');
      const rep = tbl.tHead.rows[0].cloneNode(true); rep.classList.add('rep');
      nx.el.parentNode.insertBefore(rep, nx.el);
      y0 = rep.getBoundingClientRect().top - root.getBoundingClientRect().top;
    } else y0 = nx.top;
  }
  return pages;
}
async function downloadPdf() {
  window.track && window.track('muat_turun_pdf');
  if (!A.rows || !A.ctx) { toast('Jana relief dahulu.'); return; }
  if (A.pdfBusy) return;
  A.pdfBusy = true; toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#printDoc'); const st = document.createElement('style'); st.id = 'pdfStyle';
  const W = 718, H = 1030, MM = 190 / W;
  try {
    await ensurePdfOut();
    st.textContent = printCss(true) + '\n#printDoc.stage{display:block;position:fixed;left:0;top:0;width:' + W + 'px;box-sizing:border-box;background:#fff;color:#111;z-index:-1;pointer-events:none}';
    document.head.appendChild(st);
    root.innerHTML = buildPrintHtml(); root.classList.add('stage');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    // Logo dijadikan data URI supaya ukuran sama semasa ukur dan semasa lukis (jika gagal, dibuang)
    await Promise.all([...root.querySelectorAll('img')].map(im => new Promise(res => {
      const src = im.getAttribute('src'); const t = setTimeout(() => { im.remove(); res(); }, 4000);
      const x = new Image(); x.crossOrigin = 'anonymous';
      x.onload = () => { try { const c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); im.removeAttribute('onerror'); im.src = c.toDataURL('image/png'); } catch (e) { im.remove(); } clearTimeout(t); res(); };
      x.onerror = () => { im.remove(); clearTimeout(t); res(); };
      x.src = src;
    })));
    await new Promise(r => requestAnimationFrame(() => r()));
    await new Promise(r => setTimeout(r, 60));
    const pages = pdfPaginate(root, H);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i]; const h = Math.max(4, Math.round(pg.y1 - pg.y0));
      let cv;
      try { cv = await window.html2canvas(root, { scale: 3, x: 0, y: Math.round(pg.y0), width: W, height: h, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 }); }
      catch (e) { cv = await window.html2canvas(root, { scale: 2, x: 0, y: Math.round(pg.y0), width: W, height: h, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 }); }
      if (i > 0) pdf.addPage('a4');
      let wm = 190, hm = h * MM; if (hm > 272) { wm = 190 * 272 / hm; hm = 272; }
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, wm, hm, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(110);
      pdf.text(SCHOOL + '  |  Jadual Relief ' + dateLabel(A.date), 10, 290);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, 200, 290, { align: 'right' });
      cv.width = cv.height = 0;
      await new Promise(r => setTimeout(r, 0));
    }
    const name = 'Jadual_Relief_' + A.date + '.pdf';
    pdf.save(name);
    toast('PDF dimuat turun: ' + name + ' (' + pages.length + ' muka surat)');
    window.__lastPdfPages = pages.length;
  } catch (e) {
    toast('PDF gagal dijana: ' + (e && e.message ? e.message : e) + '. Cuba butang Cetak.');
  } finally {
    root.classList.remove('stage'); root.innerHTML = ''; st.remove(); A.pdfBusy = false;
  }
}


/* ---------- Mod gelap dan muat jadual ke skrin telefon ---------- */
function toggleTheme() {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  if (dark) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', 'dark');
  try { LS.setItem('rg.theme', dark ? 'light' : 'dark'); } catch (e) {}
}
function fitTables() {
  const mob = window.matchMedia('(max-width:760px)').matches;
  const sel = mob ? '.tablewrap > table, .gridwrap > table' : '.gridwrap > table';
  document.querySelectorAll('.tablewrap > table, .gridwrap > table').forEach(t => { t.style.zoom = ''; });
  document.querySelectorAll(sel).forEach(t => {
    const w = t.parentElement.clientWidth - 2, tw = t.offsetWidth;
    if (w > 0 && tw > w + 1) {
      let z = Math.max(0.3, w / tw);
      t.style.zoom = z.toFixed(3);
      for (let i = 0; i < 8 && t.parentElement.scrollWidth > t.parentElement.clientWidth + 0.5 && z > 0.3; i++) { z *= 0.97; t.style.zoom = z.toFixed(3); }
    }
  });
}
{ let q = 0; const sched = () => { cancelAnimationFrame(q); q = requestAnimationFrame(fitTables); };
  window.addEventListener('resize', sched); window.addEventListener('orientationchange', sched);
  window.addEventListener('load', () => { sched(); if (document.fonts && document.fonts.ready) document.fonts.ready.then(sched); });
  new MutationObserver(sched).observe(document.getElementById('view'), { childList: true, subtree: true }); }

/* ---------- Modal ---------- */
function modal(title, text, opts) {
  opts = opts || {};
  $('#modalHost').innerHTML = '<div class="overlay" data-act="closeModal"><div class="modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '" data-stop="1"><div class="panel-head"><h2>' + esc(title) + '</h2><button class="btn small" data-act="closeModal">Tutup</button></div>' +
    (opts.hint ? '<p class="small muted">' + esc(opts.hint) + '</p>' : '') + '<textarea id="modalText"' + (opts.editable ? '' : ' readonly') + '>' + esc(text) + '</textarea>' +
    '<div class="sticky-actions"><button class="btn primary" data-act="copyModal">Salin</button>' +
    (opts.file ? '<button class="btn" data-act="dlModal" data-name="' + esc(opts.file) + '">Muat turun</button>' : '') +
    (opts.onApply ? '<button class="btn" data-act="applyModal">Gunakan</button>' : '') + '</div></div></div>';
  modal.apply = opts.onApply || null;
  const ta = $('#modalText'); if (ta && !opts.editable) { ta.focus(); ta.select(); }
}
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch (e) {}
  try { const ta = $('#modalText'); if (ta) { ta.focus(); ta.select(); return document.execCommand('copy'); } } catch (e) {}
  return false;
}
function download(name, text) {
  try {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' })); a.download = name;
    document.body.appendChild(a); a.click(); a.remove(); return true;
  } catch (e) { return false; }
}
async function copyOut(text) {
  modal('Salin teks', text, { hint: 'Teks sudah dipilih. Tekan Salin, kemudian tampal ke WhatsApp atau Excel.' });
  if (await copyText(text)) toast('Disalin ke papan klip.');
}

/* ---------- Tab Jual Beli ---------- */
function teacherLessonsOn(tkey, iso) {
  const di = dayIdx(iso), t = A.M && A.M.teachers.find(x => x.key === tkey);
  if (!t || di < 0) return [];
  const seen = new Set(), out = [];
  A.M.tSched[t.id][di].forEach((lids, p) => {
    if (p < 1 || !lids) return;
    for (const lid of lids) {
      if (seen.has(lid)) continue; seen.add(lid);
      const L = A.M.lessons[lid]; if (!L.classIds.length) continue;
      const ps = [...(A.M.lessonDays[lid][di] || [])].sort((a, b) => a - b);
      let s0 = ps[0], prev = ps[0];
      for (let i = 1; i <= ps.length; i++) {
        if (ps[i] !== prev + 1) {
          const subj = A.M.sById[L.subjectId];
          out.push({ v: lid + '|' + s0 + '|' + prev, p1: s0, p2: prev, cls: L.classIds.map(id => A.M.cById[id].name).join(', '), subj: subj ? subj.short : '?' });
          s0 = ps[i];
        }
        prev = ps[i];
      }
    }
  });
  return out.sort((a, b) => a.p1 - b.p1);
}
function viewTrades() {
  if (!A.M) return '';
  const f = A.tf; if (!f.date) f.date = A.date;
  const tOpts = sel => '<option value="">Pilih guru</option>' + A.M.teachers.map(t => '<option value="' + esc(t.key) + '"' + (sel === t.key ? ' selected' : '') + '>' + esc(t.name) + '</option>').join('');
  const wk = dayIdx(f.date) >= 0;
  const ls = f.seller && wk ? teacherLessonsOn(f.seller, f.date) : [];
  const lOpts = '<option value="">' + (!wk ? 'Tarikh ini hujung minggu' : (f.seller ? (ls.length ? 'Pilih pelajaran' : 'Guru ini tiada kelas pada hari itu') : 'Pilih guru dahulu')) + '</option>' +
    ls.map(l => '<option value="' + esc(l.v) + '"' + (f.lesson === l.v ? ' selected' : '') + '>' + fmt(A.M.periodByN[l.p1].start) + ' - ' + fmt(A.M.periodByN[l.p2].end) + ' | ' + esc(l.cls) + ' | ' + esc(l.subj) + '</option>').join('');
  let h = '<p class="small muted" style="margin:0">Satu rekod = satu guru <b>menjual</b> satu pelajaran kepada guru lain yang <b>membeli</b> (masuk kelas itu). Pada waktu itu penjual dikira <b>kosong</b> dan boleh diberi relief, manakala pembeli dikira mengajar (masuk had waktu sehari). Rekod ini tidak dikira sebagai relief dan akan dimasukkan dalam cetakan dan WhatsApp.</p>' +
    '<p class="small muted"><b>Tukar jadual</b> antara A dan B = dua rekod: A jual kepada B pada tarikh pertama, kemudian B jual kepada A pada tarikh kedua (tarikh boleh sama atau berbeza). <b>Beli sahaja</b> = satu rekod.</p>' +
    '<div class="row tradeform">' +
    '<label class="fld">Tarikh<input type="date" data-tf="date" value="' + f.date + '"></label>' +
    '<label class="fld">Guru yang menjual<select data-tf="seller">' + tOpts(f.seller) + '</select></label>' +
    '<label class="fld">Pelajaran yang dijual<select data-tf="lesson">' + lOpts + '</select></label>' +
    '<label class="fld">Guru yang membeli (masuk kelas)<select data-tf="buyer">' + tOpts(f.buyer) + '</select></label>' +
    '<button class="btn primary" data-act="addTrade">Tambah</button></div>';
  const list = A.trades.slice().sort((a, b) => a.date.localeCompare(b.date) || a.p1 - b.p1);
  h += '<h3 style="margin:6px 0 0">Senarai jual beli</h3>';
  if (!list.length) h += '<div class="empty">Belum ada rekod jual beli.</div>';
  else h += '<div class="tablewrap"><table><thead><tr><th>Tarikh</th><th>Masa</th><th>Kelas</th><th>Subjek</th><th>Penjual</th><th>Pembeli</th><th></th></tr></thead><tbody>' + list.map(t =>
    '<tr><td class="time">' + esc(dateLabel(t.date)) + '</td><td>' + esc(t.snap.time) + '</td><td><b>' + esc(t.snap.cls) + '</b></td><td>' + esc(t.snap.subj) + '</td><td>' + esc(t.snap.seller) + '</td><td><b>' + esc(t.snap.buyer) + '</b></td>' +
    '<td><button class="btn small" data-act="swapTrade" data-id="' + t.id + '" title="Isi borang dengan peranan terbalik (pembeli menjadi penjual)">Tukar balik</button> <button class="btn small" data-act="delTrade" data-id="' + t.id + '">Padam</button></td></tr>').join('') + '</tbody></table></div>';
  h += '<p class="small muted" style="margin:0">Rekod disimpan dalam pelayar ini sahaja. Apabila tarikh relief sama dengan tarikh rekod, ia digunakan secara automatik semasa menjana relief.</p>';
  const today = A.trades.filter(t => t.date === A.date).length;
  return foldSec('tradein', '3. Jual beli kelas', '<span class="meta">' + (list.length ? list.length + ' rekod' + (today ? ', ' + today + ' pada tarikh ini' : '') : 'tiada rekod') + '</span>', h, false);
}

/* ---------- Tab Tetapan ---------- */
function toStr(set) {
  const byDay = {};
  set.forEach(k => { const [d, p] = k.split(':').map(Number); (byDay[d] = byDay[d] || []).push(p); });
  return Object.keys(byDay).sort().map(d => {
    const ps = byDay[d].sort((a, b) => a - b), parts = [];
    let s = ps[0], prev = ps[0];
    for (let i = 1; i <= ps.length; i++) { if (ps[i] !== prev + 1) { parts.push(s === prev ? s : s + '-' + prev); s = ps[i]; } prev = ps[i]; }
    return Parse.DAY_SHORT[d] + ' ' + parts.join(',');
  }).join('; ');
}
function viewSettings() {
  const S = A.settings, w = S.weights;
  const num = (path, v, min, max) => '<input type="number" data-s="' + path + '" value="' + v + '" min="' + min + '" max="' + max + '" style="width:90px">';
  const help = t => '<span class="small muted hlp">' + t + '</span>';
  let h = '<section class="panel"><h2>1. Had waktu sehari</h2>' +
    '<div class="setgrid">' +
    '<label class="fld">Jumlah waktu sehari paling banyak untuk setiap guru (mengajar + relief)' + num('totalMax', S.totalMax, 1, 16) + help('Had atas untuk semua guru. Jika Had automatik dihidupkan di tab Relief, sistem akan memilih had yang lebih rendah mengikut keadaan hari itu, tetapi tidak akan melebihi nombor ini. Satu waktu = 30 minit.') + '</label>' +
    '<label class="fld">Elak mengajar berterusan melebihi (waktu)' + num('maxRun', S.maxRun, 2, 16) + help('Penjana cuba elak guru bekerja berturut-turut lebih daripada ini tanpa waktu kosong atau rehat.') + '</label>' +
    '<label class="fld">Rekod kelaziman relief<select data-s="historyWindow"><option value="month"' + (S.historyWindow === 'month' ? ' selected' : '') + '>Bulan semasa</option><option value="all"' + (S.historyWindow === 'all' ? ' selected' : '') + '>Semua tarikh</option></select>' + help('Guru yang kurang relief pada tempoh ini diutamakan supaya adil.') + '</label>' +
    '</div>' +
    '<p class="small muted" style="margin:4px 0 0;text-align:center">Kelas PK ditentukan di bahagian 3 di bawah. Jika ada kelas dipilih, sistem akan menjadikannya PK apabila tiada guru yang layak. Jika tiada kelas dipilih, tiada PK.</p>' +
    '<div class="row" style="justify-content:center"><button class="btn small" data-act="exSettings">Eksport tetapan dan rekod</button><button class="btn small" data-act="imSettings">Import tetapan dan rekod</button><button class="btn small" data-act="resetSettings">Kembalikan tetapan asal</button></div></section>';
  if (!A.M) return h + '<div class="empty">Muat naik fail jadual untuk menetapkan guru, kelas dan subjek.</div>';
  h += foldSec('tguru', '2. Guru yang berbeza daripada had umum', '', '<div class="row"><input type="text" id="tFilter" placeholder="Cari guru" style="min-width:220px"></div>' +
    '<p class="small muted">Biarkan kosong jika guru mengikut had di bahagian 1 (angka kelabu ialah nilai yang sedang digunakan). Isi hanya untuk guru istimewa. Contoh UBK: isi <b>2</b> pada Relief sehari. Guru yang diberi had relief khas dipanggil relief hanya apabila perlu.</p>' +
    '<div class="tablewrap"><table id="tTable"><thead><tr><th>Guru</th><th>Time-off (xlsx)</th><th>Boleh relief</th><th>Relief paling banyak sehari (waktu)</th><th>Jumlah paling banyak sehari (waktu)</th><th>Nota</th></tr></thead><tbody>' +
    A.M.teachers.map(t => {
      const c = Engine.teacherCfg(S, t.key);
      const mx = c.max != null ? c.max : (c.limited ? 2 : '');
      return '<tr data-name="' + esc(t.key) + '"><td>' + esc(t.name) + '</td><td class="small muted" title="' + esc(toStr(t.timeoff)) + '">' + (t.timeoff.size ? t.timeoff.size + ' waktu/minggu' : (t.inXlsx ? '-' : 'tiada xlsx')) + '</td>' +
        '<td><input type="checkbox" data-tk="' + esc(t.key) + '" data-f="relief"' + (c.relief ? ' checked' : '') + ' aria-label="Boleh relief"></td>' +
        '<td><input type="number" min="0" max="16" style="width:80px" data-tk="' + esc(t.key) + '" data-f="max" value="' + mx + '" placeholder="-" title="Kosong = tiada had khas"></td>' +
        '<td><input type="number" min="0" max="16" style="width:80px" data-tk="' + esc(t.key) + '" data-f="total" value="' + (c.total == null ? '' : c.total) + '" placeholder="' + S.totalMax + '"></td>' +
        '<td><input type="text" data-tk="' + esc(t.key) + '" data-f="note" value="' + esc(c.note) + '" placeholder="cth. UBK"></td></tr>';
    }).join('') + '</tbody></table></div>', false);
  h += '<section class="panel"><h2>3. Kelas yang boleh dijadikan PK</h2><p class="small muted">Jika tiada guru layak (had sudah penuh), hanya kelas yang ditandakan di sini akan dijadikan PK (pembelajaran kendiri). Anda juga boleh menetapkan PK secara manual pada mana-mana baris relief.</p>' +
    '<div class="chips">' + A.M.classes.map(c => '<label class="chip' + (Engine.classCfg(S, c.key).pk ? ' on' : '') + '"><input type="checkbox" data-ck="' + esc(c.key) + '"' + (Engine.classCfg(S, c.key).pk ? ' checked' : '') + '>' + esc(c.name) + '</label>').join('') + '</div></section>';
  const cnt = {};
  Object.values(A.M.lessons).forEach(L => { cnt[L.subjectId] = (cnt[L.subjectId] || 0) + 1; });
  h += '<section class="panel"><details><summary style="cursor:pointer"><b>4. Subjek dan tugas</b> <span class="small muted">(biasanya tidak perlu diubah)</span></summary><p class="small muted">Rehat, perhimpunan dan kokurikulum sudah ditetapkan tidak perlu relief. <b>Tidak perlu relief</b>: pelajaran ini tidak diganti apabila guru tiada. <b>Kira sebagai masa kosong</b>: tugas tanpa kelas (cth. pengurusan) dianggap masa kosong yang boleh dipakai untuk relief.</p>' +
    '<div class="tablewrap"><table><thead><tr><th>Subjek</th><th>Kod</th><th>Bil. pelajaran</th><th>Tidak perlu relief</th><th>Kira sebagai masa kosong</th></tr></thead><tbody>' +
    A.M.subjects.map(s => {
      const c = Engine.subjectCfg(S, s);
      return '<tr><td>' + esc(s.name) + '</td><td class="mono">' + esc(s.short) + '</td><td class="mono">' + (cnt[s.id] || 0) + '</td>' +
        '<td><input type="checkbox" data-sk="' + esc(s.key) + '" data-f="noRelief"' + (c.noRelief ? ' checked' : '') + ' aria-label="Tidak perlu relief"></td>' +
        '<td><input type="checkbox" data-sk="' + esc(s.key) + '" data-f="free"' + (c.free ? ' checked' : '') + ' aria-label="Kira sebagai masa kosong"></td></tr>';
    }).join('') + '</tbody></table></div></details></section>';
  return h;
}
function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = val; }

/* ---------- Tab Rekod ---------- */
function rfEff() {
  if (A.rf) return A.rf;
  const ym = A.date.slice(0, 7);
  return A.settings.historyWindow === 'month' ? { y: ym.slice(0, 4), m: ym.slice(5) } : { y: '', m: '' };
}
function rfMatch(d, f) { return (!f.y || d.slice(0, 4) === f.y) && (!f.m || d.slice(5, 7) === f.m); }
function rfLabel(f) { return f.y ? (f.m ? MONTHS[+f.m - 1] + ' ' + f.y : 'Tahun ' + f.y) : (f.m ? 'bulan ' + MONTHS[+f.m - 1] + ', semua tahun' : 'semua tarikh'); }
function rfBar() {
  const f = rfEff(), ys = [...new Set(A.history.map(e => e.date.slice(0, 4)).concat(f.y ? [f.y] : []))].sort().reverse();
  return '<div class="row rfbar" style="justify-content:center;margin:6px 0 10px"><span class="small muted">Tapis rekod</span>' +
    '<select data-rf="y" aria-label="Tahun"><option value="">Semua tahun</option>' + ys.map(y => '<option' + (y === f.y ? ' selected' : '') + '>' + y + '</option>').join('') + '</select>' +
    '<select data-rf="m" aria-label="Bulan"><option value="">Semua bulan</option>' + MONTHS.map((n, i) => { const v = String(i + 1).padStart(2, '0'); return '<option value="' + v + '"' + (v === f.m ? ' selected' : '') + '>' + n + '</option>'; }).join('') + '</select></div>';
}
function sortTh(k, label, st) {
  const on = A.bsort.k === k, ar = on ? (A.bsort.d < 0 ? ' ▼' : ' ▲') : '';
  return '<th class="sortable" data-act="sortB" data-k="' + k + '" role="button" tabindex="0" aria-sort="' + (on ? (A.bsort.d < 0 ? 'descending' : 'ascending') : 'none') + '"' + (st ? ' style="' + st + '"' : '') + '>' + label + '<span class="sar">' + ar + '</span></th>';
}
function viewHistory() {
  const rf = rfEff();
  const hs = A.history.filter(e => rfMatch(e.date, rf)).sort((a, b) => b.date.localeCompare(a.date));
  let h = '<section class="panel"><h2>Rekod relief disimpan</h2>';
  if (!hs.length && A.history.length) h += '<div class="empty">Tiada rekod untuk tempoh yang dipilih.</div>';
  else if (!hs.length) h += '<div class="empty">Belum ada rekod. Selepas menjana relief, tekan Simpan ke rekod supaya agihan adil dapat dikira.</div>';
  else h += '<div class="tablewrap"><table><thead><tr><th>Tarikh</th><th>Guru tidak hadir</th><th>Waktu relief</th><th>PK (blok)</th><th></th></tr></thead><tbody>' + hs.map(e =>
    '<tr><td class="time">' + esc(dateLabel(e.date)) + '</td><td>' + esc((e.absent || []).join(', ')) + '</td><td class="mono">' + e.rows.reduce((a, r) => a + r.units, 0) + '</td><td class="mono">' + e.counts.pk + '</td><td><button class="btn small" data-act="delHist" data-date="' + e.date + '">Padam</button></td></tr>').join('') + '</tbody></table></div>';
  h += '</section>';
  const histSec = h; h = '';
  const inWin = A.history.filter(e => rfMatch(e.date, rf) && dayIdx(e.date) >= 0);
  const tot = {};
  inWin.forEach(e => {
    e.rows.forEach(r => { const t = tot[r.key] || (tot[r.key] = { name: r.name, relief: 0, teach: 0 }); t.relief += r.units; });
    if (A.M) {
      const cx = Engine.createContext(A.M, A.settings, {}, dayIdx(e.date), []);
      const away = new Set(e.absent || []);
      A.M.teachers.forEach((t, i) => {
        if (away.has(t.name)) return;
        const o = tot[t.key] || (tot[t.key] = { name: t.name, relief: 0, teach: 0 });
        o.teach += cx.teachUnits[i];
      });
    }
  });
  const list = Object.values(tot).filter(t => t.relief > 0).map(t => Object.assign(t, { total: t.teach + t.relief })).sort((a, b) => b.total - a.total || b.relief - a.relief || a.name.localeCompare(b.name));
  { const k = A.bsort.k, d = A.bsort.d; if (!(k === 'total' && d < 0)) list.sort((a, b) => (k === 'name' ? a.name.localeCompare(b.name) : (a[k] - b[k])) * d || a.name.localeCompare(b.name)); }
  const filt = rfBar();
  if (!list.length) h += '<section class="panel"><h2>Beban setiap guru (' + rfLabel(rf) + ')</h2>' + filt + '<div class="empty">Tiada data beban untuk tempoh ini.</div></section>';
  if (list.length) {
    const mx = Math.max.apply(null, list.map(t => t.total)) || 1;
    h += '<section class="panel"><h2>Beban setiap guru (' + rfLabel(rf) + ')</h2>' + filt +
      '<p class="small muted">Berdasarkan ' + inWin.length + ' hari yang direkodkan. <b>Mengajar</b> ialah waktu mengajar mengikut jadual pada hari-hari itu, <b>Relief</b> ialah waktu ganti yang disimpan, <b>Jumlah</b> ialah kedua-duanya. Secara asal disusun daripada jumlah paling banyak; tekan tajuk lajur untuk menyusun mengikut lajur lain. Satu waktu = 30 minit.</p>' +
      (A.M ? '' : '<div class="banner warn small">Muat naik data jadual (tab Data) untuk melihat waktu mengajar dan jumlah.</div>') +
      '<div class="tablewrap"><table><thead><tr>' + sortTh('name', 'Guru') + sortTh('teach', 'Mengajar') + sortTh('relief', 'Relief') + sortTh('total', 'Jumlah') + '<th style="min-width:200px"></th></tr></thead><tbody>' +
      list.map(t => '<tr><td>' + esc(t.name) + '</td><td class="mono">' + (A.M ? t.teach : '-') + '</td><td class="mono">' + t.relief + '</td><td class="mono"><b>' + (A.M ? t.total : '-') + '</b></td>' +
        '<td><div class="sbar" title="Mengajar ' + t.teach + ', relief ' + t.relief + '"><i class="t" style="width:' + (A.M ? t.teach / mx * 100 : 0) + '%"></i><i class="r" style="width:' + (t.relief / mx * 100) + '%"></i></div></td></tr>').join('') +
      '</tbody></table></div><div class="glegend"><span><i style="background:var(--accent-soft);border-color:var(--accent)"></i>Mengajar</span><span><i style="background:var(--gold)"></i>Relief</span></div></section>';
  }
  return h + histSec;
}
function saveHistory1() {
  if (!A.rows || !A.ctx) return;
  const entry = { date: A.date, absent: A.ctx.absent.map(a => a.name), counts: A.stats.counts, rows: A.stats.perTeacher.map(t => ({ key: t.key, name: t.name, units: t.units, blocks: t.blocks })) };
  A.history = A.history.filter(h => h.date !== A.date); A.history.push(entry);
  saveHistory(); A.saved = true; renderResult(); toast('Disimpan ke rekod ' + A.date + '.');
}

/* ---------- Peristiwa ---------- */
document.addEventListener('toggle', e => { const d = e.target; if (d && d.dataset && d.dataset.fold) { A.fold = A.fold || {}; A.fold[d.dataset.fold] = d.open; } }, true);
document.addEventListener('click', e => {
  const pk = e.target.closest('[data-pick]');
  if (pk) { const fn = (A._pick || [])[+pk.dataset.pick]; $('#modalHost').innerHTML = ''; if (fn) fn(); return; }
  const lkc = e.target.closest('[data-lockcol]'); if (lkc && A.M) { toggleClosed(+lkc.dataset.lockcol); return; }
  const gc = e.target.closest('td[data-gi]');
  if (gc && A.rows && A.ctx) { gridCell(+gc.dataset.gi, +gc.dataset.gp, gc.dataset.gk); return; }
  const tb = e.target.closest('[data-tab]');
  if (tb) { e.preventDefault(); A.tab = tb.dataset.tab; render(); window.scrollTo(0, 0); return; }
  const sb = e.target.closest('[data-sub]');
  if (sb) { A.sub = sb.dataset.sub; renderResult(); return; }
  const stb = e.target.closest('[data-stab]');
  if (stb) { A.stab = +stb.dataset.stab; render(); return; }
  const ac = e.target.closest('[data-act]');
  if (!ac) return;
  const act = ac.dataset.act;
  if (act === 'openData') { e.preventDefault(); return openData(); }
  if (act === 'closeData') return closeData();
  if (act === 'closeModal') { if (e.target.closest('[data-stop]') && ac.classList.contains('overlay')) return; A.dataOpen = false; $('#modalHost').innerHTML = ''; return; }
  if (act === 'copyModal') { copyText($('#modalText').value).then(ok => toast(ok ? 'Disalin ke papan klip.' : 'Tidak dapat menyalin. Teks sudah dipilih, tekan Ctrl+C.')); return; }
  if (act === 'dlModal') { toast(download(ac.dataset.name, $('#modalText').value) ? 'Fail dimuat turun.' : 'Muat turun tidak tersedia di sini. Gunakan Salin.'); return; }
  if (act === 'applyModal') { if (modal.apply) modal.apply($('#modalText').value); return; }
  if (act === 'clearData') return clearData();
  if (act === 'rmPd') { delete A.pdpr[ac.dataset.key]; saveToday(); renderCChips(); renderChips(); markStale(); return; }
  if (act === 'pdAddR') { const k = ac.dataset.key, n = pdNorm(k), last = n.ranges[n.ranges.length - 1], NP = A.M.NP, a = Math.min((last ? last[1] : 0) + 1, NP); pdSet(k, true, n.ranges.concat([[a, NP]]), n.note); saveToday(); renderPdList(); markStale(); return; }
  if (act === 'pdRmR') { const k = ac.dataset.key, n = pdNorm(k); n.ranges.splice(+ac.dataset.ri, 1); pdSet(k, n.ranges.length > 0, n.ranges, n.note); saveToday(); renderPdList(); markStale(); return; }
  if (act === 'pdBulk') { const b = A.pdb, NP = A.M.NP; Object.keys(A.pdpr).forEach(k => pdSet(k, b.part, b.part ? [[b.from, Math.max(b.from, b.to)]] : [], b.note)); saveToday(); renderCChips(); markStale(); toast('Tetapan dikenakan pada semua kelas dipilih.'); return; }
  if (act === 'clearPdpr') { A.pdpr = {}; saveToday(); renderCChips(); renderChips(); markStale(); return; }
  if (act === 'clearAbsent') { A.absent = {}; saveToday(); renderChips(); renderAbsent(); markStale(); return; }
  if (act === 'rmAbsent') { delete A.absent[ac.dataset.key]; saveToday(); renderChips(); renderAbsent(); markStale(); return; }
  if (act === 'generate') return generate(false);
  if (act === 'tip') { toast(ac.dataset.tip || ''); return; }
  if (act === 'regen') { generate(true); toast('Jadual diseimbangkan semula. Kunci dikekalkan.'); return; }
  if (act === 'reset') {
    const doReset = () => { A.locks = []; A.closed = []; A.dirty = false; saveToday(); generate(false); toast('Reset selesai. Semua kunci dibuka dan jadual disusun semula.'); };
    if ((A.locks && A.locks.length) || (A.closed && A.closed.length) || (A.rows && A.rows.some(r => r.locked))) {
      pickModal('Reset jadual?', 'Semua kunci sel dan waktu ditutup akan dibuka, kemudian jadual disusun semula secara asal.', [{ label: '', items: [{ label: 'Ya, reset', cls: 'need', fn: doReset }] }]);
    } else doReset();
    return;
  }
  if (act === 'exWaTime') return copyOut(textByTime());
  if (act === 'exWaTeacher') return copyOut(textByTeacher());
  if (act === 'exTsv') return copyOut(textTsv());
  if (act === 'print') return printDoc();
  if (act === 'dlPdf') return downloadPdf();
  if (act === 'saveHist') { window.track && window.track('simpan_rekod'); return saveHistory1(); }
  if (act === 'theme') return toggleTheme();
  if (act === 'dayPrev') { setDate(shiftDay(A.date, -1)); return; }
  if (act === 'dayNext') { setDate(shiftDay(A.date, 1)); return; }
  if (act === 'dayToday') { setDate(todayISO()); return; }
  if (act === 'splitRow' || act === 'mergeRow') {
    const i = A.rows.findIndex(x => x.id === ac.dataset.row), r = A.rows[i];
    if (!r) return;
    if (act === 'splitRow') {
      const pieces = [];
      for (let p = r.p1; p <= r.p2; p++) pieces.push(Object.assign({}, r, { id: r.lid + '|' + r.day + '|' + p, p1: p, p2: p, len: 1, issues: [], tags: r.tags.slice() }));
      A.rows.splice(i, 1, ...pieces);
    } else {
      const n = A.rows[i + 1];
      if (!n || n.lid !== r.lid || n.p1 !== r.p2 + 1) return;
      A.rows.splice(i, 2, Object.assign({}, r, { p2: n.p2, len: r.len + n.len, issues: [] }));
    }
    A.stats = Engine.validate(A.ctx, A.rows).stats; A.saved = false; A.dirty = true; renderResult(); return;
  }
  if (act === 'addTrade') {
    const f = A.tf;
    if (!f.seller || !f.lesson || !f.buyer) { toast('Pilih penjual, pelajaran dan pembeli.'); return; }
    if (f.seller === f.buyer) { toast('Penjual dan pembeli mestilah guru yang berbeza.'); return; }
    const [lid, p1, p2] = f.lesson.split('|');
    const l = teacherLessonsOn(f.seller, f.date).find(x => x.v === f.lesson);
    if (A.trades.some(t => t.date === f.date && t.lid === lid && t.p1 === +p1)) { toast('Pelajaran ini sudah ada dalam senarai jual beli pada tarikh itu.'); return; }
    A.trades.push({ id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), date: f.date, lid, p1: +p1, p2: +p2, sellerKey: f.seller, buyerKey: f.buyer,
      snap: { time: fmt(A.M.periodByN[+p1].start) + ' - ' + fmt(A.M.periodByN[+p2].end), cls: l ? l.cls : '', subj: l ? l.subj : '', seller: tName(f.seller), buyer: tName(f.buyer) } });
    saveTrades(); f.lesson = ''; render(); autoGen(); toast('Jual beli ditambah.'); return;
  }
  if (act === 'delTrade') { A.trades = A.trades.filter(t => t.id !== ac.dataset.id); saveTrades(); render(); autoGen(); return; }
  if (act === 'swapTrade') { const t = A.trades.find(x => x.id === ac.dataset.id); if (t) { A.tf = { date: t.date, seller: t.buyerKey, lesson: '', buyer: t.sellerKey }; render(); toast('Peranan ditukar. Pilih tarikh dan pelajaran yang dijual oleh ' + tName(t.buyerKey) + '.'); } return; }
  if (act === 'delHist') { if (ac.dataset.sure) { A.history = A.history.filter(h => h.date !== ac.dataset.date); saveHistory(); render(); } else { ac.dataset.sure = '1'; ac.textContent = 'Sahkan padam'; } return; }
  if (act === 'exSettings') return modal('Eksport tetapan dan rekod', JSON.stringify({ settings: A.settings, history: A.history }, null, 1), { file: 'tetapan-relief.json', hint: 'Simpan teks ini sebagai fail untuk dipindahkan ke komputer atau pelayar lain.' });
  if (act === 'imSettings') return modal('Import tetapan dan rekod', '', { editable: true, hint: 'Tampal teks eksport sebelum ini, kemudian tekan Gunakan.', onApply: txt => {
    try { const o = JSON.parse(txt); if (o.settings) A.settings = Engine.mergeSettings(o.settings); if (Array.isArray(o.history)) A.history = o.history; saveSettings(); saveHistory(); $('#modalHost').innerHTML = ''; render(); toast('Tetapan dan rekod diimport.'); }
    catch (err) { toast('Teks tidak sah: ' + err.message); }
  } });
  if (act === 'sortB') { const k = ac.dataset.k; A.bsort = A.bsort.k === k ? { k, d: -A.bsort.d } : { k, d: k === 'name' ? 1 : -1 }; render(); return; }
  if (act === 'resetSettings') { if (ac.dataset.sure) { A.settings = Engine.mergeSettings(); saveSettings(); render(); } else { ac.dataset.sure = '1'; ac.textContent = 'Sahkan: semua tetapan akan dipadam'; } return; }
});
document.addEventListener('change', () => { setTimeout(autoGen, 0); });
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset && t.dataset.rf) { const f = Object.assign({}, rfEff()); f[t.dataset.rf] = t.value; A.rf = f; render(); return; }
  if (t.dataset.file) { const f = t.files[0]; if (f) fileIn(t.dataset.file, f); t.value = ''; return; }
  if (t.id === 'dateIn') { A.date = t.value || todayISO(); A.rows = null; loadToday(); const di = dayIdx(A.date); const p = $('#dayPill'); p.textContent = di < 0 ? 'Hujung minggu, tiada jadual' : Parse.DAY_NAME[di]; p.className = 'pill ' + (di < 0 ? 'err' : 'neutral'); renderChips(); renderAbsent(); renderCChips(); markStale(); return; }
  if (t.dataset.gridonly !== undefined) { A.gridOnly = t.checked; renderResult(); return; }
  if (t.dataset.pb) {
    const b = A.pdb, f = t.dataset.pb;
    if (f === 'mode') { b.part = t.value === 'part'; renderPdList(); }
    else if (f === 'from' || f === 'to') { b[f] = +t.value; if (b.from > b.to) { if (f === 'from') b.to = b.from; else b.from = b.to; renderPdList(); } }
    else b.note = t.value;
    return;
  }
  if (t.dataset.pf) {
    const key = t.closest('.pd-item').dataset.key, f = t.dataset.pf, n = pdNorm(key), NP = A.M.NP;
    if (f === 'mode') { if (t.value === 'part') pdSet(key, true, [[1, Math.min(4, NP)]], n.note); else pdSet(key, false, [], n.note); }
    else if (f === 'from' || f === 'to') { const r = n.ranges[+t.dataset.ri]; r[f === 'from' ? 0 : 1] = +t.value; if (r[0] > r[1]) { if (f === 'from') r[1] = r[0]; else r[0] = r[1]; } pdSet(key, true, n.ranges, n.note); }
    else pdSet(key, n.part, n.ranges, t.value);
    saveToday(); renderPdList(); markStale(); return;
  }
  if (t.dataset.pdpr) { if (t.checked) A.pdpr[t.dataset.pdpr] = 1; else delete A.pdpr[t.dataset.pdpr]; saveToday(); renderCChips(); renderChips(); markStale(); return; }
  if (t.dataset.abs) {
    const k = t.dataset.abs;
    if (t.checked) A.absent[k] = { from: 1, to: A.M.NP, reason: REASONS[0], note: '' }; else delete A.absent[k];
    saveToday(); renderChips(); renderAbsent(); markStale(); return;
  }
  const af = t.dataset.af;
  if (af) {
    const key = t.closest('.absent-item').dataset.key, v = A.absent[key];
    if (af === 'mode') { if (t.value === 'full') { v.from = 1; v.to = A.M.NP; } else { v.from = Math.min(v.from === 1 ? 9 : v.from, A.M.NP); v.to = A.M.NP; } renderAbsent(); }
    else if (af === 'from' || af === 'to') { v[af] = +t.value; if (v.from > v.to) { if (af === 'from') v.to = v.from; else v.from = v.to; renderAbsent(); } }
    else v[af] = t.value;
    saveToday(); markStale(); return;
  }
  if (t.dataset.row) {
    const r = A.rows.find(x => x.id === t.dataset.row), val = t.value;
    r.assign = val === 'NONE' ? { type: 'NONE' } : (val === 'PK' ? { type: 'PK' } : { type: 'T', key: val });
    r.locked = r.assign.type !== 'NONE'; r.tags = r.assign.type === 'T' ? ['Ditetapkan manual'] : (r.assign.type === 'PK' ? ['PK ditetapkan manual'] : []);
    A.stats = Engine.validate(A.ctx, A.rows).stats; A.saved = false; A.dirty = true; renderResult(); return;
  }
  if (t.dataset.lock) { const r = A.rows.find(x => x.id === t.dataset.lock); r.locked = t.checked; syncLocks(); A.dirty = true; renderResult(); return; }
  if (t.dataset.tf) { A.tf[t.dataset.tf] = t.value; if (t.dataset.tf !== 'buyer') { if (t.dataset.tf !== 'lesson') A.tf.lesson = ''; render(); } return; }
  if (t.dataset.s) {
    let v = t.type === 'checkbox' ? t.checked : (t.type === 'number' ? Math.max(0, +t.value || 0) : t.value);
    setPath(A.settings, t.dataset.s, v); saveSettings();
    if (t.dataset.s === 'totalMax') $$('#tTable input[data-f=total]').forEach(x => { x.placeholder = v; });
    return;
  }
  if (t.dataset.tk) {
    const k = t.dataset.tk, f = t.dataset.f, c = A.settings.teachers[k] || (A.settings.teachers[k] = {});
    c[f] = t.type === 'checkbox' ? t.checked : ((f === 'max' || f === 'total') ? (t.value === '' ? null : Math.max(0, +t.value)) : t.value);
    saveSettings(); return;
  }
  if (t.dataset.ck) { (A.settings.classes[t.dataset.ck] || (A.settings.classes[t.dataset.ck] = {})).pk = t.checked; t.closest('.chip').classList.toggle('on', t.checked); saveSettings(); return; }
  if (t.dataset.sk) { (A.settings.subjects[t.dataset.sk] || (A.settings.subjects[t.dataset.sk] = {}))[t.dataset.f] = t.checked; saveSettings(); }
});
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'filterIn') { A.filter = t.value; renderChips(); }
  if (t.id === 'cfilterIn') { A.cfilter = t.value; renderCChips(); }
  else if (t.dataset && t.dataset.pf === 'note') { const it = t.closest('.pd-item'), n = it && pdNorm(it.dataset.key); if (n) { pdSet(it.dataset.key, n.part, n.ranges, t.value); saveToday(); } }
  else if (t.dataset && t.dataset.pb === 'note') { A.pdb.note = t.value; }
  else if (t.dataset && t.dataset.af === 'note') { const it = t.closest('.absent-item'), v = it && A.absent[it.dataset.key]; if (v) { v.note = t.value; saveToday(); } }
  else if (t.id === 'tFilter') { const f = Parse.norm(t.value); $$('#tTable tbody tr').forEach(tr => { tr.hidden = f && tr.dataset.name.indexOf(f) < 0; }); }
});
['dragover', 'dragenter'].forEach(ev => document.addEventListener(ev, e => { const d = e.target.closest('[data-drop]'); if (d) { e.preventDefault(); d.classList.add('over'); } }));
['dragleave', 'drop'].forEach(ev => document.addEventListener(ev, e => {
  const d = e.target.closest('[data-drop]'); if (!d) return;
  e.preventDefault(); d.classList.remove('over');
  if (ev === 'drop' && e.dataTransfer && e.dataTransfer.files[0]) { fileIn(d.dataset.drop, e.dataTransfer.files[0]); }
}));

function fileIn(kind, f) { if (kind === 'xml') handleXml(f); else if (kind === 'xlsx') handleXlsx(f); else handlePdf(f, kind === 'pdfC' ? 'C' : 'T'); }

/* ---------- Mula ---------- */
function restoreData(saved) {
  A.xmlReal = saved.xml || null; A.pdfX = saved.pdfX || null; A.pdfIssues = saved.pdfIssues || []; A.pdfMeta = saved.pdfMeta || A.pdfMeta; A.xl = saved.xl || null; A.xmlName = saved.xmlName || ''; A.xlName = saved.xlName || ''; A.xmlAt = saved.xmlAt || ''; A.xlAt = saved.xlAt || '';
  rebuild();
  A.tab = 'relief';
}
const saved = store.get('rg.data');
if (saved && (saved.xml || saved.pdfX)) restoreData(saved);
loadToday();
window.__app = { A, RO, teacherItems, tName, fmt, dateLabel, toast, allRows, esc, cancelAtT, pdprLine, pdList, buildPrintHtml, openData, handleXml, handleXlsx, handlePdf, generate, render };
render();
if (GAS) {
  syncPill('warn', 'Memuatkan data...');
  google.script.run.withSuccessHandler(applyRemote).withFailureHandler(err => { syncPill('err', 'Tidak dapat sambung'); toast('Tidak dapat memuatkan data daripada Google Sheet: ' + (err && err.message ? err.message : err)); }).loadAll(sync.stamps);
}
})();
