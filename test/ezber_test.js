// Ezber hesabının denemesi: node test/ezber_test.js
process.env.TZ = 'Europe/Istanbul';
const assert = require('assert'), fs = require('fs'), path = require('path');
const E = require('../app/src/main/assets/ezber.js');
const T = (g, s) => E.gunSaat(g, s), M = E.DK;
let n = 0; const dene = (ad, f) => { f(); n++; console.log('✓ ' + ad); };
const kur = () => E.yeni();
function sonaKadar(d, soru, now, ok = 5) { let r; for (let i = 0; i < ok; i++) { const p = d.sayfalar[soru.no]; now = Math.max(now, soru.tur === 's' ? p.s[soru.satir].gelir : p.toplu.gelir); r = E.cevap(d, soru, true, now); } return [now, r]; }

dene('aralar 10, 25, 62,5, 156, 391 dk', () => assert.deepEqual([0, 1, 2, 3, 4].map(i => Math.round(E.ara(i) * 10) / 10), [10, 25, 62.5, 156.3, 390.6]));
dene('satır 10 dk sonra sorulur, 5 hatırlamada 10 sa 44 dk’da biter', () => {
  const d = kur(), t = T('2026-12-28', '08:00');
  assert(E.satirIsaretle(d, 12, 3, t)); assert(!E.satirIsaretle(d, 12, 3, t));
  assert.equal(E.sorular(d, t + 9 * M).length, 0);
  assert.deepEqual(E.sorular(d, t + 10 * M).map(x => [x.no, x.satir]), [[12, 3]]);
  const [son, r] = sonaKadar(d, { no: 12, tur: 's', satir: 3 }, t);
  assert.equal(r.olay, 'satirTamam'); assert.equal(Math.floor((son - t) / M), 644); assert.equal(E.kisalar(d).length, 0);
});
dene('hatırlamadım: satır baştan başlar, diğer satır etkilenmez', () => {
  const d = kur(), t = T('2026-12-28', '08:00'); E.satirIsaretle(d, 5, 1, t); E.satirIsaretle(d, 5, 2, t);
  for (const s of [1, 2]) E.cevap(d, { no: 5, tur: 's', satir: s }, true, t + 10 * M);
  const r = E.cevap(d, { no: 5, tur: 's', satir: 1 }, false, t + 35 * M);
  assert.equal(r.gelir, t + 45 * M); assert.equal(d.sayfalar[5].s[1].n, 0); assert.equal(d.sayfalar[5].s[2].n, 1);
});
dene('uykuya denk gelen soru beklemez; cevaplanmazsa aşamasını korur', () => {
  const d = kur(), t = T('2026-12-28', '22:55'); E.satirIsaretle(d, 1, 1, t);
  assert.equal(d.sayfalar[1].s[1].gelir, t + 10 * M); assert.equal(E.sorular(d, t + 10 * M).length, 1);
  E.cevap(d, { no: 1, tur: 's', satir: 1 }, true, t + 10 * M); // sıradaki 23:30
  const once = JSON.stringify(d.sayfalar), sabah = T('2026-12-29', '08:00');
  assert.equal(E.sorular(d, sabah).length, 1); assert.equal(E.sorular(d, sabah)[0].n, 1); assert.equal(JSON.stringify(d.sayfalar), once);
  assert.equal(E.cevap(d, { no: 1, tur: 's', satir: 1 }, true, sabah).gelir, sabah + 62.5 * M);
});
dene('uykuda bildirim sessiz, cevaplanmazsa kalkışta sesli', () => {
  const d = kur(), t = T('2026-12-28', '22:55'), kalk = T('2026-12-29', '07:00'); E.satirIsaretle(d, 1, 1, t);
  assert.deepEqual(E.olaylar(d, t).map(o => [o.ms, o.sessiz]), [[t + 10 * M, true], [kalk, false]]);
  assert.deepEqual(E.olaylar(d, T('2026-12-29', '02:00')).map(o => [o.ms, o.sessiz]), [[kalk, false]]); // gece açılıp cevaplanmadan kapatıldı
  assert.equal(E.olaylar(d, T('2026-12-29', '10:00')).length, 0);
  const g = kur(); E.satirIsaretle(g, 1, 1, T('2026-12-28', '12:00')); assert.deepEqual(E.olaylar(g, T('2026-12-28', '12:00')).map(o => o.sessiz), [false]);
});
let bitmis, bitisGun;
dene('son satır işaretlenince satır soruları anında biter, toplu başlar; 5 toplu sonrası ertesi gün', () => {
  const d = kur(); d.ayar.uykuSon = d.ayar.uykuBas; const t = T('2026-12-28', '08:00'); let r, son;
  for (let s = 1; s <= 14; s++) E.satirIsaretle(d, 20, s, t);
  E.cevap(d, { no: 20, tur: 's', satir: 1 }, true, t + 10 * M); for (let i = 1; i <= 2; i++) E.cevap(d, { no: 20, tur: 's', satir: 2 }, false, t + i * 10 * M); // 2. satır güçlendirmede
  assert.equal(E.kisalar(d).length, 14); son = t + 30 * M; E.satirIsaretle(d, 20, 15, son);
  assert.deepEqual(E.kisalar(d).map(x => [x.tur, x.gelir]), [['t', son + 10 * M]]); assert.equal(E.tamamSatir(d.sayfalar[20]), 15);
  [son, r] = sonaKadar(d, { no: 20, tur: 't' }, son); assert.equal(r.olay, 'uzun');
  bitisGun = E.gunOf(son); assert.equal(r.gun, E.gunEkle(bitisGun, 1)); bitmis = d;
  assert.equal(E.sorular(d, T(bitisGun, '23:59')).length, 0); assert.equal(E.sorular(d, T(r.gun, '00:01')).length, 1);
});
dene('uzun aralar Bilgi Odası ile aynı: 1, 3, 6, 16, 39, 98, 244, 610, 610', () => {
  const d = JSON.parse(JSON.stringify(bitmis)); let g = bitisGun; const a = [];
  for (let i = 0; i < 9; i++) { const y = d.sayfalar[20].uzun.gun; a.push(E.gunFark(g, y)); g = y; E.cevap(d, { no: 20, tur: 'u' }, true, T(g, '10:00')); }
  assert.deepEqual(a, [1, 3, 6, 16, 39, 98, 244, 610, 610]);
});
dene('toplu ve uzunda hatırlamadım: toplu döngü baştan, satırlar tamam kalır', () => {
  const d = JSON.parse(JSON.stringify(bitmis)), t = T(d.sayfalar[20].uzun.gun, '10:00');
  E.cevap(d, { no: 20, tur: 'u' }, false, t);
  assert.equal(E.asama(d.sayfalar[20]), 'toplu'); assert.deepEqual(d.sayfalar[20].toplu, { n: 0, gelir: t + 10 * M });
  E.cevap(d, { no: 20, tur: 't' }, true, t + 10 * M); E.cevap(d, { no: 20, tur: 't' }, false, t + 35 * M);
  assert.equal(d.sayfalar[20].toplu.n, 0); assert.equal(E.tamamSatir(d.sayfalar[20]), 15);
});
const S = (no, satir) => ({ no, tur: 's', satir }), P = no => ({ no, tur: 't' });
dene('iki yanlış: satır 3 dk, 6 dk güçlenir, sonra 10 dk baştan', () => {
  const d = kur(); let t = T('2026-12-28', '08:00'); E.satirIsaretle(d, 5, 1, t); const x = () => d.sayfalar[5].s[1];
  const c = ok => { t = x().gelir; const r = E.cevap(d, S(5, 1), ok, t); return [r.olay, (x().gelir - t) / M]; };
  assert.deepEqual(c(false), ['bas', 10]); assert.deepEqual(c(true), ['devam', 25]); assert.deepEqual(c(false), ['bas', 10]); // araya doğru girdi
  assert.deepEqual(c(false), ['guc', 3]); assert.deepEqual(c(true), ['gucDevam', 6]); assert.deepEqual(c(false), ['guc', 3]);
  assert.deepEqual(c(true), ['gucDevam', 6]); assert.deepEqual(c(true), ['gucBitti', 10]); assert.equal(x().n, 0);
  assert.deepEqual(c(true), ['devam', 25]); assert.equal(E.sorular(d, t + 25 * M)[0].g, undefined);
});
dene('iki yanlış: sayfada seçilen satırlar güçlenir, aralar 1, 2, 4, 8, 16, sonra 39, 98', () => {
  const d = JSON.parse(JSON.stringify(bitmis)); let t = T(d.sayfalar[20].uzun.gun, '10:00'); const p = () => d.sayfalar[20];
  assert.equal(E.cevap(d, { no: 20, tur: 'u' }, false, t).olay, 'bas'); assert(!E.secilebilir(p()));
  t += 10 * M; assert.equal(E.cevap(d, P(20), false, t).olay, 'zorSayfa'); assert(E.secilebilir(p()));
  assert.equal(E.kisalar(d)[0].gelir, t + 10 * M); // seçmeden geçilirse toplu döngü
  assert(E.hataSec(d, 20, [3, 7], t, true)); assert.deepEqual(E.temizle(JSON.parse(JSON.stringify(d))), d);
  assert.equal(E.olaylar(d, t)[0].metin, '20. sayfa: 3, 7. satır'); assert.equal(E.sorular(d, t + 5 * M).length, 2);
  for (const k of [3, 7]) { E.cevap(d, S(20, k), true, t + 5 * M); E.cevap(d, S(20, k), true, t + 15 * M); }
  t += 26 * M; assert.equal(E.cevap(d, S(20, 3), true, t + 9 * M).olay, 'gucBitti');
  assert.deepEqual(E.cevap(d, S(20, 7), true, t + 9 * M), { olay: 'toplu', gelir: t + 19 * M }); assert(!p().guc);
  const [son] = sonaKadar(d, P(20), t + 19 * M); let g = E.gunOf(son); const a = [], tah = [], gunler = [];
  for (const ay of ['2026-12', '2027-01', '2027-02', '2027-03']) for (const [x, v] of Object.entries(E.takvim(d, ay, son))) if (v.plan.length) tah.push(x);
  for (let i = 0; i < 7; i++) { const y = p().uzun.gun; gunler.push(y); a.push(E.gunFark(g, y)); g = y; E.cevap(d, { no: 20, tur: 'u' }, true, T(g, '10:00')); }
  assert.deepEqual(a, [1, 2, 4, 8, 16, 39, 98]); assert.deepEqual(tah.sort(), gunler.filter(x => x < '2027-04')); assert(!p().zor);
});
dene('hata adresi: 5, 10, 20 dk; sayfa ertelenir, aşaması korunur', () => {
  for (const uzun of [false, true]) {
    const d = JSON.parse(JSON.stringify(bitmis)), p = d.sayfalar[20]; let t = T(p.uzun.gun, '10:00');
    if (uzun) p.uzun.k = 3; else { p.uzun = null; p.toplu = { n: 2, gelir: t }; }
    assert.equal(E.sorular(d, t)[0].tur, uzun ? 'u' : 't'); assert(E.hataSec(d, 20, [4], t)); assert(!E.hataSec(d, 20, [5], t));
    assert.deepEqual(E.temizle(JSON.parse(JSON.stringify(d))), d);
    const c = ok => { const x = E.kisalar(d); assert.equal(x.length, 1); assert.equal(E.sorular(d, x[0].gelir - 2 * M).length, 0); const a = (x[0].gelir - t) / M; t = x[0].gelir; return [a, E.cevap(d, S(20, 4), ok, t).olay]; };
    assert.deepEqual([c(true), c(false), c(true), c(true)], [[5, 'gucDevam'], [10, 'guc'], [5, 'gucDevam'], [10, 'gucDevam']]);
    assert.deepEqual(c(true), [20, 'sayfaDevam']); assert(!p.guc && !p.zor && !p.y);
    const l = E.sorular(d, t); assert.equal(l.length, 1); assert.equal(l[0].n, uzun ? 3 : 2); assert.equal(l[0].tur, uzun ? 'u' : 't');
  }
});
dene('kutular: her sayfa bulunduğu kutuda', () => {
  const d = kur(), t = T('2026-12-28', '08:00'), u = bitmis.sayfalar[20], y = o => Object.assign(JSON.parse(JSON.stringify(u)), o);
  E.satirIsaretle(d, 1, 1, t); d.sayfalar[9] = { satir: 7, s: {}, toplu: null, uzun: null };
  Object.assign(d.sayfalar, { 2: y({ uzun: null, toplu: { n: 3, gelir: t } }), 3: y({ uzun: { k: 4, gun: '2027-01-01' } }), 4: y({ zor: true, uzun: { k: 2, gun: '2027-01-01' } }), 5: y({ uzun: { k: 4, gun: '2027-01-01' } }), 6: y({ uzun: { k: 1, gun: '2026-12-28' } }) });
  E.hataSec(d, 6, [2], t);
  assert.deepEqual(E.kutular(d), { satir: [1], t3: [2], u4: [3, 5], z2: [4], hata: [6] });
});
dene('satır sayısı: işaretli satırın altına inmez, kısa sayfa topluya geçer', () => {
  const d = kur(), t = T('2026-12-28', '08:00'); E.satirIsaretle(d, 1, 7, t);
  assert(!E.satirSayisi(d, 1, 6, t)); assert(E.satirSayisi(d, 1, 7, t)); assert(!E.satirIsaretle(d, 1, 8, t));
  for (let s = 1; s < 7; s++) E.satirIsaretle(d, 1, s, t);
  assert.equal(E.gecir(d, t), 0);
  assert.equal(E.asama(d.sayfalar[1]), 'toplu');
});
dene('eski kayıt: satırları dolu sayfa topluya geçer', () => {
  const d = kur(), t = T('2026-12-28', '08:00'); for (let s = 1; s <= 14; s++) E.satirIsaretle(d, 3, s, t); assert.equal(E.gecir(d, t), 0);
  d.sayfalar[3].s[15] = { n: 2, gelir: t }; assert.equal(E.gecir(d, t), 1); assert.equal(d.sayfalar[3].toplu.gelir, t + 10 * M);
});
dene('yakın sorular birleşir; bildirim yazısı', () => {
  const d = kur(), t = T('2026-12-28', '08:00'); E.satirIsaretle(d, 12, 1, t); E.satirIsaretle(d, 12, 2, t + M); E.satirIsaretle(d, 12, 3, t + 5 * M);
  const o = E.olaylar(d, t + 6 * M); assert.equal(o.length, 2);
  assert.deepEqual(o[0], { ms: t + 10 * M, sessiz: false, baslik: 'Tekrar vakti: 2 satır', metin: '12. sayfa: 1, 2. satır' });
  assert.equal(o[1].baslik, 'Tekrar vakti: 3 satır'); assert.equal(E.sorular(d, t + 10 * M).length, 2); assert.equal(E.sorular(d, t + 9 * M).length, 0);
});
dene('uzun tekrar bildirimi seçilen saatte', () => {
  const o = E.olaylar(bitmis, T(bitisGun, '23:00')); assert.equal(o[0].ms, T(E.gunEkle(bitisGun, 1), '09:00')); assert.equal(o[0].metin, '20. sayfa: sayfanın tamamı');
});
dene('takvim: günü ve tahminler; geciken bugüne', () => {
  const g = bitmis.sayfalar[20].uzun.gun, ay = g.slice(0, 7);
  const G = Object.assign({}, E.takvim(bitmis, '2026-12', T(bitisGun, '23:00')), E.takvim(bitmis, '2027-01', T(bitisGun, '23:00')));
  assert.equal(G[g].plan[0].tahmin, false); assert.equal(G[E.gunEkle(g, 3)].plan[0].tahmin, true); assert(G[bitisGun].yapilan[20]);
  const gec = E.gunEkle(g, 2); assert.equal(E.takvim(bitmis, gec.slice(0, 7), T(gec, '10:00'))[gec].plan[0].no, 20); assert(ay);
});
dene('604 sayfa, 30 cüz', () => { let s = 0; for (let c = 1; c <= 30; c++) for (const p of E.cuzSayfalari(c)) { assert.equal(E.cuz(p), c); s++; } assert.equal(s, 604); assert.equal(E.cuz(22), 2); assert.equal(E.cuz(582), 30); });
dene('bozuk kayıt açılışı bozmaz', () => { assert.deepEqual(E.temizle('x'), E.yeni()); assert.deepEqual(E.temizle({ sayfalar: { 700: {}, 3: 1 }, ayar: { saat: '99:00' } }), E.yeni()); assert.deepEqual(E.temizle(JSON.parse(JSON.stringify(bitmis))), bitmis); });
dene('sürüm adı uygulamada ve README’de aynı', () => {
  const oku = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
  const v = /def surumAdi = '(.*?)'/.exec(oku('app/build.gradle'))[1];
  assert(oku('app/src/main/assets/index.html').includes("YENILIKLER = [\n  ['" + v + "'")); assert(oku('README.md').includes('- **' + v + '**'));
});
console.log(n + ' deneme geçti');
