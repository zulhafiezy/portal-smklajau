/* Portal SMK Lajau: sambungan Penjana Jadual Relief ke pelayan portal.
 * 1. Semak log masuk Ruang Guru (token rg_token).
 * 2. Muat data relief daripada pelayan dan dapatkan akses (urus atau lihat sahaja).
 *    Guru biasa hanya menerima jadual yang sudah diterbitkan (js/lihat.js).
 * 3. Untuk pengurus relief, sediakan google.script.run tiruan supaya kod relief asal berjalan tanpa diubah banyak:
 *    loadAll, pollChanges dan saveKey dihantar ke pelayan portal (tindakan 'relief').
 * 4. Muatkan skrip relief mengikut turutan. */
(function () {
'use strict';
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
// Pengurus relief: aplikasi penuh + butang terbit. Guru biasa: paparan jadual terbit sahaja.
const SKRIP_URUS = ['js/parse.js', 'js/engine.js', 'js/pdfbaca.js', 'js/app.js', 'js/terbit.js'];
const SKRIP_LIHAT = ['js/lihat.js'];
const VERSI = '5';
// ?lihat=1 : pengurus melihat halaman seperti guru biasa
const MOD = /[?&]lihat=1/.test(location.search) ? 'lihat' : '';
let SKRIP = SKRIP_URUS;

const token = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();
function keRuangGuru() {
  try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {}
  location.replace('../');
}
function stampsTempatan() { try { return JSON.parse(localStorage.getItem('rf:rg.stamps') || '{}'); } catch (e) { return {}; } }

async function panggil(aksi, data) {
  data = Object.assign({ mod: MOD }, data || {});
  const r = await fetch(API_URL, {
    method: 'POST', redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify(Object.assign({ tindakan: 'relief', aksi, token }, data))
  });
  let j;
  try { j = await r.json(); } catch (e) { throw new Error('Pelayan tidak memberi jawapan yang sah. Cuba lagi.'); }
  if (!j.ok) {
    if (j.kod === 'perlu_masuk' || j.kod === 'tidak_aktif') { keRuangGuru(); throw new Error(j.mesej || 'Sila log masuk.'); }
    if (j.kod === 'tiada_tindakan' || j.kod === 'tiada_relief') throw Object.assign(new Error('Pelayan portal belum dikemas kini untuk Jadual Relief. Tampal Relief.gs dan Kod.gs baharu dalam Apps Script, kemudian deploy versi baharu.'), { kod: j.kod });
    throw Object.assign(new Error(j.mesej || 'Ralat pelayan.'), { kod: j.kod });
  }
  return j;
}

/* google.script.run tiruan (hanya tiga fungsi yang digunakan oleh halaman relief) */
let hasilAwal = null; // jawapan 'muat' semasa halaman dibuka, digunakan sekali oleh loadAll
function runner() {
  let ok = () => {}, gagal = () => {};
  const jalan = p => { p.then(v => ok(v), e => gagal(e)); };
  const r = {
    withSuccessHandler(f) { ok = f; return r; },
    withFailureHandler(f) { gagal = f; return r; },
    loadAll(stamps) {
      if (hasilAwal) { const h = hasilAwal; hasilAwal = null; return jalan(Promise.resolve(h)); }
      jalan(panggil('muat', { stamps }).then(bersih));
    },
    pollChanges(stamps) {
      jalan(panggil('semak', { stamps }).then(j => {
        tukarAkses(j.boleh);
        if (j.stampTerbit != null) window.dispatchEvent(new CustomEvent('rf-terbit', { detail: j.stampTerbit }));
        return bersih(j);
      }));
    },
    saveKey(key, json, meta, base) { jalan(panggil('simpan', { key, json, meta, base }).then(j => ({ stamp: j.stamp, merged: j.merged }))); }
  };
  return r;
}
const bersih = j => ({ stamps: j.stamps || {}, values: j.values || {} });
window.google = window.google || {};
window.google.script = { get run() { return runner(); } };

/* Jika akses ditukar oleh PK Pentadbiran semasa halaman dibuka, muat semula halaman. */
function tukarAkses(boleh) {
  if (typeof boleh !== 'boolean' || boleh === !window.RELIEF_RO) return;
  location.reload();
}

function muatSkrip(i) {
  if (i >= SKRIP.length) { document.documentElement.classList.remove('rf-memuat'); return; }
  const s = document.createElement('script');
  s.src = SKRIP[i] + '?v=' + VERSI;
  s.onload = () => muatSkrip(i + 1);
  s.onerror = () => gagalMula('Fail halaman tidak dapat dimuatkan (' + SKRIP[i] + '). Semak sambungan internet dan cuba lagi.');
  document.body.appendChild(s);
}
function gagalMula(mesej) {
  const el = document.getElementById('rfMula');
  if (!el) return;
  el.hidden = false;
  const m = document.getElementById('rfMemuat'); if (m) m.hidden = true;
  el.querySelector('p').textContent = mesej;
}

async function mula() {
  if (!token) { keRuangGuru(); return; }
  try {
    const j = await panggil('muat', { stamps: stampsTempatan(), mod: MOD });
    window.RELIEF_RO = !j.boleh;
    window.RELIEF_NAMA = j.nama || '';
    window.__rf = { panggil, boleh: !!j.boleh, nama: j.nama || '', mula: j };
    if (window.RELIEF_RO || MOD === 'lihat') {
      document.documentElement.classList.add('rf-ro');
      SKRIP = SKRIP_LIHAT;
    } else hasilAwal = bersih(j);
    muatSkrip(0);
  } catch (e) {
    if (e.kod !== 'perlu_masuk') gagalMula(e.message || String(e));
  }
}
document.addEventListener('DOMContentLoaded', () => {
  const b = document.getElementById('rfCuba'); if (b) b.onclick = () => location.reload();
  mula();
});
})();
