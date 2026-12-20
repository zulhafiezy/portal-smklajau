/* Salinan uji untuk video promosi: data rekaan sahaja, tiada sambungan ke pelayan sebenar, tiada simpanan pelayar sebenar. */
(function(){
 var Q=new URLSearchParams(location.search);
 /* masa tetap: Isnin 11 Jan 2027, jam ikut ?jam= (lalai 8:20 pagi waktu Malaysia) */
 var jam=(Q.get('jam')||'08:20').split(':');
 var T0=Date.UTC(2027,0,11,(+jam[0])-8,+jam[1],0),mula=performance.now(),D=Date;
 function now(){return T0+(performance.now()-mula)}
 function FD(a,b,c,d,e,f,g){if(!(this instanceof FD))return new D(now()).toString();var x=arguments.length?new (Function.prototype.bind.apply(D,[null].concat([].slice.call(arguments)))):new D(now());Object.setPrototypeOf(x,FD.prototype);return x}

 /* zon waktu Malaysia untuk paparan tempatan (pelayar ujian berada dalam UTC) */
 (function(P){var H=8*3600e3,U=function(t){return new D(t.getTime()+H)};
  ['FullYear','Month','Date','Day','Hours','Minutes','Seconds'].forEach(function(n){var g=P['getUTC'+n];P['get'+n]=function(){return g.call(U(this))}});
  P.getTimezoneOffset=function(){return -480};
  ['toLocaleDateString','toLocaleTimeString','toLocaleString'].forEach(function(n){var f=P[n];P[n]=function(l,o){o=Object.assign({timeZone:'Asia/Kuala_Lumpur'},o||{});return f.call(this,l,o)}});
 })(D.prototype);
 FD.prototype=D.prototype;FD.now=now;FD.UTC=D.UTC;FD.parse=D.parse;window.Date=FD;
 /* simpanan dalam memori sahaja */
 function kedai(awal){var m=new Map(Object.entries(awal||{}));return{getItem:function(k){return m.has(k)?m.get(k):null},setItem:function(k,v){m.set(k,String(v))},removeItem:function(k){m.delete(k)},clear:function(){m.clear()},key:function(i){return Array.from(m.keys())[i]||null},get length(){return m.size},_m:m}}
 var awal=Object.assign({rg_token:'demo',rg_versi:'2026.12.20.5',rg_pasang:'tidak','smklajau-tema':'light'},window.__AWAL||{});
 if(Q.get('keluar'))delete awal.rg_token;
 if(Q.get('pasang'))delete awal.rg_pasang;
 window.__Q=Q;var mm=/\/ujivid\/([a-z]+)\/(index\.html)?$/.exec(location.pathname);if(mm&&!window.TUR_MODUL)window.TUR_MODUL=mm[1];
 var L=kedai(awal),S=kedai({rg_turm_s:'[]'});
 function proksi(k){return new Proxy(k,{ownKeys:function(){return Array.from(k._m.keys())},getOwnPropertyDescriptor:function(t,p){return k._m.has(p)?{value:k._m.get(p),enumerable:true,configurable:true}:undefined},get:function(t,p){if(p in t)return typeof t[p]==='function'?t[p].bind(t):t[p];return k._m.has(p)?k._m.get(p):undefined}})}
 try{Object.defineProperty(window,'localStorage',{value:proksi(L),configurable:true})}catch(e){}
 try{Object.defineProperty(window,'sessionStorage',{value:proksi(S),configurable:true})}catch(e){}
 if(navigator.serviceWorker){try{navigator.serviceWorker.register=function(){return new Promise(function(){})}}catch(e){}}
 window.lawatPortal=function(){};
 if(Q.get('ios')){addEventListener('beforeinstallprompt',function(e){e.stopImmediatePropagation()},true);try{Object.defineProperty(navigator,'userAgent',{get:function(){return 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'}})}catch(e){}}
 if(Q.get('pasang')&&!Q.get('ios'))addEventListener('load',function(){setTimeout(function(){var e=new Event('beforeinstallprompt');e.prompt=function(){};e.userChoice=new Promise(function(){});dispatchEvent(e)},1500)});
 if(Q.get('pintu')==='daftar')(function(){setInterval(function(){try{var f=document.getElementById('pDaftar');if(!f||!f.hidden)return;var g=function(i){return document.getElementById(i)};g('pMasuk').hidden=true;g('pStatus').hidden=true;f.hidden=false;document.getElementById('dEmel').textContent='ustazah.aina@moe-dl.edu.my';document.getElementById('dNama').value='Nur Aina Ariffah binti Abdul Majid';document.getElementById('dJan').value='P'}catch(x){}},500)})();
 if(Q.get('pintu')==='status')(function(){setInterval(function(){try{var f=document.getElementById('pStatus');if(!f||!f.hidden)return;var g=function(i){return document.getElementById(i)};g('pMasuk').hidden=true;g('pDaftar').hidden=true;f.hidden=false;g('sTajuk').textContent='Menunggu kelulusan';g('sMesej').textContent='Pendaftaran anda diterima. PK Pentadbiran akan meluluskan akaun anda. Maklumkan PK jika lebih sehari.'}catch(x){}},500)})();
 var Y=Q.get('y');if(Y)addEventListener('load',function(){setTimeout(function(){scrollTo(0,+Y)},1800)});
 var Z=Q.get('z');if(Z)document.addEventListener('DOMContentLoaded',function(){document.documentElement.style.zoom=Z});
 var gaya=document.createElement('style');gaya.textContent=(Q.get('tur')?'':'.rgt{display:none!important}')+'#vbL{display:none!important}';document.documentElement.appendChild(gaya);
 /* jawapan pelayan rekaan */
 window.__TAK=[];
 var asal=window.fetch;
 window.fetch=function(u,o){
  var url=String(u&&u.url||u);
  if(url.indexOf('script.google.com')<0)return asal.apply(this,arguments);
  var b={};try{b=JSON.parse(o&&o.body||'{}')}catch(e){}
  var t=b.tindakan||'',a=b.aksi||b.action||'',f=(window.__JAWAB||{})[t+(a?':'+a:'')]||(window.__JAWAB||{})[t];
  var j=f?(typeof f==='function'?f(b):f):{ok:true};
  if(!f)window.__TAK.push(t+(a?':'+a:''));
  if(j.ok===undefined)j.ok=true;
  return new Promise(function(r){setTimeout(function(){r(new Response(JSON.stringify(j),{status:200,headers:{'Content-Type':'application/json'}}))},(a==='bantu'&&Q.get('tunda'))?+Q.get('tunda'):40)});
 };
})();
