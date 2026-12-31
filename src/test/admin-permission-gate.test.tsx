import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { AdminEnvironmentGate } from "@/components/admin/AdminEnvironmentGate";
import { scopedMenus, isScopedRole } from "@/components/admin/ScopedAdminHub";
const state=vi.hoisted(()=>({env:"production",url:"https://urijsqkxagpmxxmfhwcv.supabase.co"}));
vi.mock("@/lib/newton-db",()=>({newtonDbConfig:()=>({environment:state.env,url:state.url})}));
vi.mock("@/lib/newton-client",()=>({supabase:{}}));
afterEach(()=>{cleanup();state.env="production";state.url="https://urijsqkxagpmxxmfhwcv.supabase.co";});
describe("ADM-03C environment and module isolation",()=>{
 it("does not mount admin data components on live-connected preview",async()=>{
  const child=vi.fn(()=> <p>Protected admin data</p>);const Child=child;
  render(<AdminEnvironmentGate><Child/></AdminEnvironmentGate>);
  expect(await screen.findByRole("alert")).toHaveTextContent("Akses Admin diblokir");
  expect(child).not.toHaveBeenCalled();
 });
 it("mounts only with isolated staging config",async()=>{
  state.env="staging";state.url="https://omezqvllcreewpcguftp.supabase.co";
  render(<AdminEnvironmentGate><p>Protected admin data</p></AdminEnvironmentGate>);
  expect(await screen.findByText("Protected admin data")).toBeVisible();
 });
 it("rejects staging label on production database",async()=>{
  state.env="staging";
  render(<AdminEnvironmentGate><p>Protected admin data</p></AdminEnvironmentGate>);
  expect(await screen.findByRole("alert")).toBeVisible();
  expect(screen.queryByText("Protected admin data")).toBeNull();
 });
 it("limited roles cannot navigate to another module",()=>{
  expect(scopedMenus("finance")).toEqual(["Payment Center","Laporan Pembayaran"]);
  expect(scopedMenus("mabar")).toEqual(["Jadwal Mabar","Absensi","Matchmaking"]);
  expect(scopedMenus("membership")).toEqual(["Membership"]);
  for(const role of ["admin","superadmin","player",null,"unknown"])expect(isScopedRole(role)).toBe(false);
 });
});
