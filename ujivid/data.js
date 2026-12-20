/* Data rekaan untuk video (nama dan rekod bukan sebenar) */
(function(){
 var SAYA={nama:'NUR AINA ARIFFAH BINTI ZULKIFLY',email:'aina.demo@contoh.my',peranan:'guru',jantina:'P',panggilan:'Ustazah Aina',warna:'',tur:'siap',turModul:[],icAda:true,suapan:true,jawatan:'Guru Akademik Biasa',status:'aktif'};
 var HADIR={hariIni:{tarikh:'2027-01-11',masuk:'7:12 pg',keluar:'',lewat:false},sejarah:[
  {tarikh:'2027-01-11',masuk:'7:12 pg',keluar:'',lewat:false},{tarikh:'2027-01-08',masuk:'7:05 pg',keluar:'2:40 ptg'},{tarikh:'2027-01-07',masuk:'7:21 pg',keluar:'2:45 ptg',lewat:true},{tarikh:'2027-01-06',masuk:'7:02 pg',keluar:'3:15 ptg'},{tarikh:'2027-01-05',masuk:'6:58 pg',keluar:'2:50 ptg'}],tetapan:{}};
 function slot(w,m,t,s,k){return{w:String(w),m:m,t:t,s:s,k:k}}
 var MINGGU=[
  [slot(2,480,515,'Sains','4 Amanah'),slot(3,515,550,'Sains','4 Amanah'),slot(6,625,660,'Matematik','3 Cemerlang'),slot(8,695,730,'Sains','2 Damai')],
  [slot(1,450,480,'Matematik','3 Cemerlang'),slot(5,590,625,'Sains','4 Amanah')],
  [slot(2,480,515,'Sains','2 Damai'),slot(4,555,590,'Matematik','3 Cemerlang')],
  [slot(1,450,480,'Sains','4 Amanah'),slot(6,625,660,'Sains','2 Damai')],
  [slot(3,515,550,'Matematik','3 Cemerlang')]];
 window.__JAWAB={
  mula:{pengguna:SAYA,hadir:HADIR},
  saya:{pengguna:SAYA},
  kehadiranSaya:HADIR,
  utama:{bahagian:{
   hari:{ok:true,ada:true,nama:'NUR AINA ARIFFAH BINTI ZULKIFLY',minggu:MINGGU,
    relief:[{tarikh:'2027-01-11',items:[{waktu:'4',masa:'9:15',subjek:'Sejarah',kelas:'5 Bakti'}]}],
    takwim:{hariIni:{tarikh:'2027-01-11',minggu:2,acara:['Mesyuarat PIBG, Khamis 8 malam']},cuti:{}}},
   dalam:{ok:true,dalam:14,hariIni:41},
   suapan:{ok:true,item:[
    {nama:'Cikgu Zul',jantina:'L',teks:'menghantar OPR Kem Kecemerlangan Matematik',masa:'2027-01-11 08:05'},
    {nama:'Sir Fiziey',jantina:'L',teks:'mengisi laporan Pembentukan Karakter 5 Bakti',masa:'2027-01-11 07:48'},
    {nama:'Cikgu Farah',jantina:'P',teks:'menyemak buku latihan 2 Damai',masa:'2027-01-11 07:31'},
    {nama:'Ustazah Aina',saya:true,jantina:'P',teks:'clock in',masa:'2027-01-11 07:12'}]},
   rph:{ok:true,ada:true,dalamKelas:true,minggu:{tajuk:'M02 RPH Sains',k:'H',disemak:true},tertunggak:0},
   ak:{ok:true,peringatan:[{jenis:'hampir',teks:'Program Membaca Bersama: hantar OPR dalam 2 hari',id:'a1'},{jenis:'hrmis',teks:'Isi Kem Kecemerlangan Matematik dalam HRMIS',id:'a2',sudah:true,tangguh:true}]},
   kr:{ok:true,peringatan:[{jenis:'harian',teks:'Laporan pagi ini untuk 4 Amanah belum diisi'}]},
   kc:{ok:true,peringatan:[]},kt:{ok:true,peringatan:[]},pp:{ok:true,peringatan:[]},tk:{ok:true,peringatan:[]},mb:{ok:true,peringatan:[]}
  }},
  'prestasi:saya':{butiran:{jumlah:{hadir:{hari:20,cuti:0,masuk:20,lewat:1},kk:{rekod:58,waktu:60},erph:{H:4,L:0,B:0},opr:{siap:3,jumlah:3}}}},
  detak:{dalam:{dalam:14,hariIni:41}},
  senaraiGuru:{guru:[]},
  turModul:{turModul:[]}
 };
})();
