/* Portal SMK Lajau: Pangkalan data (Senarai guru, Senarai murid, Jadual kelas)
 * Disediakan oleh: Cikgu Zul Hafiezy Zulkifly (SMK Lajau WP Labuan)
 * Satu salinan bagi setiap senarai, dikongsi dengan modul lain:
 *   Senarai guru  = tab Guru portal (nama dalam jadual = pilihan yang sama digunakan oleh Headcount dan modul lain)
 *   Senarai murid = tab Students Kehadiran Kelas
 *   Jadual kelas  = data jadual Jadual Relief (muat naik di sini atau di Jadual Relief mengemas kini kedua-duanya)
 * Semua guru boleh melihat. Hanya pengurus setiap senarai boleh mengubahnya (semakan dibuat di pelayan, Data.gs).
 * Setiap muat naik CSV atau fail jadual menunjukkan pratonton dahulu; tiada apa-apa berubah sehingga pengurus menekan Simpan. */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
const PDFJS_CDN = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
const CACHE_JADUAL = 'dt_jadual_v1';

const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();

/* Dalam Ruang Guru: laman ini dibuka dalam bingkai (?dalam=1). Kepala, tab dan kaki disorok; Ruang Guru memilih tab. */
const DALAM = /[?&]dalam=1/.test(location.search) && window.top !== window.self;
if (DALAM) document.documentElement.classList.add('dalam');
const S = { mula: null, tab: '', gMod: 'senarai', guru: null, murid: null, jd: null, M: null, pg: null, pm: null, cariG: '', cariM: '', kelasM: '', jMod: 'kelas', jPilih: '', up: { f: {}, hasil: null, ralat: '' }, sibuk: false };
window.__data = S;

/* ---------- pelayan ---------- */
function keRuangGuru() {
  if (DALAM) { try { window.top.location.replace(new URL('../', location.href).href); } catch (e) {} return; }
  try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {} location.replace('../');
}
async function panggil(aksi, data, tindakan) {
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: tindakan || 'data', aksi, token }, data || {}))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw Object.assign(new Error(j.mesej || 'Sila log masuk.'), { kod: j.kod }); }
    if (j.kod === 'tiada_data' || (j.kod === 'tiada_tindakan' && (aksi === 'mula' || (!tindakan && /^(guruKemas|guruBuang|muridUbah|tukarSemak|tukarTerap)$/.test(aksi))))) throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Pangkalan data. Tampal Data.gs baharu (dan Kod.gs serta Kelas.gs jika diminta) dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}

/* ---------- bantuan ---------- */
function toast(msg, jenis) {
  const h = $('#toastHost'); if (!h) return;
  const t = document.createElement('div'); t.className = 'toast' + (jenis === 'no' ? ' no' : ''); t.textContent = msg;
  h.appendChild(t); setTimeout(() => t.remove(), jenis === 'no' ? 6500 : 4000);
}
function sibuk(b, on) { if (!b) return; b.disabled = on; b.classList.toggle('sibuk', on); }
const JAN = { L: 'Lelaki', P: 'Perempuan' };
const STATUS = { aktif: 'Aktif', menunggu: 'Menunggu kelulusan', pra: 'Belum mendaftar', digantung: 'Digantung', ditolak: 'Ditolak' };
function hariIni() { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }

/* ---------- CSV ---------- */
function csvBaca(teks) {
  teks = String(teks || '').replace(/^\uFEFF/, '');
  const baris1 = teks.split(/\r?\n/)[0] || '';
  const pemisah = [',', ';', '\t'].map(p => [p, baris1.split(p).length]).sort((a, b) => b[1] - a[1])[0][0];
  const rows = []; let row = [], sel = '', petik = false;
  for (let i = 0; i < teks.length; i++) {
    const c = teks[i];
    if (petik) {
      if (c === '"') { if (teks[i + 1] === '"') { sel += '"'; i++; } else petik = false; }
      else sel += c;
    } else if (c === '"') petik = true;
    else if (c === pemisah) { row.push(sel); sel = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && teks[i + 1] === '\n') i++; row.push(sel); rows.push(row); row = []; sel = ''; }
    else sel += c;
  }
  if (sel !== '' || row.length) { row.push(sel); rows.push(row); }
  return rows;
}
function csvSel(v) {
  v = String(v ?? '');
  if (/^[=+@]/.test(v)) v = "'" + v;
  return /[",;\r\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}
function muatTurun(nama, rows) {
  const blob = new Blob(['\uFEFF' + rows.map(r => r.map(csvSel).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama;
  document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const ALIAS = {
  email: ['email', 'e-mel', 'emel', 'e mel', 'e-mail'],
  nama: ['nama', 'name', 'nama penuh', 'nama guru', 'nama murid'],
  jawatan: ['jawatan', 'position'],
  jantina: ['jantina', 'gender', 'l/p'],
  ic: ['ic', 'no ic', 'no. ic', 'no.ic', 'mykad', 'kad pengenalan', 'no kad pengenalan', 'no. kad pengenalan', 'no. mykad', 'no mykad'],
  nama_jadual: ['nama_jadual', 'nama dalam jadual', 'nama jadual', 'nama dalam jadual waktu'],
  id: ['id', 'id portal', 'id murid'],
  kelas: ['kelas', 'class']
};
/** Baca CSV kepada objek {kunci: nilai}. Baris kosong dilangkau; 'baris' menyimpan nombor baris asal dalam fail. */
function csvObjek(teks, kunci, wajib) {
  const rows = csvBaca(teks);
  if (!rows.length) throw new Error('Fail kosong.');
  const hdr = rows[0].map(h => String(h).trim().toLowerCase().replace(/\s+/g, ' '));
  const lajur = {};
  kunci.forEach(k => { const i = hdr.findIndex(h => ALIAS[k].indexOf(h) >= 0); if (i >= 0) lajur[k] = i; });
  const tiada = wajib.filter(k => lajur[k] === undefined);
  if (tiada.length) throw new Error('Lajur berikut tiada dalam baris pertama fail: ' + tiada.join(', ') + '. Guna fail yang dimuat turun daripada halaman ini.');
  const out = [], baris = []; let pad = 0;
  rows.slice(1).forEach((r, i) => {
    if (!r.some(v => String(v).trim() !== '')) return;
    const o = {};
    kunci.forEach(k => { o[k] = lajur[k] === undefined ? '' : String(r[lajur[k]] ?? '').trim(); });
    // Excel membuang sifar di hadapan No. IC (cth. 050101121234 menjadi 50101121234)
    if (/^\d{11}$/.test(o.ic)) { o.ic = '0' + o.ic; pad++; }
    out.push(o); baris.push(i + 2);
  });
  if (!out.length) throw new Error('Fail tiada baris data.');
  return { rows: out, baris, pad };
}
function bacaFail(f) { return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Fail tidak dapat dibaca.')); r.readAsText(f, 'utf-8'); }); }

/* ---------- kerangka ---------- */
function tukarTab(t) {
  if (!['guru', 'murid', 'jadual'].includes(t)) t = 'guru';
  S.tab = t;
  $$('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tab === t));
  if (location.hash.slice(1) !== t) history.replaceState(null, '', '#' + t);
  if (t === 'guru') return S.guru ? lukisGuru() : muatGuru();
  if (t === 'murid') return S.murid ? lukisMurid() : muatMurid();
  return S.jd ? lukisJadual() : muatJadual();
}
function memuat(teks) { $('#view').innerHTML = `<div class="muat"><span class="spin"></span>${esc(teks)}</div>`; }
function gagal(e) { $('#view').innerHTML = `<div class="msg no masuk">${esc(e.message)}</div>`; }

/* ================= Senarai guru ================= */
async function muatGuru() {
  memuat('Memuatkan senarai guru...');
  try { simpanGuru(await panggil('guru')); if (S.tab === 'guru') lukisGuru(); } catch (e) { if (S.tab === 'guru') gagal(e); }
}
/* ---------- panel (lapisan) ---------- */
function escTutup(e) { if (e.key === 'Escape') tutupPanel(); }
function tutupPanel() { const o = $('#lapis'); if (o) o.remove(); document.removeEventListener('keydown', escTutup); }
function bukaPanel(html, ikat) {
  tutupPanel();
  const o = document.createElement('div'); o.className = 'lapis'; o.id = 'lapis';
  o.innerHTML = `<div class="panel masuk" role="dialog" aria-modal="true"><button class="tutup" type="button" aria-label="Tutup" data-tutup>&times;</button>${html}</div>`;
  document.body.appendChild(o);
  o.addEventListener('click', e => { if (e.target === o || e.target.closest('[data-tutup]')) tutupPanel(); });
  document.addEventListener('keydown', escTutup);
  if (ikat) ikat(o.firstElementChild);
  const f = o.querySelector('input:not([type=checkbox]),select'); if (f) f.focus();
}

/* ================= Senarai guru (juga pengurusan akaun guru, dahulu Urus guru) ================= */
const PERANAN = { guru: 'Guru', penyemak_rph: 'Penyemak e-RPH', pk_hem: 'PK HEM', pk_koku: 'PK Kokurikulum', pk_ppki: 'PK PPKI', pk: 'Penolong Kanan (pilih jenis)', pk_pentadbiran: 'PK Pentadbiran', pengetua: 'Pengetua', admin: 'Super admin' };
/* urutan peranan dalam jadual Akses */
const SUSUN_PERANAN = ['pengetua', 'pk_pentadbiran', 'pk_hem', 'pk_koku', 'pk_ppki', 'pk', 'penyemak_rph', 'guru', 'admin'];
/* lalai setiap suis mengikut peranan (salinan SUIS dalam Kod.gs): untuk menandakan suis yang ditetapkan khas */
const PK4 = ['pk', 'pk_hem', 'pk_koku', 'pk_ppki', 'pk_pentadbiran'];
const LALAI = { relief: ['pk_pentadbiran'], headcount: ['pk_pentadbiran'], semakRph: PK4.concat(['pengetua', 'penyemak_rph']), pantauBuku: PK4.concat(['pengetua']),
  urusKeceriaan: ['pk', 'pk_hem', 'pk_pentadbiran', 'pengetua'], urusKantin: ['pk', 'pk_hem', 'pk_pentadbiran', 'pengetua'],
  urusAktiviti: ['pk', 'pk_koku', 'pk_pentadbiran', 'pengetua'], urusKarakter: ['pk', 'pk_hem', 'pk_pentadbiran', 'pengetua'], urusTakwim: PK4.concat(['pk', 'pengetua']) };
const SUIS_PENDEK = { relief: 'Relief', headcount: 'Headcount', semakRph: 'Semak RPH', pantauBuku: 'Pantau buku', urusKeceriaan: 'Keceriaan', urusKantin: 'Kantin', urusAktiviti: 'Aktiviti', urusKarakter: 'Karakter', urusTakwim: 'Takwim' };
const namaPeranan = p => PERANAN[p] || p || '';
/* suis akses: [kunci, label, penerangan]. Super admin sentiasa hidup; suis PK Pentadbiran hanya diubah oleh super admin. */
const SUIS = [['relief', 'Urus relief', 'Benarkan guru ini mengurus jadual relief. Jika tidak, guru hanya boleh melihat.'],
  ['headcount', 'Urus headcount', 'Benarkan guru ini mengurus headcount: tetapan, kunci lajur dan mengisi semua kelas.'],
  ['semakRph', 'Semak RPH', 'Benarkan guru ini melihat semakan dan rekod e-RPH semua guru.'],
  ['pantauBuku', 'Pantau semakan buku', 'Benarkan guru ini melihat ringkasan semakan buku semua guru (baca sahaja).'],
  ['urusKeceriaan', 'Urus keceriaan kelas', 'Benarkan guru ini menetapkan jadual penilai, membetulkan markah, mengumumkan keputusan dan menukar item penilaian keceriaan kelas.'],
  ['urusKantin', 'Urus kantin', 'Benarkan guru ini memeriksa kantin, mengurus tindakan susulan, rekod pengendali makanan, aduan guru dan laporan kantin.'],
  ['urusAktiviti', 'Urus aktiviti', 'Benarkan guru ini menambah aktiviti bagi guru lain, mengimport senarai aktiviti, menyemak OPR dan melihat ringkasan OPR.'],
  ['urusKarakter', 'Urus pembentukan karakter', 'Jadikan guru ini penyelaras pembentukan karakter (contohnya Guru Bimbingan dan Kaunseling): tetapan teras, nilai dan sesi, semua kelas dan ringkasan.'],
  ['urusTakwim', 'Urus takwim sekolah', 'Benarkan guru ini menambah, mengubah dan mengesahkan tarikh dalam Takwim Sekolah (penggal, cuti, peperiksaan dan acara).']];
const SUMBER = { pilih: 'dipilih sebelum ini', emel: 'daripada data PIC (e-mel sama)', ic: 'daripada data PIC (No. IC sama)', nama: 'cadangan daripada nama paling hampir' };
function simpanGuru(j) { S.guru = { guru: j.guru, urus: j.urus, akaun: j.akaun, peranan: j.peranan, admin: j.admin, jadual: j.jadual }; }
async function segarGuru() { simpanGuru(await panggil('guru')); }
/** Tindakan akaun (lulus, tolak, tetapSuis, tukarPeranan, setSemulaPeranti) melalui tindakan sedia ada dalam Kod.gs. */
async function akaun(tindakan, data) { return panggil(null, data, tindakan); }
/** Kelulusan sudah disimpan walaupun senarai gagal dikemas kini. Jangan ulang kelulusan untuk sebab itu. */
async function lulusPendaftaran(data,b) {
  let j;
  try { j=await akaun('lulus',data); }
  catch(x){ toast('Status kelulusan belum dapat dipastikan. Semak semula senarai. '+x.message,'no'); sibuk(b,false); return; }
  const lama=S.guru.guru.find(x=>x.email===data.email);
  if(lama) Object.assign(lama,j.guru||{}, {status:'aktif'});
  let segar=true;
  try { await segarGuru(); } catch(x){ segar=false; }
  const status=j.emelKelulusan;
  const nota=status==='sedia'? 'Akaun diluluskan. E-mel dalam giliran penghantaran.' :
    status==='semak'||status==='belum'? 'Akaun diluluskan. E-mel belum dapat disahkan; maklumkan guru.' : 'Diluluskan.';
  toast(nota+(segar?'':' Senarai belum dapat disegar semula.'),status==='semak'||status==='belum'||!segar?'no':undefined);
  lukisGuru();
}

function padanHtml(g) {
  const p = g.padan, d = S.guru; if (!p) return '';
  let h = '<div class="padan">';
  if (p.pra) h += `<div>No. IC sama dengan guru yang dimuat naik oleh PIC: <b>${esc(p.pra.nama)}</b>${p.pra.jawatan ? ' &middot; ' + esc(p.pra.jawatan) : ''} &middot; ${esc(p.pra.email)}${p.pra.ic4 ? ' &middot; IC ' + esc(p.pra.ic4) : ''}</div>` +
    (d.urus ? `<label><input type="checkbox" data-gabung="${esc(g.email)}" checked> Gabung dengan data PIC (jawatan, No. IC, nama dalam jadual)</label>` : '');
  if (p.kelas) h += `<div>Nama dalam Kehadiran Kelas: <b>${esc(p.kelas)}</b></div>`;
  if (d.urus && d.jadual.length) h += `<label>Nama dalam jadual waktu <select data-jadual="${esc(g.email)}" aria-label="Nama dalam jadual waktu"><option value="">Tiada dalam jadual</option>${d.jadual.map(n => `<option${n === p.jadual ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>${p.jadual && SUMBER[p.sumber] ? `<small class="lemah">${esc(SUMBER[p.sumber])}. Semak sebelum lulus.</small>` : ''}`;
  else if (p.jadual) h += `<div>Nama dalam jadual waktu: <b>${esc(p.jadual)}</b></div>`;
  return h + '</div>';
}
function kadLulus(L) {
  const d = S.guru;
  return `<div class="grp">Menunggu kelulusan (${L.length})</div>` + L.map(g => `<div class="kad lulus" data-kad="${esc(g.email)}">` +
    `<div class="lulus-h"><div><b>${esc(g.nama || '(tiada nama)')}</b><div class="m">${esc(g.email)}${g.jawatan ? ' &middot; ' + esc(g.jawatan) : ''}${g.didaftar ? ' &middot; daftar ' + esc(g.didaftar) : ''}${g.ic ? ' &middot; IC ' + esc(g.ic) : ''}</div></div>` +
    (d.urus && !g.diri ? `<div class="act"><button class="btn s ok" type="button" data-lulus="${esc(g.email)}">Lulus</button><button class="btn s no" type="button" data-tolak="${esc(g.email)}">Tolak</button><button class="btn s" type="button" data-urus="${esc(g.email)}">Ubah butiran</button></div>` : '') +
    `</div>${padanHtml(g)}</div>`).join('');
}
function lukisGuru() {
  const d = S.guru, urus = d.urus, akaunL = d.akaun, q = S.cariG.toLowerCase();
  const sah = g => !q || (g.nama + ' ' + (g.email || '') + ' ' + g.jawatan + ' ' + g.namaJadual).toLowerCase().includes(q);
  const diri = d.guru.find(g => g.diri);
  const kump = [['aktif', 'Aktif', ['aktif']], ['pra', 'Belum mendaftar', ['pra']], ['tidak', 'Tidak aktif (digantung atau ditolak)', ['digantung', 'ditolak']]]
    .map(([k, label, st]) => [k, label, d.guru.filter(g => st.includes(g.status) && sah(g))]);
  const menunggu = d.guru.filter(g => g.status === 'menunggu' && sah(g));
  const lajurAkaun = akaunL;
  const bolehBuka = g => urus || (d.peranan && g.status === 'aktif' && !g.diri);
  const baris = g => `<tr class="${g.diri ? 'diri' : ''}${bolehBuka(g) ? ' klik' : ''}"${bolehBuka(g) ? ` data-urus="${esc(g.email)}" tabindex="0" title="Tekan untuk melihat dan mengubah butiran ${esc(g.nama)}"` : ''}><td class="nm">${esc(g.nama)}${g.diri ? ' <span class="pill b">Anda</span>' : ''}${g.status === 'digantung' || g.status === 'ditolak' ? ` <span class="pill no">${esc(STATUS[g.status])}</span>` : ''}${bolehBuka(g) ? '<span class="cv" aria-hidden="true">&rsaquo;</span>' : ''}</td><td>${g.jawatan ? esc(g.jawatan) : lajurAkaun ? '' : `<span class="lemah">${esc(namaPeranan(g.peranan))}</span>`}</td>` +
    (lajurAkaun ? `<td>${esc(namaPeranan(g.peranan))}</td>` : '') + `<td>${esc(JAN[g.jantina] || '')}</td>` +
    `<td>${g.namaJadual ? esc(g.namaJadual) : (g.cadangan ? `<span class="tanda" title="Cadangan, belum disahkan">${esc(g.cadangan)}?</span>` : '<span class="pill">tiada</span>')}</td>` +
    `<td class="ic">${g.ic ? esc(g.ic) : '<span class="pill">belum diisi</span>'}</td>` +
    (lajurAkaun ? `<td>${esc(g.email || '')}</td>` : '') + '</tr>';
  const jadualH = `<div class="tbw"><table><thead><tr><th>Nama</th><th>Jawatan</th>${lajurAkaun ? '<th>Peranan</th>' : ''}<th>Jantina</th><th>Nama dalam jadual</th><th class="ic">No. IC</th>${lajurAkaun ? '<th>E-mel</th>' : ''}</tr></thead><tbody>`;
  const nAktif = d.guru.filter(g => g.status === 'aktif').length;
  let h = `<div class="masuk"><h2>Senarai guru</h2><p class="sub">${nAktif} guru aktif dalam portal.${urus ? ' Anda boleh meluluskan pendaftaran, mengubah butiran guru, suis akses dan akaun.' : d.peranan ? ' Anda boleh menukar peranan guru.' : ' Hanya PK Pentadbiran boleh mengubah senarai ini.'}</p>`;
  if (akaunL) h += `<div class="seg" role="group" aria-label="Paparan senarai guru"><button type="button" data-gm="senarai" aria-pressed="${S.gMod !== 'akses'}">Senarai</button><button type="button" data-gm="akses" aria-pressed="${S.gMod === 'akses'}">Akses</button></div>`;
  if (akaunL && S.gMod === 'akses') { $('#view').innerHTML = h + lukisAkses() + '</div>'; ikatAkses(); return; }
  if (diri && !diri.icAda) h += `<div class="msg amb">No. IC anda belum diisi. <a href="../#akaun" target="_top">Isi di Akaun saya</a>.</div>`;
  h += `<p class="nota-rasmi">${urus ? 'No. IC penuh dan e-mel hanya kelihatan kepada pengurus senarai guru dan guru itu sendiri.' : 'No. IC guru lain dipaparkan 4 digit terakhir sahaja.'}</p>`;
  h += `<div class="alat"><input type="search" id="cariG" placeholder="Cari nama, jawatan atau e-mel" value="${esc(S.cariG)}" aria-label="Cari guru"><span class="sp"></span>`;
  if (urus) h += `<button class="btn" type="button" id="bTurunG">Muat turun CSV</button><label class="btn b">Muat naik CSV<input type="file" id="fG" accept=".csv,text/csv" hidden></label>`;
  h += '</div>';
  if (urus) h += `<p class="tolong">Tekan nama guru untuk mengubah butiran, peranan, suis akses atau akaun. Untuk melihat akses semua guru sekali gus, buka <b>Akses</b>. Untuk mengubah ramai guru sekali gus, muat turun CSV, ubah dalam Excel, kemudian muat naik semula. Lajur kosong tidak memadam data sedia ada. E-mel baharu menjadi guru <b>belum mendaftar</b> sehingga mereka log masuk dengan Google, dan data anda diisi terus ke borang pendaftaran mereka. Tulis No. IC dengan sengkang (cth. 850101-12-5678) supaya Excel tidak mengubahnya.</p>`;
  if (S.pg) h += pratontonGuru();
  if (akaunL && menunggu.length) h += kadLulus(menunggu);
  if (urus) h += kadPadan();
  kump.forEach(([k, label, L]) => {
    if (!L.length && k !== 'aktif') return;
    if (k !== 'aktif' || (akaunL && menunggu.length)) h += `<div class="grp">${esc(label)} (${L.length})</div>`;
    h += L.length ? jadualH + L.map(baris).join('') + '</tbody></table></div>' : '<div class="kosong">Tiada guru sepadan.</div>';
  });
  h += '</div>';
  $('#view').innerHTML = h;
  const c = $('#cariG'); c.oninput = () => { S.cariG = c.value; const p = c.selectionStart; lukisGuru(); const n = $('#cariG'); n.focus(); n.setSelectionRange(p, p); };
  ikatSeg();
  $$('[data-urus]').forEach(b => { b.onclick = e => { if (e.target.closest('a,button,input,select,label')) return; panelGuru(b.dataset.urus); };
    if (b.tagName === 'TR') b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); panelGuru(b.dataset.urus); } }; });
  $$('[data-lulus]').forEach(b => b.onclick = async () => {
    const em = b.dataset.lulus, kad = b.closest('.kad'), sj = kad && kad.querySelector('select[data-jadual]'), cg = kad && kad.querySelector('input[data-gabung]');
    const data = { email: em }; if (sj) data.namaJadual = sj.value; if (cg) data.gabung = cg.checked;
    sibuk(b, true);
    await lulusPendaftaran(data,b);
  });
  $$('[data-tolak]').forEach(b => b.onclick = async () => {
    const g = d.guru.find(x => x.email === b.dataset.tolak) || {};
    if (!confirm('Tolak pendaftaran ' + (g.nama || g.email) + '?')) return;
    sibuk(b, true);
    try { await akaun('tolak', { email: b.dataset.tolak }); await segarGuru(); toast('Ditolak'); lukisGuru(); } catch (x) { toast(x.message, 'no'); sibuk(b, false); }
  });
  if (!urus) return;
  $('#bTurunG').onclick = () => {
    const rows = [['email', 'nama', 'jawatan', 'jantina', 'ic', 'nama_jadual']];
    d.guru.filter(g => ['aktif', 'menunggu', 'pra'].includes(g.status)).forEach(g => rows.push([g.email, g.nama, g.jawatan, g.jantina, g.ic, g.namaJadual]));
    muatTurun('senarai_guru_' + hariIni() + '.csv', rows);
  };
  $('#fG').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const o = csvObjek(await bacaFail(f), ['email', 'nama', 'jawatan', 'jantina', 'ic', 'nama_jadual'], ['email']);
      memuat('Menyemak ' + f.name + '...');
      const j = await panggil('guruSemak', { rows: o.rows });
      S.pg = { nama: f.name, rows: o.rows, baris: o.baris, pad: o.pad, r: j.rancang };
    } catch (x) { toast(x.message, 'no'); }
    lukisGuru();
  };
  ikatPratontonGuru(); ikatPadan();
}

function ikatSeg() { $$('[data-gm]').forEach(b => b.onclick = () => { if (S.gMod === b.dataset.gm) return; S.gMod = b.dataset.gm; lukisGuru(); }); }
/** Jadual Akses: setiap guru aktif dengan peranan dan 8 suis. PK Pentadbiran dan super admin menukar suis terus di sini. */
function lukisAkses() {
  const d = S.guru, q = S.cariG.toLowerCase();
  const L = d.guru.filter(g => g.status === 'aktif' && (!q || (g.nama + ' ' + (g.email || '') + ' ' + namaPeranan(g.peranan)).toLowerCase().includes(q)))
    .sort((a, b) => (SUSUN_PERANAN.indexOf(a.peranan) - SUSUN_PERANAN.indexOf(b.peranan)) || String(a.nama).localeCompare(String(b.nama)));
  const pilihPeranan = g => {
    if (!d.peranan || g.diri || (g.peranan === 'admin' && !d.admin)) return g.peranan === 'pk' ? 'Penolong Kanan <span class="pill amb">pilih jenis PK</span>' : esc(namaPeranan(g.peranan));
    return `<select data-ap="${esc(g.email)}" aria-label="Peranan ${esc(g.nama)}">${Object.keys(PERANAN).filter(k => (k !== 'admin' || d.admin) && ((k !== 'penyemak_rph' && k !== 'pk') || g.peranan === k))
      .map(k => `<option value="${k}"${k === g.peranan ? ' selected' : ''}>${esc(PERANAN[k])}</option>`).join('')}</select>${g.peranan === 'pk' ? ' <span class="pill amb">pilih jenis PK</span>' : ''}`;
  };
  const sel = (g, k) => {
    const on = g.suis && !(k in g.suis) ? (g.peranan === 'admin' || (LALAI[k] || []).includes(g.peranan)) : !!(g.suis && g.suis[k]), khas = g.peranan !== 'admin' && on !== (LALAI[k] || []).includes(g.peranan);
    let kunci = '';
    if (!d.urus) kunci = 'Hanya PK Pentadbiran dan super admin boleh menukar suis';
    else if (g.peranan === 'admin') kunci = 'Super admin sentiasa ada semua akses';
    else if (g.peranan === 'pk_pentadbiran' && !d.admin) kunci = 'Hanya super admin boleh menukar suis PK Pentadbiran';
    const lbl = `${SUIS_PENDEK[k]} untuk ${g.nama}: ${on ? 'boleh' : 'tidak'}${khas ? ' (ditetapkan khas)' : ''}`;
    const isi = `<span class="tk" aria-hidden="true">${on ? '&#10003;' : ''}</span>${khas ? '<i class="khas" aria-hidden="true"></i>' : ''}`;
    return `<td class="c">${kunci ? `<span class="ak${on ? ' on' : ''} kunci" title="${esc(kunci)}" role="img" aria-label="${esc(lbl)}">${isi}</span>`
      : `<button class="ak${on ? ' on' : ''}" type="button" data-as="${k}" data-em="${esc(g.email)}" aria-pressed="${on}" aria-label="${esc(lbl)}" title="${esc(lbl)}">${isi}</button>`}</td>`;
  };
  let h = `<p class="tolong">${d.urus ? 'Tekan petak untuk menghidupkan atau mematikan akses. Perubahan disimpan terus.' : 'Hanya PK Pentadbiran dan super admin boleh menukar suis.'}${d.peranan ? ' Tukar peranan dalam lajur Peranan.' : ''} Titik jingga menandakan akses yang ditetapkan khas untuk guru itu, berbeza daripada lalai peranannya.</p>`;
  h += `<div class="alat"><input type="search" id="cariG" placeholder="Cari nama atau peranan" value="${esc(S.cariG)}" aria-label="Cari guru"></div>`;
  if (!L.length) return h + '<div class="kosong">Tiada guru sepadan.</div>';
  h += `<div class="tbw" id="tbAkses"><table class="akses"><thead><tr><th>Nama</th><th>Peranan</th>${SUIS.map(([k, , ttl]) => `<th class="c" title="${esc(ttl)}">${esc(SUIS_PENDEK[k])}</th>`).join('')}</tr></thead><tbody>`;
  h += L.map(g => `<tr class="${g.diri ? 'diri' : ''}"><td class="nm">${esc(g.nama)}${g.diri ? ' <span class="pill b">Anda</span>' : ''}<small class="prK">${esc(g.peranan === 'pk' ? 'Penolong Kanan (pilih jenis)' : namaPeranan(g.peranan))}</small></td><td class="pr">${pilihPeranan(g)}</td>${SUIS.map(([k]) => sel(g, k)).join('')}</tr>`).join('');
  return h + '</tbody></table></div>';
}
function ikatAkses() {
  ikatSeg();
  const c = $('#cariG'); if (c) c.oninput = () => { S.cariG = c.value; const p = c.selectionStart; lukisGuru(); const n = $('#cariG'); n.focus(); n.setSelectionRange(p, p); };
  const lukisSemula = () => { const t = $('#tbAkses'), x = t ? t.scrollLeft : 0, y = scrollY; lukisGuru(); const n = $('#tbAkses'); if (n) n.scrollLeft = x; scrollTo(0, y); };
  $$('button[data-as]').forEach(b => b.onclick = async () => {
    const d = S.guru, g = d.guru.find(x => x.email === b.dataset.em), k = b.dataset.as; if (!g) return;
    const hidup = !(g.suis && g.suis[k]);
    b.disabled = true; b.classList.add('sibuk');
    try { await akaun('tetapSuis', { email: g.email, suis: k, hidup }); await segarGuru(); toast(`${SUIS_PENDEK[k]} ${hidup ? 'dihidupkan' : 'dimatikan'} untuk ${g.nama}`); }
    catch (x) { toast(x.message, 'no'); }
    lukisSemula();
  });
  $$('select[data-ap]').forEach(s => s.onchange = async () => {
    const g = S.guru.guru.find(x => x.email === s.dataset.ap); if (!g) return;
    if (!confirm(`Tukar peranan ${g.nama} kepada ${namaPeranan(s.value)}? Akses lalai mengikut peranan baharu.`)) { s.value = g.peranan; return; }
    s.disabled = true;
    try { await akaun('tukarPeranan', { email: g.email, peranan: s.value }); await segarGuru(); toast(`${g.nama} kini ${namaPeranan(s.value)}`); }
    catch (x) { toast(x.message, 'no'); }
    lukisSemula();
  });
}
/** Panel butiran bagi seorang guru (dibuka dengan menekan nama): butiran, peranan, suis akses dan akaun. */
function panelGuru(email) {
  const d = S.guru, g = d.guru.find(x => x.email === email); if (!g) return;
  const urus = d.urus, aktif = g.status === 'aktif';
  let h = `<h3>${esc(g.nama || '(tiada nama)')}</h3><p class="sub">${esc(g.email)} &middot; ${esc(STATUS[g.status] || g.status)}${g.diri ? ' &middot; akaun anda' : ''}</p>`;
  if (urus) {
    h += `<form class="borang" id="fKemasG" novalidate><h4>Butiran</h4><div class="medan">` +
      `<label>Nama<input name="nama" value="${esc(g.nama)}" maxlength="100" required></label>` +
      `<label>Jawatan (pilihan)<input name="jawatan" value="${esc(g.jawatan)}" maxlength="80" placeholder="${esc(namaPeranan(g.peranan))}"></label>` +
      `<label>Jantina<select name="jantina"><option value="">-</option><option value="L"${g.jantina === 'L' ? ' selected' : ''}>Lelaki</option><option value="P"${g.jantina === 'P' ? ' selected' : ''}>Perempuan</option></select></label>` +
      `<label>No. IC<input name="ic" value="${esc(g.ic)}" inputmode="numeric" maxlength="14" placeholder="cth. 850101-12-5678" autocomplete="off"></label>` +
      (d.jadual.length ? `<label>Nama dalam jadual<select name="namaJadual"><option value="">Tiada dalam jadual</option>${d.jadual.map(n => `<option${n === g.namaJadual ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select></label>` : '') +
      `</div><p class="tolong">Nama yang ditukar turut ditukar dalam Kehadiran Kelas dan rekod kehadiran kelas guru ini tahun ini.</p>` +
      `<div class="alat"><button class="btn b" type="submit">Simpan butiran</button></div></form>`;
  }
  if (aktif && !g.diri) {
    h += '<h4>Peranan</h4>';
    if (d.peranan) h += `<select id="pPeranan" aria-label="Peranan">${Object.entries(PERANAN).filter(([k]) => (k !== 'admin' || d.admin) && ((k !== 'penyemak_rph' && k !== 'pk') || g.peranan === k)).map(([k, v]) => `<option value="${k}"${k === g.peranan ? ' selected' : ''}>${v}</option>`).join('')}</select>`;
    else h += `<p>${esc(namaPeranan(g.peranan))} <span class="lemah">(hanya Pengetua boleh menukar peranan)</span></p>`;
    h += '<h4>Suis akses</h4><div class="suis-l">';
    SUIS.forEach(([k, lbl, ttl]) => {
      const on = !!(g.suis && g.suis[k]);
      let kunci = '';
      if (!urus) kunci = 'Hanya PK Pentadbiran boleh menukar suis';
      else if (g.peranan === 'admin') kunci = 'Super admin sentiasa ada semua akses';
      else if (g.peranan === 'pk_pentadbiran' && !d.admin) kunci = 'Hanya super admin boleh menukar suis PK Pentadbiran';
      h += kunci ? `<span class="sw" title="${esc(kunci)}"><input type="checkbox"${on ? ' checked' : ''} disabled> ${esc(lbl)}</span>`
        : `<label class="sw" title="${esc(ttl)}"><input type="checkbox" data-suis="${k}"${on ? ' checked' : ''}> ${esc(lbl)}</label>`;
    });
    h += '</div>';
  }
  if (urus && !g.diri) {
    const b = [];
    if (aktif) b.push('<button class="btn s" type="button" data-ak="setSemulaPeranti">Set semula peranti</button>', '<button class="btn s no" type="button" data-ak="gantung">Gantung akaun</button>');
    if (g.status === 'digantung' || g.status === 'ditolak') b.push('<button class="btn s ok" type="button" data-ak="aktifkan">Aktifkan semula</button>');
    if (g.status === 'pra' || g.status === 'ditolak') b.push('<button class="btn s no" type="button" data-ak="buang">Buang daripada senarai</button>');
    if (b.length) h += `<h4>Akaun</h4><div class="alat">${b.join('')}</div>`;
    if (aktif) h += `<p class="tolong">Guru yang bertukar sekolah atau berhenti: gantung akaun supaya nama mereka kekal dalam rekod lama. Akaun yang digantung boleh diaktifkan semula.</p>`;
  }
  bukaPanel(h, p => {
    const f = $('#fKemasG', p);
    if (f) f.onsubmit = async e => {
      e.preventDefault();
      const v = k => f.elements[k] ? f.elements[k].value.trim() : '';
      const data = { email: g.email, nama: v('nama'), jawatan: v('jawatan'), jantina: v('jantina'), ic: v('ic'), kosong: [] };
      if (!data.nama) return toast('Sila isi nama.', 'no');
      if (f.elements.namaJadual) { data.namaJadual = v('namaJadual'); if (!data.namaJadual && g.namaJadual) data.kosong.push('namaJadual'); }
      if (!data.jawatan && g.jawatan) data.kosong.push('jawatan');
      if (!data.ic && g.ic) data.kosong.push('ic');
      if (data.ic === g.ic) delete data.ic;
      const bt = f.querySelector('button[type=submit]'); sibuk(bt, true);
      try {
        const j = await panggil('guruKemas', data); simpanGuru(j);
        const m = j.hasil.medan;
        toast(m.length ? 'Disimpan: ' + m.join(', ') + (j.hasil.rekod ? '. ' + j.hasil.rekod + ' rekod kehadiran turut ditukar.' : '.') : 'Tiada perubahan.');
        tutupPanel(); lukisGuru();
      } catch (x) { toast(x.message, 'no'); sibuk(bt, false); }
    };
    const sp = $('#pPeranan', p);
    if (sp) sp.onchange = async () => {
      sp.disabled = true;
      try { await akaun('tukarPeranan', { email: g.email, peranan: sp.value }); await segarGuru(); toast('Peranan dikemas kini'); lukisGuru(); panelGuru(g.email); }
      catch (x) { toast(x.message, 'no'); sp.value = g.peranan; sp.disabled = false; }
    };
    $$('input[data-suis]', p).forEach(cb => cb.onchange = async () => {
      const k = cb.dataset.suis, hidup = cb.checked, lbl = (SUIS.find(x => x[0] === k) || [])[1] || k; cb.disabled = true;
      try { await akaun('tetapSuis', { email: g.email, suis: k, hidup }); await segarGuru(); toast(`${lbl} ${hidup ? 'dihidupkan' : 'dimatikan'} untuk ${g.nama}`); lukisGuru(); panelGuru(g.email); }
      catch (x) { toast(x.message, 'no'); cb.checked = !hidup; cb.disabled = false; }
    });
    $$('[data-ak]', p).forEach(b => b.onclick = async () => {
      const x = b.dataset.ak;
      const soal = { gantung: `Gantung akaun ${g.nama}? Guru ini akan dilog keluar dari semua peranti dan tidak boleh log masuk sehingga diaktifkan semula.`, setSemulaPeranti: `Log keluar ${g.nama} dari semua peranti?`,
        buang: `Buang ${g.nama} daripada senarai guru? Tindakan ini tidak boleh dibatalkan.`, aktifkan: `Aktifkan semula akaun ${g.nama}?` }[x];
      if (!confirm(soal)) return;
      sibuk(b, true);
      try {
        if (x === 'buang') simpanGuru(await panggil('guruBuang', { email: g.email }));
        else { await akaun(x === 'gantung' ? 'tolak' : x === 'aktifkan' ? 'lulus' : x, x === 'gantung' ? { email: g.email, gantung: true } : { email: g.email }); await segarGuru(); }
        toast({ gantung: 'Akaun digantung', setSemulaPeranti: 'Peranti diset semula', buang: 'Dibuang', aktifkan: 'Akaun diaktifkan' }[x]);
        tutupPanel(); lukisGuru();
      } catch (y) { toast(y.message, 'no'); sibuk(b, false); }
    });
  });
}
const lb = (pg, n) => pg.baris[n - 2] || n;
function pratontonGuru() {
  const p = S.pg, r = p.r, bil = r.baru.length + r.ubah.length;
  let h = `<div class="kad pratonton masuk"><h3>Pratonton: ${esc(p.nama)}</h3><p class="tolong">Belum ada apa-apa yang disimpan. Semak perubahan di bawah, kemudian tekan Simpan.</p>`;
  h += `<div class="ringkas"><div><b>${r.baru.length}</b><span>guru baharu (belum mendaftar)</span></div><div><b>${r.ubah.length}</b><span>guru dikemas kini</span></div><div><b>${r.sama}</b><span>tiada perubahan</span></div><div><b class="${r.ralat.length ? 'no-t' : ''}">${r.ralat.length}</b><span>baris ada ralat</span></div></div>`;
  if (p.pad) h += `<div class="msg amb">${p.pad} No. IC kehilangan sifar di hadapan (biasanya kerana Excel) dan sudah dibetulkan. Semak semula nombor itu.</div>`;
  if (r.ralat.length) h += `<details open><summary>Ralat (${r.ralat.length}). Baris ini tidak akan disimpan.</summary><ul>${r.ralat.map(x => `<li>Baris ${lb(p, x.baris)}${x.email ? ' (' + esc(x.email) + ')' : ''}: ${esc(x.mesej)}</li>`).join('')}</ul></details>`;
  if (r.baru.length) h += `<details><summary>Guru baharu (${r.baru.length})</summary><ul>${r.baru.map(x => `<li><b>${esc(x.nama)}</b> &middot; ${esc(x.email)}${x.jawatan ? ' &middot; ' + esc(x.jawatan) : ''}${x.namaJadual ? ' &middot; jadual: ' + esc(x.namaJadual) : ''}</li>`).join('')}</ul></details>`;
  if (r.ubah.length) h += `<details open><summary>Dikemas kini (${r.ubah.length})</summary><ul>${r.ubah.map(x => `<li><b>${esc(x.nama)}</b>${x.status !== 'aktif' ? ' <span class="pill">' + esc(STATUS[x.status] || x.status) + '</span>' : ''}: <span class="beza">${x.beza.map(b => `${esc(b.label)} ${b.lama ? '<del>' + esc(b.lama) + '</del> ' : ''}<ins>${esc(b.baru)}</ins>`).join('; ')}</span></li>`).join('')}</ul></details>`;
  if (r.ubah.some(x => x.beza.some(b => b.medan === 'nama'))) h += `<p class="tolong">Nama guru yang ditukar turut ditukar dalam Kehadiran Kelas, sama seperti menukar nama dalam panel Urus.</p>`;
  h += `<div class="alat" style="margin-top:12px"><button class="btn b" type="button" id="bSimpanG"${bil ? '' : ' disabled'}>${bil ? 'Simpan ' + bil + ' perubahan' : 'Tiada perubahan untuk disimpan'}</button><button class="btn" type="button" id="bBatalG">Batal</button></div></div>`;
  return h;
}
function ikatPratontonGuru() {
  if (!S.pg) return;
  $('#bBatalG').onclick = () => { S.pg = null; lukisGuru(); };
  $('#bSimpanG').onclick = async e => {
    const b = e.currentTarget; sibuk(b, true);
    try {
      const j = await panggil('guruTerap', { rows: S.pg.rows });
      const h = j.hasil; simpanGuru(j); S.pg = null;
      toast(`Disimpan: ${h.baru} guru baharu, ${h.ubah} dikemas kini${h.gagal.length ? ', ' + h.gagal.length + ' baris tidak disimpan' : ''}.`, h.gagal.length ? 'no' : '');
      lukisGuru();
    } catch (x) { toast(x.message, 'no'); sibuk(b, false); }
  };
}
/* Guru aktif tanpa nama dalam jadual waktu: PIC sahkan sekali gus */
function kadPadan() {
  const d = S.guru;
  if (!d.jadual || !d.jadual.length) return '';
  const L = d.guru.filter(g => g.status === 'aktif' && !g.namaJadual);
  if (!L.length) return '';
  const pilihan = sel => `<option value="">Tiada dalam jadual</option>` + d.jadual.map(n => `<option${n === sel ? ' selected' : ''}>${esc(n)}</option>`).join('');
  return `<details class="kad cara" id="kPadan"${S.pg ? '' : ' open'}><summary>${L.length} guru belum disahkan nama dalam jadual waktu</summary><div class="cara-in">` +
    `<p class="tolong">Nama dalam jadual menghubungkan guru dengan kelas dan subjek dalam Headcount, Peperiksaan, Pembentukan Karakter dan Prestasi. Cadangan dibuat daripada nama yang paling hampir; betulkan jika salah.</p>` +
    `<div class="padan-l">${L.map(g => `<label><span>${esc(g.nama)}</span><select data-padan="${esc(g.email)}">${pilihan(g.cadangan || '')}</select></label>`).join('')}</div>` +
    `<button class="btn b" type="button" id="bPadan">Sahkan nama dalam jadual</button></div></details>`;
}
function ikatPadan() {
  const b = $('#bPadan'); if (!b) return;
  b.onclick = async () => {
    const padan = $$('[data-padan]').filter(s => s.value).map(s => ({ email: s.dataset.padan, nama: s.value }));
    if (!padan.length) return toast('Pilih sekurang-kurangnya satu nama.', 'no');
    const dup = padan.map(p => p.nama).filter((n, i, a) => a.indexOf(n) !== i);
    if (dup.length && !confirm('Nama jadual ' + dup[0] + ' dipilih untuk lebih daripada seorang guru. Teruskan?')) return;
    sibuk(b, true);
    try { const j = await panggil('guruPadan', { padan }); simpanGuru(j); toast(padan.length + ' nama dalam jadual disahkan.'); lukisGuru(); }
    catch (x) { toast(x.message, 'no'); sibuk(b, false); }
  };
}

/* ================= Senarai murid ================= */
async function muatMurid() {
  memuat('Memuatkan senarai murid...');
  try {
    S.murid = await panggil('murid');
    if (!S.kelasM || (S.kelasM !== '*' && !S.murid.kelas.includes(S.kelasM))) S.kelasM = S.murid.kelas[0] || '*';
    if (S.tab === 'murid') lukisMurid();
  } catch (e) { if (S.tab === 'murid') gagal(e); }
}
function lukisMurid() {
  const d = S.murid, urus = d.urus, q = S.cariM.toLowerCase();
  const semua = S.kelasM === '*';
  if (!S.pilihM) S.pilihM = new Set();
  const adaId = new Set(d.murid.map(m => m.id)); S.pilihM.forEach(id => { if (!adaId.has(id)) S.pilihM.delete(id); });
  const L = d.murid.filter(m => (semua || m.kelas === S.kelasM) && (!q || (m.nama + ' ' + m.id).toLowerCase().includes(q)));
  const ikutKelas = {}; d.murid.forEach(m => { ikutKelas[m.kelas] = (ikutKelas[m.kelas] || 0) + 1; });
  const tiadaIc = d.murid.filter(m => !m.icAda).length;
  let h = `<div class="masuk"><h2>Senarai murid</h2><p class="sub">${d.murid.length} murid dalam ${d.kelas.length} kelas, sama seperti Kehadiran Kelas.${urus ? ' Anda boleh mengemas kini senarai ini.' : ''}</p>`;
  h += `<p class="nota-rasmi">ID portal (cth. M0001) kekal walaupun murid bertukar kelas atau nama dibetulkan.${urus ? ' No. IC penuh hanya kelihatan kepada pengurus senarai murid.' : ' No. IC dipaparkan 4 digit terakhir sahaja.'}${tiadaIc ? ' ' + tiadaIc + ' murid belum ada No. IC.' : ''}</p>`;
  h += `<div class="alat"><select id="kelasM" aria-label="Kelas"><option value="*"${semua ? ' selected' : ''}>Semua kelas</option>${d.kelas.map(k => `<option value="${esc(k)}"${k === S.kelasM ? ' selected' : ''}>${esc(k)} (${ikutKelas[k] || 0})</option>`).join('')}</select>`;
  h += `<input type="search" id="cariM" placeholder="Cari nama atau ID" value="${esc(S.cariM)}" aria-label="Cari murid"><span class="sp"></span>`;
  if (urus) h += `<button class="btn b" type="button" id="bTambahM">Tambah murid</button><button class="btn" type="button" id="bTurunM">Muat turun CSV</button><label class="btn">Muat naik CSV<input type="file" id="fM" accept=".csv,text/csv" hidden></label>`;
  h += '</div>';
  if (urus) h += `<p class="tolong">Tekan <b>Edit</b> untuk mengubah nama, jantina, No. IC atau kelas seorang murid. Tandakan beberapa murid untuk memindahkan atau membuang mereka sekali gus. Untuk perubahan besar, guna CSV: id, kelas, nama, jantina, ic. Untuk murid baharu dalam CSV, biarkan lajur id kosong. No. IC kosong dalam CSV tidak memadam No. IC sedia ada. Murid yang tiada dalam fail hanya dibuang jika anda menandakan pilihan buang dalam pratonton.</p>`;
  h += kadTukar();
  if (S.pm) h += pratontonMurid();
  if (urus && S.pilihM.size) h += `<div class="pilih-bar masuk"><b>${S.pilihM.size} murid dipilih</b><label>Pindah ke <select id="pindahKe" aria-label="Pindah ke kelas"><option value="">Pilih kelas</option>${d.kelas.map(k => `<option value="${esc(k)}">${esc(k)}</option>`).join('')}</select></label><button class="btn s b" type="button" id="bPindah">Pindah</button><button class="btn s no" type="button" id="bBuangPilih">Buang</button><button class="btn s" type="button" id="bKosongPilih">Nyahpilih</button></div>`;
  const semuaDipilih = L.length && L.every(m => S.pilihM.has(m.id));
  h += L.length ? `<div class="tbw"><table><thead><tr>${urus ? `<th class="c"><input type="checkbox" id="cbSemuaM" aria-label="Pilih semua"${semuaDipilih ? ' checked' : ''}></th>` : ''}<th class="n">#</th><th>ID</th><th>Nama</th><th>Jantina</th><th class="ic">No. IC</th>${semua ? '<th>Kelas</th>' : ''}${urus ? '<th></th>' : ''}</tr></thead><tbody>` +
    L.map((m, i) => `<tr${S.pilihM.has(m.id) ? ' class="pilih"' : ''}>${urus ? `<td class="c"><input type="checkbox" data-pm="${esc(m.id)}" aria-label="Pilih ${esc(m.nama)}"${S.pilihM.has(m.id) ? ' checked' : ''}></td>` : ''}<td class="n">${i + 1}</td><td>${esc(m.id)}</td><td class="nm">${esc(m.nama)}</td><td>${esc(m.jantina)}</td><td class="ic">${m.ic ? esc(m.ic) : '<span class="pill">belum diisi</span>'}</td>${semua ? '<td>' + esc(m.kelas) + '</td>' : ''}${urus ? `<td class="c"><button class="btn s" type="button" data-em="${esc(m.id)}">Edit</button></td>` : ''}</tr>`).join('') +
    '</tbody></table></div>' : '<div class="kosong">Tiada murid.</div>';
  h += '</div>';
  $('#view').innerHTML = h;
  $('#kelasM').onchange = e => { S.kelasM = e.target.value; lukisMurid(); };
  const bt = $('#bTukarSemak'); if (bt) bt.onclick = () => semakTukar(bt);
  const c = $('#cariM'); c.oninput = () => { S.cariM = c.value; const p = c.selectionStart; lukisMurid(); const n = $('#cariM'); n.focus(); n.setSelectionRange(p, p); };
  if (!urus) return;
  $('#bTurunM').onclick = () => {
    const rows = [['id', 'kelas', 'nama', 'jantina', 'ic']];
    d.murid.forEach(m => rows.push([m.id, m.kelas, m.nama, m.jantina, m.ic]));
    muatTurun('senarai_murid_' + hariIni() + '.csv', rows);
  };
  $('#fM').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    try {
      const o = csvObjek(await bacaFail(f), ['id', 'kelas', 'nama', 'jantina', 'ic'], ['kelas', 'nama']);
      S.pm = { nama: f.name, rows: o.rows, baris: o.baris, pad: o.pad, buang: false, r: null };
      await semakMurid();
    } catch (x) { toast(x.message, 'no'); S.pm = null; lukisMurid(); }
  };
  $('#bTambahM').onclick = () => panelMurid(null);
  $$('[data-em]').forEach(b => b.onclick = () => panelMurid(b.dataset.em));
  $$('[data-pm]').forEach(cb => cb.onchange = () => { if (cb.checked) S.pilihM.add(cb.dataset.pm); else S.pilihM.delete(cb.dataset.pm); lukisMurid(); });
  const cs = $('#cbSemuaM'); if (cs) cs.onchange = () => { L.forEach(m => { if (cs.checked) S.pilihM.add(m.id); else S.pilihM.delete(m.id); }); lukisMurid(); };
  if (S.pilihM.size) {
    const ids = [...S.pilihM];
    $('#bKosongPilih').onclick = () => { S.pilihM.clear(); lukisMurid(); };
    $('#bPindah').onclick = e => {
      const k = $('#pindahKe').value; if (!k) return toast('Pilih kelas untuk dipindahkan.', 'no');
      if (!confirm(`Pindah ${ids.length} murid ke ${k}?\n\nRekod lama mereka dalam Headcount, Peperiksaan dan Pembentukan Karakter kekal di bawah kelas lama buat masa ini.`)) return;
      ubahMurid([{ jenis: 'pindah', ids, kelas: k }], e.currentTarget, `${ids.length} murid dipindahkan ke ${k}.`);
    };
    $('#bBuangPilih').onclick = e => {
      if (!confirm(`Buang ${ids.length} murid daripada senarai murid dan Kehadiran Kelas?\n\nGuna ini untuk murid yang sudah berpindah sekolah atau tamat persekolahan. ID mereka tidak akan digunakan semula.`)) return;
      ubahMurid(ids.map(id => ({ jenis: 'buang', id })), e.currentTarget, `${ids.length} murid dibuang.`);
    };
  }
  ikatPratontonMurid();
}
/* ---------- Tahap 2: tukar rekod lama kepada ID murid ---------- */
function kadTukar() {
  const m = S.mula; if (!m || !m.hak || !m.hak.tukar) return '';
  const t = (m.tukar && m.tukar.tarikh) || '';
  if (t) return `<p class="nota-rasmi">Rekod lama Headcount, Peperiksaan, Pembentukan Karakter dan Semakan Buku sudah ditukar kepada ID murid pada ${esc(t)}. <button class="btn s" type="button" id="bTukarSemak">Semak semula</button></p>`;
  return `<div class="msg amb">Rekod lama Headcount, Peperiksaan, Pembentukan Karakter dan Semakan Buku belum ditukar kepada ID murid. Selepas ditukar, rekod kekal bersama murid apabila nama dibetulkan atau murid dipindahkan kelas. <button class="btn s b" type="button" id="bTukarSemak">Semak rekod lama</button></div>`;
}
async function semakTukar(butang) {
  sibuk(butang, true);
  try { S.tk = (await panggil('tukarSemak')).tukar; panelTukar(); }
  catch (x) { toast(x.message, 'no'); }
  sibuk(butang, false);
}
function panelTukar(hasil) {
  const t = S.tk, murid = (S.murid && S.murid.murid) || [], ikutKelas = {};
  murid.forEach(x => { (ikutKelas[x.kelas] = ikutKelas[x.kelas] || []).push(x); });
  const bilTukar = t.statistik.reduce((a, x) => a + x.padan, 0);
  let h = '<h3>Tukar rekod lama kepada ID murid</h3>';
  if (hasil) h += `<div class="msg ok">${hasil.ditukar} rekod diberi ID murid.${hasil.salinan.length ? ' Salinan sandaran: ' + hasil.salinan.map(esc).join('; ') + '.' : ''}</div>`;
  h += `<p class="sub">Rekod lama dipadankan dengan murid semasa mengikut kelas dan nama. ${t.status.tarikh ? 'Kali terakhir ditukar pada ' + esc(t.status.tarikh) + '.' : 'Belum ada apa-apa yang disimpan.'}</p>`;
  h += '<div class="tbw"><table><thead><tr><th>Modul</th><th>Tab</th><th class="n">Rekod</th><th class="n">Sudah ada ID</th><th class="n">Sepadan</th><th class="n">Tidak sepadan</th></tr></thead><tbody>' +
    t.statistik.map(x => `<tr><td>${esc(x.mod)}</td><td>${esc(x.tab)}</td><td class="n">${x.jumlah}</td><td class="n">${x.sudah}</td><td class="n">${x.padan}</td><td class="n">${x.tak ? '<b class="no-t">' + x.tak + '</b>' : 0}</td></tr>`).join('') +
    '</tbody></table></div>';
  if (t.tak.length) {
    h += `<h4>Tidak sepadan (${t.tak.length}${t.takLebih ? ' + ' + t.takLebih + ' lagi' : ''})</h4><p class="tolong">Kelas dan nama ini tiada dalam senarai murid semasa, biasanya kerana murid sudah dipindahkan, namanya dibetulkan atau sudah keluar. Pilih murid yang betul, atau biarkan. Rekod yang dibiarkan tidak dipadam, cuma tidak muncul dalam senarai kelas.</p>` +
      '<div class="tbw"><table><thead><tr><th>Kelas</th><th>Nama dalam rekod</th><th class="n">Rekod</th><th>Modul</th><th>Padankan dengan</th></tr></thead><tbody>' +
      t.tak.map((x, i) => {
        const cad = x.cadangan || [], lalai = cad.length === 1 ? cad[0].id : '';
        const kl = (ikutKelas[x.kelas] || []).filter(m => !cad.some(c => c.id === m.id));
        return `<tr><td>${esc(x.kelas)}</td><td class="nm">${esc(x.nama)}</td><td class="n">${x.bil}</td><td>${x.mod.map(esc).join(', ')}</td><td><select data-tk="${i}" aria-label="Padankan ${esc(x.nama)}"><option value="">Biarkan</option>` +
          (cad.length ? `<optgroup label="Nama sama">${cad.map(c => `<option value="${esc(c.id)}"${c.id === lalai ? ' selected' : ''}>${esc(c.nama)} (${esc(c.kelas)}, ${esc(c.id)})</option>`).join('')}</optgroup>` : '') +
          (kl.length ? `<optgroup label="Murid ${esc(x.kelas)}">${kl.map(c => `<option value="${esc(c.id)}">${esc(c.nama)} (${esc(c.id)})</option>`).join('')}</optgroup>` : '') +
          '</select></td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  h += `<div class="alat" style="margin-top:12px"><button class="btn b" type="button" id="bTukarTerap"${bilTukar || t.tak.length ? '' : ' disabled'}>Tukar sekarang</button><span class="lemah">${bilTukar} rekod sepadan${t.tak.length ? ', ditambah padanan yang anda pilih' : ''}. Salinan sandaran setiap tab yang berubah dibuat dahulu.</span></div>`;
  bukaPanel(h, p => {
    const b = $('#bTukarTerap', p); if (!b) return;
    b.onclick = async () => {
      const pilih = {};
      p.querySelectorAll('select[data-tk]').forEach(sl => { pilih[t.tak[Number(sl.dataset.tk)].kunci] = sl.value; });
      const dipadan = Object.values(pilih).filter(Boolean).length;
      const soal = 'Tukar rekod lama kepada ID murid?\n\n' + bilTukar + ' rekod sepadan' + (dipadan ? ' dan ' + dipadan + ' padanan pilihan anda' : '') +
        ' akan diberi ID murid. Salinan sandaran setiap tab yang berubah dibuat dahulu dalam Google Sheet yang sama.';
      if (!confirm(soal)) return;
      sibuk(b, true);
      try {
        const j = await panggil('tukarTerap', { pilih });
        S.tk = j.tukar; S.mula.tukar = j.tukar.status;
        toast(j.hasil.ditukar + ' rekod diberi ID murid.');
        lukisMurid(); panelTukar(j.hasil);
      } catch (x) { toast(x.message, 'no'); sibuk(b, false); }
    };
  });
}
async function ubahMurid(ops, butang, mesej) {
  sibuk(butang, true);
  try {
    const j = await panggil('muridUbah', { ops });
    S.murid = { murid: j.murid, kelas: j.kelas, urus: j.urus };
    S.pilihM = new Set(); tutupPanel(); toast(mesej); lukisMurid();
    return true;
  } catch (x) { toast(x.message, 'no'); sibuk(butang, false); return false; }
}
/** Panel Edit (id) atau Tambah murid (id = null). */
function panelMurid(id) {
  const d = S.murid, m = id ? d.murid.find(x => x.id === id) : null; if (id && !m) return;
  const kelasLalai = m ? m.kelas : (S.kelasM !== '*' ? S.kelasM : '');
  let h = `<h3>${m ? esc(m.nama) : 'Tambah murid'}</h3><p class="sub">${m ? 'ID ' + esc(m.id) + ' &middot; ' + esc(m.kelas) : 'Murid baharu diberi ID portal secara automatik.'}</p>` +
    `<form class="borang" id="fMurid" novalidate><div class="medan">` +
    `<label>Nama<input name="nama" value="${esc(m ? m.nama : '')}" maxlength="120" required></label>` +
    `<label>Kelas<select name="kelas"><option value="">Pilih kelas</option>${d.kelas.map(k => `<option value="${esc(k)}"${k === kelasLalai ? ' selected' : ''}>${esc(k)}</option>`).join('')}</select></label>` +
    `<label>Jantina<select name="jantina">${m ? '' : '<option value="">Kesan daripada nama</option>'}<option value="L"${m && m.jantina === 'L' ? ' selected' : ''}>L</option><option value="P"${m && m.jantina === 'P' ? ' selected' : ''}>P</option></select></label>` +
    `<label>No. IC<input name="ic" value="${esc(m ? m.ic : '')}" inputmode="numeric" maxlength="14" placeholder="cth. 120101-12-1234" autocomplete="off"></label>` +
    `</div><p class="tolong" id="notaTukar" hidden>Rekod lama murid ini dalam Headcount, Peperiksaan dan Pembentukan Karakter kekal di bawah kelas atau nama lama buat masa ini.</p>` +
    `<div class="alat"><button class="btn b" type="submit">${m ? 'Simpan' : 'Tambah'}</button>${m ? '<span class="sp"></span><button class="btn s no" type="button" id="bBuangM">Buang murid</button>' : ''}</div></form>` +
    (m ? '' : '<p class="tolong">Untuk kelas baharu, tambah kelas dalam Kehadiran Kelas dahulu atau guna muat naik CSV.</p>');
  bukaPanel(h, p => {
    const f = $('#fMurid', p), v = k => f.elements[k].value.trim();
    if (m) f.oninput = f.onchange = () => { $('#notaTukar', p).hidden = !(v('kelas') !== m.kelas || v('nama').toUpperCase().replace(/\s+/g, ' ') !== m.nama.toUpperCase()); };
    f.onsubmit = async e => {
      e.preventDefault();
      const nama = v('nama'), kelas = v('kelas'), jantina = v('jantina'), ic = v('ic');
      if (!nama) return toast('Sila isi nama.', 'no');
      if (!kelas) return toast('Sila pilih kelas.', 'no');
      const bt = f.querySelector('button[type=submit]');
      if (!m) return ubahMurid([{ jenis: 'tambah', kelas, nama, jantina, ic }], bt, `${nama.toUpperCase()} ditambah ke ${kelas}.`);
      const op = { jenis: 'kemas', id: m.id };
      if (nama !== m.nama) op.nama = nama;
      if (jantina !== m.jantina) op.jantina = jantina;
      if (kelas !== m.kelas) op.kelas = kelas;
      if (ic !== m.ic) { if (ic) op.ic = ic; else op.icKosong = true; }
      if (Object.keys(op).length === 2) { tutupPanel(); return toast('Tiada perubahan.'); }
      ubahMurid([op], bt, kelas !== m.kelas ? `${m.nama} dipindahkan ke ${kelas}.` : `${m.nama} dikemas kini.`);
    };
    const bb = $('#bBuangM', p);
    if (bb) bb.onclick = () => {
      if (!confirm(`Buang ${m.nama} (${m.kelas}) daripada senarai murid dan Kehadiran Kelas?\n\nGuna ini untuk murid yang sudah berpindah sekolah atau tamat persekolahan. ID ${m.id} tidak akan digunakan semula.`)) return;
      ubahMurid([{ jenis: 'buang', id: m.id }], bb, `${m.nama} dibuang.`);
    };
  });
}
async function semakMurid() {
  memuat('Menyemak ' + S.pm.nama + '...');
  try { S.pm.r = (await panggil('muridSemak', { rows: S.pm.rows, buang: S.pm.buang })).rancang; }
  catch (x) { toast(x.message, 'no'); S.pm = null; }
  lukisMurid();
}
function pratontonMurid() {
  const p = S.pm, r = p.r; if (!r) return '';
  const bil = r.baru.length + r.ubah.length + r.pindah.length + r.buang.length;
  const nama = x => `<b>${esc(x.nama)}</b> (${esc(x.id || 'baharu')})`;
  let h = `<div class="kad pratonton masuk"><h3>Pratonton: ${esc(p.nama)}</h3><p class="tolong">Belum ada apa-apa yang disimpan. Semak perubahan di bawah, kemudian tekan Simpan.</p>`;
  h += `<div class="ringkas"><div><b>${r.baru.length}</b><span>murid baharu</span></div><div><b>${r.ubah.length}</b><span>dikemas kini</span></div><div><b>${r.pindah.length}</b><span>pindah kelas</span></div><div><b class="${r.buang.length ? 'no-t' : ''}">${r.buang.length}</b><span>dibuang</span></div><div><b>${r.sama}</b><span>tiada perubahan</span></div><div><b class="${r.ralat.length ? 'no-t' : ''}">${r.ralat.length}</b><span>baris ada ralat</span></div></div>`;
  h += `<label class="cb"><input type="checkbox" id="cbBuang"${p.buang ? ' checked' : ''}> Buang murid yang tiada dalam fail ini (contohnya murid yang sudah berpindah sekolah)</label>`;
  if (p.pad) h += `<div class="msg amb">${p.pad} No. IC kehilangan sifar di hadapan (biasanya kerana Excel) dan sudah dibetulkan. Semak semula nombor itu.</div>`;
  if (r.kelasBaru.length) h += `<div class="msg amb">Kelas baharu akan ditambah ke Kehadiran Kelas: ${r.kelasBaru.map(esc).join(', ')}. Pastikan ejaan kelas betul.</div>`;
  if (r.ralat.length) h += `<details open><summary>Ralat (${r.ralat.length}). Baris ini tidak akan disimpan.</summary><ul>${r.ralat.map(x => `<li>Baris ${lb(p, x.baris)}${x.nama ? ' (' + esc(x.nama) + ')' : ''}: ${esc(x.mesej)}</li>`).join('')}</ul></details>`;
  if (r.buang.length) h += `<details open><summary>Akan dibuang (${r.buang.length})</summary><ul>${r.buang.map(x => `<li>${nama(x)} &middot; ${esc(x.kelas)}</li>`).join('')}</ul></details>`;
  if (r.pindah.length) h += `<details><summary>Pindah kelas (${r.pindah.length})</summary><ul>${r.pindah.map(x => `<li>${nama(x)}: ${esc(x.kelasLama)} &rarr; <b>${esc(x.kelas)}</b>${x.beza.length ? ' <span class="beza">(' + x.beza.map(b => esc(b.label) + ' <ins>' + esc(b.baru) + '</ins>').join('; ') + ')</span>' : ''}</li>`).join('')}</ul></details>`;
  if (r.ubah.length) h += `<details><summary>Dikemas kini (${r.ubah.length})</summary><ul>${r.ubah.map(x => `<li>${nama(x)} &middot; ${esc(x.kelas)}: <span class="beza">${x.beza.map(b => `${esc(b.label)} ${b.lama ? '<del>' + esc(b.lama) + '</del> ' : ''}<ins>${esc(b.baru)}</ins>`).join('; ')}</span></li>`).join('')}</ul></details>`;
  if (r.baru.length) h += `<details><summary>Murid baharu (${r.baru.length})</summary><ul>${r.baru.map(x => `<li><b>${esc(x.nama)}</b> &middot; ${esc(x.kelas)} &middot; ${esc(x.jantina)}</li>`).join('')}</ul></details>`;
  if (r.pindah.length || r.ubah.some(x => x.beza.some(b => b.medan === 'nama')))
    h += `<p class="tolong">Untuk murid yang berpindah kelas atau namanya dibetulkan, rekod lama dalam Headcount, Peperiksaan dan Pembentukan Karakter masih di bawah kelas atau nama lama buat masa ini.</p>`;
  h += `<div class="alat" style="margin-top:12px"><button class="btn b" type="button" id="bSimpanM"${bil ? '' : ' disabled'}>${bil ? 'Simpan ' + bil + ' perubahan' : 'Tiada perubahan untuk disimpan'}</button><button class="btn" type="button" id="bBatalM">Batal</button></div></div>`;
  return h;
}
function ikatPratontonMurid() {
  if (!S.pm || !S.pm.r) return;
  $('#cbBuang').onchange = e => { S.pm.buang = e.target.checked; semakMurid(); };
  $('#bBatalM').onclick = () => { S.pm = null; lukisMurid(); };
  $('#bSimpanM').onclick = async e => {
    const b = e.currentTarget, r = S.pm.r;
    if (r.buang.length && !confirm(r.buang.length + ' murid akan dibuang daripada senarai murid dan Kehadiran Kelas. Teruskan?')) return;
    sibuk(b, true);
    try {
      const j = await panggil('muridTerap', { rows: S.pm.rows, buang: S.pm.buang });
      const h = j.hasil; S.murid = { murid: j.murid, kelas: j.kelas, urus: j.urus }; S.pm = null;
      toast(`Disimpan: ${h.baru} baharu, ${h.ubah} dikemas kini, ${h.pindah} pindah kelas, ${h.buang} dibuang${h.gagal.length ? ', ' + h.gagal.length + ' baris tidak disimpan' : ''}.`, h.gagal.length ? 'no' : '');
      lukisMurid();
    } catch (x) { toast(x.message, 'no'); sibuk(b, false); }
  };
}

/* ================= Jadual kelas ================= */
function cacheJadual(v) {
  try { if (v) localStorage.setItem(CACHE_JADUAL, JSON.stringify(v)); else return JSON.parse(localStorage.getItem(CACHE_JADUAL) || 'null'); } catch (e) { return null; }
}
async function muatJadual() {
  memuat('Memuatkan jadual kelas...');
  try {
    const c = cacheJadual();
    const j = await panggil('jadual', { stamp: c && c.stamp ? c.stamp : '' });
    let data = null;
    if (j.sama && c) data = c.data;
    else { data = j.data ? JSON.parse(j.data) : null; if (data && j.stamp) cacheJadual({ stamp: j.stamp, data }); }
    S.jd = { urus: j.urus, ada: j.ada, data };
    bina();
    if (S.tab === 'jadual') lukisJadual();
  } catch (e) { if (S.tab === 'jadual') gagal(e); }
}
function bina() {
  S.M = null; S.jRalat = '';
  const d = S.jd && S.jd.data; if (!d) return;
  const x = d.xml || d.pdfX; if (!x) return;
  try { S.M = Parse.buildModel(x, d.xl); } catch (e) { S.jRalat = 'Jadual tidak dapat dibaca: ' + e.message; }
}
const jam = m => m == null || isNaN(m) ? '' : Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0');
function grid(M, mod, id) {
  const sched = mod === 'kelas' ? M.cSched[id] : M.tSched[id];
  if (!sched) return '<div class="kosong">Tiada jadual.</div>';
  const nmG = tid => (M.tById[tid] ? M.tById[tid].name : '');
  const nmK = cid => (M.cById[cid] ? M.cById[cid].name : '');
  let h = '<div class="jw"><table><thead><tr><th></th>' + M.periods.map(p => `<th>${esc(p.name || p.n)}<small>${esc(jam(p.start))}${p.end ? '-' + esc(jam(p.end)) : ''}</small></th>`).join('') + '</tr></thead><tbody>';
  for (let d = 0; d < 5; d++) {
    h += `<tr><td class="hari">${esc(Parse.DAY_NAME[d])}</td>`;
    M.periods.forEach(p => {
      const lids = sched[d].get(p.n) || [];
      h += '<td>' + lids.map(lid => {
        const L = M.lessons[lid]; if (!L) return '';
        const s = M.sById[L.subjectId], sj = s ? (s.short || s.name) : '';
        const lain = mod === 'kelas' ? L.teacherIds.map(nmG).filter(Boolean).join(', ') : L.classIds.map(nmK).filter(Boolean).join(', ');
        return `<span class="sl" title="${esc(s ? s.name : '')}"><b>${esc(sj)}</b>${lain ? '<span>' + esc(lain) + '</span>' : ''}</span>`;
      }).join('') + '</td>';
    });
    h += '</tr>';
  }
  return h + '</tbody></table></div>';
}
function lukisJadual() {
  const j = S.jd, M = S.M, d = j.data;
  let h = `<div class="masuk"><h2>Jadual kelas</h2><p class="sub">Jadual waktu yang sama digunakan oleh Jadual Relief.${j.urus ? ' Anda boleh memuat naik jadual baharu.' : ' Hanya pengurus relief boleh memuat naik jadual baharu.'}</p>`;
  if (!j.ada) h += '<div class="msg amb">Jadual Relief belum dipasang dalam pelayan portal.</div>';
  if (S.jRalat) h += `<div class="msg no">${esc(S.jRalat)}</div>`;
  if (j.urus) h += kadMuatNaik();
  if (M) {
    const L = S.jMod === 'kelas' ? M.classes.map(c => [c.id, c.name]) : M.teachers.map(t => [t.id, t.name]);
    L.sort((a, b) => String(a[1]).localeCompare(String(b[1]), 'ms', { numeric: true }));
    if (!L.some(x => x[0] === S.jPilih)) S.jPilih = L.length ? L[0][0] : '';
    const fail = [];
    if (d.xmlName) fail.push('XML ' + d.xmlName + (d.xmlAt ? ' (' + d.xmlAt + ')' : ''));
    else if (d.pdfMeta && d.pdfMeta.t) fail.push('PDF ' + d.pdfMeta.t + (d.pdfMeta.tAt ? ' (' + d.pdfMeta.tAt + ')' : ''));
    if (d.xlName) fail.push('Excel ' + d.xlName + (d.xlAt ? ' (' + d.xlAt + ')' : ''));
    h += `<p class="sumber">${M.classes.length} kelas, ${M.teachers.length} guru, ${M.periods.length} waktu sehari.${fail.length ? ' Fail: ' + fail.map(esc).join('; ') + '.' : ''}</p>`;
    h += `<div class="alat"><select id="jMod" aria-label="Lihat mengikut"><option value="kelas"${S.jMod === 'kelas' ? ' selected' : ''}>Ikut kelas</option><option value="guru"${S.jMod === 'guru' ? ' selected' : ''}>Ikut guru</option></select>`;
    h += `<select id="jPilih" aria-label="${S.jMod === 'kelas' ? 'Kelas' : 'Guru'}">${L.map(x => `<option value="${esc(x[0])}"${x[0] === S.jPilih ? ' selected' : ''}>${esc(x[1])}</option>`).join('')}</select><span class="sp"></span><button class="btn" type="button" id="bCetak">Cetak</button></div>`;
    h += S.jPilih ? grid(M, S.jMod, S.jPilih) : '<div class="kosong">Tiada data.</div>';
  } else if (!S.jRalat) h += '<div class="kosong">Jadual waktu belum dimuat naik.</div>';
  h += '</div>';
  $('#view').innerHTML = h;
  if (M) {
    $('#jMod').onchange = e => { S.jMod = e.target.value; S.jPilih = ''; lukisJadual(); };
    $('#jPilih').onchange = e => { S.jPilih = e.target.value; lukisJadual(); };
    $('#bCetak').onclick = () => window.print();
  }
  if (j.urus) ikatMuatNaik();
}

/* ---------- muat naik jadual (pengurus relief) ---------- */
const SLOT = [['xl', 'Fail Excel (xlsx)', 'Eksport Excel aSc dengan sheet Lessons, Classes, Teachers.', '.xlsx'],
  ['pt', 'PDF jadual guru', 'Cetakan jadual semua guru daripada aSc.', '.pdf,application/pdf'],
  ['pc', 'PDF jadual kelas', 'Cetakan jadual semua kelas daripada aSc.', '.pdf,application/pdf'],
  ['xml', 'Fail XML aSc (pilihan)', 'Jika ada, XML digunakan dan PDF tidak diperlukan.', '.xml,text/xml']];
function kadMuatNaik() {
  const u = S.up;
  let h = `<details class="kad cara"${u.hasil || Object.keys(u.f).length ? ' open' : ''}><summary>Muat naik jadual waktu baharu</summary><div class="cara-in">`;
  h += `<p class="tolong">Pilih fail yang dicetak daripada aSc Timetables, sama seperti dalam Jadual Relief. Jadual hanya disimpan selepas anda menyemak pratonton dan menekan Simpan. Selepas disimpan, Jadual Relief turut menggunakan jadual ini.</p><div class="upl">`;
  SLOT.forEach(([k, n, t, acc]) => { h += `<label class="${u.f[k] ? 'ada' : ''}">${esc(n)}<small>${u.f[k] ? esc(u.f[k].name) : esc(t)}</small><input type="file" data-slot="${k}" accept="${acc}"></label>`; });
  h += '</div>';
  if (u.ralat) h += `<div class="msg no">${esc(u.ralat)}</div>`;
  if (u.busy) h += `<div class="msg amb">${esc(u.busy)}</div>`;
  h += `<div class="alat"><button class="btn b" type="button" id="bSemakJ"${u.busy ? ' disabled' : ''}>Semak fail</button>${Object.keys(u.f).length ? '<button class="btn" type="button" id="bKosongJ">Kosongkan</button>' : ''}</div>`;
  if (u.hasil) h += pratontonJadual();
  return h + '</div></details>';
}
function ikatMuatNaik() {
  $$('[data-slot]').forEach(i => i.onchange = () => { const f = i.files[0]; if (f) S.up.f[i.dataset.slot] = f; S.up.hasil = null; S.up.ralat = ''; lukisJadual(); });
  const k = $('#bKosongJ'); if (k) k.onclick = () => { S.up = { f: {}, hasil: null, ralat: '' }; lukisJadual(); };
  $('#bSemakJ').onclick = () => semakJadual();
  const s = $('#bSimpanJ'); if (s) s.onclick = () => simpanJadual(s);
}
function loadScript(src) {
  return new Promise((res, rej) => { const sc = document.createElement('script'); sc.src = src; sc.onload = res; sc.onerror = () => rej(new Error('Tidak dapat memuat pembaca PDF.')); document.head.appendChild(sc); });
}
async function pdfLib() {
  if (!window['pdfjs-dist/build/pdf']) await loadScript(PDFJS_CDN + 'pdf.min.js');
  if (!window.pdfjsWorker) await loadScript(PDFJS_CDN + 'pdf.worker.min.js');
  const lib = window['pdfjs-dist/build/pdf'];
  if (!lib) throw new Error('Pembaca PDF tidak dapat dimuatkan dalam pelayar ini.');
  return lib;
}
async function bacaPdf(file) {
  const lib = await pdfLib();
  const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), disableFontFace: true, isEvalSupported: false, verbosity: 0 }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    pages.push(await PdfImport.extractPage(lib, await doc.getPage(i)));
    S.up.busy = 'Membaca ' + file.name + ' (halaman ' + i + ' daripada ' + doc.numPages + ')';
    const m = $('.upl + .msg.amb, .msg.amb'); if (m && S.tab === 'jadual') m.textContent = S.up.busy;
    await new Promise(r => setTimeout(r, 0));
  }
  return pages;
}
function jenisPdf(pg) {
  const txt = pg.items.map(t => t.s).join(' ');
  if (/Class teacher/i.test(txt)) return 'C';
  if (/Teacher\s+\S/.test(txt)) return 'T';
  return '';
}
async function semakJadual() {
  const u = S.up, f = u.f;
  u.ralat = ''; u.hasil = null;
  if (!f.xl) { u.ralat = 'Pilih fail Excel (xlsx) dahulu.'; return lukisJadual(); }
  if (!f.xml && !f.pt) { u.ralat = 'Pilih PDF jadual guru (dan PDF jadual kelas), atau fail XML aSc.'; return lukisJadual(); }
  u.busy = 'Membaca fail...'; lukisJadual();
  try {
    const at = new Date().toLocaleString('ms-MY');
    const xl = await Parse.readXlsx(await f.xl.arrayBuffer());
    const o = { xl, xlName: f.xl.name, xlAt: at, xml: null, pdfX: null, pdfIssues: [], pdfMeta: { t: '', tAt: '', c: '', cAt: '' }, xmlName: '', xmlAt: '' };
    let x, rep = null, cp = null;
    if (f.xml) {
      x = Parse.parseXml(Parse.decodeBytes(await f.xml.arrayBuffer()));
      o.xml = x; o.xmlName = f.xml.name; o.xmlAt = at;
    } else {
      const ctx = {
        classShorts: xl.Classes.rows.map(r => r['Short']).filter(Boolean),
        classNames: xl.Classes.rows.map(r => Parse.norm(r['Class'])).filter(Boolean),
        subjectKeys: new Set((xl.Subjects ? xl.Subjects.rows : []).flatMap(r => [PdfImport.compact(r['Short']), PdfImport.compact(r['Subject'])]).filter(Boolean))
      };
      const pt = await bacaPdf(f.pt);
      if (jenisPdf(pt[0]) !== 'T') throw new Error(f.pt.name + ' bukan PDF jadual guru daripada aSc Timetables.');
      o.pdfMeta.t = f.pt.name; o.pdfMeta.tAt = at;
      if (f.pc) {
        const pc = await bacaPdf(f.pc);
        if (jenisPdf(pc[0]) !== 'C') throw new Error(f.pc.name + ' bukan PDF jadual kelas daripada aSc Timetables.');
        cp = pc.map(pg => PdfImport.readClassPage(pg, ctx)).filter(Boolean);
        o.pdfMeta.c = f.pc.name; o.pdfMeta.cAt = at;
      }
      const tp = pt.map(pg => PdfImport.readTeacherPage(pg, ctx)).filter(Boolean);
      const r = PdfImport.buildFromPdf(Parse, tp, cp, xl);
      x = r.x; rep = r.rep; o.pdfX = x;
    }
    const M = Parse.buildModel(x, xl);
    let issues = Parse.crosscheck(M, x, xl);
    if (!f.xml && rep) { o.pdfIssues = PdfImport.pdfIssues(Parse, M, rep, cp); issues = issues.concat(o.pdfIssues); }
    u.hasil = { o, M, issues };
  } catch (e) { u.ralat = e.message; }
  u.busy = '';
  lukisJadual();
}
function bilPelajaran(M) { return Object.keys(M.lessonDays).length; }
function pratontonJadual() {
  const { M, issues } = S.up.hasil, L = S.M;
  const nm = A => new Set(A.map(t => t.name));
  const gBaru = L ? M.teachers.filter(t => !nm(L.teachers).has(t.name)).map(t => t.name) : [];
  const gHilang = L ? L.teachers.filter(t => !nm(M.teachers).has(t.name)).map(t => t.name) : [];
  const kBaru = L ? M.classes.filter(c => !nm(L.classes).has(c.name)).map(c => c.name) : [];
  const kHilang = L ? L.classes.filter(c => !nm(M.classes).has(c.name)).map(c => c.name) : [];
  const ralat = issues.filter(i => i.level === 'error'), amaran = issues.filter(i => i.level === 'warn');
  const lajur = (n, a, b) => `<div><b>${a}</b><span>${n}${L ? ' (kini ' + b + ')' : ''}</span></div>`;
  let h = `<div class="pratonton"><h3>Pratonton jadual baharu</h3><div class="ringkas">${lajur('guru', M.teachers.length, L ? L.teachers.length : 0)}${lajur('kelas', M.classes.length, L ? L.classes.length : 0)}${lajur('pelajaran', bilPelajaran(M), L ? bilPelajaran(L) : 0)}<div><b class="${ralat.length ? 'no-t' : ''}">${ralat.length}</b><span>ralat semakan</span></div></div>`;
  const senarai = (t, A) => A.length ? `<details><summary>${t} (${A.length})</summary><ul>${A.map(n => '<li>' + esc(n) + '</li>').join('')}</ul></details>` : '';
  h += senarai('Guru baharu dalam jadual', gBaru) + senarai('Guru tiada lagi dalam jadual', gHilang) + senarai('Kelas baharu', kBaru) + senarai('Kelas tiada lagi', kHilang);
  if (ralat.length || amaran.length) h += `<details${ralat.length ? ' open' : ''}><summary>Semakan fail (${ralat.length} ralat, ${amaran.length} amaran)</summary><ul>${ralat.concat(amaran).map(i => `<li><b>${i.level === 'error' ? 'Ralat' : 'Amaran'}:</b> ${esc(i.title)}${i.items && i.items.length ? ' (' + i.items.length + ')' : ''}</li>`).join('')}</ul></details>`;
  if (gHilang.length) h += `<p class="tolong">Guru yang tiada lagi dalam jadual masih boleh log masuk portal. Nama dalam jadual mereka perlu disahkan semula di Senarai guru jika ejaan berubah.</p>`;
  h += `<div class="alat"><button class="btn b" type="button" id="bSimpanJ">Simpan jadual ini</button></div></div>`;
  return h;
}
function ringkasanJadual(M, o, issues) {
  try {
    const tn = id => (M.tById[id] ? M.tById[id].name : '');
    const per = {}; Object.keys(M.lessonDays).forEach(lid => { per[lid] = Object.values(M.lessonDays[lid]).reduce((a, s) => a + (s ? s.size : 0), 0); });
    const ajar = t => { let n = 0; M.tSched[t.id].forEach(day => day.forEach(lids => { if (lids.some(l => M.lessons[l] && M.lessons[l].classIds.length)) n++; })); return n; };
    return {
      files: [['PDF jadual guru', o.pdfMeta.t || '', o.pdfMeta.tAt || ''], ['PDF jadual kelas', o.pdfMeta.c || '', o.pdfMeta.cAt || ''], ['Excel (xlsx)', o.xlName || '', o.xlAt || ''], ['XML aSc', o.xmlName || '', o.xmlAt || '']].filter(f => f[1]),
      teachers: M.teachers.map(t => [t.name, t.short || '', ajar(t), t.timeoff ? t.timeoff.size : 0]),
      classes: M.classes.map(c => [c.name, c.short || '', tn(c.teacherId)]),
      lessons: Object.keys(M.lessons).filter(lid => per[lid]).map(lid => { const L = M.lessons[lid], sj = M.sById[L.subjectId]; return [sj ? sj.name : '', L.classIds.map(id => M.cById[id] ? M.cById[id].name : '').join(', '), L.teacherIds.map(tn).join(', '), per[lid]]; }),
      issues: issues.map(i => [i.level === 'error' ? 'Ralat' : (i.level === 'warn' ? 'Amaran' : 'OK'), i.title, (i.items || []).length])
    };
  } catch (e) { return null; }
}
async function simpanJadual(b) {
  const { o, M, issues } = S.up.hasil;
  const ralat = issues.filter(i => i.level === 'error').length;
  if (!confirm((ralat ? 'Semakan menemui ' + ralat + ' ralat. ' : '') + 'Simpan jadual baharu? Jadual Relief turut akan menggunakan jadual ini.')) return;
  sibuk(b, true);
  try {
    const json = JSON.stringify({ xml: o.xml, pdfX: o.pdfX, pdfIssues: o.pdfIssues, pdfMeta: o.pdfMeta, xl: o.xl, xmlName: o.xmlName, xlName: o.xlName, xmlAt: o.xmlAt, xlAt: o.xlAt });
    const meta = ringkasanJadual(M, o, issues);
    if (!meta) throw new Error('Ringkasan jadual tidak dapat dibina daripada fail ini, jadi jadual tidak disimpan. Cuba muat naik di Jadual Relief.');
    await panggil('simpan', { key: 'rg.data', json, meta, base: null }, 'relief');
    try { await panggil('jadualSegar'); } catch (e) {}
    try { localStorage.removeItem(CACHE_JADUAL); } catch (e) {}
    S.up = { f: {}, hasil: null, ralat: '' };
    toast('Jadual baharu disimpan. Jadual Relief turut dikemas kini.');
    await muatJadual();
  } catch (x) { toast(x.message, 'no'); sibuk(b, false); }
}

/* ---------- mula ---------- */
async function mula() {
  if (!token) return keRuangGuru();
  $('#bTema').onclick = () => {
    const el = document.documentElement, gelap = el.dataset.theme ? el.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
    el.dataset.theme = gelap ? 'light' : 'dark'; try { localStorage.setItem('smklajau-tema', el.dataset.theme); } catch (e) {}
  };
  $$('#tabs button').forEach(b => b.onclick = () => tukarTab(b.dataset.tab));
  addEventListener('storage', e => { if (e.key === 'smklajau-tema') { if (e.newValue) document.documentElement.dataset.theme = e.newValue; else delete document.documentElement.dataset.theme; } });
  addEventListener('hashchange', () => { const t = location.hash.slice(1); if (t && t !== S.tab) tukarTab(t); });
  try {
    S.mula = await panggil('mula');
    $('#hSub').textContent = S.mula.saya.nama || '';
    tukarTab(location.hash.slice(1));
  } catch (e) { gagal(e); }
}
mula();
})();
