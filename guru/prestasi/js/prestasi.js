/* Portal SMK Lajau: Paparan Pengetua dan Prestasi Bulanan Guru
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Hari ini: ringkasan sekolah hari ini. Prestasi guru: penunjuk bulanan setiap guru daripada rekod portal.
 * Prestasi saya: guru melihat penunjuk sendiri sahaja. Tiada markah keseluruhan dan tiada kedudukan.
 * Ini rekod sokongan, bukan markah PBPPP rasmi (markah rasmi diisi dalam ePrestasi).
 * Semua data dibaca daripada pelayan portal (Prestasi.gs). */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const SEKOLAH = 'SMK LAJAU WP LABUAN';
const LOGO = location.origin + '/portal-smklajau/gambar/logo-sekolah.png';
const H2C_CDN = 'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js';
const JSPDF_CDN = 'https://cdn.jsdelivr.net/npm/jspdf@2.5.1/dist/jspdf.umd.min.js';
const BULAN = ['Januari', 'Februari', 'Mac', 'April', 'Mei', 'Jun', 'Julai', 'Ogos', 'September', 'Oktober', 'November', 'Disember'];
const NOTA_RASMI = 'Penunjuk ini dikira daripada rekod portal sebagai bukti sokongan. Ia bukan markah PBPPP rasmi; markah rasmi diisi dalam ePrestasi.';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

const S = { padan: null, cadang: null, jantina: '', mula: null, tab: '', hari: null, bulan: '', data: null, cari: '', guru: null, guruTempoh: '', saya: null, sayaTempoh: '', tet: null };
window.__prestasi = S;

/* ---------- pelayan ---------- */
function keRuangGuru() { try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../'); }
async function panggil(aksi, data) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'prestasi', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_prestasi' || (j.kod === 'tiada_tindakan' && aksi === 'mula')) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Prestasi Guru. Tampal Prestasi.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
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
function tarikhLabel(d) { if (!d) return ''; const [y, m, dd] = d.split('-').map(Number); return dd + ' ' + BULAN[m - 1].slice(0, 3) + ' ' + y; }
function bulanLabel(b) { const [y, m] = b.split('-').map(Number); return BULAN[m - 1] + ' ' + y; }
function tempohLabel(t) {
  if (/^\d{4}-\d{2}$/.test(t)) return bulanLabel(t);
  if (/^\d{4}-P1$/.test(t)) return 'Januari hingga Jun ' + t.slice(0, 4) + ' (Penilaian Pertama)';
  if (/^\d{4}$/.test(t)) return 'Tahun ' + t + ' (Penilaian Akhir)';
  return t;
}
function tempohFail(t) { return /^\d{4}-P1$/.test(t) ? t.slice(0, 4) + '_Jan-Jun' : t; }
const pct = (a, b) => b ? Math.round(a * 100 / b) : null;
function nada(p) { if (p == null) return ''; const t = S.mula.tetapan; return p >= t.hijau ? 'ok' : (p >= t.kuning ? 'amb' : 'no'); }
function senaraiBulan() {
  const [y, m] = S.mula.hariIni.split('-').map(Number), L = [];
  for (let i = 0; i < 18; i++) { const d = new Date(Date.UTC(y, m - 1 - i, 1)); L.push(d.toISOString().slice(0, 7)); }
  return L;
}
function senaraiTempoh() {
  const y = Number(S.mula.hariIni.slice(0, 4)), L = [];
  [y, y - 1].forEach(t => {
    L.push({ v: String(t), n: 'Tahun ' + t + ' (Penilaian Akhir)' });
    L.push({ v: t + '-P1', n: 'Januari hingga Jun ' + t + ' (Penilaian Pertama)' });
  });
  senaraiBulan().forEach(b => L.push({ v: b, n: bulanLabel(b) }));
  return L;
}
function bulanLalai() {
  const h = S.mula.hariIni, b = h.slice(0, 7);
  // awal bulan (hari 1 hingga 5): tunjuk bulan lepas yang sudah lengkap
  if (Number(h.slice(8, 10)) <= 5) { const [y, m] = b.split('-').map(Number); return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7); }
  return b;
}

/* ---------- penunjuk ---------- */
/* Setiap penunjuk: p = peratus (berwarna ikut sasaran) atau k = bilangan (tanpa warna). */
const IND = [
  { k: 'hadir', n: 'Kehadiran', f: x => { const ad = Math.max(0, x.hari - x.cuti); return { p: pct(x.masuk, ad), t: `${x.masuk}/${ad} hari`, d: [x.cuti ? x.cuti + ' hari tidak hadir (relief)' : '', x.tanpaKeluar ? x.tanpaKeluar + ' hari tanpa clock out' : ''].filter(String).join(', ') }; }, u: '../#hadirguru' },
  { k: 'lewat', n: 'Lewat', src: 'hadir', f: x => ({ k: x.lewat, t: x.lewat ? 'daripada ' + x.masuk + ' hari' : 'tiada', d: '' }), u: '../#hadirguru' },
  { k: 'kk', n: 'Kehadiran kelas', f: x => ({ p: pct(x.rekod, x.waktu), t: `${x.rekod}/${x.waktu} waktu`, d: x.waktu > x.rekod ? (x.waktu - x.rekod) + ' waktu belum direkod' : '' }), u: '../kelas/' },
  { k: 'erph', n: 'e-RPH', f: x => { const j = x.H + x.L + x.B; return { p: pct(x.H + x.L, j), t: `${x.H + x.L}/${j} minggu`, d: [x.L ? x.L + ' lewat' : '', x.B ? x.B + ' belum' : ''].filter(String).join(', ') }; }, u: '../erph/' },
  { k: 'kr', n: 'Pembentukan karakter', f: x => ({ p: pct(x.ya + x.tidak, x.tugas), t: `${x.ya + x.tidak}/${x.tugas} sesi`, d: [x.belum ? x.belum + ' belum diisi' : '', x.lewat ? x.lewat + ' lewat' : '', x.tidak ? x.tidak + ' sesi tidak dijalankan' : ''].filter(String).join(', ') }), u: '../karakter/' },
  { k: 'opr', n: 'OPR aktiviti', f: x => ({ p: pct(x.siap, x.jumlah), t: `${x.siap}/${x.jumlah} OPR`, d: [x.lewat ? x.lewat + ' lewat' : '', x.belum ? x.belum + ' dalam tempoh' : ''].filter(String).join(', ') }), u: '../aktiviti/' },
  { k: 'pp', n: 'Markah peperiksaan', f: x => ({ p: pct(x.lengkap, x.kertas), t: `${x.lengkap}/${x.kertas} kelas lengkap`, d: '' }), u: '../peperiksaan/' },
  { k: 'kc', n: 'Keceriaan kelas', f: x => ({ p: x.n ? Math.round(x.s / x.n) : null, t: 'purata ' + x.n + ' minggu', d: (x.kelas || []).join(', ') }), u: '../keceriaan/' },
  { k: 'relief', n: 'Waktu relief', f: x => ({ k: x.waktu, t: 'dalam ' + x.hari + ' hari', d: '' }), u: '../relief/' },
  { k: 'buku', n: 'Semakan buku', f: x => ({ k: x.n, t: 'semakan direkod', d: '' }), u: '../buku/' }
];
function nilai(o, I) { const x = o[I.src || I.k]; return x ? I.f(x) : null; }
function sel(v, pdf) {
  if (!v) return '<span class="pv">-</span>';
  if (v.p === undefined) return `<span class="pv k">${v.k}</span>${pdf ? '' : ''}`;
  return `<span class="pv ${nada(v.p)}">${v.p == null ? '-' : v.p + '%'}</span><small>${esc(v.t)}</small>`;
}
function legend() {
  const t = S.mula.tetapan;
  return `<div class="legend"><span><i class="ok"></i>${t.hijau}% ke atas</span><span><i class="amb"></i>${t.kuning}% hingga ${t.hijau - 1}%</span><span><i class="no"></i>bawah ${t.kuning}%</span><span>- tiada data bagi penunjuk itu</span></div>`;
}
function amaranTiada(tiada) {
  const N = { relief: 'Relief', hadir: 'Kehadiran guru', kelas: 'Kehadiran kelas', erph: 'e-RPH', karakter: 'Pembentukan karakter', opr: 'Aktiviti dan OPR', buku: 'Semakan buku', peperiksaan: 'Peperiksaan', keceriaan: 'Keceriaan kelas', kantin: 'Kantin' };
  return tiada && tiada.length ? `<div class="msg amb">Data ${esc(tiada.map(k => N[k] || k).join(', '))} tidak dapat dibaca sekarang. Penunjuk itu kosong bagi tempoh ini.</div>` : '';
}

/* ---------- mula ---------- */
async function mula() {
  if (!token) { keRuangGuru(); return; }
  $('#bTema').onclick = () => {
    const gelap = (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';
    const t = gelap ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('smklajau-tema', t); } catch (e) {}
  };
  $$('#tabs [data-tab]').forEach(b => b.onclick = () => pergiTab(b.dataset.tab));
  document.addEventListener('click', klik);
  document.addEventListener('change', tukar);
  document.addEventListener('input', e => { if (e.target.id === 'cari') { S.cari = e.target.value; lukisJadual(); } else if (e.target.classList.contains('wjI')) kiraJumWj(); });
  try {
    S.mula = await panggil('mula');
    $('#hSub').textContent = S.mula.saya.nama || '';
    const m = S.mula;
    $('[data-tab=hari]').hidden = !m.akses;
    $('[data-tab=guru]').hidden = !m.akses;
    $('[data-tab=tetapan]').hidden = !m.pengetua;
    $('#tabs').hidden = false;
    S.bulan = bulanLalai();
    S.sayaTempoh = S.bulan;
    const h = (location.hash || '').slice(1);
    pergiTab(['hari', 'guru', 'saya', 'tetapan'].indexOf(h) >= 0 && !$(`[data-tab=${h}]`).hidden ? h : (m.akses ? 'hari' : 'saya'));
  } catch (e) {
    if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return;
    $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" onclick="location.reload()">Cuba lagi</button>`;
  }
}
function pergiTab(t) {
  S.tab = t; S.guru = t === 'guru' ? S.guru : null;
  $$('#tabs [data-tab]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.tab === t)));
  try { history.replaceState(null, '', '#' + t); } catch (e) {}
  if (t === 'hari') muatHari();
  else if (t === 'guru') { S.guru = null; muatBulan(); }
  else if (t === 'saya') muatSaya();
  else if (t === 'tetapan') lukisTetapan();
}
const muatan = teks => { $('#view').innerHTML = `<div class="muat"><span class="spin"></span>${esc(teks)}</div>`; };
const ralat = e => { if (e.kod === 'perlu_masuk' || e.kod === 'tidak_aktif') return; $('#view').innerHTML = `<div class="msg no">${esc(e.message)}</div><button class="btn" type="button" data-x="cubaLagi">Cuba lagi</button>`; };

/* ---------- Hari ini ---------- */
async function muatHari(segar) {
  if (!S.hari || segar) muatan('Memuatkan ringkasan hari ini...');
  else lukisHari();
  try { S.hari = (await panggil('hariIni')).hari; if (S.tab === 'hari') lukisHari(); }
  catch (e) { if (S.tab === 'hari') ralat(e); }
}
function kadIk(tajuk, nilaiTeks, kelas, butiran, pautan) {
  return `<div class="ik ${kelas || ''}"><span class="t">${esc(tajuk)}</span><span class="v">${nilaiTeks}</span>${butiran || ''}${pautan ? `<a href="${pautan}">Buka</a>` : ''}</div>`;
}
function lukisHari() {
  const H = S.hari; if (!H) return;
  let h = `<h2>Hari ini</h2><p class="sub">${esc(tarikhLabel(H.hariIni))}. Ringkasan daripada modul portal; tekan Buka untuk butiran.</p>`;
  h += `<div class="alat"><span class="sp"></span><button class="btn" type="button" data-x="segarHari">Muat semula</button></div>`;
  h += amaranTiada(H.tiada);
  const k = [];
  if (H.hadir) {
    const x = H.hadir, p = pct(x.masuk, x.guru);
    const lw = x.lewat.length ? `<details><summary>${x.lewat.length} lewat (selepas ${esc(x.had)})</summary><ul>${x.lewat.map(l => `<li>${esc(l.n)} ${esc(l.masa)}</li>`).join('')}</ul></details>` : '<span class="d">Tiada yang lewat</span>';
    const bl = x.belum.length ? `<details><summary>${x.belum.length} belum clock in</summary><ul>${x.belum.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>` : '';
    k.push(kadIk('Kehadiran guru', `${x.masuk}/${x.guru}`, nada(p), `<span class="d">sudah clock in</span>${lw}${bl}`, '../#hadirguru'));
  }
  if (H.relief) {
    const x = H.relief;
    k.push(x.terbit ? kadIk('Relief', String(x.tidakHadir), '', `<span class="d">guru tidak hadir, ${x.waktu} waktu relief</span>${x.nama.length ? `<details><summary>Nama</summary><ul>${x.nama.map(n => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}`, '../relief/')
      : kadIk('Relief', '-', '', '<span class="d">Jadual relief hari ini belum diterbitkan</span>', '../relief/'));
  }
  if (H.kelas) {
    const x = H.kelas, T = 'Kehadiran kelas', U = '../kelas/';
    if (x.jadual === false) k.push(kadIk(T, '-', '', '<span class="d">Jadual aSc belum dimuat naik dalam modul Relief</span>', U));
    else if (!x.hariIni) k.push(kadIk(T, '-', '', '<span class="d">Bukan hari persekolahan</span>', U));
    else if (!x.jum) k.push(kadIk(T, '-', '', '<span class="d">Belum ada waktu yang tamat setakat ini</span>', U));
    else {
      const n = x.belum.length + x.lebih;
      const bl = n ? `<details><summary>${n} waktu belum direkod</summary><ul>${x.belum.map(b => `<li>Waktu ${b.n} ${esc(b.k)}: ${esc(b.g)}</li>`).join('')}${x.lebih ? `<li>dan ${x.lebih} lagi</li>` : ''}</ul></details>` : '<span class="d">Semua waktu sudah direkod</span>';
      const cuti = x.bilKelas < 3 ? '. Kurang 3 kelas direkod setakat ini; jika hari ini cuti atau ada program, abaikan' : '';
      k.push(kadIk(T, `${x.ada}/${x.jum}`, nada(pct(x.ada, x.jum)), `<span class="d">waktu yang sudah tamat ada rekod${cuti}</span>${bl}`, U));
    }
  }
  if (H.erph) {
    const x = H.erph;
    if (x.ada) { const j = x.kira.H + x.kira.L + x.kira.B + x.kira.T, s = x.kira.H + x.kira.L; k.push(kadIk('e-RPH minggu ini', `${s}/${j}`, '', `<span class="d">sudah dihantar${x.kira.L ? ', ' + x.kira.L + ' lewat' : ''}${x.tarikhAkhir ? '. Tarikh akhir ' + esc(tarikhLabel(String(x.tarikhAkhir).slice(0, 10))) : ''}</span>`, '../erph/')); }
    else k.push(kadIk('e-RPH minggu ini', '-', '', '<span class="d">Tiada tugasan RPH minggu ini</span>', '../erph/'));
  }
  if (H.karakter) {
    const x = H.karakter;
    k.push(x.hariIni ? kadIk('Pembentukan karakter', `${x.isi}/${x.kelas}`, nada(pct(x.isi, x.kelas)), '<span class="d">kelas sudah diisi hari ini</span>', '../karakter/')
      : kadIk('Pembentukan karakter', '-', '', '<span class="d">Tiada sesi pagi hari ini</span>', '../karakter/'));
  }
  if (H.opr) { const x = H.opr; k.push(kadIk('OPR aktiviti', String(x.lewat), x.lewat ? 'no' : 'ok', `<span class="d">OPR lewat, ${x.belum} dalam tempoh, ${x.semak} menunggu semakan</span>`, '../aktiviti/')); }
  if (H.kantin) { const x = H.kantin; k.push(kadIk('Susulan kantin', String(x.buka), x.lewat ? 'no' : '', `<span class="d">belum selesai${x.lewat ? ', ' + x.lewat + ' lepas tarikh akhir' : ''}</span>`, '../kantin/')); }
  if (H.peperiksaan && H.peperiksaan.length) {
    H.peperiksaan.forEach(p => k.push(kadIk(p.nama, p.pct == null ? '-' : p.pct + '%', nada(p.pct), `<span class="d">markah diisi${p.tutup ? ', tutup ' + esc(tarikhLabel(p.tutup)) : ''}</span>`, '../peperiksaan/')));
  }
  h += k.length ? `<div class="ig masuk">${k.join('')}</div>` : '<div class="kosong">Tiada modul yang boleh dibaca.</div>';
  $('#view').innerHTML = h;
}

/* ---------- Prestasi guru (bulanan) ---------- */
async function muatBulan(segar) {
  muatan('Mengira prestasi ' + tempohLabel(S.bulan) + '...');
  try {
    const j = await panggil('bulan', { tempoh: S.bulan, bulan: S.bulan, segar: !!segar });
    S.data = j; if (S.tab === 'guru' && !S.guru) lukisBulan();
  } catch (e) { if (S.tab === 'guru') ralat(e); }
}
function lajur() { return IND; }
/* ---------- skor keseluruhan ---------- */
const JANTINA = { '': 'Semua guru', L: 'Guru lelaki', P: 'Guru perempuan' };
const UNIT_SKOR = { hadir: 'hari hadir', tepat: 'hari tepat masa', kk: 'waktu', erph: 'minggu', kr: 'sesi', opr: 'OPR', pp: 'kelas lengkap' };
function namaSkor(k) { return (S.mula.skorNama || {})[k] || k; }
/* Kedudukan dalam senarai (ikut penapis jantina): skor sama berkongsi kedudukan, hanya guru yang cukup data, Pengetua tidak disenaraikan. */
function kiraKedudukan(L) {
  const A = L.filter(b => !b.pg && b.skor && b.skor.layak).sort((x, y) => y.skor.s - x.skor.s), r = {};
  A.forEach((b, i) => { r[b.e] = i && b.skor.s === A[i - 1].skor.s ? r[A[i - 1].e] : i + 1; });
  return { r, dari: A.length };
}
function barisTapis() {
  const D = S.data, L = D.baris.filter(b => !S.jantina || b.j === S.jantina), K = kiraKedudukan(L);
  const kunci = b => K.r[b.e] || (b.skor ? 100000 - b.skor.s : 200000);
  return { L: L.slice().sort((x, y) => kunci(x) - kunci(y) || x.n.localeCompare(y.n)), K };
}
function selSkor(b, pdf) {
  if (!b.skor) return '<span class="pv">-</span>';
  const x = b.skor, kurang = !x.layak;
  return `<span class="pv ${nada(x.s)}">${x.s}</span><small>${kurang ? `Data belum cukup: ${x.liputan}% daripada ${S.mula.skorHad || 50}% wajaran` : `data sendiri ${x.liputan}%`}</small>`;
}
function selKedudukan(b, K) {
  if (K.r[b.e]) return `<span class="kd">${K.r[b.e]}</span>`;
  return `<span class="pv">-</span><small>${b.pg ? 'Pengetua' : (b.skor ? 'Data belum cukup' : 'Tiada data')}</small>`;
}
function htmlCara(info, pdf) {
  const had = (info && info.had) || S.mula.skorHad || 50, K = (info && info.K) || S.mula.skorK || 3;
  let h = `<ol class="cara-l">
    <li>Setiap penunjuk ada <b>wajaran</b> (jumlah 100) yang ditetapkan oleh Pengetua dalam Tetapan. Waktu relief dan Semakan buku ialah beban tugas, jadi tidak diberi skor.</li>
    <li>Peratus setiap penunjuk <b>dilaraskan</b> supaya rekod yang sedikit tidak terus menjadi 100%: (dibuat + ${K} &times; purata sekolah) &divide; (jumlah + ${K}). Contoh: 1 daripada 1 dengan purata sekolah 80% menjadi (1 + 2.4) &divide; 4 = 85%. Lebih banyak rekod, lebih hampir dengan peratus sebenar.</li>
    <li>Penunjuk yang <b>tiada rekod bagi guru itu</b> diberi purata sekolah, jadi ia tidak menaikkan atau menurunkan skor guru itu.</li>
    <li>Penunjuk yang <b>tiada data langsung di sekolah</b> dalam tempoh ini tidak dikira, dan wajarannya diagih kepada penunjuk lain.</li>
    <li><b>Skor</b> = jumlah (wajaran &times; peratus dilaraskan) &divide; jumlah wajaran yang dikira. <b>Kedudukan</b> hanya diberi kepada guru yang rekod sendiri meliputi sekurang-kurangnya ${had}% wajaran. Skor sama berkongsi kedudukan, dan Pengetua tidak disenaraikan.</li></ol>`;
  if (info && info.wajaran) {
    const keys = Object.keys(S.mula.skorNama || info.wajaran);
    h += `<table class="pr kecil"><thead><tr><th>Penunjuk</th><th class="c">Wajaran</th><th class="c">Purata sekolah</th></tr></thead><tbody>${keys.map(k => {
      const aktif = info.aktif.indexOf(k) >= 0;
      return `<tr><td class="nm">${esc(namaSkor(k))}</td><td class="c">${info.wajaran[k] || 0}</td><td class="c">${aktif ? info.purata[k] + '%' : (info.wajaran[k] ? 'Tiada data, tidak dikira' : 'Wajaran 0, tidak dikira')}</td></tr>`;
    }).join('')}</tbody></table><p class="sb-n">Jumlah wajaran yang dikira dalam tempoh ini: ${info.W}.</p>`;
  }
  h += `<p class="sb-n">${esc(NOTA_RASMI.replace('Penunjuk ini', 'Skor dan kedudukan ini'))}</p>`;
  return pdf ? h : `<details class="cara"><summary>Cara skor dikira</summary><div class="cara-in">${h}</div></details>`;
}
function rekodSkor(p) {
  if (p.a == null) return 'Tiada rekod (purata sekolah)';
  if (p.k === 'kc') return `purata ${Math.round(p.a * 100 / p.n)}%, ${p.n} minggu`;
  return `${p.a}/${p.n} ${UNIT_SKOR[p.k] || ''}`;
}
function htmlPecahan(x, W) {
  const tr = x.pecahan.map(p => `<tr><td class="nm">${esc(namaSkor(p.k))}</td><td>${esc(rekodSkor(p))}</td><td class="c">${p.nilai}%</td><td class="c">${p.w}</td><td class="c">${p.mata.toFixed(1)}</td></tr>`).join('');
  return `<table class="pr kecil"><thead><tr><th>Penunjuk</th><th>Rekod</th><th class="c">Dilaraskan</th><th class="c">Wajaran</th><th class="c">Mata</th></tr></thead><tbody>${tr}<tr class="jum"><td class="nm">Skor</td><td></td><td></td><td class="c">${W}</td><td class="c">${x.s}</td></tr></tbody></table>`;
}
function htmlSkor(B, guru) {
  const x = B.skor, info = B.skorInfo;
  if (!x) return `<div class="kad"><h3>Skor keseluruhan</h3><p class="sub" style="margin:0">Skor belum dapat dikira kerana tiada data berwajaran dalam tempoh ini.</p>${htmlCara(info)}</div>`;
  let h = `<div class="kad skor"><h3>Skor keseluruhan</h3><div class="skor-h"><span class="pv besar ${nada(x.s)}">${x.s}</span><div>`;
  if (guru && x.kedudukan) {
    const k = x.kedudukan, jt = k.jantina;
    h += x.layak && k.semua.r ? `<b>Kedudukan ${k.semua.r} daripada ${k.semua.dari} guru</b>${jt && jt.r ? `<span>Kedudukan ${jt.r} daripada ${jt.dari} ${jt.j === 'L' ? 'guru lelaki' : 'guru perempuan'}</span>` : ''}` : '<b>Tiada kedudukan</b>';
  }
  h += `<span>Rekod sendiri meliputi ${x.liputan}% wajaran yang dikira.</span></div></div>`;
  if (!x.layak) h += `<div class="msg amb">Data belum cukup untuk ${guru ? 'diberi kedudukan' : 'skor yang tepat'}: rekod sendiri meliputi ${x.liputan}% wajaran, perlu sekurang-kurangnya ${info.had}%. Penunjuk tanpa rekod diberi purata sekolah.</div>`;
  h += `<h4 class="pd-h">Pecahan skor</h4><div class="tbw">${htmlPecahan(x, info.W)}</div>`;
  return h + htmlCara(info) + '</div>';
}
function htmlJadual(pdf) {
  const D = S.data, q = S.cari.trim().toLowerCase(), T = barisTapis(), K = T.K;
  const L = T.L.filter(b => pdf || !q || b.n.toLowerCase().includes(q));
  const th = `<tr><th class="c">Kedudukan</th><th>Nama guru</th><th class="c">Skor</th>${lajur().map(I => `<th class="c">${esc(I.n)}</th>`).join('')}</tr>`;
  const tr = L.map((b, i) => `<tr><td class="c">${selKedudukan(b, K)}</td><td class="nm">${pdf ? esc(b.n) : `<button class="pautan" type="button" data-x="bukaGuru" data-e="${esc(b.e)}">${esc(b.n)}</button>${b.catatan ? '<span class="ada-cat" title="Ada catatan pengetua"></span>' : ''}`}${b.jawatan ? `<small>${esc(b.jawatan)}</small>` : ''}</td><td class="c">${selSkor(b, pdf)}</td>${lajur().map(I => `<td class="c">${sel(nilai(b, I), pdf)}</td>`).join('')}</tr>`).join('');
  return `<table class="pr"><thead>${th}</thead><tbody>${tr || `<tr><td colspan="${lajur().length + 3}">Tiada guru sepadan.</td></tr>`}</tbody></table>`;
}
function lukisJadual() { const w = $('#jadualW'); if (w && S.data) w.innerHTML = htmlJadual(false); }
function lukisBulan() {
  const D = S.data, M = D.bulan;
  let h = `<h2>Prestasi guru: ${esc(tempohLabel(M.tempoh || M.bulan))}</h2>`;
  h += `<p class="sub">${M.akhir >= M.dari ? `Rekod ${esc(tarikhLabel(M.dari))} hingga ${esc(tarikhLabel(M.akhir))}, ${M.hariSekolah} hari sekolah. Hari ini tidak dikira; lihat tab Hari ini.` : 'Tempoh ini belum bermula.'}</p>`;
  h += `<div class="nota-rasmi">${esc(NOTA_RASMI)} Senarai disusun ikut kedudukan skor keseluruhan. Tekan nama guru untuk pecahan skor, catatan dan PDF Penilaian Pertama atau Akhir.</div>`;
  const tanpaJ = D.baris.filter(b => !b.j && !b.pg).length;
  h += `<div class="alat">${htmlTempohPilih('pBulan', S.bulan)}<select id="pJantina" aria-label="Tapis jantina">${Object.keys(JANTINA).map(k => `<option value="${k}"${k === S.jantina ? ' selected' : ''}>${JANTINA[k]}</option>`).join('')}</select><input id="cari" type="search" placeholder="Cari nama guru" value="${esc(S.cari)}"><span class="sp"></span>`;
  h += `<span class="aksi"><button class="btn" type="button" data-x="segarBulan">Muat semula</button><details class="lagi"><summary class="btn">Muat turun</summary><div class="menu"><button type="button" data-x="pdfBulan">PDF semua guru</button><button type="button" data-x="csvBulan">CSV (Excel)</button></div></details></span></div>`;
  h += amaranTiada(M.tiada) + legend();
  if (S.jantina && tanpaJ) h += `<div class="msg amb">${tanpaJ} guru tiada jantina dalam profil, jadi tidak tersenarai dalam tapisan ini. Jantina diisi semasa guru mendaftar dalam Ruang Guru.</div>`;
  h += htmlCara(D.skorInfo);
  h += `<div class="tbw masuk" id="jadualW">${htmlJadual(false)}</div>`;
  $('#view').innerHTML = h;
}

/* ---------- butiran guru dan prestasi saya ---------- */
async function bukaGuru(email, tempoh) {
  S.guru = { email, data: null }; S.guruTempoh = tempoh || S.guruTempoh || S.bulan;
  muatan('Memuatkan prestasi guru...');
  try {
    const j = await panggil('guru', { email, tempoh: S.guruTempoh });
    if (!S.guru || S.guru.email !== email) return;
    S.guru.data = j; lukisGuru();
  } catch (e) { if (S.tab === 'guru') ralat(e); }
}
function htmlKadPenunjuk(B) {
  return '<div class="ig masuk">' + IND.map(I => {
    const v = nilai(B.jumlah, I);
    if (!v) return kadIk(I.n, '-', '', '<span class="d">Tiada data bagi tempoh ini</span>', '');
    const nilaiT = v.p === undefined ? String(v.k) : (v.p == null ? '-' : v.p + '%');
    return kadIk(I.n, nilaiT, v.p === undefined ? '' : nada(v.p), `<span class="d">${esc(v.t)}${v.d ? '. ' + esc(v.d) : ''}</span>`, '');
  }).join('') + '</div>';
}
function htmlIkutBulan(B, pdf) {
  if (B.ikutBulan.length < 2) return '';
  const th = `<tr><th>Bulan</th>${IND.map(I => `<th class="c">${esc(I.n)}</th>`).join('')}</tr>`;
  const tr = B.ikutBulan.map(m => `<tr><td class="nm">${esc(bulanLabel(m.bulan))}${m.hariSekolah ? `<small>${m.hariSekolah} hari sekolah</small>` : ''}</td>${IND.map(I => `<td class="c">${sel(nilai(m, I), pdf)}</td>`).join('')}</tr>`).join('');
  return `<table class="pr"><thead>${th}</thead><tbody>${tr}</tbody></table>`;
}
const KK_PAPAR = 60;
function kkBelum(B) { const x = B.jumlah && B.jumlah.kk; return x && x.tiada && x.tiada.length ? x : null; }
function htmlKkBaris(x) {
  const L = x.tiada.slice().sort().slice(0, KK_PAPAR), lagi = x.tiada.length - L.length + (x.lebih || 0);
  return L.map(s => { const [t, k, n] = s.split('|'); return `<li>${esc(tarikhLabel(t))}, waktu ${esc(n)}, ${esc(k)}</li>`; }).join('') + (lagi ? `<li>dan ${lagi} lagi</li>` : '');
}
function htmlKkBelum(B, saya) {
  const x = kkBelum(B); if (!x) return '';
  const sub = saya ? 'Waktu mengajar dalam jadual anda yang tiada rekod pada hari PdPc. Jika waktu itu tiada PdPc (program atau peperiksaan), abaikan. Rekod yang tertinggal boleh diisi dalam Kehadiran Kelas.'
    : 'Waktu mengajar dalam jadual yang tiada rekod pada hari PdPc. Jika waktu itu tiada PdPc (program atau peperiksaan), tiada tindakan perlu.';
  return `<div class="kad"><h3>Waktu belum direkod (Kehadiran Kelas)</h3><p class="sub">${sub}</p><ul class="kk-l">${htmlKkBaris(x)}</ul></div>`;
}
function htmlTempohPilih(id, nilaiKini) {
  return `<select id="${id}">${senaraiTempoh().map(t => `<option value="${t.v}"${t.v === nilaiKini ? ' selected' : ''}>${esc(t.n)}</option>`).join('')}</select>`;
}
function julatTeks(B) {
  const j = B.julat, akhir = j.akhir > S.mula.hariIni ? S.mula.hariIni : j.akhir;
  return `${tarikhLabel(j.dari)} hingga ${tarikhLabel(akhir)}`;
}
function lukisGuru() {
  const G = S.guru.data, B = G.butiran;
  let h = `<div class="alat"><button class="btn" type="button" data-x="balikSenarai">&lsaquo; Semua guru</button><span class="sp"></span></div>`;
  h += `<h2>${esc(B.guru.n)}</h2><p class="sub">${B.guru.jawatan ? esc(B.guru.jawatan) + ' · ' : ''}${esc(tempohLabel(B.julat.tempoh))} · ${esc(julatTeks(B))}</p>`;
  h += `<div class="alat">${htmlTempohPilih('gTempoh', S.guruTempoh)}<span class="sp"></span><button class="btn" type="button" data-x="segarGuru">Muat semula</button><button class="btn emas" type="button" data-x="pdfGuru">Muat turun PDF</button></div>`;
  h += `<div class="nota-rasmi">${esc(NOTA_RASMI)}</div>`;
  h += amaranTiada([...new Set(B.ikutBulan.flatMap(m => m.tiada || []))]) + legend();
  h += htmlSkor(B, true);
  h += htmlKadPenunjuk(B);
  const ib = htmlIkutBulan(B, false);
  if (ib) h += `<div class="kad"><h3>Ikut bulan</h3><div class="tbw">${ib}</div></div>`;
  h += htmlKkBelum(B, false);
  h += htmlCatatan(B);
  $('#view').innerHTML = h;
}
function htmlCatatan(B) {
  const bulan = B.julat.jenis === 'bulan' ? B.julat.tempoh : '';
  const ada = (B.catatan || []).find(c => c.bulan === bulan);
  let h = `<div class="kad cat"><h3>Catatan pengetua</h3><p class="sub" style="margin-bottom:10px">Catatan hanya dilihat oleh Pengetua dan guru yang diberi akses. Guru tidak melihatnya dalam Prestasi saya.</p>`;
  const lain = (B.catatan || []).filter(c => c.bulan !== bulan);
  h += lain.map(c => `<div class="lama"><small>${esc(bulanLabel(c.bulan))} · ${esc(c.oleh)}</small>${esc(c.teks)}</div>`).join('');
  if (bulan) {
    h += `<label class="f" for="catTeks">Catatan ${esc(bulanLabel(bulan))}</label><textarea id="catTeks" maxlength="1000" placeholder="Contoh: Kehadiran baik. Bincang e-RPH yang lewat semasa pertemuan bulanan.">${esc(ada ? ada.teks : '')}</textarea>`;
    h += `<div class="alat" style="margin-top:10px"><button class="btn b" type="button" data-x="simpanCat">Simpan catatan</button>${ada ? `<span class="simpan-st">Kali terakhir oleh ${esc(ada.oleh)}</span>` : ''}</div>`;
  } else if (!lain.length) h += '<p class="sub">Tiada catatan dalam tempoh ini. Pilih satu bulan untuk menulis catatan.</p>';
  return h + '</div>';
}
async function muatSaya() {
  muatan('Memuatkan prestasi anda...');
  try {
    S.saya = await panggil('saya', { tempoh: S.sayaTempoh });
    if (S.tab === 'saya') lukisSaya();
  } catch (e) { if (S.tab === 'saya') ralat(e); }
}
function lukisSaya() {
  const B = S.saya.butiran;
  if (!B) { $('#view').innerHTML = '<h2>Prestasi saya</h2><div class="kosong">Akaun ini tiada rekod guru (contohnya akaun super admin).</div>'; return; }
  let h = `<h2>Prestasi saya</h2><p class="sub">${esc(tempohLabel(B.julat.tempoh))} · ${esc(julatTeks(B))}. Hanya anda dan pentadbir melihat rekod ini.</p>`;
  h += `<div class="alat">${htmlTempohPilih('sTempoh', S.sayaTempoh)}<span class="sp"></span><button class="btn" type="button" data-x="segarSaya">Muat semula</button><button class="btn emas" type="button" data-x="pdfSaya">Muat turun PDF</button></div>`;
  h += `<div class="nota-rasmi">${esc(NOTA_RASMI)} Jika ada rekod yang salah, rujuk modul berkaitan atau PK Pentadbiran.</div>`;
  h += amaranTiada([...new Set(B.ikutBulan.flatMap(m => m.tiada || []))]) + legend();
  h += htmlSkor(B, false);
  h += htmlKadPenunjuk(B);
  const ib = htmlIkutBulan(B, false);
  if (ib) h += `<div class="kad"><h3>Ikut bulan</h3><div class="tbw">${ib}</div></div>`;
  h += htmlKkBelum(B, true);
  h += `<div class="kad"><h3>Pautan ke modul</h3><p class="sub" style="margin:0">${IND.map(I => `<a href="${I.u}">${esc(I.n)}</a>`).join(' · ')}</p></div>`;
  $('#view').innerHTML = h;
}

/* ---------- Tetapan ---------- */
function lukisTetapan() {
  const m = S.mula, t = m.tetapan, akses = new Set(t.akses || []);
  let h = `<h2>Tetapan Prestasi</h2><p class="sub">Hanya Pengetua dan super admin boleh menukar tetapan ini.</p>`;
  h += `<div class="kad"><h3>Had warna</h3><p class="sub">Peratus penunjuk diwarnakan hijau, kuning atau merah mengikut had ini. Ia sasaran sekolah, bukan markah.</p>
    <div class="had"><div><label class="f" for="tHijau">Hijau jika sekurang-kurangnya (%)</label><input id="tHijau" type="number" min="1" max="100" value="${t.hijau}"></div>
    <div><label class="f" for="tKuning">Kuning jika sekurang-kurangnya (%)</label><input id="tKuning" type="number" min="1" max="100" value="${t.kuning}"></div></div></div>`;
  const wj = t.wajaran || {}, kunciW = Object.keys(m.skorNama || wj);
  if (!t.wajaran) h += `<div class="kad"><h3>Wajaran skor keseluruhan</h3><div class="msg amb" style="margin:0">Pelayan portal belum dikemas kini untuk skor keseluruhan. Minta super admin deploy Prestasi.gs terkini.</div></div>`;
  else h += `<div class="kad"><h3>Wajaran skor keseluruhan</h3><p class="sub">Wajaran menentukan berapa banyak setiap penunjuk menyumbang kepada skor keseluruhan guru. Jumlah mesti 100. Letak 0 untuk tidak mengira sesuatu penunjuk.</p>
    <p class="sub">Cadangan sistem dikira daripada 3 bulan terkini yang sudah tamat dan ada data sekurang-kurangnya 10 guru. Penunjuk yang direkod oleh lebih ramai guru, dan yang lebih membezakan prestasi antara guru, diberi wajaran lebih. Cadangan tidak digunakan sehingga anda tekan Guna cadangan dan Simpan tetapan.</p>
    <div class="tbw"><table class="pr kecil wj"><thead><tr><th>Penunjuk</th><th class="c">Wajaran</th><th class="c">Cadangan</th><th>Sebab cadangan</th></tr></thead><tbody>${kunciW.map(k => `<tr><td class="nm">${esc(namaSkor(k))}</td><td class="c"><input class="wjI" data-k="${k}" type="number" min="0" max="100" step="5" value="${wj[k] ?? 0}" aria-label="Wajaran ${esc(namaSkor(k))}"></td><td class="c wjC" data-k="${k}">...</td><td class="wjS" data-k="${k}"></td></tr>`).join('')}
    <tr class="jum"><td class="nm">Jumlah</td><td class="c" id="wjJum"></td><td class="c" id="wjCJum"></td><td></td></tr></tbody></table></div>
    <div id="wjNota" class="sub" style="margin:10px 0"></div><div class="alat" style="margin:0"><button class="btn" type="button" data-x="gunaCadang" id="bCadang" disabled>Guna cadangan</button><button class="btn" type="button" data-x="wjLalai">Nilai asal</button></div>${htmlCara(null)}</div>`;
  h += `<div class="kad"><h3>Akses melihat prestasi semua guru</h3><p class="sub">Pengetua dan super admin sentiasa ada akses. Tandakan guru lain (contohnya PK Pentadbiran) yang boleh melihat tab Hari ini dan Prestasi guru, serta menulis catatan.</p>
    <div class="akses-l">${(m.guruSemua || []).map(g => `<label><input type="checkbox" class="aksesCb" value="${esc(g.e)}"${akses.has(g.e) ? ' checked' : ''}>${esc(g.n)}</label>`).join('')}</div></div>`;
  h += `<div class="kad"><h3>Padanan Kehadiran Kelas dengan jadual aSc</h3><p class="sub">Penunjuk Kehadiran kelas membandingkan waktu mengajar dalam jadual aSc (modul Relief) dengan rekod Kehadiran Kelas. Waktu dipadankan ikut masa mula dan kelas ikut nama. Pilih sendiri jika padanan Auto salah atau tiada.</p><div id="padanW"><div class="muat"><span class="spin"></span>Memuatkan padanan...</div></div></div>`;
  const lepas = senaraiBulan().filter(b => b < S.mula.hariIni.slice(0, 7));
  h += `<div class="kad"><h3>Kira semula kehadiran kelas</h3><p class="sub">Bulan yang sudah tamat disimpan kali pertama dikira supaya tidak berubah apabila jadual ditukar atau rekod tahun lepas diarkibkan. Kira semula jika padanan di atas dibetulkan selepas bulan itu tamat.</p>
    <div class="alat"><select id="kkBulan">${lepas.map(b => `<option value="${b}">${esc(bulanLabel(b))}</option>`).join('')}</select><button class="btn" type="button" data-x="kiraSemula">Kira semula</button></div></div>`;
  h += `<div class="melekat"><button class="btn b" type="button" data-x="simpanTet">Simpan tetapan</button></div>`;
  $('#view').innerHTML = h;
  kiraJumWj();
  if (t.wajaran) { if (S.cadang) lukisCadang(); muatCadang(); }
  if (S.padan) lukisPadan();
  muatPadan();
}
const WJ_LALAI = { hadir: 20, tepat: 10, kk: 20, erph: 15, kr: 10, opr: 10, pp: 10, kc: 5 };
function bacaWj() { const o = {}; $$('.wjI').forEach(i => { o[i.dataset.k] = i.value === '' ? NaN : Number(i.value); }); return o; }
function kiraJumWj() {
  const el = $('#wjJum'); if (!el) return;
  const o = bacaWj(), jum = Object.values(o).reduce((s, v) => s + (isNaN(v) ? 0 : v), 0);
  el.innerHTML = `<b class="${jum === 100 ? 'ok-t' : 'no-t'}">${jum}</b>${jum === 100 ? '' : '<small>Mesti 100</small>'}`;
}
async function muatCadang() {
  try { S.cadang = (await panggil('cadangan')).cadangan; if (S.tab === 'tetapan') lukisCadang(); }
  catch (e) { const n = $('#wjNota'); if (n && S.tab === 'tetapan') n.textContent = 'Cadangan tidak dapat dimuatkan: ' + e.message; $$('.wjC').forEach(c => { c.textContent = '-'; }); }
}
function lukisCadang() {
  const C = S.cadang, n = $('#wjNota'); if (!C || !n) return;
  $$('.wjC').forEach(c => { c.textContent = C.wajaran[c.dataset.k] ?? 0; });
  $$('.wjS').forEach(c => { const b = C.butiran && C.butiran[c.dataset.k]; c.textContent = C.lalai ? 'Nilai asal' : (b ? b.sebab : ''); });
  $('#wjCJum').textContent = Object.values(C.wajaran).reduce((s, v) => s + v, 0);
  n.textContent = C.lalai ? 'Belum cukup data untuk cadangan (perlu satu bulan yang sudah tamat dengan rekod sekurang-kurangnya 10 guru), jadi cadangan ialah nilai asal. Cadangan dikira semula setiap bulan.'
    : 'Cadangan dikira daripada ' + C.bulan.map(bulanLabel).join(', ') + '. Cadangan dikira semula setiap bulan.';
  const b = $('#bCadang'); if (b) b.disabled = false;
}
function isiWj(o) { $$('.wjI').forEach(i => { i.value = o[i.dataset.k] ?? 0; }); kiraJumWj(); }
async function muatPadan() {
  try { S.padan = (await panggil('padan')).padan; if (S.tab === 'tetapan') lukisPadan(); }
  catch (e) { const w = $('#padanW'); if (w && S.tab === 'tetapan') w.innerHTML = `<div class="msg no">${esc(e.message)}</div>`; }
}
function lukisPadan() {
  const w = $('#padanW'), P = S.padan; if (!w || !P) return;
  if (!P.ada) { w.innerHTML = `<div class="msg amb">${P.sebab === 'kelas' ? 'Kehadiran Kelas belum dipasang dalam portal.' : 'Jadual aSc belum dimuat naik dalam modul Relief. Muat naik jadual dahulu, kemudian buka tab ini semula.'}</div>`; return; }
  const auto = (pilih, ke, label) => `<option value=""${pilih === '' ? ' selected' : ''}>Auto${pilih === '' ? ' (' + (ke ? label(ke) : 'tiada padanan') + ')' : ''}</option><option value="-"${pilih === '-' ? ' selected' : ''}>Abaikan</option>`;
  const lw = n => { const q = P.kelasWaktu.find(x => x.n === n); return 'Waktu ' + n + (q ? ` ${q.mula}-${q.tamat}` : ''); };
  const tiadaW = P.waktu.filter(q => !q.ke && q.pilih !== '-').length, tiadaK = P.kelas.filter(q => !q.ke && q.pilih !== '-').length;
  let h = (tiadaW || tiadaK) ? `<div class="msg amb">${[tiadaW ? tiadaW + ' waktu aSc' : '', tiadaK ? tiadaK + ' kelas aSc' : ''].filter(String).join(' dan ')} tiada padanan, jadi tidak dikira. Pilih padanan atau Abaikan.</div>` : '<div class="msg ok">Semua waktu dan kelas aSc ada padanan.</div>';
  h += `<h4 class="pd-h">Waktu</h4><div class="padan">${P.waktu.map(q => `<label><span>aSc waktu ${esc(q.n)}${q.mula ? ` <small>${esc(q.mula)}-${esc(q.tamat)}</small>` : ''}</span><select class="pdW" data-a="${esc(q.n)}">${auto(q.pilih, q.ke, lw)}${P.kelasWaktu.map(x => `<option value="${esc(x.n)}"${q.pilih === x.n ? ' selected' : ''}>${esc(lw(x.n))}</option>`).join('')}</select></label>`).join('')}</div>`;
  h += `<h4 class="pd-h">Kelas</h4><div class="padan">${P.kelas.map(q => `<label class="${!q.ke && q.pilih !== '-' ? 'tiada' : ''}"><span>${esc(q.a)}</span><select class="pdK" data-a="${esc(q.a)}">${auto(q.pilih, q.ke, x => x)}${P.kelasKelas.map(x => `<option value="${esc(x)}"${q.pilih === x ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></label>`).join('')}</div>`;
  w.innerHTML = h;
}
async function kiraSemula(btn) {
  const bulan = $('#kkBulan') && $('#kkBulan').value; if (!bulan) return;
  sibuk(btn, true);
  try {
    const j = await panggil('kiraSemula', { bulan });
    if (S.data && S.data.bulan.bulan === bulan) S.data = null;
    toast(`Kehadiran kelas ${bulanLabel(bulan)} dikira semula bagi ${j.guru} guru.`);
  } catch (e) { toast(e.message, 'no'); }
  finally { sibuk(btn, false); }
}
async function simpanTetapan(btn) {
  const hijau = Number($('#tHijau').value), kuning = Number($('#tKuning').value);
  if (!(hijau >= 1 && hijau <= 100 && kuning >= 1 && kuning <= 100)) { toast('Had mesti antara 1 dan 100.', 'no'); return; }
  if (kuning > hijau) { toast('Had kuning mesti lebih rendah daripada had hijau.', 'no'); return; }
  sibuk(btn, true);
  try {
    const data = { hijau, kuning, akses: $$('.aksesCb').filter(c => c.checked).map(c => c.value) };
    if ($('.wjI')) {
      const w = bacaWj(), jum = Object.values(w).reduce((a, v) => a + v, 0);
      if (Object.values(w).some(v => !(v >= 0 && v <= 100 && v % 1 === 0))) { toast('Setiap wajaran mesti nombor bulat 0 hingga 100.', 'no'); return; }
      if (jum !== 100) { toast('Jumlah wajaran mesti 100 (sekarang ' + jum + ').', 'no'); return; }
      data.wajaran = w;
    }
    if (S.padan && S.padan.ada && $('.pdW, .pdK')) {
      const peta = sel => { const o = {}; $$(sel).forEach(x => { if (x.value) o[x.dataset.a] = x.value; }); return o; };
      data.kkWaktu = peta('.pdW'); data.kkKelas = peta('.pdK');
    }
    const j = await panggil('tetapan', data);
    Object.assign(S.mula.tetapan, j.tetapan);
    if (data.wajaran) S.data = null;
    if (data.kkWaktu) { S.data = null; S.padan = null; await muatPadan(); }
    toast('Tetapan disimpan.');
  } catch (e) { toast(e.message, 'no'); }
  finally { sibuk(btn, false); }
}
async function simpanCatatan(btn) {
  const B = S.guru.data.butiran, teks = $('#catTeks').value;
  sibuk(btn, true);
  try {
    const j = await panggil('catatan', { email: B.guru.e, bulan: B.julat.tempoh, teks });
    B.catatan = (B.catatan || []).filter(c => c.bulan !== B.julat.tempoh);
    if (j.catatan) B.catatan.push(j.catatan);
    const row = S.data && S.data.baris.find(x => x.e === B.guru.e);
    if (row && S.data.bulan.bulan === B.julat.tempoh) row.catatan = !!j.catatan;
    toast(j.catatan ? 'Catatan disimpan.' : 'Catatan dipadam.');
    lukisGuru();
  } catch (e) { toast(e.message, 'no'); sibuk(btn, false); }
}

/* ---------- CSV ---------- */
function csvBulan() {
  const D = S.data, q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
  const hdr = ['Kedudukan', 'Nama guru', 'Jawatan', 'Jantina', 'Skor', 'Data sendiri (% wajaran)'];
  IND.forEach(I => { hdr.push(I.n); hdr.push(I.n + ' (butiran)'); });
  const T = barisTapis();
  const rows = [hdr].concat(T.L.map(b => {
    const r = [T.K.r[b.e] || (b.pg ? 'Pengetua' : (b.skor ? 'Data belum cukup' : '')), b.n, b.jawatan || '', b.j === 'L' ? 'Lelaki' : (b.j === 'P' ? 'Perempuan' : ''), b.skor ? b.skor.s : '', b.skor ? b.skor.liputan : ''];
    IND.forEach(I => { const v = nilai(b, I); r.push(!v ? '' : (v.p === undefined ? v.k : (v.p == null ? '' : v.p + '%'))); r.push(v ? v.t + (v.d ? '; ' + v.d : '') : ''); });
    return r;
  }));
  const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'Prestasi_Guru_' + tempohFail(D.bulan.tempoh || D.bulan.bulan) + (S.jantina ? '_' + (S.jantina === 'L' ? 'Lelaki' : 'Perempuan') : '') + '.csv';
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  toast('CSV dimuat turun.');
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
async function janaPdf(btn, tajuk, subtajuk, blok, namaFail, landskap) {
  if (pdfSibuk) return;
  pdfSibuk = true; sibuk(btn, true); toast('Menyediakan PDF, sila tunggu sebentar...');
  const root = $('#pdfStage'), W = landskap ? 1060 : 718, H = landskap ? 690 : 1030, MM = (landskap ? 277 : 190) / W;
  try {
    await sediaPdf();
    let body = `<div class="ph"><img src="${LOGO}" alt="" crossorigin="anonymous"><div><h1>${esc(tajuk)}</h1><p class="sb">${SEKOLAH} &middot; ${esc(subtajuk)} &middot; dijana ${esc(tarikhLabel(S.mula.hariIni))}</p></div></div>`;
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
function legendPdf() { const t = S.mula.tetapan; return `<p class="sb">Hijau ${t.hijau}% ke atas, kuning ${t.kuning}% hingga ${t.hijau - 1}%, merah bawah ${t.kuning}%. - bermaksud tiada data. ${esc(NOTA_RASMI)}</p>`; }
function pdfBulan(btn) {
  const D = S.data;
  const t = D.bulan.tempoh || D.bulan.bulan, n = barisTapis().L.length;
  janaPdf(btn, 'Prestasi Guru: ' + tempohLabel(t), `${JANTINA[S.jantina]} (${n}) · ${D.bulan.hariSekolah} hari sekolah · disusun ikut kedudukan skor`,
    [{ h2: '', html: legendPdf() + htmlJadual(true) }, { h2: 'Cara skor dikira', html: htmlCara(D.skorInfo, true) }], 'Prestasi_Guru_' + tempohFail(t) + (S.jantina ? '_' + (S.jantina === 'L' ? 'Lelaki' : 'Perempuan') : ''), true);
}
function htmlRingkasPdf(B) {
  const tr = IND.map(I => { const v = nilai(B.jumlah, I); return `<tr><td>${esc(I.n)}</td><td>${!v ? '-' : (v.p === undefined ? v.k : `<span class="pv ${nada(v.p)}">${v.p == null ? '-' : v.p + '%'}</span>`)}</td><td style="text-align:left">${v ? esc(v.t + (v.d ? '. ' + v.d : '')) : 'Tiada data'}</td></tr>`; }).join('');
  return `<table><thead><tr><th>Penunjuk</th><th>Nilai</th><th style="text-align:left">Butiran</th></tr></thead><tbody>${tr}</tbody></table>`;
}
function pdfButiran(btn, B, denganCatatan) {
  const blok = [];
  if (B.skor) {
    const x = B.skor, k = denganCatatan && x.kedudukan;
    const kd = k && x.layak && k.semua.r ? `Kedudukan ${k.semua.r} daripada ${k.semua.dari} guru${k.jantina && k.jantina.r ? `, ${k.jantina.r} daripada ${k.jantina.dari} ${k.jantina.j === 'L' ? 'guru lelaki' : 'guru perempuan'}` : ''}. ` : (denganCatatan ? 'Tiada kedudukan. ' : '');
    blok.push({ h2: 'Skor keseluruhan: ' + x.s, html: `<p>${kd}Rekod sendiri meliputi ${x.liputan}% wajaran${x.layak ? '' : ` (data belum cukup, perlu ${B.skorInfo.had}%)`}.</p>` + htmlPecahan(x, B.skorInfo.W) + htmlCara(B.skorInfo, true) });
  }
  blok.push({ h2: 'Ringkasan penunjuk', html: legendPdf() + htmlRingkasPdf(B) });
  const ib = htmlIkutBulan(B, true);
  if (ib) blok.push({ h2: 'Ikut bulan', html: ib });
  const kb = kkBelum(B);
  if (kb) blok.push({ h2: 'Waktu belum direkod (Kehadiran Kelas)', html: `<ul class="kk-l">${htmlKkBaris(kb)}</ul>` });
  if (denganCatatan) {
    const c = B.catatan || [];
    blok.push({ h2: 'Catatan pengetua', html: c.length ? c.map(x => `<div class="cat-p"><b>${esc(bulanLabel(x.bulan))}</b> (${esc(x.oleh)}): ${esc(x.teks)}</div>`).join('') : '<p>Tiada catatan.</p>' });
    blok.push({ h2: '', html: `<div class="tt"><div>Tandatangan guru</div><div>Tandatangan Pengetua${S.guru && S.guru.data && S.guru.data.pengetua ? '<br>' + esc(S.guru.data.pengetua) : ''}</div></div>` });
  }
  janaPdf(btn, 'Prestasi Guru: ' + B.guru.n, `${tempohLabel(B.julat.tempoh)} · ${julatTeks(B)}`, blok, `Prestasi_${B.guru.n}_${tempohFail(B.julat.tempoh)}`, B.ikutBulan.length > 1);
}

/* ---------- peristiwa ---------- */
function klik(e) {
  const b = e.target.closest('[data-x]'); if (!b) return;
  const x = b.dataset.x;
  const menu = b.closest('details.lagi'); if (menu) menu.open = false;
  if (x === 'cubaLagi') pergiTab(S.tab);
  else if (x === 'segarHari') muatHari(true);
  else if (x === 'segarBulan') muatBulan(true);
  else if (x === 'bukaGuru') bukaGuru(b.dataset.e, S.bulan);
  else if (x === 'balikSenarai') { S.guru = null; if (S.data && S.data.bulan.bulan === S.bulan) lukisBulan(); else muatBulan(); }
  else if (x === 'segarGuru') bukaGuru(S.guru.email, S.guruTempoh);
  else if (x === 'segarSaya') muatSaya();
  else if (x === 'pdfBulan') pdfBulan($('details.lagi summary') || b);
  else if (x === 'csvBulan') csvBulan();
  else if (x === 'pdfGuru') pdfButiran(b, S.guru.data.butiran, true);
  else if (x === 'pdfSaya') pdfButiran(b, S.saya.butiran, false);
  else if (x === 'simpanCat') simpanCatatan(b);
  else if (x === 'simpanTet') simpanTetapan(b);
  else if (x === 'kiraSemula') kiraSemula(b);
  else if (x === 'gunaCadang') { if (S.cadang) { isiWj(S.cadang.wajaran); toast('Cadangan diisi. Tekan Simpan tetapan untuk menggunakannya.'); } }
  else if (x === 'wjLalai') { isiWj(WJ_LALAI); toast('Nilai asal diisi. Tekan Simpan tetapan untuk menggunakannya.'); }
}
function tukar(e) {
  const t = e.target;
  if (t.id === 'pBulan') { S.bulan = t.value; muatBulan(); }
  else if (t.id === 'pJantina') { S.jantina = t.value; lukisBulan(); }
  else if (t.id === 'gTempoh') { S.guruTempoh = t.value; bukaGuru(S.guru.email, t.value); }
  else if (t.id === 'sTempoh') { S.sayaTempoh = t.value; muatSaya(); }
}
document.addEventListener('click', e => { $$('details.lagi[open]').forEach(d => { if (!d.contains(e.target)) d.open = false; }); });

mula();
})();
