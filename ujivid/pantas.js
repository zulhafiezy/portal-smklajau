/*
 * Portal SMK Lajau: buka halaman serta-merta dengan data terakhir.
 * Data pembukaan setiap halaman ('mula') disimpan dalam pelayar ini. Pada lawatan seterusnya halaman dipaparkan
 * terus daripada simpanan itu, kemudian data terkini diambil di latar dan halaman dikemas kini jika ada perubahan.
 * Simpanan ini dipadam apabila pengguna log keluar atau log masuk semula (Ruang Guru memadam kunci rg_c_*),
 * dan diabaikan selepas 7 hari. Tiada No. IC disimpan: halaman Pangkalan data dan Prestasi Guru tidak menggunakannya.
 */
var Pantas = (() => {
  const UMUR = 7 * 864e5;
  const cincang = s => { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h.toString(36); };
  const awalan = hal => 'rg_c_p_' + hal + '_';
  const kunci = hal => awalan(hal) + cincang(localStorage.getItem('rg_token') || '');
  function baca(hal) {
    try {
      const v = JSON.parse(localStorage.getItem(kunci(hal)) || 'null');
      return v && Date.now() - v.t < UMUR ? v.d : null;
    } catch (e) { return null; }
  }
  function simpan(hal, d) {
    const k = kunci(hal);
    try {
      // satu simpanan bagi setiap halaman: buang simpanan akaun lain dalam pelayar ini
      Object.keys(localStorage).forEach(x => { if (x.startsWith(awalan(hal)) && x !== k) localStorage.removeItem(x); });
      localStorage.setItem(k, JSON.stringify({ t: Date.now(), d }));
    } catch (e) { try { localStorage.removeItem(k); } catch (x) {} }
  }
  let jalur = null;
  function tanda(on) {
    if (on && !jalur) {
      jalur = document.createElement('div');
      jalur.className = 'pantas-jalur';
      jalur.setAttribute('role', 'status');
      jalur.innerHTML = '<span></span>Mengemas kini...';
      jalur.style.cssText = 'position:fixed;left:50%;bottom:16px;transform:translateX(-50%);z-index:60;background:var(--kad,#fff);color:var(--lemah,#5b6385);border:1px solid var(--garis,#dfe3f0);border-radius:99px;padding:6px 14px;font-size:12px;font-weight:600;box-shadow:0 4px 14px rgba(0,0,0,.08)';
      document.body.appendChild(jalur);
    } else if (!on && jalur) { jalur.remove(); jalur = null; }
  }
  /**
   * Data pembukaan halaman. ambil() memanggil pelayan; segar(j) dipanggil jika data terkini berbeza daripada
   * data yang sudah dipaparkan. Kali pertama (tiada simpanan) terus menunggu pelayan seperti biasa.
   */
  async function mula(hal, ambil, segar) {
    const lama = baca(hal);
    if (!lama) { const j = await ambil(); simpan(hal, j); return j; }
    tanda(true);
    ambil().then(j => {
      tanda(false); simpan(hal, j);
      if (JSON.stringify(j) !== JSON.stringify(lama)) { try { segar(j); } catch (e) { console.error(e); } }
    }).catch(() => tanda(false));
    return lama;
  }
  /** Simpan data pembukaan terkini selepas pengguna menyimpan perubahan (supaya lawatan seterusnya tepat). */
  function kemas(hal, d) { if (d) simpan(hal, d); }
  /** True jika pengguna sedang menaip atau ada perubahan belum disimpan: jangan lukis semula halaman. */
  function sibuk(adaUbah) {
    const a = document.activeElement;
    if (a && /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && a.type !== 'button') return true;
    if (document.querySelector('dialog[open], .lapis, .modal.on')) return true;
    try { return typeof adaUbah === 'function' && !!adaUbah(); } catch (e) { return false; }
  }
  return { mula, kemas, sibuk, baca };
})();
