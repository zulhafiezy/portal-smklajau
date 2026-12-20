/* Portal SMK Lajau: kiraan pelawat. Setiap pelayar dikira sekali sehari (laman awam atau Ruang Guru, yang mana dibuka dahulu),
 * dan sekali bagi setiap laman untuk pecahan dalam Tetapan. Hanya bilangan dihantar: tiada nama, e-mel atau lokasi. */
(function () {
  var API_URL = 'https://script.google.com/macros/s/AKfycbz_1erbZ-vhHd-hEvW8MQu3N5nVNIBMeRB9vxigfldBwcsG6qwuH8htXYroOYfwIJv9/exec';
  function hari() {
    try { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kuala_Lumpur', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
    catch (e) { return new Date(Date.now() + 8 * 3600e3).toISOString().slice(0, 10); }
  }
  function baca(h) { var o = {}; try { o = JSON.parse(localStorage.getItem('smk_lawat') || '{}') || {}; } catch (e) {} return o.t === h ? o : { t: h }; }
  window.lawatPortal = function (dari, siap) {
    var h = hari(), o = baca(h), k = dari === 'guru' ? 'g' : 'a';
    if (o[k]) return;
    fetch(API_URL, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ tindakan: 'lawat', dari: dari === 'guru' ? 'guru' : 'awam', baru: !o.a && !o.g }) })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (!j || !j.ok) return;
        if (j.dikira) { var b = baca(h); b[k] = 1; try { localStorage.setItem('smk_lawat', JSON.stringify(b)); } catch (e) {} }
        if (siap && j.pelawat) siap(j.pelawat);
      }).catch(function () {});
  };
})();
