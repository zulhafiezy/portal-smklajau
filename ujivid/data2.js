/* Data rekaan tambahan untuk poster (e-RPH, Pembentukan Karakter, Headcount, Takwim, Akaun saya, Tetapan) */
(function(){
 var Q=new URLSearchParams(location.search), J=window.__JAWAB;
 var NAMA='NUR AINA ARIFFAH BINTI ABDUL MAJID';
 var MURID=['AHMAD DANISH BIN ROSLI','AIMAN HAKIMI BIN YUSOF','IRFAN HAKIM BIN SALLEH','LUQMAN HAKIM BIN RAZAK','MUHAMMAD HAZIQ BIN ALI','WAN AMIRUL BIN WAN AHMAD',
  'ALYA MAISARAH BINTI IDRIS','FARAH IZZATI BINTI OMAR','HANIS SOFEA BINTI AZMI','NUR QISTINA BINTI JAMAL','NURUL IMAN BINTI HASSAN','SITI AISYAH BINTI KAMAL'];
 var KELAS=['1 AMANAH','1 BAKTI','2 AMANAH','2 DAMAI','3 CEMERLANG','4 AMANAH','4 BAKTI','5 BAKTI','5 CEMERLANG','5 DAMAI'];

 /* ---- pentadbir (poster Sandaran) ---- */
 if(Q.get('admin')){
  var p=J.mula.pengguna;
  Object.assign(p,{nama:'ZUL HAFIEZY BIN ZULKIFLY',panggilan:'Cikgu Zul',jantina:'L',peranan:'admin',email:'zul.demo@contoh.my',gambar:''});
 }

 /* ---- e-RPH ---- */
 J['erph:mula']={saya:{nama:NAMA,segera:false,semak:false,urus:false},ada:true,dalamKelas:true,kursus:'c1',
  kursusSenarai:[{id:'c1',nama:'RPH 2027 SMK Lajau'}],dikemas:'2027-01-11T08:00',kini:'2027-01-11T08:20',mingguKini:'t2',
  rph:[{id:'t1',tajuk:'M01 RPH Minggu 1',mula:'2027-01-04',akhir:'2027-01-08',tarikhAkhir:'2027-01-03T23:59',k:'H',masaHantar:'2027-01-02T21:10',disemak:true},
   {id:'t2',tajuk:'M02 RPH Minggu 2',mula:'2027-01-11',akhir:'2027-01-15',tarikhAkhir:'2027-01-10T23:59',k:'H',masaHantar:'2027-01-09T20:45',disemak:true},
   {id:'t3',tajuk:'M03 RPH Minggu 3',mula:'2027-01-18',akhir:'2027-01-22',tarikhAkhir:'2027-01-17T23:59',k:'T'}],lain:[]};
 J['erph:pek']={pek:[]};

 /* ---- Pembentukan Karakter ---- */
 var TERAS=[['Penyayang',['Kasih Sayang dan Baik Hati','Kebersihan dan Berdisiplin','Hormat','Berterima Kasih dan Bersyukur']],
  ['Berdaya Tahan',['Harga Diri','Tabah dan Tekal','Berkeyakinan dan Berdikari']],
  ['Berupaya Memimpin',['Ihsan dan Empati','Rasional','Keberanian','Kejujuran dan Integriti']],
  ['Warganegara Aktif',['Taat Setia dan Patriotisme','Kerjasama dan Toleransi','Peka dan Prihatin']]];
 var v=0, teras=TERAS.map(function(x,i){return{id:'t'+(i+1),nama:x[0],nilai:x[1].map(function(n){v++;return{id:'v'+v,nama:n}})}});
 var SKALA=['Belum menunjukkan','Mula menunjukkan','Menunjukkan','Menjadi amalan'];
 var HK={mula:'2027-01-04',hari:[1,2,3,4],masa:'07:00',tamat:'07:15',tingkatan:[1,2,3,4,5],tenggang:3,nilaiMaks:3,tiada:[],disimpan:true};
 var KONFIG={tingkatan:[1,2,3,4,5],skala:SKALA,teras:teras,disimpan:true,masa:'',sesi:[{id:'s1',nama:'Laporan Pertengahan Tahun 2027',buka:'2027-05-03',tutup:'2027-05-21',status:'akan'},{id:'s2',nama:'Laporan Akhir Tahun 2027',buka:'2027-10-04',tutup:'2027-10-29',status:'akan'}]};
 J['karakter:mula']={saya:{nama:NAMA,urus:false},tahun:2027,hari:'2027-01-11',konfig:KONFIG,amaran:[],kelas:[],kelasSaya:[],kemajuan:{s1:{},s2:{}},semuaKelas:KELAS,harian:HK};
 function skorR(){var o={};MURID.forEach(function(m,i){o[m]={v3:i%4===0?4:3,v12:i%3===0?4:3}});return o}
 J['karakter:harian']={harian:{konfig:HK,hariIni:'2027-01-11',sekolah:true,jadual:true,waktu:{n:1,mula:'07:00',tamat:'07:30'},
  tugas:[{t:'2027-01-11',hari:'Isnin',kelas:'4 AMANAH',relief:false,r:null,lewat:false},
   {t:'2027-01-07',hari:'Khamis',kelas:'4 AMANAH',relief:false,lewat:false,r:{status:'ya',nilai:['v3','v12'],aktiviti:'Perbincangan',sebab:'',catatan:'',skor:skorR(),th:[],nota:{},oleh:'Ustazah Aina',masa:'2027-01-07T07:14:00+08:00'}},
   {t:'2027-01-06',hari:'Rabu',kelas:'4 AMANAH',relief:false,lewat:false,r:{status:'ya',nilai:['v6'],aktiviti:'Refleksi',sebab:'',catatan:'',skor:{},th:[],nota:{},oleh:'Ustazah Aina',masa:'2027-01-06T07:12:00+08:00'}}],
  urus:false,skala:SKALA,murid:{'4 AMANAH':MURID},teras:teras,
  sebab:['Perhimpunan','Program sekolah','Guru tidak hadir','Murid tiada di kelas','Lain-lain'],
  aktiviti:['Bacaan','Perbincangan','Main peranan','Refleksi','Aktiviti kumpulan','Lain-lain']}};
 J['karakter:pek']={pek:[]};

 /* ---- Headcount ---- */
 var SK={atas:[['A+',90,0],['A',80,1],['A-',70,2],['B+',65,3],['B',60,4],['C+',55,5],['C',50,6],['D',45,7],['E',40,8],['G',0,9]].map(function(x){return{g:x[0],min:x[1],m:x[2],l:x[0]!=='G'}}),
  rendah:[['A',82,1],['B',66,2],['C',50,3],['D',35,4],['E',20,5],['F',0,6]].map(function(x){return{g:x[0],min:x[1],m:x[2],l:x[0]!=='F'}})};
 var KOL=[{id:'c1',label:'TOV',jenis:'asas',kunci:false},{id:'c2',label:'ETR',jenis:'sasaran',kunci:false},{id:'c3',label:'OTI1',jenis:'keputusan',kunci:false}];
 var TET={tahun:2027,kolum:KOL,skala:SK};
 J['headcount:mula']={saya:{nama:NAMA,urus:false,semua:false},tetapan:TET,asc:{ada:true,nama:NAMA,auto:true,guru:[NAMA]},kelasKK:KELAS,
  subjek:['Bahasa Arab','PJK','Pendidikan Islam'],
  agihan:[{kelas:'4 AMANAH',subjek:'Pendidikan Islam',t:4,bil:12,isi:{c1:12,c2:12,c3:12},sumber:'asc'},
   {kelas:'4 BAKTI',subjek:'Pendidikan Islam',t:4,bil:12,isi:{c1:12,c2:12,c3:8},sumber:'asc'},
   {kelas:'3 CEMERLANG',subjek:'Bahasa Arab',t:3,bil:12,isi:{c1:12,c2:12,c3:0},sumber:'asc'}],amaran:[]};
 var MK=[[62,70,74],[55,65,68],[71,80,83],[48,60,58],[66,75,79],[52,60,63],[78,85,91],[69,78,80],[58,66,72],[74,82,86],[63,70,69],[81,90,92]];
 J['headcount:kelas']=function(b){return{kelas:b.kelas||'4 AMANAH',subjek:b.subjek||'Pendidikan Islam',t:4,skala:'atas',
  murid:MURID.map(function(n,i){return{nama:n,n:{c1:MK[i][0],c2:MK[i][1],c3:MK[i][2]}}}),bolehUbah:true,urus:false,masa:'2027-01-10T20:15'}};
 function bil(L){var o={};L.forEach(function(x){var g=SK.atas.find(function(s){return x>=s.min});o[g.g]=(o[g.g]||0)+1});return o}
 J['headcount:analisis']={tahun:2027,kolum:KOL,skala:SK,kelasT:{'4 AMANAH':4,'4 BAKTI':4},semua:false,bilMurid:{},
  sel:[['4 AMANAH','Pendidikan Islam','c1',bil(MK.map(function(x){return x[0]})),0,0],['4 AMANAH','Pendidikan Islam','c2',bil(MK.map(function(x){return x[1]})),0,0],['4 AMANAH','Pendidikan Islam','c3',bil(MK.map(function(x){return x[2]})),0,2],
   ['4 BAKTI','Pendidikan Islam','c1',bil([60,52,71,45,66,58,74,63]),0,0],['4 BAKTI','Pendidikan Islam','c2',bil([68,60,80,55,75,66,82,70]),0,0],['4 BAKTI','Pendidikan Islam','c3',bil([70,61,84,52,77,64,85,71]),0,2]]};
 J['headcount:pek']={pek:[]};

 /* ---- Takwim ---- */
 J['takwim:mula']={saya:{urus:false},tahun:'2027',tahunList:['2026','2027'],hari:'2027-01-11',hariIni:{minggu:2,tarikh:'2027-01-11'},umum:[],minggu:(function(){var a=[],d=new Date('2027-01-04T00:00:00Z');for(var i=1;i<=9;i++){a.push({minggu:d.toISOString().slice(0,10),no:i});d.setUTCDate(d.getUTCDate()+7)}return a})(),
  item:[{id:'k1',jenis:'penggal',tajuk:'Penggal 1 (bahagian 1)',mula:'2027-01-04',tamat:'2027-03-05',catatan:'M1 hingga M9'},
   {id:'k2',jenis:'cuti_umum',tajuk:'Cuti Tahun Baharu',mula:'2027-01-01',tamat:'2027-01-01',catatan:''},
   {id:'k3',jenis:'acara',tajuk:'Program Tilawah Al-Quran',mula:'2027-01-08',tamat:'2027-01-08',catatan:'Surau SMK Lajau',awam:true},
   {id:'k4',jenis:'acara',tajuk:'Mesyuarat PIBG',mula:'2027-01-14',tamat:'2027-01-14',catatan:'8 malam, Dewan SMK Lajau',awam:true},
   {id:'k5',jenis:'acara',tajuk:'Hari Sukan Tahunan',mula:'2027-01-23',tamat:'2027-01-23',catatan:'Padang SMK Lajau',awam:true},
   {id:'k6',jenis:'cuti_umum',tajuk:'Cuti Hari Wilayah',mula:'2027-02-01',tamat:'2027-02-01',catatan:''},
   {id:'k7',jenis:'cuti_umum',tajuk:'Cuti Tahun Baru Cina',mula:'2027-02-05',tamat:'2027-02-12',catatan:'Termasuk cuti tambahan KPM'}]};

 /* ---- Akaun saya: peranti ---- */
 J.peranti={peranti:[{id:'p1',nama:'iPhone · Safari',ini:true,terakhir:'2027-01-11T08:18:00+08:00'},{id:'p2',nama:'Windows · Chrome',ini:false,terakhir:'2027-01-08T15:40:00+08:00'}]};

 /* ---- Tetapan (pentadbir) ---- */
 J.sandaran={sandaran:{masa:'2027-01-11T02:10:00+08:00',bil:13,gagal:[],
  senarai:[{id:'f1',nama:'Harian 2027-01-11 02:10',jenis:'harian',masa:'2027-01-11T02:10:00+08:00'},{id:'f2',nama:'Harian 2027-01-10 02:08',jenis:'harian',masa:'2027-01-10T02:08:00+08:00'},
   {id:'f3',nama:'Harian 2027-01-09 02:12',jenis:'harian',masa:'2027-01-09T02:12:00+08:00'},{id:'f4',nama:'Manual 2027-01-08 16:30',jenis:'manual',masa:'2027-01-08T16:30:00+08:00'},
   {id:'f5',nama:'Harian 2027-01-08 02:05',jenis:'harian',masa:'2027-01-08T02:05:00+08:00'}],
  sistem:[{kunci:'utama',label:'Pangkalan data utama'},{kunci:'kelas',label:'Kehadiran Kelas'},{kunci:'relief',label:'Jadual Relief'},{kunci:'aktiviti',label:'Aktiviti dan OPR'},{kunci:'karakter',label:'Pembentukan Karakter'}]}};
})();
