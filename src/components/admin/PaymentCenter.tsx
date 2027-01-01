import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClipboardCheck, CreditCard, History, RefreshCw, ReceiptText, ScanLine, Wallet, ArrowLeftRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { supabase } from "@/lib/newton-client";
import { newtonDbConfig } from "@/lib/newton-db";
import { BookingPanel, type PaymentBookingTarget } from "./BookingPanel";
import { GoPayNoticeMatch } from "./GoPayNoticeMatch";
import { RefundPanel } from "./RefundPanel";

const TABS = [
  { id: "bridge", label: "QRIS Payment Bridge", icon: ScanLine },
  { id: "verification", label: "Verifikasi", icon: ClipboardCheck },
  { id: "reconciliation", label: "Rekonsiliasi", icon: ArrowLeftRight },
  { id: "refund", label: "Refund", icon: Wallet },
  { id: "history", label: "Riwayat Pembayaran", icon: History },
] as const;
type Tab = (typeof TABS)[number]["id"];
const CATEGORIES: Record<string, string> = {late_or_cancelled:"Terlambat / dibatalkan",duplicate:"Pembayaran tambahan",amount_mismatch:"Nominal tidak sesuai"};
const STATUSES: Record<string, string> = {pending_review:"Perlu ditinjau",processing:"Sedang diproses",refunded:"Refund tercatat selesai"};
const PAGE_SIZE = 20;
const formatAmount = (value: number) => new Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(value);
const formatDate = (value: string) => new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(value)) + " WIB";

// Preview builds must never use the live database for payment operations.
export function paymentCenterAllowed(config: {environment:string;url:string}, hostname: string) {
  if (config.environment === "production") return config.url === "https://urijsqkxagpmxxmfhwcv.supabase.co" &&
    ["newtonbadmintonclub.my.id","www.newtonbadmintonclub.my.id"].includes(hostname);
  return ["staging","development"].includes(config.environment) && config.url === "https://omezqvllcreewpcguftp.supabase.co";
}

export function PaymentCenter({canManageDevices=true}:{canManageDevices?:boolean}={}) {
  const [environment,setEnvironment] = useState<"checking"|"blocked"|"staging"|"production">("checking");
  useEffect(() => {
    try {
      const config = newtonDbConfig();
      setEnvironment(paymentCenterAllowed(config,window.location.hostname) ? config.environment === "production" ? "production" : "staging" : "blocked");
    } catch { setEnvironment("blocked"); }
  },[]);
  if(environment === "checking") return <p role="status" className="rounded-xl bg-white p-4 text-sm text-slate-600">Memeriksa lingkungan Payment Center…</p>;
  if(environment === "blocked") return <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Payment Center hanya tersedia di domain resmi Newton BC atau database staging yang terisolasi. Tidak ada transaksi yang diproses dari preview ini.</div>;
  return <PaymentWorkspace canManageDevices={canManageDevices} staging={environment === "staging"}/>;
}

function PaymentWorkspace({staging,canManageDevices}:{staging:boolean;canManageDevices:boolean}) {
  const [tab,setTab] = useState<Tab>("bridge");
  const [target,setTarget] = useState<PaymentBookingTarget>();
  const summary = useQuery({
    queryKey:["admin-payment-center","summary"],
    queryFn:async()=>{
      const [verification,receipts,exceptions,refunds] = await Promise.all([
        supabase.from("bookings").select("id",{count:"exact",head:true}).eq("status","pending_verification"),
        supabase.from("newton_gopay_receipts").select("booking_id",{count:"exact",head:true}),
        supabase.from("newton_gopay_exceptions").select("id",{count:"exact",head:true}).in("status",["pending_review","processing"]),
        supabase.from("refund_requests").select("id",{count:"exact",head:true}).in("status",["pending_review","approved","processing"]),
      ]);
      const failed=[verification,receipts,exceptions,refunds].find(item=>item.error);
      if(failed?.error)throw failed.error;
      return [verification.count??0,receipts.count??0,exceptions.count??0,refunds.count??0];
    },
    refetchInterval:30_000,
  });
  function navigate(next:Tab,focus?:PaymentBookingTarget){setTarget(focus);setTab(next);}
  const metrics=[{title:"Menunggu verifikasi",icon:ClipboardCheck},{title:"QRIS terverifikasi",icon:ReceiptText},{title:"Rekonsiliasi terbuka",icon:ArrowLeftRight},{title:"Refund booking terbuka",icon:Wallet}];
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex gap-3 items-center"><span className="grid h-11 w-11 place-items-center rounded-xl bg-[#0F2544] text-white"><CreditCard/></span><div><h2 className="font-bold text-[#0F2544]">Pusat pembayaran Mabar</h2><p className="text-xs text-slate-600">QRIS statis · Verifikasi Admin · Tanpa tiket</p></div></div>
      <Badge variant="outline" className={staging?"border-amber-300 bg-amber-50 text-amber-900":"border-teal-200 bg-teal-50 text-teal-900"}>{staging?"STAGING • Simulasi tanpa dana":"Production • Semi-otomatis"}</Badge>
    </div>
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{metrics.map(({title,icon:Icon},index)=><Card key={title} className="rounded-2xl border-slate-200 shadow-sm"><CardContent className="flex justify-between p-4"><div><p className="text-xs font-semibold text-slate-600">{title}</p><p className="mt-1 text-2xl font-bold text-[#0F2544]">{summary.isError?"—":summary.data?.[index]?.toLocaleString("id-ID")??"—"}</p></div><span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-50 text-teal-700"><Icon className="h-5 w-5"/></span></CardContent></Card>)}</div>
    {summary.isError&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Ringkasan belum berhasil dimuat. <button type="button" className="underline" onClick={()=>void summary.refetch()}>Coba lagi</button></p>}
    <nav aria-label="Bagian Payment Center" className="flex gap-2 overflow-x-auto rounded-xl border border-slate-200 bg-white p-2">{TABS.map(({id,label,icon:Icon})=><button type="button" key={id} aria-current={tab===id?"page":undefined} onClick={()=>navigate(id)} className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold ${tab===id?"bg-[#0F2544] text-white":"text-slate-700 hover:bg-slate-100"}`}><Icon className="h-4 w-4"/>{label}</button>)}</nav>
    {tab==="bridge"&&<GoPayNoticeMatch canManageDevices={canManageDevices} onSelectCode={code=>navigate("verification",{kind:"code",value:code})}/>}
    {tab==="verification"&&<BookingPanel key={"verification-"+(target?.value??"all")} scope="verification" {...(target?{initialTarget:target}:{})}/>}
    {tab==="reconciliation"&&<>
      <PaymentLedger kind="exceptions" onOpen={id=>navigate("reconciliation",{kind:"id",value:id})}/>
      <LegacyXenditReviews onOpen={id=>navigate("reconciliation",{kind:"id",value:id})}/>
      <BookingPanel key={"reconciliation-"+(target?.value??"all")} scope="reconciliation" {...(target?{initialTarget:target}:{})}/>
    </>}
    {tab==="refund"&&<>
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><span>Refund QRIS karena nominal salah, pembayaran ganda, atau terlambat ditangani melalui rekonsiliasi. Refund booking ditangani di bawah ini. Keduanya tidak memindahkan dana otomatis.</span><Button variant="outline" size="sm" onClick={()=>navigate("reconciliation")}>Buka rekonsiliasi QRIS</Button></div>
      <RefundPanel/>
    </>}
    {tab==="history"&&<>
      <PaymentLedger kind="receipts" onOpen={id=>navigate("reconciliation",{kind:"id",value:id})}/>
      <BookingPanel scope="paid"/>
    </>}
  </div>;
}

const XENDIT_REASONS: Record<string,string> = {
  amount_mismatch:"Nominal tidak sesuai", schedule_closed:"Jadwal telah ditutup",
  booking_cancelled:"Booking dibatalkan", payment_expired:"Pembayaran kedaluwarsa",
  invalid_booking_state:"Status booking tidak memenuhi syarat",
};
function LegacyXenditReviews({onOpen}:{onOpen:(id:string)=>void}) {
  const reviews=useQuery({
    queryKey:["admin-payment-center","legacy-xendit-reviews"],
    queryFn:async()=>{
      const {data,error}=await supabase.from("newton_xendit_callback_reviews")
        .select("id,booking_id,received_amount,reason,received_at").order("received_at",{ascending:false}).limit(50);
      if(error)throw error;
      return data??[];
    },
    refetchInterval:30_000,
  });
  return <Card className="rounded-2xl border-slate-200 shadow-sm">
    <CardHeader><CardTitle className="text-base">Pemeriksaan callback Xendit lama</CardTitle>
      <p className="text-sm text-slate-600">Riwayat pengecualian (50 terbaru). Periksa transaksi dan refund yang sudah tercatat; tidak ada konfirmasi atau pengembalian dana otomatis.</p>
    </CardHeader>
    <CardContent className="space-y-2">
      {reviews.isLoading?<p role="status" className="text-sm">Memuat pemeriksaan…</p>:reviews.isError?
        <p role="alert" className="text-sm text-amber-800">Data pemeriksaan belum dapat dimuat. Coba lagi setelah migrasi tersedia.</p>:
        reviews.data?.length===0?<p className="text-sm text-slate-600">Belum ada pengecualian callback.</p>:
        reviews.data?.map(row=><div key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
          <div><p className="font-semibold text-sm">{XENDIT_REASONS[row.reason]??"Perlu pemeriksaan"} · {formatAmount(row.received_amount)}</p>
          <p className="text-xs text-slate-600">{formatDate(row.received_at)}</p></div>
          <Button size="sm" variant="outline" onClick={()=>onOpen(row.booking_id)}>Lihat booking</Button>
        </div>)}
    </CardContent>
  </Card>;
}

type LedgerRow = {booking_id:string;transaction_id:string;gross_idr:number;merchant_time:string;status?:string;category?:string;refund_reference?:string|null};
function PaymentLedger({kind,onOpen}:{kind:"receipts"|"exceptions";onOpen:(bookingId:string)=>void}) {
  const [page,setPage]=useState(0);
  const [status,setStatus]=useState("open");
  const [reference,setReference]=useState("");
  const [applied,setApplied]=useState("");
  const exceptions=kind==="exceptions";
  const ledger=useQuery({
    queryKey:["admin-payment-center","ledger",kind,page,status,applied],
    queryFn:async()=>{
      let result;
      if(exceptions){
        let query=supabase.from("newton_gopay_exceptions").select("booking_id,transaction_id,gross_idr,merchant_time,category,status,refund_reference",{count:"exact"});
        if(status==="open")query=query.in("status",["pending_review","processing"]);
        else if(status!=="all")query=query.eq("status",status as "pending_review"|"processing"|"refunded");
        if(applied)query=query.eq("transaction_id",applied);
        result=await query.order("merchant_time",{ascending:false}).order("transaction_id",{ascending:false}).range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
      } else {
        let query=supabase.from("newton_gopay_receipts").select("booking_id,transaction_id,gross_idr,merchant_time",{count:"exact"});
        if(applied)query=query.eq("transaction_id",applied);
        result=await query.order("merchant_time",{ascending:false}).order("transaction_id",{ascending:false}).range(page*PAGE_SIZE,(page+1)*PAGE_SIZE-1);
      }
      if(result.error)throw result.error;
      const rows:LedgerRow[]=result.data??[];
      const ids=[...new Set(rows.map(row=>row.booking_id))];
      const bookings=ids.length?await supabase.from("bookings").select("id,code").in("id",ids):null;
      if(bookings?.error)throw bookings.error;
      return {rows,count:result.count??0,codes:Object.fromEntries((bookings?.data??[]).map(item=>[item.id,item.code])) as Record<string,string>};
    },
    refetchInterval:30_000,
  });
  return <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardHeader className="gap-3"><div className="flex items-center justify-between gap-2"><CardTitle className="text-lg text-[#0F2544]">{exceptions?"Antrean rekonsiliasi QRIS":"Riwayat transaksi GoPay terverifikasi"}</CardTitle><Button variant="outline" size="sm" disabled={ledger.isFetching} onClick={()=>void ledger.refetch()}><RefreshCw className="mr-2 h-4 w-4"/>Perbarui</Button></div>
  <p className="text-sm text-slate-600">{exceptions?"Pembayaran pengecualian yang sudah dicatat dari riwayat merchant; buka booking untuk memproses status refund.":"Nominal bruto tercatat dan nomor transaksi GoPay. Bukan saldo, settlement, atau daftar seluruh dana merchant."}</p>
  <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();setApplied(reference.trim().toUpperCase());setPage(0);}}><input aria-label="Nomor transaksi GoPay" value={reference} onChange={e=>setReference(e.target.value)} maxLength={128} placeholder="Nomor transaksi GoPay (tepat)" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm"/><Button type="submit" variant="outline">Cari transaksi</Button>{applied&&<Button type="button" variant="ghost" onClick={()=>{setApplied("");setReference("");setPage(0);}}>Reset</Button>}
  {exceptions&&<select aria-label="Status rekonsiliasi" value={status} onChange={e=>{setStatus(e.target.value);setPage(0);}} className="h-10 rounded-lg border border-slate-200 px-3 text-sm"><option value="open">Belum selesai</option><option value="all">Semua status</option><option value="pending_review">Perlu ditinjau</option><option value="processing">Sedang diproses</option><option value="refunded">Refund selesai</option></select>}</form></CardHeader><CardContent>
  {ledger.isError?<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">Data transaksi tidak dapat dimuat. Periksa akses Admin dan coba lagi.</p>:ledger.isLoading?<p role="status">Memuat transaksi…</p>:ledger.data?.rows.length?<div className="overflow-x-auto"><table className="w-full min-w-[680px] text-left text-sm"><thead className="bg-slate-50 text-xs text-slate-600"><tr><th className="p-3">Transaksi GoPay</th><th className="p-3">Booking</th><th className="p-3">Nominal bruto</th><th className="p-3">Waktu merchant</th><th className="p-3">Status</th><th className="p-3">Aksi</th></tr></thead><tbody className="divide-y">{ledger.data.rows.map(row=><tr key={row.transaction_id}><td className="break-all p-3 font-mono text-xs">{row.transaction_id}</td><td className="p-3">{ledger.data.codes[row.booking_id]??"Tidak tersedia"}</td><td className="whitespace-nowrap p-3 font-semibold">{formatAmount(row.gross_idr)}</td><td className="p-3">{formatDate(row.merchant_time)}</td><td className="p-3">{exceptions?<><Badge variant="outline">{STATUSES[row.status??""]??row.status}</Badge><p className="mt-1 text-xs">{CATEGORIES[row.category??""]??row.category}</p>{row.refund_reference&&<p className="mt-1 break-all text-xs">Ref. refund: {row.refund_reference}</p>}</>:<Badge className="bg-emerald-100 text-emerald-900">Terverifikasi</Badge>}</td><td className="p-3"><Button size="sm" variant="outline" onClick={()=>onOpen(row.booking_id)}>{exceptions?"Tinjau booking":"Buka rekonsiliasi"}</Button></td></tr>)}</tbody></table></div>:<p className="rounded-lg bg-slate-50 p-5 text-center text-sm text-slate-600">Tidak ada transaksi yang sesuai.</p>}
  {ledger.data&&<div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"><span>{ledger.data.count.toLocaleString("id-ID")} transaksi • Halaman {page+1}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page===0||ledger.isFetching} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={(page+1)*PAGE_SIZE>=ledger.data.count||ledger.isFetching} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div></div>}
  </CardContent></Card>;
}
