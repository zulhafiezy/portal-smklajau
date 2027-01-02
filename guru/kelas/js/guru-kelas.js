// Kehadiran Kelas: Tab Guru Kelas (semak dan ubah murid tidak hadir)
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= GURU KELAS =================
async function onGKDateChange() {
    closeGKDetailPanel();
    gkSelectedDate = document.getElementById('gk-date-filter').value;
    await ensureArchiveLoaded(gkSelectedDate);
    renderGKChecklist();
}
async function setGKToday() {
    closeGKDetailPanel();
    if (checkDateChange()) refreshToday();
    gkSelectedDate = getTodayString();
    document.getElementById('gk-date-filter').value = gkSelectedDate;
    renderGKChecklist();
}
function renderGKChecklist() {
    sortClassesAscending();
    if (!gkSelectedDate) gkSelectedDate = getTodayString();
    const isToday = gkSelectedDate === getTodayString();
    const records = getRecordsForDate(gkSelectedDate);
    const search = (document.getElementById('gk-search-input')?.value || '').toUpperCase().trim();
    const tbody = document.getElementById('gk-checklist-table-body');
    const banner = document.getElementById('gk-view-mode-banner');
    tbody.innerHTML = '';
    if (!isToday) {
        const dateObj = new Date(gkSelectedDate + 'T00:00:00');
        const dateFmt = dateObj.toLocaleDateString('ms-MY', { day:'numeric', month:'long', year:'numeric' });
        banner.innerHTML = `<div class="view-mode-banner p-3 rounded-xl text-[13px] flex items-start space-x-2"><i class="fa-solid fa-clock-rotate-left text-amber-600 mt-0.5"></i><div><strong class="text-amber-900">Paparan Sejarah: ${dateFmt}</strong><br><span class="text-amber-800">Data dipaparkan dalam mod <em>lihat sahaja</em>. Untuk edit, sila pilih tarikh hari ini.</span></div></div>`;
    } else banner.innerHTML = '';
    if (isToday && !attendanceReadyFor()) {
        if (selectedGKEditClass) closeGKDetailPanel();
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-8 text-amber-900 text-[13px] font-semibold">Rekod hari ini belum disahkan. Tekan Cuba lagi di atas.</td></tr>';
        return;
    }
    if (!records || (!isToday && Object.keys(records).length === 0)) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="5" class="text-center py-10"><div class="space-y-2"><i class="fa-solid fa-inbox text-4xl text-slate-300"></i><p class="text-slate-500 italic text-sm">Tiada data untuk tarikh ${escapeHtml(gkSelectedDate)}.</p><p class="text-slate-500 text-[13px]">Data akan tersedia jika telah diarkibkan pada hari tersebut.</p></div></td>`;
        tbody.appendChild(tr); return;
    }
    const groups = {};
    appData.classes.forEach(c => {
        if (search && !c.includes(search)) return;
        const m = c.match(/^(\d+)/); const f = m ? m[1] : 'Lain';
        if (!groups[f]) groups[f] = []; groups[f].push(c);
    });
    if (Object.keys(groups).length === 0) {
        const tr = document.createElement('tr');
        tr.innerHTML = `<td colspan="5" class="text-center py-8 text-slate-500 italic text-[13px]">Tiada kelas sepadan "${escapeHtml(search)}"</td>`;
        tbody.appendChild(tr); return;
    }
    Object.keys(groups).sort().forEach(form => {
        const hr = document.createElement('tr');
        hr.innerHTML = `<td colspan="5" class="bg-gradient-to-r from-emerald-100 to-teal-100 px-3 py-2 font-black text-emerald-900 text-[13px] uppercase tracking-wider border-y-2 border-emerald-300"><i class="fa-solid fa-layer-group mr-2"></i>TINGKATAN ${form} <span class="text-emerald-700 font-bold ml-2">(${groups[form].length} kelas)</span></td>`;
        tbody.appendChild(hr);
        groups[form].forEach(c => {
            const rec = records[c] || emptyRecord();
            const tr = document.createElement('tr');
            tr.className = 'hover:bg-slate-50 border-b border-slate-100 transition';
            const isDone = rec.studentAttendanceCompleted;
            const noClass = !isDone && !reqPeriods(gkSelectedDate, c).length;
            const total = (appData.studentsMap[c] || []).length;
            const abs = rec.absentStudents.length;
            const pres = total - abs;
            let btn = '';
            if (isDone && isToday) {
                btn = abs === 0
                    ? `<button type="button" onclick="openGKDetailPanel('${c}')" class="px-2.5 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 rounded-xl text-[13px] font-bold transition flex items-center justify-center space-x-1 mx-auto"><i class="fa-solid fa-circle-check"></i><span>Semua Hadir</span></button>`
                    : `<button type="button" onclick="openGKDetailPanel('${c}')" class="px-2.5 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-[13px] font-bold transition flex items-center justify-center space-x-1 mx-auto"><i class="fa-solid fa-user-pen"></i><span>Edit (${abs})</span></button>`;
            } else if (isDone) {
                btn = `<button type="button" onclick="openGKDetailPanel('${c}')" class="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-300 rounded-xl text-[13px] font-bold transition flex items-center justify-center space-x-1 mx-auto"><i class="fa-solid fa-eye"></i><span>Lihat</span></button>`;
            } else btn = `<span class="text-slate-500 italic text-[13px]">${noClass ? '-' : 'Belum Diisi'}</span>`;
            const hCol = abs === 0 ? 'text-emerald-700' : abs > total/2 ? 'text-rose-700' : 'text-amber-700';
            const hBg = abs === 0 ? 'bg-emerald-100' : abs > total/2 ? 'bg-rose-100' : 'bg-amber-100';
            tr.innerHTML = `
                <td class="p-2 sm:p-3 font-bold text-slate-800 text-[13px] sm:text-[13px]">${escapeHtml(c)}</td>
                <td class="p-2 sm:p-3">${noClass ? '<span class="bg-slate-100 text-slate-500 px-2 py-0.5 rounded-full text-xs font-bold">Tiada PdPc</span>' : isDone ? '<span class="inline-flex items-center space-x-1 bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full text-xs font-bold"><i class="fa-solid fa-circle-check"></i><span>Selesai</span></span>' : '<span class="inline-flex items-center space-x-1 bg-rose-100 text-rose-800 px-2 py-0.5 rounded-full text-xs font-bold"><i class="fa-solid fa-circle-xmark"></i><span>Belum</span></span>'}</td>
                <td class="p-2 sm:p-3 text-center">${isDone ? `<span class="inline-flex items-center space-x-1 ${hBg} ${hCol} px-2.5 py-1 rounded-lg text-[13px] font-black border border-current/20"><i class="fa-solid fa-user-check"></i><span>${pres}/${total}</span></span>` : '<span class="text-slate-500">-</span>'}</td>
                <td class="p-2 sm:p-3 text-center font-bold ${abs > 0 ? 'text-rose-600' : 'text-slate-500'} text-[13px] sm:text-[13px]">${isDone ? abs : '-'}</td>
                <td class="p-2 sm:p-3 text-center">${btn}</td>`;
            tbody.appendChild(tr);
        });
    });
}
function openGKDetailPanel(kelas) {
    const isToday = gkSelectedDate === getTodayString();
    if (isToday && !requireAttendanceToday()) return;
    selectedGKEditClass = kelas; gkPinVerified = false;
    const records = getRecordsForDate(gkSelectedDate);
    const rec = records && records[kelas];
    if (!rec) { showToast("Tiada data untuk kelas ini.", "error"); return; }
    document.getElementById('gk-panel-class-title').innerText = `KELAS ${kelas}`;
    document.getElementById('gk-panel-mode-label').innerText = isToday ? 'Pengurusan Kehadiran' : 'Paparan Sejarah (Lihat Sahaja)';
    document.getElementById('gk-panel-date-info').innerHTML = `<i class="fa-solid fa-calendar mr-1"></i>Tarikh: <strong>${new Date(gkSelectedDate + 'T00:00:00').toLocaleDateString('ms-MY', { weekday:'long', day:'numeric', month:'long', year:'numeric' })}</strong>`;
    const info = document.getElementById('gk-last-edit-info');
    if (rec.absentEditLog && rec.absentEditLog.length > 0) {
const last = rec.absentEditLog[rec.absentEditLog.length - 1];
info.innerText = `Kemas terakhir: ${last.timestamp} (${last.editedBy || 'Guru Kelas'})`;
    } else info.innerText = '';
    const pinSection = document.getElementById('gk-pin-section');
    const pinVerified = document.getElementById('gk-pin-verified');
    const saveBtn = document.getElementById('gk-save-btn');
    const container = document.getElementById('gk-panel-student-container');
    
    if (isToday) {
pinSection.classList.remove('hidden'); pinVerified.classList.add('hidden');
document.getElementById('gk-pin-input').value = '';
clearGKPinError();
// KEMASKINI: Buang 'opacity-50' supaya senarai nama terang & jelas
container.classList.remove('opacity-50', 'pointer-events-none'); 
saveBtn.disabled = true; saveBtn.classList.remove('hidden');
    } else {
pinSection.classList.add('hidden'); pinVerified.classList.add('hidden');
container.classList.remove('opacity-50', 'pointer-events-none');
saveBtn.classList.add('hidden');
    }
    document.getElementById('gk-student-search').value = '';
    renderGKStudents(kelas, rec);
    document.getElementById('gk-detail-panel').classList.remove('hidden');
    document.getElementById('gk-detail-panel').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}
function renderGKStudents(kelas, rec) {
    const container = document.getElementById('gk-panel-student-container');
    container.innerHTML = '';
    const absentSet = new Set(rec.absentStudents || []);
    const isToday = gkSelectedDate === getTodayString();
    const list = appData.studentsMap[kelas] || [];
    const m = [], f = [];
    list.forEach(n => { const cl = cleanNameString(n); if (detectGender(n) === 'P') f.push(cl); else m.push(cl); });
    m.sort((a,b)=>a.localeCompare(b)); f.sort((a,b)=>a.localeCompare(b));
    let idx = 0;
    
    const render = (t, arr, bg) => {
if (arr.length === 0) return;
const h = document.createElement('div'); h.className = `text-[13px] font-bold px-3 py-1.5 rounded-xl ${bg} flex justify-between items-center mt-2`;
h.innerHTML = `<span><i class="fa-solid fa-user-group mr-1.5"></i>${t}</span><span class="text-xs font-extrabold bg-white/80 px-2 py-0.5 rounded-full">${arr.length}</span>`;
container.appendChild(h);
const g = document.createElement('div'); g.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5';
arr.forEach(s => {
    idx++;
    const isAbs = absentSet.has(s);
    const it = document.createElement('label');
    
    // KEMASKINI: Tukar kursor kepada 'default' jika belum masukkan PIN
    it.className = `student-checkbox-label block gk-student-item ${gkPinVerified ? 'cursor-pointer' : 'cursor-default'}`;
    it.setAttribute('data-name', s.toUpperCase());
    
    // KEMASKINI: Kunci checkbox jika PIN belum disahkan
    it.innerHTML = `<input type="checkbox" ${isAbs ? '' : 'checked'} ${(isToday && gkPinVerified) ? '' : 'disabled'} value="${escapeHtml(s)}" onchange="updateGKPanelAbsentCount()" class="gk-student-checkbox hidden"><div class="student-card p-2.5 rounded-2xl border border-slate-200 bg-emerald-50/40 transition flex items-center justify-between"><div class="flex items-center space-x-2.5 min-w-0"><span class="w-6 h-6 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">${idx}</span><span class="text-[13px] font-bold text-slate-800 truncate">${escapeHtml(s)}</span></div><span class="gk-status-indicator text-emerald-600 font-bold text-[13px] shrink-0 ml-1">${isAbs ? '<span class="text-rose-600 font-extrabold text-xs bg-rose-100 px-2 py-0.5 rounded-md">TIDAK HADIR</span>' : '<i class="fa-solid fa-circle-check"></i>'}</span></div>`;
    g.appendChild(it);
});
container.appendChild(g);
    };
    render('Lelaki', m, 'bg-sky-100 text-sky-900 border border-sky-200');
    render('Perempuan', f, 'bg-rose-100 text-rose-900 border border-rose-200');
    updateGKPanelAbsentCount();
}
function filterGKStudents() {
    const q = (document.getElementById('gk-student-search')?.value || '').toUpperCase().trim();
    document.querySelectorAll('.gk-student-item').forEach(it => {
        const name = it.getAttribute('data-name') || '';
        it.style.display = (!q || name.includes(q)) ? '' : 'none';
    });
}
        async function verifyGKPin(btn) {
    const input = document.getElementById('gk-pin-input').value.toUpperCase().trim();
    const kelas = selectedGKEditClass, day = gkSelectedDate, generation = attendanceDayGeneration;
    if (!kelas || day !== getTodayString() || !requireAttendanceToday()) return;
    const sameContext = () => kelas === selectedGKEditClass && day === gkSelectedDate && attendanceContextIsCurrent(day, generation);
    setBtnLoading(btn, true, 'Mengesahkan...');
    try {
        await ApiClient.request('verifyPin', { class: kelas, pin: input });
    } catch (e) {
        setBtnLoading(btn, false);
        if (!sameContext()) return;
        const kind = pinFailure(e.message);
        showFailurePopup(e, kelas, 'dibuka', () => {
            if (kind && sameContext()) setGKPinError(kind === 'blocked' ? 'PIN disekat sementara.' : 'PIN salah, senarai belum dibuka.');
        });
        return;
    }
    setBtnLoading(btn, false);
    if (!sameContext()) return;
    gkPinVerified = true; gkVerifiedPin = input;
    document.getElementById('gk-pin-section').classList.add('hidden');
    document.getElementById('gk-pin-verified').classList.remove('hidden');
    document.getElementById('gk-save-btn').disabled = false;
    clearGKPinError();
    renderGKStudents(kelas, appData.classRecords[kelas]);
    showToast("PIN disahkan. Anda boleh edit senarai murid.", "success");
}

function updateGKPanelAbsentCount() {
    const cbs = document.querySelectorAll('.gk-student-checkbox');
    let a = 0;
    cbs.forEach(cb => {
        const card = cb.nextElementSibling;
        const st = card.querySelector('.gk-status-indicator');
        if (!cb.checked) { a++; st.innerHTML = '<span class="text-rose-600 font-extrabold text-xs bg-rose-100 px-2 py-0.5 rounded-md">TIDAK HADIR</span>'; }
        else st.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-600"></i>';
    });
    document.getElementById('gk-panel-absent-count').innerText = a;
}
function saveGKStudentAttendanceEdit() {
    if (!selectedGKEditClass || !gkPinVerified) return;
    if (gkSelectedDate !== getTodayString()) { showToast("Hanya boleh edit untuk hari ini.", "error"); return; }
    if (!requireAttendanceToday()) return;
    const kelas = selectedGKEditClass, day = gkSelectedDate, generation = attendanceDayGeneration, pin = gkVerifiedPin;
    const sameContext = () => gkPinVerified && kelas === selectedGKEditClass && day === gkSelectedDate && attendanceContextIsCurrent(day, generation);
    const rec = appData.classRecords[kelas];
    const old = [...(rec.absentStudents || [])];
    const nw = [];
    document.querySelectorAll('.gk-student-checkbox').forEach(cb => { if (!cb.checked) nw.push(cb.value); });
    const add = nw.filter(s => !old.includes(s));
    const rem = old.filter(s => !nw.includes(s));
    if (add.length === 0 && rem.length === 0) { showToast("Tiada perubahan.", "info"); return; }
    let dh = '';
    if (add.length) { dh += `<div class="text-left mt-2 bg-rose-50 border border-rose-200 p-2.5 rounded-xl"><p class="font-bold text-rose-800 text-[13px] mb-1"><i class="fa-solid fa-plus-circle mr-1"></i>Ditambah ke TIDAK HADIR (${add.length}):</p><ul class="list-disc list-inside text-[13px] text-slate-700 space-y-0.5">`; add.forEach(s => dh += `<li>${escapeHtml(s)}</li>`); dh += `</ul></div>`; }
    if (rem.length) { dh += `<div class="text-left mt-2 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl"><p class="font-bold text-emerald-800 text-[13px] mb-1"><i class="fa-solid fa-minus-circle mr-1"></i>Dikeluarkan dari TIDAK HADIR (${rem.length}):</p><ul class="list-disc list-inside text-[13px] text-slate-700 space-y-0.5">`; rem.forEach(s => dh += `<li>${escapeHtml(s)}</li>`); dh += `</ul></div>`; }
    dh += `<div class="text-center mt-3 pt-3 border-t border-slate-200"><p class="text-[13px] font-bold text-slate-800">Jumlah TIDAK HADIR baharu: <span class="text-rose-600">${nw.length} orang</span></p></div>`;
    showCustomConfirmModal({
        title: `Sahkan Perubahan Kelas ${selectedGKEditClass}?`, html: dh, actionText: "Ya, Simpan", actionClass: "bg-emerald-600 hover:bg-emerald-700",
        onConfirm: async () => {
            if (!sameContext()) {
                if (checkDateChange()) refreshToday();
                showToast('Tarikh atau sesi telah berubah. Sila buka senarai hari ini semula.', 'info');
                return;
            }
            let saved;
            try {
                saved = await ApiClient.request('editAbsent', {
                    date: day, class: kelas, pin, absentStudents: nw
                }, { onBusy: showBusyNotice });
            } catch (e) {
                if (!sameContext()) {
                    if (checkDateChange()) refreshToday();
                    showToast('Semak rekod ' + day + '; perubahan tidak dapat disahkan.', 'info');
                } else showFailurePopup(e, kelas, 'disimpan');
                return;
            }
            if (!sameContext()) {
                if (checkDateChange()) refreshToday();
                showToast('Perubahan bagi ' + day + ' disimpan. Paparan hari ini tidak diubah.', 'success');
                return;
            }
            rec.absentStudents = nw;
            if (!rec.absentEditLog) rec.absentEditLog = [];
            rec.absentEditLog.push({ timestamp: saved.timestamp, editedBy: currentUser ? currentUser.name : 'Guru Kelas' });
            renderGKChecklist(); closeGKDetailPanel();
            showResultPopup({ type: 'success', title: 'Perubahan disimpan',
                html: `<p class="text-lg font-black text-slate-800">${escapeHtml(kelas)}</p><p>Murid tidak hadir: <strong>${nw.length}</strong></p>` });
        }
    });
}
function closeGKDetailPanel() { document.getElementById('gk-detail-panel').classList.add('hidden'); selectedGKEditClass = null; gkPinVerified = false; gkVerifiedPin = ''; }

