/* Portal SMK Lajau: pembantu kecil supaya Ruang Guru boleh dipasang sebagai aplikasi.
 * Halaman sentiasa diambil dari internet dahulu; salinan terakhir hanya dipakai jika tiada sambungan.
 * Data pelayan (Apps Script) dan laman luar tidak disentuh atau disimpan. */
const SIMPAN = 'rg-sw-1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.indexOf('rg-sw-') === 0 && n !== SIMPAN).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
/* Ruang Guru (guru/), skrip kongsi dan gambar: buka serta-merta daripada salinan tersimpan, kemas kini salinan di latar
 * (versi baharu dipakai pada pembukaan seterusnya). Laman awam kekal: internet dahulu. */
function pantas_(u) {
  const p = u.pathname;
  return p.indexOf('/portal-smklajau/guru/') === 0 || p.indexOf('/portal-smklajau/gambar/') === 0 || p === '/portal-smklajau/lawat.js';
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf('/portal-smklajau/') !== 0) return;
  if (pantas_(u)) {
    e.respondWith(caches.open(SIMPAN).then(s => s.match(r).then(m => {
      const jaring = fetch(r).then(res => {
        if (res && res.ok && res.type === 'basic' && !res.redirected) s.put(r, res.clone()).catch(() => {});
        return res;
      });
      if (m) { e.waitUntil(jaring.catch(() => {})); return m; }
      return jaring.catch(() => Promise.resolve(r.mode === 'navigate' ? s.match('/portal-smklajau/guru/') : undefined).then(x => x || Response.error()));
    })));
    return;
  }
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok && res.type === 'basic') { const c = res.clone(); caches.open(SIMPAN).then(s => s.put(r, c)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? caches.match('/portal-smklajau/guru/') : undefined)).then(m => m || Response.error())));
});

/* Notifikasi (Web Push). Isyarat daripada pelayan tidak membawa teks: pembantu ini mengambil mesej daripada portal
 * (tindakan notis.ambil, dikenal pasti oleh langganan peranti ini) dan memaparkannya. */
const API = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
self.addEventListener('push', e => { e.waitUntil(tunjukNotis()); });
async function tunjukNotis() {
  const ikon = new URL('gambar/ikon-192.png', self.registration.scope).href, lencana = new URL('gambar/lencana-96.png', self.registration.scope).href;
  // Papar segera (iPhone memberi masa yang singkat), kemudian ganti dengan teks penuh dengan tag yang sama.
  const tag = 'rg-' + Date.now();
  try { await self.registration.showNotification('Ruang Guru', { body: 'Makluman baharu untuk anda.', icon: ikon, badge: lencana, tag: tag, data: { url: 'guru/' } }); } catch (x) {}
  let L = [];
  try {
    const s = await self.registration.pushManager.getSubscription();
    if (s) {
      const j = s.toJSON(), ab = new AbortController(), tm = setTimeout(() => ab.abort(), 20000);
      try {
        const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, signal: ab.signal,
          body: JSON.stringify({ tindakan: 'notis', aksi: 'ambil', endpoint: j.endpoint, auth: j.keys && j.keys.auth }) });
        const d = await r.json();
        if (d && d.ok && Array.isArray(d.notis)) L = d.notis;
      } finally { clearTimeout(tm); }
    }
  } catch (x) {}
  if (L.length) {
    // mesej terbaharu menggantikan notifikasi segera (tag sama, tanpa bunyi kedua); selebihnya dipapar berasingan
    const [atas, ...lain] = L.slice(0, 4);
    await Promise.all(lain.reverse().map(n => self.registration.showNotification(n.tajuk || 'Ruang Guru', {
      body: n.teks || '', icon: ikon, badge: lencana, tag: n.id || undefined, data: { url: n.url || 'guru/' } })).concat(
      self.registration.showNotification(atas.tajuk || 'Ruang Guru', { body: atas.teks || '', icon: ikon, badge: lencana, tag: tag, renotify: false, data: { url: atas.url || 'guru/' } })));
  } else {
    try { await self.registration.showNotification('Ruang Guru', { body: 'Ada makluman baharu untuk anda. Tekan untuk membuka Ruang Guru.', icon: ikon, badge: lencana, tag: tag, renotify: false, data: { url: 'guru/' } }); } catch (x) {}
  }
  try { if (self.navigator && self.navigator.setAppBadge) { const a = await self.registration.getNotifications(); await self.navigator.setAppBadge(a.length); } } catch (x) {}
}
self.addEventListener('notificationclick', e => {
  e.notification.close();
  let u;
  try { u = new URL((e.notification.data && e.notification.data.url) || 'guru/', self.registration.scope); } catch (x) { u = new URL('guru/', self.registration.scope); }
  if (u.origin !== self.location.origin || u.pathname.indexOf('/portal-smklajau/') !== 0) u = new URL('guru/', self.registration.scope);
  e.waitUntil((async () => {
    try { if (self.navigator && self.navigator.setAppBadge) { const a = await self.registration.getNotifications(); a.length ? await self.navigator.setAppBadge(a.length) : await self.navigator.clearAppBadge(); } } catch (x) {}
    const cs = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of cs) {
      if (c.url.indexOf(self.registration.scope) === 0 && 'focus' in c) {
        try { if ('navigate' in c) await c.navigate(u.href); } catch (x) {}
        return c.focus();
      }
    }
    return self.clients.openWindow(u.href);
  })());
});
