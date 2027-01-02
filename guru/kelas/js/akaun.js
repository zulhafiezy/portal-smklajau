// Kehadiran Kelas: Log masuk pentadbir dan urus pengguna
// Fail ini sebahagian daripada guru/kelas/. Dimuat mengikut susunan dalam index.html.

// ================= AUTH =================
// Akses tab Pentadbiran ikut peranan portal (PK, PK Pentadbiran, Pengetua, Admin).
// Tiada lagi username dan kata laluan berasingan.
function loadSession() {
    if (!portalSaya || !portalSaya.staf) return false;
    currentUser = {
        username: '',
        name: portalSaya.nama || '',
        position: portalSaya.jawatan || '',
        role: portalSaya.peranan === 'admin' ? 'admin' : 'pentadbir'
    };
    authToken = PORTAL_TOKEN;
    return true;
}
function saveSession() {}
function clearSession() {
    authToken = null; adminLoaded = false; adminPins = {}; adminPinsDate = null; appData.validPinPool = []; appData.users = [];
}
// Sesi portal tamat atau akaun digantung: log masuk semula di Ruang Guru
function endSession() { currentUser = null; clearSession(); keRuangGuru(); }
async function loadAdminData() {
    if (!authToken) return;
    const day = getTodayString(), generation = attendanceDayGeneration;
    try {
        const d = await ApiClient.request('adminData');
        adminLoaded = true;
        appData.users = d.users; appData.validPinPool = d.validPinPool;
        appData.announcements = d.announcements;
        if (day === getTodayString() && day === lastCheckedDate && generation === attendanceDayGeneration && attendanceRecordMap(d.classPins)) {
            adminPins = d.classPins; adminPinsDate = day;
        }
        if (currentUser) { renderAdminDashboard(); if (currentAdminSection === 'users') renderUserList(); if (currentAdminSection === 'announce') renderAdminAnnouncements(); }
    } catch (e) { showToast(e.message, 'error'); }
}

// Borang log masuk lama tidak digunakan lagi (log masuk melalui Ruang Guru)
async function handleLogin(event) {
    event.preventDefault();
    return;
    const btn = document.getElementById('login-btn');
    const username = document.getElementById('login-username').value.trim().toLowerCase();
    const password = document.getElementById('login-password').value;
    const errEl = document.getElementById('login-error');
    const errTxt = document.getElementById('login-error-text');

    setBtnLoading(btn, true, 'Mengesahkan...');
    errEl.classList.add('hidden');
    errEl.classList.remove('flex');

    try {
        const user = await ApiClient.request('login', { username, password });
        authToken = user.token;
        delete user.token;
        currentUser = user;
    } catch (e) {
        setBtnLoading(btn, false);
        errTxt.innerText = e.message || 'Log masuk gagal.';
        errEl.classList.remove('hidden');
        errEl.classList.add('flex');
        const form = document.querySelector('#admin-login-screen form');
        if (form) { form.classList.add('login-shake'); setTimeout(() => form.classList.remove('login-shake'), 350); }
        return;
    }
    saveSession();
    document.getElementById('login-username').value = '';
    document.getElementById('login-password').value = '';
    await loadAdminData();
    showAdminPanel();
    initStatsFiltersIfEmpty();
    populateAdminClassDropdown();
    showToast(`Selamat datang, ${currentUser.name}!`, "success");
    setBtnLoading(btn, false);
}
function initStatsFiltersIfEmpty() { if (!statsFilters.from) initStatsFilters(); }
function logoutAdmin() {
    showCustomConfirmModal({
        title: "Kembali ke Ruang Guru?",
        message: "Log keluar dibuat di Ruang Guru > Akaun saya.",
        actionText: "Ya, Kembali",
        actionClass: "bg-indigo-600 hover:bg-indigo-700",
        onConfirm: () => { location.href = '../'; }
    });
}
function showLoginScreen() {
    document.getElementById('admin-login-screen').classList.remove('hidden');
    document.getElementById('admin-panel').classList.add('hidden');
    // Guru biasa tidak perlu melihat tab Pentadbiran
    const tabBtn = document.getElementById('btn-tab-admin');
    if (tabBtn) tabBtn.classList.toggle('hidden', !!portalSaya && !portalSaya.staf);
}
function showAdminPanel() {
    document.getElementById('admin-login-screen').classList.add('hidden');
    document.getElementById('admin-panel').classList.remove('hidden');
    renderUserBanner();
    updateAdminNavVisibility();
    switchAdminSection(currentAdminSection || 'today');
}
function renderUserBanner() {
    if (!currentUser) return;
    const nameEl = document.getElementById('user-display-name');
    const posEl = document.getElementById('user-display-position');
    const roleEl = document.getElementById('user-display-role');
    const avatarEl = document.getElementById('user-avatar');
    if (nameEl) nameEl.innerText = currentUser.name;
    if (posEl) posEl.innerText = currentUser.position;
    if (roleEl) {
        roleEl.innerText = currentUser.role === 'admin' ? 'ADMIN' : 'PENTADBIR';
        roleEl.className = currentUser.role === 'admin'
            ? 'bg-amber-500/30 text-amber-200 px-2 py-0.5 rounded-full text-xs font-bold border border-amber-400/50'
            : 'bg-sky-500/30 text-sky-200 px-2 py-0.5 rounded-full text-xs font-bold border border-sky-400/50';
    }
    if (avatarEl) {
        const parts = currentUser.name.split(' ').filter(Boolean);
        const initials = (parts[0] ? parts[0][0] : '?') + (parts[1] ? parts[1][0] : '');
        avatarEl.innerText = initials.toUpperCase();
    }
}
function updateAdminNavVisibility() {
    // Pengguna dan kata laluan kini diurus di Ruang Guru > Pangkalan data > Senarai guru
    ['admin-tab-users', 'admin-tab-account'].forEach(id => {
        const b = document.getElementById(id); if (b) b.classList.add('hidden');
    });
}

// ================= USER MANAGEMENT =================
function renderUserList() {
    const c = document.getElementById('admin-user-list'); if (!c) return;
    const countBadge = document.getElementById('user-count-badge');
    if (countBadge) countBadge.innerText = `${appData.users.length} Pengguna`;
    c.innerHTML = '';
    appData.users.forEach(u => {
        const isSelf = currentUser && currentUser.username === u.username;
        const isAdminRole = u.role === 'admin';
        const roleBadge = isAdminRole
            ? '<span class="bg-amber-100 text-amber-800 text-xs px-2 py-0.5 rounded-full font-bold border border-amber-300"><i class="fa-solid fa-crown mr-0.5"></i>ADMIN</span>'
            : '<span class="bg-sky-100 text-sky-800 text-xs px-2 py-0.5 rounded-full font-bold border border-sky-300"><i class="fa-solid fa-shield-halved mr-0.5"></i>PENTADBIR</span>';
        const parts = u.name.split(' ').filter(Boolean);
        const initials = ((parts[0] ? parts[0][0] : '?') + (parts[1] ? parts[1][0] : '')).toUpperCase();
        const roleColor = isAdminRole ? 'from-amber-400 to-orange-500' : 'from-sky-400 to-blue-500';
        const div = document.createElement('div');
        div.className = 'flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-3 rounded-xl border border-slate-200 bg-slate-50';
        div.innerHTML = `
            <div class="flex items-center space-x-3 min-w-0">
                <div class="w-10 h-10 bg-gradient-to-br ${roleColor} text-white rounded-xl flex items-center justify-center font-bold text-sm shrink-0">${escapeHtml(initials)}</div>
                <div class="min-w-0">
                    <div class="font-bold text-slate-800 text-[13px] flex items-center gap-1.5 flex-wrap">${escapeHtml(u.name)} ${isSelf ? '<span class="text-xs bg-emerald-100 text-emerald-700 px-1.5 py-0.5 rounded font-bold">(Anda)</span>' : ''}</div>
                    <div class="text-xs text-slate-500 truncate">${escapeHtml(u.position)} · @${escapeHtml(u.username)}</div>
                </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
                ${roleBadge}
                <button onclick="startEditUser('${escapeHtml(u.username)}')" class="text-xs px-2.5 py-1.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 rounded-lg font-bold transition" title="Edit"><i class="fa-solid fa-pen"></i></button>
                ${!isSelf ? `<button onclick="deleteUser('${escapeHtml(u.username)}')" class="text-xs px-2.5 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 rounded-lg font-bold transition" title="Padam"><i class="fa-solid fa-trash-can"></i></button>` : ''}
            </div>`;
        c.appendChild(div);
    });
}
function resetUserForm() {
    editingUserOriginalUsername = null;
    document.getElementById('user-form-title').innerText = 'Tambah Pengguna Baharu';
    document.getElementById('user-form-submit-text').innerText = 'Tambah Pengguna';
    document.getElementById('user-form-name').value = '';
    document.getElementById('user-form-position').value = '';
    document.getElementById('user-form-username').value = '';
    document.getElementById('user-form-username').disabled = false;
    document.getElementById('user-form-password').value = '';
    document.getElementById('user-form-role').value = 'pentadbir';
    document.getElementById('user-form-pass-hint').innerText = '(min 6 aksara)';
    document.getElementById('user-form-cancel-btn').classList.add('hidden');
}
function startEditUser(username) {
    const u = appData.users.find(x => x.username === username);
    if (!u) return;
    editingUserOriginalUsername = username;
    document.getElementById('user-form-title').innerText = 'Edit Pengguna';
    document.getElementById('user-form-submit-text').innerText = 'Simpan Perubahan';
    document.getElementById('user-form-name').value = u.name;
    document.getElementById('user-form-position').value = u.position;
    document.getElementById('user-form-username').value = u.username;
    document.getElementById('user-form-username').disabled = true;
    document.getElementById('user-form-password').value = '';
    document.getElementById('user-form-pass-hint').innerText = '(biar kosong jika tidak tukar)';
    document.getElementById('user-form-role').value = u.role;
    document.getElementById('user-form-cancel-btn').classList.remove('hidden');
    document.getElementById('user-form-name').focus();
    document.getElementById('user-form-name').scrollIntoView({ behavior: 'smooth', block: 'center' });
}
async function submitUserForm(btn) {
    const name = document.getElementById('user-form-name').value.trim();
    const position = document.getElementById('user-form-position').value.trim();
    const usernameRaw = document.getElementById('user-form-username').value.trim().toLowerCase();
    const password = document.getElementById('user-form-password').value;
    const role = document.getElementById('user-form-role').value;

    if (!name) { showToast("Sila masukkan nama penuh!", "error"); return; }
    if (!position) { showToast("Sila masukkan jawatan!", "error"); return; }

    if (editingUserOriginalUsername) {
        if (password && password.length > 0 && password.length < 6) {
            showToast("Kata laluan mesti sekurang-kurangnya 6 aksara!", "error"); return;
        }
        if (ApiClient.isEnabled()) {
            setBtnLoading(btn, true, 'Menyimpan...');
            try {
                await ApiClient.request('saveUser', {
                    originalUsername: editingUserOriginalUsername,
                    username: editingUserOriginalUsername,
                    password: password || '',
                    name, position, role
                });
            } catch (e) { 
                setBtnLoading(btn, false);
                showToast('Sync gagal: ' + e.message, 'error'); return; 
            }
            setBtnLoading(btn, false);
        }
        const u = appData.users.find(x => x.username === editingUserOriginalUsername);
        if (!u) return;
        u.name = name; u.position = position; u.role = role;
        
        if (currentUser && currentUser.username === editingUserOriginalUsername) {
            currentUser = Object.assign({}, currentUser, u); saveSession(); renderUserBanner();
        }
        showToast("Pengguna dikemaskini!", "success");
        resetUserForm(); renderUserList();
    } else {
        if (!usernameRaw) { showToast("Sila masukkan username!", "error"); return; }
        if (!/^[a-z0-9_]+$/.test(usernameRaw)) { showToast("Username hanya boleh huruf kecil, nombor, dan underscore!", "error"); return; }
        if (appData.users.some(u => u.username.toLowerCase() === usernameRaw)) { showToast("Username sudah wujud!", "error"); return; }
        if (!password || password.length < 6) { showToast("Kata laluan mesti sekurang-kurangnya 6 aksara!", "error"); return; }
        if (ApiClient.isEnabled()) {
            setBtnLoading(btn, true, 'Menyimpan...');
            try {
                await ApiClient.request('saveUser', { username: usernameRaw, password, name, position, role });
            } catch (e) { 
                setBtnLoading(btn, false);
                showToast('Sync gagal: ' + e.message, 'error'); return; 
            }
            setBtnLoading(btn, false);
        }
        appData.users.push({ username: usernameRaw, name, position, role });
        showToast(`Pengguna ${name} ditambah!`, "success");
        resetUserForm(); renderUserList();
    }
}
function deleteUser(username) {
    if (currentUser && currentUser.username === username) { showToast("Anda tidak boleh padam akaun sendiri!", "error"); return; }
    const u = appData.users.find(x => x.username === username);
    if (!u) return;
    showCustomConfirmModal({
        title: "Padam Pengguna?",
        message: `Padam akaun "${u.name}" (@${u.username})? Tindakan ini tidak boleh dibatalkan.`,
        actionText: "Ya, Padam",
        actionClass: "bg-rose-600 hover:bg-rose-700",
        onConfirm: async () => {
            if (ApiClient.isEnabled()) {
                await ApiClient.request('deleteUser', { username });
            }
            appData.users = appData.users.filter(x => x.username !== username);
            renderUserList();
            showToast("Pengguna dipadam.", "info");
        }
    });
}
function renderAccountSection() {
    if (!currentUser) return;
    const nameEl = document.getElementById('account-name');
    const posEl = document.getElementById('account-position');
    const unEl = document.getElementById('account-username');
    const avEl = document.getElementById('account-avatar');
    if (nameEl) nameEl.innerText = currentUser.name;
    if (posEl) posEl.innerText = currentUser.position;
    if (unEl) unEl.innerText = `@${currentUser.username} · ${currentUser.role === 'admin' ? 'ADMIN' : 'PENTADBIR'}`;
    if (avEl) {
        const parts = currentUser.name.split(' ').filter(Boolean);
        avEl.innerText = ((parts[0] ? parts[0][0] : '?') + (parts[1] ? parts[1][0] : '')).toUpperCase();
    }
}
async function changeCurrentUserPassword(btn) {
    if (!currentUser) return;
    const curr = document.getElementById('acc-current-pass').value;
    const np = document.getElementById('acc-new-pass').value;
    const cf = document.getElementById('acc-confirm-pass').value;
    if (np.length < 6) { showToast("Kata laluan baharu mesti sekurang-kurangnya 6 aksara!", "error"); return; }
    if (np !== cf) { showToast("Pengesahan kata laluan tidak sepadan!", "error"); return; }
    setBtnLoading(btn, true, 'Mengemaskini...');
    try {
        await ApiClient.request('changePassword', { currentPassword: curr, newPassword: np });
    } catch (e) {
        setBtnLoading(btn, false);
        showToast(e.message || 'Gagal tukar kata laluan.', 'error'); return;
    }
    setBtnLoading(btn, false);
    document.getElementById('acc-current-pass').value = '';
    document.getElementById('acc-new-pass').value = '';
    document.getElementById('acc-confirm-pass').value = '';
    showToast("Kata laluan berjaya ditukar!", "success");
}

