/* Portal SMK Lajau: paparan Jadual Relief untuk guru biasa.
 * Guru hanya menerima jadual yang sudah diterbitkan oleh pengurus relief (bukan draf).
 * Nama PIC yang menerbitkan tidak dipaparkan (dan tidak dihantar oleh pelayan).
 * Paparan: masa kemas kini, panel "Relief anda", dan jadual relief penuh (seperti cetakan)
 * dengan butang Muat turun PDF dan Cetak. Halaman menyemak versi baharu setiap minit. */
(function () {
'use strict';
const RF = window.__rf;
if (!RF) return;
const $ = (s, r) => (r || document).querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = {
  get(k) { try { return localStorage.getItem('rf:' + k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem('rf:' + k, v); } catch (e) {} },
  del(k) { try { localStorage.removeItem('rf:' + k); } catch (e) {} }
};
const HARI = ['Ahad', 'Isnin', 'Selasa', 'Rabu', 'Khamis', 'Jumaat', 'Sabtu'];
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const BULAN3 = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];

const S = {
  hariIni: RF.mula.hariIni || '',
  indeks: RF.mula.terbit || [],
  stamp: RF.mula.stampTerbit || '',
  hari: RF.mula.hari || null,
  tarikh: (RF.mula.hari && RF.mula.hari.tarikh) || RF.mula.hariIni || '',
  baharu: false,
  memuat: false
};

/* ---------- Tarikh dan masa ---------- */
function labelTarikh(iso) {
  const d = new Date(iso + 'T00:00:00');
  if (isNaN(d)) return iso;
  return HARI[d.getDay()] + ', ' + d.getDate() + ' ' + BULAN[d.getMonth()] + ' ' + d.getFullYear();
}
// Masa dalam waktu Malaysia, contoh "Rabu, 16 Dis 2026, 10:15 pagi"
function labelMasa(ms) {
  if (!ms) return '';
  const d = new Date(Number(ms) + 8 * 3600e3);
  const h = d.getUTCHours(), m = d.getUTCMinutes();
  const bah = h < 12 ? 'pagi' : (h < 14 ? 'tengah hari' : (h < 19 ? 'petang' : 'malam'));
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return HARI[d.getUTCDay()] + ', ' + d.getUTCDate() + ' ' + BULAN3[d.getUTCMonth()] + ' ' + d.getUTCFullYear() + ', ' + h12 + ':' + String(m).padStart(2, '0') + ' ' + bah;
}

/* ---------- Bersihkan HTML jadual sebelum dipaparkan ---------- */
const TAG_BOLEH = { DIV: 1, P: 1, B: 1, I: 1, EM: 1, STRONG: 1, SPAN: 1, SMALL: 1, BR: 1, H1: 1, H2: 1, H3: 1, TABLE: 1, THEAD: 1, TBODY: 1, TR: 1, TH: 1, TD: 1, IMG: 1 };
function bersihHtml(html) {
  const doc = new DOMParser().parseFromString('<div>' + String(html || '') + '</div>', 'text/html');
  const akar = doc.body.firstChild;
  (function jalan(el) {
    [...el.children].forEach(c => {
      if (!TAG_BOLEH[c.tagName]) { c.remove(); return; }
      [...c.attributes].forEach(a => {
        const n = a.name.toLowerCase();
        const ok = n === 'class' || n === 'colspan' || n === 'rowspan' || (c.tagName === 'IMG' && (n === 'alt' || (n === 'src' && (/^https:\/\/i\.imgur\.com\/[\w.-]+$/.test(a.value) || a.value === location.origin + '/portal-smklajau/gambar/logo-sekolah.png'))));
        if (!ok) c.removeAttribute(a.name);
      });
      if (c.tagName === 'IMG' && !c.getAttribute('src')) { c.remove(); return; }
      jalan(c);
    });
  })(akar);
  return akar ? akar.innerHTML : '';
}

/* ---------- Gaya cetakan (diambil daripada relief.css) ---------- */
function gayaCetak(docSahaja) {
  let css = '';
  for (const sh of document.styleSheets) {
    let rules; try { rules = sh.cssRules; } catch (e) { continue; }
    if (!rules) continue;
    for (const r of rules) {
      if (r.type === CSSRule.MEDIA_RULE && /print/.test(r.media.mediaText)) { for (const x of r.cssRules) if (!docSahaja || /^#printDoc/.test(x.cssText)) css += x.cssText + '\n'; }
      else if (!docSahaja && r.type === CSSRule.PAGE_RULE) css += r.cssText + '\n';
    }
  }
  return css;
}
function pasangGaya() {
  if ($('#rfDocCss')) return;
  const st = document.createElement('style');
  st.id = 'rfDocCss';
  st.textContent = gayaCetak(true).replace(/#printDoc/g, '#rfDoc') + '\n#rfDoc{display:block}';
  document.head.appendChild(st);
}
function cetak() {
  const h = S.hari ? bersihHtml(S.hari.html) : '';
  if (!h) return;
  const title = 'Jadual Relief ' + S.hari.tarikh;
  const doc = '<!DOCTYPE html><html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=794"><title>' + esc(title) + '</title>' +
    '<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;600;700;800&display=swap" rel="stylesheet">' +
    '<style>html,body{margin:0;background:#e9edf5;color:#111;font-family:"Plus Jakarta Sans",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%;text-size-adjust:100%}' +
    '.sheet{width:718px;margin:0 auto 40px;background:#fff;padding:38px;box-shadow:0 4px 24px rgba(0,0,0,.12)}' +
    '.bar{position:sticky;top:0;z-index:5;display:flex;gap:8px;align-items:center;justify-content:center;flex-wrap:wrap;padding:12px;background:#0c1f4a;color:#fff;font-size:14px}' +
    '.bar button{font:inherit;font-weight:700;border:0;border-radius:10px;padding:10px 18px;cursor:pointer}.bar .p{background:#f5b82e;color:#0c1f4a}.bar .c{background:rgba(255,255,255,.15);color:#fff}.bar span{opacity:.85;font-size:12.5px;width:100%;text-align:center}' +
    gayaCetak(false) +
    '#printDoc{display:block!important}' +
    '@media print{html,body{background:#fff;height:auto!important;min-height:0!important}.bar{display:none!important}.sheet{width:718px;margin:0;padding:0;box-shadow:none}}' +
    '</style></head><body><div class="bar"><button class="p" onclick="window.print()">Cetak / Simpan PDF</button><button class="c" onclick="window.close()">Tutup</button>' +
    '<span>Di iPhone: tekan Cetak, kemudian butang Kongsi dan pilih Simpan ke Fail untuk mendapatkan PDF.</span></div>' +
    '<div class="sheet"><div id="printDoc">' + h + '</div></div>' +
    '<script>window.addEventListener("load",function(){setTimeout(function(){try{window.print()}catch(e){}},500)});<\/script></body></html>';
  let w = null;
  try { w = window.open('', '_blank'); } catch (e) {}
  if (w && w.document) { w.document.open(); w.document.write(doc); w.document.close(); return; }
  try { window.print(); } catch (e) {}
}


/* ---------- Muat turun PDF terus (sama seperti butang Muat turun PDF pengurus relief) ---------- */
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
function muatSkrip(src) {
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error('Tidak dapat memuat ' + src)); document.head.appendChild(sc); });
}
async function sediaPdf() {
  if (!window.html2canvas) await muatSkrip(H2C_CDN);
  if (!(window.jspdf && window.jspdf.jsPDF)) await muatSkrip(JSPDF_CDN);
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
    const b = at.findIndex((a, k) => k > i0 && a.tag === 'h2' && a.el.classList.contains('s4'));
    if (b > 0 && b <= j && limit - at[b - 1].bottom < 0.4 * H) j = b - 1;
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
let pdfSibuk = false;
async function muatTurunPdf() {
  const h = S.hari ? bersihHtml(S.hari.html) : '';
  if (!h || pdfSibuk) return;
  pdfSibuk = true; toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#printDoc'); const st = document.createElement('style'); st.id = 'pdfStyle';
  const W = 718, H = 1030, MM = 190 / W;
  const tarikh = S.hari.tarikh, label = S.hari.label || labelTarikh(tarikh);
  try {
    await sediaPdf();
    st.textContent = gayaCetak(true) + '\n#printDoc.stage{display:block;position:fixed;left:0;top:0;width:' + W + 'px;box-sizing:border-box;background:#fff;color:#111;z-index:-1;pointer-events:none}';
    document.head.appendChild(st);
    root.innerHTML = h; root.classList.add('stage');
    try { if (document.fonts && document.fonts.ready) await document.fonts.ready; } catch (e) {}
    await Promise.all([...root.querySelectorAll('img')].map(im => new Promise(res => {
      const src = im.getAttribute('src'); const t = setTimeout(() => { im.remove(); res(); }, 4000);
      const x = new Image(); x.crossOrigin = 'anonymous';
      x.onload = () => { try { const c = document.createElement('canvas'); c.width = x.naturalWidth; c.height = x.naturalHeight; c.getContext('2d').drawImage(x, 0, 0); im.src = c.toDataURL('image/png'); } catch (e) { im.remove(); } clearTimeout(t); res(); };
      x.onerror = () => { im.remove(); clearTimeout(t); res(); };
      x.src = src;
    })));
    await new Promise(r => requestAnimationFrame(() => r()));
    await new Promise(r => setTimeout(r, 60));
    const pages = pdfPaginate(root, H);
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const pg = pages[i]; const hh = Math.max(4, Math.round(pg.y1 - pg.y0));
      let cv;
      try { cv = await window.html2canvas(root, { scale: 3, x: 0, y: Math.round(pg.y0), width: W, height: hh, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 }); }
      catch (e) { cv = await window.html2canvas(root, { scale: 2, x: 0, y: Math.round(pg.y0), width: W, height: hh, windowWidth: W, backgroundColor: '#ffffff', useCORS: true, logging: false, scrollX: 0, scrollY: 0 }); }
      if (i > 0) pdf.addPage('a4');
      let wm = 190, hm = hh * MM; if (hm > 272) { wm = 190 * 272 / hm; hm = 272; }
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, wm, hm, undefined, 'FAST');
      pdf.setFontSize(8); pdf.setTextColor(110);
      pdf.text(SEKOLAH + '  |  Jadual Relief ' + label, 10, 290);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, 200, 290, { align: 'right' });
      cv.width = cv.height = 0;
      await new Promise(r => setTimeout(r, 0));
    }
    const name = 'Jadual_Relief_' + tarikh + '.pdf';
    pdf.save(name);
    toast('PDF dimuat turun: ' + name + ' (' + pages.length + ' muka surat)');
  } catch (e) {
    toast('PDF gagal dijana: ' + (e && e.message ? e.message : e) + '. Cuba butang Cetak.');
  } finally {
    root.classList.remove('stage'); root.innerHTML = ''; st.remove(); pdfSibuk = false;
  }
}

/* ---------- Padankan nama guru yang log masuk ---------- */
const BUANG = { BIN: 1, BINTI: 1, BT: 1, BTE: 1, B: 1, AL: 1, AP: 1, 'A/L': 1, 'A/P': 1, HJ: 1, HAJI: 1, HAJAH: 1, HJH: 1, CIKGU: 1, CG: 1, PN: 1, EN: 1, CIK: 1, PUAN: 1, ENCIK: 1, DR: 1 };
const token = s => String(s || '').toUpperCase().replace(/[^A-Z0-9/ ]+/g, ' ').split(/\s+/).filter(w => w && !BUANG[w]);
const norm = s => token(s).join(' ');
function senaraiNama() {
  const h = S.hari || {};
  const set = new Set((h.nama || []).concat((h.guru || []).map(g => g.nama)));
  return [...set].filter(Boolean).sort((a, b) => a.localeCompare(b));
}
function cariSaya(nama) {
  const pilih = LS.get('sayaNama');
  if (pilih && nama.indexOf(pilih) >= 0) return pilih;
  const n0 = RF.nama || '';
  if (!n0) return null;
  const n = norm(n0);
  let c = nama.filter(x => norm(x) === n);
  if (c.length === 1) return c[0];
  const tp = token(n0);
  c = nama.filter(x => {
    const tt = token(x);
    if (Math.min(tt.length, tp.length) < 2) return false;
    return tt.every(w => tp.indexOf(w) >= 0) || tp.every(w => tt.indexOf(w) >= 0);
  });
  return c.length === 1 ? c[0] : null;
}

/* ---------- Paparan ---------- */
function navTarikh() {
  const sebelum = S.indeks.filter(x => x.tarikh < S.tarikh).pop();
  const selepas = S.indeks.find(x => x.tarikh > S.tarikh);
  const hariIniAda = S.indeks.some(x => x.tarikh === S.hariIni);
  return '<div class="rf-nav">' +
    '<button class="btn small" type="button" data-rf="pergi" data-t="' + esc(sebelum ? sebelum.tarikh : '') + '"' + (sebelum ? '' : ' disabled') + ' aria-label="Jadual sebelumnya">&lsaquo;</button>' +
    '<b class="rf-tarikh">' + esc(labelTarikh(S.tarikh)) + (S.tarikh === S.hariIni ? ' <span class="pill rf-pill">Hari ini</span>' : '') + '</b>' +
    '<button class="btn small" type="button" data-rf="pergi" data-t="' + esc(selepas ? selepas.tarikh : '') + '"' + (selepas ? '' : ' disabled') + ' aria-label="Jadual seterusnya">&rsaquo;</button>' +
    (S.tarikh !== S.hariIni && hariIniAda ? '<button class="btn small" type="button" data-rf="pergi" data-t="' + esc(S.hariIni) + '">Hari ini</button>' : '') + '</div>';
}
function panelSaya() {
  const h = S.hari;
  const nama = senaraiNama();
  const saya = cariSaya(nama);
  let s = '<section class="panel rf-saya"><div class="panel-head"><h2>Relief anda</h2>';
  if (!saya) {
    s += '</div><p class="small muted" style="margin:0 0 8px">Pilih nama anda dalam jadual sekali sahaja untuk melihat relief anda di sini.</p>' +
      '<select id="rfSayaPilih" aria-label="Nama anda dalam jadual"><option value="">Pilih nama anda</option>' +
      nama.map(n => '<option value="' + esc(n) + '">' + esc(n) + '</option>').join('') + '</select></section>';
    return s;
  }
  const g = (h.guru || []).find(x => x.nama === saya);
  const items = g ? g.items : [];
  s += '<span class="small muted">' + esc(saya) + ' <button type="button" class="linkb" data-rf="tukar">Bukan anda?</button></span></div>';
  if (!items.length) s += '<p style="margin:0">Tiada relief untuk anda pada tarikh ini.</p>';
  else s += '<div class="tablewrap"><table><thead><tr><th>Masa</th><th>Waktu</th><th>Kelas</th><th>Subjek</th><th>Jenis</th><th>Catatan</th></tr></thead><tbody>' +
    items.map(i => '<tr><td class="time">' + esc(i.masa) + '</td><td class="mono">' + esc(i.waktu) + '</td><td><b>' + esc(i.kelas) + '</b></td><td>' + esc(i.subjek) + '</td><td>' + esc(i.jenis) + '</td><td>' + esc(i.catatan) + '</td></tr>').join('') +
    '</tbody></table></div>';
  return s + '</section>';
}
function lukis() {
  const v = $('#view');
  if (!v) return;
  let s = '';
  if (RF.boleh) s += '<div class="banner info small rf-nota">Ini paparan yang dilihat oleh guru. <a href="./">Kembali ke mod urus relief</a></div>';
  if (S.baharu) s += '<div class="banner info small rf-nota">Versi baharu diterbitkan. Jadual di bawah sudah dikemas kini.</div>';
  s += navTarikh();
  const h = S.hari;
  if (!h || h.tarikh !== S.tarikh) {
    s += '<div class="empty">' + (S.memuat ? 'Memuatkan jadual relief...' : 'Jadual relief ' + (S.tarikh === S.hariIni ? 'hari ini' : 'tarikh ini') + ' belum diterbitkan.' + (S.indeks.length ? ' Gunakan anak panah untuk melihat jadual lain.' : '')) + '</div>';
    v.innerHTML = s;
    return;
  }
  s += '<div class="rf-kemaskini"><span>Dikemas kini: <b>' + esc(labelMasa(h.masa)) + '</b></span>' +
    (h.versi > 1 ? '<span class="pill rf-pill">Versi ' + esc(h.versi) + '</span>' : '') + '</div>';
  s += panelSaya();
  s += '<section class="panel rf-jadual"><div class="panel-head"><h2>Jadual relief penuh</h2><div class="rf-tbtn"><button class="btn small gold" type="button" data-rf="pdf">Muat turun PDF</button><button class="btn small" type="button" data-rf="cetak">Cetak</button></div></div>' +
    '<div class="rf-doc"><div class="rf-kertas"><div id="rfDoc">' + bersihHtml(h.html) + '</div></div></div></section>';
  v.innerHTML = s;
}

/* ---------- Pelayan ---------- */
async function pergi(t) {
  if (!t) return;
  S.tarikh = t; S.baharu = false;
  if (S.hari && S.hari.tarikh === t) { lukis(); return; }
  S.memuat = true; lukis();
  try {
    const j = await RF.panggil('lihat', { tarikh: t });
    S.hari = j.hari || null;
  } catch (e) { toast(e.message || 'Jadual tidak dapat dimuatkan.'); }
  S.memuat = false;
  lukis();
}
async function semak() {
  if (document.hidden) return;
  try {
    const j = await RF.panggil('semak', {});
    if (typeof j.boleh === 'boolean' && j.boleh !== RF.boleh && !/[?&]lihat=1/.test(location.search)) { location.reload(); return; }
    if (j.stampTerbit === S.stamp) return;
    const m = await RF.panggil('muat', { tarikh: S.tarikh });
    const lama = S.hari ? S.hari.masa + ':' + S.hari.versi : '';
    S.stamp = m.stampTerbit || '';
    S.indeks = m.terbit || [];
    S.hariIni = m.hariIni || S.hariIni;
    if (m.hari && m.hari.tarikh === S.tarikh) S.hari = m.hari;
    else if (!S.indeks.some(x => x.tarikh === S.tarikh)) S.hari = null;
    const kini = S.hari ? S.hari.masa + ':' + S.hari.versi : '';
    S.baharu = !!kini && kini !== lama;
    lukis();
  } catch (e) {}
}
function toast(msg) {
  const h = $('#toastHost'); if (!h) return;
  h.innerHTML = '<div class="toast" role="status">' + esc(msg) + '</div>';
  clearTimeout(toast.t); toast.t = setTimeout(() => { h.innerHTML = ''; }, 3200);
}

/* ---------- Tindakan ---------- */
document.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-rf], [data-act="theme"]');
  if (!b) return;
  if (b.dataset.act === 'theme') {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    if (dark) document.documentElement.removeAttribute('data-theme'); else document.documentElement.setAttribute('data-theme', 'dark');
    LS.set('rg.theme', dark ? 'light' : 'dark');
    return;
  }
  const a = b.dataset.rf;
  if (a === 'pergi') pergi(b.dataset.t);
  else if (a === 'cetak') cetak();
  else if (a === 'pdf') muatTurunPdf();
  else if (a === 'tukar') { LS.del('sayaNama'); RF.nama = ''; lukis(); }
});
document.addEventListener('change', e => {
  if (e.target && e.target.id === 'rfSayaPilih' && e.target.value) { LS.set('sayaNama', e.target.value); lukis(); }
});
document.addEventListener('visibilitychange', () => { if (!document.hidden) semak(); });

pasangGaya();
if (!S.tarikh) S.tarikh = S.hariIni;
lukis();
document.documentElement.classList.remove('rf-memuat');
setInterval(semak, 60000);
window.__lihat = { S, bersihHtml, labelMasa, semak, pergi };
})();
