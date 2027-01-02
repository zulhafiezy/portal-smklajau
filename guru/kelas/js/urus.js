// Kehadiran Kelas: Urus guru, kelas, PIN dan import CSV
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= TEACHER MGMT =================
function loadTeachersForEdit() {
    const f = document.getElementById('admin-select-jantina-guru')?.value || 'SEMUA';
    const ta = document.getElementById('textarea-guru-names'); const b = document.getElementById('admin-guru-count-badge');
    if (!ta || !b) return;
    let fl = [...appData.teachers]; if (f !== 'SEMUA') fl = fl.filter(g => g.gender === f);
    fl.sort((a,b) => a.name.localeCompare(b.name));
    ta.value = fl.map(g => `${cleanNameString(g.name)} (${g.gender})`).join('\n');
    b.innerText = `${fl.length} Guru`;
    const totalGuru = appData.teachers.length;
    const guruL = appData.teachers.filter(g => g.gender === 'L').length;
    const guruP = appData.teachers.filter(g => g.gender === 'P').length;
    const statEl = document.getElementById('admin-guru-quick-stats');
    if (statEl) { document.getElementById('stats-guru-total').innerText = totalGuru; document.getElementById('stats-guru-L').innerText = guruL; document.getElementById('stats-guru-P').innerText = guruP; }
}
function autoFormatAndDetectGuruGendersInTextarea() {
    const ta = document.getElementById('textarea-guru-names');
    const lines = ta.value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (!lines.length) { showToast("Tiada nama!", "error"); return; }
    const p = lines.map(line => {
        const u = line.toUpperCase(); let eg = null;
        if (u.includes('(P)') || u.includes('[P]') || u.endsWith(' P')) eg = 'P';
        else if (u.includes('(L)') || u.includes('[L]') || u.endsWith(' L')) eg = 'L';
        const cn = cleanNameString(line); return { name: cn, gender: eg || detectGender(cn) };
    });
    p.sort((a,b) => a.name.localeCompare(b.name));
    ta.value = p.map(i => `${i.name} (${i.gender})`).join('\n');
    showToast("A-Z diselaraskan!", "success");
}
async function saveGuruFromTextarea(btn) {
    const f = document.getElementById('admin-select-jantina-guru').value;
    const lines = document.getElementById('textarea-guru-names').value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (f === 'SEMUA') appData.teachers = lines.map(l => ({ name: cleanNameString(l), gender: detectGender(l) }));
    else {
        const upd = lines.map(l => ({ name: cleanNameString(l), gender: detectGender(l) }));
        let rem = appData.teachers.filter(g => g.gender !== f);
        upd.forEach(u => { rem = rem.filter(g => g.name.toLowerCase() !== u.name.toLowerCase()); });
        appData.teachers = [...rem, ...upd];
    }
    appData.teachers.sort((a,b) => a.name.localeCompare(b.name));
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menyimpan...');
        try { await ApiClient.request('saveTeachers', { teachers: appData.teachers }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    populateDropdowns(); renderAdminDashboard();
    showToast("Data guru disimpan!", "success");
}
function toggleNewTeacherModal(s) { const m = document.getElementById('modal-add-teacher'); if (s) { m.classList.remove('hidden'); m.classList.add('flex'); } else { m.classList.add('hidden'); m.classList.remove('flex'); } }
async function submitBulkNewTeachers(btn) {
    const lines = document.getElementById('textarea-modal-teachers').value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (!lines.length) { showToast("Masukkan nama!", "error"); return; }
    let n = 0;
    lines.forEach(x => { const c = cleanNameString(x); if (!appData.teachers.some(g => g.name.toLowerCase() === c.toLowerCase())) { appData.teachers.push({ name: c, gender: detectGender(x) }); n++; } });
    appData.teachers.sort((a,b) => a.name.localeCompare(b.name));
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menyimpan...');
        try { await ApiClient.request('saveTeachers', { teachers: appData.teachers }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    populateDropdowns(); renderAdminDashboard(); toggleNewTeacherModal(false);
    document.getElementById('textarea-modal-teachers').value = '';
    showToast(`${n} guru ditambah!`, "success");
}

// ================= CLASS MGMT =================
function toggleNewClassModal(s) { const m = document.getElementById('modal-add-class'); if (s) { m.classList.remove('hidden'); m.classList.add('flex'); } else { m.classList.add('hidden'); m.classList.remove('flex'); } }
async function submitBulkNewClass(btn) {
    const nm = document.getElementById('input-modal-class-name').value.trim().toUpperCase();
    if (!nm) { showToast("Masukkan nama kelas!", "error"); return; }
    const lines = document.getElementById('textarea-modal-students').value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    const studentList = lines.length ? lines : ["Ahmad Danial (L)", "Siti Nurhaliza (P)"];
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menyimpan...');
        try { await ApiClient.request('saveClass', { name: nm, students: studentList }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    if (!appData.classes.includes(nm)) appData.classes.push(nm);
    if (!lines.length) appData.studentsMap[nm] = ["Ahmad Danial (L)", "Siti Nurhaliza (P)"];
    else {
        const p = lines.map(line => {
            const u = line.toUpperCase(); let eg = null;
            if (u.includes('(P)') || u.includes('[P]') || u.endsWith(' P')) eg = 'P';
            else if (u.includes('(L)') || u.includes('[L]') || u.endsWith(' L')) eg = 'L';
            const cn = cleanNameString(line);
            return `${cn} (${eg || detectGender(cn)})`;
        });
        p.sort((a,b) => cleanNameString(a).localeCompare(cleanNameString(b)));
        appData.studentsMap[nm] = p;
    }
    initDataStructure(); populateDropdowns(); renderAdminDashboard(); renderGKChecklist();
    document.getElementById('admin-select-kelas-murid').value = nm; loadClassStudentsForEdit();
    toggleNewClassModal(false);
    document.getElementById('input-modal-class-name').value = '';
    document.getElementById('textarea-modal-students').value = '';
    showToast(`Kelas ${nm} ditambah!`, "success");
}
function autoFormatAndDetectGendersInTextarea() {
    const ta = document.getElementById('textarea-student-names');
    const lines = ta.value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (!lines.length) { showToast("Tiada nama!", "error"); return; }
    const p = lines.map(line => {
        const u = line.toUpperCase(); let eg = null;
        if (u.includes('(P)') || u.includes('[P]') || u.endsWith(' P')) eg = 'P';
        else if (u.includes('(L)') || u.includes('[L]') || u.endsWith(' L')) eg = 'L';
        const cn = cleanNameString(line); return { name: cn, gender: eg || detectGender(cn) };
    });
    p.sort((a,b) => a.name.localeCompare(b.name));
    ta.value = p.map(i => `${i.name} (${i.gender})`).join('\n');
    showToast("A-Z diselaraskan!", "success");
}
function loadClassStudentsForEdit() {
    const cl = document.getElementById('admin-select-kelas-murid').value;
    const ta = document.getElementById('textarea-student-names'); const b = document.getElementById('admin-student-count-badge');
    if (!cl) {
        ta.value = ''; b.innerText = '0 Murid';
        document.getElementById('stats-kelas-total').innerText = '0';
        document.getElementById('stats-kelas-L').innerText = '0';
        document.getElementById('stats-kelas-P').innerText = '0';
        return;
    }
    const l = appData.studentsMap[cl] || [];
    const s = [...l].sort((a,bb) => cleanNameString(a).localeCompare(cleanNameString(bb)));
    ta.value = s.map(n => `${cleanNameString(n)} (${detectGender(n)})`).join('\n');
    b.innerText = `${l.length} Murid`;
    const lCount = l.filter(n => detectGender(n) === 'L').length;
    const pCount = l.filter(n => detectGender(n) === 'P').length;
    document.getElementById('stats-kelas-total').innerText = l.length;
    document.getElementById('stats-kelas-L').innerText = lCount;
    document.getElementById('stats-kelas-P').innerText = pCount;
}
async function saveClassStudentsFromTextarea(btn) {
    const cl = document.getElementById('admin-select-kelas-murid').value;
    if (!cl) { showToast("Pilih kelas!", "error"); return; }
    const lines = document.getElementById('textarea-student-names').value.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (!lines.length) { showToast("Senarai kosong!", "error"); return; }
    const p = lines.map(line => {
        const u = line.toUpperCase(); let eg = null;
        if (u.includes('(P)') || u.includes('[P]') || u.endsWith(' P')) eg = 'P';
        else if (u.includes('(L)') || u.includes('[L]') || u.endsWith(' L')) eg = 'L';
        const cn = cleanNameString(line);
        return `${cn} (${eg || detectGender(cn)})`;
    });
    p.sort((a,b) => cleanNameString(a).localeCompare(cleanNameString(b)));
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menyimpan...');
        try { await ApiClient.request('saveStudents', { class: cl, students: p }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    appData.studentsMap[cl] = p;
    loadClassStudentsForEdit(); checkStudentAttendanceRequirement();
    showToast(`${cl} disimpan!`, "success");
}

// ================= PIN =================
async function generateRandomPins(btn) {
    if (!adminLoaded) { showToast('Data pentadbir masih dimuatkan. Cuba sebentar lagi.', 'info'); return; }
    const n = parseInt(document.getElementById('input-pin-count').value);
    const f = document.getElementById('select-pin-type').value;
    if (isNaN(n) || n < 1) { showToast("Bilangan tidak sah!", "error"); return; }
    const cs = f === "NUMERIC" ? "0123456789" : f === "ALPHA" ? "ABCDEFGHJKLMNPQRSTUVWXYZ" : "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
    const g = []; let at = 0;
    while (g.length < n && at < 10000) { at++; let p = ""; for (let i = 0; i < 3; i++) p += cs.charAt(Math.floor(Math.random() * cs.length)); if (!/^\d+E\d+$/.test(p) && !g.includes(p) && !appData.validPinPool.includes(p)) g.push(p); }
    const newPool = [...appData.validPinPool, ...g];
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menjana...');
        try { await ApiClient.request('savePins', { pins: newPool }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    appData.validPinPool = newPool;
    renderAdminDashboard();
    showToast(`Jana ${g.length} PIN!`, "success");
}
function clearAllPins(btn) {
    if (!adminLoaded) { showToast('Data pentadbir masih dimuatkan. Cuba sebentar lagi.', 'info'); return; }
    showCustomConfirmModal({
        title: "Kosongkan Bank PIN?", message: "Semua PIN dipadam.", actionText: "Ya, Kosongkan", actionClass: "bg-rose-600 hover:bg-rose-700",
        onConfirm: async () => {
            if (ApiClient.isEnabled()) {
                await ApiClient.request('savePins', { pins: [] });
            }
            appData.validPinPool = [];
            renderAdminDashboard();
            showToast("Dikosongkan.", "info");
        }
    });
}
async function removePin(i, btn) {
    if (!adminLoaded) { showToast('Data pentadbir masih dimuatkan. Cuba sebentar lagi.', 'info'); return; }
    const newPool = appData.validPinPool.filter((_, idx) => idx !== i);
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, '');
        try { await ApiClient.request('savePins', { pins: newPool }); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    appData.validPinPool = newPool;
    renderAdminDashboard();
    showToast("PIN dipadam.", "info");
}
function resetAllClassPins(btn) {
    if (!requireAttendanceToday()) return;
    const day = getTodayString(), generation = attendanceDayGeneration;
    showCustomConfirmModal({
        title: "Reset PIN & Kehadiran?", message: "PIN & kehadiran murid hari ini akan DIKOSONGKAN.", actionText: "Ya, Reset", actionClass: "bg-rose-600 hover:bg-rose-700",
        onConfirm: async () => {
            if (!attendanceContextIsCurrent(day, generation)) { checkDateChange(); showToast('Tarikh berubah. Sila semak sebelum reset semula.', 'info'); return; }
            if (ApiClient.isEnabled()) {
                await ApiClient.request('resetClassPins', { date: day });
            }
            if (!attendanceContextIsCurrent(day, generation)) { checkDateChange(); showToast('Reset bagi ' + day + ' selesai. Hari baharu tidak diubah.', 'info'); return; }
            appData.classes.forEach(c => { const r = appData.classRecords[c]; r.pinLocked = false; r.studentAttendanceCompleted = false; r.absentStudents = []; r.periods = {}; r.absentEditLog = []; });
            if (!ApiClient.isEnabled()) snapshotToday();
            adminPins = {}; adminPinsDate = day; renderAdminDashboard(); renderGKChecklist(); checkStudentAttendanceRequirement(); updatePeriodButtons();
            showToast("Di-reset!", "info");
        }
    });
}

// ================= CSV =================
function csvEscape(s) { if (s == null) return ''; const str = String(s); return (str.includes(',') || str.includes('"') || str.includes('\n')) ? '"' + str.replace(/"/g,'""') + '"' : str; }
function downloadCSV(csv, fn) { const b = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' }); const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = fn; document.body.appendChild(a); a.click(); document.body.removeChild(a); URL.revokeObjectURL(a.href); }
function exportToCSV() {
    if (!requireAttendanceToday()) return;
    let csv = "Tarikh,Kelas,Masa,Waktu PdPc,Guru,Waktu Rekod,Nota,Bil Tidak Hadir,Senarai Tidak Hadir,Lokasi,Murid Sampai\n";
    let has = false; const today = getTodayString();
    appData.classes.forEach(cl => {
        const r = appData.classRecords[cl];
        Object.keys(r.periods).filter(p => reqPeriods(today, cl).includes(Number(p))).sort((a,b)=>parseInt(a)-parseInt(b)).forEach(p => {
            has = true;
            entries(r.periods[p]).forEach(s => {
            const ab = (r.absentStudents || []).join('; ') || 'Semua Hadir';
            csv += `${csvEscape(today)},${csvEscape(cl)},Masa ${p},${csvEscape(formatPeriodTime(p))},${csvEscape(s.guru)},${csvEscape(s.timestamp)},${csvEscape(s.note)},${(r.absentStudents||[]).length},${csvEscape(ab)},${csvSafe(s.loc)},${csvEscape(s.arr || '')}\n`;
            });
        });
    });
    if (!has) { showToast("Tiada data.", "error"); return; }
    downloadCSV(csv, `kehadiran_${today}.csv`);
    showToast("CSV dimuat turun!", "success");
}
function exportStudentListCSV() {
    let csv = "Kelas,Bil,Nama Murid,Jantina\n";
    appData.classes.forEach(cl => {
        const s = [...(appData.studentsMap[cl] || [])].sort((a,b) => cleanNameString(a).localeCompare(cleanNameString(b)));
        s.forEach((n, i) => csv += `${csvEscape(cl)},${i+1},${csvEscape(cleanNameString(n))},${detectGender(n)}\n`);
    });
    downloadCSV(csv, `senarai_murid_${getTodayString()}.csv`);
    showToast("Murid dieksport!", "success");
}
function exportTeacherListCSV() {
    let csv = "Bil,Nama Guru,Jantina\n";
    [...appData.teachers].sort((a,b) => a.name.localeCompare(b.name)).forEach((g, i) => csv += `${i+1},${csvEscape(cleanNameString(g.name))},${g.gender}\n`);
    downloadCSV(csv, `senarai_guru_${getTodayString()}.csv`);
    showToast("Guru dieksport!", "success");
}

