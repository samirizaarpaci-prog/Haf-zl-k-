/* Hafızlık: ezber ve tekrar hesabı (ekrandan bağımsız; test/ezber_test.js dener).

   Bir sayfanın yolu:
   1) Satırlar: ezberlenen satır işaretlenir. 10 dk sonra sorulur, her "Hatırladım"da ara 2,5 katına çıkar
      (10 dk, 25 dk, 63 dk, 156 dk, 391 dk). 5 kez hatırlanınca satır tamamdır.
   2) Toplu: son satır da ezberlenip işaretlendiği anda satır soruları biter; sayfa 10 dk sonra bütün olarak sorulur, aynı aralarla 5 kez sorulur.
   3) Uzun: ertesi gün, sonra Bilgi Odası'nın Uzayan aralıkları (1, 3, 6, 16, 39, 98, 244, 610 gün). Son aradan sonra 610 günde bir.
   Hata adresi: sayfa tekrarında hata yapılan satırlar gösterilir; 5, 10 ve 20 dk sonra sorulur (yanlışta yine 5 dk), sonra ayrıca
   sorulmaz. Bu sırada sayfa tekrarı ertelenir, aşaması korunur; satırlar bitince ertelenen sayfa sorusu gelir.
   Zorlanılan: üst üste 2 kez hatırlanmayan satır güçlendirmeye girer (3 dk ilk kelimeye bakarak, 6 dk bakmadan; yanlışta
   yine 3 dk), ikisi de bilinince 10 dakikalık döngüsü baştan başlar. Üst üste 2 kez hatırlanmayan sayfada takılınan satırlar
   seçilir (5, 10, 20 dk), sonra toplu döngü 10 dakikadan başlar; o sayfanın uzun araları 1, 2, 4, 8, 16 gün olur ve üst üste
   5 kez hatırlanınca normal aralara (39 gün) döner.
   "Hatırlamadım": satırda satırın, toplu ve uzun tekrarda sayfanın toplu döngüsü baştan başlar.
   Soru her saatte kendi vaktinde gelir, uyku saatinde de. Cevaplanmayan soru aşamasını koruyarak bekler; sıradaki ara
   cevap verildiği andan sayılır. Uyku saatinde bildirim sessizdir, kalkışta bekleyenler bir kez daha hatırlatılır.

   Satır { n, gelir, y: üst üste yanlış, g: güçlendirme adımı }. Sayfada y, zor ve guc: { "3": { g, gelir } } olabilir.
   durum.sayfalar[no] = { satir: 15, s: { "1": { n, gelir } }, toplu: null | { n, gelir }, uzun: null | { k, gun } }
   durum.gunluk["YYYY-AA-GG"][no] = { e: ezberlenen satır, s: [hatırlanan, hatırlanmayan], t: [..], u: [..] } */
(function (kok) {
  'use strict';
  const DK = 60000, SAYFA = 604, SATIR = 15, ILK = 10, CARPAN = 2.5, KEZ = 5;
  const UZUN = [1, 3, 6, 16, 39, 98, 244, 610], ZOR_KEZ = 5, GUC = [3, 6], HATA = [5, 10, 20], YANLIS = 2;
  const VARSAYILAN_AYAR = { bildirim: true, uykuBas: '23:00', uykuSon: '07:00', saat: '09:00' };

  /* ── gün ve saat ── */
  const iki = n => String(n).padStart(2, '0');
  const gunYazi = d => d.getFullYear() + '-' + iki(d.getMonth() + 1) + '-' + iki(d.getDate());
  const gunOf = ms => gunYazi(new Date(ms));
  const gunTarih = g => { const p = g.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); };
  function gunEkle(g, n) { const d = gunTarih(g); d.setDate(d.getDate() + n); return gunYazi(d); }
  const gunFark = (a, b) => Math.round((gunTarih(b) - gunTarih(a)) / 86400000);
  function dk(s) { const m = /^(\d{1,2}):(\d{2})$/.exec(String(s == null ? '' : s)); return m && +m[1] < 24 && +m[2] < 60 ? +m[1] * 60 + +m[2] : null; }
  const saatYazi = ms => { const d = new Date(ms); return iki(d.getHours()) + ':' + iki(d.getMinutes()); };
  function gunSaat(g, saat) { const d = gunTarih(g), m = dk(saat); d.setHours(Math.floor(m / 60), m % 60, 0, 0); return d.getTime(); }
  /** ms uyku saatindeyse kalkış anı, değilse ms. */
  function uykudan(ms, ayar) {
    const a = dk(ayar.uykuBas), b = dk(ayar.uykuSon);
    if (a === null || b === null || a === b) return ms;
    const d = new Date(ms), m = d.getHours() * 60 + d.getMinutes();
    if (!(a < b ? m >= a && m < b : m >= a || m < b)) return ms;
    const t = new Date(ms); t.setHours(Math.floor(b / 60), b % 60, 0, 0);
    if (t.getTime() <= ms) t.setDate(t.getDate() + 1);
    return t.getTime();
  }

  /* ── sayfa ve cüz ── */
  const cuz = s => Math.max(1, Math.min(30, Math.floor((s - 2) / 20) + 1));
  const cuzSayfalari = c => { const a = c === 1 ? 1 : (c - 1) * 20 + 2, b = c === 30 ? SAYFA : c * 20 + 1; const l = []; for (let i = a; i <= b; i++) l.push(i); return l; };

  /* ── durum ── */
  const yeni = () => ({ surum: 1, sayfalar: {}, gunluk: {}, ayar: Object.assign({}, VARSAYILAN_AYAR) });
  function temizle(d) {
    const o = yeni(); if (!d || typeof d !== 'object') return o;
    const a = d.ayar || {};
    o.ayar.bildirim = a.bildirim !== false;
    for (const k of ['uykuBas', 'uykuSon', 'saat']) if (dk(a[k]) !== null) o.ayar[k] = a[k];
    const obje = x => x && typeof x === 'object' && !Array.isArray(x);
    if (obje(d.sayfalar)) for (const no of Object.keys(d.sayfalar)) {
      const p = d.sayfalar[no]; if (!(+no >= 1 && +no <= SAYFA) || !obje(p) || !obje(p.s)) continue;
      o.sayfalar[no] = { satir: p.satir >= 1 && p.satir <= SATIR ? p.satir : SATIR, s: p.s, toplu: p.toplu || null, uzun: p.uzun || null };
      if (p.y) o.sayfalar[no].y = p.y; if (p.zor) o.sayfalar[no].zor = true;
      if ((p.toplu || p.uzun) && obje(p.guc) && Object.keys(p.guc).length) o.sayfalar[no].guc = p.guc;
    }
    if (obje(d.gunluk)) o.gunluk = d.gunluk;
    return o;
  }
  const bosSayfa = () => ({ satir: SATIR, s: {}, toplu: null, uzun: null });
  const sayfa = (d, no) => d.sayfalar[no] || bosSayfa();
  /** 'yok' (başlanmadı), 'satir', 'toplu', 'uzun' */
  function asama(p) { return !p ? 'yok' : p.uzun ? 'uzun' : p.toplu ? 'toplu' : 'satir'; }
  const ezberli = p => Object.keys(p.s).length;
  const tamamSatir = p => Object.keys(p.s).filter(k => p.s[k].n >= KEZ).length;
  const ara = n => ILK * Math.pow(CARPAN, n); // dakika
  const sonra = (d, now, n) => now + Math.round(ara(n) * DK);

  /** Uzun tekrarda hatırlanınca sıradaki basamak: { k, gun, zor }. */
  function uzunSonra(k, zor) {
    if (!zor) { k = Math.min(UZUN.length - 1, k + 1); return { k, gun: UZUN[k], zor: false }; }
    if (++k < ZOR_KEZ) return { k, gun: Math.pow(2, k), zor: true };
    const y = UZUN.findIndex(g => g >= Math.pow(2, k)); return { k: y, gun: UZUN[y], zor: false };
  }
  /** Güçlendirme cevabı. true: iki adım da bilindi. */
  function gucCevap(x, ok, now, L) {
    x.g = ok ? x.g + 1 : 0;
    if (x.g >= L.length) return true;
    x.gelir = now + L[x.g] * DK; return false;
  }
  /** Sayfada hata yapılan satırları ayrı tekrara alır; sayfa tekrarı onlar bitene kadar ertelenir.
      bas: sayfa zaten hatırlanmamıştı, satırlar bitince toplu döngü 10 dakikadan başlar. */
  function hataSec(d, no, satirlar, now, bas) {
    const p = d.sayfalar[no]; if (!p || !(p.toplu || p.uzun) || p.guc || !satirlar.length) return false;
    p.guc = {}; for (const k of satirlar) { p.guc[k] = { g: 0, gelir: now + HATA[0] * DK }; if (!bas) yaz(d, now, no, 's', false); }
    if (p.toplu) p.toplu = bas ? { n: 0, gelir: null, bas: true } : { n: p.toplu.n, gelir: null };
    return true;
  }
  const secilebilir = p => !!p.toplu && !p.guc && p.toplu.n === 0 && (p.y || 0) >= YANLIS;

  function yaz(d, now, no, tur, ok) {
    const g = gunOf(now), G = d.gunluk[g] = d.gunluk[g] || {}, x = G[no] = G[no] || {};
    if (tur === 'e') { x.e = Math.max(0, (x.e || 0) + ok); if (!x.e) delete x.e; if (!Object.keys(x).length) delete G[no]; return; }
    x[tur] = x[tur] || [0, 0]; x[tur][ok ? 0 : 1]++;
  }

  /** Ezberlenen satırı işaretler: 10 dakika sonra sorulur. */
  function satirIsaretle(d, no, satir, now) {
    const p = d.sayfalar[no] = d.sayfalar[no] || bosSayfa();
    if (asama(p) !== 'satir' || p.s[satir] || satir < 1 || satir > p.satir) return false;
    p.s[satir] = { n: 0, gelir: sonra(d, now, 0) };
    yaz(d, now, no, 'e', 1);
    topluyaGec(d, p, now);
    return true;
  }
  function satirKaldir(d, no, satir, now) {
    const p = d.sayfalar[no]; if (!p || asama(p) !== 'satir' || !p.s[satir]) return false;
    delete p.s[satir];
    const g = now && d.gunluk[gunOf(now)]; if (g && g[no] && g[no].e) yaz(d, now, no, 'e', -1);
    if (!ezberli(p) && p.satir === SATIR) delete d.sayfalar[no];
    return true;
  }
  /** Sayfadaki satır sayısı (sure başlığı olan ya da kısa sayfalar için). İşaretli satır silinmez. */
  function satirSayisi(d, no, n, now) {
    const p = d.sayfalar[no] = d.sayfalar[no] || bosSayfa();
    if (asama(p) !== 'satir') return false;
    const enAz = Math.max(1, ...Object.keys(p.s).map(Number));
    if (n < enAz || n > SATIR) return false;
    p.satir = n; topluyaGec(d, p, now);
    if (!ezberli(p) && n === SATIR) delete d.sayfalar[no];
    return true;
  }
  /** Eski sürümde bütün satırları işaretlenmiş ama satır aşamasında kalmış sayfaları topluya geçirir. */
  const gecir = (d, now) => Object.values(d.sayfalar).filter(p => topluyaGec(d, p, now)).length;
  function topluyaGec(d, p, now) {
    if (p.toplu || p.uzun || ezberli(p) < p.satir) return false;
    for (const k of Object.keys(p.s)) p.s[k] = { n: KEZ, gelir: null }; // satır soruları biter
    p.toplu = { n: 0, gelir: sonra(d, now, 0) };
    return true;
  }

  /** Cevap. soru: { no, tur: 's'|'t'|'u', satir? }. Sonuç: { olay: 'devam'|'bas'|'satirTamam'|'toplu'|'uzun'|'guc'|'gucDevam'|'gucBitti'|'sayfaDevam'|'zorSayfa', gelir?, gun? } */
  function cevap(d, soru, ok, now) {
    const p = d.sayfalar[soru.no]; if (!p) return null;
    const bugun = gunOf(now);
    yaz(d, now, soru.no, soru.tur, ok);
    if (soru.tur === 's') {
      if (p.guc) { // sayfanın takılınan satırı
        const y = p.guc[soru.satir];
        if (!gucCevap(y, ok, now, HATA)) return { olay: ok ? 'gucDevam' : 'guc', gelir: y.gelir };
        delete p.guc[soru.satir];
        if (Object.keys(p.guc).length) return { olay: 'gucBitti' };
        delete p.guc;
        if (p.toplu && p.toplu.bas) { p.toplu = { n: 0, gelir: sonra(d, now, 0) }; return { olay: 'toplu', gelir: p.toplu.gelir }; }
        if (p.toplu) p.toplu.gelir = now;
        return { olay: 'sayfaDevam' };
      }
      const x = p.s[soru.satir];
      if (ok) delete x.y; else x.y = (x.y || 0) + 1;
      if (x.g !== undefined || x.y >= YANLIS) {
        x.n = 0; if (x.g === undefined) x.g = 0;
        if (!gucCevap(x, ok, now, GUC)) return { olay: ok ? 'gucDevam' : 'guc', gelir: x.gelir };
        delete x.g; x.gelir = sonra(d, now, 0); return { olay: 'gucBitti', gelir: x.gelir };
      }
      if (!ok) { x.n = 0; x.gelir = sonra(d, now, 0); return { olay: 'bas', gelir: x.gelir }; }
      x.n++;
      if (x.n < KEZ) { x.gelir = sonra(d, now, x.n); return { olay: 'devam', gelir: x.gelir }; }
      x.gelir = null;
      return { olay: 'satirTamam' };
    }
    if (!ok) {
      p.uzun = null; p.toplu = { n: 0, gelir: sonra(d, now, 0) }; p.y = (p.y || 0) + 1;
      if (p.y < YANLIS) return { olay: 'bas', gelir: p.toplu.gelir };
      p.zor = true; return { olay: 'zorSayfa', gelir: p.toplu.gelir };
    }
    delete p.y;
    if (soru.tur === 't') {
      p.toplu.n++;
      if (p.toplu.n < KEZ) { p.toplu.gelir = sonra(d, now, p.toplu.n); return { olay: 'devam', gelir: p.toplu.gelir }; }
      p.toplu = null; p.uzun = { k: 0, gun: gunEkle(bugun, UZUN[0]) };
      return { olay: 'uzun', gun: p.uzun.gun };
    }
    const sr = uzunSonra(p.uzun.k, p.zor); if (!sr.zor) delete p.zor;
    p.uzun = { k: sr.k, gun: gunEkle(bugun, sr.gun) };
    return { olay: 'uzun', gun: p.uzun.gun };
  }

  /* ── sorular ── */
  /** Bekleyen bütün kısa sorular: { no, tur, satir?, n, gelir }, zaman sırasıyla. */
  function kisalar(d) {
    const l = [];
    for (const no of Object.keys(d.sayfalar)) {
      const p = d.sayfalar[no];
      if (p.guc) for (const k of Object.keys(p.guc)) l.push({ no: +no, tur: 's', satir: +k, n: 0, g: p.guc[k].g, h: true, gelir: p.guc[k].gelir });
      else if (p.toplu) l.push({ no: +no, tur: 't', n: p.toplu.n, gelir: p.toplu.gelir });
      else if (!p.uzun) for (const k of Object.keys(p.s)) if (p.s[k].n < KEZ) l.push({ no: +no, tur: 's', satir: +k, n: p.s[k].n, g: p.s[k].g, gelir: p.s[k].gelir });
    }
    return l.sort((a, b) => a.gelir - b.gelir || a.no - b.no || a.satir - b.satir);
  }
  function uzunlar(d, gun) {
    return Object.keys(d.sayfalar).filter(no => d.sayfalar[no].uzun && !d.sayfalar[no].guc && d.sayfalar[no].uzun.gun <= gun)
      .map(no => ({ no: +no, tur: 'u', n: d.sayfalar[no].uzun.k, gun: d.sayfalar[no].uzun.gun }));
  }
  /* Yakın sorular birleşir: ara çok kısalmasın diye payı aranın beşte biri, en çok 5 dk (ilk soruda 2 dk). */
  const pay = x => Math.min(5, (x.g === undefined ? ara(x.n) : (x.h ? HATA : GUC)[x.g]) / 5) * DK;
  /** Şimdi sorulacaklar, sayfa ve satır sırasıyla. acik: soru ekranı açıkken yakın sorular da hemen sorulur. */
  function sorular(d, now, acik) {
    const k = kisalar(d), u = uzunlar(d, gunOf(now));
    const vakti = k.some(x => x.gelir <= now) || u.length > 0 || acik;
    const l = vakti ? k.filter(x => x.gelir - pay(x) <= now) : [];
    return l.concat(u).sort((a, b) => a.no - b.no || (a.satir || 0) - (b.satir || 0));
  }
  const siradaki = (d, now) => kisalar(d).find(x => x.gelir > now) || null;

  /* ── bildirimler ── */
  function ozetYazi(l) {
    const by = {}; for (const x of l) (by[x.no] = by[x.no] || []).push(x);
    return Object.keys(by).map(no => {
      const s = by[no].filter(x => x.tur === 's').map(x => x.satir).sort((a, b) => a - b);
      return no + '. sayfa: ' + (s.length ? s.join(', ') + '. satır' : 'sayfanın tamamı');
    }).join(' · ');
  }
  /** Telefona kurulacak bildirimler: [{ ms, sessiz, baslik, metin }]. Aynı anda gelenler birleşir. */
  function olaylar(d, now) {
    const k = kisalar(d), ms = [];
    for (const x of k) if (x.gelir > now && (!ms.length || x.gelir - pay(x) > ms[ms.length - 1])) ms.push(x.gelir);
    // Uykuda gelen ya da uykuda bekleyen soru kalkışta (cevaplanmadıysa) sesli hatırlatılır
    const kalkis = new Set();
    for (const x of k) { const t = Math.max(x.gelir, now), u = uykudan(t, d.ayar); if (u > t) kalkis.add(u); }
    ms.push(...kalkis);
    const b = gunOf(now), saatler = new Set();
    for (let i = 0; i < 30; i++) { const g = gunEkle(b, i), t = gunSaat(g, d.ayar.saat); if (t > now && uzunlar(d, g).length) { ms.push(t); saatler.add(t); } }
    return Array.from(new Set(ms)).sort((a, b2) => a - b2).slice(0, 80).map(t => {
      const l = k.filter(x => x.gelir - pay(x) <= t).concat(uzunlar(d, gunOf(t)));
      const s = l.filter(x => x.tur === 's').length, p = l.length - s;
      return { ms: t, sessiz: !saatler.has(t) && uykudan(t, d.ayar) !== t, baslik: 'Tekrar vakti: ' + [s && s + ' satır', p && p + ' sayfa'].filter(Boolean).join(', '), metin: ozetYazi(l) };
    });
  }

  /* ── takvim ── */
  /** Bir ayın (YYYY-AA) günleri: { gun: { plan: [{ no, tahmin }], yapilan: { no: … } } }.
      Gecikmiş tekrar bugüne yazılır. tahmin: önceki tekrarlar hatırlanırsa geleceği gün. */
  function takvim(d, ay, now) {
    const bugun = gunOf(now), G = {}, al = g => (G[g] = G[g] || { plan: [], yapilan: {} });
    for (const g of Object.keys(d.gunluk)) if (g.startsWith(ay)) al(g).yapilan = d.gunluk[g];
    for (const no of Object.keys(d.sayfalar)) {
      const u = d.sayfalar[no].uzun; if (!u) continue;
      let g = u.gun < bugun ? bugun : u.gun, k = u.k, zor = d.sayfalar[no].zor, tahmin = false;
      while (g.slice(0, 7) <= ay) {
        if (g.startsWith(ay)) al(g).plan.push({ no: +no, k, tahmin });
        const sr = uzunSonra(k, zor); k = sr.k; zor = sr.zor; g = gunEkle(g, sr.gun); tahmin = true;
      }
    }
    return G;
  }

  /** Sayfanın bulunduğu kutu: 'satir', 'hata', 't0'-'t4' (toplu), 'u0'-'u7' (uzun), 'z0'-'z4' (zorlanılan). Başlanmadıysa null. */
  function kutu(p) {
    if (!p || (asama(p) === 'satir' && !ezberli(p))) return null;
    if (p.guc) return 'hata';
    if (p.uzun) return (p.zor && p.uzun.k < ZOR_KEZ ? 'z' : 'u') + p.uzun.k;
    return p.toplu ? 't' + p.toplu.n : 'satir';
  }
  /** { kutu: [sayfa no, …] } */
  function kutular(d) {
    const o = {}; for (const no of Object.keys(d.sayfalar)) { const k = kutu(d.sayfalar[no]); if (k) (o[k] = o[k] || []).push(+no); }
    return o;
  }

  function sayilar(d) {
    const o = { satir: 0, toplu: 0, uzun: 0, ezberSatir: 0 };
    for (const no of Object.keys(d.sayfalar)) { const p = d.sayfalar[no], a = asama(p); if (a !== 'satir' || ezberli(p)) o[a]++; o.ezberSatir += ezberli(p); }
    return o;
  }

  const API = { DK, SAYFA, SATIR, KEZ, UZUN, gunOf, gunYazi, gunTarih, gunEkle, gunFark, dk, saatYazi, gunSaat, uykudan, cuz, cuzSayfalari, yeni, temizle, sayfa, asama,
    ezberli, tamamSatir, ara, satirIsaretle, satirKaldir, satirSayisi, gecir, cevap, hataSec, secilebilir, uzunSonra, kisalar, uzunlar, sorular, siradaki, ozetYazi, kutu, kutular, olaylar, takvim, sayilar };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else kok.Ezber = API;
})(this);
