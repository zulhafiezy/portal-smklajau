// Kehadiran Kelas: Pembantu tarikh, arkib, navigasi tab dan fungsi umum
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= DATE HELPERS =================
function getTodayString() { return fmtDateStr(new Date()); }
function fmtDateStr(d) { return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`; }
function formatPeriodTime(p) { const t = appData.periodTimes[p]; return t ? `${t.start} - ${t.end}` : ''; }
function getPeriodRangeText(start, end) { const s = appData.periodTimes[start]; const e = appData.periodTimes[end]; if (!s || !e) return ''; return `${s.start} - ${e.end}`; }
function getPeriodCount() { return Object.keys(appData.periodTimes).length; }
function iterDates(fromStr, toStr, cb) {
    const cur = new Date(fromStr + 'T00:00:00'); const end = new Date(toStr + 'T00:00:00');
    while (cur <= end) { cb(fmtDateStr(cur), new Date(cur)); cur.setDate(cur.getDate() + 1); }
}
function getPresetRange(preset) {
    const now = new Date(); const y = now.getFullYear(); const today = getTodayString();
    switch(preset) {
        case 'today': return { from: today, to: today };
        case 'week': { const d = new Date(now); d.setDate(d.getDate()-6); return { from: fmtDateStr(d), to: today }; }
        case 'month': return { from: `${y}-${String(now.getMonth()+1).padStart(2,'0')}-01`, to: today };
        case 'q1': return { from: `${y}-01-01`, to: `${y}-03-31` };
        case 'q2': return { from: `${y}-04-01`, to: `${y}-06-30` };
        case 'q3': return { from: `${y}-07-01`, to: `${y}-09-30` };
        case 'q4': return { from: `${y}-10-01`, to: `${y}-12-31` };
        case 'h1': return { from: `${y}-01-01`, to: `${y}-06-30` };
        case 'h2': return { from: `${y}-07-01`, to: `${y}-12-31` };
        case 'year': return { from: `${y}-01-01`, to: today };
        default: return { from: today, to: today };
    }
}

// ================= ARCHIVE =================
function saveToArchive(dateStr, records) {
    try {
        const archive = JSON.parse(localStorage.getItem('attendance_archive') || '{}');
        archive[dateStr] = { classRecords: JSON.parse(JSON.stringify(records)), archivedAt: new Date().toISOString() };
        localStorage.setItem('attendance_archive', JSON.stringify(archive));
        return true;
    } catch(e) { console.error(e); return false; }
}
function snapshotToday() {
    if (ApiClient.isEnabled()) return;
    saveToArchive(getTodayString(), appData.classRecords);
}
function getRecordsForDate(dateStr) {
    if (dateStr === getTodayString()) return attendanceReadyFor(dateStr) ? appData.classRecords : null;
    if (archiveCache[dateStr]) return archiveCache[dateStr];
    if (ApiClient.isEnabled()) return null;
    try {
        const archive = JSON.parse(localStorage.getItem('attendance_archive') || '{}');
        return archive[dateStr]?.classRecords || null;
    } catch(e) { return null; }
}
function archiveCurrentDay(dateStr) { return saveToArchive(dateStr, appData.classRecords); }
function getArchiveCount() { try { return Object.keys(JSON.parse(localStorage.getItem('attendance_archive') || '{}')).length; } catch(e) { return 0; } }
function loadPeriodTimes() { try { const s = localStorage.getItem('periodTimes_v31'); if (s) appData.periodTimes = JSON.parse(s); } catch(e){} }
function persistPeriodTimes() { try { localStorage.setItem('periodTimes_v31', JSON.stringify(appData.periodTimes)); } catch(e){} }

function startClock() {
    function tick() {
        const now = new Date();
        const dEl = document.getElementById('current-date-display');
        const tEl = document.getElementById('current-time-display');
        if (dEl) dEl.innerText = now.toLocaleDateString('ms-MY', { day:'numeric', month:'short', year:'numeric' });
        if (tEl) tEl.innerText = now.toLocaleTimeString('ms-MY', { hour12: false });
        // Guna jam sedia ada untuk mengesan pertukaran tarikh, bukan polling API tambahan.
        if (lastCheckedDate && !document.hidden && checkDateChange()) refreshToday();
    }
    tick(); setInterval(tick, 1000);
}
function attendanceRecordMap(value) {
    return !!value && typeof value === 'object' && !Array.isArray(value);
}
function attendanceReadyFor(day = getTodayString()) {
    return dataReady && day === getTodayString() && day === lastCheckedDate && verifiedAttendanceDate === day;
}
function attendanceContextIsCurrent(day, generation) {
    return attendanceReadyFor(day) && generation === attendanceDayGeneration;
}
function renderAttendanceDateGate() {
    const ready = attendanceReadyFor();
    const banner = document.getElementById('hari-status-banner');
    const btn = document.getElementById('hari-retry-btn');
    const submit = document.getElementById('guru-submit-btn');
    const loading = bootingAttendance || refreshing?.day === getTodayString();
    banner.classList.toggle('hidden', ready);
    btn.disabled = loading;
    btn.innerText = loading ? 'Menyemak...' : 'Cuba lagi';
    submit.disabled = !ready;
}
function requireAttendanceToday() {
    if (attendanceReadyFor()) return true;
    if (checkDateChange()) refreshToday();
    renderAttendanceDateGate();
    showToast('Rekod hari ini belum disahkan. Sila cuba lagi.', 'info');
    return false;
}
function initDailyTracking() { lastCheckedDate = getTodayString(); }
function checkDateChange() {
    const todayStr = getTodayString();
    if (todayStr === lastCheckedDate) return false;
    const previous = lastCheckedDate;
    if (!ApiClient.isEnabled() && previous && verifiedAttendanceDate === previous) saveToArchive(previous, appData.classRecords);
    // Bukan rekod kosong yang disahkan: ia hanya penanda tempatan sementara.
    lastCheckedDate = todayStr;
    verifiedAttendanceDate = ApiClient.isEnabled() ? null : todayStr;
    attendanceDayGeneration++;
    appData.classRecords = buildClassRecordsFromApi({});
    adminPins = {}; adminPinsDate = null;
    todayText = '';
    // Hanya draf hari lalu dikosongkan. Pilihan kelas dan akaun guru kekal.
    extraMode = false; addPanelShown = false;
    appData.selectedPeriods = []; periodRangeStart = null; autoPicked = false;
    resetLocation();
    ['pin-1','pin-2','pin-3','input-catatan'].forEach(id => { document.getElementById(id).value = ''; });
    clearPinError();
    document.getElementById('student-list-container').innerHTML = '';
    if (!gkSelectedDate || gkSelectedDate === previous) {
        closeGKDetailPanel();
        gkSelectedDate = todayStr;
        document.getElementById('gk-date-filter').value = todayStr;
    }
    renderAttendanceDateGate();
    checkStudentAttendanceRequirement();
    updatePeriodButtons(); updatePeriodUI();
    renderGKChecklist();
    if (currentUser) {
        renderTodayStatus();
        renderAdminPinStatus();
        if (currentAdminSection === 'stats' && statsIncludeToday()) showUnverifiedStats();
    }
    return true;
}
// ================= NAV =================
function switchTab(tabId) {
    document.querySelectorAll('.tab-content').forEach(el => { el.classList.add('hidden'); el.classList.remove('block'); });
    document.querySelectorAll('.tab-btn').forEach(btn => { btn.classList.remove('active'); btn.classList.add('text-slate-300'); });
    const a = document.getElementById(tabId); if (a) { a.classList.remove('hidden'); a.classList.add('block'); }
    const b = document.getElementById(`btn-${tabId}`); if (b) { b.classList.add('active'); b.classList.remove('text-slate-300'); }
    if (checkDateChange()) refreshToday();
    if (tabId === 'tab-gk') { if (!gkSelectedDate) { gkSelectedDate = getTodayString(); document.getElementById('gk-date-filter').value = gkSelectedDate; } renderGKChecklist(); }
    else if (tabId === 'tab-admin') {
        if (!currentUser) { showLoginScreen(); }
        else {
            showAdminPanel();
            renderAdminDashboard();
            loadAdminData();
            populateAdminClassDropdown();
            if (!statsFilters.from) initStatsFilters();
        }
    }
}
const ADMIN_GROUPS = { analysis: ['stats','students','reports'], settings: ['schedule','locations','classes','teachers','pins','users','autoreport'] };
const lastInGroup = { analysis: 'stats', settings: 'schedule' };
function switchAdminGroup(group) { switchAdminSection(lastInGroup[group]); }
function switchAdminSection(section) {
    if (!currentUser) { showLoginScreen(); return; }
    if (section === 'users' && currentUser.role !== 'admin') {
        if (lastInGroup.settings === 'users') lastInGroup.settings = 'schedule';
        showToast("Akses ditolak. Hanya Admin boleh akses Pengurusan Pengguna.", "error");
        return;
    }
    if (!document.getElementById(`admin-section-${section}`)) section = 'today';
    currentAdminSection = section;
    const group = Object.keys(ADMIN_GROUPS).find(g => ADMIN_GROUPS[g].includes(section));
    if (group) lastInGroup[group] = section;
    document.querySelectorAll('.admin-section').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.admin-sub').forEach(el => el.classList.add('hidden'));
    document.querySelectorAll('.admin-sec-btn, .admin-sub-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.admin-sec-btn').forEach(btn => btn.classList.add('text-slate-300'));
    document.getElementById(`admin-section-${section}`).classList.remove('hidden');
    if (group) {
        document.getElementById(`admin-sub-${group}`).classList.remove('hidden');
        document.getElementById(`admin-tab-${section}`).classList.add('active');
    }
    const top = document.getElementById(`admin-tab-${group || section}`);
    if (top) { top.classList.add('active'); top.classList.remove('text-slate-300'); }
    if (section === 'stats') { if (!statsFilters.from) initStatsFilters(); renderAdminStatistics(); }
    else if (section === 'announce') { renderAdminAnnouncements(); }
    else if (section === 'users') { renderUserList(); resetUserForm(); }
    else if (section === 'account') { renderAccountSection(); }
    else if (section === 'reports') { refreshArchiveCount(); if (!document.getElementById('export-from').value) setExportRange('month'); }
    else if (section === 'autoreport') { loadReportSettings(); }
    else if (section === 'today') { loadTodayStatus(); }
    else if (section === 'pins' && attendanceReadyFor() && adminPinsDate !== getTodayString()) { loadAdminData(); }
    else if (section === 'students') { initStudentReport(); }
    else if (section === 'schedule') { openScheduleEditor(); }
    else if (section === 'locations') { document.getElementById('locations-text').value = appData.locations.join('\n'); }
}

// ================= GENERAL =================
function sortClassesAscending() { appData.classes.sort((a,b) => a.localeCompare(b, undefined, { numeric:true, sensitivity:'base' })); }
function detectGender(studentName) {
    if (!studentName) return 'L';
    const u = studentName.toUpperCase().trim();
    if (u.includes('(L)') || u.includes('[L]') || u.endsWith(' L')) return 'L';
    if (u.includes('(P)') || u.includes('[P]') || u.endsWith(' P')) return 'P';
    // BIN/BINTI diutamakan. Nama lain perlu disemak manual (tambah (L) atau (P)).
    if (/(^|\s)(BINTI|BT\.?|A\/P)(\s|$)/.test(u)) return 'P';
    if (/(^|\s)(BIN|B\.|A\/L)(\s|$)/.test(u)) return 'L';
    const fem = ['SITI','NUR','NURUL','PUTERI','FARAH','AINA','AMIRA','BATRISYA','AISYAH','NURIN','SARAH','ALYA'];
    for (let kw of fem) if (new RegExp(`\\b${kw}\\b`).test(u)) return 'P';
    return 'L';
}
function cleanNameString(n) { return n.replace(/\s*[\(\[](L|P)[\)\]]/gi, '').trim(); }
function initDataStructure() {
    sortClassesAscending();
    appData.classes.forEach(c => {
        if (!appData.classRecords[c]) appData.classRecords[c] = emptyRecord();
        if (!appData.studentsMap[c]) appData.studentsMap[c] = [];
    });
}
function populateDropdowns() {
    sortClassesAscending();
    const cS = document.getElementById('select-kelas');
    const gS = document.getElementById('select-guru');
    const cK = cS.value, cG = gS.value;
    cS.innerHTML = '<option value="">-- Sila Pilih Kelas --</option>';
    const groups = {};
    appData.classes.forEach(c => { const m = c.match(/^(\d+)/); const f = m ? m[1] : 'Lain'; if (!groups[f]) groups[f] = []; groups[f].push(c); });
    Object.keys(groups).sort().forEach(f => {
        const g = document.createElement('optgroup'); g.label = f !== 'Lain' ? `--- TINGKATAN ${f} ---` : '--- LAIN ---';
        groups[f].forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; g.appendChild(o); });
        cS.appendChild(g);
    });
    // Nama guru datang dari log masuk portal. Hanya nama sendiri dipapar.
    const namaSaya = portalSaya ? (portalSaya.namaRasmi || '') : '';
    const nota = document.getElementById('nama-portal-nota');
    if (namaSaya) {
        gS.innerHTML = '';
        const o = document.createElement('option'); o.value = namaSaya; o.textContent = namaSaya; gS.appendChild(o);
        gS.value = namaSaya;
    } else {
        gS.innerHTML = portalSaya
            ? '<option value="">-- Akaun anda belum ada nama --</option>'
            : '<option value="">Memuat nama anda...</option>';
    }
    gS.disabled = true;
    if (nota) nota.classList.toggle('hidden', !portalSaya || !!namaSaya);
    if (cK && [...cS.options].some(o => o.value === cK)) cS.value = cK;
    if (cG && [...gS.options].some(o => o.value === cG)) gS.value = cG;
    populateAdminClassDropdown();
}
function populateAdminClassDropdown() {
    const s = document.getElementById('admin-select-kelas-murid'); if (!s) return;
    const curr = s.value; s.innerHTML = '<option value="">-- Sila Pilih Kelas --</option>';
    appData.classes.forEach(c => { const o = document.createElement('option'); o.value = c; o.textContent = c; s.appendChild(o); });
    if (curr && [...s.options].some(o => o.value === curr)) s.value = curr;
}

