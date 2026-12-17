# Portal SMK Lajau

Sedang dibina.

- `guru/` Ruang Guru: log masuk DELIMa, kelulusan PK Pentadbiran, clock in/out ikut lokasi sekolah, kehadiran guru.
- `guru/kelas/` Kehadiran Kelas (sistem asal Cikgu Zul, dipindah dari Apps Script). Server: `Kelas.gs` dalam projek Apps Script portal (sama dengan `Kod.gs`), Sheet Kehadiran asal. Log masuk guna sesi Ruang Guru (`rg_token`); nama guru diambil terus dari akaun portal (guru baharu masuk tab Teachers apabila diluluskan; tukar nama turut menukar rekod tahun semasa), dan tab Pentadbiran ikut peranan portal (PK, PK Pentadbiran, Pengetua, Admin).
  - `index.html` skrin sahaja, `kelas.css` gaya.
  - `js/` satu fail bagi setiap bahagian: `api.js` (sambungan server, data lalai), `akaun.js` (akses Pentadbiran ikut peranan portal), `pengumuman.js`, `umum.js` (tarikh, tab), `jadual.js` (jadual, lokasi, waktu), `kehadiran.js` (borang guru), `guru-kelas.js`, `tetapan.js`, `statistik.js`, `urus.js` (guru, kelas, PIN, CSV), `laporan.js` (laporan, eksport, PDF), `mula.js` (toast, cache, permulaan).
  - Susunan `<script>` dalam index.html penting: `api.js` dahulu, `mula.js` terakhir. Selepas ubah fail JS/CSS, naikkan `?v=` dalam index.html supaya telefon guru tidak guna salinan lama.
- `guru/relief/` Jadual Relief Guru (sistem asal Cikgu Zul, dipindah dari Apps Script). Server: `Relief.gs` dalam projek Apps Script portal, guna 2 Sheet relief asal (Script Properties `RELIEF_ID_DATA`, `RELIEF_ID_DB`). Super Admin, PK Pentadbiran dan guru yang diberi "Urus relief" dalam Urus guru menyediakan jadual (draf, dikongsi antara pengurus sahaja) dan menekan "Simpan & Terbitkan". Guru lain hanya menerima jadual yang diterbitkan (disemak di server), bersama masa terbit (nama PIC tidak dihantar kepada guru).
  - `index.html`, `relief.css` (gaya asal), `portal.css` (tambahan portal).
  - `js/api.js` sambungan server dan permulaan. Pengurus: `parse.js`, `engine.js`, `pdfbaca.js`, `app.js` (aplikasi asal), `terbit.js` (butang terbit dan status). Guru biasa: `lihat.js` (panel "Relief anda" dan jadual terbit). `?lihat=1` menunjukkan paparan guru kepada pengurus.
- `guru/headcount/` Headcount (TOV, ETR, OTI1, OTI2, AR bagi setiap murid dan subjek). Server: `Headcount.gs` dalam projek Apps Script portal (sheet `HC_Markah`, `HC_Agihan`; tetapan dalam Script Property `HC_TETAPAN`). Murid dari Kehadiran Kelas, kelas dan subjek guru dari jadual waktu aSc dalam sistem relief. Tab: Kelas saya (isi markah, CSV), Analisis (GP, GPS, % lulus, taburan gred, PDF), Tetapan (pengurus headcount: tahun, lajur, kunci, julat gred, subjek, padanan kelas, tingkatan). Pengurus: Super Admin, PK Pentadbiran dan guru yang diberi "Urus headcount" dalam Urus guru. PK dan Pengetua boleh melihat semua kelas.
  - `index.html`, `hc.css`, `js/hc.js`.
- `guru/erph/` e-RPH: status hantaran RPH dari Google Classroom. Guru terus menghantar RPH di Classroom; portal hanya membaca. Skrip `Jambatan.gs` (projek Apps Script berasingan dalam akaun admin sekolah yang menjadi guru kelas Classroom) menyalin status ke satu Sheet jambatan setiap jam; Sheet itu dikongsi (Viewer) dengan akaun pelayan portal. Server portal: `Erph.gs` (Script Property `ERPH_SHEET_ID`, data dicache 5 minit). Tab: RPH saya (semua guru, status sendiri), Semakan dan Rekod (guru dengan suis Semak RPH; PDF, salin nama belum hantar), Tetapan (PK Pentadbiran, Super Admin: pautan Sheet jambatan). Halaman utama Ruang Guru memaparkan satu baris status RPH minggu ini.
  - `index.html`, `erph.css`, `js/erph.js`.
- `index.html` halaman ujian log masuk.
- `lib/leaflet/` Leaflet 1.9.4 (lesen BSD-2, lihat `lib/leaflet/LICENSE`) untuk peta lokasi. Jubin peta © OpenStreetMap contributors.

Suis akses dalam Urus guru (Urus relief, Urus headcount, Semak RPH; `SUIS` dan `suis_` dalam `Kod.gs`): hidup secara lalai mengikut peranan (PK Pentadbiran untuk semua; PK dan Pengetua untuk Semak RPH), boleh dimatikan atau dihidupkan oleh PK Pentadbiran dan super admin. Hanya super admin boleh menukar suis PK Pentadbiran; super admin sentiasa ada semua akses.

Semua data disimpan dalam Google Sheet melalui Apps Script. Repo ini tidak menyimpan data atau kata rahsia.
