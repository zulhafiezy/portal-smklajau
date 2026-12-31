/* Portal SMK Lajau: e-RPH
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Guru terus menghantar RPH di Google Classroom seperti biasa. Halaman ini hanya MEMBACA status hantaran
 * (melalui Sheet jambatan yang dikemas kini setiap jam oleh skrip Jambatan e-RPH dalam akaun admin sekolah).
 * Butang "Kemas kini dari Classroom" meminta skrip jambatan membaca Classroom serta-merta (jika web app jambatan disediakan).
 * Tiada apa yang dihantar atau diubah di Google Classroom dari sini. Pelayan: Erph.gs. */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const BLN = ['Jan', 'Feb', 'Mac', 'Apr', 'Mei', 'Jun', 'Jul', 'Ogo', 'Sep', 'Okt', 'Nov', 'Dis'];
const LBL = { H: 'Dihantar', L: 'Dihantar lewat', B: 'Belum dihantar', T: 'Belum dihantar' };
const SIMBOL = { H: '\u2713', L: 'L', B: '\u2717', T: '\u00b7' };

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { mula: null, tab: 'saya', kursus: '', sem: null, semTug: '', tapis: '', rek: null, akanDatang: false };
window.__erph = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggilAsal(aksi, data) {
  let r;
  try {
    r = await fetch(API_URL, {
      method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ tindakan: 'erph', aksi, token }, data || {}))
    });
  } catch (e) { throw new Error('Tidak dapat menghubungi pelayan. Semak sambungan internet.'); }
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_erph' || j.kod === 'tiada_tindakan') throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk e-RPH. Tampal Erph.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}
/** Paparan biasa dijawab dari pek yang dimuat sekali semasa halaman dibuka (rujuk ../pek.js). */
const panggil = typeof Pek !== 'undefined' ? Pek.lapis(panggilAsal, { baca: ['mula', 'kini', 'semakan', 'rekod', 'pek'], dariPek: ['semakan', 'rekod'] }) : panggilAsal;

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6000 : 3800);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
function masaLabel(iso) {
  if (!iso) return '';
  const [d, t] = String(iso).split('T'); const [y, m, dd] = d.split('-').map(Number);
  if (!y || !m || !dd) return String(iso);
  if (!t) return dd + ' ' + BLN[m - 1] + ' ' + y;
  const [h, mi] = t.split(':').map(Number); const pg = h < 12 ? 'pagi' : (h < 14 ? 'tengah hari' : (h < 19 ? 'petang' : 'malam'));
  return dd + ' ' + BLN[m - 1] + ' ' + y + ', ' + (h % 12 || 12) + ':' + String(mi).padStart(2, '0') + ' ' + pg;
}
function julat(a, b) {
  if (!a || !b) return '';
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  if (y1 === y2 && m1 === m2) return d1 + ' \u2013 ' + d2 + ' ' + BLN[m2 - 1] + ' ' + y2;
  if (y1 === y2) return d1 + ' ' + BLN[m1 - 1] + ' \u2013 ' + d2 + ' ' + BLN[m2 - 1] + ' ' + y2;
  return d1 + ' ' + BLN[m1 - 1] + ' ' + y1 + ' \u2013 ' + d2 + ' ' + BLN[m2 - 1] + ' ' + y2;
}
// Cap masa tanpa zon daripada pelayan ialah waktu Malaysia, bukan waktu peranti.
const jam = iso => {
  const t = String(iso || '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) return NaN;
  return Date.parse(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(t) ? t : t + '+08:00');
};
function masaStatus(iso) {
  const t = jam(iso);
  if (!Number.isFinite(t)) return 'Belum diketahui';
  return masaLabel(new Date(t + 8 * 3600e3).toISOString().slice(0, 16));
}
const keadaan = new WeakMap();
const tandaData = (d, status) => { if (d) keadaan.set(d, status); };
let versiSaya = 0, versiSem = 0, versiRek = 0, tungguSaya = null;
/** Hanya pautan Google Classroom yang dipaparkan sebagai butang. */
const gcUrl = u => /^https:\/\/classroom\.google\.com\//.test(String(u || '')) ? String(u) : '';
const tajukPendek = t => { const m = String(t.tajuk || '').match(/^M\s*0*(\d{1,2})/i); return m ? 'M' + String(m[1]).padStart(2, '0') : t.tajuk; };
const pill = (k, disemak) => `<span class="st ${k}">${LBL[k] || k}</span>${disemak ? '<span class="dsm">Disemak</span>' : ''}`;
function namaKursus(d) { const k = (d.kursusSenarai || []).find(x => x.id === d.kursus); return k ? k.nama : ''; }
function pilihKursus(d) {
  const L = d.kursusSenarai || [];
  if (L.length < 2) return '';
  return `<select id="pKursus" aria-label="Kelas Google Classroom">${L.map(k => `<option value="${esc(k.id)}"${k.id === d.kursus ? ' selected' : ''}>${esc(k.nama)}</option>`).join('')}</select>`;
}
// Peringatan peralihan sesi 2027; pilihan arkib tetap di bawah kawalan guru.
const abaikanPeralihan = new Set();
const hariPeralihan = (masa = Date.now()) => new Date(masa + 8 * 3600e3).toISOString().slice(0, 10);
function tahunKursus(k) {
  const nama = String(k && k.nama || '');
  if (!/e[\s-]*rph/i.test(nama)) return '';
  const tahun = [...new Set(nama.match(/\b20\d{2}\b/g) || [])];
  return tahun.length === 1 ? tahun[0] : '';
}
function cadangKursus(d, masa = Date.now()) {
  const hari = hariPeralihan(masa);
  if (!d || !d.ada || hari < '2026-12-31' || hari > '2027-12-31') return null;
  const L = Array.isArray(d.kursusSenarai) ? d.kursusSenarai : [];
  const lama = L.find(k => k && k.id && k.id === d.kursus);
  const baharu = L.filter(k => k && k.id && tahunKursus(k) === '2027' && k.id !== d.kursus);
  if (tahunKursus(lama) !== '2026' || baharu.length !== 1) return null;
  const kunci = JSON.stringify([lama.id, baharu[0].id]);
  if (abaikanPeralihan.has(kunci)) return null;
  return { id: baharu[0].id, kunci };
}
function htmlPeralihan(d) {
  if (!cadangKursus(d)) return '';
  return '<div class="msg amb kursus-peralihan"><b>Anda sedang melihat e-RPH 2026.</b><br>Kursus e-RPH 2027 tersenarai. Rekod lama masih boleh dibuka.<div class="kursus-tindakan"><button class="btn b s" type="button" data-x="buka2027">Buka e-RPH 2027</button><button class="pautan" type="button" data-x="kekal2026">Kekal di 2026</button></div></div>';
}
function btnSegerak() {
  const seg = S.mula && S.mula.saya.segera;
  return `<button class="btn s" type="button" data-x="segerak" title="${seg ? 'Baca status terkini terus dari Google Classroom' : 'Muat semula data dari Sheet jambatan'}">${seg ? 'Kemas kini dari Classroom' : 'Muat semula'}</button>`;
}
// Nilai masa pada saat paparan/PDF, bukan hanya ketika salinan asal dibuat.
function statusData(d, sekarang = Date.now()) {
  const isu = [], status = keadaan.get(d);
  if (status === 'semak') isu.push('Salinan status: sedang menyemak semula dengan portal.');
  if (status === 'gagal') isu.push('Salinan status, belum dapat disahkan. Semakan dengan portal tidak berjaya.');
  if (status === 'kemasGagal') isu.push('Permintaan kemas kini tidak dapat disahkan; status ini ialah salinan terdahulu.');
  if (status === 'perlu') isu.push('Salinan status: semak semula selepas kemas kini Classroom.');
  if (status === 'tunggu') isu.push('Salinan status: data baharu diterima, paparan menunggu pilihan anda selesai.');
  const sync = jam(d.dikemas), snap = jam(d.kini);
  if (d.ada !== false) {
    if (!Number.isFinite(sync)) isu.push('Masa kemas kini terakhir dari Classroom belum diketahui.');
    else if (sekarang - sync > 3 * 3600e3) isu.push('Data Classroom melebihi 3 jam; biasanya dikemas kini setiap jam.');
    if (d.amaran) isu.push('Kemas kini terakhir dari Classroom ada masalah: ' + d.amaran);
    if (!Number.isFinite(snap)) isu.push('Masa status portal tidak diketahui.');
    else if (sekarang - snap > 3 * 3600e3) isu.push('Salinan status portal melebihi 3 jam.');
    else if ([...(d.rph || []), ...(d.lain || []), ...(d.tugasan || []), ...(d.minggu || [])].some(t => {
      const akhir = jam(t.tarikhAkhir);
      return Number.isFinite(akhir) && snap <= akhir && sekarang > akhir;
    })) isu.push('Tarikh akhir tugasan telah berlalu sejak status ini diambil.');
  }
  return { isu, status, masa: masaStatus(d.dikemas), salinan: masaStatus(d.kini) };
}
function htmlSumber(d) {
  const a = statusData(d);
  let h = `<p class="sumber">Kemas kini terakhir dari Google Classroom: ${esc(a.masa)}. Status portal: ${esc(a.salinan)}. Hantar RPH seperti biasa di Google Classroom; halaman ini hanya membaca status.</p>`;
  if (a.isu.length) h += `<div class="msg amb"><b>Perhatian: status mungkin belum terkini.</b><br>${a.isu.map(esc).join('<br>')}<br>Portal tidak mengira semula status berdasarkan salinan lama. Sahkan di Classroom jika perlu.<div style="margin-top:8px"><button class="btn s" type="button" data-x="muatStatus"${a.status === 'semak' ? ' disabled' : ''}>${a.status === 'semak' ? 'Menyemak...' : 'Semak semula dari portal'}</button></div></div>`;
  return h;
}
function sumber(d) { return '<div id="statusDataErph" role="status">' + htmlSumber(d) + '</div>'; }
function dataAktif() { return S.tab === 'saya' ? S.mula : S.tab === 'semakan' ? S.sem : S.tab === 'rekod' ? S.rek : null; }
function kemasAmaran() {
  const el = $('#statusDataErph'), d = dataAktif();
  if (!el || !d) return;
  const h = htmlSumber(d);
  if (el._statusMarkup !== h && el.innerHTML !== h) el.innerHTML = h;
  el._statusMarkup = h;
}
async function salin(teks) {
  try { await navigator.clipboard.writeText(teks); return true; } catch (e) {}
  try { const t = document.createElement('textarea'); t.value = teks; t.style.position = 'fixed'; t.style.opacity = '0'; document.body.appendChild(t); t.select(); const ok = document.execCommand('copy'); t.remove(); return ok; } catch (e) { return false; }
}

/* ---------- mula ---------- */
async function mula() {
  if (!token) { keRuangGuru(); return; }
  $('#bTema').onclick = () => {
    const gelap = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const t = gelap ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('smklajau-tema', t); } catch (e) {}
  };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => pergiTab(b.dataset.tab));
  // e-RPH sahaja: kekalkan paparan pantas, tetapi bezakan cache dengan jawapan disahkan.
  const lama = typeof Pantas !== 'undefined' ? Pantas.baca('erph') : null;
  if (lama) {
    tandaData(lama, 'semak'); terima(lama);
    $('#tabs').hidden = false; lukisSaya();
  }
  await muatSaya();
  setInterval(kemasAmaran, 60000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) kemasAmaran(); });
}
function terapkanSaya(j, v, kursus) {
  if (v !== versiSaya || S.kursus !== kursus) return;
  const tabAsal = S.tab;
  tandaData(j, 'segar'); terima(j);
  if (S.kursus !== kursus) {
    ++versiSem; ++versiRek; S.sem = null; S.rek = null; S.semTug = ''; S.tapis = '';
  }
  if (typeof Pantas !== 'undefined') Pantas.kemas('erph', j);
  $('#tabs').hidden = false;
  if (S.tab === 'saya' || tabAsal !== S.tab || (S.kursus !== kursus && (S.tab === 'semakan' || S.tab === 'rekod'))) lukis();
}
function selesaiPilihan() {
  const p = tungguSaya;
  if (!p) return;
  if (p.v !== versiSaya || S.kursus !== p.kursus) { tungguSaya = null; return; }
  if (S.tab === 'saya' && typeof Pantas !== 'undefined' && Pantas.sibuk()) return;
  tungguSaya = null; terapkanSaya(p.j, p.v, p.kursus);
}
async function muatSaya() {
  const v = ++versiSaya, kursus = S.kursus;
  tungguSaya = null;
  const lama = S.mula && (S.mula.kursus || '') === kursus ? S.mula : null;
  if (lama) { tandaData(lama, 'semak'); kemasAmaran(); }
  else if (S.tab === 'saya') muat('Memuatkan status RPH...');
  try {
    const j = await panggil('mula', kursus ? { kursus } : undefined);
    if (v !== versiSaya || S.kursus !== kursus) return;
    if (lama && JSON.stringify(j) === JSON.stringify(lama)) {
      tandaData(lama, 'segar'); if (typeof Pantas !== 'undefined') Pantas.kemas('erph', j); kemasAmaran(); return;
    }
    if (lama && S.tab === 'saya' && typeof Pantas !== 'undefined' && Pantas.sibuk()) {
      tungguSaya = { j, v, kursus }; tandaData(lama, 'tunggu'); kemasAmaran(); return;
    }
    terapkanSaya(j, v, kursus);
  } catch (e) {
    if (v !== versiSaya || S.kursus !== kursus || e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    if (lama) { tandaData(lama, 'gagal'); kemasAmaran(); }
    else if (S.tab === 'saya') gagal(e);
  }
}
document.addEventListener('focusout', () => setTimeout(selesaiPilihan, 0));
function terima(j) {
  S.mula = j;
  if (j.kursus) S.kursus = j.kursus;
  else if (!j.ada) S.kursus = '';
  const semak = j.saya.semak && j.ada;
  $('[data-tab=semakan]').hidden = !semak;
  $('[data-tab=rekod]').hidden = !semak;
  $('[data-tab=tetapan]').hidden = !j.saya.urus;
  if ((!semak && (S.tab === 'semakan' || S.tab === 'rekod')) || (!j.saya.urus && S.tab === 'tetapan')) S.tab = 'saya';
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
}
function pergiTab(t) {
  const butang = $$('#tabs [data-tab]').find(b => b.dataset.tab === t);
  if (!butang || butang.hidden || t === S.tab) return;
  S.tab = t;
  selesaiPilihan();
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === S.tab));
  lukis();
  window.scrollTo(0, 0);
}
function muat(teks) { $('#view').innerHTML = `<div class="muat"><span class="spin"></span>${esc(teks)}</div>`; }
function gagal(e) { if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return; $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="ulang">Cuba lagi</button>`; }
function lukis() {
  if (S.tab === 'saya') { if (!S.mula || (S.mula.kursus || '') !== S.kursus) muatSaya(); else { lukisSaya(); if (keadaan.get(S.mula) === 'perlu') muatSaya(); } }
  else if (S.tab === 'semakan') lukisSemakan();
  else if (S.tab === 'rekod') lukisRekod();
  else if (S.tab === 'tetapan') lukisTetapan();
}

/* ---------- RPH saya ---------- */
function belumSambung() {
  const u = S.mula.saya.urus;
  return `<div class="kad masuk"><h3>e-RPH belum disambungkan ke Google Classroom</h3>
   <p class="sub" style="margin:0 0 12px">Teruskan menghantar RPH di Google Classroom seperti biasa. Status hantaran anda akan dipaparkan di sini selepas pentadbir menyambungkan e-RPH.</p>
   ${u ? '<button class="btn b" type="button" data-x="keTetapan">Buka Tetapan untuk menyambung</button>' : ''}</div>`;
}
function lukisSaya() {
  const m = S.mula, v = $('#view');
  if (!m.ada) { v.innerHTML = (statusData(m).isu.length ? sumber(m) : '') + belumSambung(); return; }
  let h = `<div class="masuk"><h2>RPH saya</h2>` + sumber(m);
  const pk = pilihKursus(m);
  if (pk) h += `<div class="alat">${pk}</div>`;
  h += htmlPeralihan(m);
  if (!m.dalamKelas) {
    h += `<div class="kad"><h3>Tiada rekod hantaran anda dalam ${esc(namaKursus(m) || 'kelas ini')}</h3>
     <p class="sub" style="margin:0">Portal mencari hantaran Google Classroom bagi akaun DELIMa yang anda gunakan untuk log masuk ke Ruang Guru. Pastikan anda menyertai kelas RPH di Google Classroom dengan akaun yang sama. Jika anda baru menyertai kelas itu, status muncul selepas kemas kini seterusnya (setiap jam).</p></div></div>`;
    v.innerHTML = h; return;
  }
  const rph = m.rph || [], kini = rph.find(t => t.id === m.mingguKini);
  if (kini) {
    const u = gcUrl(kini.pautanSaya) || gcUrl(kini.pautan);
    const info = kini.k === 'H' || kini.k === 'L'
      ? 'Dihantar ' + masaLabel(kini.masaHantar) + (kini.disemak ? '. Sudah disemak.' : '.')
      : (kini.k === 'B' ? 'Tarikh akhir ' + masaLabel(kini.tarikhAkhir) + ' sudah lepas.' : 'Tarikh akhir ' + masaLabel(kini.tarikhAkhir) + '.');
    h += `<div class="mk ${kini.k}"><div><h3>RPH minggu ini &middot; ${esc(tajukPendek(kini))}${kini.mula ? ' (' + esc(julat(kini.mula, kini.akhir)) + ')' : ''}</h3>
      <div class="bsr">${esc(LBL[kini.k])}</div><p>${esc(info)}</p></div>
      ${u ? `<a class="btn" href="${esc(u)}" target="_blank" rel="noopener">Buka di Classroom</a>` : ''}</div>`;
  }
  const kira = { H: 0, L: 0, B: 0, T: 0 };
  rph.forEach(t => { kira[t.k] = (kira[t.k] || 0) + 1; });
  h += `<div class="ringkas"><div class="H"><b>${kira.H}</b><span>Dihantar tepat masa</span></div><div class="L"><b>${kira.L}</b><span>Dihantar lewat</span></div><div class="B"><b>${kira.B}</b><span>Belum dihantar, lepas tarikh</span></div><div><b>${kira.T}</b><span>Belum tiba tarikh akhir</span></div></div>`;
  // terkini dahulu; minggu akan datang disorok kecuali diminta
  const had = kini && kini.akhir ? kini.akhir : m.kini.slice(0, 10);
  const akan = rph.filter(t => t.k === 'T' && t.mula && t.mula > had);
  const papar = rph.filter(t => S.akanDatang || !akan.includes(t)).slice().reverse();
  h += `<div class="kad" style="padding:0"><div class="tbw" style="border:0"><table><thead><tr><th>Minggu</th><th>Tarikh</th><th>Status</th><th>Dihantar</th><th></th></tr></thead><tbody>${papar.map(t => baris(t, t.id === m.mingguKini)).join('') || '<tr><td colspan="5" class="kosong" style="border:0">Belum ada tugasan RPH mingguan.</td></tr>'}</tbody></table></div></div>`;
  if (akan.length) h += `<p><button class="pautan" type="button" data-x="akanDatang">${S.akanDatang ? 'Sorok' : 'Tunjuk'} ${akan.length} minggu akan datang</button></p>`;
  if ((m.lain || []).length) {
    h += `<h3 style="margin-top:22px">Tugasan lain</h3><div class="kad" style="padding:0"><div class="tbw" style="border:0"><table><thead><tr><th>Tugasan</th><th>Tarikh akhir</th><th>Status</th><th>Dihantar</th><th></th></tr></thead><tbody>${m.lain.map(t => baris(t, false, true)).join('')}</tbody></table></div></div>`;
  }
  v.innerHTML = h + '</div>';
}
function baris(t, kini, lain) {
  const u = gcUrl(t.pautanSaya) || gcUrl(t.pautan);
  return `<tr${kini ? ' style="font-weight:700"' : ''}><td class="mg">${esc(lain ? t.tajuk : tajukPendek(t))}${kini ? ' <span class="pill amb">Minggu ini</span>' : ''}</td>
   <td class="tk">${esc(lain ? masaLabel(t.tarikhAkhir) : (julat(t.mula, t.akhir) || masaLabel(t.tarikhAkhir)))}</td>
   <td>${pill(t.k, t.disemak)}</td><td class="tk">${esc(masaLabel(t.masaHantar)) || '-'}</td>
   <td>${u ? `<a class="btn s" href="${esc(u)}" target="_blank" rel="noopener">Buka</a>` : ''}</td></tr>`;
}

/* ---------- Semakan (penyemak, PK, Pengetua) ---------- */
async function lukisSemakan(paksa, kekal) {
  if (!S.sem || paksa || S.sem.kursus !== S.kursus || keadaan.get(S.sem) === 'perlu') {
    const v = ++versiSem, kursus = S.kursus, tugasan = S.semTug;
    const lama = (kekal || keadaan.get(S.sem) === 'perlu') && S.sem && S.sem.kursus === kursus && S.sem.pilih === tugasan ? S.sem : null;
    if (lama) { tandaData(lama, 'semak'); kemasAmaran(); }
    else muat('Memuatkan semakan...');
    try {
      const j = await (kekal || lama ? panggilAsal : panggil)('semakan', { kursus, tugasan });
      if (v !== versiSem || S.kursus !== kursus || S.semTug !== tugasan) return;
      S.sem = j; tandaData(j, 'segar'); S.semTug = j.pilih; S.kursus = j.kursus;
    } catch (e) {
      if (v !== versiSem || S.kursus !== kursus || S.semTug !== tugasan || e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
      if (lama) { tandaData(lama, 'gagal'); kemasAmaran(); }
      else { S.sem = null; if (S.tab === 'semakan') gagal(e); }
      return;
    }
  }
  if (S.tab !== 'semakan') return;
  $('#view').innerHTML = htmlSemakan();
}
function htmlSemakan() {
  const d = S.sem, t = d.tugasan.find(x => x.id === d.pilih);
  let h = `<div class="masuk"><h2>Semakan RPH</h2>` + sumber(d);
  h += `<div class="alat">${pilihKursus(d)}<select id="pTug" aria-label="Tugasan">${d.tugasan.map(x => `<option value="${esc(x.id)}"${x.id === d.pilih ? ' selected' : ''}>${esc(x.jenis === 'rph' ? tajukPendek(x) + (x.mula ? ' (' + julat(x.mula, x.akhir) + ')' : '') : x.tajuk)} &middot; ${x.kira.H + x.kira.L}/${x.bil}</option>`).join('')}</select><span class="sp"></span>
   <button class="btn s" type="button" data-x="salinBelum">Salin nama belum hantar</button><button class="btn s emas" type="button" data-x="pdfSem"${t ? '' : ' disabled'}>Muat turun PDF</button>${btnSegerak()}</div>`;
  if (!t) return h + '<div class="kosong">Tiada tugasan dalam kelas ini lagi.</div></div>';
  const k = t.kira, bil = d.baris.length;
  const btn = (kod, n, lbl, cls) => `<button type="button" class="${cls || ''}" data-tapis="${kod}" aria-pressed="${S.tapis === kod}"><b>${n}</b><span>${lbl}</span></button>`;
  h += `<div class="ringkas">${btn('', bil, 'Semua guru')}${btn('H', k.H, 'Dihantar tepat masa', 'H')}${btn('L', k.L, 'Dihantar lewat', 'L')}${btn('B', k.B, 'Belum, lepas tarikh', 'B')}${btn('T', k.T, 'Belum, dalam tempoh')}${btn('D', k.disemak, 'Sudah disemak')}</div>`;
  h += `<p class="tolong">${esc(t.tajuk)} &middot; tarikh akhir ${esc(masaLabel(t.tarikhAkhir) || '-')}${t.jenis === 'rph' ? '' : ' &middot; tugasan sekali sahaja'}</p>`;
  const L = d.baris.filter(b => !S.tapis || (S.tapis === 'D' ? b.disemak : b.k === S.tapis));
  h += `<div class="kad" style="padding:0"><div class="tbw" style="border:0"><table><thead><tr><th>#</th><th>Guru</th><th>Status</th><th>Dihantar</th><th>Disemak</th><th></th></tr></thead><tbody>${L.map((b, i) => {
    const u = gcUrl(b.pautan);
    return `<tr><td class="n">${i + 1}</td><td class="nm">${esc(b.nama)}${b.portal ? '' : '<span class="luar" title="Guru ini belum berdaftar dalam portal">tiada dalam portal</span>'}</td><td>${pill(b.k)}</td><td class="tk">${esc(masaLabel(b.masaHantar)) || '-'}</td><td class="tk">${b.disemak ? esc(masaLabel(b.masaPulang)) || 'Ya' : '-'}</td><td>${u ? `<a class="btn s" href="${esc(u)}" target="_blank" rel="noopener">Buka</a>` : ''}</td></tr>`;
  }).join('') || '<tr><td colspan="6" class="kosong" style="border:0">Tiada guru dalam pilihan ini.</td></tr>'}</tbody></table></div></div>`;
  h += `<p class="tolong">Butang Buka membawa anda ke hantaran guru dalam Google Classroom (perlu akses guru kelas itu). Semakan dan komen dibuat di Classroom seperti biasa.</p>`;
  return h + '</div>';
}

/* ---------- Rekod mingguan ---------- */
async function lukisRekod(paksa, kekal) {
  if (!S.rek || paksa || S.rek.kursus !== S.kursus || keadaan.get(S.rek) === 'perlu') {
    const v = ++versiRek, kursus = S.kursus;
    const lama = (kekal || keadaan.get(S.rek) === 'perlu') && S.rek && S.rek.kursus === kursus ? S.rek : null;
    if (lama) { tandaData(lama, 'semak'); kemasAmaran(); }
    else muat('Memuatkan rekod...');
    try {
      const j = await (kekal || lama ? panggilAsal : panggil)('rekod', { kursus });
      if (v !== versiRek || S.kursus !== kursus) return;
      S.rek = j; tandaData(j, 'segar'); S.kursus = j.kursus;
    } catch (e) {
      if (v !== versiRek || S.kursus !== kursus || e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
      if (lama) { tandaData(lama, 'gagal'); kemasAmaran(); }
      else { S.rek = null; if (S.tab === 'rekod') gagal(e); }
      return;
    }
  }
  if (S.tab !== 'rekod') return;
  $('#view').innerHTML = htmlRekod();
}
function kiraRekod(b) {
  const c = { H: 0, L: 0, B: 0 };
  for (const ch of b.s) { const k = ch.toUpperCase(); if (c[k] != null) c[k]++; }
  return Object.assign(c, { pct: b.patut ? Math.round(b.tepat * 100 / b.patut) : null });
}
function htmlRekod() {
  const d = S.rek, hari = d.kini.slice(0, 10);
  let h = `<div class="masuk"><h2>Rekod mingguan</h2>` + sumber(d);
  h += `<div class="alat">${pilihKursus(d)}<span class="sp"></span><button class="btn s emas" type="button" data-x="pdfRek"${d.baris.length ? '' : ' disabled'}>Muat turun PDF</button>${btnSegerak()}</div>`;
  if (!d.minggu.length || !d.baris.length) return h + '<div class="kosong">Belum ada tugasan RPH mingguan dalam kelas ini.</div></div>';
  h += `<div class="tbw rk"><table><thead><tr><th class="nm">Guru</th>${d.minggu.map(w => `<th class="w${w.mula && w.mula > hari ? ' akan' : ''}" title="${esc(w.tajuk)}">${esc(tajukPendek(w))}</th>`).join('')}<th class="c">Tepat</th><th class="c">Lewat</th><th class="c">Belum</th><th class="c">% tepat</th></tr></thead><tbody>${d.baris.map(b => {
    const c = kiraRekod(b);
    return `<tr><td class="nm">${esc(b.nama)}</td>${d.minggu.map((w, i) => {
      const ch = b.s[i] || '.', k = ch.toUpperCase(), r = ch !== k;
      return `<td class="w${w.mula && w.mula > hari ? ' akan' : ''}">${ch === '.' ? '' : `<span class="${k}${r ? ' r' : ''}" title="${esc(tajukPendek(w))}: ${esc(LBL[k] || '')}${r ? ', disemak' : ''}">${SIMBOL[k] || ''}</span>`}</td>`;
    }).join('')}<td class="c">${c.H}</td><td class="c">${c.L}</td><td class="c">${c.B}</td><td class="c ${c.pct == null ? '' : c.pct >= 80 ? 'baik' : c.pct < 50 ? 'lemah' : ''}">${c.pct == null ? '-' : c.pct + '%'}</td></tr>`;
  }).join('')}</tbody></table></div>`;
  h += `<div class="legend"><span><i class="H">${SIMBOL.H}</i>Dihantar tepat masa</span><span><i class="L">L</i>Dihantar lewat</span><span><i class="B">${SIMBOL.B}</i>Belum dihantar, lepas tarikh</span><span><i>${SIMBOL.T}</i>Belum tiba tarikh akhir</span><span><i class="r"></i>Sudah disemak</span><span>Kosong: tiada rekod untuk guru itu</span></div>`;
  h += `<p class="tolong" style="margin-top:10px">% tepat dikira daripada minggu yang tarikh akhirnya sudah lepas sahaja.</p>`;
  return h + '</div>';
}

/* ---------- Tetapan (PK Pentadbiran, super admin) ---------- */
let simpanSedang = false;
function kunciTetapan(on) {
  $$('#view .tet input, #view .tet button').forEach(el => { el.disabled = on; });
  const panel = $('#view .tet');
  if (panel) panel.setAttribute('aria-busy', on);
}
// Respons simpan mungkin sampai ketika guru sudah berada di tab atau kursus lain.
function terapkanTetapan(j) {
  const pilihan = S.kursus;
  ++versiSaya; ++versiSem; ++versiRek; tungguSaya = null;
  S.sem = null; S.rek = null;
  tandaData(j, 'segar'); terima(j);
  if (j.ada && pilihan && (j.kursusSenarai || []).some(k => k.id === pilihan)) S.kursus = pilihan;
  if (S.kursus !== pilihan) { S.semTug = ''; S.tapis = ''; }
  if (typeof Pantas !== 'undefined' && (j.kursus || '') === S.kursus) Pantas.kemas('erph', j);
  // Lukis hanya tab yang masih aktif dan dibenarkan, bukan tab yang memulakan simpanan.
  lukis();
}
async function simpanKonfigurasi(b, data, mesej) {
  if (simpanSedang || S.tab !== 'tetapan' || !S.mula?.saya.urus) return;
  simpanSedang = true;
  sibuk(b, true); kunciTetapan(true);
  try {
    const j = await panggil('tetapan', data);
    simpanSedang = false; sibuk(b, false);
    toast(mesej);
    terapkanTetapan(j);
  } catch (e) {
    simpanSedang = false; sibuk(b, false);
    if (S.tab === 'tetapan') kunciTetapan(false);
    toast(e.message, 'no');
  }
}
function lukisTetapan() {
  const m = S.mula;
  const pautan = m.sheetId ? 'https://docs.google.com/spreadsheets/d/' + m.sheetId + '/edit' : '';
  let h = `<div class="masuk tet"><h2>Tetapan e-RPH</h2><p class="sub">Sambungkan portal kepada Sheet jambatan yang dikemas kini dari Google Classroom.</p>`;
  h += m.ada
    ? `<div class="msg ok">Disambungkan.${m.dikemas ? ' Data terakhir dari Classroom: ' + esc(masaLabel(m.dikemas)) + '.' : ''}</div>`
    : `<div class="msg amb">Belum disambungkan. Guru akan melihat mesej bahawa e-RPH belum disambungkan.</div>`;
  if (m.amaran) h += `<div class="msg amb">Kemas kini terakhir dari Classroom ada masalah: ${esc(m.amaran)}</div>`;
  h += `<div class="kad"><label class="f" for="tPautan">Pautan Sheet jambatan</label>
   <div class="baris"><input id="tPautan" type="url" style="flex:1;min-width:240px" placeholder="https://docs.google.com/spreadsheets/d/..." value="${esc(pautan)}">
   <button class="btn b" type="button" data-x="sambung">${m.ada ? 'Simpan' : 'Sambung'}</button>${m.ada ? '<button class="btn no" type="button" data-x="putus">Putuskan</button>' : ''}</div></div>`;
  h += `<div class="kad"><h3>Cara menyediakan (sekali sahaja)</h3><ol class="langkah">
   <li>Log masuk ke akaun admin sekolah yang menjadi guru dalam kelas Google Classroom RPH. Buka <b>script.google.com</b> dan cipta projek baharu bernama <b>Jambatan e-RPH</b>.</li>
   <li>Tampal kod <code>Jambatan.gs</code>. Di bahagian <b>Services</b>, tambah <b>Google Classroom API</b>.</li>
   <li>Jalankan fungsi <code>pasangJambatan</code> sekali dan benarkan akses. Ia mencipta Sheet jambatan dan pencetus setiap jam. Pautan Sheet dipaparkan dalam log.</li>
   <li>Kongsi Sheet itu sebagai <b>Viewer</b> dengan akaun DELIMa yang menjalankan pelayan portal.</li>
   <li>Tampal pautan Sheet di atas dan tekan Sambung.</li></ol></div>`;
  const web = m.webUrl || '';
  h += `<div class="kad"><h3>Butang "Kemas kini dari Classroom" (pilihan)</h3>
   <p class="sub">Tanpa ini, data dikemas kini setiap jam dan butang dalam Semakan hanya memuat semula dari Sheet. Dengan web app jambatan, penyemak boleh mengambil status terkini dari Classroom bila-bila masa.</p>
   ${web ? '<div class="msg ok">Web app jambatan disambungkan.</div>' : ''}
   <label class="f" for="tWeb">URL web app jambatan</label>
   <input id="tWeb" type="url" style="width:100%" placeholder="https://script.google.com/macros/s/.../exec" value="${esc(web)}">
   <label class="f" for="tKunci" style="margin-top:10px">Kunci jambatan</label>
   <input id="tKunci" type="password" autocomplete="off" style="width:100%" placeholder="${web ? 'Kunci tersimpan. Biarkan kosong untuk kekalkan.' : 'Kunci dari log janaKunci'}">
   <div class="baris" style="margin-top:10px"><button class="btn b" type="button" data-x="simpanWeb">Simpan</button>${web ? '<button class="btn no" type="button" data-x="putusWeb">Putuskan</button>' : ''}</div>
   <ol class="langkah" style="margin-top:12px">
   <li>Dalam projek <b>Jambatan e-RPH</b> (akaun admin sekolah), tampal <code>Jambatan.gs</code> terkini, jalankan fungsi <code>janaKunci</code> dan salin kunci dari log.</li>
   <li>Klik <b>Deploy &gt; New deployment</b>, pilih jenis <b>Web app</b>. Execute as: <b>Me</b>. Who has access: <b>Anyone</b>. Deploy dan salin URL yang berakhir dengan <code>/exec</code>.</li>
   <li>Tampal URL dan kunci di atas, tekan Simpan.</li></ol>
   <p class="tolong" style="margin:0">Web app hanya mengemas kini Sheet jambatan dari Classroom dan tidak memulangkan data RPH. Panggilan tanpa kunci yang betul ditolak. Kunci tidak dipaparkan semula di sini.</p></div>`;
  h += `<div class="kad"><h3>Siapa boleh melihat semakan</h3><p class="sub" style="margin:0">Guru yang suis <b>Semak RPH</b> dihidupkan di Ruang Guru &gt; Pangkalan data &gt; Senarai guru (panel Urus). Suis ini hidup secara lalai bagi Penolong Kanan, PK Pentadbiran dan Pengetua, dan super admin sentiasa boleh melihat. Guru lain hanya melihat status RPH sendiri.</p></div>`;
  $('#view').innerHTML = h + '</div>';
  if (simpanSedang) kunciTetapan(true);
}
async function simpanTetapan(b, putus) {
  if (simpanSedang || S.tab !== 'tetapan' || !S.mula?.saya.urus) return;
  const p = putus ? '' : $('#tPautan').value.trim();
  if (!putus && !p) { toast('Tampal pautan Sheet jambatan dahulu.', 'no'); return; }
  if (putus && !confirm('Putuskan e-RPH dari Sheet jambatan? Guru tidak akan melihat status RPH sehingga disambung semula.')) return;
  await simpanKonfigurasi(b, { pautan: p }, putus ? 'e-RPH diputuskan' : 'e-RPH disambungkan ke Sheet jambatan');
}

async function simpanWeb(b, putus) {
  if (simpanSedang || S.tab !== 'tetapan' || !S.mula?.saya.urus) return;
  const url = putus ? '' : $('#tWeb').value.trim(), kunci = putus ? '' : $('#tKunci').value.trim();
  if (!putus && !url) { toast('Tampal URL web app jambatan dahulu.', 'no'); return; }
  if (putus && !confirm('Putuskan web app jambatan? Butang dalam Semakan akan kembali memuat semula dari Sheet sahaja.')) return;
  await simpanKonfigurasi(b, { bahagian: 'webapp', url, kunci }, putus ? 'Web app jambatan diputuskan' : 'Web app jambatan disimpan');
}
async function segerak(b) {
  const seg = S.mula && S.mula.saya.segera, rekod = S.tab === 'rekod', kursus = S.kursus, tugasan = S.semTug;
  sibuk(b, true);
  if (seg) { b.textContent = 'Mengemas kini...'; toast(rekod ? 'Mengambil data terkini seluruh kelas dari Classroom. Ini boleh mengambil masa sehingga 1 minit.' : 'Mengambil data terkini dari Classroom...'); }
  let j;
  try { j = await panggil('segerak', { kursus, tugasan: rekod ? '' : tugasan }); }
  catch (err) {
    if (err.kod === 'tiada_tindakan') { // pelayan lama: muat semula dari Sheet
      try { const m = await panggil('muatSemula', { kursus }); if (S.kursus === kursus) terima(m); j = { segera: false }; } catch (e2) { if (S.kursus === kursus) { tandaData(rekod ? S.rek : S.sem, 'kemasGagal'); kemasAmaran(); } toast(e2.message, 'no'); sibuk(b, false); return; }
    } else { if (S.kursus === kursus) { tandaData(rekod ? S.rek : S.sem, 'kemasGagal'); kemasAmaran(); } toast(err.message, 'no'); sibuk(b, false); if (seg) b.textContent = 'Kemas kini dari Classroom'; return; }
  }
  if (S.kursus !== kursus) { sibuk(b, false); return; }
  ++versiSem; ++versiRek; ++versiSaya; tungguSaya = null;
  if (S.sem) tandaData(S.sem, 'perlu');
  if (S.rek) tandaData(S.rek, 'perlu');
  if (S.mula) tandaData(S.mula, 'perlu');
  toast(!j.segera ? 'Dimuat semula dari Sheet jambatan'
    : j.dilangkau ? 'Sudah dikemas kini dari Classroom sebentar tadi (' + masaLabel(j.masa).split(', ')[1] + ')'
    : j.separa ? 'Sebahagian data dikemas kini kerana masa tamat. Tekan sekali lagi untuk selebihnya.'
    : 'Dikemas kini dari Classroom');
  if (S.tab === 'rekod') lukisRekod(true, true);
  else if (S.tab === 'semakan') lukisSemakan(true, true);
  else lukis();
}

/* ---------- PDF ---------- */
function muatSkrip(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('Tidak dapat memuat pustaka PDF.')); document.head.appendChild(s); }); }
async function sediaPdf() {
  if (!window.html2canvas) await muatSkrip(H2C_CDN);
  if (!(window.jspdf && window.jspdf.jsPDF)) await muatSkrip(JSPDF_CDN);
}
/** Potong halaman pada sempadan baris jadual atau tajuk; tajuk jadual diulang pada halaman baharu. */
function potongHalaman(root, H) {
  const pages = []; let y0 = 0;
  for (let guard = 0; guard < 300; guard++) {
    const rt = root.getBoundingClientRect().top, at = [];
    const add = (el, keep, tag) => { const r = el.getBoundingClientRect(); at.push({ el, top: r.top - rt, bottom: r.bottom - rt, keep, tag }); };
    for (const el of root.children) {
      if (el.tagName === 'TABLE') { if (el.tHead) add(el.tHead, true, 'thead'); [...el.tBodies].forEach(tb => [...tb.rows].forEach(r => add(r, false, 'row'))); }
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
async function janaPdf(btn, judul, sub, body, nama, kaki, a) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = 718, H = a.isu.length ? 1000 : 1030, MM = 190 / W;
  try {
    await sediaPdf();
    const amaran = a.isu.length ? `<div style="border:1px solid #bd7c16;background:#fff4d8;color:#68420c;padding:9px;margin:0 0 10px;font-size:11px"><b>PERHATIAN: Status mungkin belum terkini.</b><br>${a.isu.map(esc).join('<br>')}<br>Sahkan status di Google Classroom sebelum membuat tindakan lanjut.</div>` : '';
    root.innerHTML = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>${esc(judul)}</h1><p class="sb">${sub}</p></div></div>` + amaran + body;
    root.classList.add('on');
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
    const pdf = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    for (let i = 0; i < pages.length; i++) {
      const p = pages[i], h = Math.max(1, Math.ceil(p.y1 - p.y0));
      const cv = await window.html2canvas(root, { scale: 2, backgroundColor: '#ffffff', width: W, height: h, x: 0, y: p.y0, windowWidth: W, scrollX: 0, scrollY: 0, useCORS: true, logging: false });
      if (i > 0) pdf.addPage('a4');
      const wm = 190, hm = h * MM;
      pdf.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 10, 10, wm, hm, undefined, 'FAST');
      pdf.setFontSize(8);
      if (a.isu.length) { pdf.setTextColor(138, 90, 0); pdf.text('PERHATIAN: Status mungkin belum terkini. Sahkan di Classroom.', 10, 282); pdf.text('Kemas kini Classroom: ' + a.masa, 10, 286); }
      pdf.setTextColor(110);
      pdf.text(SEKOLAH + '  |  ' + kaki, 10, 290);
      pdf.text('Muka surat ' + (i + 1) + ' / ' + pages.length, 200, 290, { align: 'right' });
    }
    const fail = nama.replace(/[^\w\-]+/g, '_') + '.pdf';
    pdf.save(fail);
    toast('PDF dimuat turun: ' + fail);
  } catch (e) { toast('PDF gagal dijana: ' + (e && e.message ? e.message : e), 'no'); }
  finally { root.classList.remove('on'); root.innerHTML = ''; pdfSibuk = false; sibuk(btn, false); }
}
function pdfSemakan(btn) {
  const d = S.sem, t = d.tugasan.find(x => x.id === d.pilih); if (!t) return;
  const k = t.kira, nm = namaKursus(d), a = statusData(d);
  const sub = `${esc(SEKOLAH)} &middot; ${esc(nm)} &middot; tarikh akhir ${esc(masaLabel(t.tarikhAkhir) || '-')} &middot; kemas kini Classroom ${esc(a.masa)} &middot; status portal ${esc(a.salinan)}`;
  let body = `<h2>Ringkasan</h2><table><thead><tr><th>Guru</th><th>Tepat masa</th><th>Lewat</th><th>Belum, lepas tarikh</th><th>Belum, dalam tempoh</th><th>Disemak</th></tr></thead><tbody><tr><td>${d.baris.length}</td><td>${k.H}</td><td>${k.L}</td><td>${k.B}</td><td>${k.T}</td><td>${k.disemak}</td></tr></tbody></table>`;
  body += `<h2>Senarai guru</h2><table><thead><tr><th>Guru</th><th>Status</th><th>Dihantar</th><th>Disemak</th></tr></thead><tbody>${d.baris.map(b => `<tr><td>${esc(b.nama)}</td><td class="${b.k}">${esc(LBL[b.k])}</td><td>${esc(masaLabel(b.masaHantar)) || '-'}</td><td>${b.disemak ? 'Ya' : '-'}</td></tr>`).join('')}</tbody></table>`;
  const tj = t.jenis === 'rph' ? tajukPendek(t) + (t.mula ? ' (' + julat(t.mula, t.akhir) + ')' : '') : t.tajuk;
  janaPdf(btn, 'Semakan RPH: ' + tj, sub, body, 'Semakan_RPH_' + nm + '_' + tajukPendek(t), 'Semakan RPH ' + tajukPendek(t), a);
}
function pdfRekod(btn) {
  const d = S.rek, nm = namaKursus(d), hari = d.kini.slice(0, 10), a = statusData(d);
  const lepas = d.minggu.filter(w => !(w.mula && w.mula > hari)).length;
  const sub = `${esc(SEKOLAH)} &middot; ${esc(nm)} &middot; ${lepas} daripada ${d.minggu.length} minggu setakat ini &middot; kemas kini Classroom ${esc(a.masa)} &middot; status portal ${esc(a.salinan)}`;
  const body = `<h2>Ringkasan setiap guru</h2><table><thead><tr><th>Guru</th><th>Tepat masa</th><th>Lewat</th><th>Belum, lepas tarikh</th><th>% tepat</th></tr></thead><tbody>${d.baris.map(b => { const c = kiraRekod(b); return `<tr><td>${esc(b.nama)}</td><td>${c.H}</td><td>${c.L}</td><td class="${c.B ? 'B' : ''}">${c.B}</td><td>${c.pct == null ? '-' : c.pct + '%'}</td></tr>`; }).join('')}</tbody></table>`;
  janaPdf(btn, 'Rekod hantaran RPH: ' + nm, sub, body, 'Rekod_RPH_' + nm, 'Rekod hantaran RPH ' + nm, a);
}

/* ---------- klik dan pilihan ---------- */
function tukarKursus(kursus) {
  ++versiSaya; ++versiSem; ++versiRek; tungguSaya = null;
  S.kursus = kursus; S.semTug = ''; S.tapis = ''; S.sem = null; S.rek = null;
  if (S.tab === 'saya') muatSaya();
  else lukis();
}
document.addEventListener('click', async e => {
  const tp = e.target.closest('[data-tapis]');
  if (tp) { S.tapis = tp.dataset.tapis; $('#view').innerHTML = htmlSemakan(); return; }
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  if (x === 'ulang' || x === 'muatStatus') {
    if (S.tab === 'saya') muatSaya();
    else if (S.tab === 'semakan') lukisSemakan(true, true);
    else if (S.tab === 'rekod') lukisRekod(true, true);
  }
  else if (x === 'buka2027' || x === 'kekal2026') {
    // Semak semula pilihan dan senarai kursus pada masa butang ditekan.
    const c = S.tab === 'saya' && S.mula && S.mula.kursus === S.kursus ? cadangKursus(S.mula) : null;
    if (!c) return;
    if (x === 'kekal2026') {
      abaikanPeralihan.add(c.kunci);
      const banner = b.closest('.kursus-peralihan'); if (banner) banner.remove();
      const pemilih = $('#pKursus'); if (pemilih) pemilih.focus();
    } else {
      if (hariPeralihan() < '2027-01-04') S.akanDatang = true;
      tukarKursus(c.id);
    }
  }
  else if (x === 'keTetapan') pergiTab('tetapan');
  else if (x === 'akanDatang') { S.akanDatang = !S.akanDatang; lukisSaya(); }
  else if (x === 'sambung') simpanTetapan(b, false);
  else if (x === 'putus') simpanTetapan(b, true);
  else if (x === 'pdfSem') pdfSemakan(b);
  else if (x === 'pdfRek') pdfRekod(b);
  else if (x === 'salinBelum') {
    const L = S.sem.baris.filter(r => r.k === 'B' || r.k === 'T').map(r => r.nama);
    if (!L.length) { toast('Semua guru sudah menghantar.'); return; }
    const t = S.sem.tugasan.find(y => y.id === S.sem.pilih);
    const ok = await salin('Belum hantar ' + (t ? (t.jenis === 'rph' ? tajukPendek(t) : t.tajuk) : 'RPH') + ':\n' + L.map((n, i) => (i + 1) + '. ' + n).join('\n'));
    toast(ok ? L.length + ' nama disalin. Tampal di mana-mana.' : 'Tidak dapat menyalin pada peranti ini.', ok ? '' : 'no');
  }
  else if (x === 'segerak') segerak(b);
  else if (x === 'simpanWeb') simpanWeb(b, false);
  else if (x === 'putusWeb') simpanWeb(b, true);
});
document.addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'pKursus') {
    tukarKursus(t.value);
  } else if (t.id === 'pTug') { S.semTug = t.value; S.tapis = ''; lukisSemakan(true); }
});

document.addEventListener('DOMContentLoaded', mula);
})();
