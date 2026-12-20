// Kehadiran Kelas: Papan pengumuman
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= ANNOUNCEMENT =================
function loadAnnouncements() {
    try { const s = localStorage.getItem('announcements_v1'); if (s) appData.announcements = JSON.parse(s); } catch(e) { appData.announcements = []; }
}
function persistAnnouncements() { try { localStorage.setItem('announcements_v1', JSON.stringify(appData.announcements)); } catch(e){} }
function getReadAnnouncements() { try { return JSON.parse(localStorage.getItem('readAnnouncements_v1') || '{}'); } catch(e) { return {}; } }
function markAnnouncementRead(id) {
    const read = getReadAnnouncements();
    read[id] = true;
    try { localStorage.setItem('readAnnouncements_v1', JSON.stringify(read)); } catch(e){}
}
function getUnreadAnnouncements() {
    const read = getReadAnnouncements();
    return appData.announcements.filter(a => a.active && !read[a.id]).sort((a,b) => b.createdAt - a.createdAt);
}
function escapeHtml(str) {
    if (str == null) return '';
    return String(str).replace(/[&<>"']/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}
function showAnnouncementBoard() {
    const unread = getUnreadAnnouncements();
    if (unread.length === 0) return;
    const container = document.getElementById('announcement-board-list');
    const countEl = document.getElementById('ann-board-count');
    container.innerHTML = '';
    countEl.innerText = unread.length;
    unread.forEach(a => {
        const priorityClass = a.priority === 'urgent' ? 'border-rose-300 bg-rose-50' : 'border-sky-200 bg-sky-50';
        const badge = a.priority === 'urgent'
            ? '<span class="bg-rose-500 text-white text-xs px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wide shrink-0"><i class="fa-solid fa-triangle-exclamation mr-1"></i>PENTING</span>'
            : '<span class="bg-sky-500 text-white text-xs px-2 py-0.5 rounded-full font-extrabold uppercase tracking-wide shrink-0"><i class="fa-solid fa-circle-info mr-1"></i>MAKLUMAN</span>';
        const div = document.createElement('div');
        div.className = `p-4 rounded-2xl border-2 ${priorityClass} shadow-sm`;
        div.innerHTML = `<div class="flex justify-between items-start gap-2 mb-2 flex-wrap"><h4 class="font-bold text-slate-800 text-sm">${escapeHtml(a.title)}</h4>${badge}</div><p class="text-[13px] text-slate-700 leading-relaxed whitespace-pre-wrap">${escapeHtml(a.content)}</p><p class="text-xs text-slate-500 mt-2 italic"><i class="fa-solid fa-calendar mr-1"></i>${escapeHtml(a.date)}</p>`;
        container.appendChild(div);
    });
    const m = document.getElementById('modal-announcement-board');
    m.classList.remove('hidden'); m.classList.add('flex');
}
async function dismissAnnouncementBoard() {
    const unread = getUnreadAnnouncements();
    unread.forEach(a => markAnnouncementRead(a.id));
    const m = document.getElementById('modal-announcement-board');
    m.classList.add('hidden'); m.classList.remove('flex');
    showToast("Terima kasih! Pengumuman telah dibaca.", "success");
    
    if (ApiClient.isEnabled() && unread.length > 0) {
        let readerId = localStorage.getItem('readerId');
        if (!readerId) {
            readerId = 'R' + Date.now() + Math.random().toString(36).substr(2, 5);
            localStorage.setItem('readerId', readerId);
        }
        unread.forEach(a => {
            ApiClient.request('markRead', { annId: a.id, readerId: readerId }).catch(e => console.log(e));
        });
    }

    if (currentUser && document.getElementById('admin-panel') && !document.getElementById('admin-panel').classList.contains('hidden')) {
        renderAdminAnnouncements();
    }
}
async function renderAdminAnnouncements() {
    const c = document.getElementById('admin-announcement-list'); if (!c) return;
    c.innerHTML = '<div class="text-center py-8 text-slate-500 italic text-[13px]"><div class="loader mb-2" style="width:20px;height:20px;border-width:2px;border-top-color:#0ea5e9;margin:0 auto;"></div>Memuatkan pengumuman...</div>';
    
    let globalReadCounts = {};
    if (ApiClient.isEnabled()) {
        try { globalReadCounts = await ApiClient.request('getReads'); } catch(e) { console.log(e); }
    }

    c.innerHTML = '';
    if (appData.announcements.length === 0) {
        c.innerHTML = '<div class="text-center py-8 text-slate-500 italic text-[13px] bg-slate-50 rounded-xl border border-dashed border-slate-300"><i class="fa-solid fa-inbox text-2xl mb-2 block"></i>Tiada pengumuman. Cipta yang baharu di atas.</div>';
    } else {
        const sorted = [...appData.announcements].sort((a,b) => b.createdAt - a.createdAt);
        const read = getReadAnnouncements();
        sorted.forEach(a => {
            const isRead = !!read[a.id];
            const priorityColor = a.priority === 'urgent' ? 'border-l-rose-500 bg-rose-50/40' : 'border-l-sky-500 bg-sky-50/40';
            let statusBadge;
            if (!a.active) statusBadge = '<span class="bg-slate-200 text-slate-600 text-xs px-2 py-0.5 rounded-full font-bold">TIDAK AKTIF</span>';
            else if (isRead) statusBadge = '<span class="bg-emerald-100 text-emerald-800 text-xs px-2 py-0.5 rounded-full font-bold"><i class="fa-solid fa-check mr-0.5"></i>SUDAH DIBACA</span>';
            else statusBadge = '<span class="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full font-bold"><i class="fa-solid fa-clock mr-0.5"></i>BELUM DIBACA</span>';
            
            const globalCount = globalReadCounts[a.id] || 0;
            
            const div = document.createElement('div');
            div.className = `p-3 rounded-xl border-l-4 ${priorityColor} border border-slate-200`;
            div.innerHTML = `<div class="flex justify-between items-start gap-2 mb-1.5 flex-wrap"><h5 class="font-bold text-slate-800 text-[13px] flex-1 min-w-0 break-words">${escapeHtml(a.title)}</h5><div class="flex items-center gap-1.5 flex-wrap shrink-0">${a.priority === 'urgent' ? '<span class="bg-rose-500 text-white text-xs px-1.5 py-0.5 rounded font-bold">PENTING</span>' : ''}${statusBadge}</div></div><p class="text-[13px] text-slate-600 leading-relaxed mb-2 whitespace-pre-wrap break-words">${escapeHtml(a.content)}</p><div class="flex justify-between items-center gap-2 flex-wrap"><span class="text-xs text-slate-500"><i class="fa-solid fa-calendar mr-0.5"></i>${escapeHtml(a.date)}</span><div class="flex items-center gap-1"><button onclick="toggleAnnouncementActive('${a.id}')" class="text-xs px-2 py-1 ${a.active ? 'bg-slate-100 hover:bg-slate-200 text-slate-600' : 'bg-emerald-100 hover:bg-emerald-200 text-emerald-700'} rounded font-bold transition"><i class="fa-solid ${a.active ? 'fa-eye-slash' : 'fa-eye'} mr-0.5"></i>${a.active ? 'Nyahaktif' : 'Aktifkan'}</button><button onclick="deleteAnnouncement('${a.id}')" class="text-xs px-2 py-1 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded font-bold transition"><i class="fa-solid fa-trash-can"></i></button></div></div>`;
            c.appendChild(div);
        });
    }
    
    const stats = document.getElementById('admin-announcement-stats');
    if (stats) {
        const total = appData.announcements.length;
        const active = appData.announcements.filter(a => a.active).length;
        const totalReads = Object.values(globalReadCounts).reduce((sum, val) => sum + val, 0);
        stats.innerHTML = `<span class="bg-indigo-100 text-indigo-800 text-xs px-2.5 py-1 rounded-full font-bold">${total} Jumlah</span><span class="bg-emerald-100 text-emerald-800 text-xs px-2.5 py-1 rounded-full font-bold">${active} Aktif</span><span class="bg-sky-100 text-sky-800 text-xs px-2.5 py-1 rounded-full font-bold">${totalReads} Kali Dibaca</span>`;
    }
}
async function createAnnouncement(btn) {
    const title = document.getElementById('ann-title').value.trim();
    const content = document.getElementById('ann-content').value.trim();
    const priority = document.getElementById('ann-priority').value;
    if (!title) { showToast("Sila masukkan tajuk!", "error"); document.getElementById('ann-title').focus(); return; }
    if (!content) { showToast("Sila masukkan kandungan!", "error"); document.getElementById('ann-content').focus(); return; }
    const now = new Date();
    const ann = { id: 'ann_' + Date.now() + '_' + Math.random().toString(36).substr(2, 5), title, content, priority, date: now.toLocaleDateString('ms-MY', { day:'numeric', month:'long', year:'numeric' }), active: true, createdAt: Date.now() };
    
    if (ApiClient.isEnabled()) {
        setBtnLoading(btn, true, 'Menghantar...');
        try { await ApiClient.request('addAnnouncement', ann); }
        catch (e) { 
            setBtnLoading(btn, false);
            showToast('Sync gagal: ' + e.message, 'error'); return; 
        }
        setBtnLoading(btn, false);
    }
    
    appData.announcements.push(ann);
    if (!ApiClient.isEnabled()) persistAnnouncements();
    document.getElementById('ann-title').value = '';
    document.getElementById('ann-content').value = '';
    document.getElementById('ann-priority').value = 'normal';
    renderAdminAnnouncements();
    showToast("Pengumuman dihantar! Guru akan nampak pada log masuk seterusnya.", "success");
}
async function toggleAnnouncementActive(id) {
    const ann = appData.announcements.find(a => a.id === id);
    if (!ann) return;
    const newActive = !ann.active;
    if (ApiClient.isEnabled()) {
        try { await ApiClient.request('toggleAnnouncement', { id, active: newActive }); }
        catch (e) { showToast('Sync gagal: ' + e.message, 'error'); return; }
    }
    ann.active = newActive;
    if (ann.active) {
        const read = getReadAnnouncements();
        delete read[ann.id];
        try { localStorage.setItem('readAnnouncements_v1', JSON.stringify(read)); } catch(e){}
    }
    if (!ApiClient.isEnabled()) persistAnnouncements();
    renderAdminAnnouncements();
    showToast(ann.active ? "Pengumuman diaktifkan semula (akan dipaparkan kepada guru)." : "Pengumuman dinyahaktifkan.", "info");
}
function deleteAnnouncement(id) {
    showCustomConfirmModal({
        title: "Padam Pengumuman?", message: "Pengumuman ini akan dipadam selama-lamanya dari sistem.",
        actionText: "Ya, Padam", actionClass: "bg-rose-600 hover:bg-rose-700",
        onConfirm: async () => {
            if (ApiClient.isEnabled()) {
                await ApiClient.request('deleteAnnouncement', { id });
            }
            appData.announcements = appData.announcements.filter(a => a.id !== id);
            if (!ApiClient.isEnabled()) persistAnnouncements();
            renderAdminAnnouncements();
            showToast("Pengumuman dipadam.", "info");
        }
    });
}

