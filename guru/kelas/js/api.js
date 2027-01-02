// Kehadiran Kelas: Sambungan ke server (API), data lalai dan pemboleh ubah keadaan
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ============================================================
// API CLIENT & UTILITIES
// ============================================================
// Kehadiran Kelas kini berjalan di server portal (Kelas.gs) dan guna log masuk Ruang Guru.
const API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
// Token sesi Ruang Guru (sama seperti ../index.html)
const PORTAL_TOKEN = (() => { try { return localStorage.getItem('rg_token') || ''; } catch (e) { return ''; } })();
// Maklumat guru yang log masuk, dihantar oleh server semasa 'bootstrap':
// { nama, jawatan, peranan, staf, namaRasmi }
let portalSaya = null;
// Tiada sesi: pergi log masuk di Ruang Guru, kemudian kembali ke sini
function keRuangGuru() {
    try { sessionStorage.setItem('rg_balik', location.href); } catch (e) {}
    location.replace('../');
}

const ApiClient = {
    isEnabled() { return !!API_URL; },
                async request(action, payload = {}, { onBusy } = {}) {
        if (!this.isEnabled()) return null;
        // Hanya permintaan BACA diulang. Permintaan tulis dihantar sekali sahaja.
        const readOnly = ['ping','bootstrap','getAttendance','getAttendanceRange','getArchiveCount','adminData','getReads','markRead'];
        let retries = readOnly.includes(action) ? 2 : 0;
        const body = JSON.stringify(Object.assign({}, payload, { tindakan: 'kelas', action, token: PORTAL_TOKEN }));
        // 'SIBUK' = giliran penuh dan belum ada apa-apa ditulis, jadi selamat dihantar semula
        let busyRetries = ['submitAttendance','editAbsent'].includes(action) ? 2 : 0;
        for (;;) {
            let json;
            try {
                const res = await fetch(API_URL, {
                    method: 'POST', body,
                    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
                    redirect: 'follow'
                });
                if (!res.ok) throw new Error('HTTP ' + res.status);
                json = await res.json();
            } catch (err) {
                if (retries-- > 0) { await new Promise(r => setTimeout(r, 1500)); continue; }
                throw Object.assign(new Error('Sambungan gagal. Semak internet, kemudian muat semula.'), { network: true });
            }
            if (json.success) return json.data;
            // Jawapan format portal: server belum ada Kelas.gs
            if (json.ok === false) throw new Error(json.kod === 'tiada_tindakan'
                ? 'Server portal belum dikemas kini untuk Kehadiran Kelas. Sila maklumkan pentadbir.'
                : (json.mesej || 'Ralat server'));
            if (json.error === 'SIBUK') {
                if (busyRetries-- > 0) {
                    if (onBusy) onBusy();
                    await new Promise(r => setTimeout(r, 1000 + Math.random() * 3000));
                    continue;
                }
                throw new Error('Ramai sedang menghantar serentak. Tunggu sebentar dan hantar semula.');
            }
            if (json.error === 'SESI_TAMAT') { endSession(); throw new Error('Sesi tamat. Sila log masuk semula.'); }
            throw new Error(json.error || 'API error');
        }
    },

async ping() {
        if (!this.isEnabled()) return;
        try { await this.request('ping'); } catch (e) { console.log('Ping warm-up gagal.', e); }
    }
};

function setBtnLoading(btn, isLoading, loadingText = 'Memproses...') {
    if (!btn) return;
    if (isLoading) {
        if (!btn.dataset.originalHtml) btn.dataset.originalHtml = btn.innerHTML;
        btn.disabled = true;
        btn.classList.add('btn-loading');
        btn.innerHTML = `<span class="btn-spinner"></span>${loadingText}`;
    } else {
        btn.disabled = false;
        btn.classList.remove('btn-loading');
        if (btn.dataset.originalHtml) btn.innerHTML = btn.dataset.originalHtml;
    }
}

let archiveCache = {};

function emptyRecord() { return { pinLocked: false, studentAttendanceCompleted: false, absentStudents: [], periods: {}, absentEditLog: [] }; }

function buildClassRecordsFromApi(apiRecords) {
    const result = {};
    appData.classes.forEach(c => {
        const base = emptyRecord();
        const r = apiRecords && apiRecords[c];
        if (r) {
            let isCompleted = r.studentAttendanceCompleted;
            if (isCompleted !== true && isCompleted !== false) {
                const s = String(isCompleted).toUpperCase();
                if (s !== 'FALSE') { isCompleted = true; }
            }
            
            result[c] = {
                pinLocked: !!r.pinLocked,
                studentAttendanceCompleted: isCompleted,
                absentStudents: Array.isArray(r.absentStudents) ? r.absentStudents : [],
                periods: (r.periods && typeof r.periods === 'object') ? r.periods : {},
                absentEditLog: Array.isArray(r.absentEditLog) ? r.absentEditLog : []
            };
        } else { result[c] = base; }
    });
    return result;
}

async function bootstrapFromApi() {
    const day = getTodayString(), generation = attendanceDayGeneration;
    try {
        const data = await ApiClient.request('bootstrap');
        if (!data) return false;
        if (data.saya) portalSaya = data.saya;
        if (Array.isArray(data.classes) && data.classes.length) appData.classes = data.classes;
        if (Array.isArray(data.teachers)) appData.teachers = data.teachers;
        if (data.studentsMap && typeof data.studentsMap === 'object') appData.studentsMap = data.studentsMap;
        
        if (data.periodTimes && typeof data.periodTimes === 'object' && Object.keys(data.periodTimes).length) appData.periodTimes = data.periodTimes;
        if (Array.isArray(data.announcements)) appData.announcements = data.announcements;
        if (Array.isArray(data.schedule)) appData.schedule = data.schedule;
        if (data.holidays && typeof data.holidays === 'object') appData.holidays = data.holidays;   // cuti Takwim Sekolah
        if (Array.isArray(data.locations)) { appData.locations = data.locations; renderLocationOptions(); }
        
        if (day === getTodayString() && day === lastCheckedDate && generation === attendanceDayGeneration && attendanceRecordMap(data.classRecords)) {
            appData.classRecords = buildClassRecordsFromApi(data.classRecords);
            verifiedAttendanceDate = day;
        }
        saveBootCache();
        return true;
    } catch (e) {
        console.error('[bootstrap]', e);
        showToast(e.network ? 'Gagal sambung ke server. Sila muat semula.' : (e.message || 'Ralat server'), 'error');
        return false;
    }
}

async function ensureArchiveLoaded(dateStr) {
    if (!ApiClient.isEnabled()) return;
    if (dateStr === getTodayString()) return;
    if (archiveCache[dateStr]) return;
    try {
        const data = await ApiClient.request('getAttendance', { date: dateStr });
        if (data) archiveCache[dateStr] = data;
    } catch (e) { console.error('[fetch archive]', e); }
}

async function prefetchStatsRange() {
    if (!ApiClient.isEnabled()) return;
    if (!statsFilters.from || !statsFilters.to) return;
    const CHUNK_DAYS = 30;
    let cur = new Date(statsFilters.from + 'T00:00:00');
    const end = new Date(statsFilters.to + 'T00:00:00');
    while (cur <= end) {
        let chunkEnd = new Date(cur);
        chunkEnd.setDate(chunkEnd.getDate() + CHUNK_DAYS - 1);
        if (chunkEnd > end) chunkEnd = new Date(end);
        const cf = fmtDateStr(cur), ct = fmtDateStr(chunkEnd);
        let need = false;
        let probe = new Date(cur);
        while (probe <= chunkEnd) {
            const ds = fmtDateStr(probe);
            if (ds !== getTodayString() && !archiveCache[ds]) { need = true; break; }
            probe.setDate(probe.getDate() + 1);
        }
        if (need) {
            try {
                const data = await ApiClient.request('getAttendanceRange', { from: cf, to: ct });
                if (data) {
                    Object.keys(data).forEach(ds => {
                        if (ds !== getTodayString()) archiveCache[ds] = data[ds] || {};
                    });
                }
            } catch (e) { console.error('[prefetch chunk]', e); }
        }
        cur.setDate(cur.getDate() + CHUNK_DAYS);
    }
}

async function refreshArchiveCount() {
    if (!ApiClient.isEnabled()) return;
    try {
        const count = await ApiClient.request('getArchiveCount');
        const ab = document.getElementById('archive-count-badge');
        if (ab) ab.innerText = `${count} Hari Direkod`;
    } catch (e) {}
}

// ============================================================
// DEFAULT DATA
// ============================================================
const DEFAULT_CLASSES = ["1 PERMATA", "1 DELIMA", "2 PERMATA", "2 DELIMA", "3 PERMATA", "3 DELIMA", "4 PERMATA", "4 DELIMA", "5 PERMATA", "5 DELIMA"];
const DEFAULT_TEACHERS = [
    { name: "Cikgu Zul Hafiezy bin Zulkifly", gender: "L" },{ name: "Cikgu Ahmad Bin Hassan", gender: "L" },
    { name: "Cikgu Muthusamy A/L Raju", gender: "L" },{ name: "Cikgu Mohd Azlan", gender: "L" },
    { name: "Cikgu Siti Nurhaliza", gender: "P" },{ name: "Cikgu Noraini Binti Ismail", gender: "P" },{ name: "Cikgu Wong Kah Wai", gender: "P" }
];
const DEFAULT_PIN_POOL = [];
const DEFAULT_PERIOD_TIMES = {
    1:{start:"07:40",end:"08:10"},2:{start:"08:10",end:"08:40"},3:{start:"08:40",end:"09:10"},4:{start:"09:10",end:"09:40"},
    5:{start:"10:10",end:"10:40"},6:{start:"10:40",end:"11:10"},7:{start:"11:10",end:"11:40"},8:{start:"11:40",end:"12:10"}
};
const DEFAULT_USERS = [];

const appData = {
    classes: [...DEFAULT_CLASSES], teachers: [...DEFAULT_TEACHERS], validPinPool: [...DEFAULT_PIN_POOL],
    studentsMap: {}, classRecords: {},
    periodTimes: JSON.parse(JSON.stringify(DEFAULT_PERIOD_TIMES)), selectedPeriods: [], schedule: [], locations: [],
    announcements: [], users: [...DEFAULT_USERS]
};

let periodRangeStart = null;
let selectedGKEditClass = null;
let gkPinVerified = false;
let lastCheckedDate = null; // tarikh borang, bukan bukti rekod telah diterima
let verifiedAttendanceDate = null;
let attendanceDayGeneration = 0;
let chartInstances = {};
let gkSelectedDate = null;
let statsFilters = { from: null, to: null, preset: 'today' };
let activeChartFilters = { class: null, teacher: null, period: null };
let currentUser = null;
let authToken = null;
let adminPins = {};
let adminPinsDate = null;
let autoPicked = false;
let extraMode = false;   // guru tambahan pada masa yang sudah diisi
let addPanelShown = false;
let studentData = null;
let todayText = '';
let adminLoaded = false;
let gkVerifiedPin = '';
let dataReady = false;
let editingUserOriginalUsername = null;
let currentAdminSection = 'today';

