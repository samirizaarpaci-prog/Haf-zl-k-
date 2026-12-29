"""Hafızlık ekranının uçtan uca denemesi: python3 test/ekran_test.py [görüntü klasörü]
Telefon boyutunda açar, sahte telefon köprüsü takar, saati ilerleterek bir sayfayı baştan uzun tekrara kadar götürür."""
import datetime, functools, http.server, os, socketserver, sys, threading
from playwright.sync_api import sync_playwright

KOK = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app', 'src', 'main', 'assets')
CIKTI = sys.argv[1] if len(sys.argv) > 1 else '/tmp/hafizlik-ekran'
os.makedirs(CIKTI, exist_ok=True)
KOPRU = """window.__b=[];window.__izin=false;window.HafizlikAndroid={bildirimler(j){window.__b.push(JSON.parse(j))},bildirimIzni(){return window.__izin},
izinIste(){window.__izin=true;setTimeout(()=>window.hafizlikIzin(),10)},kesinVar(){return true},kesinAyar(){},surum(){return '1.5.0'}};"""

class Sessiz(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass

socketserver.TCPServer.allow_reuse_address = True
srv = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Sessiz, directory=KOK))
threading.Thread(target=srv.serve_forever, daemon=True).start()
hatalar, sira = [], [0]
with sync_playwright() as pw:
    t = pw.chromium.launch()
    ctx = t.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=1.5, locale='tr-TR', timezone_id='Europe/Istanbul')
    s = ctx.new_page()
    s.add_init_script(KOPRU)
    s.on('pageerror', lambda e: hatalar.append(str(e)))
    s.on('console', lambda m: hatalar.append(m.text) if m.type == 'error' and 'favicon' not in str(m.location) else None)
    s.clock.install(time=datetime.datetime(2026, 12, 28, 8, 0, tzinfo=datetime.timezone(datetime.timedelta(hours=3))))
    s.goto(f'http://127.0.0.1:{srv.server_address[1]}/index.html')

    def resim(ad):
        s.wait_for_timeout(300); sira[0] += 1
        s.screenshot(path=f'{CIKTI}/{sira[0]:02d}-{ad}.png')
    def ileri(dk): s.clock.fast_forward(dk * 60000)
    def m(q): return s.locator(q).inner_text()
    def durum(): return s.evaluate('JSON.parse(localStorage.getItem("hafizlik604.durum.v1"))')
    def tasma(): assert s.evaluate('document.documentElement.scrollWidth<=innerWidth && document.querySelector("#katman").scrollWidth<=innerWidth'), 'yana taşma'

    assert s.evaluate('getComputedStyle(document.body).backgroundColor') == 'rgb(11, 23, 56)', 'zemin lacivert değil'
    resim('ilk')
    s.click('text=Sayfa seç'); assert s.locator('.izgara button').count() == 21; resim('sayfalar'); tasma()
    s.fill('#git-no', '700'); s.click('#git button'); assert '604' in m('#tost')
    s.fill('#git-no', '12'); s.click('#git button')
    assert s.locator('#katman .satir').count() == 15
    resim('bos-sayfa')
    satir = lambda k: s.locator('#katman .satir').nth(k - 1)
    satir(1).click()
    assert 'e' in satir(1).get_attribute('class').split() and '08:10' in m('#tost')
    assert s.evaluate("getComputedStyle(document.querySelector('.satir.e u')).backgroundColor") != 'rgba(0, 0, 0, 0)'
    s.click('text=Geri al'); assert durum()['sayfalar'] == {}
    for k in range(1, 15): satir(k).click()
    resim('yesil-sayfa'); tasma()
    satir(4).click(); s.click('text=İşareti kaldır'); assert '4' not in durum()['sayfalar']['12']['s']; satir(4).click()
    b = s.evaluate('window.__b.at(-1)'); assert b['acik'] and b['bekleyen'] == 0 and b['olaylar'][0]['baslik'] == 'Tekrar vakti: 14 satır', b
    s.click('[data-e=kapat]'); s.click('.menu [data-d=bugun]'); assert '08:10' in m('.kapak'); resim('bugun-bekliyor')
    ileri(11); assert '14' in m('.kapak'); resim('bugun-soru-var')
    s.click('text=Tekrara başla'); assert '1. satır' in m('.soru-ad'); resim('soru'); tasma()
    s.click('text="Hatırlamadım"'); assert 'Mushaf' in m('#tost') and durum()['sayfalar']['12']['s']['1']['n'] == 0
    s.click('text=Geri al'); assert '1. satır' in m('.soru-ad')
    s.click('text="Hatırlamadım"')
    for _ in range(13): s.click('text="Hatırladım"')
    assert 'Şimdilik' in m('.bitti'); resim('bitti'); s.click('text="Tamam"')
    # son satır: satır soruları anında biter
    s.evaluate("window.hafizlikDeneme('sayfa:12')"); satir(15).click(); assert 'Sayfa tekrarı' in m('#tost') and 'Toplu tekrar' in m('.durum-kart')
    p = durum()['sayfalar']['12']; assert p['toplu']['n'] == 0 and all(x['gelir'] is None for x in p['s'].values()); resim('son-satir')
    assert [o['baslik'] for o in s.evaluate('window.__b.at(-1).olaylar')] == ['Tekrar vakti: 1 sayfa']
    s.click('text=Geri al'); assert durum()['sayfalar']['12']['toplu'] is None; satir(15).click(); s.click('[data-e=kapat]')
    # hepsi tamamlanana, sonra toplu bitene kadar saati ilerlet
    toplu_goruldu = False
    for _ in range(400):
        p = durum()['sayfalar']['12']
        if p['uzun']: break
        if p['toplu'] and not toplu_goruldu:
            toplu_goruldu = True; s.evaluate("window.hafizlikDeneme('sayfa:12')"); resim('toplu-sayfa'); s.click('[data-e=kapat]')
        ileri(10)
        if s.locator('text=Tekrara başla').count():
            s.click('text=Tekrara başla')
            if p['toplu'] and p['toplu']['n'] == 0: assert 'Sayfanın tamamı' in m('.soru-ad'); resim('toplu-soru')
            while s.locator('text="Hatırladım"').count(): s.click('text="Hatırladım"')
            s.click('text="Tamam"')
    p = durum()['sayfalar']['12']; assert toplu_goruldu and p['uzun']['k'] == 0, p
    simdi = s.evaluate('Ezber.gunOf(Date.now())'); assert p['uzun']['gun'] == s.evaluate(f"Ezber.gunEkle('{simdi}',1)")
    ileri(24 * 60); s.click('text=Tekrara başla'); assert 'Uzun tekrar' in m('.soru-ad')
    s.click('text="Hatırladım"'); s.click('text="Tamam"'); assert durum()['sayfalar']['12']['uzun']['k'] == 1
    s.reload(); assert durum()['sayfalar']['12']['uzun']['k'] == 1 and s.locator('#perde').is_hidden()
    # üst üste iki yanlış: sayfa
    ileri(4 * 24 * 60); s.click('text=Tekrara başla')
    s.click('text="Hatırlamadım"'); s.click('text="Tamam"'); ileri(11); s.click('text=Tekrara başla'); s.click('text="Hatırlamadım"')
    assert 'Nerede takıldın' in m('.soru-ad'); s.click('text=Geri al'); assert 'Sayfanın tamamı' in m('.soru-ad'); s.click('text="Hatırlamadım"')
    satir(3).click(); satir(7).click(); satir(9).click(); satir(9).click(); resim('takilinan'); tasma()
    s.click('text=2 satırı tekrara al'); s.click('text="Tamam"'); assert sorted(durum()['sayfalar']['12']['guc']) == ['3', '7']
    s.evaluate("window.hafizlikDeneme('sayfa:12')"); resim('guclenen'); s.click('[data-e=kapat]')
    def hatalar_bitsin(kac, son):
        for i, dk in enumerate((6, 11, 21)):
            ileri(dk); s.click('text=Tekrara başla'); assert f'Hata tekrarı {i + 1}' in m('.soru-ad')
            if i == 0: resim('hata-soru')
            for _ in range(kac): s.click('text="Hatırladım"')
            if i < 2 or son: s.click('text="Tamam"')
    hatalar_bitsin(2, True)
    # hata adresi: aşama korunur
    ileri(11); s.click('text=Tekrara başla'); assert 'Sayfanın tamamı' in m('.soru-ad'); resim('sayfa-soru'); s.click('text="Hatırladım"'); s.click('text="Tamam"')
    assert durum()['sayfalar']['12']['toplu']['n'] == 1; ileri(26); s.click('text=Tekrara başla'); s.click('text=Hata yaptığım'); s.click('text=Vazgeç')
    s.click('text=Hata yaptığım'); satir(5).click(); resim('hata-sec'); tasma(); s.click('text=1 satırı tekrara al'); s.click('text=Geri al'); assert 'Sayfanın tamamı' in m('.soru-ad')
    s.click('text=Hata yaptığım'); satir(5).click(); s.click('text=1 satırı tekrara al'); s.click('text="Tamam"')
    s.evaluate("window.hafizlikDeneme('sayfa:12')"); resim('hata-sayfa'); s.click('[data-e=kapat]')
    hatalar_bitsin(1, False); assert 'Sayfanın tamamı' in m('.soru-ad') and '2. soru' in m('.soru-ad'); s.click('[data-e=kapat]')
    assert 'guc' not in durum()['sayfalar']['12'] and durum()['sayfalar']['12']['zor']
    # dolu örnek
    s.evaluate("window.hafizlikDeneme('ornek')"); resim('ornek-bugun')
    for x in ('sayfalar', 'kutular', 'takvim', 'ayarlar'):
        s.click(f'.menu [data-d={x}]'); resim('ornek-' + x); tasma()
    # kutular ve aynı anda gelen tekrarlar
    s.click('.menu [data-d=kutular]'); assert s.locator('[data-kutu=u1] .ici button').all_inner_texts() == ['3', '4'] and m('[data-kutu=t2] .sayi') == '1'
    s.click('[data-kutu=u1] .ici button'); assert m('.yol .simdi') == '3 gün' and s.locator('.yol .gecti').count() == 3; resim('uzun-sayfa'); s.click('[data-e=kapat]')
    ileri(65); s.click('.menu [data-d=bugun]'); vakti = s.locator('.sira[data-e=basla]'); assert vakti.count() == 3, vakti.all_inner_texts(); resim('ayni-anda'); tasma()
    s.click('.sira[data-e=basla][data-d="11"]'); assert '11. sayfa' in m('.soru-ad') and '1 soru var' in m('.katman-bas'); s.click('text="Hatırladım"')
    assert 'Kalan' in m('.bitti'); s.click('text="Tamam"'); assert vakti.count() == 2
    s.click('.menu [data-d=kutular]'); assert '11' in m('[data-kutu=t3] .ici') and s.locator('.kutu .vakti').count() == 2; resim('kutular-vakti'); tasma()
    s.evaluate('''() => { const p = JSON.stringify(durum.sayfalar[5]); for (let i = 100; i < 140; i++) durum.sayfalar[i] = JSON.parse(p); ciz(); }''')
    assert s.locator('[data-kutu=u2] .ici button').count() == 8; s.click('[data-kutu=u2] .hepsi'); assert s.locator('[data-kutu=u2] .ici button').count() == 42; tasma()
    s.click('.menu [data-d=takvim]'); s.click('.takvim .bugun'); s.click('[aria-label="Sonraki ay"]'); resim('takvim-sonraki'); tasma()
    s.evaluate("window.hafizlikDeneme('sayfa:12')"); resim('ornek-sayfa')
    assert s.evaluate('window.hafizlikGeri()') and s.locator('#katman').is_hidden()
    s.click('.menu [data-d=ayarlar]'); s.fill('[data-ayar=uykuBas]', '00:30'); s.dispatch_event('[data-ayar=uykuBas]', 'change'); assert durum()['ayar']['uykuBas'] == '00:30'
    s.set_viewport_size({'width': 320, 'height': 568}); s.evaluate("window.hafizlikDeneme('soru')"); resim('dar-soru'); tasma()
    t.close()
assert not hatalar, hatalar
print('Ekran denemesi geçti,', sira[0], 'görüntü')
