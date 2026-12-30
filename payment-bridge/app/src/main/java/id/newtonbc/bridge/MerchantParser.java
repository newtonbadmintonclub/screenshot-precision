package id.newtonbc.bridge;
import java.util.regex.Pattern;
import java.util.regex.Matcher;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

public final class MerchantParser {
    public static final String PACKAGE = "com.gojek.gopaymerchant";
    private static final String TITLE = "Pembayaran QRIS statis diterima";
    private static final Pattern BODY=Pattern.compile("^Rp ([1-9][0-9]{0,2}(?:\\.[0-9]{3})+|[1-9][0-9]{0,9}) di Newton Badminton Club\\.$");
    private static String clean(CharSequence x){return x==null?"":x.toString().replace('\u00a0',' ').trim();}
    public static Integer parse(String pkg,CharSequence title,CharSequence body){
        if(!PACKAGE.equals(pkg)||!TITLE.equals(clean(title)))return null;
        Matcher m=BODY.matcher(clean(body));if(!m.matches())return null;
        try {long amount=Long.parseLong(m.group(1).replace(".",""));return amount>0&&amount<=Integer.MAX_VALUE?(int)amount:null;}
        catch(NumberFormatException e){return null;}
    }
    public static String eventKey(String key,long postTime,int amount){
        try{
            byte[] hash=MessageDigest.getInstance("SHA-256").digest((key+"\n"+postTime+"\n"+amount).getBytes(StandardCharsets.UTF_8));
            StringBuilder b=new StringBuilder();for(byte x:hash)b.append(String.format(java.util.Locale.ROOT,"%02x",x&255));return b.toString();
        }catch(Exception e){throw new IllegalStateException("SHA-256 unavailable");}
    }
}
