import id.newtonbc.bridge.MerchantParser;
public class ParserTest {
 public static void main(String[] args){
   String pkg=MerchantParser.PACKAGE,title="Pembayaran QRIS statis diterima",body="Rp 1.000 di Newton Badminton Club.";
   check(MerchantParser.parse(pkg,title,body)==1000);
   check(MerchantParser.parse(pkg,title,"Rp 20.000 di Newton Badminton Club.")==20000);
   check(MerchantParser.parse("other",title,body)==null);
   check(MerchantParser.parse(pkg,"OTP",body)==null);
   check(MerchantParser.parse(pkg,title,"Rp 1.000 di Toko Lain.")==null);
   check(MerchantParser.parse(pkg,title,"Rp 1.00 di Newton Badminton Club.")==null);
   check(MerchantParser.parse(pkg,title,"Rp 0 di Newton Badminton Club.")==null);
   check(MerchantParser.parse(pkg,title,"Rp 2.147.483.648 di Newton Badminton Club.")==null);
   check(MerchantParser.parse(pkg,title,body+" tambahan")==null);
   check(MerchantParser.eventKey("key",1,1000).matches("[a-f0-9]{64}"));
   check(MerchantParser.eventKey("key",1,1000).equals(MerchantParser.eventKey("key",1,1000)));
   check(!MerchantParser.eventKey("key",1,1000).equals(MerchantParser.eventKey("key",2,1000)));
   System.out.println("12 parser checks passed");
 }
 static void check(boolean ok){if(!ok)throw new AssertionError();}
}
