// Kehadiran Kelas: Statistik dan carta
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= STATS =================
function initStatsFilters() {
    const today = getTodayString();
    statsFilters = { from: today, to: today, preset: 'today' };
    document.getElementById('stats-preset').value = 'today';
    document.getElementById('stats-date-from').value = today;
    document.getElementById('stats-date-to').value = today;
    activeChartFilters = { class: null, teacher: null, period: null };
    updateStatsRangeInfo();
}
function onStatsPresetChange() {
    const preset = document.getElementById('stats-preset').value;
    statsFilters.preset = preset;
    if (preset !== 'custom') {
        const r = getPresetRange(preset);
        statsFilters.from = r.from; statsFilters.to = r.to;
        document.getElementById('stats-date-from').value = r.from;
        document.getElementById('stats-date-to').value = r.to;
    }
    updateStatsRangeInfo(); renderAdminStatistics();
}
function onStatsDateChange() {
    statsFilters.from = document.getElementById('stats-date-from').value;
    statsFilters.to = document.getElementById('stats-date-to').value;
    statsFilters.preset = 'custom';
    document.getElementById('stats-preset').value = 'custom';
    if (statsFilters.from > statsFilters.to) { showToast("Tarikh 'dari' tidak boleh melebihi 'hingga'.", "error"); return; }
    updateStatsRangeInfo(); renderAdminStatistics();
}
function updateStatsRangeInfo() {
    const el = document.getElementById('stats-range-info'); if (!el) return;
    const from = statsFilters.from, to = statsFilters.to;
    const d1 = new Date(from + 'T00:00:00').toLocaleDateString('ms-MY', { day:'numeric', month:'short', year:'numeric' });
    const d2 = new Date(to + 'T00:00:00').toLocaleDateString('ms-MY', { day:'numeric', month:'short', year:'numeric' });
    const days = Math.round((new Date(to) - new Date(from)) / 86400000) + 1;
    el.innerText = `${d1} — ${d2} (${days} hari)`;
}
function toggleFilter(type, value) { if (activeChartFilters[type] === value) activeChartFilters[type] = null; else activeChartFilters[type] = value; renderAdminStatistics(); }
window.clearFilter = function(type) { activeChartFilters[type] = null; renderAdminStatistics(); };
window.clearAllFilters = function() { activeChartFilters = { class: null, teacher: null, period: null }; renderAdminStatistics(); };
function aggregateStats(fromStr, toStr, filters) {
    filters = filters || {};
    const st = { days: [], daysWithData: 0, totalDays: 0, totalPresent: 0, totalAbsent: 0, totalStudents: 0, classAgg: {}, teacherSessions: {}, periodFills: {}, dailyTrend: {}, perfectClassCount: {}, totalSessionsFilled: 0, totalSessionsPossible: 0, classTeachers: {}, classPeriods: {}, teacherClasses: {}, teacherPeriods: {}, periodClasses: {}, periodTeachers: {} };
    appData.classes.forEach(c => { st.classAgg[c] = { present: 0, absent: 0, total: 0, days: 0 }; st.classTeachers[c] = new Set(); st.classPeriods[c] = new Set(); });
    iterDates(fromStr, toStr, (ds) => {
        const records = getRecordsForDate(ds); if (!records || !isSchoolDay(ds)) return;
        // Hari tanpa sebarang isian (cuti/hujung minggu) tidak dikira, kecuali paparan satu hari
        const anyData = Object.values(records).some(r => r.studentAttendanceCompleted || Object.keys(r.periods || {}).length);
        if (!anyData && fromStr !== toStr) return;
        if (!anyData && ds !== getTodayString()) return;
        st.totalDays++; st.days.push(ds);
        let dayP = 0, dayA = 0, dayT = 0, dayHas = false;
        appData.classes.forEach(c => {
            const required = reqPeriods(ds, c);
            if (!required.length) return;
            const rec = records[c] || emptyRecord();
            let classMatch = true;
            if (filters.teacher) { const hasT = Object.values(rec.periods || {}).some(s => entries(s).some(x => x.guru === filters.teacher)); if (!hasT) classMatch = false; }
            if (filters.period && !rec.periods?.[filters.period]) classMatch = false;
            const total = (appData.studentsMap[c] || []).length;
            if (rec.studentAttendanceCompleted && classMatch && (!filters.class || c === filters.class)) {
                dayHas = true; dayT += total;
                dayP += (total - rec.absentStudents.length);
                dayA += rec.absentStudents.length;
                st.classAgg[c].present += (total - rec.absentStudents.length);
                st.classAgg[c].absent += rec.absentStudents.length;
                st.classAgg[c].total = total; st.classAgg[c].days++;
                if (rec.absentStudents.length === 0 && total > 0) st.perfectClassCount[c] = (st.perfectClassCount[c] || 0) + 1;
            }
            Object.keys(rec.periods || {}).forEach(p => {
                const pN = parseInt(p);
                if (!required.includes(pN)) return;
                if (filters.period && pN !== filters.period) return;
                if (filters.class && c !== filters.class) return;
                const s = rec.periods[p];
                const who = entries(s).map(x => x.guru).filter(g => !filters.teacher || g === filters.teacher);
                if (!who.length) return;
                st.totalSessionsFilled++;
                st.periodFills[pN] = (st.periodFills[pN] || 0) + 1;
                st.classPeriods[c].add(pN);
                if (!st.periodClasses[pN]) st.periodClasses[pN] = new Set();
                st.periodClasses[pN].add(c);
                if (!st.periodTeachers[pN]) st.periodTeachers[pN] = new Set();
                who.forEach(g => {
                st.teacherSessions[g] = (st.teacherSessions[g] || 0) + 1;
                st.classTeachers[c].add(g); st.periodTeachers[pN].add(g);
                if (!st.teacherClasses[g]) st.teacherClasses[g] = new Set();
                st.teacherClasses[g].add(c);
                if (!st.teacherPeriods[g]) st.teacherPeriods[g] = new Set();
                st.teacherPeriods[g].add(pN);
                });
            });
            st.totalSessionsPossible += required.length;
        });
        if (dayHas) { st.daysWithData++; st.totalPresent += dayP; st.totalAbsent += dayA; st.totalStudents += dayT; st.dailyTrend[ds] = { date: ds, pct: dayT > 0 ? (dayP/dayT)*100 : 0, present: dayP, absent: dayA, total: dayT }; }
    });
    return st;
}
function statsIncludeToday() {
    const day = getTodayString();
    return !!statsFilters.from && statsFilters.from <= day && statsFilters.to >= day;
}
function showUnverifiedStats() {
    ['stat-hadir-today','stat-hadir-pct','stat-absent-today','stat-absent-pct','stat-kelas-sempurna','stat-sesi-filled','stat-sesi-pct'].forEach(id => { document.getElementById(id).innerText = '—'; });
    document.getElementById('kelas-sempurna-grid').innerText = 'Rekod hari ini belum disahkan.';
    document.getElementById('admin-matrix-body').innerHTML = '';
    Object.values(chartInstances).forEach(c => { try { c.destroy(); } catch(e){} });
    chartInstances = {};
}
async function renderAdminStatistics() {
    try {
        if (!statsFilters.from) initStatsFilters();
        if (statsIncludeToday() && !attendanceReadyFor()) { showUnverifiedStats(); return; }
        await prefetchStatsRange();
        if (statsIncludeToday() && !attendanceReadyFor()) { showUnverifiedStats(); return; }
        const fullStats = aggregateStats(statsFilters.from, statsFilters.to, null);
        const filtStats = aggregateStats(statsFilters.from, statsFilters.to, activeChartFilters);
        const totalP = filtStats.totalPresent; const totalA = filtStats.totalAbsent; const totalS = filtStats.totalStudents;
        const pct = totalS > 0 ? (totalP / totalS * 100) : 0;
        document.getElementById('stat-hadir-today').innerText = pct.toFixed(1) + '%';
        document.getElementById('stat-hadir-pct').innerText = `${totalP} / ${totalS} kehadiran`;
        document.getElementById('stat-absent-today').innerText = totalA;
        document.getElementById('stat-absent-pct').innerText = totalS > 0 ? `${(totalA/totalS*100).toFixed(1)}%` : '0%';
        const consistent = [];
        appData.classes.forEach(c => {
            if (activeChartFilters.class && c !== activeChartFilters.class) return;
            if (activeChartFilters.teacher && !fullStats.classTeachers[c].has(activeChartFilters.teacher)) return;
            if (activeChartFilters.period && !fullStats.classPeriods[c].has(activeChartFilters.period)) return;
            const agg = filtStats.classAgg[c];
            if (agg && agg.days > 0 && agg.absent === 0) consistent.push({ cls: c, days: agg.days });
        });
        document.getElementById('stat-kelas-sempurna').innerText = consistent.length;
        const totalSess = filtStats.totalSessionsFilled; const totalPoss = filtStats.totalSessionsPossible;
        document.getElementById('stat-sesi-filled').innerText = `${totalSess}/${totalPoss}`;
        document.getElementById('stat-sesi-pct').innerText = totalPoss > 0 ? `${(totalSess/totalPoss*100).toFixed(1)}% diisi` : '0%';
        const grid = document.getElementById('kelas-sempurna-grid'); grid.innerHTML = '';
        if (consistent.length === 0) grid.innerHTML = '<span class="text-slate-500 italic text-[13px] p-2">Tiada kelas dengan 100% kehadiran sepanjang tempoh.</span>';
        else consistent.forEach(x => { const b = document.createElement('span'); b.className = 'inline-flex items-center space-x-1.5 px-3 py-1.5 bg-emerald-100 text-emerald-800 rounded-xl text-[13px] font-bold border border-emerald-200 shadow-sm'; b.innerHTML = `<i class="fa-solid fa-circle-check"></i><span>${escapeHtml(x.cls)}</span><span class="bg-white/70 px-1.5 py-0.5 rounded-md text-xs">${x.days} hari</span>`; grid.appendChild(b); });
        renderFilterChips(); renderMatrix(fullStats, activeChartFilters); renderCharts(fullStats, filtStats, activeChartFilters);
    } catch (e) {
        console.error('[renderAdminStatistics]', e);
        showToast('Gagal muat statistik: ' + e.message, 'error');
    }
}
function renderFilterChips() {
    const el = document.getElementById('active-filters-chips'); if (!el) return;
    const chips = [];
    if (activeChartFilters.class) chips.push({ type: 'class', label: `Kelas: ${activeChartFilters.class}` });
    if (activeChartFilters.teacher) chips.push({ type: 'teacher', label: `Guru: ${activeChartFilters.teacher}` });
    if (activeChartFilters.period) chips.push({ type: 'period', label: `Masa: ${activeChartFilters.period}` });
    if (chips.length === 0) { el.innerHTML = '<div class="text-[13px] text-slate-500 italic flex items-center space-x-1"><i class="fa-solid fa-hand-pointer text-indigo-400"></i><span>Klik pada mana-mana graf untuk tapis (boleh pilih berbilang filter)</span></div>'; return; }
    el.innerHTML = '<div class="flex flex-wrap gap-2 items-center"><span class="text-xs uppercase font-bold text-slate-500">Filter aktif:</span>' +
        chips.map(c => `<span class="inline-flex items-center space-x-1.5 px-3 py-1 bg-indigo-100 text-indigo-800 rounded-xl text-[13px] font-bold border border-indigo-200"><span>${escapeHtml(c.label)}</span><button onclick="clearFilter('${c.type}')" class="text-indigo-600 hover:text-rose-600"><i class="fa-solid fa-circle-xmark"></i></button></span>`).join('') +
        '<button onclick="clearAllFilters()" class="text-[13px] text-rose-600 hover:underline font-bold ml-1 flex items-center space-x-1"><i class="fa-solid fa-xmark"></i><span>Reset Semua</span></button></div>';
}
function renderMatrix(stats, filters) {
    const headerTr = document.getElementById('admin-matrix-header');
    headerTr.innerHTML = '<th class="p-3 text-left rounded-l-xl border-r border-slate-200 min-w-[120px]">Kelas / Masa</th>';
    const count = getPeriodCount();
    for (let i = 1; i <= count; i++) {
        const t = appData.periodTimes[i]; const tS = t ? `${t.start}-${t.end}` : '';
        headerTr.innerHTML += `<th class="p-2 border-r border-slate-200 min-w-[110px]"><div class="text-[13px] font-bold">Masa ${i}</div><div class="text-xs font-normal text-slate-500 font-mono">${tS}</div></th>`;
    }
    const body = document.getElementById('admin-matrix-body'); body.innerHTML = '';
    const fromD = statsFilters.from, toD = statsFilters.to; const isSingle = fromD === toD;
    appData.classes.forEach(cls => {
        const tr = document.createElement('tr');
        tr.className = 'hover:bg-slate-50 transition';
        let html = `<td class="p-3 text-left font-bold text-slate-800 bg-slate-50 border-r border-slate-200">${escapeHtml(cls)}</td>`;
        for (let p = 1; p <= count; p++) {
            if (isSingle) {
                if (!reqPeriods(fromD, cls).includes(p)) { html += '<td class="p-2 border border-slate-100 bg-slate-100 text-slate-500" title="Tiada PdPc">–</td>'; continue; }
                const records = getRecordsForDate(fromD);
                const s = records?.[cls]?.periods?.[p];
                if (s) {
                    const notes = entries(s).map(x => x.note).filter(n => n && n !== 'Tiada catatan').join('; ');
                    const hasNote = !!notes;
                    const gS = entries(s).map(x => x.guru.replace('Cikgu ', '').replace(/ bin .*$| binti .*$/, '')).join(', ');
                    const away = entries(s).filter(isOutside);
                    const places = entries(s).filter(x => x.loc).map(x => `${x.guru}: ${locText(x)}`).join('; ');
                    html += `<td class="p-2 border border-slate-100 bg-emerald-50 text-emerald-900 align-top" title="Guru: ${escapeHtml(teacherNames(s))}\nWaktu: ${formatPeriodTime(p)}\nDirekod: ${escapeHtml(s.timestamp)}\nCatatan: ${escapeHtml(notes || 'Tiada catatan')}\nLokasi: ${escapeHtml(places || '-')}"><div class="flex flex-col items-center space-y-0.5"><span class="text-emerald-600 font-bold text-[13px]">✅</span><span class="text-xs leading-tight truncate max-w-[95px] font-semibold">${escapeHtml(gS)}</span><span class="text-xs text-emerald-700/70 font-mono">${escapeHtml(s.timestamp)}</span>${away.length ? `<span class="text-xs bg-sky-100 text-sky-800 px-1.5 py-0.5 rounded font-bold">📍 ${escapeHtml([...new Set(away.map(x => x.loc))].join(', '))}</span>` : ''}${hasNote ? `<span class="text-xs bg-indigo-100 text-indigo-700 px-1.5 py-0.5 rounded font-bold">📝 ${escapeHtml(notes.length > 12 ? notes.substring(0,12)+'…' : notes)}</span>` : ''}</div></td>`;
                } else { html += `<td class="p-2 border border-slate-100 bg-rose-50/50 align-top"><div class="flex flex-col items-center justify-center"><span class="text-rose-500 font-bold text-[13px]">❌</span><span class="text-xs text-rose-400">Kosong</span></div></td>`; }
            } else {
                let ct = 0; const details = [];
                const need = stats.days.filter(ds => reqPeriods(ds, cls).includes(p));
                if (!need.length) { html += '<td class="p-2 border border-slate-100 bg-slate-100 text-slate-500" title="Tiada PdPc">–</td>'; continue; }
                need.forEach(ds => {
                    const recs = getRecordsForDate(ds);
                    const s = recs?.[cls]?.periods?.[p];
                    if (s) { ct++; details.push(`${ds}: ${entries(s).map(x => x.guru + (isOutside(x) ? ' @ ' + locText(x) : '') + (x.note && x.note !== 'Tiada catatan' ? ' — ' + x.note : '')).join(', ')}`); }
                });
                const color = ct === 0 ? 'bg-rose-50/50 text-rose-600' : ct >= need.length * 0.75 ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-800';
                html += `<td class="p-2 border border-slate-100 ${color} align-middle cursor-help" title="${details.length ? escapeHtml(details.join('\n')) : 'Tiada sesi'}"><div class="flex flex-col items-center justify-center"><span class="text-lg font-black">${ct}</span><span class="text-xs font-semibold opacity-80">${ct}/${need.length} hari</span></div></td>`;
            }
        }
        tr.innerHTML = html; body.appendChild(tr);
    });
}
function updateChartDisplay(canvasId, hasData, emptyMsg) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) { console.warn(`Canvas ${canvasId} tidak wujud.`); return null; }
    const parent = canvas.parentElement;
    let emptyEl = parent.querySelector('[data-chart-empty]');
    if (!emptyEl) {
        emptyEl = document.createElement('div');
        emptyEl.setAttribute('data-chart-empty', '1');
        emptyEl.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;';
        emptyEl.className = 'text-slate-500 italic text-[13px] text-center px-4';
        parent.style.position = 'relative';
        parent.appendChild(emptyEl);
    }
    if (hasData) { canvas.style.display = ''; emptyEl.style.display = 'none'; return canvas; }
    else { canvas.style.display = 'none'; emptyEl.style.display = 'flex'; emptyEl.textContent = emptyMsg; return null; }
}
function renderCharts(fullStats, filtStats, filters) {
    Object.values(chartInstances).forEach(c => { try { c.destroy(); } catch(e){} });
    chartInstances = {};
    const classData = appData.classes.map(c => { const agg = fullStats.classAgg[c]; const pct = agg.days > 0 && (agg.present + agg.absent) > 0 ? (agg.present / (agg.present + agg.absent) * 100) : 0; return { name: c, pct, present: agg.present, total: agg.present + agg.absent, done: agg.days > 0 }; }).sort((a,b) => b.pct - a.pct);
    const classCtx = document.getElementById('chartClassRank');
    if (classCtx) {
        chartInstances.rank = new Chart(classCtx, {
            type: 'bar', data: { labels: classData.map(d => d.name), datasets: [{ label: 'Kehadiran (%)', data: classData.map(d => d.pct),
                backgroundColor: classData.map(d => {
                    if (filters.class === d.name) return '#1e40af';
                    const match = (!filters.class || d.name === filters.class) && (!filters.teacher || fullStats.classTeachers[d.name]?.has(filters.teacher)) && (!filters.period || fullStats.classPeriods[d.name]?.has(filters.period));
                    if (!match) return 'rgba(203,213,225,0.35)';
                    return d.pct >= 90 ? '#10b981' : d.pct >= 75 ? '#f59e0b' : '#ef4444';
                }), borderColor: classData.map(d => filters.class === d.name ? '#1e40af' : 'transparent'), borderWidth: classData.map(d => filters.class === d.name ? 3 : 0), borderRadius: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, onClick: (evt, el, chart) => { if (el.length > 0) toggleFilter('class', chart.data.labels[el[0].index]); }, onHover: (evt, el) => { evt.native.target.style.cursor = el.length > 0 ? 'pointer' : 'default'; }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.raw.toFixed(1)}% (${classData[ctx.dataIndex].present}/${classData[ctx.dataIndex].total})` } } }, scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%', font: { size: 10 } } }, x: { ticks: { font: { size: 9 } } } } }
        });
    }
    const tArr = Object.entries(fullStats.teacherSessions).map(([n, v]) => ({ name: n, count: v, short: n.replace('Cikgu ', '') })).sort((a, b) => b.count - a.count).slice(0, 12);
    const tCtx = updateChartDisplay('chartTeacherSessions', tArr.length > 0, 'Tiada sesi guru dalam tempoh ini.');
    if (tCtx) {
        chartInstances.teacher = new Chart(tCtx, {
            type: 'bar', data: { labels: tArr.map(d => d.short), datasets: [{ label: 'Sesi', data: tArr.map(d => d.count),
                backgroundColor: tArr.map(d => {
                    if (filters.teacher === d.name) return '#1e40af';
                    const match = (!filters.teacher || d.name === filters.teacher) && (!filters.class || fullStats.teacherClasses[d.name]?.has(filters.class)) && (!filters.period || fullStats.teacherPeriods[d.name]?.has(filters.period));
                    if (!match) return 'rgba(203,213,225,0.35)';
                    return '#0284c7';
                }), borderColor: tArr.map(d => filters.teacher === d.name ? '#1e40af' : 'transparent'), borderWidth: tArr.map(d => filters.teacher === d.name ? 3 : 0), borderRadius: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, indexAxis: 'y', onClick: (evt, el) => { if (el.length > 0) toggleFilter('teacher', tArr[el[0].index].name); }, onHover: (evt, el) => { evt.native.target.style.cursor = el.length > 0 ? 'pointer' : 'default'; }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${tArr[ctx.dataIndex].name}: ${ctx.raw} sesi` } } }, scales: { x: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 10 } } }, y: { ticks: { font: { size: 9 } } } } }
        });
    }
    const trendArr = Object.values(fullStats.dailyTrend).sort((a, b) => a.date.localeCompare(b.date));
    const trendCtx = updateChartDisplay('chartStudentTrend', trendArr.length > 0, 'Tiada data harian dalam tempoh ini. Sila pilih tarikh yang lebih luas.');
    if (trendCtx) {
        chartInstances.trend = new Chart(trendCtx, {
            type: 'line', data: { labels: trendArr.map(d => { const dt = new Date(d.date + 'T00:00:00'); return dt.toLocaleDateString('ms-MY', { day: '2-digit', month: 'short' }); }), datasets: [{ label: 'Kehadiran (%)', data: trendArr.map(d => d.pct), borderColor: '#6366f1', backgroundColor: 'rgba(99,102,241,0.1)', tension: 0.3, fill: true, pointRadius: 4, pointBackgroundColor: '#6366f1' }] },
            options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (ctx) => `${ctx.raw.toFixed(1)}% (${trendArr[ctx.dataIndex].present}/${trendArr[ctx.dataIndex].total})` } } }, scales: { y: { beginAtZero: true, max: 100, ticks: { callback: v => v + '%', font: { size: 10 } } }, x: { ticks: { font: { size: 9 }, maxRotation: 45 } } } }
        });
    }
    const count = getPeriodCount(); const periodArr = [];
    for(let i=1; i<=count; i++) periodArr.push({ period: i, count: fullStats.periodFills[i] || 0 });
    const fCtx = document.getElementById('chartPeriodFill');
    if (fCtx) {
        chartInstances.fill = new Chart(fCtx, {
            type: 'bar', data: { labels: periodArr.map(d => `Masa ${d.period}`), datasets: [{ label: 'Kelas Diisi', data: periodArr.map(d => d.count),
                backgroundColor: periodArr.map(d => {
                    if (filters.period === d.period) return '#1e40af';
                    const match = (!filters.period || d.period === filters.period) && (!filters.class || fullStats.periodClasses[d.period]?.has(filters.class)) && (!filters.teacher || fullStats.periodTeachers[d.period]?.has(filters.teacher));
                    if (!match) return 'rgba(203,213,225,0.35)';
                    return '#f59e0b';
                }), borderColor: periodArr.map(d => filters.period === d.period ? '#1e40af' : 'transparent'), borderWidth: periodArr.map(d => filters.period === d.period ? 3 : 0), borderRadius: 6 }] },
            options: { responsive: true, maintainAspectRatio: false, onClick: (evt, el, chart) => { if (el.length > 0) toggleFilter('period', periodArr[el[0].index].period); }, onHover: (evt, el) => { evt.native.target.style.cursor = el.length > 0 ? 'pointer' : 'default'; }, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, ticks: { stepSize: 1, font: { size: 10 } } }, x: { ticks: { font: { size: 10 } } } } }
        });
    }
}

