import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { AdminRolesPanel, adminRoleEnvironmentAllowed } from "@/components/admin/AdminRolesPanel";

const mock=vi.hoisted(()=>({
  rpc:vi.fn(),
  owner:"00000000-0000-4000-8000-000000000001",
  player:"00000000-0000-4000-8000-000000000002",
  failAudit:false,
}));
vi.mock("@/lib/newton-client",()=>({supabase:{rpc:mock.rpc}}));
function setup(){
  mock.rpc.mockImplementation(async(name:string,args?:unknown)=>{
    if(name==="admin_list_role_accounts")return{data:{count:1,items:[{id:mock.owner,email:"owner@example.test",confirmed:true,role:"superadmin"}]},error:null};
    if(name==="admin_list_role_audit")return mock.failAudit?{data:null,error:{message:"blocked"}}:{data:[],error:null};
    if(name==="admin_lookup_role_account")return{data:{id:mock.player,email:"player@example.test",confirmed:true,role:"player"},error:null};
    if(name==="admin_set_role_account"||name==="admin_set_scoped_role")return{data:"changed",error:null};
    throw new Error("unexpected RPC "+name+String(args));
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><AdminRolesPanel actorId={mock.owner}/></QueryClientProvider>);
}
afterEach(()=>{cleanup();vi.clearAllMocks();mock.failAudit=false;});
describe("Admin role management",()=>{
  it("blocks production-connected preview while allowing the pinned staging database",()=>{
    const prod={environment:"production",url:"https://urijsqkxagpmxxmfhwcv.supabase.co"};
    expect(adminRoleEnvironmentAllowed(prod,"preview.vercel.app")).toBe(false);
    expect(adminRoleEnvironmentAllowed(prod,"newtonbadmintonclub.my.id")).toBe(true);
    expect(adminRoleEnvironmentAllowed({environment:"staging",url:"https://omezqvllcreewpcguftp.supabase.co"},"localhost")).toBe(true);
    expect(adminRoleEnvironmentAllowed({environment:"staging",url:prod.url},"localhost")).toBe(false);
  });
  it("protects the owner and requires a reason plus explicit confirmation before granting full admin",async()=>{
    setup();
    expect(await screen.findByText("Akun dilindungi")).toBeVisible();
    expect(screen.queryByText("Cabut akses Admin")).toBeNull();
    fireEvent.change(screen.getByLabelText("Email akun"),{target:{value:"player@example.test"}});
    fireEvent.click(screen.getByRole("button",{name:"Cari akun"}));
    fireEvent.click(await screen.findByRole("button",{name:"Berikan akses Admin"}));
    fireEvent.change(screen.getByLabelText("Role tujuan"),{target:{value:"admin"}});
    const submit=screen.getByRole("button",{name:"Konfirmasi pemberian akses"});
    expect(submit).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Alasan perubahan"),{target:{value:"Tugas operasional uji"}});
    expect(submit).toBeDisabled();
    fireEvent.click(screen.getByRole("checkbox"));
    expect(submit).toBeEnabled();
    fireEvent.click(submit);
    expect(await screen.findByText(/Hak akses berhasil diperbarui/)).toBeVisible();
    expect(mock.rpc).toHaveBeenCalledWith("admin_set_role_account",{_user_id:mock.player,_grant_admin:true,_reason:"Tugas operasional uji"});
  });
  it("defaults to the least privileged finance role and uses the scoped RPC",async()=>{
    setup();
    await screen.findByText("Akun dilindungi");
    fireEvent.change(screen.getByLabelText("Email akun"),{target:{value:"player@example.test"}});
    fireEvent.click(screen.getByRole("button",{name:"Cari akun"}));
    fireEvent.click(await screen.findByRole("button",{name:"Berikan akses Admin"}));
    expect(screen.getByLabelText("Role tujuan")).toHaveValue("finance");
    fireEvent.change(screen.getByLabelText("Alasan perubahan"),{target:{value:"Tugas keuangan uji"}});
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button",{name:"Konfirmasi pemberian akses"}));
    expect(await screen.findByText(/Hak akses berhasil diperbarui/)).toBeVisible();
    expect(mock.rpc).toHaveBeenCalledWith("admin_set_scoped_role",{_user_id:mock.player,_scope:"finance",_reason:"Tugas keuangan uji"});
    expect(mock.rpc.mock.calls.some(([name])=>name==="admin_set_role_account")).toBe(false);
  });
  it("blocks role changes if role audit cannot be read",async()=>{
    mock.failAudit=true;setup();
    expect(await screen.findByText(/Semua perubahan diblokir/)).toBeVisible();
    expect(screen.getByRole("button",{name:"Cari akun"})).toBeDisabled();
    expect(mock.rpc.mock.calls.some(([name])=>name==="admin_set_role_account")).toBe(false);
  });
});
