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
