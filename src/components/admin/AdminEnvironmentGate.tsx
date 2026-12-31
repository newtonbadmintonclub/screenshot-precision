import { useEffect, useState, type ReactNode } from "react";
import { newtonDbConfig } from "@/lib/newton-db";
import { adminRoleEnvironmentAllowed } from "./AdminRolesPanel";

/** Never mount admin screens or their data queries on a live-connected preview. */
export function AdminEnvironmentGate({children}:{children:ReactNode}) {
  const [allowed,setAllowed]=useState<boolean|null>(null);
  useEffect(()=>{
    try {setAllowed(adminRoleEnvironmentAllowed(newtonDbConfig(),window.location.hostname));}
    catch {setAllowed(false);}
  },[]);
  if(allowed===null)return <p role="status" className="p-8 text-sm text-slate-600">Memeriksa lingkungan Admin…</p>;
  if(!allowed)return <section role="alert" className="mx-auto max-w-xl p-8"><h1 className="text-lg font-bold text-[#0F2544]">Akses Admin diblokir</h1><p className="mt-2 text-sm text-slate-600">Dashboard Admin hanya tersedia di domain resmi atau staging Newton BC yang terisolasi.</p></section>;
  return <>{children}</>;
}
