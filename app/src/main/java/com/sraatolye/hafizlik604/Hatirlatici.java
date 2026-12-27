package com.sraatolye.hafizlik604;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;

import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Tekrar bildirimleri.
 *
 * Sayfa (index.html) her değişiklikte { acik, bekleyen, olaylar: [{ ms, sessiz, baslik, metin }] } gönderir. Olaylar zaman
 * sırasındadır; yazıları, o ana kadar hiçbir soru cevaplanmazsa doğru olan yazıdır. Telefona yalnızca sıradaki olay
 * kurulur, vakti gelince gösterilir ve bir sonraki kurulur. Bekleyen soru kalmayınca bildirim kalkar.
 */
final class Hatirlatici {
    static final String EYLEM = "com.sraatolye.hafizlik604.TEKRAR";
    static final String KANAL = "tekrar_vakti";
    /** Uyku saatinde gelen sorular: ses ve titreşim yok. */
    static final String KANAL_SESSIZ = "tekrar_vakti_sessiz";
    static final String SORU = "soru";
    static final int NO = 1;
    private static final String ETIKET = "HafizlikBildirim";

    private Hatirlatici() {
    }

    static SharedPreferences depo(Context c) {
        return c.getSharedPreferences("bildirim", Context.MODE_PRIVATE);
    }

    static synchronized void kaydet(Context c, String json) {
        try {
            JSONObject z = new JSONObject(json);
            // Sayfa açıkken vakti geçmiş olaylar sayfada görünür; "son" onların yeniden gösterilmesini önler.
            depo(c).edit().putBoolean("acik", z.optBoolean("acik", false))
                    .putString("olaylar", z.optJSONArray("olaylar") == null ? "[]" : z.getJSONArray("olaylar").toString())
                    .putLong("son", System.currentTimeMillis()).apply();
            if (z.optInt("bekleyen", 0) == 0 || !z.optBoolean("acik", false)) bildirimiKaldir(c);
        } catch (JSONException e) {
            Log.w(ETIKET, "Bozuk bildirim listesi geldi", e);
            return;
        }
        planla(c);
    }

    /** Vakti gelmiş ama gösterilmemiş son olayı gösterir (alarm çaldı ya da telefon kapalıydı), sıradakini kurar. */
    static synchronized void isle(Context c) {
        SharedPreferences d = depo(c);
        long simdi = System.currentTimeMillis(), son = d.getLong("son", 0);
        JSONObject goster = null;
        JSONArray l = olaylar(d);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o != null && o.optLong("ms") > son && o.optLong("ms") <= simdi) goster = o;
        }
        d.edit().putLong("son", simdi).apply();
        if (goster != null && d.getBoolean("acik", false)) goster(c, goster.optString("baslik"), goster.optString("metin"), goster.optBoolean("sessiz", false));
        planla(c);
    }

    static synchronized void planla(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        if (am == null) return;
        PendingIntent pi = PendingIntent.getBroadcast(c, 11, new Intent(c, HatirlatmaAlici.class).setAction(EYLEM),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        am.cancel(pi);
        SharedPreferences d = depo(c);
        if (!d.getBoolean("acik", false)) return;
        long son = d.getLong("son", 0);
        JSONArray l = olaylar(d);
        for (int i = 0; i < l.length(); i++) {
            JSONObject o = l.optJSONObject(i);
            if (o == null || o.optLong("ms") <= son) continue;
            long ms = o.optLong("ms");
            try {
                if (kesinVar(c)) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, pi);
                else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, pi); // telefon geciktirebilir
            } catch (SecurityException e) {
                am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, ms, pi);
            }
            return;
        }
    }

    private static JSONArray olaylar(SharedPreferences d) {
        try {
            return new JSONArray(d.getString("olaylar", "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    static boolean kesinVar(Context c) {
        if (Build.VERSION.SDK_INT < 31) return true;
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        return am != null && am.canScheduleExactAlarms();
    }

    private static void goster(Context c, String baslik, String metin, boolean sessiz) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null || !bildirimVar(c)) return;
        kanalKur(c);
        Intent ac = new Intent(c, MainActivity.class).putExtra(SORU, true)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        PendingIntent dokun = PendingIntent.getActivity(c, 21, ac, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            nm.notify(NO, new Notification.Builder(c, sessiz ? KANAL_SESSIZ : KANAL)
                    .setSmallIcon(R.drawable.ic_bildirim).setColor(0xFF24408F)
                    .setContentTitle(baslik).setContentText(metin)
                    .setStyle(new Notification.BigTextStyle().bigText(metin))
                    .setContentIntent(dokun).setAutoCancel(true)
                    .setCategory(Notification.CATEGORY_REMINDER).setShowWhen(true).build());
        } catch (SecurityException e) {
            Log.w(ETIKET, "Bildirim izni yok", e);
        }
    }

    static void bildirimiKaldir(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(NO);
    }

    static void kanalKur(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        NotificationChannel k = new NotificationChannel(KANAL, "Tekrar vakti", NotificationManager.IMPORTANCE_HIGH);
        k.setDescription("Ezberlediğin satırların ve sayfaların tekrar vakti gelince haber verir.");
        nm.createNotificationChannel(k);
        NotificationChannel s = new NotificationChannel(KANAL_SESSIZ, "Uyku saatinde (sessiz)", NotificationManager.IMPORTANCE_LOW);
        s.setDescription("Uyku saatine denk gelen soruları sessizce gösterir.");
        nm.createNotificationChannel(s);
    }

    static boolean bildirimVar(Context c) {
        if (Build.VERSION.SDK_INT >= 33
                && c.checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED) return false;
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        return nm == null || nm.areNotificationsEnabled();
    }
}
