/* Enjin penjana relief. Bergantung pada model daripada parse.js. */
(function (root) {
'use strict';

const norm = s => String(s == null ? '' : s).toUpperCase().replace(/\s+/g, ' ').trim();

const DEFAULTS = {
  school: '',
  _v: 3,
  totalMax: 8,        // jumlah waktu sehari (mengajar + relief) untuk setiap guru
  maxRun: 4,          // beban berterusan (setara waktu) sebelum dikira terlalu penat
  recovery: 2,        // berapa waktu beban dipulihkan oleh setiap waktu kosong atau rehat (30 minit = 2)
  heavyDay: 8,        // jumlah waktu mengajar + relief sehari sebelum dikira hari berat
  historyWindow: 'month',
  pkAuto: true,
  autoCap: true,      // sistem cari had jumlah waktu sehari dan waktu berturut-turut paling rendah secara automatik
  pkMode: 'akhir',    // 'akhir' = guru dahulu, PK hanya jika tiada guru; 'awal' = kelas PK diutamakan dahulu
  weights: { day: 3, bal: 5, cum: 6, fat: 14, heavy: 3, match: 2, limited: 8, split: 20, cont: 3, subjForm: 14, subj: 7 },
  teachers: {}, classes: {}, subjects: {}
};

function mergeSettings(s) {
  const o = JSON.parse(JSON.stringify(DEFAULTS));
  if (!s) return o;
  s = Object.assign({}, s);
  if (!s._v || s._v < 2) {
    // tetapan lama: had dikira dalam blok. Guna nilai baharu dalam waktu.
    delete s.defaultMax; delete s.limitedMax; delete s.limitUnit; delete s.weights;
    if (s.teachers) {
      s.teachers = JSON.parse(JSON.stringify(s.teachers));
      Object.keys(s.teachers).forEach(k => { delete s.teachers[k].max; });
    }
    s._v = 2;
  }
  if (s._v < 3) { delete s.weights; s._v = 3; } // pemberat baharu: agihan ikut waktu dan sama rata
  for (const k of Object.keys(s)) {
    if (k === 'weights') Object.assign(o.weights, s.weights);
    else o[k] = s[k];
  }
  o.pkAuto = true; // PK sentiasa aktif; hanya kelas yang dibenarkan di Tetapan bahagian 3 boleh jadi PK
  return o;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}

function defaultSubject(key) {
  return { noRelief: /^REHAT|PERHIMPUNAN|KOKURIKULUM/.test(key), free: false };
}
function subjectCfg(S, subj) {
  return Object.assign(defaultSubject(subj.key), (S.subjects || {})[subj.key] || {});
}
function teacherCfg(S, key) {
  return Object.assign({ relief: true, limited: false, max: null, total: null, note: '' }, (S.teachers || {})[key] || {});
}
function classCfg(S, key) {
  return Object.assign({ pk: false }, (S.classes || {})[key] || {});
}

function fmtTime(min) {
  const h = Math.floor(min / 60), m = min % 60;
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}

/* ---------- Konteks satu hari ---------- */
function createContext(M, settings, cumByKey, day, absentEntries, pdprKeys, trades) {
  const S = mergeSettings(settings);
  const NP = M.NP;
  const ctx = { M, S, day, NP };
  // kelas PdPR: murid di rumah, tiada relief diperlukan dan guru kelas itu lapang
  // pdprKeys: tatasusunan kunci (sepanjang hari) atau objek {kunci: 1 | {ranges:[[dari,hingga],...]}} (waktu tertentu)
  ctx.pdpr = new Set();
  const pdprPer = {};
  const pdprMap = Array.isArray(pdprKeys) ? pdprKeys.reduce((o, k) => { o[k] = 1; return o; }, {}) : (pdprKeys || {});
  Object.keys(pdprMap).forEach(k => {
    const v = pdprMap[k]; ctx.pdpr.add(k);
    if (v && typeof v === 'object' && Array.isArray(v.ranges) && v.ranges.length) {
      const st = new Set(); v.ranges.forEach(r => { for (let p = +r[0]; p <= +r[1]; p++) st.add(p); }); pdprPer[k] = st;
    } else pdprPer[k] = null;
  });
  ctx.isPdprAt = (L, p) => !!(L.classIds.length && L.classIds.every(id => { const c = M.cById[id]; if (!c || !ctx.pdpr.has(c.key)) return false; const st = pdprPer[c.key]; return st === null || st.has(p); }));
  ctx.isPdprLesson = L => !!(L.classIds.length && L.classIds.every(id => M.cById[id] && ctx.pdpr.has(M.cById[id].key) && pdprPer[M.cById[id].key] === null));
  const T = M.teachers;
  ctx.idx = {};
  T.forEach((t, i) => { ctx.idx[t.key] = i; });
  // jual beli: guru penjual dikira kosong pada waktu itu, guru pembeli mengajar kelas tersebut
  ctx.soldBy = {}; ctx.buyAt = {}; ctx.tradeRows = [];
  (trades || []).forEach(tr => {
    const L = M.lessons[tr.lid], si = ctx.idx[tr.sellerKey], bi = ctx.idx[tr.buyerKey];
    const warns = [];
    if (!L || si == null || bi == null) { ctx.tradeRows.push({ id: tr.id, lid: tr.lid, p1: tr.p1, p2: tr.p2, day, classNames: [], groupNames: [], subjectShort: '', subject: '', seller: { key: tr.sellerKey, name: si != null ? T[si].name : tr.sellerKey }, buyer: { key: tr.buyerKey, name: bi != null ? T[bi].name : tr.buyerKey }, warns: ['Pelajaran atau guru tidak ditemui dalam jadual semasa. Padam dan masukkan semula.'], invalid: true }); return; }
    const sid = T[si].id, bid = T[bi].id;
    for (let p = tr.p1; p <= tr.p2; p++) {
      (ctx.soldBy[sid] = ctx.soldBy[sid] || new Set()).add(tr.lid + '|' + p);
      (ctx.buyAt[tr.lid + '|' + p] = ctx.buyAt[tr.lid + '|' + p] || []).push(bid);
    }
    if (!L.teacherIds.includes(sid)) warns.push(T[si].name + ' tidak mengajar pelajaran ini dalam jadual.');
    const subj = M.sById[L.subjectId] || { short: '?', name: '?' };
    ctx.tradeRows.push({
      id: tr.id, lid: tr.lid, p1: tr.p1, p2: tr.p2, len: tr.p2 - tr.p1 + 1, day,
      classNames: L.classIds.map(id => M.cById[id].name),
      groupNames: [...new Set(L.groupIds.map(id => M.groups[id] ? M.groups[id].name : '').filter(g => g && norm(g) !== 'ENTIRE CLASS'))],
      subjectShort: subj.short, subject: subj.name,
      seller: { key: T[si].key, name: T[si].name }, buyer: { key: T[bi].key, name: T[bi].name }, warns
    });
  });
  ctx.tcfg = T.map(t => {
    const c = teacherCfg(S, t.key);
    const hasMax = c.max != null && c.max !== '' && !isNaN(+c.max);
    const own = hasMax ? +c.max : (c.limited ? 2 : null);   // had relief khas guru ini
    const maxEff = own != null ? own : 99;
    const totalEff = (c.total != null && c.total !== '' && !isNaN(+c.total)) ? +c.total : S.totalMax;
    return { relief: c.relief !== false, limited: own != null, maxEff, totalEff, totalBase: totalEff, note: c.note || '' };
  });
  // subjek + tingkatan yang diajar setiap guru (cth. MATEMATIK tingkatan 2)
  const formOf = cid => { const m = String((M.cById[cid] && M.cById[cid].name) || '').match(/\d/); return m ? m[0] : ''; };
  ctx.formOf = formOf;
  ctx.teachSF = {}; ctx.teachSubj = {};
  Object.keys(M.lessons).forEach(lid => {
    const L = M.lessons[lid];
    L.teacherIds.forEach(tid => {
      (ctx.teachSubj[tid] = ctx.teachSubj[tid] || new Set()).add(L.subjectId);
      const set = ctx.teachSF[tid] = ctx.teachSF[tid] || new Set();
      L.classIds.forEach(cid => set.add(L.subjectId + '|' + formOf(cid)));
    });
  });
  ctx.runCap = null;
  ctx.cum = T.map(t => (cumByKey && cumByKey[t.key]) || 0);
  const el = ctx.cum.filter((v, i) => ctx.tcfg[i].relief);
  ctx.cumMean = el.length ? el.reduce((a, b) => a + b, 0) / el.length : 0;

  // guru tidak hadir
  ctx.absent = [];
  ctx.absentSet = new Map();
  (absentEntries || []).forEach(a => {
    const i = ctx.idx[a.key];
    if (i == null) return;
    const from = Math.max(1, a.from || 1), to = Math.min(NP, a.to || NP);
    const tid = T[i].id;
    ctx.absent.push({ tid, i, key: a.key, name: T[i].name, from, to, reason: a.reason || '', note: a.note || '' });
    const set = ctx.absentSet.get(tid) || new Set();
    for (let p = from; p <= to; p++) set.add(p);
    ctx.absentSet.set(tid, set);
  });

  // keadaan asas setiap guru pada hari itu
  ctx.base = { busy: [], work: [], why: [] };
  ctx.teachUnits = [];
  T.forEach((t, i) => {
    const busy = new Uint8Array(NP + 2), work = new Uint8Array(NP + 2), why = [];
    t.timeoff.forEach(k => {
      const [d, p] = k.split(':').map(Number);
      if (d === day && p >= 1 && p <= NP) { busy[p] = 1; why[p] = 'Time-off guru'; }
    });
    M.tSched[t.id][day].forEach((lids, p) => {
      if (p < 1 || p > NP) return;
      for (const lid of lids) {
        const L = M.lessons[lid];
        const subj = M.sById[L.subjectId] || { short: '?', name: '?', key: '?' };
        const cfg = subjectCfg(S, subj);
        if (ctx.isPdprAt(L, p)) continue;
        if (ctx.soldBy[t.id] && ctx.soldBy[t.id].has(lid + '|' + p)) continue;
        if (L.classIds.length) {
          busy[p] = 1; work[p] = 1;
          why[p] = 'Mengajar ' + L.classIds.map(id => M.cById[id] ? M.cById[id].short || M.cById[id].name : '?').join('/') + ' (' + subj.short + ')';
        } else if (!cfg.free) {
          busy[p] = 1;
          if (!work[p]) why[p] = /^REHAT/.test(subj.key) ? 'Rehat' : 'Bertugas: ' + subj.name;
        }
      }
    });
    ctx.tradeRows.forEach(tr => {
      if (tr.invalid || tr.buyer.key !== t.key) return;
      const L = M.lessons[tr.lid];
      for (let p = tr.p1; p <= tr.p2; p++) {
        if (busy[p] && !tr.warns.some(w => w.indexOf('waktu ' + p) >= 0)) tr.warns.push(t.name + ' sudah ada tugas pada waktu ' + p + ' (' + (why[p] || 'tidak kosong') + ')');
        busy[p] = 1; work[p] = 1; why[p] = 'Jual beli: ajar ' + L.classIds.map(id => M.cById[id].short || M.cById[id].name).join('/');
      }
    });
    const abs = ctx.absentSet.get(t.id);
    if (abs) abs.forEach(p => { busy[p] = 1; work[p] = 0; why[p] = 'Tidak hadir'; });
    ctx.base.busy.push(busy); ctx.base.work.push(work); ctx.base.why.push(why);
    ctx.teachUnits.push(work.reduce((a, b) => a + b, 0));
  });
  ctx.tradeRows.forEach(tr => {
    if (tr.invalid) return;
    const bi = ctx.idx[tr.buyer.key], ab = ctx.absentSet.get(T[bi].id);
    if (ab) for (let p = tr.p1; p <= tr.p2; p++) if (ab.has(p)) { tr.warns.push(tr.buyer.name + ' juga ditanda tidak hadir pada waktu ' + p + '.'); break; }
  });
  ctx.needInfo = [];
  return ctx;
}

/* Model keletihan: setiap waktu kerja menambah 1, setiap waktu kosong atau rehat memulihkan 'recovery'.
   Satu rehat 30 minit tidak menghapuskan beban enam waktu mengajar berturut-turut. */
function fatigueTrace(work, NP, rec) {
  const F = new Array(NP + 2).fill(0); let f = 0;
  for (let p = 1; p <= NP; p++) { if (work[p]) f++; else f = Math.max(0, f - rec); F[p] = f; }
  return F;
}
function fatigueExcess(work, NP, rec, maxRun) {
  const F = fatigueTrace(work, NP, rec); let e = 0;
  for (let p = 1; p <= NP; p++) if (work[p] && F[p] > maxRun) e += F[p] - maxRun;
  return e;
}
function fatiguePeak(work, NP, rec) { return Math.max(0, ...fatigueTrace(work, NP, rec)); }

/* ---------- Keperluan relief ---------- */
function buildNeeds(ctx) {
  const { M, S, day } = ctx;
  const needs = [];
  const info = [];
  // pelajaran yang boleh memerlukan relief pada hari ini, dan siapa mengajar kelas mana pada waktu mana
  const live = {};
  const cp = {};
  const effT = (L, p) => {
    return L.teacherIds.filter(tid => !(ctx.soldBy[tid] && ctx.soldBy[tid].has(L.__lid + '|' + p))).concat(ctx.buyAt[L.__lid + '|' + p] || []);
  };
  const absAt = (L, p) => effT(L, p).filter(tid => ctx.absentSet.has(tid) && ctx.absentSet.get(tid).has(p));
  Object.keys(M.lessonDays).forEach(lid => {
    const L = M.lessons[lid]; L.__lid = lid;
    if (!L.classIds.length || !L.teacherIds.length) return;
    const subj = M.sById[L.subjectId];
    if (!subj || subjectCfg(S, subj).noRelief) return;
    const ps = [...(M.lessonDays[lid][day] || [])].filter(p => !ctx.isPdprAt(L, p));
    if (!ps.length) return;
    live[lid] = { L, subj, periods: [...ps].sort((a, b) => a - b) };
    live[lid].periods.forEach(p => L.classIds.forEach(c => { (cp[c + '|' + p] = cp[c + '|' + p] || []).push(lid); }));
  });
  const staffed = (lid, p) => { const L = live[lid].L; return absAt(L, p).length < effT(L, p).length; };
  const takeAt = [];
  const infoSeen = new Set();
  const addInfo = t => { if (!infoSeen.has(t)) { infoSeen.add(t); info.push(t); } };
  Object.keys(live).forEach(lid => {
    const { L, subj, periods } = live[lid];
    const full = [], partial = new Set();
    periods.forEach(p => {
      const abs = absAt(L, p);
      if (!abs.length) return;
      if (abs.length < effT(L, p).length) { abs.forEach(tid => partial.add(tid)); return; }
      // guru lain mengajar kelas yang sama pada waktu yang sama (cth. RBT, PAI/Moral): dia ambil alih seluruh kelas
      const covered = L.classIds.every(c => (cp[c + '|' + p] || []).some(o => o !== lid && staffed(o, p)));
      if (covered) {
        const cover = [...new Set(L.classIds.flatMap(c => (cp[c + '|' + p] || []).filter(o => o !== lid && staffed(o, p)).flatMap(o => effT(live[o].L, p).filter(t => !absAt(live[o].L, p).includes(t)))))];
        takeAt.push({ lid, p, abs, cover, L, subj });
        return;
      }
      // semua guru kelas ini tidak hadir: hanya satu guru ganti untuk seluruh kelas
      const sib = (cp[L.classIds[0] + '|' + p] || []).filter(o => o !== lid);
      if (sib.some(o => o < lid && !staffed(o, p))) return;
      const sibAbs = sib.filter(o => !staffed(o, p));
      full.push({ p, abs: [...new Set(abs.concat(sibAbs.flatMap(o => absAt(live[o].L, p))))], sibGroups: sibAbs.flatMap(o => live[o].L.groupIds) });
    });
    partial.forEach(tid => addInfo(M.tById[tid].name + ' tidak hadir tetapi pelajaran ' + subj.short + ' (' + L.classIds.map(id => M.cById[id].short).join(', ') + ') dikongsi dengan guru lain yang hadir. Semak sama ada relief diperlukan.'));
    // kumpulkan waktu berturutan, pecahkan mengikut ppc
    let run = [];
    const flush = () => {
      if (!run.length) return;
      const size = (L.ppc > 1 && run.length % L.ppc === 0) ? L.ppc : run.length;
      for (let s = 0; s < run.length; s += size) {
        const chunk = run.slice(s, s + size);
        const tids = [...new Set(chunk.flatMap(c => c.abs))];
        const classNames = L.classIds.map(id => M.cById[id].name);
        const groupNames = L.groupIds.concat(chunk.flatMap(c => c.sibGroups || [])).map(id => M.groups[id] ? M.groups[id].name : '').filter(g => g && norm(g) !== 'ENTIRE CLASS');
        needs.push({
          id: lid + '|' + day + '|' + chunk[0].p, lid, day,
          p1: chunk[0].p, p2: chunk[chunk.length - 1].p, len: chunk.length,
          classIds: L.classIds.slice(), classNames, groupNames: [...new Set(groupNames)],
          subject: subj.name, subjectShort: subj.short,
          absent: tids.map(tid => {
            const a = ctx.absent.find(x => x.tid === tid);
            return { key: a.key, name: a.name, reason: a.reason, note: a.note };
          }),
          pkAllowed: L.classIds.every(id => classCfg(S, M.cById[id].key).pk)
        });
      }
      run = [];
    };
    full.forEach(f => {
      if (run.length && f.p !== run[run.length - 1].p + 1) flush();
      run.push(f);
    });
    flush();
  });
  needs.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  // pelajaran dikongsi: guru lain mengambil alih seluruh kelas (tiada relief, tetapi perlu dimaklumkan)
  const tk = [];
  takeAt.sort((x, y) => (x.lid < y.lid ? -1 : x.lid > y.lid ? 1 : x.p - y.p));
  takeAt.forEach(t => {
    const ck = t.cover.slice().sort().join(',') + '|' + t.abs.slice().sort().join(',');
    const last = tk[tk.length - 1];
    if (last && last.lid === t.lid && last.ck === ck && last.p2 + 1 === t.p) { last.p2 = t.p; return; }
    tk.push({ lid: t.lid, ck, p1: t.p, p2: t.p, t });
  });
  ctx.takeovers = tk.map(k => {
    const L = k.t.L;
    return {
      id: k.lid + '|' + day + '|' + k.p1, lid: k.lid, day, p1: k.p1, p2: k.p2, len: k.p2 - k.p1 + 1,
      classNames: L.classIds.map(id => M.cById[id].name),
      groupNames: [...new Set(L.groupIds.map(id => M.groups[id] ? M.groups[id].name : '').filter(g => g && norm(g) !== 'ENTIRE CLASS'))],
      subjectShort: k.t.subj.short, subject: k.t.subj.name,
      absent: k.t.abs.map(tid => { const a = ctx.absent.find(x => x.tid === tid); return { key: a.key, name: a.name, reason: a.reason, note: a.note }; }),
      cover: k.t.cover.map(tid => ({ key: M.tById[tid].key, name: M.tById[tid].name }))
    };
  }).sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  ctx.needInfo = info;
  return needs;
}

/* ---------- Keadaan dan penilaian calon ---------- */
function newState(ctx) {
  const T = ctx.M.teachers;
  return {
    busy: ctx.base.busy.map(a => Uint8Array.from(a)),
    work: ctx.base.work.map(a => Uint8Array.from(a)),
    why: T.map(() => []),
    units: T.map(() => 0), blocks: T.map(() => 0)
  };
}
function place(st, i, p1, p2, label) {
  for (let p = p1; p <= p2; p++) { st.busy[i][p] = 1; st.work[i][p] = 1; st.why[i][p] = label || 'Relief lain'; }
  st.units[i] += p2 - p1 + 1; st.blocks[i] += 1;
}

/* panjang urutan waktu bekerja berturut-turut (mengajar + relief) yang melalui waktu p1..p2 */
function rawRunThrough(work, NP, p1, p2) {
  let a = p1, b = p2;
  while (a - 1 >= 1 && work[a - 1]) a--;
  while (b + 1 <= NP && work[b + 1]) b++;
  return b - a + 1;
}
function maxRawRun(work, NP) {
  let m = 0, c = 0;
  for (let p = 1; p <= NP; p++) { if (work[p]) { c++; if (c > m) m = c; } else c = 0; }
  return m;
}

function evalCand(ctx, st, i, p1, p2, need) {
  const { S, NP, M } = ctx;
  const cfg = ctx.tcfg[i];
  if (!cfg.relief) return { ok: false, why: 'Ditetapkan tidak boleh relief' };
  const busy = st.busy[i];
  for (let p = p1; p <= p2; p++) {
    if (busy[p]) return { ok: false, why: (st.why[i][p] || ctx.base.why[i][p] || 'Tidak kosong') + ' (waktu ' + p + ')' };
  }
  const len = p2 - p1 + 1;
  if (st.units[i] + len > cfg.maxEff) return { ok: false, why: 'Had relief sehari dicapai (' + cfg.maxEff + ' waktu)' };
  if (ctx.teachUnits[i] + st.units[i] + len > cfg.totalEff) return { ok: false, why: 'Jumlah waktu sehari dicapai (' + cfg.totalEff + ' waktu)' };
  if (ctx.runCap != null) {
    const tw = Uint8Array.from(st.work[i]); for (let p = p1; p <= p2; p++) tw[p] = 1;
    if (rawRunThrough(tw, NP, p1, p2) > ctx.runCap) return { ok: false, why: 'Melebihi had mengajar berturut-turut (' + ctx.runCap + ' waktu)' };
  }
  const work = st.work[i];
  const w = S.weights;
  const u = st.units[i];
  let cost = w.day * ((u + len) * (u + len) - u * u);
  cost += w.cum * ((ctx.cum[i] - ctx.cumMean) / (ctx.cumMean + 4)) * len;
  const tmp = Uint8Array.from(work);
  for (let p = p1; p <= p2; p++) tmp[p] = 1;
  const ex = fatigueExcess(tmp, NP, S.recovery, S.maxRun) - fatigueExcess(work, NP, S.recovery, S.maxRun);
  cost += w.fat * ex;
  const T0 = ctx.teachUnits[i] + u;
  cost += w.heavy * (Math.max(0, T0 + len - S.heavyDay) - Math.max(0, T0 - S.heavyDay));
  // keadilan: jumlah beban sehari (mengajar + relief) disamakan antara semua guru
  cost += w.bal * len * (2 * (ctx.teachUnits[i] + u) + len);
  if (cfg.limited) cost += w.limited;
  const tags = [];
  const tid = M.teachers[i].id;
  if (need) {
    if (need.classIds.some(id => M.cById[id].teacherId === tid)) { cost -= w.match * 0.7; tags.push('Guru kelas'); }
    if (need.classIds.some(id => M.classTeachers[id] && M.classTeachers[id].has(tid))) { cost -= w.match; tags.push('Mengajar kelas ini'); }
    const lesson = M.lessons[need.lid];
    if (lesson) {
      const sid = lesson.subjectId;
      const forms = need.classIds.map(ctx.formOf);
      if (forms.some(f => ctx.teachSF[tid] && ctx.teachSF[tid].has(sid + '|' + f))) { cost -= w.subjForm; tags.push('Guru subjek sama, tingkatan sama'); }
      else if (ctx.teachSubj[tid] && ctx.teachSubj[tid].has(sid)) { cost -= w.subj; tags.push('Guru subjek sama, tingkatan lain'); }
    }
  }
  if (st.units[i] === 0) tags.push('Belum ada relief hari ini');
  if (ctx.cum[i] < ctx.cumMean - 0.5) tags.push('Rekod relief rendah');
  if (ex > 0) tags.push('Beban berterusan tinggi');
  return { ok: true, cost, tags, run: ex };
}

/* ---------- Penyelesai ---------- */
function makeRow(need, assign, locked, tags) {
  return {
    id: need.id, lid: need.lid, day: need.day, p1: need.p1, p2: need.p2, len: need.len,
    classIds: need.classIds, classNames: need.classNames, groupNames: need.groupNames,
    subject: need.subject, subjectShort: need.subjectShort, absent: need.absent,
    pkAllowed: need.pkAllowed, assign, locked: !!locked, tags: tags || [], issues: []
  };
}
const sub = (need, a, b) => Object.assign({}, need, { id: need.lid + '|' + need.day + '|' + a, p1: a, p2: b, len: b - a + 1 });

function applyLocks(needs, locks) {
  const out = [], pre = [];
  needs.forEach(need => {
    const mine = locks.filter(l => l.lid === need.lid && l.day === need.day && l.p1 >= need.p1 && l.p2 <= need.p2).sort((a, b) => a.p1 - b.p1);
    if (!mine.length) { out.push(need); return; }
    let cur = need.p1;
    mine.forEach(l => {
      if (l.p1 > cur) out.push(sub(need, cur, l.p1 - 1));
      pre.push({ need: sub(need, l.p1, l.p2), assign: l.assign });
      cur = l.p2 + 1;
    });
    if (cur <= need.p2) out.push(sub(need, cur, need.p2));
  });
  return { needs: out, pre };
}

function trySolve(ctx, needs, pre, seed, noise) {
  const rng = mulberry32(seed);
  const T = ctx.M.teachers;
  const st = newState(ctx);
  const rows = [];
  let total = 0;
  pre.forEach(({ need, assign }) => {
    rows.push(makeRow(need, assign, true, ['Dikunci']));
    if (assign.type === 'T' && ctx.idx[assign.key] != null) place(st, ctx.idx[assign.key], need.p1, need.p2, 'Relief lain');
  });
  const keyed = needs.map(n => {
    let c = 0;
    for (let i = 0; i < T.length; i++) if (evalCand(ctx, st, i, n.p1, n.p2, n).ok) c++;
    return { n, k: (n.pkAllowed ? 1000 : 0) + c + rng() * noise * 4 };
  });
  keyed.sort((a, b) => a.k - b.k);

  const best = (n, p1, p2) => {
    let b = null;
    for (let i = 0; i < T.length; i++) {
      const r = evalCand(ctx, st, i, p1, p2, n);
      if (!r.ok) continue;
      const c = r.cost + rng() * noise * 5;
      if (!b || c < b.c) b = { i, c, r };
    }
    return b;
  };
  const fallback = (n, p1, p2) => {
    const nd = sub(n, p1, p2);
    if (n.pkAllowed && ctx.S.pkAuto) { total += 1e4; rows.push(makeRow(nd, { type: 'PK' }, false, ['Tiada guru sesuai, kelas PK'])); }
    else { total += 1e6; rows.push(makeRow(nd, { type: 'NONE' }, false, [])); }
  };

  // setiap waktu diagih satu demi satu (bukan seluruh blok) supaya beban guru sama rata
  const w = ctx.S.weights;
  const asg = {};
  const ak = (n, p) => n.lid + '|' + n.day + '|' + p;
  const items = [];
  keyed.forEach(({ n }) => { for (let p = n.p1; p <= n.p2; p++) items.push({ n, p, k: 0 }); });
  items.forEach(it => {
    let c = 0;
    for (let i = 0; i < T.length; i++) if (evalCand(ctx, st, i, it.p, it.p, it.n).ok) c++;
    it.k = (it.n.pkAllowed ? 1000 : 0) + c + rng() * noise * 4;
  });
  items.sort((a, b) => a.k - b.k);
  const got = [];
  items.forEach(it => {
    const { n, p } = it;
    let b = null;
    for (let i = 0; i < T.length; i++) {
      const r = evalCand(ctx, st, i, p, p, n);
      if (!r.ok) continue;
      let cc = r.cost;
      if (asg[ak(n, p - 1)] === i || asg[ak(n, p + 1)] === i) cc -= w.cont;
      cc += rng() * noise * 5;
      if (!b || cc < b.c) b = { i, c: cc, r };
    }
    if (b) { place(st, b.i, p, p, 'Relief lain'); total += b.r.cost; asg[ak(n, p)] = b.i; got.push({ n, p, i: b.i, tags: b.r.tags }); }
    else {
      asg[ak(n, p)] = -1;
      const pk = n.pkAllowed && ctx.S.pkAuto;
      total += pk ? 1e4 : 1e6;
      got.push({ n, p, i: pk ? -2 : -1, tags: pk ? ['Tiada guru sesuai, kelas PK'] : [] });
    }
  });
  // gabungkan waktu bersebelahan yang diberi kepada guru yang sama (atau PK sahaja)
  const byNeed = new Map();
  got.forEach(g => { const k = g.n.id; (byNeed.get(k) || byNeed.set(k, []).get(k)).push(g); });
  byNeed.forEach(list => {
    list.sort((a, b) => a.p - b.p);
    const n = list[0].n, merged = [];
    list.forEach(g => {
      const last = merged[merged.length - 1];
      if (last && last.i === g.i && last.p2 + 1 === g.p) { last.p2 = g.p; g.tags.forEach(t => { if (!last.tags.includes(t)) last.tags.push(t); }); }
      else merged.push({ p1: g.p, p2: g.p, i: g.i, tags: g.tags.slice() });
    });
    const part = merged.length > 1;
    merged.forEach(m => {
      const nd = (m.p1 === n.p1 && m.p2 === n.p2) ? n : sub(n, m.p1, m.p2);
      if (m.i >= 0) rows.push(makeRow(nd, { type: 'T', key: T[m.i].key }, false, part ? m.tags.concat(['Ikut waktu']) : m.tags));
      else if (m.i === -2) rows.push(makeRow(nd, { type: 'PK' }, false, m.tags));
      else rows.push(makeRow(nd, { type: 'NONE' }, false, []));
    });
  });
  rows.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  return { rows, total };
}


/* Langkah akhir: pindahkan satu waktu ke guru lain yang bebannya lebih rendah selagi ia sah dan menjadikan agihan lebih sama rata */
function polish(ctx, rows) {
  const T = ctx.M.teachers, w = ctx.S.weights, atoms = [], fixed = [];
  rows.forEach(r => {
    if (r.assign.type === 'T' && !r.locked && ctx.idx[r.assign.key] != null) { for (let p = r.p1; p <= r.p2; p++) atoms.push({ r, p, i: ctx.idx[r.assign.key], tags: r.tags.filter(t => t !== 'Ikut waktu') }); }
    else fixed.push(r);
  });
  if (!atoms.length) return rows;
  const build = (skip) => {
    const st = newState(ctx);
    fixed.forEach(r => { if (r.assign.type === 'T' && ctx.idx[r.assign.key] != null) place(st, ctx.idx[r.assign.key], r.p1, r.p2, 'Relief lain'); });
    atoms.forEach(a => { if (a !== skip) place(st, a.i, a.p, a.p, 'Relief lain'); });
    return st;
  };
  const key = (r, p) => r.lid + '|' + r.day + '|' + p;
  for (let pass = 0; pass < 4; pass++) {
    let moved = false;
    const units = T.map(() => 0); atoms.forEach(a => { units[a.i]++; });
    const order = atoms.slice().sort((a, b) => (ctx.teachUnits[b.i] + units[b.i]) - (ctx.teachUnits[a.i] + units[a.i]));
    for (const a of order) {
      const st = build(a);
      const map = {}; atoms.forEach(x => { map[key(x.r, x.p)] = x.i; });
      const need = { classIds: a.r.classIds, lid: a.r.lid };
      let best = null, cur = null;
      for (let i = 0; i < T.length; i++) {
        const r = evalCand(ctx, st, i, a.p, a.p, need);
        if (!r.ok) continue;
        let c = r.cost; if (map[key(a.r, a.p - 1)] === i || map[key(a.r, a.p + 1)] === i) c -= w.cont;
        if (i === a.i) cur = { c, r };
        if (!best || c < best.c) best = { i, c, r };
      }
      if (best && cur && best.i !== a.i && best.c < cur.c - 0.01) { a.i = best.i; a.tags = best.r.tags; moved = true; }
    }
    if (!moved) break;
  }
  // bina semula baris dan gabungkan waktu bersebelahan guru yang sama
  const out = fixed.slice(), groups = new Map();
  atoms.forEach(a => { const k = a.r.lid + '|' + a.r.day; (groups.get(k) || groups.set(k, []).get(k)).push(a); });
  groups.forEach(list => {
    list.sort((x, y) => x.p - y.p);
    const merged = [];
    list.forEach(a => {
      const last = merged[merged.length - 1];
      if (last && last.i === a.i && last.p2 + 1 === a.p && last.r === a.r) { last.p2 = a.p; a.tags.forEach(t => { if (!last.tags.includes(t)) last.tags.push(t); }); }
      else merged.push({ r: a.r, i: a.i, p1: a.p, p2: a.p, tags: a.tags.slice() });
    });
    const part = merged.length > 1;
    merged.forEach(m => {
      const nd = Object.assign({}, m.r, { id: m.r.lid + '|' + m.r.day + '|' + m.p1, p1: m.p1, p2: m.p2, len: m.p2 - m.p1 + 1 });
      out.push(makeRow(nd, { type: 'T', key: T[m.i].key }, false, part ? m.tags.concat(['Ikut waktu']) : m.tags));
    });
  });
  out.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  return out;
}

function uncovered(rows) {
  return rows.filter(r => r.assign.type === 'NONE' || (r.assign.type === 'PK' && r.tags.some(t => /Tiada guru sesuai/.test(t)))).length;
}
function setCaps(ctx, c, r) {
  ctx.tcfg.forEach(t => { t.totalEff = c == null ? t.totalBase : Math.min(t.totalBase, c); });
  ctx.runCap = r == null ? null : r;
}
function runSolve(ctx, needs, pre, restarts, seed) {
  let best = null;
  for (let r = 0; r < restarts; r++) {
    const res = trySolve(ctx, needs, pre, seed + r * 7919, r === 0 ? 0 : 1);
    if (!best || res.total < best.total) best = res;
    if (r > 40 && best.total === 0) break;
  }
  return best;
}
function generate(ctx, locks, opts) {
  const o = Object.assign({ restarts: 300, seed: 12345, auto: ctx.S.autoCap !== false }, opts || {});
  const needs0 = buildNeeds(ctx);
  const al = applyLocks(needs0, locks || []);
  const pre = al.pre;
  // waktu ditutup (sudah terlepas): bahagian pelajaran pada waktu itu tidak diganti, hanya dicatat
  const skipped = [];
  if (ctx.closed && ctx.closed.size) {
    const nn = [];
    al.needs.forEach(n => {
      let a0 = n.p1, cl = ctx.closed.has(n.p1);
      for (let q = n.p1 + 1; q <= n.p2 + 1; q++) {
        const c = q <= n.p2 ? ctx.closed.has(q) : null;
        if (c !== cl) {
          const part = sub(n, a0, q - 1);
          if (cl) skipped.push(makeRow(part, { type: 'LEPAS' }, false, ['Waktu terlepas'])); else nn.push(part);
          a0 = q; cl = c;
        }
      }
    });
    al.needs = nn;
  }
  // mod PK dahulu: semua pelajaran kelas PK tidak diganti guru, dijadikan PK terus
  const pkFirst = ctx.S.pkMode === 'awal' ? al.needs.filter(n => n.pkAllowed) : [];
  const needs = ctx.S.pkMode === 'awal' ? al.needs.filter(n => !n.pkAllowed) : al.needs;
  const upper = ctx.S.totalMax;
  let auto = null, best = null;
  if (o.auto && needs.length) {
    // had paling rendah (jumlah waktu sehari, mengajar berturut-turut) yang masih menggantikan sebanyak had atas
    setCaps(ctx, null, null);
    const base = runSolve(ctx, needs, pre, 60, o.seed);
    const U0 = uncovered(base.rows);
    const R_MAX = 8, R_MIN = 4, C_MIN = 4;
    const tryCaps = (c, r) => { setCaps(ctx, c, r); const x = runSolve(ctx, needs, pre, 25, o.seed); return { x, ok: uncovered(x.rows) <= U0 }; };
    let found = null;
    for (let c = C_MIN; c <= upper; c++) {
      // paling rendah r yang masih cukup (monoton: r lebih besar lebih mudah)
      if (!tryCaps(c, R_MAX).ok) continue;
      let lo = R_MIN, hi = R_MAX;
      while (lo < hi) { const m = (lo + hi) >> 1; if (tryCaps(c, m).ok) hi = m; else lo = m + 1; }
      const sc = c + lo;
      if (!found || sc < found.sc) found = { c, r: lo, sc };
      if (found && c >= found.sc - R_MIN) break; // tidak mungkin lebih baik
    }
    if (found) {
      setCaps(ctx, found.c, found.r);
      best = runSolve(ctx, needs, pre, o.restarts, o.seed);
      if (uncovered(best.rows) > U0) { found.r = Math.min(R_MAX, found.r + 1); setCaps(ctx, found.c, found.r); best = runSolve(ctx, needs, pre, o.restarts, o.seed); }
      auto = { total: found.c, run: found.r };
    } else { setCaps(ctx, null, null); best = runSolve(ctx, needs, pre, o.restarts, o.seed); }
  } else {
    setCaps(ctx, null, null);
    best = runSolve(ctx, needs, pre, o.restarts, o.seed);
  }
  best.rows = polish(ctx, best.rows);
  if (pkFirst.length) {
    pkFirst.forEach(n => best.rows.push(makeRow(n, { type: 'PK' }, false, ['PK diutamakan'])));
    best.rows.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0]));
  }
  const v = validate(ctx, best.rows);
  const per = v.stats.perTeacher;
  const achieved = { maxTotal: per.reduce((m, t) => Math.max(m, t.total), 0), maxRun: per.reduce((m, t) => Math.max(m, t.rawRun), 0) };
  setCaps(ctx, null, null);
  return { rows: best.rows, skipped: skipped.sort((a, b) => a.p1 - b.p1 || a.classNames[0].localeCompare(b.classNames[0])), trades: (ctx.tradeRows || []).slice(), info: ctx.needInfo.slice(), takeovers: (ctx.takeovers || []).slice(), stats: v.stats, auto, achieved };
}

/* ---------- Pengesahan dan statistik ---------- */
function validate(ctx, rows) {
  const { M, S, NP } = ctx;
  const T = M.teachers;
  const st = newState(ctx);
  rows.forEach(r => { r.issues = []; });
  const add = (r, level, text) => r.issues.push({ level, text });
  const sorted = rows.slice().sort((a, b) => a.p1 - b.p1);
  const byTeacher = new Map();
  sorted.forEach(r => {
    if (r.assign.type === 'PK') {
      if (!r.pkAllowed) add(r, 'warn', 'Kelas ini tidak ditandakan boleh PK dalam Tetapan');
      return;
    }
    if (r.assign.type !== 'T') { add(r, 'error', 'Belum ada guru ganti'); return; }
    const i = ctx.idx[r.assign.key];
    if (i == null) { add(r, 'error', 'Guru tidak ditemui dalam jadual'); return; }
    if (!ctx.tcfg[i].relief) add(r, 'warn', 'Guru ini ditetapkan tidak boleh relief');
    for (let p = r.p1; p <= r.p2; p++) {
      if (ctx.base.busy[i][p]) { add(r, 'error', T[i].name + ': ' + (ctx.base.why[i][p] || 'tidak kosong') + ' pada waktu ' + p); break; }
      if (st.busy[i][p]) { add(r, 'error', T[i].name + ' sudah ada relief lain pada waktu ' + p); break; }
    }
    place(st, i, r.p1, r.p2, 'Relief lain');
    (byTeacher.get(i) || byTeacher.set(i, []).get(i)).push(r);
  });
  const per = [];
  byTeacher.forEach((rs, i) => {
    const units = rs.reduce((a, r) => a + r.len, 0);
    const blocks = rs.length;
    const teach = ctx.teachUnits[i], total = teach + units;
    if (units > ctx.tcfg[i].maxEff) rs.forEach(r => add(r, 'warn', T[i].name + ' melebihi had relief sehari (' + units + ' / ' + ctx.tcfg[i].maxEff + ' waktu)'));
    if (total > ctx.tcfg[i].totalEff) rs.forEach(r => add(r, 'warn', T[i].name + ' melebihi jumlah waktu sehari (' + total + ' / ' + ctx.tcfg[i].totalEff + ' waktu)'));
    const work = st.work[i];
    const rec = S.recovery, exAll = fatigueExcess(work, NP, rec, S.maxRun);
    const maxRun = fatiguePeak(work, NP, rec);
    rs.forEach(r => {
      const w2 = Uint8Array.from(work); for (let p = r.p1; p <= r.p2; p++) w2[p] = ctx.base.work[i][p] || 0;
      if (exAll - fatigueExcess(w2, NP, rec, S.maxRun) > 0) add(r, 'warn', T[i].name + ' menanggung beban berterusan tinggi (puncak ' + maxRun + ' waktu setara, had ' + S.maxRun + ')');
    });
    per.push({ key: T[i].key, name: T[i].name, short: T[i].short, units, blocks, teach, total, rawRun: rs.reduce((m, r) => Math.max(m, rawRunThrough(work, NP, r.p1, r.p2)), 0), maxRun, limited: ctx.tcfg[i].limited, max: ctx.tcfg[i].maxEff, totalMax: ctx.tcfg[i].totalEff });
  });
  per.sort((a, b) => b.total - a.total || b.units - a.units || a.name.localeCompare(b.name));
  const counts = { total: rows.length, teacher: 0, pk: 0, none: 0, units: 0 };
  rows.forEach(r => {
    counts.units += r.len;
    if (r.assign.type === 'T') counts.teacher++; else if (r.assign.type === 'PK') counts.pk++; else counts.none++;
  });
  return { stats: { counts, perTeacher: per } };
}

/* Senarai calon untuk satu baris (untuk senarai pilihan guru) */
function candidatesFor(ctx, rows, rowId) {
  const T = ctx.M.teachers;
  const row = rows.find(r => r.id === rowId);
  if (!row) return [];
  const st = newState(ctx);
  rows.forEach(r => {
    if (r.id === rowId || r.assign.type !== 'T') return;
    const i = ctx.idx[r.assign.key];
    if (i != null) place(st, i, r.p1, r.p2, 'Relief lain');
  });
  const need = { classIds: row.classIds, lid: row.lid };
  const out = T.map((t, i) => {
    const r = evalCand(ctx, st, i, row.p1, row.p2, need);
    return { key: t.key, name: t.name, teach: ctx.teachUnits[i], relief: st.units[i], ok: r.ok, cost: r.ok ? r.cost : 0, why: r.ok ? r.tags.join(', ') : r.why, canRelief: ctx.tcfg[i].relief };
  });
  out.sort((a, b) => (b.ok - a.ok) || (a.cost - b.cost) || a.name.localeCompare(b.name));
  return out;
}

const api = { DEFAULTS, mergeSettings, subjectCfg, teacherCfg, classCfg, defaultSubject, createContext, buildNeeds, generate, validate, candidatesFor, fmtTime, fatigueTrace, fatigueExcess };
if (typeof module !== 'undefined' && module.exports) module.exports = api;
else root.Engine = api;
})(typeof self !== 'undefined' ? self : this);
