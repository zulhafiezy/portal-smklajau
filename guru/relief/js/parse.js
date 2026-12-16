/* Pembaca fail aSc Timetables (XML) dan eksport xlsx, model data dan semakan silang.
   Tiada kebergantungan luar. Berjalan di pelayar dan di Node (untuk ujian). */
(function (root) {
'use strict';

const DAY_SHORT = ['ISN', 'SEL', 'RAB', 'KHA', 'JUM'];
const DAY_NAME = ['Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat'];
const norm = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();

function decodeEntities(s) {
  if (s.indexOf('&') < 0) return s;
  return s.replace(/&(#x[0-9a-fA-F]+|#\d+|amp|lt|gt|quot|apos);/g, (m, e) => {
    if (e[0] === '#') {
      const code = (e[1] === 'x' || e[1] === 'X') ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return String.fromCodePoint(code);
    }
    return { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }[e];
  });
}

function parseAttrs(s) {
  const o = {};
  const re = /([\w:-]+)\s*=\s*"([^"]*)"/g;
  let m;
  while ((m = re.exec(s))) o[m[1]] = decodeEntities(m[2]);
  return o;
}

function decodeBytes(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let head = '';
  for (let i = 0; i < Math.min(200, u8.length); i++) head += String.fromCharCode(u8[i]);
  const m = head.match(/encoding\s*=\s*["']([\w-]+)["']/i);
  let label = m ? m[1] : 'utf-8';
  try { return new TextDecoder(label).decode(u8); }
  catch (e) { return new TextDecoder('utf-8').decode(u8); }
}

function toMin(s) {
  const [h, m] = String(s).split(':').map(Number);
  let H = h;
  if (H < 7) H += 12; // 1:00 bermaksud 13:00 dalam jadual sekolah
  return H * 60 + (m || 0);
}

/* ---------- XML aSc ---------- */
function parseXml(text) {
  const out = { periods: [], daysdefs: [], subjects: [], teachers: [], classes: [], groups: [], lessons: [], cards: [], classrooms: [] };
  const map = { period: 'periods', daysdef: 'daysdefs', subject: 'subjects', teacher: 'teachers', classroom: 'classrooms', class: 'classes', group: 'groups', lesson: 'lessons', card: 'cards' };
  const re = /<(period|daysdef|subject|teacher|classroom|class|group|lesson|card)\s([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(text))) out[map[m[1]]].push(parseAttrs(m[2]));
  if (!/<timetable\b/.test(text) || !out.teachers.length || !out.periods.length) {
    throw new Error('Ini bukan fail XML aSc Timetables yang sah (tiada guru atau waktu ditemui).');
  }
  // buang data peribadi yang tidak diperlukan
  out.teachers.forEach(t => { delete t.email; delete t.mobile; });
  return out;
}

/* ---------- ZIP / XLSX ---------- */
async function inflateRaw(u8) {
  const ds = new DecompressionStream('deflate-raw');
  const stream = new Blob([u8]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function readZipDirectory(u8) {
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('Fail xlsx tidak sah (bukan format zip).');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true);
    const csize = dv.getUint32(p + 20, true);
    const nlen = dv.getUint16(p + 28, true);
    const elen = dv.getUint16(p + 30, true);
    const clen = dv.getUint16(p + 32, true);
    const off = dv.getUint32(p + 42, true);
    const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
    files[name] = { method, csize, off };
    p += 46 + nlen + elen + clen;
  }
  return files;
}

async function zipRead(u8, files, name) {
  const f = files[name];
  if (!f) return null;
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
  const nlen = dv.getUint16(f.off + 26, true);
  const elen = dv.getUint16(f.off + 28, true);
  const start = f.off + 30 + nlen + elen;
  const data = u8.subarray(start, start + f.csize);
  const raw = f.method === 0 ? data : await inflateRaw(data);
  return new TextDecoder('utf-8').decode(raw);
}

function colIndex(ref) {
  const m = ref.match(/^([A-Z]+)/);
  let n = 0;
  for (const ch of m[1]) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function parseSharedStrings(xml) {
  const out = [];
  if (!xml) return out;
  const re = /<si>([\s\S]*?)<\/si>/g;
  let m;
  while ((m = re.exec(xml))) {
    let s = '';
    const tre = /<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g;
    let t;
    while ((t = tre.exec(m[1]))) s += t[1];
    out.push(decodeEntities(s));
  }
  return out;
}

function parseSheetRows(xml, shared) {
  const rows = [];
  const rowRe = /<row\b([^>]*?)(\/>|>([\s\S]*?)<\/row>)/g;
  let rm;
  while ((rm = rowRe.exec(xml))) {
    if (rm[2] === '/>') continue;
    const cells = [];
    const cre = /<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g;
    let cm;
    while ((cm = cre.exec(rm[3]))) {
      if (cm[2] === undefined) continue;
      const a = parseAttrs(cm[1]);
      let v = null;
      if (a.t === 'inlineStr') {
        const t = cm[2].match(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/);
        v = t ? decodeEntities(t[1]) : '';
      } else {
        const vm = cm[2].match(/<v>([\s\S]*?)<\/v>/);
        if (!vm) continue;
        v = a.t === 's' ? shared[+vm[1]] : decodeEntities(vm[1]);
      }
      cells[colIndex(a.r)] = v;
    }
    if (cells.some(c => c != null && String(c).trim() !== '')) rows.push(cells);
  }
  return rows;
}

function rowsToObjects(rows) {
  const hi = rows.findIndex(r => r.filter(c => c != null && String(c).trim() !== '').length >= 2);
  if (hi < 0) return { headers: [], rows: [] };
  const hdr = [];
  rows[hi].forEach((c, i) => { if (c != null && String(c).trim() !== '') hdr[i] = String(c).trim(); });
  const out = [];
  for (let r = hi + 1; r < rows.length; r++) {
    const o = {};
    let any = false;
    hdr.forEach((h, i) => {
      if (!h) return;
      const v = rows[r][i];
      o[h] = v == null ? '' : String(v).trim();
      if (o[h] !== '') any = true;
    });
    if (any) out.push(o);
  }
  return { headers: hdr.filter(Boolean), rows: out };
}

const WANTED_SHEETS = ['Lessons', 'Classes', 'Teachers', 'Subjects'];

async function readXlsx(buf) {
  const u8 = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  const files = readZipDirectory(u8);
  const wb = await zipRead(u8, files, 'xl/workbook.xml');
  if (!wb) throw new Error('Fail xlsx tidak sah (workbook.xml tiada).');
  const rels = await zipRead(u8, files, 'xl/_rels/workbook.xml.rels');
  const relMap = {};
  const rre = /<Relationship\b([^>]*?)\/?>/g;
  let m;
  while ((m = rre.exec(rels || ''))) { const a = parseAttrs(m[1]); relMap[a.Id] = a.Target; }
  const shared = parseSharedStrings(await zipRead(u8, files, 'xl/sharedStrings.xml'));
  const sheetList = [];
  const sre = /<sheet\b([^>]*?)\/?>/g;
  while ((m = sre.exec(wb))) {
    const a = parseAttrs(m[1]);
    const rid = a['r:id'];
    let target = relMap[rid] || '';
    target = target.replace(/^\//, '');
    if (!/^xl\//.test(target)) target = 'xl/' + target;
    sheetList.push({ name: a.name, path: target });
  }
  const sheets = {};
  for (const s of sheetList) {
    const want = WANTED_SHEETS.find(w => w.toLowerCase() === String(s.name).toLowerCase());
    if (!want) continue;
    const xml = await zipRead(u8, files, s.path);
    if (!xml) continue;
    sheets[want] = rowsToObjects(parseSheetRows(xml, shared));
  }
  const missing = ['Lessons', 'Teachers', 'Classes'].filter(n => !sheets[n]);
  if (missing.length) throw new Error('Sheet xlsx berikut tidak ditemui: ' + missing.join(', ') + '. Gunakan eksport "Excel" aSc Timetables yang mengandungi sheet Lessons, Classes, Teachers.');
  return sheets;
}

/* ---------- Time-off: "SEL: 1-2; RAB: 13; ISN-JUM: 1" ---------- */
function parseTimeOff(str) {
  const set = new Set();
  const bad = [];
  if (!str) return { set, bad };
  for (const part of String(str).split(';')) {
    const t = part.trim();
    if (!t) continue;
    const m = t.match(/^([A-Za-z]{3}(?:\s*[-,]\s*[A-Za-z]{3})*)\s*:\s*(.+)$/);
    if (!m) { bad.push(t); continue; }
    const days = new Set();
    let ok = true;
    for (const seg of m[1].replace(/\s+/g, '').split(',')) {
      const r = seg.split('-');
      const a = DAY_SHORT.indexOf(r[0].toUpperCase());
      const b = r.length > 1 ? DAY_SHORT.indexOf(r[1].toUpperCase()) : a;
      if (a < 0 || b < 0) { ok = false; break; }
      for (let d = Math.min(a, b); d <= Math.max(a, b); d++) days.add(d);
    }
    const periods = [];
    for (const seg of m[2].replace(/\s+/g, '').split(',')) {
      const r = seg.split('-').map(Number);
      if (r.some(isNaN)) { ok = false; break; }
      const lo = Math.min(r[0], r[r.length - 1]), hi = Math.max(r[0], r[r.length - 1]);
      for (let p = lo; p <= hi; p++) periods.push(p);
    }
    if (!ok) { bad.push(t); continue; }
    days.forEach(d => periods.forEach(p => set.add(d + ':' + p)));
  }
  return { set, bad };
}

/* ---------- Model ---------- */
function lengthOf(s) {
  const v = String(s || '').trim().toLowerCase();
  if (v === 'single') return 1;
  if (v === 'double') return 2;
  if (v === 'triple') return 3;
  const n = parseInt(v, 10);
  return isNaN(n) ? 1 : n;
}

function splitList(s) {
  return String(s || '').split(',').map(x => x.trim()).filter(Boolean);
}

function buildModel(x, xl) {
  const M = { hasXlsx: !!xl, warnings: [] };
  M.periods = x.periods.map(p => ({ n: +p.period, name: p.name, start: toMin(p.starttime), end: toMin(p.endtime) })).sort((a, b) => a.n - b.n);
  M.NP = M.periods.reduce((a, p) => Math.max(a, p.n), 0);
  M.periodByN = {};
  M.periods.forEach(p => { M.periodByN[p.n] = p; });

  const xt = new Map(), xc = new Map();
  if (xl && xl.Teachers) xl.Teachers.rows.forEach(r => xt.set(norm(r['Name']), r));
  if (xl && xl.Classes) xl.Classes.rows.forEach(r => xc.set(norm(r['Class']), r));

  M.badTimeOff = [];
  M.teachers = x.teachers.map(t => {
    const key = norm(t.name);
    const r = xt.get(key);
    let timeoff = new Set();
    if (r) {
      const p = parseTimeOff(r['Time off']);
      timeoff = p.set;
      p.bad.forEach(b => M.badTimeOff.push(t.name + ': ' + b));
    }
    return { id: t.id, key, name: t.name, short: t.short, timeoff, contract: r ? r['Contract'] : '', inXlsx: !!r };
  });
  M.classes = x.classes.map(c => {
    const key = norm(c.name);
    const r = xc.get(key);
    let timeoff = new Set();
    if (r) {
      const p = parseTimeOff(r['Time off']);
      timeoff = p.set;
      p.bad.forEach(b => M.badTimeOff.push('Kelas ' + c.name + ': ' + b));
    }
    return { id: c.id, key, name: c.name, short: c.short, teacherId: c.teacherid || '', timeoff, inXlsx: !!r };
  });
  M.subjects = x.subjects.map(s => ({ id: s.id, name: s.name.trim(), key: norm(s.name), short: s.short }));
  M.groups = {};
  x.groups.forEach(g => { M.groups[g.id] = { id: g.id, name: g.name, classId: g.classid, entire: g.entireclass === '1', div: g.divisiontag }; });

  M.tById = {}; M.teachers.forEach(t => { M.tById[t.id] = t; });
  M.cById = {}; M.classes.forEach(c => { M.cById[c.id] = c; });
  M.sById = {}; M.subjects.forEach(s => { M.sById[s.id] = s; });

  M.lessons = {};
  x.lessons.forEach(l => {
    M.lessons[l.id] = {
      id: l.id, subjectId: l.subjectid,
      classIds: splitList(l.classids), groupIds: splitList(l.groupids), teacherIds: splitList(l.teacherids),
      ppc: parseInt(l.periodspercard, 10) || 1, ppw: parseFloat(l.periodsperweek) || 0
    };
  });

  M.cards = [];
  M.lessonDays = {}; // lid -> d -> Set(p)
  x.cards.forEach(c => {
    const L = M.lessons[c.lessonid];
    if (!L) return;
    const days = String(c.days || '');
    for (let d = 0; d < 5; d++) {
      if (days[d] !== '1') continue;
      const p = parseInt(c.period, 10);
      M.cards.push({ lid: c.lessonid, d, p });
      ((M.lessonDays[c.lessonid] = M.lessonDays[c.lessonid] || {})[d] = (M.lessonDays[c.lessonid] || {})[d] || new Set()).add(p);
    }
  });

  // jadual guru dan kelas
  M.tSched = {}; M.cSched = {};
  M.teachers.forEach(t => { M.tSched[t.id] = [new Map(), new Map(), new Map(), new Map(), new Map()]; });
  M.classes.forEach(c => { M.cSched[c.id] = [new Map(), new Map(), new Map(), new Map(), new Map()]; });
  const push = (mp, p, lid) => { const a = mp.get(p) || []; if (a.indexOf(lid) < 0) a.push(lid); mp.set(p, a); };
  M.cards.forEach(cd => {
    const L = M.lessons[cd.lid];
    L.teacherIds.forEach(tid => { if (M.tSched[tid]) push(M.tSched[tid][cd.d], cd.p, cd.lid); });
    L.classIds.forEach(cid => { if (M.cSched[cid]) push(M.cSched[cid][cd.d], cd.p, cd.lid); });
  });

  // guru yang mengajar sesuatu kelas / subjek
  M.classTeachers = {}; M.subjectTeachers = {};
  Object.values(M.lessons).forEach(L => {
    if (!L.classIds.length) return;
    L.teacherIds.forEach(tid => {
      L.classIds.forEach(cid => { (M.classTeachers[cid] = M.classTeachers[cid] || new Set()).add(tid); });
      (M.subjectTeachers[L.subjectId] = M.subjectTeachers[L.subjectId] || new Set()).add(tid);
    });
  });
  return M;
}

/* ---------- Semakan silang ---------- */
function crosscheck(M, x, xl) {
  const issues = [];
  const add = (level, area, title, items) => issues.push({ level, area, title, items: items || [] });
  const nLessonsXml = Object.keys(M.lessons).length;

  if (!xl) {
    add('warn', 'Fail', 'Fail xlsx belum dimuat naik. Maklumat time-off guru tidak ada dalam XML, jadi guru tidak dapat dielakkan pada waktu time-off mereka.');
    return issues;
  }

  // 1. nama guru / kelas
  const xlT = new Set(xl.Teachers.rows.map(r => norm(r['Name'])).filter(Boolean));
  const xmT = new Set(M.teachers.map(t => t.key));
  const tOnlyXml = M.teachers.filter(t => !xlT.has(t.key)).map(t => t.name);
  const tOnlyXlsx = [...xlT].filter(k => !xmT.has(k));
  if (tOnlyXml.length) add('warn', 'Guru', tOnlyXml.length + ' guru ada dalam XML tetapi tiada dalam xlsx (time-off mereka tidak dapat dibaca)', tOnlyXml);
  if (tOnlyXlsx.length) add('warn', 'Guru', tOnlyXlsx.length + ' guru ada dalam xlsx tetapi tiada dalam XML (tidak boleh dipilih untuk relief)', tOnlyXlsx);
  const xlC = new Set(xl.Classes.rows.map(r => norm(r['Class'])).filter(Boolean));
  const xmC = new Set(M.classes.map(c => c.key));
  const cOnlyXml = M.classes.filter(c => !xlC.has(c.key)).map(c => c.name);
  const cOnlyXlsx = [...xlC].filter(k => !xmC.has(k));
  if (cOnlyXml.length) add('warn', 'Kelas', cOnlyXml.length + ' kelas ada dalam XML tetapi tiada dalam xlsx', cOnlyXml);
  if (cOnlyXlsx.length) add('warn', 'Kelas', cOnlyXlsx.length + ' kelas ada dalam xlsx tetapi tiada dalam XML', cOnlyXlsx);
  if (xl.Subjects) {
    const xlS = new Set(xl.Subjects.rows.map(r => norm(r['Subject']) + '|' + norm(r['Short'])));
    const xmS = new Set(M.subjects.map(s => s.key + '|' + norm(s.short)));
    const a = [...xmS].filter(k => !xlS.has(k)), b = [...xlS].filter(k => !xmS.has(k));
    if (a.length || b.length) add('warn', 'Subjek', 'Senarai subjek tidak sama antara XML dan xlsx', a.map(k => 'Hanya XML: ' + k).concat(b.map(k => 'Hanya xlsx: ' + k)));
  }

  // 2. pelajaran
  const tName = id => (M.tById[id] ? M.tById[id].name : id);
  const keyOf = (subj, classes, teachers, groups) => [norm(subj), classes.map(norm).sort().join('|'), teachers.map(norm).sort().join('|'), groups.map(norm).sort().join('|')].join('#');
  const labelOf = (subj, classes, teachers, groups) => (teachers.join(' + ') || 'Tanpa guru') + ' | ' + (classes.join(', ') || 'Tanpa kelas') + ' | ' + subj + (groups.length && groups.some(g => norm(g) !== 'ENTIRE CLASS') ? ' (' + groups.join(', ') + ')' : '');
  const xlMap = new Map();
  xl.Lessons.rows.forEach(r => {
    const t = splitList(r['Teacher']).filter(n => norm(n) !== 'WITHOUT TEACHER');
    const c = splitList(r['Class']).filter(n => norm(n) !== 'WITHOUT CLASS');
    const g = splitList(r['Group']);
    const ppw = lengthOf(r['Length']) * (parseFloat(r['Lessons/week']) || 0);
    const k = keyOf(r['Subject'], c, t, g);
    const e = xlMap.get(k) || { label: labelOf(r['Subject'], c, t, g), ppw: 0 };
    e.ppw += ppw; xlMap.set(k, e);
  });
  const xmMap = new Map();
  Object.values(M.lessons).forEach(L => {
    const s = M.sById[L.subjectId];
    const t = L.teacherIds.map(tName);
    const c = L.classIds.map(id => M.cById[id] ? M.cById[id].name : id);
    const g = L.groupIds.map(id => M.groups[id] ? M.groups[id].name : id);
    const k = keyOf(s ? s.short : '', c, t, g);
    const e = xmMap.get(k) || { label: labelOf(s ? s.short : '?', c, t, g), ppw: 0 };
    e.ppw += L.ppw; xmMap.set(k, e);
  });
  const onlyXlsx = [], onlyXml = [], diff = [];
  xlMap.forEach((e, k) => { const o = xmMap.get(k); if (!o) onlyXlsx.push(e.label + ' (' + e.ppw + ' waktu/minggu)'); else if (Math.abs(o.ppw - e.ppw) > 0.01) diff.push(e.label + ': xlsx ' + e.ppw + ', XML ' + o.ppw); });
  xmMap.forEach((e, k) => { if (!xlMap.has(k)) onlyXml.push(e.label + ' (' + e.ppw + ' waktu/minggu)'); });
  const nXlsx = xl.Lessons.rows.length;
  if (nXlsx > 0 && nLessonsXml < nXlsx * 0.9) {
    add('error', 'Pelajaran', 'XML hanya mengandungi ' + nLessonsXml + ' pelajaran, sedangkan xlsx ada ' + nXlsx + '. XML ini nampaknya eksport separa. Eksport semula XML selepas jadual siap dijana.', []);
  } else if (onlyXlsx.length) {
    add('error', 'Pelajaran', onlyXlsx.length + ' pelajaran ada dalam xlsx tetapi tiada dalam XML', onlyXlsx);
  }
  if (onlyXml.length) add('warn', 'Pelajaran', onlyXml.length + ' pelajaran ada dalam XML tetapi tiada dalam xlsx', onlyXml);
  if (diff.length) add('warn', 'Pelajaran', diff.length + ' pelajaran berbeza bilangan waktu seminggu antara xlsx dan XML', diff);

  // 3. penempatan
  const under = [];
  let req = 0, placed = 0;
  Object.values(M.lessons).forEach(L => {
    if (!L.teacherIds.length && !L.classIds.length) return;
    const n = M.lessonDays[L.id] ? Object.values(M.lessonDays[L.id]).reduce((a, s) => a + s.size, 0) : 0;
    req += L.ppw; placed += Math.min(n, L.ppw);
    if (n < L.ppw - 0.01) {
      const s = M.sById[L.subjectId];
      under.push(labelOf(s ? s.short : '?', L.classIds.map(id => M.cById[id] ? M.cById[id].name : id), L.teacherIds.map(tName), []) + ': diletakkan ' + n + ' daripada ' + L.ppw + ' waktu');
    }
  });
  if (under.length) add(placed === 0 ? 'error' : 'warn', 'Jadual', 'Jadual belum lengkap: ' + placed + ' daripada ' + req + ' waktu mengajar sudah diletakkan dalam XML. Relief hanya boleh dijana untuk waktu yang sudah diletakkan.', under);
  else add('ok', 'Jadual', 'Semua pelajaran dalam XML sudah diletakkan sepenuhnya (' + placed + ' waktu).');

  // 4. pertindihan dalam XML
  const tConf = [], cConf = [];
  M.teachers.forEach(t => {
    for (let d = 0; d < 5; d++) M.tSched[t.id][d].forEach((arr, p) => {
      if (arr.length > 1) tConf.push(t.name + ', ' + DAY_NAME[d] + ' waktu ' + p + ' (' + arr.length + ' pelajaran serentak)');
    });
  });
  const groupsOverlap = (g1, g2) => !g1 || !g2 || g1.entire || g2.entire || g1.id === g2.id || g1.div !== g2.div;
  M.classes.forEach(c => {
    for (let d = 0; d < 5; d++) M.cSched[c.id][d].forEach((arr, p) => {
      if (arr.length < 2) return;
      for (let i = 0; i < arr.length; i++) for (let j = i + 1; j < arr.length; j++) {
        const gi = M.lessons[arr[i]].groupIds.map(id => M.groups[id]).find(g => g && g.classId === c.id);
        const gj = M.lessons[arr[j]].groupIds.map(id => M.groups[id]).find(g => g && g.classId === c.id);
        if (groupsOverlap(gi, gj)) { cConf.push(c.name + ', ' + DAY_NAME[d] + ' waktu ' + p); return; }
      }
    });
  });
  if (tConf.length) add('error', 'Pertindihan', tConf.length + ' pertindihan guru dalam XML (guru mengajar dua pelajaran pada waktu sama)', tConf);
  if (cConf.length) add('error', 'Pertindihan', cConf.length + ' pertindihan kelas dalam XML', cConf);

  // 5. time-off
  const tOff = [], cOff = [];
  const tOffDuty = [];
  M.teachers.forEach(t => {
    if (!t.timeoff.size) return;
    for (let d = 0; d < 5; d++) M.tSched[t.id][d].forEach((arr, p) => {
      if (!t.timeoff.has(d + ':' + p)) return;
      const onlyDuty = arr.every(lid => !M.lessons[lid].classIds.length);
      (onlyDuty ? tOffDuty : tOff).push(t.name + ' ada ' + (onlyDuty ? 'tugas tanpa kelas' : 'pelajaran') + ' pada ' + DAY_NAME[d] + ' waktu ' + p + ' yang ditetapkan time-off');
    });
  });
  M.classes.forEach(c => {
    if (!c.timeoff.size) return;
    for (let d = 0; d < 5; d++) M.cSched[c.id][d].forEach((arr, p) => {
      if (!c.timeoff.has(d + ':' + p)) return;
      const hasTeacher = arr.some(lid => M.lessons[lid].teacherIds.length);
      if (hasTeacher) cOff.push(c.name + ' ada pelajaran pada ' + DAY_NAME[d] + ' waktu ' + p + ' yang ditetapkan time-off kelas');
    });
  });
  if (tOff.length) add('warn', 'Time-off', tOff.length + ' pelajaran melanggar time-off guru. Semak sama ada ini disengajakan; relief tetap mengelak guru pada waktu time-off mereka.', tOff);
  if (tOffDuty.length) add('warn', 'Time-off', tOffDuty.length + ' tugas tanpa kelas (cth. acara seluruh sekolah) jatuh pada waktu time-off guru. Ini tidak menjejaskan relief tetapi semak jika tidak dijangka', tOffDuty);
  if (cOff.length) add('warn', 'Time-off', cOff.length + ' pelajaran melanggar time-off kelas', cOff);
  const nTO = M.teachers.filter(t => t.timeoff.size).length;
  if (!tOff.length && !tOffDuty.length && !cOff.length) add('ok', 'Time-off', 'Time-off dibaca untuk ' + nTO + ' guru dan tiada pelanggaran dalam jadual.');
  if (M.badTimeOff.length) add('warn', 'Time-off', M.badTimeOff.length + ' entri time-off tidak dapat difahami dan diabaikan', M.badTimeOff);

  if (!issues.some(i => i.level === 'error' || i.level === 'warn')) add('ok', 'Keseluruhan', 'XML dan xlsx sepadan.');
  if (M.srcName === 'PDF') issues.forEach(i => { i.title = i.title.replace(/\bXML\b/g, 'jadual PDF'); i.items = i.items.map(t => String(t).replace(/\bXML\b/g, 'PDF')); });
  return issues;
}

const api = { DAY_SHORT, DAY_NAME, norm, decodeBytes, parseXml, readXlsx, parseTimeOff, buildModel, crosscheck, toMin, lengthOf };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.Parse = api;
})(typeof self !== 'undefined' ? self : this);
