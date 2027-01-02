// Kehadiran Kelas: Pengesahan, toast, cache dan permulaan halaman
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= CONFIRM & TOAST =================
function showCustomConfirmModal({ title, message, html, actionText, actionClass, onConfirm }) {
    const m = document.getElementById('modal-confirm');
    const t = document.getElementById('modal-confirm-title');
    const msg = document.getElementById('modal-confirm-message');
    const bc = document.getElementById('modal-confirm-btn-cancel');
    const ba = document.getElementById('modal-confirm-btn-action');
    if (title) t.innerText = title;
    if (html) { msg.innerHTML = html; msg.classList.remove('text-center'); } else { msg.innerText = message || ''; msg.classList.add('text-center'); }
    if (actionText) ba.innerText = actionText;
    ba.className = actionClass ? `flex-1 py-2.5 px-4 text-white font-extrabold rounded-xl text-[13px] shadow-md transition ${actionClass}` : "flex-1 py-2.5 px-4 bg-rose-600 hover:bg-rose-700 text-white font-extrabold rounded-xl text-[13px] shadow-md transition";
    
    const close = () => m.classList.add('hidden');
    bc.onclick = close;
    bc.disabled = false; bc.classList.remove('opacity-40');
    ba.onclick = async () => {
        setBtnLoading(ba, true, 'Memproses...');
        // Elak guru sangka sudah dibatalkan sedangkan data sedang dihantar
        bc.disabled = true; bc.classList.add('opacity-40');
        if (typeof onConfirm === 'function') {
            try { await onConfirm(); } 
            catch (e) { 
                console.error(e); 
                showToast(e.message || 'Ralat', 'error'); 
            }
        }
        setBtnLoading(ba, false);
        close();
    };
    m.classList.remove('hidden'); m.classList.add('flex');
}
function showToast(msg, type = 'info') {
    const t = document.getElementById('toast');
    const i = document.getElementById('toast-icon');
    const m = document.getElementById('toast-message');
    m.innerText = msg;
    if (type === 'error') i.innerHTML = '<i class="fa-solid fa-circle-exclamation text-rose-400"></i>';
    else if (type === 'success') i.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-400"></i>';
    else i.innerHTML = '<i class="fa-solid fa-info-circle text-sky-400"></i>';
    t.classList.remove('translate-y-20', 'opacity-0');
    t.classList.add('translate-y-0', 'opacity-100');
    setTimeout(() => { t.classList.remove('translate-y-0', 'opacity-100'); t.classList.add('translate-y-20', 'opacity-0'); }, 4000);
}

// ================= CACHE & AUTO KEMAS KINI =================
// Simpan data yang jarang berubah sahaja. Tiada PIN dan tiada nama murid.
function saveBootCache() {
    try { localStorage.setItem('bootCache_v1', JSON.stringify({ classes: appData.classes, teachers: appData.teachers, periodTimes: appData.periodTimes, schedule: appData.schedule, locations: appData.locations, holidays: appData.holidays || {} })); } catch(e) {}
}
function loadBootCache() {
    try {
        const c = JSON.parse(localStorage.getItem('bootCache_v1') || 'null');
        if (!c || !c.classes || !c.teachers || !c.periodTimes) return false;
        appData.classes = c.classes; appData.teachers = c.teachers; appData.periodTimes = c.periodTimes; appData.schedule = c.schedule || []; appData.holidays = c.holidays || {};
        appData.locations = c.locations || []; renderLocationOptions();
        return true;
    } catch(e) { return false; }
}
let refreshing = null;
let bootingAttendance = false;
function refreshToday() {
    if (bootingAttendance) return Promise.resolve(false);
    checkDateChange();
    const day = lastCheckedDate, generation = attendanceDayGeneration;
    if (refreshing?.day === day && refreshing.generation === generation) return refreshing.promise;
    const job = { day, generation, promise: null };
    refreshing = job;
    renderAttendanceDateGate();
    const wasReady = attendanceReadyFor(day);
    job.promise = (async () => {
        try {
            // Jika permulaan pertama gagal, muat semula metadata + identiti dahulu.
            const recoveringBoot = !dataReady;
            if (recoveringBoot) {
                const loaded = await bootstrapFromApi();
                if (refreshing !== job || generation !== attendanceDayGeneration) return false;
                dataReady = loaded;
                if (!dataReady) return false;
                initDataStructure(); populateDropdowns(); restoreRememberedTeacher();
            }
            if (day !== getTodayString() || generation !== attendanceDayGeneration || refreshing !== job) {
                checkDateChange(); return false;
            }
            // Bootstrap yang baru disahkan sudah membekalkan rekod hari ini; jangan baca dua kali.
            const records = recoveringBoot && attendanceReadyFor(day)
                ? appData.classRecords
                : await ApiClient.request('getAttendance', { date: day });
            // Respons yang lewat dari hari sebelumnya tidak dibenarkan mengganti hari ini.
            if (day !== getTodayString() || generation !== attendanceDayGeneration || refreshing !== job) {
                checkDateChange(); return false;
            }
            if (!attendanceRecordMap(records)) throw new Error('Rekod hari ini belum disahkan.');
            const fresh = buildClassRecordsFromApi(records);
            const kelas = document.getElementById('select-kelas').value;
            const wasDone = kelas && appData.classRecords[kelas]?.studentAttendanceCompleted;
            const wasLocked = kelas && appData.classRecords[kelas]?.pinLocked;
            appData.classRecords = fresh;
            verifiedAttendanceDate = day;
            if (!wasReady) {
                // Hari baharu atau pembukaan pertama yang belum disahkan.
                autoPickPeriod();
                updatePeriodButtons(); updatePeriodUI();
                checkStudentAttendanceRequirement();
                if (recoveringBoot) {
                    if (loadSession()) { showAdminPanel(); loadAdminData(); }
                    else showLoginScreen();
                }
                if (currentUser) {
                    renderAdminPinStatus();
                    if (!recoveringBoot && currentAdminSection === 'pins' && !document.getElementById('tab-admin').classList.contains('hidden') && adminPinsDate !== day) loadAdminData();
                    if (currentAdminSection === 'stats' && statsIncludeToday()) renderAdminStatistics();
                }
            } else if (kelas && fresh[kelas]) {
                const before = appData.selectedPeriods.length;
                if (!extraMode && appData.selectedPeriods.some(p => fresh[kelas].periods[p])) {
                    resetPeriodSelection();
                    if (before) showToast('Masa pilihan anda baru diisi guru lain.', 'info');
                } else renderPeriodButtons();
                // Kekalkan tanda murid untuk draf hari yang sama.
                if (wasDone !== fresh[kelas].studentAttendanceCompleted || wasLocked !== fresh[kelas].pinLocked) checkStudentAttendanceRequirement();
            }
            if (!document.getElementById('tab-gk').classList.contains('hidden') && !selectedGKEditClass) renderGKChecklist();
            if (currentUser) {
                if (currentAdminSection === 'today') renderTodayStatus(); else updateSessionCards();
            }
            return true;
        } catch (e) {
            console.log('[refresh]', e);
            return false;
        } finally {
            if (refreshing === job) {
                refreshing = null;
                renderAttendanceDateGate();
            }
        }
    })();
    return job.promise;
}

// ================= INIT =================
window.onload = async function() {
    if (!PORTAL_TOKEN) { keRuangGuru(); return; }   // belum log masuk Ruang Guru
    const loadingEl = document.getElementById('global-loading');
    const hideLoading = () => { loadingEl.classList.add('fade-out'); setTimeout(() => loadingEl.classList.add('hidden'), 500); };
    try { localStorage.removeItem('appUsers_v1'); } catch(e) {}   // buang data lama yang ada kata laluan

    bootingAttendance = true;
    initDailyTracking();
    renderAttendanceDateGate();
    startClock();
    loadAnnouncements();
    initDataStructure();
    gkSelectedDate = getTodayString();
    document.getElementById('gk-date-filter').value = gkSelectedDate;

    // Jika ada salinan, tunjuk borang dahulu sementara data terkini dimuatkan
    if (loadBootCache()) {
        initDataStructure(); populateDropdowns(); renderPeriodButtons(); updatePeriodUI(); checkStudentAttendanceRequirement(); hideLoading();
    }

    dataReady = await bootstrapFromApi();
    bootingAttendance = false;
    checkDateChange();
    renderAttendanceDateGate();
    initDataStructure();
    populateDropdowns();
    if (!portalSaya) {
        const gS = document.getElementById('select-guru');
        if (gS) gS.innerHTML = '<option value="">Gagal memuat nama anda. Muat semula halaman.</option>';
    }
    restoreRememberedTeacher();
    onClassChange();

    setInterval(async () => {
        if (document.hidden) return;   // jimat trafik: halaman yang tak dilihat tidak menyemak
        await refreshToday();
        if (currentUser && currentAdminSection === 'today') renderTodayStatus();
        else if (currentUser) updateSessionCards();
    }, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshToday(); });
    window.addEventListener('online', () => { if (!document.hidden) refreshToday(); });

    if (loadSession()) { showAdminPanel(); loadAdminData(); }
    else { showLoginScreen(); }

    hideLoading();
    // Bootstrap yang merentas pertukaran tarikh masih belum mengesahkan rekod hari ini.
    if (dataReady && !attendanceReadyFor()) refreshToday();
    setTimeout(showAnnouncementBoard, 700);
};
