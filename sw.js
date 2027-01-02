/* Portal SMK Lajau: pembantu kecil supaya Ruang Guru boleh dipasang sebagai aplikasi.
 * Halaman sentiasa diambil dari internet dahulu; salinan terakhir hanya dipakai jika tiada sambungan.
 * Data pelayan (Apps Script) dan laman luar tidak disentuh atau disimpan. */
const SIMPAN = 'rg-sw-1';
const RG_RELEASE = '2027.01.02.1';
const RG_MARKER = '/portal-smklajau/versi-ruang-guru.json';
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
/* Jika tiada salinan tepat, jangan gantikan modul dengan dashboard yang berlainan. */
function luarTalian_(u) {
  const guru = u.pathname.indexOf('/portal-smklajau/guru/') === 0 || u.pathname === '/portal-smklajau/guru';
  const kembali = guru ? '/portal-smklajau/guru/' : '/portal-smklajau/';
  const label = guru ? 'Kembali ke Ruang Guru' : 'Kembali ke portal utama';
  const pautan = u.pathname === kembali && !u.search ? '' : '<a href="' + kembali + '">' + label + '</a>';
  return new Response(`<!doctype html>
<html lang="ms"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#f2f6fc"><meta name="robots" content="noindex">
<title>Tiada sambungan internet | Portal SMK Lajau</title>
<style>
*{box-sizing:border-box}html{color-scheme:light dark}
body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;padding:24px;background:#f2f6fc;color:#172b46;font:16px/1.55 system-ui,sans-serif}
main{width:100%;max-width:420px;background:#fff;border:1px solid #dce5ef;border-radius:24px;padding:32px 26px;text-align:center;box-shadow:0 12px 40px #20365d10}
.icon{display:grid;place-items:center;width:64px;height:64px;margin:0 auto 18px;border-radius:20px;background:#e7eefb;color:#2459a6}
.brand{margin:0 0 7px;font-size:12px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#485c78}
h1{font-size:1.5rem;line-height:1.2;margin:0 0 14px}p{margin:0 0 24px;color:#475a72}
button,a{display:block;width:100%;min-height:48px;border-radius:12px;padding:12px;font:inherit;font-weight:650;cursor:pointer;text-align:center}
button{border:0;background:#2459a6;color:white}a{margin-top:10px;color:#2459a6;text-decoration:underline}
button:focus-visible,a:focus-visible{outline:3px solid #a56a12;outline-offset:3px}
@media(prefers-color-scheme:dark){body{background:#0e1726;color:#f0f5ff}main{background:#172438;border-color:#34445a;box-shadow:none}.icon{background:#283e62;color:#b8d4ff}.brand,p{color:#c5d1e3}button{background:#8eb9ff;color:#10233f}a{color:#b8d4ff}}
</style></head><body><main>
<div class="icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M3 8a15 15 0 0 1 18 0M6 12a10 10 0 0 1 12 0M9 16a5 5 0 0 1 6 0M12 20h.01M3 3l18 18"/></svg></div>
<p class="brand">Portal SMK Lajau</p><h1>Tiada sambungan internet</h1>
<p>Halaman ini belum tersedia pada peranti anda. Sambung semula ke internet dan cuba lagi.</p>
<button type="button" onclick="location.reload()">Cuba lagi</button>${pautan}
</main></body></html>`, {status:503,headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}});
}
/* Halaman Ruang Guru tersimpan secepat biasa jika versi serasi.
 * Hanya halaman versi lama mencuba internet dahulu, maks. 1.2s jika salinan tersedia. */
function versiHalaman_(html) {
  const m = /<meta\s+name="rg-release"\s+content="(\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,4})"\s*\/?>/i.exec(html);
  return m ? m[1] : '';
}
function versiSesuai_(v) {
  if(!v)return false;
  const a=v.split('.').map(Number),b=RG_RELEASE.split('.').map(Number);
  for(let i=0;i<4;i++)if(a[i]!==b[i])return a[i]>b[i];
  return true;
}
async function salinanSemasa_(m) {
  try{return versiSesuai_(versiHalaman_(await m.clone().text()))}catch(e){return false}
}
function cacheable_(res){return res&&res.ok&&res.type==='basic'&&!res.redirected}
function tungguBaharu_(jaring,m) {
  let tm;return Promise.race([jaring.then(res=>res&&res.ok?res:m).catch(()=>m),new Promise(r=>{tm=setTimeout(()=>r(m),1200)})]).finally(()=>clearTimeout(tm));
}
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== self.location.origin || u.pathname.indexOf('/portal-smklajau/') !== 0) return;
  // Penanda versi dan semakan pra-muat tidak pernah membaca/menulis cache aplikasi.
  const guruNav = r.mode==='navigate' && u.pathname.indexOf('/portal-smklajau/guru/')===0;
  const target = u.searchParams.get('rg-release');
  if(u.pathname===RG_MARKER)return;
  if(u.pathname.indexOf('/portal-smklajau/guru/')===0 && target && /^\d{4}(\.\d{1,4}){3}$/.test(target)){
    if(!guruNav)return;
    // Permintaan kemas kini yang disahkan: ambil HTML terkini, kekalkan salinan kanonik.
    const clean = new URL(u);clean.searchParams.delete('rg-release');
    e.respondWith(caches.open(SIMPAN).then(async s=>{
      try{
        const res = await fetch(r,{cache:'no-store'});
        if(cacheable_(res) && versiHalaman_(await res.clone().text())===target)await s.put(clean.href,res.clone()).catch(()=>{});
        return res;
      }catch(x){return (await s.match(clean.href)) || luarTalian_(u)}
    }));
    return;
  }
  if (pantas_(u)) {
    e.respondWith(caches.open(SIMPAN).then(s => s.match(r).then(async m => {
      const semasa = !guruNav || !m || await salinanSemasa_(m);
      const jaring = (guruNav&&!semasa?fetch(r,{cache:'no-store'}):fetch(r)).then(res => {
        if (cacheable_(res)) s.put(r, res.clone()).catch(() => {});
        return res;
      });
      if (m) {
        e.waitUntil(jaring.catch(() => {}));
        if(guruNav && !semasa)return tungguBaharu_(jaring,m);
        return m;
      }
      return jaring.catch(() => r.mode === 'navigate' ? luarTalian_(u) : Response.error());
    })));
    return;
  }
  e.respondWith(fetch(r).then(res => {
    if (res && res.ok && res.type === 'basic') { const c = res.clone(); caches.open(SIMPAN).then(s => s.put(r, c)).catch(() => {}); }
    return res;
  }).catch(() => caches.match(r).then(m => m || (r.mode === 'navigate' ? luarTalian_(u) : Response.error()))));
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
