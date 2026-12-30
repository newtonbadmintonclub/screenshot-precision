package id.newtonbc.bridge;
import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import java.net.URL;
import javax.net.ssl.HttpsURLConnection;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.concurrent.Executors;
import java.util.concurrent.ExecutorService;
import org.json.JSONArray;
import org.json.JSONObject;

final class BridgeStore {
    private static final String KEY="newton-bridge-token-v1";
    private static final String ENDPOINT=BuildConfig.BRIDGE_ENDPOINT;
    private static final ExecutorService WORK=Executors.newSingleThreadExecutor();
    private static SharedPreferences prefs(Context c){return c.getSharedPreferences("bridge",Context.MODE_PRIVATE);}
    static boolean isPaired(Context c){return prefs(c).contains("token")&&prefs(c).getBoolean("connected",false);}
    private static SecretKey secret()throws Exception{
        KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);
        if(!ks.containsAlias(KEY)){
            KeyGenerator kg=KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore");
            kg.init(new KeyGenParameterSpec.Builder(KEY,KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());kg.generateKey();
        }
        return (SecretKey)ks.getKey(KEY,null);
    }
    static synchronized boolean pair(Context c,String token){
        if(!token.matches("[a-f0-9]{64}"))return false;
        try{
            Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.ENCRYPT_MODE,secret());
            String data=Base64.encodeToString(cipher.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(cipher.doFinal(token.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);
            return prefs(c).edit().clear().putString("token",data).putString("status","Token disimpan; sedang memeriksa server.").commit();
        }catch(Exception e){return false;}
    }
    static synchronized void unpair(Context c){prefs(c).edit().clear().commit();}
    private static String token(Context c)throws Exception{
        String v=prefs(c).getString("token","");
        String[] parts=v.split(":");if(parts.length!=2)return null;
        Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");cipher.init(Cipher.DECRYPT_MODE,secret(),new GCMParameterSpec(128,Base64.decode(parts[0],Base64.NO_WRAP)));
        return new String(cipher.doFinal(Base64.decode(parts[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);
    }
    private static JSONArray queue(Context c){try{return new JSONArray(prefs(c).getString("queue","[]"));}catch(Exception e){return new JSONArray();}}
    static synchronized String status(Context c){return prefs(c).getString("status","Belum dipasangkan")+"\nAntrean: "+queue(c).length();}
    static void capture(Context context,String event,int amount,long at){
        Context c=context.getApplicationContext();
        WORK.execute(()->{
            synchronized(BridgeStore.class){
                if(!isPaired(c)||at<System.currentTimeMillis()-86400000L||at>System.currentTimeMillis()+120000L)return;
                JSONArray q=queue(c);for(int i=0;i<q.length();i++){JSONObject o=q.optJSONObject(i);if(o!=null&&event.equals(o.optString("eventKey")))return;}
                if(q.length()>=100){prefs(c).edit().putString("status","Antrean penuh; cek merchant manual.").apply();return;}
                try{q.put(new JSONObject().put("eventKey",event).put("grossIdr",amount).put("noticeAt",Instant.ofEpochMilli(at).toString()));
                    prefs(c).edit().putString("queue",q.toString()).putString("status","Sinyal ditangkap; belum terverifikasi.").commit();
                }catch(Exception e){return;}
            }
            flush(c);
        });
    }
    static void sync(Context c){WORK.execute(()->{Context app=c.getApplicationContext();if(ping(app))flush(app);});}
    private static boolean ping(Context c){
        String auth;
        synchronized(BridgeStore.class){try{auth=token(c);}catch(Exception e){return false;}if(auth==null)return false;}
        int code;HttpsURLConnection conn=null;
        try{
            conn=(HttpsURLConnection)new URL(ENDPOINT).openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(6000);conn.setReadTimeout(8000);
            conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Authorization","Bearer "+auth);conn.setRequestProperty("Content-Type","application/json");
            byte[] bytes="{\"kind\":\"ping\"}".getBytes(StandardCharsets.UTF_8);conn.setFixedLengthStreamingMode(bytes.length);
            try(java.io.OutputStream out=conn.getOutputStream()){out.write(bytes);}
            code=conn.getResponseCode();
        }catch(Exception e){code=503;}finally{if(conn!=null)conn.disconnect();}
        synchronized(BridgeStore.class){
            try{if(!auth.equals(token(c)))return false;}catch(Exception e){return false;}
            if(code==200){prefs(c).edit().putBoolean("connected",true).putString("status","Server terhubung. Sinyal QRIS masih menunggu pemeriksaan Admin.").commit();return true;}
            if(code==401){prefs(c).edit().putBoolean("connected",false).putString("status","Token ditolak server. Buat token sesuai lingkungan.").commit();}
            else prefs(c).edit().putString("status","Koneksi server gagal; coba Sinkronkan.").apply();
            return false;
        }
    }
    private static void flush(Context c){
        while(true){
            String auth;JSONObject item;
            synchronized(BridgeStore.class){
                try{auth=token(c);}catch(Exception e){return;}
                item=queue(c).optJSONObject(0);
                if(auth==null||item==null)return;
            }
            int code;
            HttpsURLConnection conn=null;
            try{
                conn=(HttpsURLConnection)new URL(ENDPOINT).openConnection();conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(6000);conn.setReadTimeout(8000);
                conn.setRequestMethod("POST");conn.setDoOutput(true);conn.setRequestProperty("Authorization","Bearer "+auth);conn.setRequestProperty("Content-Type","application/json");
                byte[] bytes=item.toString().getBytes(StandardCharsets.UTF_8);conn.setFixedLengthStreamingMode(bytes.length);
                try(java.io.OutputStream out=conn.getOutputStream()){out.write(bytes);}
                code=conn.getResponseCode();
            }catch(Exception e){code=503;}finally{if(conn!=null)conn.disconnect();}
            synchronized(BridgeStore.class){
                try{if(!auth.equals(token(c)))return;}catch(Exception e){return;}
                JSONArray q=queue(c);JSONObject first=q.optJSONObject(0);if(first==null||!first.optString("eventKey").equals(item.optString("eventKey")))return;
                if(code==200||code==400||code==409){
                    q.remove(0);prefs(c).edit().putString("queue",q.toString()).putString("status",code==200?"Sinyal terkirim; Admin wajib memeriksa merchant.":"Sinyal ditolak; cek merchant manual.").commit();
                }else{if(code==401)prefs(c).edit().putBoolean("connected",false).commit();prefs(c).edit().putString("status",code==401?"Token tidak aktif; pasangkan ulang.":"Gagal mengirim; coba Sinkronkan.").apply();return;}
            }
        }
    }
}
