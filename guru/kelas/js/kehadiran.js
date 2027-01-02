// Kehadiran Kelas: Borang kehadiran guru mata pelajaran
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= ATTENDANCE =================
function checkStudentAttendanceRequirement() {
    addPanelShown = attendanceReadyFor() && canAddAbsent();
    const kelas = document.getElementById('select-kelas').value;
    const pP = document.getElementById('panel-status-info'), pC = document.getElementById('panel-murid-first-period');
    const pI = document.getElementById('pin-instruction-text'), pB = document.getElementById('pin-badge-status');
    if (!attendanceReadyFor()) {
        pP.classList.remove('hidden'); pC.classList.add('hidden');
        pP.innerHTML = '<h4 class="text-sm font-bold text-amber-900">Rekod hari ini belum disahkan.</h4><p class="text-[13px] text-slate-600">Semak sambungan internet dan tekan Cuba lagi di atas.</p>';
        pI.innerText = 'Tunggu rekod hari ini disahkan sebelum memasukkan PIN.';
        pB.innerText = 'Belum Disahkan'; pB.className = 'text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-300';
        return;
    }
    if (!kelas) {
        pP.classList.remove('hidden'); pC.classList.add('hidden');
        pP.innerHTML = `<div class="w-12 h-12 bg-sky-100 rounded-xl flex items-center justify-center text-sky-600 text-xl shadow-inner"><i class="fa-solid fa-chalkboard"></i></div><h4 class="text-sm font-bold text-slate-800">Sila Pilih Kelas Dahulu</h4><p class="text-[13px] text-slate-500 max-w-sm">Senarai nama murid akan muncul di sini.</p>`;
        pI.innerText = "Masukkan 3-digit PIN.";
        pB.innerText = "Sila Pilih Kelas"; pB.className = "text-xs font-bold px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 border border-amber-300";
        return;
    }
    const rec = appData.classRecords[kelas]; const today = getTodayString();
    const locked = rec.pinLocked;
    if (!reqPeriods(today, kelas).length) {
        pP.classList.remove('hidden'); pC.classList.add('hidden');
        pP.innerHTML = `<h4 class="text-sm font-bold text-slate-800">${noSessionText(today)}</h4><p class="text-[13px] text-slate-500">Tiada kehadiran perlu diisi.</p>`;
        pI.innerText = 'PIN tidak diperlukan.'; pB.innerText = 'Tiada PdPc';
        pB.className = "text-xs font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 border border-slate-300";
        return;
    }
    if (locked) { pI.innerHTML = `<strong>Kelas ${escapeHtml(kelas)}</strong> dikunci hari ini. Masukkan <strong>PIN SAMA</strong>.`; pB.innerText = "PIN Dikunci"; pB.className = "text-xs font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 border border-emerald-300"; }
    else { pI.innerHTML = `Anda <strong>guru pertama</strong> bagi ${escapeHtml(kelas)}. Masukkan PIN sah.`; pB.innerText = "PIN Belum Dikunci"; pB.className = "text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300"; }
    if (rec.studentAttendanceCompleted && !addPanelShown) {
        pP.classList.remove('hidden'); pC.classList.add('hidden');
        pP.innerHTML = `<div class="w-16 h-16 bg-emerald-100 rounded-2xl flex items-center justify-center text-emerald-600 text-2xl shadow-inner mb-2"><i class="fa-solid fa-circle-check"></i></div><h4 class="text-base font-extrabold text-slate-800">Kehadiran Murid Telah Selesai!</h4><p class="text-[13px] text-slate-500 max-w-sm">Kehadiran <strong>${escapeHtml(kelas)}</strong> disahkan. Isi kehadiran guru dengan PIN.</p>`;
    } else { pP.classList.add('hidden'); pC.classList.remove('hidden'); renderStudentChecklist(kelas); }
}
function renderStudentChecklist(kelas) {
    const c = document.getElementById('student-list-container'); c.innerHTML = '';
    const list = appData.studentsMap[kelas] || [];
    const m = [], f = [];
    list.forEach(n => { const cl = cleanNameString(n); if (detectGender(n) === 'P') f.push(cl); else m.push(cl); });
    m.sort((a,b)=>a.localeCompare(b)); f.sort((a,b)=>a.localeCompare(b));
    const record = appData.classRecords[kelas];
    const badge = document.getElementById('murid-panel-badge');
    badge.lastChild.textContent = extraMode && record?.studentAttendanceCompleted ? 'Guru Tambahan' : 'Guru Masa Pertama';
    const marked = new Set(extraMode && record?.studentAttendanceCompleted ? record.absentStudents : []);
    if (extraMode && record?.studentAttendanceCompleted) c.innerHTML = '<p class="p-2.5 rounded-xl bg-violet-50 border border-violet-200 text-[13px] font-bold text-violet-900">Kehadiran sudah direkod. Anda boleh MENAMBAH murid tidak hadir daripada kumpulan anda. Tanda guru terdahulu dikunci.</p>';
    let idx = 0;
    const render = (t, arr, bg) => {
        if (arr.length === 0) return;
        const h = document.createElement('div'); h.className = `text-[13px] font-bold px-3 py-1.5 rounded-xl ${bg} flex justify-between items-center mt-2`;
        h.innerHTML = `<span><i class="fa-solid fa-user-group mr-1.5"></i>${t}</span><span class="text-xs font-extrabold bg-white/80 px-2 py-0.5 rounded-full">${arr.length}</span>`;
        c.appendChild(h);
        const g = document.createElement('div'); g.className = 'grid grid-cols-1 sm:grid-cols-2 gap-2 mt-1.5';
        arr.forEach(s => {
            idx++;
            const it = document.createElement('label'); it.className = 'student-checkbox-label cursor-pointer block';
            it.innerHTML = `<input type="checkbox" checked value="${escapeHtml(s)}" onchange="updateStudentCounters()" class="student-checkbox hidden"><div class="student-card p-2.5 rounded-2xl border border-slate-200 bg-emerald-50/40 transition flex items-center justify-between"><div class="flex items-center space-x-2.5 min-w-0"><span class="w-6 h-6 rounded-full bg-slate-200/70 text-slate-700 text-xs font-bold flex items-center justify-center shrink-0">${idx}</span><span class="text-[13px] font-bold text-slate-800 truncate">${escapeHtml(s)}</span></div><span class="status-indicator text-emerald-600 font-bold text-[13px] shrink-0 ml-1"><i class="fa-solid fa-circle-check"></i></span></div>`;
            g.appendChild(it);
        });
        c.appendChild(g);
    };
    render('Lelaki', m, 'bg-sky-100 text-sky-900 border border-sky-200');
    render('Perempuan', f, 'bg-rose-100 text-rose-900 border border-rose-200');
    c.querySelectorAll('.student-checkbox').forEach(cb => {
        if (!marked.has(cb.value)) return;
        cb.checked = false; cb.disabled = true; cb.closest('label').classList.add('opacity-60');
    });
    updateStudentCounters();
}
function updateStudentCounters() {
    const cbs = document.querySelectorAll('.student-checkbox');
    let t = cbs.length, a = 0;
    cbs.forEach(cb => {
        const card = cb.nextElementSibling; const st = card.querySelector('.status-indicator');
        if (!cb.checked) { a++; st.innerHTML = '<span class="text-rose-600 font-extrabold text-xs bg-rose-100 px-2 py-0.5 rounded-md">TIDAK HADIR</span>'; }
        else st.innerHTML = '<i class="fa-solid fa-circle-check text-emerald-600"></i>';
    });
    document.getElementById('student-count-total').innerText = t;
    document.getElementById('student-count-absent').innerText = a;
}
function showBusyNotice() {
    const msg = document.getElementById('modal-confirm-message');
    msg.innerHTML = '<p class="text-center text-sm font-bold text-amber-700 py-3">Ramai sedang menghantar. Tunggu sebentar, <u>jangan tutup halaman ini</u>.</p>';
    const ba = document.getElementById('modal-confirm-btn-action');
    ba.innerHTML = '<span class="btn-spinner"></span>Menunggu giliran...';
}
function showResultPopup({ type, title, html, btnText = 'OK', onClose }) {
    const ok = type === 'success', warn = type === 'warning';
    const tone = ok ? ['border-emerald-500','bg-emerald-100 text-emerald-600','text-emerald-700','bg-emerald-600 hover:bg-emerald-700','fa-circle-check']
        : warn ? ['border-amber-500','bg-amber-100 text-amber-600','text-amber-700','bg-amber-600 hover:bg-amber-700','fa-triangle-exclamation']
        : ['border-rose-500','bg-rose-100 text-rose-600','text-rose-700','bg-rose-600 hover:bg-rose-700','fa-circle-xmark'];
    const m = document.getElementById('modal-result'), btn = document.getElementById('result-btn');
    document.getElementById('result-card').className = `bg-white rounded-3xl max-w-sm w-full p-6 shadow-2xl border-4 ${tone[0]} space-y-4 text-center max-h-[90vh] overflow-y-auto`;
    const icon = document.getElementById('result-icon');
    icon.className = `w-20 h-20 rounded-full flex items-center justify-center text-4xl mx-auto ${tone[1]}`;
    icon.innerHTML = `<i class="fa-solid ${tone[4]}"></i>`;
    const h = document.getElementById('result-title');
    h.className = `font-black text-xl uppercase leading-tight ${tone[2]}`;
    h.innerText = title;
    document.getElementById('result-body').innerHTML = html;
    btn.className = `w-full py-3.5 text-white font-black rounded-2xl text-sm shadow-md ${tone[3]}`;
    btn.innerText = btnText;
    btn.onclick = () => { m.classList.add('hidden'); m.classList.remove('flex'); if (onClose) onClose(); };
    if (document.activeElement) document.activeElement.blur();
    m.classList.remove('hidden'); m.classList.add('flex');
}
// Jenis kegagalan berkaitan PIN: 'wrong', 'used', 'blocked' atau '' (bukan PIN)
function pinFailure(msg) {
    if (msg === 'PIN tidak sepadan' || msg === 'PIN tidak sah') return 'wrong';
    if (String(msg).startsWith('PIN telah digunakan')) return 'used';
    if (String(msg).startsWith('Terlalu banyak cubaan')) return 'blocked';
    return '';
}
function shakeElement(el) { el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake'); }
function setPinError(text) {
    [1,2,3].forEach(n => { const b = document.getElementById(`pin-${n}`); b.value = ''; b.classList.add('pin-wrong'); });
    const p = document.getElementById('pin-error');
    p.innerText = text; p.classList.remove('hidden');
    shakeElement(document.getElementById('pin-boxes'));
    const first = document.getElementById('pin-1');
    first.scrollIntoView({ block: 'center' });
    first.focus({ preventScroll: true });
}
function clearPinError() {
    [1,2,3].forEach(n => document.getElementById(`pin-${n}`).classList.remove('pin-wrong'));
    document.getElementById('pin-error').classList.add('hidden');
}
function setGKPinError(text) {
    const input = document.getElementById('gk-pin-input'), p = document.getElementById('gk-pin-error');
    input.value = ''; input.classList.add('pin-wrong');
    p.innerText = text; p.classList.remove('hidden');
    shakeElement(input);
    input.focus();
}
function clearGKPinError() {
    document.getElementById('gk-pin-input').classList.remove('pin-wrong');
    document.getElementById('gk-pin-error').classList.add('hidden');
}
// result = 'direkodkan' (borang guru), 'dibuka' atau 'disimpan' (Guru Kelas)
function showFailurePopup(e, kelas, result, onClose) {
    const kind = pinFailure(e.message), k = `<strong>${escapeHtml(kelas)}</strong>`;
    const not = { direkodkan: 'Kehadiran anda <strong class="text-rose-600">BELUM direkodkan</strong>.', dibuka: 'Senarai murid <strong class="text-rose-600">BELUM dibuka</strong>.', disimpan: 'Perubahan anda <strong class="text-rose-600">BELUM disimpan</strong>.' }[result];
    if (e.network && result !== 'dibuka') {
        showResultPopup({ type: 'warning', title: 'Sambungan gagal', btnText: 'OK, saya akan semak',
            html: `<p><strong>Belum pasti</strong> sama ada ${result === 'disimpan' ? 'perubahan' : 'kehadiran'} kelas ${k} sudah ${result}.</p><p>Semak internet, <strong>muat semula halaman</strong> dan semak dahulu sebelum hantar lagi.</p>`, onClose });
        return;
    }
    const title = { wrong: 'PIN salah', used: 'PIN salah', blocked: 'PIN disekat sementara', '': `Tidak ${result}` }[kind];
    const help = {
        wrong: `Semak Kad PIN kelas ${k} dan cuba lagi.`,
        used: `${escapeHtml(e.message)}. Gunakan Kad PIN kelas ${k}.`,
        blocked: `Terlalu banyak cubaan PIN salah. Tunggu 10–15 minit, atau jumpa Guru Kelas / pentadbir.`,
        '': escapeHtml(e.message || 'Ralat tidak diketahui')
    }[kind];
    showResultPopup({ type: 'error', title, btnText: kind === 'wrong' || kind === 'used' ? 'Cuba Lagi' : 'OK, saya faham', html: `<p class="text-base">${not}</p><p>${help}</p>`, onClose });
}
function movePinFocus(cur, e) { clearPinError(); e.target.value = e.target.value.toUpperCase(); if (e.target.value.length >= 1 && cur < 3) document.getElementById(`pin-${cur+1}`).focus(); }
function handleSubmitGuru(event) {
    event.preventDefault();
    if (!requireAttendanceToday()) return;
    const day = getTodayString(), generation = attendanceDayGeneration;
    const kelas = document.getElementById('select-kelas').value;
    const guru = document.getElementById('select-guru').value;
    const catatan = document.getElementById('input-catatan').value.trim();
    const enteredPin = `${document.getElementById('pin-1').value}${document.getElementById('pin-2').value}${document.getElementById('pin-3').value}`.toUpperCase();
    if (!kelas) { showToast("Sila pilih kelas!", "error"); return; }
    if (!guru) { showToast("Sila pilih guru!", "error"); return; }
    if (appData.selectedPeriods.length === 0) { showToast("Sila pilih sekurang-kurangnya satu Masa!", "error"); return; }
    const place = readLocation();
    if (!place) { showToast("Sila pilih lokasi PdPc!", "error"); return; }
    if (enteredPin.length < 3) { showToast("Sila masukkan PIN 3-character!", "error"); return; }
    const rec = appData.classRecords[kelas];
    const conflicts = appData.selectedPeriods.filter(p => extraMode ? entries(rec.periods[p]).some(x => x.guru === guru) : rec.periods[p]);
    if (conflicts.length) { showToast(extraMode ? `Nama anda sudah direkod bagi Masa ${conflicts.join(', ')}.` : `Masa ${conflicts.join(', ')} telah diisi.`, "error"); renderPeriodButtons(); return; }
    const sorted = [...appData.selectedPeriods].sort((a,b)=>a-b);
    const tRange = sorted.length === 1 ? formatPeriodTime(sorted[0]) : getPeriodRangeText(sorted[0], sorted[sorted.length-1]);
    let pv = `<div class="space-y-2 text-left"><div class="bg-slate-50 p-3 rounded-xl border border-slate-200 space-y-1.5"><div class="flex justify-between text-[13px]"><span class="text-slate-500">Kelas:</span><span class="font-bold text-slate-800">${escapeHtml(kelas)}</span></div><div class="flex justify-between text-[13px] gap-2"><span class="text-slate-500 shrink-0">Guru:</span><span class="font-bold text-slate-800 text-right">${escapeHtml(guru)}</span></div><div class="flex justify-between text-[13px]"><span class="text-slate-500">Masa:</span><span class="font-bold text-slate-800">Masa ${sorted.join(', ')}</span></div><div class="flex justify-between text-[13px]"><span class="text-slate-500">Waktu:</span><span class="font-bold text-emerald-700">${tRange}</span></div>${catatan ? `<div class="flex justify-between text-[13px] gap-2"><span class="text-slate-500 shrink-0">Catatan:</span><span class="font-bold text-slate-800 text-right">${escapeHtml(catatan)}</span></div>` : ''}</div>`;
    if (!rec.studentAttendanceCompleted) {
        const ab = [];
        document.querySelectorAll('.student-checkbox').forEach(cb => { if (!cb.checked) ab.push(cb.value); });
        const tot = document.querySelectorAll('.student-checkbox').length;
        pv += `<div class="bg-emerald-50 p-3 rounded-xl border border-emerald-200"><p class="font-bold text-emerald-800 text-[13px] mb-1.5"><i class="fa-solid fa-clipboard-check mr-1"></i>Kehadiran Murid:</p><div class="flex justify-between text-[13px] mb-1"><span class="text-slate-600">Hadir:</span><span class="font-bold text-emerald-700">${tot - ab.length} / ${tot}</span></div><div class="flex justify-between text-[13px]"><span class="text-slate-600">Tidak Hadir:</span><span class="font-bold text-rose-600">${ab.length}</span></div>${ab.length > 0 ? `<div class="mt-2 pt-2 border-t border-emerald-200 text-xs text-rose-700"><strong>Tidak Hadir:</strong> ${escapeHtml(ab.join(', '))}</div>` : ''}</div>`;
    }
    pv += `<div class="bg-sky-50 p-3 rounded-xl border border-sky-200 text-[13px]">Lokasi: <strong>${escapeHtml(place.location)}</strong>${place.location === CLASSROOM ? '' : `<br>Murid sampai: <strong>${escapeHtml(place.arrival || 'tidak diisi')}</strong>`}</div>`;
    const joined = sorted.filter(p => rec.periods[p]);
    if (joined.length) {
        pv += `<div class="bg-violet-50 p-3 rounded-xl border border-violet-200 text-[13px] text-violet-900">${joined.map(p => `Masa ${p} sudah diisi oleh <strong>${escapeHtml(teacherNames(rec.periods[p]))}</strong>.`).join('<br>')}<br>Tambah nama anda sebagai guru tambahan?</div>`;
        if (canAddAbsent()) {
            const added = [...document.querySelectorAll('.student-checkbox')].filter(cb => !cb.checked && !cb.disabled).map(cb => cb.value);
            pv += `<div class="text-[13px]">Murid tidak hadir yang anda tambah: <strong>${added.length ? added.map(escapeHtml).join(', ') : 'tiada'}</strong></div>`;
        }
    }
    pv += `</div>`;
    showCustomConfirmModal({ title: "Sahkan Kehadiran?", html: pv, actionText: "Ya, Sahkan", actionClass: "bg-emerald-600 hover:bg-emerald-700", onConfirm: () => actuallySubmitGuru(kelas, guru, catatan, enteredPin, place, day, generation) });
}
async function actuallySubmitGuru(kelas, guru, catatan, enteredPin, place, today, generation) {
    if (!attendanceContextIsCurrent(today, generation)) {
        if (checkDateChange()) refreshToday();
        showToast('Tarikh atau rekod telah berubah. Sila semak borang sebelum mengesahkan semula.', 'info');
        return;
    }
    const rec = appData.classRecords[kelas];
    if (!rec || kelas !== document.getElementById('select-kelas').value || !appData.selectedPeriods.length) {
        showToast('Pilihan kelas atau masa telah berubah. Sila semak borang semula.', 'info');
        return;
    }

    let absentStudents = rec.absentStudents;
    const extra = extraMode;
    if (!rec.studentAttendanceCompleted || canAddAbsent()) {
        const ab = [];
        document.querySelectorAll('.student-checkbox').forEach(cb => { if (!cb.checked) ab.push(cb.value); });
        absentStudents = ab;
    }
    const chosen = [...appData.selectedPeriods];
    const note = catatan || 'Tiada catatan';
    let saved;
    try {
        saved = await ApiClient.request('submitAttendance', {
            date: today, class: kelas, pin: enteredPin, absentStudents, extra,
            periods: chosen.map(p => ({ period: p, teacher: guru, note, ...place }))
        }, { onBusy: showBusyNotice });
    } catch (e) {
        if (!attendanceContextIsCurrent(today, generation)) {
            if (checkDateChange()) refreshToday();
            showToast('Semak rekod ' + today + ' sebelum menghantar semula; penghantaran tidak dapat disahkan.', 'info');
            return;
        }
        const kind = pinFailure(e.message);
        showFailurePopup(e, kelas, 'direkodkan', kind ? () => { if (attendanceContextIsCurrent(today, generation)) setPinError(kind === 'blocked' ? 'PIN disekat sementara. Kehadiran belum direkod.' : 'PIN salah, belum direkod.'); } : null);
        refreshToday();   // mungkin guru lain sudah isi
        return;
    }
    if (!attendanceContextIsCurrent(today, generation)) {
        if (checkDateChange()) refreshToday();
        showToast('Kehadiran bagi ' + today + ' telah direkodkan. Borang hari baharu tidak diubah.', 'success');
        return;
    }
    rec.pinLocked = true;
    rec.absentStudents = saved.absentStudents || absentStudents;
    rec.studentAttendanceCompleted = true;
    chosen.forEach(p => {
        const entry = { guru, timestamp: saved.timestamp, note, loc: place.location, arr: place.arrival };
        if (rec.periods[p]) (rec.periods[p].extra = rec.periods[p].extra || []).push(entry);
        else rec.periods[p] = entry;
    });
    extraMode = false;
    resetLocation();

    clearPinError();
    const done = [...chosen].sort((a,b)=>a-b);
    showResultPopup({ type: 'success', title: 'Kehadiran direkodkan',
        html: `<p class="text-lg font-black text-slate-800">${escapeHtml(kelas)} · Masa ${done.join(', ')}</p><p>${escapeHtml(guru)}</p><p>Murid tidak hadir: <strong>${(rec.absentStudents || []).length}</strong></p><p class="text-[13px] text-slate-500">${escapeHtml(saved.timestamp || '')}</p>` });
    saveRememberedTeacher();
    document.getElementById('input-catatan').value = '';
    document.getElementById('pin-1').value = '';
    document.getElementById('pin-2').value = '';
    document.getElementById('pin-3').value = '';
    resetPeriodSelection();
    checkStudentAttendanceRequirement();
}

