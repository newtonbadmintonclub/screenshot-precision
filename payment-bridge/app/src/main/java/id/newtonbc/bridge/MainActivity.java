package id.newtonbc.bridge;
import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;
import android.content.Intent;
import android.provider.Settings;
import android.graphics.Color;
import android.view.WindowManager;
import android.widget.*;
import android.text.InputType;
import android.view.View;
import android.os.Handler;
import android.os.Looper;

public final class MainActivity extends Activity {
    private TextView status;
    private final Handler handler=new Handler(Looper.getMainLooper());
    private final Runnable refresh=new Runnable(){public void run(){if(status!=null)status.setText(BridgeStore.status(MainActivity.this));handler.postDelayed(this,1500);}};
    private void button(LinearLayout root,String text,View.OnClickListener action){Button b=new Button(this);b.setText(text);b.setOnClickListener(action);root.addView(b);}
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        getWindow().setFlags(WindowManager.LayoutParams.FLAG_SECURE,WindowManager.LayoutParams.FLAG_SECURE);
        LinearLayout root=new LinearLayout(this);root.setOrientation(LinearLayout.VERTICAL);root.setPadding(28,42,28,28);root.setBackgroundColor(Color.rgb(244,247,250));
        ScrollView scroll=new ScrollView(this);scroll.addView(root);setContentView(scroll);
        TextView h=new TextView(this);h.setText("Newton Payment Bridge");h.setTextSize(24);h.setTextColor(Color.rgb(15,37,68));root.addView(h);
        TextView desc=new TextView(this);desc.setText((BuildConfig.BRIDGE_PRODUCTION?"PRODUCTION PILOT":"STAGING")+" • KHUSUS ADMIN\nHanya membaca format QRIS GoPay Merchant Newton BC. Tidak mengambil OTP, chat, atau kredensial. Semua sinyal wajib diperiksa di riwayat GoPay Merchant.");root.addView(desc);
        status=new TextView(this);status.setPadding(0,24,0,20);root.addView(status);
        button(root,"Pasangkan token Admin",v->{
            EditText input=new EditText(this);input.setSingleLine(true);input.setInputType(InputType.TYPE_CLASS_TEXT|InputType.TYPE_TEXT_VARIATION_PASSWORD|InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);
            new AlertDialog.Builder(this).setTitle(BuildConfig.BRIDGE_PRODUCTION?"Token perangkat (production)":"Token perangkat (staging)").setMessage("Buat token baru pada panel Booking Admin. Jangan kirim token melalui chat.").setView(input).setNegativeButton("Batal",null).setPositiveButton("Simpan",(d,w)->{
                boolean ok=BridgeStore.pair(this,input.getText().toString().trim());input.setText("");Toast.makeText(this,ok?"Token disimpan; memeriksa server":"Token tidak valid",Toast.LENGTH_SHORT).show();BridgeStore.sync(this);
            }).show();
        });
        button(root,"Buka pengaturan akses notifikasi",v->new AlertDialog.Builder(this).setTitle("Izin akses notifikasi").setMessage("Android memberi izin membaca notifikasi secara luas. Bridge membuang semua paket selain GoPay Merchant sebelum membaca isi, dan hanya mengirim nominal, waktu dan hash kejadian. Aktifkan hanya pada HP Admin jika setuju.").setNegativeButton("Batal",null).setPositiveButton("Buka pengaturan",(d,w)->startActivity(new Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS))).show());
        button(root,"Sinkronkan antrean",v->BridgeStore.sync(this));
        button(root,"Hapus token dan antrean lokal",v->new AlertDialog.Builder(this).setMessage("Cabut juga perangkat di dashboard Admin agar token server tidak berlaku.").setNegativeButton("Batal",null).setPositiveButton("Hapus",(d,w)->BridgeStore.unpair(this)).show());
    }
    @Override protected void onResume(){super.onResume();handler.removeCallbacks(refresh);refresh.run();BridgeStore.sync(this);}
    @Override protected void onPause(){super.onPause();handler.removeCallbacks(refresh);}
}
