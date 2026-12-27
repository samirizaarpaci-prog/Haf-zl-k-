package com.sraatolye.hafizlik604;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Log;
import android.view.View;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ConsoleMessage;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedDispatcher;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/**
 * Hafızlık uygulamasının Android kabuğu.
 * Uygulamanın kendisi app/src/main/assets/index.html sayfasıdır; bu sınıf onu tam ekran açar, geri tuşunu sayfaya iletir
 * ve sayfanın istediği telefon işlerini yapar: tekrar bildirimlerini kurmak (Hatirlatici) ve izinleri sormak.
 * Sayfa https://appassets.androidplatform.net/ adresinden, telefonun içindeki dosyalardan sunulur; internete çıkılmaz.
 */
public class MainActivity extends Activity {
    private static final String KOK_ALAN = "appassets.androidplatform.net";
    private static final String SAYFA = "https://" + KOK_ALAN + "/index.html";
    private static final String BILDIRIM_IZNI = "android.permission.POST_NOTIFICATIONS";
    private static final int IZIN_KODU = 41;
    /** Sayfanın lacivert zemini. */
    private static final int ZEMIN = 0xFF0B1738;

    private FrameLayout kok;
    private WebView web;
    private boolean sayfaHazir = false;
    private String bekleyenDeneme = null;
    private boolean soruAc = false;

    static SharedPreferences tercihler(Context c) {
        return c.getSharedPreferences("hafizlik", Context.MODE_PRIVATE);
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        int zemin = ZEMIN;
        kok = new FrameLayout(this);
        kok.setBackgroundColor(zemin);
        web = new WebView(this);
        web.setBackgroundColor(zemin);
        kok.addView(web, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        setContentView(kok);
        getWindow().getDecorView().setBackgroundColor(zemin);

        cubuklariAyarla(kok);
        cubukRenkleri();
        sayfayiAyarla();
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::geri);
        }
        Hatirlatici.kanalKur(this);
        Hatirlatici.planla(this);
        denemeKomutu(getIntent());
        soruAc = savedInstanceState == null && bildirimden(getIntent());
        web.loadUrl(SAYFA);
    }

    /** Ekran kenardan kenara çizilir; içerik durum çubuğu, gezinme çubuğu ve klavye kadar içeride durur. */
    @SuppressWarnings("deprecation")
    private void cubuklariAyarla(View kokGorunum) {
        Window w = getWindow();
        w.setStatusBarColor(Color.TRANSPARENT);
        w.setNavigationBarColor(Color.TRANSPARENT);
        if (Build.VERSION.SDK_INT >= 29) {
            w.setStatusBarContrastEnforced(false);
            w.setNavigationBarContrastEnforced(false);
        }
        if (Build.VERSION.SDK_INT >= 30) {
            w.setDecorFitsSystemWindows(false);
        }
        kokGorunum.setOnApplyWindowInsetsListener((v, insets) -> {
            int sol, ust, sag, alt;
            if (Build.VERSION.SDK_INT >= 30) {
                Insets s = insets.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
                Insets k = insets.getInsets(WindowInsets.Type.ime());
                sol = s.left;
                ust = s.top;
                sag = s.right;
                alt = Math.max(s.bottom, k.bottom);
            } else {
                sol = insets.getSystemWindowInsetLeft();
                ust = insets.getSystemWindowInsetTop();
                sag = insets.getSystemWindowInsetRight();
                alt = insets.getSystemWindowInsetBottom();
            }
            v.setPadding(sol, ust, sag, alt);
            return insets;
        });
    }

    /** Zemin koyu: sistem çubuklarındaki simgeler hep açık renk. */
    @SuppressWarnings("deprecation")
    private void cubukRenkleri() {
        Window w = getWindow();
        if (Build.VERSION.SDK_INT >= 30) {
            WindowInsetsController c = w.getInsetsController();
            int acik = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            if (c != null) c.setSystemBarsAppearance(0, acik);
        } else {
            w.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
        }
    }

    private void sayfayiAyarla() {
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true); // ezber kayıtları bu depoda (localStorage) tutulur
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        s.setTextZoom(Math.min(s.getTextZoom(), 125));
        s.setAllowFileAccess(false);
        s.setUserAgentString(s.getUserAgentString() + " HafizlikApp");
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.setVerticalScrollBarEnabled(false);
        web.addJavascriptInterface(new Kopru(), "HafizlikAndroid");
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onConsoleMessage(ConsoleMessage m) {
                Log.i("HafizlikSayfa", m.messageLevel() + ": " + m.message() + " (" + m.lineNumber() + ")");
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest istek) {
                Uri u = istek.getUrl();
                if (KOK_ALAN.equals(u.getHost())) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, u)); // dış bağlantılar (kaynak) tarayıcıda açılır
                } catch (Exception e) {
                    // açacak uygulama yoksa bir şey yapma
                }
                return true;
            }

            /** Sayfanın dosyaları telefonun içinden gelir. */
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest istek) {
                Uri u = istek.getUrl();
                if (!KOK_ALAN.equals(u.getHost())) return bulunamadi();
                return dosyaVer(u.getPath());
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                sayfaHazir = true;
                bekleyenDenemeyiGonder();
                sorulariAc();
            }
        });
    }

    /** Geri tuşu: açık pencereyi ya da kurulumu kapatır ; yoksa uygulamayı arka plana alır. */
    private void geri() {
        if (web == null) {
            moveTaskToBack(true);
            return;
        }
        web.evaluateJavascript("(window.hafizlikGeri && window.hafizlikGeri()) ? 1 : 0", sonuc -> {
            if (!"1".equals(sonuc)) moveTaskToBack(true);
        });
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        geri(); // Android 12 ve öncesi
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        denemeKomutu(intent);
        if (bildirimden(intent)) soruAc = true;
        sorulariAc();
    }

    /** Yalnızca deneme (debug) paketinde: emülatör denemesi sayfayı örnek kayıtla doldurur, ekran değiştirir. */
    private void denemeKomutu(Intent i) {
        if (!BuildConfig.DEBUG || i == null) return;
        String k = i.getStringExtra("deneme");
        if (k == null) return;
        i.removeExtra("deneme");
        bekleyenDeneme = k;
        bekleyenDenemeyiGonder();
    }

    private static boolean bildirimden(Intent i) {
        return i != null && i.getBooleanExtra(Hatirlatici.SORU, false)
                && (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0;
    }

    /** Bildirime dokunulduysa bekleyen sorular açılır. */
    private void sorulariAc() {
        if (web == null || !sayfaHazir || !soruAc) return;
        soruAc = false;
        web.evaluateJavascript("window.hafizlikSoru && window.hafizlikSoru()", null);
    }

    private void bekleyenDenemeyiGonder() {
        if (web == null || !sayfaHazir || bekleyenDeneme == null) return;
        String k = bekleyenDeneme;
        bekleyenDeneme = null;
        web.evaluateJavascript("window.hafizlikDeneme && window.hafizlikDeneme(" + JSONObject.quote(k) + ")", null);
    }

    @Override
    protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            if (sayfaHazir) web.evaluateJavascript("window.hafizlikOnPlan && window.hafizlikOnPlan()", null);
        }
    }

    @Override
    protected void onDestroy() {
        if (web != null) {
            web.removeJavascriptInterface("HafizlikAndroid");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }

    // ───────────── İzin ─────────────

    /** İzin penceresini açar; daha önce kesin "hayır" denmişse telefonun bildirim ayarlarını açar. */
    private void izinIste() {
        if (Hatirlatici.bildirimVar(this)) {
            izinSonucu();
            return;
        }
        SharedPreferences t = tercihler(this);
        boolean soruldu = t.getBoolean("izinSoruldu", false);
        if (Build.VERSION.SDK_INT >= 33
                && checkSelfPermission(BILDIRIM_IZNI) != PackageManager.PERMISSION_GRANTED
                && (!soruldu || shouldShowRequestPermissionRationale(BILDIRIM_IZNI))) {
            t.edit().putBoolean("izinSoruldu", true).apply();
            requestPermissions(new String[]{BILDIRIM_IZNI}, IZIN_KODU);
        } else {
            bildirimAyarlariniAc();
        }
    }

    @Override
    public void onRequestPermissionsResult(int kod, String[] izinler, int[] sonuclar) {
        super.onRequestPermissionsResult(kod, izinler, sonuclar);
        if (kod == IZIN_KODU) izinSonucu();
    }

    private void izinSonucu() {
        boolean verildi = Hatirlatici.bildirimVar(this);
        if (verildi) Hatirlatici.planla(this);
        if (web != null) web.evaluateJavascript("window.hafizlikIzin && window.hafizlikIzin(" + verildi + ")", null);
    }

    private void bildirimAyarlariniAc() {
        try {
            startActivity(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS)
                    .putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Exception e2) {
                // ayar ekranı açılamadı
            }
        }
    }

    /** "Alarmlar ve hatırlatıcılar" izni (Android 12 ve sonrası): hatırlatma tam vaktinde gelsin. */
    private void kesinAyariniAc() {
        if (Build.VERSION.SDK_INT < 31) return;
        try {
            startActivity(new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:" + getPackageName())));
        } catch (Exception e) {
            try {
                startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getPackageName())));
            } catch (Exception e2) {
                // ayar ekranı açılamadı
            }
        }
    }

    // ───────────── Sayfanın dosyaları ─────────────

    /** https://appassets.androidplatform.net/yol isteğini telefonun içindeki assets/yol dosyasıyla karşılar. */
    private WebResourceResponse dosyaVer(String yol) {
        if (yol == null || yol.isEmpty() || "/".equals(yol)) yol = "/index.html";
        if (yol.contains("..")) return bulunamadi();
        try {
            InputStream in = getAssets().open(yol.substring(1));
            Map<String, String> basliklar = new HashMap<>();
            basliklar.put("Cache-Control", "no-cache");
            return new WebResourceResponse(dosyaTuru(yol), "utf-8", 200, "OK", basliklar, in);
        } catch (IOException e) {
            return bulunamadi();
        }
    }

    private static WebResourceResponse bulunamadi() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(),
                new ByteArrayInputStream(new byte[0]));
    }

    private static String dosyaTuru(String yol) {
        String k = yol.toLowerCase(Locale.ROOT);
        if (k.endsWith(".html")) return "text/html";
        if (k.endsWith(".js")) return "text/javascript";
        if (k.endsWith(".css")) return "text/css";
        if (k.endsWith(".svg")) return "image/svg+xml";
        if (k.endsWith(".png")) return "image/png";
        if (k.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    // ───────────── Sürüm ─────────────

    @SuppressWarnings("deprecation")
    private String surumAdi() {
        try {
            PackageInfo p = getPackageManager().getPackageInfo(getPackageName(), 0);
            return p.versionName == null ? "" : p.versionName;
        } catch (Exception e) {
            return "";
        }
    }

    /** Sayfanın çağırdığı köprü (sayfada window.HafizlikAndroid). Bu metotlar ayrı bir iş parçacığında çalışır. */
    private class Kopru {
        /** { acik, bekleyen, olaylar: [{ ms, baslik, metin }] } */
        @JavascriptInterface
        public void bildirimler(String json) {
            Hatirlatici.kaydet(getApplicationContext(), json);
        }

        @JavascriptInterface
        public boolean bildirimIzni() {
            return Hatirlatici.bildirimVar(getApplicationContext());
        }

        @JavascriptInterface
        public void izinIste() {
            runOnUiThread(MainActivity.this::izinIste);
        }

        /** "Alarmlar ve hatırlatıcılar" izni: sorular tam vaktinde gelir mi. */
        @JavascriptInterface
        public boolean kesinVar() {
            return Hatirlatici.kesinVar(getApplicationContext());
        }

        @JavascriptInterface
        public void kesinAyar() {
            runOnUiThread(MainActivity.this::kesinAyariniAc);
        }

        @JavascriptInterface
        public String surum() {
            return surumAdi();
        }
    }
}
