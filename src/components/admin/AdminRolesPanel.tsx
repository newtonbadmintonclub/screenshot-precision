import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ShieldCheck, Search, Users, History, RefreshCw } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/lib/newton-client";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const accountSchema = z.object({id:z.string().uuid(),email:z.string().nullable(),confirmed:z.boolean(),role:z.enum(["superadmin","admin","finance","mabar","membership","player"])});
const listSchema = z.object({count:z.number().int().nonnegative(),items:z.array(accountSchema).max(30)});
const changeSchema = z.enum(["changed","unchanged"]);
const auditSchema = z.array(z.object({id:z.string().uuid(),subject_id:z.string().uuid(),subject_email:z.string().nullable(),previous_role:z.enum(["admin","finance","mabar","membership","player"]),new_role:z.enum(["admin","finance","mabar","membership","player"]),reason:z.string(),created_at:z.string()})).max(30);
type Account = z.infer<typeof accountSchema>;
const ROLE_LABEL = {superadmin:"SuperAdmin", admin:"Admin Operasional", finance:"Admin Keuangan", mabar:"Admin Mabar", membership:"Admin Membership", player:"Pemain"} as const;

export function adminRoleEnvironmentAllowed(config:{environment:string;url:string},hostname:string) {
  if(config.environment==="production") return config.url==="https://urijsqkxagpmxxmfhwcv.supabase.co"&&["newtonbadmintonclub.my.id","www.newtonbadmintonclub.my.id"].includes(hostname);
  return ["staging","development"].includes(config.environment)&&config.url==="https://omezqvllcreewpcguftp.supabase.co";
}

export function AdminRolesPanel({actorId}:{actorId:string}) {
  const client=useQueryClient();
  const [page,setPage]=useState(0);
  const [email,setEmail]=useState("");
  const [selected,setSelected]=useState<Account|null>(null);
  const [desired,setDesired]=useState<Exclude<Account["role"],"superadmin">>("finance");
  const [reason,setReason]=useState("");
  const [confirmed,setConfirmed]=useState(false);
  const [notice,setNotice]=useState("");
  const list=useQuery({
    queryKey:["admin-role-accounts",actorId,page],
    queryFn:async()=>{
      const {data,error}=await supabase.rpc("admin_list_role_accounts",{_offset:page*30});
      if(error)throw error;
      return listSchema.parse(data);
    },
    retry:false,refetchInterval:15000,
  });
  const audit=useQuery({
    queryKey:["admin-role-audit",actorId],
    queryFn:async()=>{
      const {data,error}=await supabase.rpc("admin_list_role_audit");
      if(error)throw error;
      return auditSchema.parse(data);
    },retry:false,refetchInterval:15000,
  });
  const lookup=useMutation({
    mutationFn:async(value:string)=>{
      const {data,error}=await supabase.rpc("admin_lookup_role_account",{_email:value});
      if(error)throw error;
      return accountSchema.nullable().parse(data);
    },
  });
  const change=useMutation({
    mutationFn:async(input:{account:Account;reason:string;desired:Exclude<Account["role"],"superadmin">})=>{
      if(input.account.id===actorId||input.account.role==="superadmin")throw new Error("Akun pemilik tidak dapat diubah.");
      if(input.account.role==="player"&&!input.account.confirmed)throw new Error("Email Pemain belum terverifikasi.");
      const {data,error}=input.desired==="admin"||input.account.role==="admin"
        ? await supabase.rpc("admin_set_role_account",{_user_id:input.account.id,_grant_admin:input.desired==="admin",_reason:input.reason})
        : await supabase.rpc("admin_set_scoped_role",{_user_id:input.account.id,_scope:input.desired,_reason:input.reason});
      if(error)throw error;
      return changeSchema.parse(data);
    },
    onSuccess:async(result)=>{
      setNotice(result==="changed"?"Hak akses berhasil diperbarui dan perubahan tercatat.":"Hak akses sudah sesuai; tidak ada perubahan.");
      setSelected(null);setReason("");setConfirmed(false);lookup.reset();
      await Promise.all([client.invalidateQueries({queryKey:["admin-role-accounts",actorId]}),client.invalidateQueries({queryKey:["admin-role-audit",actorId]}),client.invalidateQueries({queryKey:["admin-access-level"]})]);
    },
  });
  function pick(account:Account) {
    if(account.role==="superadmin"||account.id===actorId||change.isPending)return;
    setSelected(account);setDesired(account.role==="player"?"finance":"player");setReason("");setConfirmed(false);setNotice("");change.reset();
  }
  const canChange=selected&&selected.role!=="superadmin"&&selected.id!==actorId&&
    (desired==="player"||selected.confirmed)&&desired!==selected.role&&reason.trim().length>=5&&reason.trim().length<=300&&confirmed&&!change.isPending;
  const accessError=list.isError||audit.isError;
  return <div className="space-y-5">
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardContent className="flex items-start gap-3 p-4"><span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#0F2544] text-white"><ShieldCheck/></span><div><h2 className="font-bold text-[#0F2544]">Manajemen hak akses</h2><p className="mt-1 text-sm text-slate-600">Hanya SuperAdmin dapat memberikan atau mencabut akses Admin. Akun pemilik dilindungi; Admin Operasional memiliki akses operasional klub yang luas.</p><Badge variant="outline" className="mt-2 border-teal-200 bg-teal-50 text-teal-900">SuperAdmin</Badge></div></CardContent></Card>
    {accessError&&<p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">Data hak akses tidak dapat dimuat. Semua perubahan diblokir sampai akses SuperAdmin dapat diperiksa kembali.</p>}
    {notice&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-900">{notice}</p>}
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardHeader className="flex flex-row items-center justify-between gap-2"><div><CardTitle className="flex items-center gap-2 text-lg text-[#0F2544]"><Users className="h-5 w-5"/>Daftar Admin</CardTitle><p className="mt-1 text-xs text-slate-600">{list.data?.count??"—"} akun Admin termasuk pemilik</p></div><Button size="sm" variant="outline" disabled={list.isFetching||change.isPending} onClick={()=>void list.refetch()}><RefreshCw className="mr-2 h-4 w-4"/>Perbarui</Button></CardHeader><CardContent>
      {list.isLoading?<p role="status">Memuat akun…</p>:list.isError?<p>Daftar belum tersedia.</p>:list.data?.items.map(account=><div key={account.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 p-3"><div className="min-w-0"><p className="break-all font-semibold text-slate-800">{account.email??"Email tidak tersedia"}</p><p className="mt-1 text-xs text-slate-600">{ROLE_LABEL[account.role]} · {account.confirmed?"Email terverifikasi":"Email belum terverifikasi"}</p></div>{account.role==="superadmin"||account.id===actorId?<Badge variant="outline">Akun dilindungi</Badge>:<Button size="sm" variant="outline" disabled={accessError||change.isPending} onClick={()=>pick(account)}>Ubah / cabut akses</Button>}</div>)}
      {list.data&&<div className="mt-3 flex items-center justify-between gap-2 text-xs text-slate-600"><span>Halaman {page+1}</span><div className="flex gap-2"><Button size="sm" variant="outline" disabled={page===0||list.isFetching||change.isPending} onClick={()=>setPage(p=>p-1)}>Sebelumnya</Button><Button size="sm" variant="outline" disabled={(page+1)*30>=list.data.count||list.isFetching||change.isPending} onClick={()=>setPage(p=>p+1)}>Berikutnya</Button></div></div>}
    </CardContent></Card>
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="text-lg text-[#0F2544]">Cari akun Pemain</CardTitle><p className="text-sm text-slate-600">Cari berdasarkan email lengkap. Akun harus terdaftar dan terverifikasi sebelum diberi peran Admin.</p></CardHeader><CardContent className="space-y-3">
      <form className="flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();if(!accessError&&!lookup.isPending&&!change.isPending){setSelected(null);lookup.mutate(email.trim());}}}><input type="email" required maxLength={254} value={email} disabled={lookup.isPending||change.isPending} onChange={e=>{setEmail(e.target.value);lookup.reset();setSelected(null);}} aria-label="Email akun" placeholder="Email akun terdaftar" className="h-10 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm"/><Button type="submit" disabled={accessError||lookup.isPending||change.isPending||list.isLoading||audit.isLoading}><Search className="mr-2 h-4 w-4"/>Cari akun</Button></form>
      {lookup.isError&&<p role="alert" className="text-sm text-red-800">Pencarian gagal. Periksa kembali akses dan email.</p>}
      {lookup.isSuccess&&!lookup.data&&<p className="text-sm text-slate-600">Akun tidak ditemukan.</p>}
      {lookup.data&&<div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3"><div><p className="break-all font-semibold">{lookup.data.email}</p><p className="text-xs text-slate-600">{ROLE_LABEL[lookup.data.role]} · {lookup.data.confirmed?"Terverifikasi":"Belum terverifikasi"}</p></div>{lookup.data.role==="superadmin"||lookup.data.id===actorId?<Badge variant="outline">Akun dilindungi</Badge>:<Button disabled={accessError||change.isPending||(!lookup.data.confirmed&&lookup.data.role==="player")} onClick={()=>pick(lookup.data!)} size="sm" variant="outline">{lookup.data.role==="player"?"Berikan akses Admin":"Ubah / cabut akses"}</Button>}</div>}
    </CardContent></Card>
    {selected&&<Card className="rounded-2xl border-amber-200 bg-amber-50 shadow-sm"><CardHeader><CardTitle className="text-lg text-amber-950">Konfirmasi perubahan hak akses</CardTitle></CardHeader><CardContent><form className="space-y-3" onSubmit={e=>{e.preventDefault();if(canChange&&!accessError)change.mutate({account:selected,reason:reason.trim(),desired});}}><p className="break-all text-sm font-semibold">{selected.email}</p><label className="block text-sm">Role tujuan<select aria-label="Role tujuan" className="mt-1 block w-full rounded-lg border bg-white p-2" value={desired} disabled={change.isPending} onChange={e=>{setDesired(e.target.value as typeof desired);setConfirmed(false);}}>{(selected.role==="admin"?["player"]:selected.role==="player"?["finance","mabar","membership","admin"]:["player","finance","mabar","membership"].filter(r=>r!==selected.role)).map(r=><option key={r} value={r}>{ROLE_LABEL[r as keyof typeof ROLE_LABEL]}</option>)}</select></label><p className="text-sm text-amber-900">{desired==="admin"?"Admin Operasional membuka akses seluruh operasional klub.":desired==="player"?"Hak Admin dicabut tanpa menghapus akun atau riwayat Pemain.":"Akses terbatas pada modul "+ROLE_LABEL[desired]+". Untuk pindah ke Admin penuh, cabut role khusus terlebih dahulu."}</p><label className="block text-sm">Alasan perubahan<textarea required minLength={5} maxLength={300} value={reason} disabled={change.isPending} onChange={e=>setReason(e.target.value)} className="mt-1 block w-full rounded-lg border border-amber-200 bg-white p-2" placeholder="Catatan operasional, jangan masukkan informasi rahasia."/></label><label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={change.isPending} onChange={e=>setConfirmed(e.target.checked)}/>Saya memahami dampak perubahan akses ini.</label>{change.isError&&<p role="alert" className="text-sm text-red-800">Perubahan ditolak server. Pastikan akses SuperAdmin, status akun dan alasan valid.</p>}<div className="flex gap-2"><Button type="submit" disabled={!canChange||accessError||list.isLoading||audit.isLoading} className={selected.role==="admin"?"bg-red-700 hover:bg-red-800":"bg-[#0F2544]"}>{change.isPending?"Memproses…":desired==="player"?"Konfirmasi pencabutan":"Konfirmasi pemberian akses"}</Button><Button type="button" variant="outline" disabled={change.isPending} onClick={()=>setSelected(null)}>Batal</Button></div></form></CardContent></Card>}
    <Card className="rounded-2xl border-slate-200 bg-white shadow-sm"><CardHeader><CardTitle className="flex items-center gap-2 text-lg text-[#0F2544]"><History className="h-5 w-5"/>Riwayat perubahan role</CardTitle><p className="text-xs text-slate-600">30 perubahan terbaru, dicatat server.</p></CardHeader><CardContent>{audit.isLoading?<p role="status">Memuat riwayat…</p>:audit.isError?<p className="text-sm text-red-800">Riwayat gagal dimuat.</p>:audit.data?.length?audit.data.map(item=><div key={item.id} className="border-t border-slate-100 py-3 first:border-0"><p className="break-all text-sm font-semibold">{item.subject_email??item.subject_id}</p><p className="text-xs text-slate-600">{ROLE_LABEL[item.previous_role]} → {ROLE_LABEL[item.new_role]} · {new Date(item.created_at).toLocaleString("id-ID",{timeZone:"Asia/Jakarta"})} WIB</p><p className="mt-1 text-sm text-slate-700">{item.reason}</p></div>):<p className="text-sm text-slate-600">Belum ada perubahan role.</p>}</CardContent></Card>
    <p className="text-sm text-slate-600">Role khusus bersifat eksklusif dan tidak memberikan izin Admin Operasional. Perubahan berlaku pada server.</p>
  </div>;
}
