/* Portal SMK Lajau: pembantu kecil supaya Ruang Guru boleh dipasang sebagai aplikasi.
 * Halaman sentiasa diambil dari internet dahulu; salinan terakhir hanya dipakai jika tiada sambungan.
 * Data pelayan (Apps Script) dan laman luar tidak disentuh atau disimpan. */
const SIMPAN = 'rg-sw-1';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(n => n.indexOf('rg-sw-') === 0 && n !== SIMPAN).map(n => caches.delete(n)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf('/portal-smklajau/') !== 0) return;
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
  let L = [];
  try {
    const s = await self.registration.pushManager.getSubscription();
    if (s) {
      const j = s.toJSON();
      const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ tindakan: 'notis', aksi: 'ambil', endpoint: j.endpoint, auth: j.keys && j.keys.auth }) });
      const d = await r.json();
      if (d && d.ok && Array.isArray(d.notis)) L = d.notis;
    }
  } catch (x) {}
  if (!L.length) L = [{ id: 'rg-umum', tajuk: 'Ruang Guru', teks: 'Ada makluman baharu untuk anda. Tekan untuk membuka Ruang Guru.', url: 'guru/' }];
  const ikon = new URL('gambar/ikon-192.png', self.registration.scope).href, lencana = new URL('gambar/lencana-96.png', self.registration.scope).href;
  await Promise.all(L.slice(0, 4).reverse().map(n => self.registration.showNotification(n.tajuk || 'Ruang Guru', {
    body: n.teks || '', icon: ikon, badge: lencana, tag: n.id || undefined, data: { url: n.url || 'guru/' } })));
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
