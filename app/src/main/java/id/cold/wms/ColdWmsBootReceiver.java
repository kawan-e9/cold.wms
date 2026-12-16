package id.cold.wms;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** v4.22: sesudah restart HP, update aplikasi, atau ganti jam/zona
 *  waktu, alarm tik widget 15 menit hilang dari sistem. Receiver ini
 *  menggambar ulang semua varian widget dari data tersimpan dan
 *  menjadwalkan ulang tiknya (ColdWmsWidgetStore.updateAll memanggil
 *  scheduleTick), tanpa perlu membuka aplikasi dulu. Izinnya
 *  RECEIVE_BOOT_COMPLETED; broadcast lain di intent-filter adalah
 *  broadcast sistem yang tidak butuh izin tambahan. */
public class ColdWmsBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (context == null) return;
        try {
            ColdWmsWidgetStore.updateAll(context);
        } catch (Exception ignored) {}
    }
}
