// Kehadiran Kelas: Tetapan pentadbir
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= ADMIN SETUP =================
function renderAdminDashboard() {
    sortClassesAscending();
    document.getElementById('stat-total-kelas').innerText = appData.classes.length;
    document.getElementById('stat-total-guru').innerText = appData.teachers.length;
    updateSessionCards();
    const pb = document.getElementById('pin-count-badge'); if (pb) pb.innerText = `${appData.validPinPool.length} PIN`;
    
    renderPeriodTimesEditor(); loadTeachersForEdit(); renderAdminPinPool(); renderAdminPinStatus();
    if (ApiClient.isEnabled()) refreshArchiveCount();
}
// "Kosong" = masa wajib yang sudah tamat tetapi belum diisi
function updateSessionCards(now = new Date()) {
    const date = fmtDateStr(now), hm = now.toTimeString().slice(0, 5);
    if (!attendanceReadyFor(date)) {
        document.getElementById('stat-total-filled').innerText = '—';
        document.getElementById('stat-total-empty').innerText = '—';
        return;
    }
    let filled = 0, missed = 0;
    appData.classes.forEach(c => {
        const done = (appData.classRecords[c] || emptyRecord()).periods;
        reqPeriods(date, c).forEach(p => { if (done[p]) filled++; else if (appData.periodTimes[p].end <= hm) missed++; });
    });
    document.getElementById('stat-total-filled').innerText = filled;
    document.getElementById('stat-total-empty').innerText = missed;
}
function renderPeriodTimesEditor() {
    const c = document.getElementById('period-times-editor'); if (!c) return;
    c.innerHTML = '';
    const periodKeys = Object.keys(appData.periodTimes).map(Number).sort((a,b)=>a-b);
    periodKeys.forEach(p => {
        const t = appData.periodTimes[p] || { start:'', end:'' };
        const d = document.createElement('div');
        d.className = 'bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-2 relative group';
        const delBtnHtml = (periodKeys.length > 1 && p === periodKeys[periodKeys.length - 1]) ? `<button type="button" onclick="removePeriod(${p})" class="absolute top-2 right-2 text-rose-400 hover:text-rose-600 opacity-0 group-hover:opacity-100 transition" title="Padam Masa Ini"><i class="fa-solid fa-circle-xmark"></i></button>` : '';
        d.innerHTML = `${delBtnHtml}<label class="block text-[13px] font-bold text-slate-700">Masa ${p}</label><div class="flex items-center gap-1.5"><input type="time" id="period-time-start-${p}" value="${t.start}" class="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-[13px] font-mono text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none"><span class="text-slate-500 text-xs">—</span><input type="time" id="period-time-end-${p}" value="${t.end}" onchange="autoFillNextPeriodStart(${p})" class="flex-1 bg-white border border-slate-300 rounded-lg px-2 py-1.5 text-[13px] font-mono text-slate-800 focus:ring-2 focus:ring-sky-500 focus:outline-none"></div>`;
        c.appendChild(d);
    });
}
function autoFillNextPeriodStart(p) {
    const endVal = document.getElementById(`period-time-end-${p}`).value;
    const nextStartInput = document.getElementById(`period-time-start-${p+1}`);
    if (nextStartInput && endVal) { nextStartInput.value = endVal; nextStartInput.classList.add('bg-sky-50'); setTimeout(() => nextStartInput.classList.remove('bg-sky-50'), 800); }
}
function addNewPeriod() {
    const currentCount = getPeriodCount();
    const newPeriodNum = currentCount + 1;
    const lastPeriodEnd = currentCount > 0 ? appData.periodTimes[currentCount].end : '';
    appData.periodTimes[newPeriodNum] = { start: lastPeriodEnd, end: '' };
    renderPeriodTimesEditor();
}
function removePeriod(p) {
    if (getPeriodCount() <= 1) { showToast("Mesti ada sekurang-kurangnya 1 masa.", "error"); return; }
    if (confirm(`Padam Masa ${p}? Semua rekod untuk Masa ${p} hari ini tidak akan dipaparkan.`)) {
        delete appData.periodTimes[p];
        const keys = Object.keys(appData.periodTimes).map(Number).sort((a,b)=>a-b);
        const newPeriodTimes = {};
        keys.forEach((k, idx) => { newPeriodTimes[idx + 1] = appData.periodTimes[k]; });
        appData.periodTimes = newPeriodTimes;
        renderPeriodTimesEditor(); updatePeriodButtons();
    }
}
async function savePeriodTimesSettings(btn) {
    const keys = Object.keys(appData.periodTimes).map(Number).sort((a,b)=>a-b);
    for (let p of keys) {
        const s = document.getElementById(`period-time-start-${p}`)?.value;
        const e = document.getElementById(`period-time-end-${p}`)?.value;
        if (s && e) appData.periodTimes[p] = { start: s, end: e };
    }
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menyimpan...');
        try { await ApiClient.request('savePeriods', { periodTimes: appData.periodTimes }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    } else { persistPeriodTimes(); }
    renderPeriodButtons();
    showToast("Waktu PdPc disimpan!", "success");
}
function renderAdminPinPool() {
    const c = document.getElementById('admin-pin-pool-list'); if (!c) return;
    c.innerHTML = '';
    if (appData.validPinPool.length === 0) { c.innerHTML = '<span class="text-slate-500 italic text-[13px] p-2">Tiada PIN.</span>'; return; }
    appData.validPinPool.forEach((p, i) => {
        const t = document.createElement('span');
        t.className = 'inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl bg-amber-100 text-amber-900 font-mono font-black text-[13px] border border-amber-300 shadow-sm';
        t.innerHTML = `<span>${escapeHtml(p)}</span><button type="button" onclick="removePin(${i}, this)" class="text-amber-600 hover:text-rose-600 ml-1 transition"><i class="fa-solid fa-circle-xmark"></i></button>`;
        c.appendChild(t);
    });
}
function renderAdminPinStatus() {
    const c = document.getElementById('admin-pin-list'); if (!c) return;
    c.innerHTML = '';
    const today = getTodayString();
    if (!attendanceReadyFor(today) || adminPinsDate !== today) {
        c.innerHTML = '<p class="col-span-full p-2 text-[13px] text-amber-900">PIN hari ini belum disahkan. <button type="button" class="font-bold underline" onclick="reloadTodayPins()">Cuba lagi</button></p>';
        return;
    }
    appData.classes.forEach(cl => {
        const d = document.createElement('div');
        d.className = 'flex justify-between items-center p-2.5 rounded-2xl bg-slate-50 border border-slate-200/80 shadow-sm';
        if (adminPins[cl]) {
            d.innerHTML = `<div><div class="font-bold text-slate-800 text-[13px]">${escapeHtml(cl)}</div><div class="text-xs font-semibold text-emerald-600">● Aktif hari ini</div></div><span class="font-mono bg-emerald-100 text-emerald-800 font-extrabold px-2.5 py-1 rounded-lg text-[13px] border border-emerald-200">${escapeHtml(adminPins[cl])}</span>`;
        } else {
            d.innerHTML = `<div class="font-bold text-slate-800 text-[13px]">${cl}</div><span class="text-slate-500 italic text-xs bg-slate-100 px-2 py-0.5 rounded-md">Belum</span>`;
        }
        c.appendChild(d);
    });
}


async function reloadTodayPins() {
    if (!attendanceReadyFor()) await refreshToday();
    if (attendanceReadyFor() && adminPinsDate !== getTodayString()) await loadAdminData();
}
