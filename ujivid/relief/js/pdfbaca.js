/* Pembaca jadual guru dan jadual kelas daripada PDF yang dicetak oleh aSc Timetables.
   Bahagian 1: ekstrak teks dan garisan daripada halaman PDF (pdf.js).
   Bahagian 2: analisis susun atur grid (hari x waktu) kepada kad. Bahagian ini tulen dan tidak bergantung pada pdf.js. */
(function (root) {
'use strict';

const norm = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();
const compact = s => norm(s).replace(/[\s\/\-.,]+/g, '');

/* ---------- Bahagian 1: pdf.js ---------- */
function mul(m, n) { // m diikuti n (PDF: baru = n x m untuk transform baharu)
  return [n[0] * m[0] + n[1] * m[2], n[0] * m[1] + n[1] * m[3], n[2] * m[0] + n[3] * m[2], n[2] * m[1] + n[3] * m[3], n[4] * m[0] + n[5] * m[2] + m[4], n[4] * m[1] + n[5] * m[3] + m[5]];
}
async function extractPage(lib, page) {
  const OPS = lib.OPS;
  const vp = page.getViewport({ scale: 1 });
  const W = vp.width, H = vp.height;
  const tc = await page.getTextContent();
  const items = [];
  tc.items.forEach(it => {
    if (!it.str || !it.str.trim()) return;
    const size = Math.abs(it.transform[3]) || it.height || 0;
    const p = vp.convertToViewportPoint(it.transform[4], it.transform[5]);
    items.push({ s: it.str.trim(), x0: p[0], x1: p[0] + it.width, top: p[1] - size, bottom: p[1], size });
  });
  const ol = await page.getOperatorList();
  const segs = [];
  let ctm = [1, 0, 0, 1, 0, 0]; const stack = [];
  const pt = (x, y) => { const u = [x * ctm[0] + y * ctm[2] + ctm[4], x * ctm[1] + y * ctm[3] + ctm[5]]; return vp.convertToViewportPoint(u[0], u[1]); };
  let path = [];
  const flush = () => {
    path.forEach(sg => segs.push(sg));
    path = [];
  };
  for (let i = 0; i < ol.fnArray.length; i++) {
    const fn = ol.fnArray[i], a = ol.argsArray[i];
    if (fn === OPS.save) stack.push(ctm.slice());
    else if (fn === OPS.restore) ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    else if (fn === OPS.transform) ctm = mul(a, ctm);
    else if (fn === OPS.constructPath) {
      const ops = a[0], co = a[1]; let k = 0, cur = null, start = null;
      for (const op of ops) {
        if (op === OPS.moveTo) { cur = pt(co[k], co[k + 1]); start = cur; k += 2; }
        else if (op === OPS.lineTo) { const n = pt(co[k], co[k + 1]); k += 2; if (cur) path.push({ x0: Math.min(cur[0], n[0]), x1: Math.max(cur[0], n[0]), y0: Math.min(cur[1], n[1]), y1: Math.max(cur[1], n[1]) }); cur = n; }
        else if (op === OPS.curveTo) k += 6;
        else if (op === OPS.curveTo2 || op === OPS.curveTo3) k += 4;
        else if (op === OPS.closePath) { if (cur && start) path.push({ x0: Math.min(cur[0], start[0]), x1: Math.max(cur[0], start[0]), y0: Math.min(cur[1], start[1]), y1: Math.max(cur[1], start[1]) }); cur = start; }
        else if (op === OPS.rectangle) {
          const x = co[k], y = co[k + 1], w = co[k + 2], h = co[k + 3]; k += 4;
          const p1 = pt(x, y), p2 = pt(x + w, y + h);
          const bx0 = Math.min(p1[0], p2[0]), bx1 = Math.max(p1[0], p2[0]), by0 = Math.min(p1[1], p2[1]), by1 = Math.max(p1[1], p2[1]);
          // segi empat nipis dianggap garisan
          if (bx1 - bx0 <= 2.5) path.push({ x0: (bx0 + bx1) / 2, x1: (bx0 + bx1) / 2, y0: by0, y1: by1 });
          else if (by1 - by0 <= 2.5) path.push({ x0: bx0, x1: bx1, y0: (by0 + by1) / 2, y1: (by0 + by1) / 2 });
          else { path.push({ x0: bx0, x1: bx0, y0: by0, y1: by1 }, { x0: bx1, x1: bx1, y0: by0, y1: by1 }, { x0: bx0, x1: bx1, y0: by0, y1: by0 }, { x0: bx0, x1: bx1, y0: by1, y1: by1 }); }
        }
      }
    } else if (fn === OPS.stroke || fn === OPS.closeStroke || fn === OPS.fillStroke || fn === OPS.closeFillStroke || fn === OPS.eoFillStroke || fn === OPS.closeEOFillStroke) flush();
    else if (fn === OPS.fill || fn === OPS.eoFill || fn === OPS.endPath) path = [];
  }
  return { W, H, items, segs };
}

/* ---------- Bahagian 2: susun atur ---------- */
const uniq = (arr, tol) => {
  const s = arr.slice().sort((a, b) => a - b), out = [];
  s.forEach(v => { if (!out.length || v - out[out.length - 1] > tol) out.push(v); });
  return out;
};

/* Mengembalikan kad dalam grid. Setiap kad: { d, p1, p2, sub, nsub, texts[] } */
function layoutPage(pg) {
  const W = pg.W;
  const V = [], Hh = [];
  pg.segs.forEach(s => {
    if (s.x1 - s.x0 < 0.8 && s.y1 - s.y0 > 3) V.push({ x: (s.x0 + s.x1) / 2, y0: s.y0, y1: s.y1 });
    else if (s.y1 - s.y0 < 0.8 && s.x1 - s.x0 > 3) Hh.push({ y: (s.y0 + s.y1) / 2, x0: s.x0, x1: s.x1 });
  });
  // garisan mengufuk yang lebar: atas jadual, bawah pengepala, bawah jadual
  const wide = uniq(Hh.filter(l => l.x1 - l.x0 > W * 0.75).map(l => l.y), 1.5);
  if (wide.length < 3) return null;
  const top = wide[0], hb = wide[1], bottom = wide[wide.length - 1];
  const hdrV = uniq(V.filter(l => l.y0 <= top + 1.5 && l.y1 >= hb - 1.5).map(l => l.x), 1.5);
  if (hdrV.length < 4) return null;
  const edges = hdrV.slice(1); // lajur pertama ialah lajur nama hari
  const NC = edges.length - 1;
  const colOf = (x, right) => { let b = 0, bd = 1e9; edges.forEach((e, i) => { const d = Math.abs(e - x); if (d < bd) { bd = d; b = i; } }); return right ? b : b + 1; }; // p1 = indeks tepi kiri + 1, p2 = indeks tepi kanan
  const ND = 5, rowH = (bottom - hb) / ND;
  // masa pengepala
  const hdr = pg.items.filter(t => t.top >= top && t.bottom <= hb + 1);
  const cards = [];
  for (let d = 0; d < ND; d++) {
    const bt = hb + rowH * d, bb = bt + rowH;
    const vs = uniq(V.filter(l => l.y0 <= bt + 2 && l.y1 >= bb - 2 && l.x > edges[0] + 1 && l.x < edges[NC] - 1).map(l => l.x), 1.5);
    const segEdges = [edges[0]].concat(vs, [edges[NC]]);
    for (let i = 0; i + 1 < segEdges.length; i++) {
      const a = segEdges[i], b = segEdges[i + 1];
      const inner = uniq(Hh.filter(l => l.y > bt + 4 && l.y < bb - 4 && l.x0 <= a + 2 && l.x1 >= b - 2).map(l => l.y), 1.5);
      const ys = [bt].concat(inner, [bb]);
      const nsub = ys.length - 1;
      for (let j = 0; j < nsub; j++) {
        const texts = pg.items.filter(t => { const cx = (t.x0 + t.x1) / 2, cy = (t.top + t.bottom) / 2; return cx >= a - 0.5 && cx <= b + 0.5 && cy >= ys[j] && cy <= ys[j + 1]; });
        if (!texts.length) continue;
        texts.sort((p, q) => (Math.round(p.top / 3) - Math.round(q.top / 3)) || (p.x0 - q.x0));
        cards.push({ d, p1: colOf(a, false), p2: colOf(b, true), sub: j, nsub, texts });
      }
    }
  }
  return { top, hb, bottom, edges, NC, hdr, cards };
}

/* ---------- Semantik halaman ---------- */
function pageTitle(pg) {
  // tajuk besar: saiz fon terbesar di atas jadual
  const L = layoutPage(pg);
  const head = pg.items.filter(t => t.bottom < (L ? L.top + 1 : 80));
  return head;
}
function headerTimes(L) {
  // "7:00 - 7:30" bagi setiap lajur
  const out = [];
  for (let c = 0; c < L.NC; c++) {
    const a = L.edges[c], b = L.edges[c + 1];
    const t = L.hdr.filter(x => (x.x0 + x.x1) / 2 >= a && (x.x0 + x.x1) / 2 <= b && /\d:\d\d/.test(x.s));
    const txt = t.map(x => x.s).join(' ');
    const m = txt.match(/(\d{1,2}:\d\d)\s*-\s*(\d{1,2}:\d\d)/);
    out.push(m ? { start: m[1], end: m[2] } : null);
  }
  return out;
}

/* Padankan teks kelas besar dengan senarai singkatan kelas yang diketahui. */
function parseClassLabel(txt, shorts) {
  const s = compact(txt);
  const list = shorts.map(x => ({ x, c: compact(x) })).sort((a, b) => b.c.length - a.c.length);
  const out = []; let i = 0;
  while (i < s.length) {
    const m = list.find(e => s.startsWith(e.c, i));
    if (!m) return null;
    out.push(m.x); i += m.c.length;
  }
  return out;
}

/* Halaman guru -> kad ({d,p1,p2,classes[],subject,group,duty}) */
function readTeacherPage(pg, ctx) {
  const L = layoutPage(pg);
  if (!L) return null;
  const lines = pg.items.filter(t => t.top < L.top && t.top > 15).map(t => t.s).join(' ');
  const m = lines.match(/Teacher\s+(.+?)\s+SMK\s+Lajau/i) || lines.match(/Teacher\s+(.+)$/i);
  const name = m ? m[1].trim() : '';
  const times = headerTimes(L);
  const cards = [];
  L.cards.forEach(c => {
    const maxSize = Math.max(...c.texts.map(t => t.size));
    const big = c.texts.filter(t => t.size >= Math.max(15, maxSize * 0.8));
    const small = c.texts.filter(t => !big.includes(t));
    const isLesson = big.length && big[0].size > 13;
    if (isLesson) {
      const classes = parseClassLabel(big.map(t => t.s).join(' '), ctx.classShorts);
      const sj = small[0] ? small[0].s : '';
      const rest = small.slice(1).map(t => t.s).join(' ');
      cards.push({ d: c.d, p1: c.p1, p2: c.p2, classes: classes || [], rawClass: big.map(t => t.s).join(' '), subject: sj, group: rest, duty: false, bad: !classes });
    } else {
      const hit = c.texts.find(t => ctx.subjectKeys && ctx.subjectKeys.has(compact(t.s)));
      cards.push({ d: c.d, p1: c.p1, p2: c.p2, classes: [], rawClass: '', subject: hit ? hit.s : c.texts.map(t => t.s).join(' '), group: '', duty: true });
    }
  });
  return { name, times, cards };
}

/* Nama guru kelas daripada pengepala: hanya teks selepas "Class teacher :" pada item itu sendiri
   (atau item terus di kanannya), bukan nama sekolah / kelas yang turut ada dalam pengepala. */
const CT_RE = /(?:Class\s*teacher|Guru\s*kelas)\s*:?\s*/i;
function classTeacherOf(head) {
  const i = head.findIndex(t => CT_RE.test(t.s));
  if (i < 0) return '';
  const it = head[i];
  let nm = it.s.slice(it.s.search(CT_RE)).replace(CT_RE, '').trim();
  if (!nm) {
    const nx = head.filter(t => t !== it && Math.abs(t.top - it.top) < 2 && t.x0 > it.x0).sort((a, b) => a.x0 - b.x0)[0];
    nm = nx ? nx.s.trim() : '';
  }
  return nm.replace(/\s*(SEKOLAH\s+MENENGAH|SMK\s).*$/i, '').trim();
}

/* Halaman kelas -> kad ({d,p1,p2,subject,teachers[]}) */
function readClassPage(pg, ctx) {
  const L = layoutPage(pg);
  if (!L) return null;
  const head = pg.items.filter(t => t.top < L.top + 1);
  const title = head.slice().sort((a, b) => b.size - a.size);
  // nama kelas: baris dengan saiz terbesar selepas tajuk sekolah (cth. "1 AMANAH")
  const sizes = uniq(head.map(t => Math.round(t.size * 10) / 10), 0.3).sort((a, b) => b - a);
  const nameTxt = head.filter(t => /^\d/.test(t.s) || sizes.length && t.size >= sizes[Math.min(1, sizes.length - 1)] - 0.3).sort((a, b) => a.x0 - b.x0);
  const classTeacher = classTeacherOf(head);
  let name = '';
  const headN = norm(head.map(t => t.s).join(' '));
  const cand = ctx.classNames.filter(n => headN.indexOf(n) >= 0).sort((a, b) => b.length - a.length)[0];
  if (cand) name = cand; else {
    const big = head.filter(t => t.size > 15 && !/SEKOLAH|MENENGAH|KEBANGSAAN|LAJAU/i.test(t.s));
    name = big.sort((a, b) => a.x0 - b.x0).map(t => t.s).join(' ');
  }
  const cards = [];
  L.cards.forEach(c => {
    const maxSize = Math.max(...c.texts.map(t => t.size));
    // subjek ialah teks terbesar; baki ialah nama guru atau subjek kecil (pendua)
    const bigT = c.texts.filter(t => t.size >= maxSize * 0.85);
    const subj = bigT.map(t => t.s).join(' ');
    const others = c.texts.filter(t => !bigT.includes(t) && !(norm(t.s) === norm(subj))).map(t => t.s);
    cards.push({ d: c.d, p1: c.p1, p2: c.p2, sub: c.sub, nsub: c.nsub, subject: subj, rest: others });
  });
  return { name, classTeacher, cards };
}

/* ---------- Bahagian 3: bina data setara XML daripada PDF dan xlsx ---------- */
function buildFromPdf(Parse, tpages, cpages, xl) {
  const rep = { notes: [], unplacedLessons: [], leftoverTeacher: [], leftoverClass: [], classMismatch: [], badLabels: [], classTeacherDiff: [] };
  const N = Parse.norm;
  const x = { periods: [], daysdefs: [], subjects: [], teachers: [], classes: [], groups: [], lessons: [], cards: [] };

  // senarai asas daripada xlsx
  xl.Teachers.rows.filter(r => r['Name']).forEach((r, i) => x.teachers.push({ id: 'T' + (i + 1), name: String(r['Name']).trim(), short: r['Short'] || '' }));
  xl.Classes.rows.filter(r => r['Class']).forEach((r, i) => x.classes.push({ id: 'C' + (i + 1), name: String(r['Class']).trim(), short: r['Short'] || '', teacherid: '' }));
  (xl.Subjects ? xl.Subjects.rows : []).filter(r => r['Subject']).forEach((r, i) => x.subjects.push({ id: 'S' + (i + 1), name: String(r['Subject']), short: r['Short'] || '' }));
  const tByName = new Map(x.teachers.map(t => [N(t.name), t]));
  const cByName = new Map(x.classes.map(c => [N(c.name), c]));
  const cByShort = new Map(x.classes.map(c => [compact(c.short), c]));
  const subjByCompact = new Map();
  x.subjects.forEach(s => { const k = compact(s.short); if (k && !subjByCompact.has(k)) subjByCompact.set(k, s); });
  x.subjects.forEach(s => { const k = compact(s.name); if (k && !subjByCompact.has(k)) subjByCompact.set(k, s); });

  // waktu daripada pengepala halaman guru pertama
  const times = (tpages[0] && tpages[0].times) || [];
  times.forEach((t, i) => { if (t) x.periods.push({ name: String(i + 1), short: String(i + 1), period: String(i + 1), starttime: t.start, endtime: t.end }); });
  if (!x.periods.length) rep.notes.push('Masa waktu tidak dapat dibaca daripada pengepala PDF.');

  // guru kelas: lajur "Class teacher" dalam sheet Teachers xlsx (kod ringkas kelas), kemudian PDF kelas mengisi yang tiada
  const tByShort = new Map(x.teachers.filter(t => t.short).map(t => [compact(t.short), t]));
  const tByCompact = new Map(x.teachers.map(t => [compact(t.name), t]));
  const cariGuru = nm => { const k = String(nm || '').trim(); if (!k) return null; return tByName.get(N(k)) || tByCompact.get(compact(k)) || tByShort.get(compact(k)) || null; };
  const cariKelas = v => { const k = String(v || '').trim(); if (!k) return null; return cByShort.get(compact(k)) || cByName.get(N(k)) || x.classes.find(c => compact(c.name) === compact(k)) || null; };
  const ctKey = xl.Teachers.rows.length ? Object.keys(xl.Teachers.rows[0]).find(k => /^\s*(class\s*teacher|guru\s*kelas)\s*$/i.test(k)) : null;
  const dariXl = new Map();
  if (ctKey) xl.Teachers.rows.filter(r => r['Name']).forEach(r => {
    const v = String(r[ctKey] || '').trim(); if (!v) return;
    const t = tByName.get(N(String(r['Name']).trim()));
    v.split(/[,;]/).forEach(code => {
      const c = cariKelas(code);
      if (!c) { rep.notes.push('Guru kelas dalam xlsx: kelas "' + code.trim() + '" untuk ' + String(r['Name']).trim() + ' tidak ditemui'); return; }
      if (t && !dariXl.has(c.id)) dariXl.set(c.id, t);
    });
  });
  const dariPdf = new Map();
  (cpages || []).forEach(cp => {
    const c = cByName.get(N(cp.name)); if (!c || !cp.classTeacher) return;
    const t = cariGuru(cp.classTeacher);
    if (t) dariPdf.set(c.id, t); else rep.notes.push('Guru kelas ' + c.name + ' dalam PDF ("' + cp.classTeacher + '") tiada dalam senarai guru xlsx');
  });
  x.classes.forEach(c => {
    const a = dariXl.get(c.id), b = dariPdf.get(c.id);
    if (a && b && a !== b) rep.classTeacherDiff.push(c.name + ': xlsx ' + a.name + ', PDF kelas ' + b.name + ' (xlsx digunakan)');
    const t = a || b; if (t) c.teacherid = t.id;
  });
  rep.classTeacherCount = [x.classes.filter(c => c.teacherid).length, x.classes.length];
  rep.classTeacherNone = x.classes.filter(c => !c.teacherid).map(c => c.name);

  // kolam kad guru
  const pool = {};
  const bad = [];
  tpages.forEach(tp => {
    const t = tByName.get(N(tp.name));
    if (!t) { rep.notes.push('Nama guru dalam PDF tiada dalam xlsx: ' + tp.name); return; }
    const arr = pool[t.name] = [];
    tp.cards.forEach(c => {
      if (c.bad) bad.push(tp.name + ': label kelas "' + c.rawClass + '" tidak dikenali');
      const cls = c.classes.map(sh => cByShort.get(compact(sh)).name).sort();
      arr.push({ d: c.d, p1: c.p1, p2: c.p2, len: c.p2 - c.p1 + 1, classKey: cls.join('|'), subj: compact(c.subject), group: compact(c.group), duty: c.duty, used: false });
    });
  });
  rep.badLabels = bad;

  // kolam kad kelas (untuk pelajaran tanpa guru dan semakan silang)
  const cpool = {};
  (cpages || []).forEach(cp => {
    const c = cByName.get(N(cp.name));
    if (!c) { rep.notes.push('Nama kelas dalam PDF tiada dalam xlsx: ' + cp.name); return; }
    const arr = cpool[c.name] = [];
    cp.cards.forEach(k => arr.push({ d: k.d, p1: k.p1, p2: k.p2, len: k.p2 - k.p1 + 1, subj: compact(k.subject), hasTeacher: k.rest.length > 0, used: false }));
  });

  const groupId = {}; let gN = 0;
  const gid = (cls, name) => { const k = cls.id + '|' + name; if (!groupId[k]) { groupId[k] = 'G' + (++gN); x.groups.push({ id: groupId[k], name, classid: cls.id, entireclass: N(name) === 'ENTIRE CLASS' ? '1' : '0', divisiontag: N(name) === 'ENTIRE CLASS' ? '0' : '1' }); } return groupId[k]; };

  const rows = xl.Lessons.rows.filter(r => r['Subject'] || r['Teacher'] || r['Class']).map((r, i) => {
    const tn = Parse.norm ? String(r['Teacher'] || '').split(',').map(s => s.trim()).filter(s => s && N(s) !== 'WITHOUT TEACHER') : [];
    const cn = String(r['Class'] || '').split(',').map(s => s.trim()).filter(s => s && N(s) !== 'WITHOUT CLASS');
    const gn = String(r['Group'] || '').split(',').map(s => s.trim());
    return { i, tn, cn, gn, subj: String(r['Subject'] || ''), len: Parse.lengthOf(r['Length']), cnt: Math.round(parseFloat(r['Lessons/week']) || 0) };
  });
  // pelajaran yang lebih terhad diproses dahulu
  const order = rows.slice().sort((a, b) => (b.tn.length - a.tn.length) || (b.cn.length - a.cn.length) || (a.i - b.i));
  const placements = {}; // i -> [{d,p1,p2}]
  const subjMatch = (cardSubj, row) => cardSubj === compact(row.subj) || (subjByCompact.get(compact(row.subj)) && cardSubj === compact(subjByCompact.get(compact(row.subj)).name));
  order.forEach(R => {
    const placed = placements[R.i] = [];
    const ck = R.cn.map(n => n).sort().join('|');
    const gtxt = R.gn.filter(g => N(g) !== 'ENTIRE CLASS').map(compact);
    if (R.tn.length) {
      for (let k = 0; k < R.cnt; k++) {
        const first = pool[R.tn[0]] || [];
        let ok = null;
        for (const strict of [true, false]) {
          for (const c0 of first) {
            if (c0.used || c0.len !== R.len || c0.classKey !== ck || !subjMatch(c0.subj, R)) continue;
            const gm = c0.group ? gtxt.some(g => c0.group.indexOf(g) >= 0 || g.indexOf(c0.group) >= 0) : gtxt.length === 0;
            if (strict && !gm) continue;
            const others = [];
            let fine = true;
            for (let q = 1; q < R.tn.length; q++) {
              const o = (pool[R.tn[q]] || []).find(c => !c.used && c.d === c0.d && c.p1 === c0.p1 && c.p2 === c0.p2 && c.classKey === ck && subjMatch(c.subj, R));
              if (!o) { fine = false; break; }
              others.push(o);
            }
            if (fine) { ok = [c0].concat(others); break; }
          }
          if (ok) break;
        }
        if (!ok) continue;
        ok.forEach(c => { c.used = true; });
        placed.push({ d: ok[0].d, p1: ok[0].p1, p2: ok[0].p2 });
      }
    } else if (R.cn.length) {
      for (let k = 0; k < R.cnt; k++) {
        const c1 = R.cn[0];
        let ok = null;
        for (const a of (cpool[c1] || [])) {
          if (a.used || a.hasTeacher || a.len !== R.len || !subjMatch(a.subj, R)) continue;
          const others = [];
          let fine = true;
          for (let q = 1; q < R.cn.length; q++) {
            const o = (cpool[R.cn[q]] || []).find(c => !c.used && !c.hasTeacher && c.d === a.d && c.p1 === a.p1 && c.p2 === a.p2 && subjMatch(c.subj, R));
            if (!o) { fine = false; break; }
            others.push(o);
          }
          if (fine) { ok = [a].concat(others); break; }
        }
        if (!ok) continue;
        ok.forEach(c => { c.used = true; });
        placed.push({ d: ok[0].d, p1: ok[0].p1, p2: ok[0].p2 });
      }
    }
  });

  // bina pelajaran dan kad
  rows.forEach(R => {
    const sj = subjByCompact.get(compact(R.subj));
    const lid = 'L' + (R.i + 1);
    const cls = R.cn.map(n => cByName.get(N(n))).filter(Boolean);
    const gids = cls.map((c, i) => gid(c, R.gn[i] || R.gn[0] || 'Entire class'));
    x.lessons.push({ id: lid, subjectid: sj ? sj.id : '', classids: cls.map(c => c.id).join(','), groupids: gids.join(','), teacherids: R.tn.map(n => (tByName.get(N(n)) || {}).id).filter(Boolean).join(','), periodspercard: String(R.len), periodsperweek: String(R.len * R.cnt) });
    (placements[R.i] || []).forEach(pl => {
      for (let p = pl.p1; p <= pl.p2; p++) x.cards.push({ lessonid: lid, period: String(p), days: [0, 1, 2, 3, 4].map(d => d === pl.d ? '1' : '0').join('') });
    });
    const got = (placements[R.i] || []).length;
    if (got < R.cnt && (R.tn.length || R.cn.length)) rep.unplacedLessons.push({ row: R, got });
  });

  // kad PDF yang tidak dipadankan
  tpages.forEach(tp => { (pool[(tByName.get(N(tp.name)) || {}).name] || []).forEach(c => { if (!c.used) rep.leftoverTeacher.push(tp.name + ': ' + (c.classKey || 'tugas') + ' ' + c.subj + ' ' + Parse.DAY_SHORT[c.d] + ' waktu ' + c.p1 + '-' + c.p2); }); });
  rep.cpool = cpool;
  return { x, rep };
}

/* Bandingkan jadual kelas PDF dengan model yang dibina (daripada jadual guru) */
function compareClassPdf(Parse, M, cpages) {
  const out = [];
  const N = Parse.norm;
  const cByName = new Map(M.classes.map(c => [c.key, c]));
  const sShort = lid => { const L = M.lessons[lid]; const s = M.sById[L.subjectId]; return s ? [compact(s.short), compact(s.name)] : []; };
  const seen = new Set();
  (cpages || []).forEach(cp => {
    const c = cByName.get(N(cp.name));
    if (!c) return;
    cp.cards.forEach(k => {
      for (let p = k.p1; p <= k.p2; p++) {
        seen.add(c.id + '|' + k.d + '|' + p);
        const lids = M.cSched[c.id][k.d].get(p) || [];
        const want = compact(k.subject);
        if (!lids.some(l => sShort(l).indexOf(want) >= 0)) out.push(c.name + ', ' + Parse.DAY_NAME[k.d] + ' waktu ' + p + ': PDF kelas tulis "' + k.subject + '", tetapi jadual guru/xlsx menunjukkan ' + (lids.length ? lids.map(l => (M.sById[M.lessons[l].subjectId] || {}).short).join(', ') : 'kosong'));
      }
    });
  });
  M.classes.forEach(c => {
    for (let d = 0; d < 5; d++) M.cSched[c.id][d].forEach((arr, p) => {
      if (!arr.length || seen.has(c.id + '|' + d + '|' + p)) return;
      out.push(c.name + ', ' + Parse.DAY_NAME[d] + ' waktu ' + p + ': ada dalam jadual guru tetapi kosong dalam PDF kelas');
    });
  });
  return out;
}

/* Isu semakan silang khusus PDF */
function pdfIssues(Parse, M, rep, cp) {
  const out = [];
  const add = (level, title, items) => out.push({ level, area: 'PDF', title, items: items || [] });
  if (rep.notes.length) add('warn', 'Masalah membaca PDF', rep.notes);
  if (rep.classTeacherCount) {
    const [n, all] = rep.classTeacherCount;
    if (n === all && all) add('ok', 'Guru kelas dibaca: ' + n + '/' + all + ' kelas.', []);
    else add('warn', 'Guru kelas dibaca: ' + n + '/' + all + ' kelas. Kelas tanpa guru kelas:', rep.classTeacherNone || []);
  }
  if (rep.classTeacherDiff && rep.classTeacherDiff.length) add('warn', rep.classTeacherDiff.length + ' guru kelas berbeza antara xlsx dan PDF kelas', rep.classTeacherDiff);
  if (rep.badLabels.length) add('warn', rep.badLabels.length + ' label kelas dalam PDF guru tidak dikenali', rep.badLabels);
  if (rep.leftoverTeacher.length) add('warn', rep.leftoverTeacher.length + ' kad dalam PDF guru tiada padanan dalam pelajaran xlsx (guru, kelas, subjek atau panjang waktu berbeza)', rep.leftoverTeacher);
  if (!cp) add('warn', 'PDF jadual kelas belum dimuat naik. Semakan antara jadual guru dan jadual kelas tidak dapat dibuat, dan pelajaran tanpa guru (cth. rehat kelas) tidak diletakkan.', []);
  else {
    const diff = compareClassPdf(Parse, M, cp);
    if (diff.length) add('error', diff.length + ' sel tidak sepadan antara PDF jadual guru dan PDF jadual kelas', diff);
    else add('ok', 'PDF jadual guru dan PDF jadual kelas sepadan sepenuhnya.', []);
  }
  return out;
}

const api = { pdfIssues, extractPage, layoutPage, readTeacherPage, readClassPage, parseClassLabel, headerTimes, compact, norm, buildFromPdf, compareClassPdf };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.PdfImport = api;
})(typeof self !== 'undefined' ? self : this);
