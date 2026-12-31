/* Smart Auto Update Ruang Guru — semakan fail statik, tanpa API atau data guru. */
(function () {
'use strict';
if (window.top !== window.self) return; // panel data dalam iframe dilindungi oleh notis induk
const meta = document.querySelector('meta[name="rg-release"]');
const semasa = meta && meta.content;
const sah = v => typeof v === 'string' && /^\d{4}\.\d{1,2}\.\d{1,2}\.\d{1,4}$/.test(v);
function banding(a,b) { const x=a.split('.').map(Number), y=b.split('.').map(Number); for(let i=0;i<4;i++){if(x[i]!==y[i])return x[i]-y[i]}return 0; }
if (!sah(semasa)) return;
const SKOP = '/portal-smklajau/';
const URL_VERSI = new URL(SKOP+'versi-ruang-guru.json',location.origin).href;
const WAIT = 300000, MIN = 8000, IDLE = 12000;
const isHub = () => location.pathname===SKOP+'guru/' || location.pathname===SKOP+'guru/index.html';
const dashboard = () => isHub() && (!location.hash || location.hash==='#utama');
const aktif = () => document.visibilityState==='visible' && navigator.onLine!==false;
const editable = el => el && (el.matches('input,textarea,select,[contenteditable]:not([contenteditable="false"])') || el.isContentEditable);
let baharu='', semakMasa=-Infinity, menyemak=false, memuat=false, tunda=0, kunciTunda='', lastInput=Date.now(), pernahIsi=false, banner=null, retryTimer=0;
const id = v => 'rg_update_attempt:'+location.pathname+':'+v;
function cubaan(v){try{return Number(sessionStorage.getItem(id(v))||0)}catch(e){return 0}}
function simpanCubaan(v){try{sessionStorage.setItem(id(v),String(Date.now()));return sessionStorage.getItem(id(v))!==null}catch(e){return false}}
function clearCubaan(v){try{sessionStorage.removeItem(id(v))}catch(e){}}
function urlKemas(v){const u=new URL(location.href);u.searchParams.set('rg-release',v);return u}
function bersihUrl(){
  const u=new URL(location.href);
  if(u.searchParams.has('rg-release')){
    u.searchParams.delete('rg-release');
    try{history.replaceState(history.state,'',u.href)}catch(e){}
  }
}
function pending(){return baharu && banding(baharu,semasa)>0}
function selamat(){
  // Hanya dashboard; semua modul dan halaman borang tidak pernah dimuat semula secara paksa.
  if(!dashboard() || pernahIsi || window.RGUpdateEligible===false || !aktif() || editable(document.activeElement) || Date.now()-lastInput<IDLE) return false;
  try{return typeof window.RGUpdateSafe==='function' && window.RGUpdateSafe()===true}catch(e){return false}
}
function tundaSementara(){tunda=Date.now()+30*60000;kunciTunda=baharu;sembunyi();clearTimeout(retryTimer)}
function sembunyi(){if(banner)banner.hidden=true}
function buatBanner(){
  if(banner)return;
  const style=document.createElement('style');
  style.textContent=`
#rgUpdate[hidden]{display:none!important}
#rgUpdate{position:fixed;z-index:9990;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));width:min(370px,calc(100% - 32px));box-sizing:border-box;display:grid;gap:10px;background:#fff;color:#182d48;border:1px solid #cbd9ea;border-radius:16px;padding:14px 16px;box-shadow:0 8px 26px #15335026;font:14px/1.4 system-ui,sans-serif;text-align:left}
#rgUpdate strong{font-size:15px}#rgUpdate p{margin:3px 0 0;color:#465b75}#rgUpdate .rg-u-row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
#rgUpdate button{min-height:44px;border:1px solid transparent;border-radius:9px;padding:8px 12px;font:600 13px/1.3 system-ui,sans-serif;cursor:pointer}
#rgUpdate button:focus-visible{outline:3px solid #b47b0d;outline-offset:2px}
#rgUpdate button:disabled{opacity:.65;cursor:wait}
#rgUpdate .rg-u-go{background:#2459a6;color:#fff}#rgUpdate .rg-u-later{background:transparent;color:#315d9c;border-color:#d2dfef}
[data-theme=dark] #rgUpdate{background:#182b43;color:#eef5ff;border-color:#435876}[data-theme=dark] #rgUpdate p{color:#c8d7eb}[data-theme=dark] #rgUpdate .rg-u-go{background:#91bcff;color:#102b4c}[data-theme=dark] #rgUpdate .rg-u-later{color:#d8e7ff;border-color:#647b9a}
@media(prefers-color-scheme:dark){html:not([data-theme=light]) #rgUpdate{background:#182b43;color:#eef5ff;border-color:#435876}html:not([data-theme=light]) #rgUpdate p{color:#c8d7eb}html:not([data-theme=light]) #rgUpdate .rg-u-go{background:#91bcff;color:#102b4c}html:not([data-theme=light]) #rgUpdate .rg-u-later{color:#d8e7ff;border-color:#647b9a}}
@media print{#rgUpdate{display:none!important}}`;
  document.head.append(style);
  banner=document.createElement('aside');banner.id='rgUpdate';banner.hidden=true;
  banner.innerHTML='<div role="status" aria-live="polite"><strong>Versi baharu tersedia</strong><p id="rgUInfo"></p></div><div class="rg-u-row"><button type="button" class="rg-u-go">Kemas kini sekarang</button><button type="button" class="rg-u-later">Nanti</button></div>';
  banner.querySelector('.rg-u-go').addEventListener('click',()=>{if(!aktif()||!pending())return;if(window.confirm('Pastikan semua kerja telah disimpan dan proses penghantaran selesai. Kemas kini akan memuat semula halaman ini. Teruskan?'))kemas(false)});
  banner.querySelector('.rg-u-later').addEventListener('click',tundaSementara);
  document.body.append(banner);
}
function papar(teks){
  if(!pending()||!aktif()|| (kunciTunda===baharu && Date.now()<tunda))return;
  buatBanner();banner.hidden=false;
  banner.querySelector('#rgUInfo').textContent=teks||('Versi '+baharu+'. Simpan kerja dahulu sebelum kemas kini.');
  banner.querySelector('.rg-u-go').disabled=memuat;
  banner.querySelector('.rg-u-later').disabled=memuat;
}
async function get(url, jenis){
  const ab=new AbortController(), tm=setTimeout(()=>ab.abort(),8000);
  try{const r=await fetch(url,{cache:'no-store',credentials:'same-origin',signal:ab.signal});if(!r.ok||r.redirected)throw Error('belum tersedia');return jenis==='json'?await r.json():await r.text()}finally{clearTimeout(tm)}
}
function jadualAuto(){
  clearTimeout(retryTimer);
  if(!pending()||!aktif()||memuat||!dashboard()||pernahIsi||window.RGUpdateEligible===false||(kunciTunda===baharu&&Date.now()<tunda))return;
  if(Date.now()-cubaan(baharu)<30*60000)return;
  retryTimer=setTimeout(semakSelamat,Math.max(1000,IDLE-(Date.now()-lastInput)));
}
function semakSelamat(){
  if(!pending()||!aktif()||memuat)return;
  if(kunciTunda===baharu&&Date.now()<tunda)return;
  if(selamat()&&!(Date.now()-cubaan(baharu)<30*60000))kemas(true);
  else {papar();if(dashboard()&&!pernahIsi&&window.RGUpdateEligible!==false&&Date.now()-cubaan(baharu)>=30*60000)retryTimer=setTimeout(semakSelamat,5000)}
}
async function kemas(auto){
  if(memuat||!pending()||!aktif()||(auto&&!selamat()))return;
  const target=baharu, url=urlKemas(target), mulaInput=lastInput, mulaUrl=location.href;
  memuat=true;
  if(!auto)papar('Menyediakan versi '+target+'…');
  try{
    // Semak halaman tepat sudah diterbitkan, bukan sekadar fail penanda.
    const html=await get(url.href,'html');
    const m=/<meta\s+name="rg-release"\s+content="([^"]+)"\s*\/?>/i.exec(html);
    if(!m||m[1]!==target)throw Error('versi belum tersedia');
    if(!aktif()||location.href!==mulaUrl||baharu!==target||(auto&&(!selamat()||lastInput!==mulaInput))||(!auto&&lastInput!==mulaInput)){memuat=false;papar();jadualAuto();return}
    // Jangan berulang jika pelayan/CDN masih memberikan HTML lama.
    if(!simpanCubaan(target)&&auto){memuat=false;papar();return}
    location.replace(url.href);
  }catch(e){
    memuat=false;
    // Tidak mengganggu kerja luar talian; percubaan automatik seterusnya dibataskan.
    if(auto)simpanCubaan(target);
    papar('Versi baharu dikesan, tetapi belum dapat dimuatkan. Cuba lagi apabila sambungan baik.');
  }
}
async function semak(paksa=false){
  if(!aktif()||menyemak||memuat||(!paksa&&Date.now()-semakMasa<MIN))return;
  menyemak=true;semakMasa=Date.now();
  try{
    const j=await get(URL_VERSI,'json');
    if(!j||!sah(j.version))return;
    if(banding(j.version,semasa)<=0){baharu='';sembunyi();clearTimeout(retryTimer);return}
    baharu=j.version;
    if(!aktif())return;
    if(kunciTunda===baharu&&Date.now()<tunda)return;
    papar();jadualAuto();
    // Mengaktifkan worker baharu jika fail worker juga berubah; bukan syarat buka halaman.
    if(navigator.serviceWorker)navigator.serviceWorker.getRegistration(SKOP).then(r=>r&&r.update()).catch(()=>{});
  }catch(e){}finally{menyemak=false}
}
function sentuh(e){if(banner&&banner.contains(e.target))return;lastInput=Date.now();if(e.type==='input'||e.type==='change')pernahIsi=true;}
function mula(){
  bersihUrl();clearCubaan(semasa);
  // Jangan tunggu semakan versi sebelum halaman sedia digunakan.
  setTimeout(()=>semak(),3000);
  setInterval(()=>semak(),WAIT);
  document.addEventListener('visibilitychange',()=>{if(aktif()){semak();if(pending())jadualAuto()}else clearTimeout(retryTimer)});
  window.addEventListener('pageshow',e=>{if(e.persisted){semak();if(pending())jadualAuto()}});
  window.addEventListener('online',()=>semak(true));
  window.addEventListener('offline',()=>{clearTimeout(retryTimer);sembunyi()});
  ['pointerdown','touchstart','keydown','input','change','scroll'].forEach(n=>document.addEventListener(n,sentuh,{capture:true,passive:true}));
  window.addEventListener('hashchange',()=>{lastInput=Date.now();if(pending())jadualAuto()});
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mula,{once:true});else mula();
})();
