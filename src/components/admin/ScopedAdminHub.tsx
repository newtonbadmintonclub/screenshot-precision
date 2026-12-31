import { useEffect, useState } from "react";
import { QueryClient, QueryClientProvider, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/lib/newton-client";
import { Button } from "@/components/ui/button";
import { PaymentCenter } from "./PaymentCenter";
import { MatchmakingPanel } from "./MatchmakingPanel";

const menus = {finance:["Payment Center","Laporan Pembayaran"],mabar:["Jadwal Mabar","Absensi","Matchmaking"],membership:["Membership"]} as const;
export type ScopedRole = keyof typeof menus;
export function isScopedRole(value:unknown):value is ScopedRole {return value==="finance"||value==="mabar"||value==="membership";}
export const scopedMenus=(role:ScopedRole)=>menus[role];
const labels={finance:"Admin Keuangan",mabar:"Admin Mabar",membership:"Admin Membership"};
const field="mt-1 block w-full rounded-lg border border-slate-200 bg-white p-2 text-sm";
const card="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm";
const dateTime=(v:string)=>new Date(v).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"});
const wibDate=(v:Date)=>new Date(v.getTime()+7*3600000).toISOString().slice(0,10);
function ErrorNotice({error}:{error:unknown}){return <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{typeof error==="object"&&error&&"message" in error?String(error.message):"Operasi ditolak atau gagal. Periksa izin dan data."}</p>}

export function ScopedAdminHub({role}:{role:ScopedRole}){
  // Never reuse a previous staff member's cached records.
  const [client]=useState(()=>new QueryClient({defaultOptions:{queries:{retry:false,staleTime:0}}}));
  useEffect(()=>()=>{void client.cancelQueries();client.clear();},[client]);
  return <QueryClientProvider client={client}><ScopedWorkspace role={role}/></QueryClientProvider>;
}
function ScopedWorkspace({role}:{role:ScopedRole}){
  const [tab,setTab]=useState<string>(menus[role][0]);
  return <div className="min-h-screen bg-[#F4F7FA] px-4 py-6"><div className="mx-auto max-w-6xl space-y-5">
    <header className={card}><div className="flex items-center gap-3 text-[#0F2544]"><ShieldCheck className="h-8 w-8 text-[#0E9AA7]"/><div><h1 className="text-xl font-bold">Dashboard {labels[role]}</h1><p className="text-sm text-slate-600">Akses sesuai tanggung jawab operasional.</p></div></div></header>
    <nav aria-label="Menu Dashboard Admin" className="flex flex-wrap gap-2">{menus[role].map(item=><Button key={item} variant={tab===item?"default":"outline"} aria-current={tab===item?"page":undefined} onClick={()=>setTab(item)} className={tab===item?"bg-[#0F2544]":""}>{item}</Button>)}</nav>
    {role==="finance"&&(tab==="Payment Center"?<PaymentCenter canManageDevices={false}/>:<FinanceSummary/>)}
    {role==="mabar"&&(tab==="Jadwal Mabar"?<MabarSchedule/>:<MatchmakingPanel key={tab} scoped mode={tab==="Absensi"?"attendance":"matchmaking"}/>)}
    {role==="membership"&&<MemberPanel/>}
  </div></div>;
}
const summarySchema=z.object({paid_bookings:z.number(),qris_receipts:z.number(),exception_received:z.number(),booking_refunds:z.number(),exception_refunds:z.number()});
function FinanceSummary(){
  const [from,setFrom]=useState(()=>wibDate(new Date(Date.now()-30*86400000)));
  const [to,setTo]=useState(()=>wibDate(new Date()));
  const report=useQuery({queryKey:["scoped-finance",from,to],enabled:!!from&&!!to&&to>=from,queryFn:async()=>{const {data,error}=await supabase.rpc("admin_scoped_finance_summary",{_from:from,_to:to});if(error)throw error;return summarySchema.parse(data);}});
  const metrics=[["paid_bookings","Booking Mabar tercatat dibayar"],["qris_receipts","QRIS terverifikasi (bruto)"],["exception_received","Penerimaan perlu rekonsiliasi"],["booking_refunds","Refund booking selesai"],["exception_refunds","Refund rekonsiliasi selesai"]] as const;
  return <section className={card}><h2 className="font-bold text-[#0F2544]">Rekap pembayaran Mabar</h2><div className="my-4 flex flex-wrap gap-3"><label>Mulai (WIB)<input type="date" className={field} value={from} onChange={e=>setFrom(e.target.value)}/></label><label>Sampai (WIB)<input type="date" className={field} value={to} onChange={e=>setTo(e.target.value)}/></label></div>
    <p className="mb-3 text-sm text-slate-600">Kategori bisa tumpang tindih. Jangan dijumlahkan sebagai pendapatan bersih. Refund hanya catatan, bukan perpindahan dana otomatis.</p>
    {report.isError&&<ErrorNotice error={report.error}/>}
    <div className="grid gap-3 sm:grid-cols-2">{metrics.map(([k,label])=><div className="rounded-xl bg-slate-50 p-4" key={k}><p className="text-sm text-slate-600">{label}</p><p className="mt-1 text-xl font-bold text-[#0F2544]">{report.data?Intl.NumberFormat("id-ID",{style:"currency",currency:"IDR",maximumFractionDigits:0}).format(report.data[k]):"—"}</p></div>)}</div>
  </section>;
}
const memberSchema=z.object({id:z.string().uuid(),full_name:z.string().nullable(),whatsapp:z.string().nullable(),level:z.string().nullable()});
type Member=z.infer<typeof memberSchema>;
const memberList=z.object({count:z.number(),items:z.array(memberSchema)});
function MemberPanel(){
  const client=useQueryClient(),[search,setSearch]=useState(""),[page,setPage]=useState(0),[selected,setSelected]=useState<Member|null>(null);
  const list=useQuery({queryKey:["scoped-members",search,page],queryFn:async()=>{const {data,error}=await supabase.rpc("admin_scoped_member_list",{_search:search,_offset:page*30});if(error)throw error;return memberList.parse(data);}});
  const edit=useMutation({mutationFn:async(m:Member)=>{const {error}=await supabase.rpc("admin_scoped_member_update",{_user_id:m.id,_name:m.full_name??"",_whatsapp:m.whatsapp??"",_level:m.level??""});if(error)throw error;},onSuccess:async()=>{setSelected(null);await client.invalidateQueries({queryKey:["scoped-members"]});}});
  return <section className={card}><h2 className="font-bold text-[#0F2544]">Profil Pemain terverifikasi</h2><label className="mt-4 block text-sm">Cari nama atau WhatsApp<input className={field} maxLength={100} value={search} onChange={e=>{setSearch(e.target.value);setPage(0);setSelected(null);}}/></label>
    {list.isError&&<ErrorNotice error={list.error}/>}
    {list.isLoading&&<p>Memuat daftar…</p>}
    <div className="my-3 space-y-2">{list.data?.items.map(m=><div key={m.id} className="flex items-center justify-between gap-3 rounded-lg border p-3"><div><p className="font-semibold">{m.full_name||"Nama belum diisi"}</p><p className="text-sm text-slate-600">{m.whatsapp||"—"} · {m.level||"—"}</p></div><Button variant="outline" size="sm" onClick={()=>{edit.reset();setSelected(m);}}>Ubah profil</Button></div>)}</div>
    <div className="flex items-center gap-2"><Button variant="outline" size="sm" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><span className="text-sm">{list.data?.count??0} Pemain</span><Button variant="outline" size="sm" disabled={(page+1)*30>=(list.data?.count??0)} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div>
    {selected&&<form className="mt-4 space-y-3 rounded-xl bg-slate-50 p-4" onSubmit={e=>{e.preventDefault();edit.mutate(selected);}}><label className="block text-sm">Nama<input required maxLength={100} className={field} value={selected.full_name??""} onChange={e=>setSelected({...selected,full_name:e.target.value})}/></label><label className="block text-sm">WhatsApp<input required pattern="[+]?[0-9]{8,15}" className={field} value={selected.whatsapp??""} onChange={e=>setSelected({...selected,whatsapp:e.target.value})}/></label><label className="block text-sm">Level<select required className={field} value={selected.level??""} onChange={e=>setSelected({...selected,level:e.target.value})}><option value="">Pilih level</option>{["Beginner","Intermediate","Advance"].map(x=><option key={x}>{x}</option>)}</select></label>{edit.isError&&<ErrorNotice error={edit.error}/>}<div className="flex gap-2"><Button disabled={edit.isPending} type="submit">Simpan profil</Button><Button type="button" variant="outline" disabled={edit.isPending} onClick={()=>setSelected(null)}>Batal</Button></div></form>}
  </section>;
}
type EventRow={id:string;title:string;event_type:string;starts_at:string;time_slots:string;courts:string[];venue:string;address:string;maps_url:string;price:number;quota_max:number;base_filled:number;status:string;deleted_at:string|null};
type Form={title:string;event_type:string;starts_at:string;time_slots:string;courts:string;venue:string;address:string;maps_url:string;price:string;quota_max:string};
const emptyForm=():Form=>({title:"",event_type:"Fun Mabar",starts_at:"",time_slots:"",courts:"",venue:"",address:"",maps_url:"",price:"",quota_max:""});
const rosterSchema=z.array(z.object({id:z.string(),code:z.string(),player_name:z.string(),level:z.string().nullable(),status:z.enum(["confirmed","waiting_list"]),waitlist_position:z.number().nullable()}));
function MabarSchedule(){
  const client=useQueryClient(),[selection,setSelection]=useState(""),[editing,setEditing]=useState<string|null|undefined>(undefined),[form,setForm]=useState<Form>(emptyForm);
  const events=useQuery({queryKey:["scoped-events"],queryFn:async()=>{const {data,error}=await supabase.from("events").select("id,title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,base_filled,status,deleted_at").order("starts_at",{ascending:false}).limit(100);if(error)throw error;return data as unknown as EventRow[];}});
  const roster=useQuery({queryKey:["scoped-roster",selection],enabled:!!selection,refetchInterval:15000,queryFn:async()=>{const {data,error}=await supabase.rpc("admin_scoped_mabar_roster",{_event_id:selection});if(error)throw error;return rosterSchema.parse(data);}});
  const save=useMutation({mutationFn:async()=>{const {data,error}=await supabase.rpc("admin_scoped_mabar_schedule",{_event_id:editing??null,_payload:{...form,starts_at:new Date(form.starts_at+":00+07:00").toISOString(),courts:form.courts.split(",").map(v=>v.trim()).filter(Boolean),price:Number(form.price),quota_max:Number(form.quota_max)}});if(error)throw error;return data;},onSuccess:async(id)=>{setEditing(undefined);setSelection(id);await client.invalidateQueries({queryKey:["scoped-events"]});await client.invalidateQueries({queryKey:["admin-matchmaking-events"]});}});
  const current=events.data?.find(e=>e.id===selection);
  function edit(e:EventRow){save.reset();setEditing(e.id);setForm({title:e.title,event_type:e.event_type,starts_at:new Date(Date.parse(e.starts_at)+7*3600000).toISOString().slice(0,16),time_slots:e.time_slots,courts:e.courts.join(", "),venue:e.venue,address:e.address,maps_url:e.maps_url,price:String(e.price),quota_max:String(e.quota_max)});}
  const fields=[["title","Nama sesi","text"],["starts_at","Tanggal dan jam (WIB)","datetime-local"],["time_slots","Jam bermain","text"],["courts","Lapangan (pisahkan dengan koma)","text"],["venue","Lokasi","text"],["address","Alamat","text"],["maps_url","URL peta (opsional)","url"],["price","Harga (Rp)","number"],["quota_max","Kuota","number"]] as const;
  return <section className={card}><div className="flex flex-wrap items-center justify-between gap-3"><h2 className="font-bold text-[#0F2544]">Jadwal Mabar & daftar Pemain</h2><Button onClick={()=>{save.reset();setEditing(null);setForm(emptyForm());}}>Buat jadwal</Button></div><p className="my-3 text-sm text-slate-600">Jadwal dengan booking, pengarsipan, pembatalan, dan poster dikelola Admin Operasional.</p>
    {events.isError&&<ErrorNotice error={events.error}/>}<label className="block text-sm">Pilih jadwal<select className={field} value={selection} onChange={e=>{setSelection(e.target.value);setEditing(undefined);}}><option value="">Pilih jadwal</option>{events.data?.map(e=><option value={e.id} key={e.id}>{e.title} · {dateTime(e.starts_at)}</option>)}</select></label>
    {current&&<div className="mt-3 flex flex-wrap items-center gap-3"><span className="text-sm">{current.venue} · {current.quota_max} Pemain · {current.time_slots}</span><Button size="sm" variant="outline" disabled={current.status!=="active"||!!current.deleted_at||new Date(current.starts_at)<=new Date()||current.base_filled!==0||!roster.isSuccess||roster.data.length>0} onClick={()=>edit(current)}>Ubah jadwal</Button></div>}
    {roster.isError&&<ErrorNotice error={roster.error}/>}
    {selection&&<div className="mt-4"><h3 className="font-semibold">Pemain terkonfirmasi & waiting list</h3>{roster.isLoading?<p>Memuat daftar…</p>:roster.data?.length===0?<p className="text-sm text-slate-500">Belum ada Pemain.</p>:roster.data?.map(p=><div className="flex flex-wrap justify-between gap-2 border-b py-2 text-sm" key={p.id}><span>{p.player_name} · {p.level??"—"}</span><span>{p.code} · {p.status==="confirmed"?"Terkonfirmasi":"Waiting list "+(p.waitlist_position??"")}</span></div>)}</div>}
    {editing!==undefined&&<form className="mt-5 space-y-3 rounded-xl bg-slate-50 p-4" onSubmit={e=>{e.preventDefault();save.mutate();}}><h3 className="font-semibold">{editing===null?"Buat jadwal":"Ubah jadwal"}</h3><label className="block text-sm">Kategori<select className={field} value={form.event_type} onChange={e=>setForm({...form,event_type:e.target.value})}>{["Fun Mabar","Mini Tournament","Sparring","Latihan Rutin"].map(v=><option key={v}>{v}</option>)}</select></label><div className="grid gap-3 sm:grid-cols-2">{fields.map(([k,label,type])=><label key={k} className="block text-sm">{label}<input className={field} required={k!=="maps_url"&&k!=="address"} type={type} min={type==="number"?(k==="price"?0:1):undefined} value={form[k]} onChange={e=>setForm({...form,[k]:e.target.value})}/></label>)}</div>{save.isError&&<ErrorNotice error={save.error}/>}<div className="flex gap-2"><Button disabled={save.isPending}>Simpan jadwal</Button><Button type="button" variant="outline" disabled={save.isPending} onClick={()=>setEditing(undefined)}>Batal</Button></div></form>}
  </section>;
}
