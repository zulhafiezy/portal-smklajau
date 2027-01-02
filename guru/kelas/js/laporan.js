// Kehadiran Kelas: Laporan mingguan, belum diisi, eksport, laporan murid dan PDF
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= LAPORAN MINGGUAN =================
async function loadReportSettings() {
    const list = document.getElementById('report-list');
    setReportControls(false);
    showSchedule(null, 'Menyemak jadual...');
    list.innerHTML = '<p class="text-[13px] text-slate-500">Memuatkan...</p>';
    try {
        const r = await ApiClient.request('getReportSettings');
        document.getElementById('report-enabled').checked = r.enabled;
        document.getElementById('report-day').value = r.day;
        document.getElementById('report-hour').value = r.hour;
        document.getElementById('report-status').innerText = r.lastRun ? `Kali terakhir: ${r.lastRun} (${r.lastResult})` : 'Belum pernah dijana.';
        setReportControls(true);
        showSchedule(r.enabled);
        list.innerHTML = r.files.map(f => `<div class="flex justify-between items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50"><span class="text-[13px] font-semibold text-slate-700 break-all">${escapeHtml(f.name)}</span><button type="button" onclick="downloadReport('${escapeHtml(f.id)}', this)" class="shrink-0 px-3 py-1.5 bg-slate-800 text-white rounded-lg text-[13px] font-bold">Muat Turun</button></div>`).join('');
    } catch (e) { list.innerHTML = ''; showSchedule(null, 'Status jadual tidak dapat disemak.'); showToast(e.message, 'error'); }
}
function setReportControls(on) { ['report-enabled','report-day','report-hour'].forEach(id => document.getElementById(id).disabled = !on); }
function showSchedule(active, text) {
    const el = document.getElementById('report-schedule');
    const day = document.getElementById('report-day').selectedOptions[0].text;
    const hour = document.getElementById('report-hour').selectedOptions[0].text;
    el.className = 'text-[13px] font-bold p-3 rounded-xl ' + (active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-600');
    el.innerText = text || (active ? `✅ AKTIF: PDF dijana setiap ${day}, sekitar ${hour}.` : '⏸️ TIDAK AKTIF: tiada laporan automatik.');
}
// Disimpan terus setiap kali tick, hari atau jam diubah
async function saveReportSettings() {
    const enabled = document.getElementById('report-enabled').checked;
    const day = Number(document.getElementById('report-day').value), hour = Number(document.getElementById('report-hour').value);
    setReportControls(false);
    showSchedule(null, 'Menyimpan jadual...');
    try {
        await ApiClient.request('saveReportSettings', { enabled, day, hour });
        showToast(enabled ? 'Jadual disimpan.' : 'Laporan automatik dimatikan.', 'success');
        setReportControls(true);
        showSchedule(enabled);
    } catch (e) {
        showToast(e.message, 'error');
        await loadReportSettings();   // papar semula keadaan sebenar
    }
}
async function generateReportNow(btn) {
    setBtnLoading(btn, true, 'Menjana...');
    try {
        const r = await ApiClient.request('generateReport');
        showToast(r.created ? 'PDF dijana.' : 'Tiada data dalam 7 hari ini.', r.created ? 'success' : 'info');
        await loadReportSettings();
    } catch (e) { showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
}
async function downloadReport(id, btn) {
    setBtnLoading(btn, true, 'Memuat...');
    try {
        const f = await ApiClient.request('downloadReport', { id });
        savePdfFile(f);
    } catch (e) { showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
}

// ================= INGAT NAMA =================
// Nama kini datang dari log masuk portal, jadi fungsi ini tidak buat apa-apa
function saveRememberedTeacher() {
    return;
    try {
        const name = document.getElementById('select-guru').value;
        if (document.getElementById('remember-guru').checked && name) localStorage.setItem('rememberTeacher', name);
        else if (!document.getElementById('remember-guru').checked) localStorage.removeItem('rememberTeacher');
    } catch(e) {}
}
function restoreRememberedTeacher() {
    return;
    try {
        const name = localStorage.getItem('rememberTeacher');
        const sel = document.getElementById('select-guru');
        if (name && [...sel.options].some(o => o.value === name)) { sel.value = name; document.getElementById('remember-guru').checked = true; }
    } catch(e) {}
}

// ================= BELUM DIISI HARI INI =================
async function loadTodayStatus(btn) {
    setBtnLoading(btn, true, 'Memuat...');
    await refreshToday();
    setBtnLoading(btn, false);
    renderTodayStatus();
}
function renderTodayStatus(now = new Date()) {
    updateSessionCards(now);
    const date = fmtDateStr(now);
    const box = document.getElementById('today-status');
    if (!attendanceReadyFor(date)) {
        box.innerHTML = '<div class="p-4 rounded-xl border border-amber-200 bg-amber-50 text-[13px] font-bold text-amber-900">Rekod hari ini belum disahkan. Tekan Muat Semula selepas internet kembali.</div>';
        todayText = '';
        return;
    }
    if (!isSchoolDay(date)) {
        box.innerHTML = `<div class="p-4 rounded-xl border border-amber-200 bg-amber-50 text-[13px] font-bold text-amber-900">${DAY_LABEL[now.getDay()]} bukan hari persekolahan. Tiada sesi untuk dikira.</div>`;
        todayText = `${now.toLocaleDateString('ms-MY')}: bukan hari persekolahan.`;
        return;
    }
    const rec = c => appData.classRecords[c] || emptyRecord();
    const hm = now.toTimeString().slice(0, 5);
    const cur = currentPeriod(now);
    const active = appData.classes.filter(c => reqPeriods(date, c).length);
    const blocks = [];
    blocks.push(['Kehadiran murid belum diisi', active.filter(c => !rec(c).studentAttendanceCompleted)]);
    if (cur) blocks.push([`Masa ${cur} (sedang berlangsung) belum diisi`, active.filter(c => reqPeriods(date, c).includes(cur) && !rec(c).periods[cur])]);
    const missed = active.map(c => [c, reqPeriods(date, c).filter(p => appData.periodTimes[p].end <= hm && !rec(c).periods[p])]).filter(x => x[1].length)
        .map(x => `${x[0]}: Masa ${x[1].join(', ')}`);
    blocks.push(['Masa yang sudah lepas tetapi kosong', missed]);
    box.innerHTML = blocks.map(([t, list]) => `<div class="p-3 rounded-xl border ${list.length ? 'border-rose-200 bg-rose-50' : 'border-emerald-200 bg-emerald-50'}"><div class="text-[13px] font-extrabold text-slate-800 mb-1">${escapeHtml(t)} (${list.length})</div><div class="text-[13px] text-slate-700 leading-relaxed">${list.length ? list.map(escapeHtml).join(t.startsWith('Masa yang') ? '<br>' : ', ') : '✅ Tiada'}</div></div>`).join('');
    const away = [];
    active.forEach(c => reqPeriods(date, c).forEach(p => entries(rec(c).periods[p]).filter(isOutside)
        .forEach(x => away.push(`${c}, Masa ${p}: ${locText(x)}, ${x.guru}`))));
    if (away.length) box.innerHTML += `<div class="p-3 rounded-xl border border-sky-200 bg-sky-50"><div class="text-[13px] font-extrabold text-slate-800 mb-1">📍 Sesi di luar bilik darjah (${away.length})</div><div class="text-[13px] text-slate-700 leading-relaxed">${away.map(escapeHtml).join('<br>')}</div></div>`;
    todayText = `Status kehadiran ${now.toLocaleDateString('ms-MY')} (${hm})\n\n` +
        blocks.map(([t, list]) => `*${t} (${list.length})*\n${list.length ? list.join(t.startsWith('Masa yang') ? '\n' : ', ') : 'Tiada'}`).join('\n\n') +
        (away.length ? `\n\n*Sesi di luar bilik darjah (${away.length})*\n${away.join('\n')}` : '');
}
function copyTodayStatus() {
    if (!requireAttendanceToday() || !todayText) return;
    const fallback = () => {
        const t = document.createElement('textarea'); t.value = todayText; document.body.appendChild(t); t.select();
        const ok = document.execCommand('copy'); t.remove();
        showToast(ok ? 'Senarai disalin.' : 'Tidak dapat menyalin.', ok ? 'success' : 'error');
    };
    if (navigator.clipboard) navigator.clipboard.writeText(todayText).then(() => showToast('Senarai disalin.', 'success'), fallback);
    else fallback();
}

// ================= TUKAR NAMA / PADAM KELAS =================
async function reloadClasses() {
    await bootstrapFromApi();
    Object.keys(appData.classRecords).forEach(c => { if (!appData.classes.includes(c)) delete appData.classRecords[c]; });
    initDataStructure(); populateDropdowns(); onClassChange(); loadClassStudentsForEdit();
    studentData = null;
    await loadAdminData();
}
function askRenameClass() {
    const cl = document.getElementById('admin-select-kelas-murid').value;
    if (!cl) { showToast('Pilih kelas dahulu!', 'error'); return; }
    showCustomConfirmModal({
        title: `Tukar Nama ${cl}`, actionText: 'Simpan', actionClass: 'bg-sky-600 hover:bg-sky-700',
        html: `<label class="block text-[13px] font-bold mb-1">Nama baharu</label><input type="text" id="rename-input" value="${escapeHtml(cl)}" class="w-full border border-slate-300 rounded-xl px-3 py-2 text-sm font-bold uppercase"><p class="mt-2 text-[13px]">Senarai murid dan rekod tahun ini turut dikemas kini.</p>`,
        onConfirm: async () => {
            const to = document.getElementById('rename-input').value.trim().toUpperCase();
            if (!to || to === cl) return;
            await ApiClient.request('renameClass', { from: cl, to });
            await reloadClasses();
            document.getElementById('admin-select-kelas-murid').value = to; loadClassStudentsForEdit();
            showToast(`${cl} ditukar kepada ${to}.`, 'success');
        }
    });
}
function askDeleteClass() {
    const cl = document.getElementById('admin-select-kelas-murid').value;
    if (!cl) { showToast('Pilih kelas dahulu!', 'error'); return; }
    showCustomConfirmModal({
        title: `Padam Kelas ${cl}?`, actionText: 'Ya, Padam', actionClass: 'bg-rose-600 hover:bg-rose-700',
        message: 'Kelas dan senarai muridnya akan dipadam. Rekod kehadiran lama kekal dalam spreadsheet tetapi TIDAK lagi muncul dalam statistik atau laporan. Muat turun laporan dahulu jika perlu.',
        onConfirm: async () => {
            await ApiClient.request('deleteClass', { name: cl });
            await reloadClasses();
            showToast(`${cl} dipadam.`, 'info');
        }
    });
}

// ================= EKSPORT JULAT =================
function savePdfFile(f) {
    const bytes = Uint8Array.from(atob(f.data), c => c.charCodeAt(0));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
    a.download = f.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
function setExportRange(kind) {
    const n = new Date(), y = n.getFullYear(), m = n.getMonth();
    let from = new Date(y, m, 1), to = n;
    if (kind === 'prev') { from = new Date(y, m - 1, 1); to = new Date(y, m, 0); }
    if (kind === 'year') from = new Date(y, 0, 1);
    document.getElementById('export-from').value = fmtDateStr(from);
    document.getElementById('export-to').value = fmtDateStr(to);
}
function readRange(prefix) {
    const from = document.getElementById(prefix + '-from').value, to = document.getElementById(prefix + '-to').value;
    if (!from || !to || from > to) { showToast('Sila pilih julat tarikh yang betul.', 'error'); return null; }
    return { from, to };
}
async function exportRangeCSV(btn) {
    const range = readRange('export'); if (!range) return;
    setBtnLoading(btn, true, 'Menyediakan...');
    try {
        const data = await ApiClient.request('getAttendanceRange', range);
        let csv = 'Tarikh,Kelas,Masa,Waktu PdPc,Guru,Waktu Rekod,Nota,Bil Tidak Hadir,Senarai Tidak Hadir,Lokasi,Murid Sampai\n', rows = 0;
        Object.keys(data).sort().forEach(d => Object.keys(data[d]).sort((a,b) => a.localeCompare(b, undefined, { numeric: true })).forEach(cl => {
            const r = data[d][cl];
            const ab = r.studentAttendanceCompleted ? (r.absentStudents.join('; ') || 'Semua Hadir') : 'Belum diisi';
            Object.keys(r.periods).filter(p => reqPeriods(d, cl).includes(Number(p))).sort((a,b) => a - b).forEach(p => {
                entries(r.periods[p]).forEach(x => {
                rows++;
                csv += [d, cl, 'Masa ' + p, formatPeriodTime(p), x.guru, x.timestamp, x.note, r.studentAttendanceCompleted ? r.absentStudents.length : '', ab, x.loc, x.arr].map(csvSafe).join(',') + '\n';
                });
            });
        }));
        if (!rows) showToast('Tiada rekod dalam julat ini.', 'info');
        else { downloadCSV(csv, `kehadiran_${range.from}_hingga_${range.to}.csv`); showToast(`${rows} rekod dimuat turun.`, 'success'); }
    } catch (e) { showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
}
// Elak teks dibaca sebagai formula oleh Excel
function csvSafe(v) { const t = String(v == null ? '' : v); return csvEscape(/^[=+\-@]/.test(t) ? "'" + t : t); }
async function exportRangePDF(btn) {
    const range = readRange('export'); if (!range) return;
    setBtnLoading(btn, true, 'Menjana...');
    try {
        const r = await ApiClient.request('rangeReport', range);
        if (r.created) savePdfFile(r); else showToast('Tiada rekod dalam julat ini.', 'info');
    } catch (e) { showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
}

// ================= LAPORAN MURID =================
function initStudentReport() {
    const from = document.getElementById('student-from');
    if (!from.value) {
        const n = new Date();
        from.value = fmtDateStr(new Date(n.getFullYear(), n.getMonth(), 1));
        document.getElementById('student-to').value = getTodayString();
        try { document.getElementById('student-limit').value = localStorage.getItem('absentLimit') || 3; } catch(e) {}
    }
    const sel = document.getElementById('student-class'), keep = sel.value;
    sel.innerHTML = '<option value="">-- Pilih Kelas --</option>' + appData.classes.map(c => `<option>${escapeHtml(c)}</option>`).join('');
    if (appData.classes.includes(keep)) sel.value = keep;
    fillStudentSelect();
    loadStudentReport();
}
async function loadStudentReport(btn) {
    const range = readRange('student'); if (!range) return;
    setBtnLoading(btn, true, 'Memuat...');
    document.getElementById('student-alerts').innerHTML = '<p class="text-[13px] text-slate-500">Memuatkan...</p>';
    try {
        const data = await ApiClient.request('getAttendanceRange', range);
        // kelas -> { hari direkod, murid -> tarikh tidak hadir }
        const out = {};
        Object.keys(data).sort().forEach(d => Object.keys(data[d]).forEach(cl => {
            const r = data[d][cl];
            if (!r.studentAttendanceCompleted || !reqPeriods(d, cl).length) return;
            const k = out[cl] || (out[cl] = { days: 0, absent: Object.create(null) });
            k.days++;
            r.absentStudents.forEach(n => (k.absent[n] || (k.absent[n] = [])).push(d));
        }));
        studentData = out;
    } catch (e) { studentData = null; showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
    renderStudentReport();
}
const shortDate = d => d.split('-').reverse().join('/');
function renderStudentReport() {
    const box = document.getElementById('student-alerts');
    const limit = Math.max(1, parseInt(document.getElementById('student-limit').value) || 3);
    try { if (document.getElementById('student-limit').value) localStorage.setItem('absentLimit', limit); } catch(e) {}
    if (!studentData) { box.innerHTML = ''; return; }
    const list = [];
    appData.classes.forEach(cl => {
        const k = studentData[cl]; if (!k) return;
        Object.keys(k.absent).forEach(n => { if (k.absent[n].length >= limit) list.push({ cl, n, count: k.absent[n].length, days: k.days }); });
    });
    list.sort((a,b) => b.count - a.count || a.n.localeCompare(b.n));
    box.innerHTML = list.length
        ? list.map(x => `<button type="button" data-class="${escapeHtml(x.cl)}" data-name="${escapeHtml(x.n)}" onclick="showStudent(this)" class="w-full text-left flex justify-between items-center gap-2 p-2.5 rounded-xl border border-rose-200 bg-rose-50"><span class="text-[13px] font-bold text-slate-800">${escapeHtml(x.n)}<span class="block text-xs text-slate-500">${escapeHtml(x.cl)}</span></span><span class="text-[13px] font-extrabold text-rose-700 shrink-0">${x.count} / ${x.days} hari</span></button>`).join('')
        : `<p class="text-[13px] text-slate-500">Tiada murid tidak hadir ${limit} hari atau lebih dalam julat ini.</p>`;
    renderStudentDetail();
}
function fillStudentSelect() {
    const cl = document.getElementById('student-class').value;
    const names = (appData.studentsMap[cl] || []).map(cleanNameString).sort((a,b) => a.localeCompare(b));
    document.getElementById('student-name').innerHTML = '<option value="">-- Pilih Murid --</option>' + names.map(n => `<option>${escapeHtml(n)}</option>`).join('');
    renderStudentDetail();
}
function showStudent(el) {
    document.getElementById('student-class').value = el.dataset.class;
    fillStudentSelect();
    document.getElementById('student-name').value = el.dataset.name;
    renderStudentDetail();
    document.getElementById('student-detail').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
function renderStudentDetail() {
    const box = document.getElementById('student-detail');
    const cl = document.getElementById('student-class').value, name = document.getElementById('student-name').value;
    if (!cl || !name || !studentData) { box.innerHTML = ''; return; }
    const k = studentData[cl];
    if (!k) { box.innerHTML = '<p class="text-slate-500">Tiada rekod kelas ini dalam julat.</p>'; return; }
    const dates = k.absent[name] || [], present = k.days - dates.length;
    box.innerHTML = `<div class="grid grid-cols-3 gap-2 text-center"><div class="p-2 rounded-xl bg-emerald-50"><div class="text-lg font-black text-emerald-700">${present}</div>Hari hadir</div><div class="p-2 rounded-xl bg-rose-50"><div class="text-lg font-black text-rose-700">${dates.length}</div>Tidak hadir</div><div class="p-2 rounded-xl bg-sky-50"><div class="text-lg font-black text-sky-700">${(present / k.days * 100).toFixed(1)}%</div>Kehadiran</div></div><p class="mt-3"><strong>Tarikh tidak hadir:</strong> ${dates.length ? dates.map(shortDate).join(', ') : 'Tiada'}</p>`;
}

// ================= PDF =================
function printPdfCards() {
    if (appData.validPinPool.length === 0) { showToast("Tiada PIN!", "error"); return; }
    const m = document.getElementById('modal-printable-pdf');
    document.getElementById('pdf-date-issued').innerText = new Date().toLocaleDateString('ms-MY', { day:'numeric', month:'short', year:'numeric' });
    document.getElementById('pdf-card-count').innerText = appData.validPinPool.length;
    const g = document.getElementById('pdf-cards-grid'); g.innerHTML = '';
    appData.validPinPool.forEach((pin, i) => {
        const c = document.createElement('div');
        c.className = 'border-2 border-dashed border-slate-400 p-3 sm:p-4 rounded-2xl bg-gradient-to-br from-white to-slate-50 relative overflow-hidden flex flex-col justify-between space-y-2 sm:space-y-3 shadow-sm';
        c.innerHTML = `<div class="flex justify-between items-start border-b border-slate-200 pb-2"><div class="flex items-center space-x-2"><div class="w-6 h-6 sm:w-7 sm:h-7 flex items-center justify-center shrink-0"><img src="https://drive.google.com/thumbnail?id=1duwGvNXujTa0F0iXqqZPLvschyY_XaHj&sz=w100" alt="Logo" class="logo-glow-img logo-glow-img--light" style="object-fit:contain;"></div><div><h5 class="font-extrabold text-[10px] sm:text-[11px] text-slate-900 leading-tight">SMK LAJAU WP LABUAN</h5><p class="text-[8px] sm:text-[9px] text-slate-500 font-bold uppercase">KAD PIN PK HEM</p></div></div><span class="text-[8px] sm:text-[9px] font-mono font-bold bg-slate-200 text-slate-700 px-1.5 py-0.5 rounded">#${String(i+1).padStart(2,'0')}</span></div><div class="text-center py-2 bg-slate-900 text-amber-300 rounded-xl shadow-inner border border-slate-800"><div class="text-[8px] sm:text-[9px] uppercase tracking-widest text-slate-400 font-bold">PIN 3-KARAKTER</div><div class="font-mono font-black text-2xl sm:text-3xl tracking-widest my-1 text-white">${pin}</div><div class="text-[7px] sm:text-[8px] text-amber-400 font-medium">* Rahsia Masa Pertama</div></div><div class="flex justify-between items-center text-[8px] sm:text-[9px] text-slate-500 font-semibold pt-1 border-t border-slate-100"><span>Guru wajib masukkan PIN ini</span><span class="font-mono text-[7px] sm:text-[8px]">SAH PDP</span></div>`;
        g.appendChild(c);
    });
    m.classList.remove('hidden'); m.classList.add('block');
}
function closePdfModal() { const m = document.getElementById('modal-printable-pdf'); m.classList.add('hidden'); m.classList.remove('block'); }

