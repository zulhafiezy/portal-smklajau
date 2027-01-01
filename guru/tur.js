/* Portal SMK Lajau: panduan (tutorial) ringkas bagi setiap sistem dalam Ruang Guru.
 * - Dipapar kali pertama guru membuka sesuatu sistem. Butang Langkau dan kotak "Jangan tunjuk lagi".
 * - Langkah tambahan bagi guru yang memegang peranan sistem itu (cth. Urus aktiviti), disimpan dengan kunci
 *   berasingan seperti 'aktiviti:urus'. Guru yang mendapat peranan kemudian hanya melihat langkah baharu.
 * - Butang ? dalam setiap sistem membuka semula panduan.
 * - "Jangan tunjuk lagi" disimpan dalam akaun guru (pelayan: tindakan turModul), jadi tidak berulang pada peranti lain.
 */
(function () {
  'use strict';
  var API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
  var KUNCI_SAH = /^[a-z]{2,20}(:[a-z]{2,20})?$/;

  /* ---------- kandungan panduan ---------- */
  var TABS = function (t) { return '#tabs [data-tab="' + t + '"]'; };
  var PANTAS = function () { var v = q('#view'); return !!v && v.children.length > 0 && !v.querySelector('.muat'); };
  var DATA = {
    aktiviti: {
      nama: 'Aktiviti dan OPR', sedia: PANTAS,
      langkah: [
        { t: 'Aktiviti dan OPR', d: 'Senarai aktiviti sekolah dan status OPR setiap aktiviti. Panduan ini mengambil masa kurang seminit.' },
        { el: TABS('saya'), t: 'Aktiviti saya', d: 'Aktiviti yang anda urus atau sertai. OPR yang perlu anda isi ditanda di sini.' },
        { el: TABS('semua'), t: 'Semua aktiviti', d: 'Semua aktiviti sekolah tahun ini, dengan status OPR dan surat aktiviti.' },
        { el: '#view .ak', t: 'Isi OPR', d: 'Tekan aktiviti untuk membuka butirannya. Selepas aktiviti selesai, isi OPR dan muat naik gambar. Tandakan Papar di laman awam jika mahu aktiviti itu dikongsi di laman sekolah.' }
      ],
      peranan: [{
        kunci: 'urus', ada: TABS('ringkasan'), nama: 'Urus aktiviti',
        langkah: [
          { el: TABS('ringkasan'), t: 'Ringkasan OPR', d: 'Status OPR semua aktiviti mengikut unit, termasuk OPR yang lewat.' },
          { el: TABS('tetapan'), t: 'Tetapan', d: 'Tambah aktiviti atau import dari Excel, dan tetapkan peraturan OPR.' },
          { t: 'Semak OPR', d: 'OPR yang dihantar guru menunggu semakan anda. Tekan Terima dan papar bagi aktiviti yang guru minta dipaparkan di laman awam.' }
        ]
      }]
    },
    buku: {
      nama: 'Semakan Buku', sedia: PANTAS,
      langkah: [
        { t: 'Semakan Buku', d: 'Rekod semakan buku latihan murid bagi kelas yang anda ajar.' },
        { el: TABS('kelas'), t: 'Kelas saya', d: 'Kelas yang anda ajar. Buka kelas untuk menanda murid yang sudah atau belum menghantar buku.' },
        { el: TABS('saya'), t: 'Semakan biasa', d: 'Mulakan semakan baharu dan isi grid semakan mengikut bab.' },
        { el: TABS('rekod'), t: 'Rekod kelas', d: 'Semakan yang sudah dibuat dan murid yang belum menghantar.' }
      ],
      peranan: [{
        kunci: 'pantau', ada: TABS('pantau'), nama: 'Pantau buku',
        langkah: [{ el: TABS('pantau'), t: 'Pantau', d: 'Semakan mengikut guru, dan guru yang belum membuat semakan.' }]
      }]
    },
    erph: {
      nama: 'e-RPH', sedia: PANTAS,
      langkah: [
        { t: 'e-RPH', d: 'Status hantaran RPH anda dari Google Classroom bagi setiap minggu.' },
        { el: TABS('saya'), t: 'RPH saya', d: 'RPH minggu ini dan minggu lepas. Hijau bermaksud sudah dihantar.' },
        { el: '#view [data-x="segerak"]', t: 'Kemas kini', d: 'Baru hantar di Classroom? Tekan butang ini untuk membaca status terkini.' }
      ],
      peranan: [{
        kunci: 'semak', ada: TABS('semakan'), nama: 'Semak RPH',
        langkah: [
          { el: TABS('semakan'), t: 'Semakan RPH', d: 'RPH guru yang menunggu semakan anda.' },
          { el: TABS('rekod'), t: 'Rekod', d: 'Rekod mingguan dan ringkasan hantaran setiap guru.' }
        ]
      }, {
        kunci: 'urus', ada: TABS('tetapan'), nama: 'Tetapan e-RPH',
        langkah: [{ el: TABS('tetapan'), t: 'Tetapan e-RPH', d: 'Sambungan ke Google Classroom, senarai guru dan siapa boleh melihat semakan.' }]
      }]
    },
    headcount: {
      nama: 'Headcount', sedia: PANTAS,
      langkah: [
        { t: 'Headcount', d: 'Sasaran dan pencapaian murid bagi subjek yang anda ajar.' },
        { el: TABS('kelas'), t: 'Kelas saya', d: 'Isi TOV, ETR dan markah peperiksaan bagi kelas anda. Tambah kelas lain jika perlu.' },
        { el: TABS('analisis'), t: 'Analisis', d: 'GP mata pelajaran, taburan gred dan GPS mengikut tingkatan.' }
      ],
      peranan: [{
        kunci: 'urus', ada: TABS('tetapan'), nama: 'Urus headcount',
        langkah: [{ el: TABS('tetapan'), t: 'Tetapan headcount', d: 'Tahun, subjek, lajur, julat gred dan tingkatan setiap kelas.' }]
      }]
    },
    kantin: {
      nama: 'Kantin', sedia: PANTAS,
      langkah: [
        { t: 'Kantin', d: 'Aduan tentang kantin sekolah. Aduan anda dibaca oleh guru yang mengurus kantin.' },
        { el: '#view .borang-p', t: 'Hantar aduan', d: 'Pilih jenis aduan, tulis butiran dan tambah gambar jika ada. Status aduan anda dipapar di bawah.' }
      ],
      peranan: [{
        kunci: 'urus', ada: TABS('periksa'), nama: 'Urus kantin',
        langkah: [
          { el: TABS('periksa'), t: 'Pemeriksaan', d: 'Isi borang pemeriksaan kantin. Item yang tidak patuh menjadi tindakan susulan.' },
          { el: TABS('susulan'), t: 'Tindakan susulan', d: 'Perkara yang masih terbuka sehingga diselesaikan oleh pengusaha kantin.' },
          { el: TABS('pengendali'), t: 'Pengendali makanan', d: 'Senarai pengendali dengan tarikh suntikan dan latihan.' },
          { el: TABS('aduan'), t: 'Aduan', d: 'Aduan daripada guru. Tukar status selepas diambil tindakan.' },
          { el: TABS('laporan'), t: 'Laporan', d: 'Laporan bulanan dan trend skor pemeriksaan.' }
        ]
      }]
    },
    karakter: {
      nama: 'Pembentukan Karakter', sedia: PANTAS,
      langkah: [
        { t: 'Pembentukan Karakter', d: 'Laporan harian sesi pembentukan karakter yang anda kendalikan.' },
        { el: TABS('harian'), t: 'Laporan harian', d: 'Isi laporan sesi hari ini dan skor pemerhatian murid. Laporan yang perlu diisi dipapar di atas.' }
      ],
      peranan: [{
        kunci: 'kelas', ada: TABS('kelas'), nama: 'Laporan murid',
        langkah: [{ el: TABS('kelas'), t: 'Laporan murid', d: 'Taburan skor murid bagi kelas anda.' }]
      }, {
        kunci: 'urus', ada: TABS('pantau'), nama: 'Urus karakter',
        langkah: [
          { el: TABS('pantau'), t: 'Pantau', d: 'Laporan yang belum diisi mengikut guru.' },
          { el: TABS('tetapan'), t: 'Tetapan', d: 'Sesi laporan, teras dan nilai, skala pemerhatian, tingkatan dan tarikh tiada sesi.' }
        ]
      }]
    },
    keceriaan: {
      nama: 'Keceriaan Kelas', sedia: PANTAS,
      langkah: [
        { t: 'Keceriaan Kelas', d: 'Penilaian keceriaan kelas setiap minggu.' },
        { el: TABS('nilai'), t: 'Penilaian', d: 'Kelas yang perlu anda nilai minggu ini, jika anda penilai.' },
        { el: TABS('keputusan'), t: 'Keputusan', d: 'Kedudukan kelas dan markah kelas anda.' },
        { el: TABS('jadual'), t: 'Jadual penilai', d: 'Siapa menilai kelas mana bagi setiap minggu.' }
      ],
      peranan: [{
        kunci: 'sejarah', ada: TABS('sejarah'), nama: 'Sejarah',
        langkah: [{ el: TABS('sejarah'), t: 'Sejarah', d: 'Keputusan minggu-minggu lepas dan kekerapan setiap kelas.' }]
      }, {
        kunci: 'urus', ada: TABS('tetapan'), nama: 'Urus keceriaan',
        langkah: [{ el: TABS('tetapan'), t: 'Tetapan', d: 'Item penilaian dan penilai. Umumkan keputusan dari sini.' }]
      }]
    },
    peperiksaan: {
      nama: 'Peperiksaan', sedia: PANTAS,
      langkah: [
        { t: 'Peperiksaan', d: 'Isi markah peperiksaan bagi subjek dan kelas yang anda ajar.' },
        { el: TABS('isi'), t: 'Isi markah', d: 'Pilih peperiksaan, kelas dan subjek, kemudian isi markah. Markah disimpan secara automatik.' }
      ],
      peranan: [{
        kunci: 'kelas', ada: TABS('keputusan'), nama: 'Keputusan kelas',
        langkah: [{ el: TABS('keputusan'), t: 'Keputusan kelas', d: 'Keputusan semua subjek, kedudukan murid dan status isian markah.' }]
      }, {
        kunci: 'semua', ada: TABS('analisis'), nama: 'Analisis',
        langkah: [{ el: TABS('analisis'), t: 'Analisis', d: 'GPMP, GPK, GPS dan murid terbaik.' }]
      }, {
        kunci: 'urus', ada: TABS('tetapan'), nama: 'Urus peperiksaan',
        langkah: [{ el: TABS('tetapan'), t: 'Tetapan peperiksaan', d: 'Peperiksaan, subjek, tingkatan dan guru kelas. Salin markah ke Headcount dari sini.' }]
      }]
    },
    prestasi: {
      nama: 'Prestasi Guru', sedia: PANTAS,
      langkah: [
        { t: 'Prestasi Guru', d: 'Penunjuk prestasi anda daripada sistem lain dalam portal, seperti kehadiran, e-RPH dan OPR.' },
        { el: TABS('saya'), t: 'Prestasi saya', d: 'Ringkasan mengikut bulan. Hanya anda dan pentadbir yang boleh melihat prestasi anda.' }
      ],
      peranan: [{
        kunci: 'akses', ada: TABS('guru'), nama: 'Lihat prestasi guru',
        langkah: [
          { el: TABS('hari'), t: 'Hari ini', d: 'Kehadiran dan waktu yang belum direkod bagi semua guru hari ini.' },
          { el: TABS('guru'), t: 'Prestasi guru', d: 'Prestasi setiap guru mengikut bulan.' }
        ]
      }, {
        kunci: 'urus', ada: TABS('tetapan'), nama: 'Tetapan prestasi',
        langkah: [{ el: TABS('tetapan'), t: 'Tetapan Prestasi', d: 'Wajaran skor, had warna dan siapa boleh melihat prestasi semua guru.' }]
      }]
    },
    data: {
      nama: 'Pangkalan Data', sedia: PANTAS,
      langkah: [
        { t: 'Pangkalan Data', d: 'Data asas sekolah yang dikongsi oleh semua sistem.' },
        { el: TABS('guru'), t: 'Senarai guru', d: 'Nama, jawatan dan peranan semua guru.' },
        { el: TABS('murid'), t: 'Senarai murid', d: 'Murid mengikut kelas.' },
        { el: TABS('jadual'), t: 'Jadual kelas', d: 'Jadual waktu daripada aSc yang digunakan oleh Kehadiran Kelas dan Jadual Relief.' }
      ],
      peranan: [{
        kunci: 'urus', ada: '#view [data-urus]', nama: 'Urus guru',
        langkah: [{ el: '#view [data-urus]', t: 'Urus guru', d: 'Tekan baris guru untuk meluluskan akaun, menukar peranan atau menghidupkan suis sistem.' }]
      }]
    },
    kelas: {
      nama: 'Kehadiran Kelas',
      sedia: function () { var g = q('#global-loading'); return (!g || g.classList.contains('hidden')) && lihat(q('#select-kelas')); },
      langkah: [
        { t: 'Kehadiran Kelas', d: 'Rekod kehadiran anda masuk ke kelas dan kehadiran murid, bagi setiap waktu.' },
        { el: '#select-kelas', t: 'Pilih kelas', d: 'Pilih kelas yang anda masuk. Nama anda sudah diisi daripada akaun Ruang Guru.' },
        { el: '#period-buttons-container', t: 'Pilih waktu', d: 'Tekan waktu pengajaran. Waktu mengikut jadual anda ditanda terlebih dahulu.' },
        { el: '#loc-btn-class', t: 'Lokasi', d: 'Bilik darjah, atau Tempat Lain jika kelas di makmal atau padang.' },
        { el: '#student-list-container', t: 'Murid tidak hadir', d: 'Tekan nama murid yang tidak hadir. Murid lain dikira hadir.' },
        { el: '#guru-form button[type="submit"]', t: 'Sahkan', d: 'Tekan Sahkan Kehadiran Saya untuk menyimpan.' },
        { el: '#btn-tab-gk', t: 'Guru Kelas', d: 'Guru kelas boleh menyemak dan membetulkan kehadiran murid kelasnya di sini.' }
      ],
      peranan: [{
        kunci: 'admin', ada: '#btn-tab-admin', nama: 'Pentadbiran',
        langkah: [{ el: '#btn-tab-admin', t: 'Pentadbiran', d: 'Kehadiran hari ini, analisis, laporan, pengumuman dan tetapan Kehadiran Kelas.' }]
      }]
    },
    relief: {
      nama: 'Jadual Relief',
      sedia: function () { var m = q('#rfMemuat'); return (!m || !lihat(m)) && (!!q('.rf-saya,.rf-jadual,#view .empty') || !!q('#tabs [data-tab]')); },
      langkah: [
        { t: 'Jadual Relief', d: 'Jadual relief yang diterbitkan oleh pengurus relief.' },
        { el: '.rf-saya', t: 'Relief anda', d: 'Relief anda pada tarikh ini. Pilih nama anda sekali sahaja jika diminta.' },
        { el: '.rf-nav', t: 'Tukar tarikh', d: 'Anak panah membuka jadual hari lain yang sudah diterbitkan.' },
        { el: '.rf-jadual', t: 'Jadual penuh', d: 'Jadual relief seluruh sekolah. Muat turun PDF jika perlu dicetak.' }
      ],
      peranan: [{
        kunci: 'urus', ada: '#tabs [data-tab="relief"]', nama: 'Urus relief',
        langkah: [
          { el: '#chips', t: 'Guru tidak hadir', d: 'Pilih guru yang tidak hadir. Relief dijana secara automatik.' },
          { el: '#absentList', t: 'Sebab dan waktu', d: 'Tetapkan sebab dan waktu tidak hadir bagi setiap guru.' },
          { el: '#result', t: 'Jadual dijana', d: 'Semak guru ganti. Tukar atau kunci guru ganti jika perlu.' },
          { el: '#rfTerbit', t: 'Simpan dan terbitkan', d: 'Guru hanya melihat jadual selepas anda tekan Simpan & Terbitkan.' },
          { el: '#tabs [data-tab="tetapan"]', t: 'Tetapan', d: 'Guru yang boleh relief, had relief sehari dan subjek yang tidak perlu relief.' },
          { el: '#tabs [data-tab="rekod"]', t: 'Rekod', d: 'Rekod relief terkumpul bagi setiap guru.' },
          { el: '#dataBtn', t: 'Data jadual', d: 'Muat naik fail jadual waktu aSc apabila jadual berubah.' }
        ]
      }]
    },

    /* bahagian dalam halaman Ruang Guru */
    takwim: {
      nama: 'Takwim Sekolah', sedia: function () { return !!q('#tkIsi .tkBar'); },
      langkah: [
        { t: 'Takwim Sekolah', d: 'Minggu persekolahan, cuti, peperiksaan dan acara sekolah. Sistem lain mengikut takwim ini.' },
        { el: '#tkIsi .tkBar .seg', t: 'Paparan', d: 'Bulan, Senarai atau Pengumuman sekolah.' },
        { el: '#tkIsi .tkLeg', t: 'Warna', d: 'Maksud setiap warna pada takwim.' }
      ],
      peranan: [{
        kunci: 'urus', ada: '#tkIsi [data-tk="tambah"],#tkIsi [data-tk="umTambah"]', nama: 'Urus takwim',
        langkah: [
          { el: '#tkIsi [data-tk="tambah"],#tkIsi [data-tk="umTambah"]', t: 'Tambah tarikh', d: 'Tambah cuti, peperiksaan atau acara. Tekan tarikh pada takwim untuk mengubahnya.' },
          { el: '#tkIsi .tkSm', t: 'Semakan takwim', d: 'Bahagian takwim yang belum diisi. Tanda Tiada jika bahagian itu tiada pada tahun ini.' }
        ]
      }]
    },
    maklum: {
      nama: 'Maklum balas', sedia: function () { return !!q('#mbIsi .kad,#mbIsi .seg'); },
      langkah: [
        { t: 'Maklum balas', d: 'Hantar cadangan, masalah atau ralat tentang portal ini.' },
        { el: '#mbIsi .mbF', t: 'Hantar maklum balas', d: 'Pilih jenis dan sistem, tulis tajuk dan butiran. Tangkapan skrin membantu kami memahami masalah.' },
        { el: '#mbIsi .mbS', t: 'Maklum balas saya', d: 'Status dan jawapan bagi maklum balas yang anda hantar.' }
      ],
      peranan: [{
        kunci: 'urus', ada: '#mbIsi [data-mb="tab"]', nama: 'Baca maklum balas',
        langkah: [{ el: '#mbIsi [data-mb="tab"]', t: 'Semua maklum balas', d: 'Maklum balas daripada semua guru. Buka untuk menukar status dan menjawab.' }]
      }]
    },
    hadir: {
      nama: 'Kehadiran saya', sedia: function () { var s = q('#sejarah'); return !!s && s.children.length > 0 && !s.querySelector('.muat'); },
      langkah: [
        { t: 'Kehadiran saya', d: 'Rekod clock in dan clock out anda bagi 31 hari lepas.' },
        { el: '#sejarah', t: 'Rekod anda', d: 'Masa masuk dan keluar setiap hari. Hari lewat ditanda.' }
      ]
    },
    hadirguru: {
      nama: 'Kehadiran guru', sedia: function () { return !!q('#hgSenarai') && q('#hgSenarai').children.length > 0; },
      langkah: [
        { t: 'Kehadiran guru', d: 'Siapa sudah clock in, lewat atau belum hadir.' },
        { el: '#hgTarikh', t: 'Tarikh', d: 'Pilih tarikh lain untuk melihat kehadiran hari itu.' },
        { el: '#hgRing', t: 'Ringkasan', d: 'Bilangan guru hadir, lewat dan belum hadir.' },
        { el: '#hHadirGuru .tabs', t: 'Tapis', d: 'Tunjuk semua guru, yang belum hadir atau yang lewat sahaja.' },
        { el: '#hgCsv', t: 'Muat turun', d: 'Simpan senarai sebagai fail CSV untuk dibuka dalam Excel.' }
      ]
    },
    tetapan: {
      nama: 'Tetapan', sedia: function () { return lihat(q('#fTetapan')); },
      langkah: [
        { t: 'Tetapan portal', d: 'Perubahan di sini berkuat kuasa serta-merta untuk semua guru.' },
        { el: '#fTetapan .kad', t: 'Kehadiran guru', d: 'Masa lewat dan had GPS untuk clock in.' },
        { el: '#fTetapan .petaK', t: 'Lokasi sekolah', d: 'Seret penanda untuk menetapkan pusat sekolah.' },
        { el: '#kLaju', t: 'Kelajuan pelayan', d: 'Permintaan yang paling perlahan dalam 7 hari terakhir.' },
        { el: '#kFoto', t: 'Gambar laman awam', d: 'Tukar gambar pada laman utama sekolah. Tekan gambar untuk menanda kedudukan wajah.' }
      ]
    }
  };

  /* ---------- alat kecil ---------- */
  function q(s) { try { return document.querySelector(s); } catch (e) { return null; } }
  function lihat(e) { return !!e && e.getClientRects().length > 0 && !e.closest('[hidden]'); }
  function ls(k, v) { try { if (v === undefined) return localStorage.getItem(k); if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch (e) { return null; } }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch (e) { return null; } }
  function json(s, lalai) { try { var v = JSON.parse(s); return v == null ? lalai : v; } catch (e) { return lalai; } }
  function token() { return ls('rg_token') || ''; }
  function saya() { var c = json(ls('rg_c_saya'), null); return c && c.d ? c.d : null; }
  function bersih(L) { return (Array.isArray(L) ? L : []).map(String).filter(function (k) { return KUNCI_SAH.test(k); }); }
  function api(data) {
    data.token = token();
    return fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(data) })
      .then(function (r) { return r.json(); }).then(function (j) { if (!j || !j.ok) throw new Error((j && j.mesej) || 'Ralat'); return j; });
  }

  /* ---------- senarai panduan yang sudah selesai ---------- */
  var muatSelesai = null;
  function setempat() {
    var p = saya(), o = json(ls('rg_turm'), null), L = [];
    if (p && Array.isArray(p.turModul)) L = L.concat(p.turModul);
    if (o && p && o.e === p.email) L = L.concat(o.L || []);
    return bersih(L);
  }
  function selesai() {
    if (saya()) return Promise.resolve(setempat());
    if (!token()) return Promise.resolve(null);
    if (!muatSelesai) muatSelesai = api({ tindakan: 'turModul', aksi: 'senarai' }).then(function (j) { return bersih(j.turModul); }).catch(function () { return null; });
    return muatSelesai;
  }
  function sesi() { return bersih(json(ss('rg_turm_s'), [])); }
  function simpan(kunci, kekal) {
    if (!kunci.length) return;
    if (!kekal) { ss('rg_turm_s', JSON.stringify(sesi().concat(kunci))); return; }
    var p = saya();
    if (p) {
      ls('rg_turm', JSON.stringify({ e: p.email, L: bersih(setempat().concat(kunci)) }));
      var c = json(ls('rg_c_saya'), null);
      if (c && c.d) { c.d.turModul = bersih((c.d.turModul || []).concat(kunci)); ls('rg_c_saya', JSON.stringify(c)); }
    }
    if (muatSelesai) muatSelesai = muatSelesai.then(function (L) { return L ? L.concat(kunci) : L; });
    if (token()) api({ tindakan: 'turModul', aksi: 'selesai', kunci: kunci }).catch(function () {});
  }

  /* ---------- paparan ---------- */
  var CSS = '' +
    '.rgt{position:fixed;inset:0;z-index:9990;font-family:inherit}' +
    '.rgtSp{position:fixed;border-radius:14px;box-shadow:0 0 0 9999px rgba(15,20,40,.62);transition:all .28s ease;pointer-events:none;outline:2px solid rgba(255,255,255,.9);outline-offset:2px}' +
    '.rgtSp.kosong{outline:0}' +
    '.rgtK{--k:#fff;--t:#17203a;--l:#5b6478;--g:#d9deea;--b:#21409a;position:fixed;width:min(360px,calc(100vw - 24px));background:var(--k);color:var(--t);border-radius:18px;padding:16px 18px;box-shadow:0 18px 50px rgba(0,0,0,.3);transition:top .28s ease,left .28s ease;box-sizing:border-box;text-align:left}' +
    ':root[data-theme=dark] .rgtK{--k:#1a2236;--t:#eef1f8;--l:#aab3c8;--g:#34405c;--b:#7d9bff}' +
    '@media (prefers-color-scheme:dark){:root:not([data-theme=light]) .rgtK{--k:#1a2236;--t:#eef1f8;--l:#aab3c8;--g:#34405c;--b:#7d9bff}}' +
    '.rgtK h3{margin:4px 0 6px;font-size:17px;line-height:1.3;color:var(--t)}.rgtK p{margin:0 0 12px;font-size:14px;line-height:1.5;color:var(--l)}' +
    '.rgtN{font-size:12px;font-weight:700;color:var(--b)}' +
    '.rgtJ{display:flex;align-items:center;gap:8px;font-size:13px;color:var(--l);margin:0 0 12px;cursor:pointer}.rgtJ input{width:auto;margin:0;accent-color:var(--b)}' +
    '.rgtB{display:flex;align-items:center;gap:6px}.rgtB .sp{flex:1}' +
    '.rgtB button{font:inherit;font-size:13px;font-weight:700;border-radius:10px;padding:8px 12px;border:1px solid var(--g);background:transparent;color:var(--t);cursor:pointer}' +
    '.rgtB button.u{background:var(--b);border-color:var(--b);color:#fff}' +
    '.rgtB button:focus-visible{outline:2px solid var(--b);outline-offset:2px}' +
    '.rgtQ{-webkit-appearance:none;appearance:none;box-sizing:border-box;flex:none;width:36px;height:36px;border-radius:10px;border:1px solid rgba(255,255,255,.20);background:rgba(255,255,255,.09);color:inherit;font:700 18px/1 system-ui,sans-serif;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;padding:0;margin:0;touch-action:manipulation}' +
    '.rgtQ:focus-visible{outline:2px solid currentColor;outline-offset:2px}' +
    '.rgtQ:active{background:rgba(255,255,255,.24)}' +
    '@media (hover:hover) and (pointer:fine){.rgtQ:hover{background:rgba(255,255,255,.20)}}' +
    '.rgtQ.rgtQ-relief{width:34px;height:34px;font-size:16px}' +
    '@media (prefers-reduced-motion:reduce){.rgtSp,.rgtK{transition:none}}';
  var akar = null, L = [], I = 0, kunciKini = [], modulKini = '', gayaSedia = false;
  // Gaya butang bantuan mesti tersedia walaupun panduan sudah selesai / Jangan tunjuk lagi.
  // Jangan bina dialog semata-mata untuk memasang CSS.
  function pastikanGaya() {
    if (gayaSedia) return;
    var st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    gayaSedia = true;
  }
  function bina() {
    if (akar) return;
    pastikanGaya();
    akar = document.createElement('div'); akar.className = 'rgt'; akar.hidden = true;
    akar.innerHTML = '<div class="rgtSp"></div><div class="rgtK" role="dialog" aria-modal="true" aria-labelledby="rgtT"><span class="rgtN"></span><h3 id="rgtT"></h3><p></p>' +
      '<label class="rgtJ"><input type="checkbox" checked> Jangan tunjuk lagi</label>' +
      '<div class="rgtB"><button type="button" data-r="langkau">Langkau</button><span class="sp"></span><button type="button" data-r="kembali">Kembali</button><button type="button" class="u" data-r="terus">Seterusnya</button></div></div>';
    document.body.appendChild(akar);
    akar.addEventListener('click', function (e) {
      var b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === 'langkau') tamat(false);
      else if (b.dataset.r === 'kembali') pergi(I - 1);
      else if (I >= L.length - 1) tamat(false); else pergi(I + 1);
    });
  }
  function $k(s) { return akar.querySelector(s); }
  function elLangkah(x) {
    if (!x.el) return null;
    var S; try { S = document.querySelectorAll(x.el); } catch (e) { return null; }
    for (var i = 0; i < S.length; i++) if (lihat(S[i])) return S[i];
    return null;
  }
  function pergi(i) {
    I = Math.max(0, Math.min(i, L.length - 1)); var x = L[I];
    $k('.rgtN').textContent = (I + 1) + ' / ' + L.length; $k('h3').textContent = x.t; $k('p').textContent = x.d;
    $k('[data-r="kembali"]').hidden = I === 0; $k('[data-r="terus"]').textContent = I === L.length - 1 ? 'Selesai' : 'Seterusnya';
    $k('[data-r="langkau"]').hidden = I === L.length - 1;
    var e = elLangkah(x);
    if (e) {
      var r = e.getBoundingClientRect();
      if (r.top < 70 || r.bottom > innerHeight - 40) e.scrollIntoView({ block: r.height > innerHeight * 0.6 ? 'start' : 'center', inline: 'nearest', behavior: 'smooth' });
      else if (r.left < 0 || r.right > innerWidth) e.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
    letak(); setTimeout(letak, 380); setTimeout(letak, 800);
    $k('[data-r="terus"]').focus({ preventScroll: true });
  }
  function letak() {
    if (!akar || akar.hidden) return;
    var x = L[I], e = x && elLangkah(x), sp = $k('.rgtSp'), k = $k('.rgtK'), W = innerWidth, H = innerHeight, kw = k.offsetWidth, kh = k.offsetHeight;
    if (!e) { sp.className = 'rgtSp kosong'; sp.style.cssText = 'left:' + W / 2 + 'px;top:' + H / 2 + 'px;width:0;height:0'; k.style.left = Math.max(12, (W - kw) / 2) + 'px'; k.style.top = Math.max(12, (H - kh) / 2) + 'px'; return; }
    var r = e.getBoundingClientRect(), p = 6, t = Math.max(4, r.top - p), b = Math.min(H - 4, r.bottom + p), Lf, T;
    sp.className = 'rgtSp'; sp.style.cssText = 'left:' + (r.left - p) + 'px;top:' + t + 'px;width:' + (r.width + 2 * p) + 'px;height:' + Math.max(0, b - t) + 'px';
    if (H - b > kh + 16) { T = b + 12; Lf = r.left; }
    else if (t > kh + 16) { T = t - kh - 12; Lf = r.left; }
    else { T = H - kh - 12; Lf = (W - kw) / 2; }
    k.style.left = Math.min(Math.max(12, Lf), W - kw - 12) + 'px'; k.style.top = Math.max(12, T) + 'px';
  }
  function kekunci(e) {
    if (e.key === 'Escape') tamat(false);
    else if (e.key === 'ArrowRight') $k('[data-r="terus"]').click();
    else if (e.key === 'ArrowLeft' && I > 0) pergi(I - 1);
  }
  function gulung() { if (akar && !akar.hidden) requestAnimationFrame(letak); }
  function buka(langkah, kunci, modul) {
    bina(); L = langkah; kunciKini = kunci; modulKini = modul; I = 0;
    $k('.rgtJ input').checked = true; akar.hidden = false;
    document.addEventListener('keydown', kekunci); addEventListener('resize', letak); addEventListener('scroll', gulung, { passive: true });
    pergi(0);
  }
  function tamat(tanpaSimpan) {
    if (!akar || akar.hidden) return;
    akar.hidden = true; document.removeEventListener('keydown', kekunci); removeEventListener('resize', letak); removeEventListener('scroll', gulung);
    if (tanpaSimpan !== true) simpan(kunciKini, $k('.rgtJ input').checked);
    kunciKini = []; modulKini = '';
  }

  /* ---------- susun langkah ---------- */
  function susun(modul, sudah, paksa) {
    var D = DATA[modul]; if (!D) return null;
    var out = [], kunci = [], asasBaru = paksa || sudah.indexOf(modul) < 0;
    var ada = function (x) { return !x.el || !!elLangkah(x); };
    if (asasBaru) { D.langkah.filter(ada).forEach(function (x) { out.push(x); }); kunci.push(modul); }
    (D.peranan || []).forEach(function (r) {
      var k = modul + ':' + r.kunci;
      if (!q(r.ada) || !elLangkah({ el: r.ada })) return;
      if (!paksa && sudah.indexOf(k) >= 0) return;
      var Lr = r.langkah.filter(ada); if (!Lr.length) return;
      if (!asasBaru && !out.length) out.push({ t: 'Akses baharu: ' + r.nama, d: 'Anda kini boleh menggunakan bahagian ' + r.nama + ' dalam ' + D.nama + '. Lihat apa yang baharu.' });
      out = out.concat(Lr); kunci.push(k);
    });
    if (!out.length) return null;
    var tanya = q('.rgtQ');
    if (tanya && lihat(tanya)) out.push({ el: '.rgtQ', t: 'Buka semula panduan', d: 'Tekan butang ? bila-bila masa untuk melihat panduan ini semula.' });
    else if (q('#hUtama')) out.push({ t: 'Buka semula panduan', d: 'Semua panduan boleh dibuka semula dari Akaun saya.' });
    return { langkah: out, kunci: kunci };
  }

  /* tunggu halaman siap (data dimuat), kemudian buka panduan jika belum selesai */
  var tunggu = 0;
  function mula(modul, pilihan) {
    pilihan = pilihan || {};
    var D = DATA[modul]; if (!D || !token()) return;
    if (akar && !akar.hidden) return;
    clearTimeout(tunggu);
    var cuba = 0, stabil = 0;
    (function semak() {
      if (pilihan.halaman && !pilihan.halaman()) return;
      var siap = false; try { siap = D.sedia(); } catch (e) {}
      if (siap) stabil++; else stabil = 0;
      if (stabil < 2) { if (++cuba < 60) tunggu = setTimeout(semak, 400); return; }
      if (pilihan.paksa) { var s = susun(modul, [], true); if (s) buka(s.langkah, s.kunci, modul); return; }
      selesai().then(function (sudah) {
        if (!sudah) return;
        if (pilihan.halaman && !pilihan.halaman()) return;
        var s = susun(modul, sudah.concat(sesi()), false);
        if (s && (!akar || akar.hidden)) buka(s.langkah, s.kunci, modul);
      });
    })();
  }

  /* butang ? pada kepala halaman sistem */
  function butang(modul) {
    pastikanGaya();
    if (q('.rgtQ')) return;
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rgtQ'; b.textContent = '?';
    b.title = 'Panduan'; b.setAttribute('aria-label', 'Tunjuk panduan ' + DATA[modul].nama);
    b.onclick = function () { mula(modul, { paksa: true }); };
    var tema = q('.top-in #bTema'), topIn = q('.top-in'), rf = q('.status-row'), kk = q('header.kepala-modul .flex.items-center');
    if (tema) tema.parentNode.insertBefore(b, tema);
    else if (rf) { b.classList.add('rgtQ-relief'); rf.insertBefore(b, rf.children[1] || null); }
    else if (topIn) topIn.appendChild(b);
    else if (kk) kk.appendChild(b);
    else return;
  }

  window.Tur = {
    data: DATA,
    mula: mula,
    tutup: function () { clearTimeout(tunggu); tamat(true); },
    aktif: function () { return !!akar && !akar.hidden; },
    /* Ruang Guru: selaraskan senarai setempat dengan profil terbaharu daripada pelayan */
    serasi: function (p) { if (p && p.email) ls('rg_turm', JSON.stringify({ e: p.email, L: bersih(p.turModul) })); },
    /* Akaun saya: tunjuk semula semua panduan */
    semula: function () {
      ls('rg_turm', null); try { sessionStorage.removeItem('rg_turm_s'); } catch (e) {}
      var c = json(ls('rg_c_saya'), null); if (c && c.d) { c.d.turModul = []; ls('rg_c_saya', JSON.stringify(c)); }
      muatSelesai = null;
      return api({ tindakan: 'turModul', aksi: 'semula' });
    }
  };

  /* halaman sistem: kenal pasti modul daripada alamat */
  var m = /\/guru\/([a-z]+)\/(index\.html)?$/.exec(location.pathname);
  var modul = window.TUR_MODUL && DATA[window.TUR_MODUL] ? window.TUR_MODUL : m && DATA[m[1]] ? m[1] : '';
  if (modul && !/[?&]tur=0\b/.test(location.search)) {
    var go = function () { butang(modul); mula(modul); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go); else go();
  }
})();
