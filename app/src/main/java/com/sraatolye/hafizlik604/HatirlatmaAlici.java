package com.sraatolye.hafizlik604;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Tekrar vakti gelince, telefon açılınca, uygulama güncellenince ya da saat değişince çalışır. */
public class HatirlatmaAlici extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        Hatirlatici.isle(c);
    }
}
