# Hafızlık

604 sayfalık Diyanet mushafında satır satır ezber ve aralıklı tekrar. SRA Atölye'nin Android uygulaması.
(Eski Hafızlık uygulamasından ayrıdır: paket adı `com.sraatolye.hafizlik604`.)

1. **Satırlar:** Sayfa seçilir, 15 satır olarak görünür. Ezberlenen satıra dokununca yeşille dolar ve 10 dakika sonra sorulur.
   Her "Hatırladım"da ara 2,5 katına çıkar (10 dk, 25 dk, 63 dk, 156 dk, 391 dk). 5 kez hatırlanınca satır tamamlanır.
2. **Toplu tekrar:** Son satır da işaretlendiği anda satır soruları biter; sayfa 10 dakika sonra bütün olarak sorulmaya başlar,
   aynı aralarla 5 kez.
3. **Uzun tekrar:** Ertesi gün, sonra Bilgi Odası'nın Uzayan aralıkları: 1, 3, 6, 16, 39, 98, 244, 610 gün (sonra 610 günde bir).

- **Hatırlamadım:** satırda o satırın, toplu ve uzun tekrarda sayfanın toplu döngüsü baştan başlar.
- **Hata adresi:** sayfa tekrarında hata yapılan satırlar gösterilir; 5, 10, 20 dk sonra sorulur (yanlışta yine 5 dk), sonra ayrıca
  sorulmaz. Sayfa tekrarı bu sırada ertelenir, aşaması korunur.
- **Üst üste iki yanlış:** satır güçlendirmeye girer (3 dk ilk kelimeye bakarak, 6 dk bakmadan), sonra normal döngüsü başlar.
  Sayfada takılınan satırlar seçilir (5, 10, 20 dk), sonra toplu döngü başlar; uzun araları 1, 2, 4, 8, 16 gün olur ve üst üste
  5 kez hatırlanınca normale (39 gün) döner.
- **Uyku saati** (varsayılan 23.00-07.00): sorular bu saatlerde de kendi vaktinde gelir, bildirimi sessizdir.
  Cevaplanmayan kısa sorular kalkışta sesli hatırlatılır.
- **Cevaplanmayan soru** aşamasını koruyarak bekler; sıradaki ara cevap verildiği andan sayılır.
- **Satır sayısı:** kısa ya da sure başlığı olan sayfalarda azaltılabilir.
- **Kutular:** her sayfanın bulunduğu aşama (satırlar, hatalı satır, toplu 1-5, uzun 1-610 gün, zorlanılan) kutu kutu görünür.
- **Bugün:** vakti gelen bütün sayfalar birlikte listelenir; hepsi sırayla ya da tek tek tekrar edilir.
- **Takvim:** çalışılan, tekrar edilecek ve (hatırlanırsa) gelecek sayfalar gün gün.
- **Bildirimler:** yakın sorular tek bildirimde toplanır; dokununca sorular açılır.
- Kayıtlar yalnızca telefonda durur. Uygulamanın internet izni yoktur.

## Dosyalar ve denemeler

- `app/src/main/assets/ezber.js`: ezber hesabı. `node test/ezber_test.js`
- `app/src/main/assets/index.html`: ekranlar. `python3 test/ekran_test.py`
- `Hatirlatici.java`: bildirimler. `test/emulator.sh` (GitHub'daki emülatörde gerçek alarmla denenir)
- `main` dalına her yüklemede GitHub derler, imzayı doğrular, emülatörde dener ve **Releases** sayfasına koyar.
- Sürüm adı `app/build.gradle` (`surumAdi`), `index.html` (`YENILIKLER`) ve aşağıda birlikte artırılır.

## Yenilikler

- **1.5.0**: Kutular sekmesi; Bugün'de vakti gelen bütün sayfalar birlikte.
- **1.4.0**: Sayfa tekrarında hata adresi: hatalı satırlar 5, 10, 20 dakika sonra sorulur, sayfa tekrarı ertelenir.
- **1.3.0**: Son satır ezberlendiği anda satır soruları biter, sayfa tekrarı başlar.
- **1.2.0**: Üst üste iki kez hatırlanmayan satır ve sayfa için güçlendirme düzeni.
- **1.1.0**: Uykuya denk gelen soru beklemez, vaktinde sessiz bildirimle gelir; cevaplanmazsa aşamasını koruyarak bekler ve kalkışta hatırlatılır.
- **1.0.0**: İlk sürüm: satır satır ezber, toplu tekrar, Bilgi Odası aralıklarıyla uzun tekrar, takvim, bildirimler, uyku saati.
