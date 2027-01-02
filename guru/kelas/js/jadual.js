// Kehadiran Kelas: Jadual sekolah, lokasi PdPc dan pilihan waktu
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= JADUAL SEKOLAH =================
const DAY_ORDER = [1,2,3,4,5,6,0];
const DAY_LABEL = ['Ahad','Isnin','Selasa','Rabu','Khamis','Jumaat','Sabtu'];
function scheduleFor(dateStr) {
    let v = null;
    (appData.schedule || []).forEach(x => { if (x.from <= dateStr) v = x; });
    return v || { days: [1,2,3,4,5], off: {} };
}
const dayOf = dateStr => new Date(dateStr + 'T12:00:00').getDay();
// Cuti dalam Takwim Sekolah portal: { 'YYYY-MM-DD': 'Nama cuti' } (dihantar oleh pelayan)
const takwimCuti = dateStr => (appData && appData.holidays && appData.holidays[dateStr]) || '';
const isSchoolDay = dateStr => scheduleFor(dateStr).days.includes(dayOf(dateStr)) && !takwimCuti(dateStr);
const allPeriods = () => Object.keys(appData.periodTimes).map(Number).sort((a,b) => a - b);
// Masa yang WAJIB diisi bagi kelas pada tarikh itu
function reqPeriods(dateStr, cls) {
    if (!isSchoolDay(dateStr)) return [];
    const off = scheduleFor(dateStr).off[dayOf(dateStr)]?.[cls] || [];
    return allPeriods().filter(p => !off.includes(p));
}
const noSessionText = dateStr => isSchoolDay(dateStr) ? 'Kelas ini tiada PdPc hari ini.' : (takwimCuti(dateStr) ? 'Hari ini cuti: ' + takwimCuti(dateStr) + '. Tiada sesi persekolahan.' : 'Hari ini cuti. Tiada sesi persekolahan.');

let draft = null;   // { days:Set, off:Set('hari|kelas|masa'), day, dirty }
function openScheduleEditor(force) {
    if (!draft || !draft.dirty || force) {
        const list = appData.schedule || [];
        const v = list[list.length - 1] || { days: [1,2,3,4,5], off: {} };
        const off = new Set();
        Object.keys(v.off).forEach(d => Object.keys(v.off[d]).forEach(c => v.off[d][c].forEach(p => off.add(`${d}|${c}|${p}`))));
        const today = new Date().getDay();
        draft = { days: new Set(v.days), off, day: v.days.includes(today) ? today : v.days[0], dirty: false };
        document.getElementById('schedule-from').value = list.length ? getTodayString() : `${new Date().getFullYear()}-01-01`;
    }
    renderScheduleEditor();
}
function renderScheduleEditor() {
    const days = DAY_ORDER.filter(d => draft.days.has(d));
    if (!draft.days.has(draft.day)) draft.day = days[0];
    document.getElementById('school-days').innerHTML = DAY_ORDER.map(d => { const on = draft.days.has(d);
        return `<button type="button" data-day="${d}" aria-pressed="${on}" onclick="toggleSchoolDay(${d})" class="py-2 rounded-xl border text-[13px] font-bold ${on ? 'bg-sky-600 border-sky-600 text-white' : 'bg-slate-50 border-slate-200 text-slate-500'}">${DAY_LABEL[d]}<span class="block text-xs font-semibold">${on ? 'Bersekolah' : 'Cuti'}</span></button>`; }).join('');
    const off = DAY_ORDER.filter(d => !draft.days.has(d));
    document.getElementById('school-days-text').innerText = `Bersekolah: ${days.map(d => DAY_LABEL[d]).join(', ') || 'tiada'}. Cuti: ${off.map(d => DAY_LABEL[d]).join(', ') || 'tiada'}.`;
    document.getElementById('grid-days').innerHTML = days.map(d => `<button type="button" data-grid-day="${d}" onclick="draft.day=${d};renderScheduleEditor()" class="px-3 py-2 rounded-xl text-[13px] font-bold border ${d === draft.day ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200'}">${DAY_LABEL[d]}</button>`).join('');
    const grid = document.getElementById('schedule-grid');
    const st = document.getElementById('schedule-status');
    st.innerText = draft.dirty ? '⚠️ Ada perubahan belum disimpan' : (appData.schedule?.length ? '' : 'Belum pernah disimpan: semua masa dikira wajib (Isnin-Jumaat).');
    st.className = 'text-[13px] font-bold ' + (draft.dirty ? 'text-amber-700' : 'text-slate-500');
    if (draft.day === undefined) { grid.innerHTML = '<tbody><tr><td class="p-4">Pilih sekurang-kurangnya satu hari persekolahan.</td></tr></tbody>'; return; }
    const ps = allPeriods();
    grid.innerHTML = '<thead><tr><th class="row-head p-2">Kelas / Masa</th>' + ps.map(p => `<th class="p-1"><button type="button" data-col="${p}" onclick="gridToggleCol(${p})" class="w-full px-1 py-1 font-black" title="${escapeHtml(formatPeriodTime(p))}">${p}<span class="block text-xs font-mono font-normal">${escapeHtml(appData.periodTimes[p].start || '')}</span></button></th>`).join('') + '</tr></thead><tbody>' +
        appData.classes.map((c, i) => `<tr><th class="row-head"><button type="button" data-row="${i}" onclick="gridToggleRow(${i})" class="w-full text-left px-2 py-2 font-bold">${escapeHtml(c)}</button></th>` +
            ps.map(p => `<td class="p-0.5 text-center"><button type="button" data-cell="${i}-${p}" onclick="gridToggle(${i},${p},this)" ${cellAttrs(!draft.off.has(`${draft.day}|${c}|${p}`))}</button></td>`).join('') + '</tr>').join('') + '</tbody>';
}
const cellClass = on => 'w-8 h-8 rounded-lg border font-black ' + (on ? 'bg-emerald-500 border-emerald-600 text-white' : 'bg-white border-slate-300 text-white');
const cellAttrs = on => `aria-pressed="${on}" class="${cellClass(on)}">${on ? '✓' : ''}`;
function setCell(cls, p, on) { const k = `${draft.day}|${cls}|${p}`; if (on) draft.off.delete(k); else draft.off.add(k); draft.dirty = true; }
const cellOn = (cls, p) => !draft.off.has(`${draft.day}|${cls}|${p}`);
// Tukar satu kotak tanpa melukis semula jadual (kekalkan kedudukan skrol)
function gridToggle(i, p, el) {
    const c = appData.classes[i], on = !cellOn(c, p);
    setCell(c, p, on);
    el.className = cellClass(on); el.innerText = on ? '✓' : ''; el.setAttribute('aria-pressed', on);
    const st = document.getElementById('schedule-status'); st.innerText = '⚠️ Ada perubahan belum disimpan'; st.className = 'text-[13px] font-bold text-amber-700';
}
function redrawGrid() {
    const box = document.getElementById('schedule-grid').parentElement, x = box.scrollLeft, y = box.scrollTop;
    renderScheduleEditor(); box.scrollLeft = x; box.scrollTop = y;
}
function gridToggleRow(i) { const c = appData.classes[i], on = !allPeriods().every(p => cellOn(c, p)); allPeriods().forEach(p => setCell(c, p, on)); redrawGrid(); }
function gridToggleCol(p) { const on = !appData.classes.every(c => cellOn(c, p)); appData.classes.forEach(c => setCell(c, p, on)); redrawGrid(); }
function gridFill(on) { if (draft.day === undefined) return; appData.classes.forEach(c => allPeriods().forEach(p => setCell(c, p, on))); redrawGrid(); }
function gridCopyDay() {
    if (draft.day === undefined) return;
    const source = draft.day;
    draft.days.forEach(d => appData.classes.forEach(c => allPeriods().forEach(p => {
        if (draft.off.has(`${source}|${c}|${p}`)) draft.off.add(`${d}|${c}|${p}`); else draft.off.delete(`${d}|${c}|${p}`);
    })));
    draft.dirty = true; redrawGrid();
    showToast(`Jadual ${DAY_LABEL[source]} disalin ke semua hari persekolahan.`, 'info');
}
function toggleSchoolDay(d) { if (draft.days.has(d)) draft.days.delete(d); else draft.days.add(d); draft.dirty = true; if (draft.day === undefined) draft.day = d; redrawGrid(); }
function saveScheduleSettings() {
    const from = document.getElementById('schedule-from').value;
    if (!from) { showToast('Pilih tarikh berkuat kuasa.', 'error'); return; }
    if (!draft.days.size) { showToast('Pilih sekurang-kurangnya satu hari persekolahan.', 'error'); return; }
    const off = {};
    draft.off.forEach(k => { const [d, c, p] = k.split('|'); if (!draft.days.has(Number(d))) return; ((off[d] = off[d] || {})[c] = off[d][c] || []).push(Number(p)); });
    const later = (appData.schedule || []).filter(v => v.from >= from).length;
    showCustomConfirmModal({
        title: 'Simpan Jadual?', actionText: 'Ya, Simpan', actionClass: 'bg-emerald-600 hover:bg-emerald-700',
        message: `Jadual ini berkuat kuasa mulai ${from.split('-').reverse().join('/')}.` + (later ? ` ${later} jadual tersimpan yang bermula pada atau selepas tarikh itu akan diganti.` : ''),
        onConfirm: async () => {
            const r = await ApiClient.request('saveSchedule', { from, days: [...draft.days], off });
            appData.schedule = r.schedule; saveBootCache();
            openScheduleEditor(true);
            onClassChange(); renderAdminDashboard();
            showToast('Jadual disimpan.', 'success');
        }
    });
}

// ================= LOKASI =================
const CLASSROOM = 'Bilik Darjah', OTHER = '__lain';
let locMode = '';   // '' belum dipilih: guru mesti tekan sendiri
function renderLocationOptions() {
    const sel = document.getElementById('select-location'), keep = sel.value;
    sel.innerHTML = '<option value="">-- Pilih Tempat --</option>' + appData.locations.map(l => `<option value="${escapeHtml(l)}">${escapeHtml(l)}</option>`).join('') + `<option value="${OTHER}">Lain-lain (taip)</option>`;
    sel.value = keep; if (sel.selectedIndex < 0) sel.value = '';
    setLocMode(locMode);
}
function setLocMode(mode) {
    locMode = mode;
    ['class','other'].forEach(m => {
        const b = document.getElementById('loc-btn-' + m), on = m === mode;
        b.setAttribute('aria-pressed', on);
        b.className = 'loc-btn py-3 rounded-xl border text-sm font-bold ' + (on ? 'bg-sky-600 border-sky-600 text-white' : 'bg-white border-slate-200 text-slate-700');
    });
    document.getElementById('loc-other-panel').classList.toggle('hidden', mode !== 'other');
}
function onLocationSelect() { document.getElementById('input-location').classList.toggle('hidden', document.getElementById('select-location').value !== OTHER); }
function setArrivalNow() { document.getElementById('input-arrival').value = new Date().toTimeString().slice(0, 5); }
function readLocation() {
    if (locMode === 'class') return { location: CLASSROOM, arrival: '' };
    if (locMode !== 'other') return null;
    const v = document.getElementById('select-location').value;
    const location = (v === OTHER ? document.getElementById('input-location').value : v).trim();
    return location ? { location, arrival: document.getElementById('input-arrival').value } : null;
}
function resetLocation() {
    ['select-location','input-location','input-arrival'].forEach(id => { document.getElementById(id).value = ''; });
    onLocationSelect(); setLocMode('');
}
const isOutside = x => !!x.loc && x.loc !== CLASSROOM;
const locText = x => (x.loc || '') + (x.arr ? ` (murid sampai ${x.arr})` : '');
async function saveLocationList(btn) {
    setBtnLoading(btn, true, 'Menyimpan...');
    try {
        const r = await ApiClient.request('saveLocations', { locations: document.getElementById('locations-text').value.split('\n') });
        appData.locations = r.locations; renderLocationOptions(); saveBootCache();
        document.getElementById('locations-text').value = r.locations.join('\n');
        showToast('Senarai tempat disimpan.', 'success');
    } catch (e) { showToast(e.message, 'error'); }
    setBtnLoading(btn, false);
}

// ================= PERIOD =================
function onClassChange() { clearPinError(); resetLocation(); extraMode = false; periodRangeStart = null; appData.selectedPeriods = []; autoPicked = false; autoPickPeriod(); updatePeriodButtons(); updatePeriodUI(); checkStudentAttendanceRequirement(); }
// Masa yang sedang berlangsung (null pada hujung minggu / luar waktu)
function currentPeriod(now = new Date()) {
    if (!isSchoolDay(fmtDateStr(now))) return null;
    const hm = `${String(now.getHours()).padStart(2,'0')}:${String(now.getMinutes()).padStart(2,'0')}`;
    const p = Object.keys(appData.periodTimes).map(Number).find(n => appData.periodTimes[n].start <= hm && hm < appData.periodTimes[n].end);
    return p || null;
}
function autoPickPeriod(now) {
    if (!attendanceReadyFor()) return;
    const kelas = document.getElementById('select-kelas').value;
    const p = currentPeriod(now);
    if (!kelas || !p || (appData.classRecords[kelas]?.periods[p] && !extraMode) || !reqPeriods(getTodayString(), kelas).includes(p)) return;
    appData.selectedPeriods = [p]; periodRangeStart = p; autoPicked = true;
}
// Semua guru yang merekod satu masa
const entries = slot => slot ? [slot, ...(slot.extra || [])] : [];
const teacherNames = slot => entries(slot).map(x => x.guru).join(', ');
function renderExtraButton() {
    const btn = document.getElementById('btn-extra-teacher');
    const kelas = document.getElementById('select-kelas').value;
    const today = getTodayString();
    const ready = attendanceReadyFor(today);
    const show = ready && !!kelas && reqPeriods(today, kelas).some(p => appData.classRecords[kelas]?.periods[p]);
    btn.classList.toggle('hidden', !ready || (!show && !extraMode));
    btn.setAttribute('aria-pressed', extraMode);
    btn.className = btn.className.replace(/ (bg|text|border)-(violet)-\d+/g, '') + (extraMode ? ' bg-violet-600 text-violet-50 border-violet-600' : ' bg-violet-50 text-violet-800 border-violet-300');
    btn.innerText = extraMode ? '✓ Mod guru tambahan aktif (tekan untuk batal)' : '+ Saya guru tambahan (kelas berpecah / bersama)';
}
function toggleExtraMode() {
    if (!requireAttendanceToday()) return;
    extraMode = !extraMode;
    periodRangeStart = null; appData.selectedPeriods = []; autoPicked = false;
    autoPickPeriod();
    renderPeriodButtons(); updatePeriodUI(); checkStudentAttendanceRequirement();
}
function renderPeriodButtons() {
    renderExtraButton();
    const c = document.getElementById('period-buttons-container'); if (!c) return;
    const kelas = document.getElementById('select-kelas').value; c.innerHTML = '';
    if (!attendanceReadyFor()) {
        c.innerHTML = '<div class="col-span-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] font-bold text-amber-900">Masa hanya dipaparkan selepas rekod hari ini disahkan.</div>';
        return;
    }
    const count = getPeriodCount();
    const today = getTodayString();
    if (!isSchoolDay(today)) c.innerHTML = `<div class="col-span-full p-3 rounded-xl bg-amber-50 border border-amber-200 text-[13px] font-bold text-amber-900">${noSessionText(today)}</div>`;
    const required = kelas ? reqPeriods(today, kelas) : null;
    for (let p = 1; p <= count; p++) {
        const t = appData.periodTimes[p]; const tS = t ? `${t.start}-${t.end}` : '';
        const isFilled = kelas && appData.classRecords[kelas]?.periods[p];
        const isSelected = appData.selectedPeriods.includes(p);
        const btn = document.createElement('button');
        btn.type = 'button'; btn.setAttribute('data-period', p); btn.className = 'period-btn px-1 py-2.5 rounded-xl border text-center transition shadow-sm';
        if (isFilled && !extraMode) { btn.disabled = true; btn.classList.add('border-slate-300','bg-slate-100','text-slate-500','cursor-not-allowed','opacity-70'); btn.title = `Diisi oleh ${teacherNames(appData.classRecords[kelas].periods[p])}`; btn.innerHTML = `<div class="text-[13px] font-bold line-through">Masa ${p}</div><div class="text-xs tabular-nums whitespace-nowrap">${tS}</div><div class="text-xs text-rose-500 font-bold">❌ Diisi</div>`; }
        else if (!isSchoolDay(today) || (required && !required.includes(p))) { btn.disabled = true; btn.classList.add('border-dashed','border-slate-200','bg-slate-50','text-slate-500','cursor-not-allowed'); btn.innerHTML = `<div class="text-[13px] font-bold">Masa ${p}</div><div class="text-xs tabular-nums whitespace-nowrap">${tS}</div><div class="text-xs font-bold">Tiada PdPc</div>`; }
        else if (isSelected) { btn.classList.add('selected','pulse-select'); btn.onclick = () => handlePeriodClick(p); btn.innerHTML = `<div class="text-[13px] font-bold">Masa ${p}</div><div class="text-xs tabular-nums whitespace-nowrap opacity-90">${tS}</div>`; }
        else if (isFilled) { btn.classList.add('border-violet-300','bg-violet-50','text-violet-800'); btn.title = `Diisi oleh ${teacherNames(isFilled)}`; btn.onclick = () => handlePeriodClick(p); btn.innerHTML = `<div class="text-[13px] font-bold">Masa ${p}</div><div class="text-xs tabular-nums whitespace-nowrap">${tS}</div><div class="text-xs font-bold">${entries(isFilled).length} guru</div>`; }
        else { btn.classList.add('border-slate-200','bg-white','text-slate-700','hover:bg-slate-100'); btn.onclick = () => handlePeriodClick(p); btn.innerHTML = `<div class="text-[13px] font-bold">Masa ${p}</div><div class="text-xs tabular-nums whitespace-nowrap opacity-70">${tS}</div>`; }
        c.appendChild(btn);
    }
}
function updatePeriodButtons() { renderPeriodButtons(); }
function handlePeriodClick(pNum) {
    if (!requireAttendanceToday()) return;
    const kelas = document.getElementById('select-kelas').value;
    if (!kelas) { showToast("Sila pilih kelas dahulu!", "error"); return; }
    const rec = appData.classRecords[kelas];
    if (rec.periods[pNum]) {
        if (!extraMode) { showToast(`Masa ${pNum} telah diisi.`, "error"); return; }
        const me = document.getElementById('select-guru').value;
        if (entries(rec.periods[pNum]).some(x => x.guru === me)) { showToast(`Nama anda sudah direkod bagi Masa ${pNum}.`, "error"); return; }
        showToast(`Masa ${pNum} sudah diisi oleh ${teacherNames(rec.periods[pNum])}.`, 'info');
    }
    const required = reqPeriods(getTodayString(), kelas);
    if (!required.includes(pNum)) return;
    // Tekanan pertama menggantikan pilihan automatik
    if (autoPicked) { autoPicked = false; periodRangeStart = null; }
    if (periodRangeStart === null) { periodRangeStart = pNum; appData.selectedPeriods = [pNum]; }
    else {
        const s = Math.min(periodRangeStart, pNum), e = Math.max(periodRangeStart, pNum);
        const conflict = [];
        for (let i = s; i <= e; i++) if (rec.periods[i] && !extraMode) conflict.push(i);
        const none = [];
        for (let i = s; i <= e; i++) if (!required.includes(i)) none.push(i);
        if (none.length) { showToast(`Masa ${none.join(', ')} tiada PdPc. Pilih julat lain.`, "error"); resetPeriodSelection(); return; }
        if (conflict.length) { showToast(`Masa ${conflict.join(', ')} telah diisi.`, "error"); periodRangeStart = null; appData.selectedPeriods = []; renderPeriodButtons(); updatePeriodUI(); return; }
        appData.selectedPeriods = [];
        for (let i = s; i <= e; i++) appData.selectedPeriods.push(i);
        periodRangeStart = null;
    }
    renderPeriodButtons(); updatePeriodUI();
}
function resetPeriodSelection() { autoPicked = false; periodRangeStart = null; appData.selectedPeriods = []; renderPeriodButtons(); updatePeriodUI(); }
// Guru tambahan hanya nampak senarai murid pada masa terawal yang sudah ada guru mengisi hari itu
function canAddAbsent() {
    if (!attendanceReadyFor()) return false;
    const kelas = document.getElementById('select-kelas').value;
    const rec = appData.classRecords[kelas];
    if (!extraMode || !rec?.studentAttendanceCompleted) return false;
    const earliest = Math.min(...Object.keys(rec.periods).map(Number));
    return appData.selectedPeriods.includes(earliest);
}
function updatePeriodUI() {
    if (extraMode && canAddAbsent() !== addPanelShown) checkStudentAttendanceRequirement();
    const sEl = document.getElementById('period-summary-text'), bEl = document.getElementById('selected-period-badge');
    const hEl = document.getElementById('period-hint-text'), hB = document.getElementById('period-hint-banner');
    if (appData.selectedPeriods.length === 0) {
        sEl.innerText = 'Belum ada masa dipilih.'; bEl.innerText = 'Pilih Masa';
        hB.className = 'bg-sky-50 border-l-4 border-sky-500 p-3 rounded-lg flex items-start space-x-2';
        hEl.innerHTML = '<strong>Petua:</strong> Jika mengajar lebih 1 masa berturut-turut, tekan <strong>Masa Mula</strong> → <strong>Masa Akhir</strong>.';
    } else if (appData.selectedPeriods.length === 1 && periodRangeStart !== null) {
        sEl.innerText = `Masa ${appData.selectedPeriods[0]} dipilih.`; bEl.innerText = `Masa ${appData.selectedPeriods[0]} (Mula)`;
        hB.className = 'bg-amber-50 border-l-4 border-amber-500 p-3 rounded-lg flex items-start space-x-2';
        hEl.innerHTML = `<strong>Masa ${appData.selectedPeriods[0]} = Masa Mula.</strong> Tekan Masa Akhir jika mengajar lebih.`;
    } else {
        const sorted = [...appData.selectedPeriods].sort((a,b)=>a-b);
        sEl.innerText = `Terpilih: Masa ${sorted[0]} hingga ${sorted[sorted.length-1]} (${sorted.length} Masa)`;
        bEl.innerText = `Masa ${sorted[0]} - ${sorted[sorted.length-1]}`;
        const range = getPeriodRangeText(sorted[0], sorted[sorted.length-1]);
        hB.className = 'bg-emerald-50 border-l-4 border-emerald-500 p-3 rounded-lg flex items-start space-x-2';
        hEl.innerHTML = `<strong>✓ Julat: Masa ${sorted[0]} hingga ${sorted[sorted.length-1]}</strong><br>Waktu: <strong>${range}</strong>`;
    }
}

