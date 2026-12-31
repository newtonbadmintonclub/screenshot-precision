import {isGoPaySimulation} from "@/lib/newton-db";
import {useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {z} from "zod";
import {supabase} from "@/lib/newton-client";
import {Button} from "@/components/ui/button";

const devicesSchema=z.array(z.object({id:z.string().uuid(),created_at:z.string(),expires_at:z.string(),revoked_at:z.string().nullable(),last_seen_at:z.string().nullable()}));
const pairSchema=z.object({id:z.string().uuid(),token:z.string().regex(/^[a-f0-9]{64}$/),expiresAt:z.string()});
export function GoPayBridgeAdmin({onPick,disabled=false,canManageDevices=true}:{canManageDevices?:boolean;onPick:(amount:number,at:string)=>void;disabled?:boolean}){
  const client=useQueryClient();
  const [token,setToken]=useState<string|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const devices=useQuery({queryKey:["gopay-bridge-devices"],queryFn:async()=>{
    const {data,error}=await supabase.rpc("admin_list_bridge_devices");if(error)throw error;return devicesSchema.parse(data);
  },refetchInterval:15000});
  const signals=useQuery({queryKey:["gopay-bridge-signals"],queryFn:async()=>{
    const {data,error}=await supabase.from("newton_bridge_signals").select("id,gross_idr,notice_at,received_at").order("received_at",{ascending:false}).limit(20);
    if(error)throw error;return data??[];
  },refetchInterval:15000});
  async function pair(){
    if(!canManageDevices)return;
    setBusy(true);setToken(null);setMessage("");
    try{
      const {data,error}=await supabase.rpc("admin_create_bridge_device");if(error)throw error;
      setToken(pairSchema.parse(data).token);await client.invalidateQueries({queryKey:["gopay-bridge-devices"]});
    }catch{setMessage("Tidak dapat membuat token. Periksa akses Admin dan batas perangkat aktif.");}finally{setBusy(false);}
  }
  async function revoke(id:string){
    if(!window.confirm("Cabut akses perangkat ini? Sinyal baru akan ditolak."))return;
    if(!canManageDevices)return;
    setBusy(true);setToken(null);setMessage("");
    try{const {error}=await supabase.rpc("admin_revoke_bridge_device",{_device_id:id});if(error)throw error;await client.invalidateQueries({queryKey:["gopay-bridge-devices"]});}
    catch{setMessage("Akses perangkat gagal dicabut.");}finally{setBusy(false);}
  }
  const date=(at:string)=>new Date(at).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"});
  return <section className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
    <div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="font-bold text-[#142b4d]">Newton Payment Bridge • {isGoPaySimulation()?"Staging":"Production (Pilot)"}</h3><p className="text-xs text-slate-600">Perangkat Admin, sinyal belum terverifikasi.</p></div>{canManageDevices&&<Button type="button" disabled={busy||!!token} onClick={pair}>Buat token perangkat</Button>}</div>
    {canManageDevices&&token&&<div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3">
      <p className="text-sm font-semibold">Token ditampilkan sekali. Masukkan langsung ke aplikasi Bridge pada HP Admin; jangan bagikan melalui chat.</p>
      <input aria-label="Token perangkat" type="password" readOnly value={token} autoComplete="off" className="w-full rounded border p-2"/>
      <div className="flex gap-2"><Button type="button" size="sm" onClick={async()=>{try{await navigator.clipboard.writeText(token);setMessage("Token disalin. Hapus dari clipboard setelah dipasangkan.");}catch{setMessage("Gagal menyalin token.");}}}>Salin token</Button><Button type="button" variant="outline" size="sm" onClick={()=>setToken(null)}>Sembunyikan</Button></div>
    </div>}
    {message&&<p role="status" className="text-sm text-slate-600">{message}</p>}
    {(devices.isError||signals.isError)&&<p role="alert" className="text-sm text-red-700">Data Bridge gagal dimuat.</p>}
    <div className="space-y-1">
      {(devices.data??[]).map(d=><div key={d.id} className="flex flex-wrap justify-between gap-2 rounded bg-white p-2 text-xs"><div>Perangkat {d.id.slice(0,8)} · {d.revoked_at?"Dicabut":new Date(d.expires_at)<=new Date()?"Kedaluwarsa":d.last_seen_at?"Pernah terhubung":"Menunggu koneksi"}<p>Terakhir terlihat: {d.last_seen_at?date(d.last_seen_at):"Belum terhubung ke server"}</p></div>{canManageDevices&&!d.revoked_at&&<Button type="button" size="sm" variant="outline" disabled={busy} onClick={()=>revoke(d.id)}>Cabut akses</Button>}</div>)}
    </div>
    <h4 className="text-sm font-semibold">Sinyal masuk (20 terbaru)</h4>
    {signals.isSuccess&&!signals.data.length&&<p className="text-sm text-slate-500">Belum ada sinyal.</p>}
    {(signals.data??[]).map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-2 rounded border bg-white p-2 text-sm">
      <div><strong>Rp {s.gross_idr.toLocaleString("id-ID")}</strong><p className="text-xs text-slate-600">{date(s.notice_at)} WIB · Belum terverifikasi</p></div><Button type="button" variant="outline" size="sm" disabled={disabled} onClick={()=>onPick(s.gross_idr,s.notice_at)}>Isi pencarian</Button>
    </div>)}
  </section>;
}
