#!/usr/bin/env bash
# Hafızlık'ı emülatörde dener: ekranlar, gerçek alarmla gelen bildirim, bildirimden soruya geçiş, cevapla bildirimin kalkması.
set -u
P=com.sraatolye.hafizlik604
mkdir -p ekran; OZET=ekran/ozet.txt; : > "$OZET"; hata=0
yaz() { echo "$*" | tee -a "$OZET"; }
kontrol() { if [ "$2" -eq 0 ]; then yaz "$1: evet"; else yaz "$1: HAYIR"; hata=1; fi; }
resim() { adb exec-out screencap -p > "ekran/$1.png"; }
ac() { adb shell am start -W -n "$P/.MainActivity" --es deneme "$1" > /dev/null 2>&1; sleep "${2:-3}"; }
bildirimler() { adb shell dumpsys notification --noredact | tr -d '\r' | sed -n '/Notification List/,/^  $/p' | grep -A60 "pkg=$P"; }
APK=$(ls out/Hafizlik-*-deneme.apk | head -1)
adb shell input keyevent KEYCODE_WAKEUP; adb shell wm dismiss-keyguard; adb shell svc power stayon true
adb install -r -g "$APK" >> "$OZET" 2>&1 || { yaz KURULAMADI; exit 1; }
adb shell appops set $P SCHEDULE_EXACT_ALARM allow
adb logcat -c
adb shell am start -W -n "$P/.MainActivity" > /dev/null 2>&1; sleep 12; resim 01-ilk
ac ornek 5; resim 02-bugun
ac sayfa:12; resim 03-sayfa
ac sekme:sayfalar; resim 04-sayfalar
ac sekme:kutular; resim 05-kutular
ac sekme:takvim; resim 05-takvim
ac sekme:ayarlar; resim 06-ayarlar
# Satır 25 saniye sonra sorulacak; uygulama arka plandayken gerçek alarm çalmalı
ac yakin:25 2
adb shell input keyevent KEYCODE_HOME; sleep 2
adb shell dumpsys alarm | tr -d '\r' > ekran/alarm.txt; grep -q "$P.TEKRAR" ekran/alarm.txt; kontrol "Alarm kuruldu" $?
bildirimler | grep -q tekrar_vakti; [ $? -ne 0 ]; kontrol "Vaktinden önce bildirim yok" $?
sleep 32
bildirimler > ekran/bildirim.txt; grep -q "12. sayfa: 3. sat" ekran/bildirim.txt; kontrol "Vaktinde bildirim ve yazısı" $?
adb shell cmd statusbar expand-notifications; sleep 3; resim 07-bildirim
adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1; adb pull /sdcard/u.xml ekran/u.xml > /dev/null 2>&1
YER=$(python3 - <<'PY'
import re
try:
    m = re.search(r'text="Tekrar vakti: 1[^>]*bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"', open('ekran/u.xml').read())
    print((int(m[1]) + int(m[3])) // 2, (int(m[2]) + int(m[4])) // 2)
except Exception: pass
PY
)
if [ -n "$YER" ]; then adb shell input tap $YER; sleep 5; else yaz "Bildirimin yeri bulunamadı"; hata=1; fi
resim 08-soru
adb logcat -d -s HafizlikSayfa:V | grep -q "Soru ekranı: 3. satır"; kontrol "Bildirimden soru açıldı" $?
ac bil 3; resim 09-cevap
bildirimler | grep -q tekrar_vakti; [ $? -ne 0 ]; kontrol "Cevaplayınca bildirim kalktı" $?
adb shell dumpsys alarm | grep -q "$P.TEKRAR"; kontrol "Sıradaki soru kuruldu" $?
# Uyku saatinde: soru yine vaktinde gelir, bildirimi sessizdir
ac gece:20 2; adb shell input keyevent KEYCODE_HOME; sleep 30
bildirimler > ekran/gece.txt; grep -q "tekrar_vakti_sessiz" ekran/gece.txt && grep -q "12. sayfa: 3. sat" ekran/gece.txt; kontrol "Uyku saatinde vaktinde ve sessiz bildirim" $?
adb logcat -d -b crash | grep -A30 "$P" > ekran/cokme.txt; [ ! -s ekran/cokme.txt ]; kontrol "Çökme yok" $?
adb logcat -d -s HafizlikSayfa:V HafizlikBildirim:V > ekran/sayfa-log.txt; ! grep -qE "ERROR:|Uncaught" ekran/sayfa-log.txt; kontrol "Sayfa hatası yok" $?
yaz "Sonuç: $([ $hata -eq 0 ] && echo GEÇTİ || echo BAŞARISIZ)"; exit $hata
