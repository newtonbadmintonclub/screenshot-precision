import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BookingPanel } from "@/components/admin/BookingPanel";

const mock=vi.hoisted(()=>({from:vi.fn(),rpc:vi.fn(),filters:[] as unknown[][]}));
vi.mock("@/lib/newton-client",()=>({supabase:{from:mock.from,rpc:mock.rpc}}));
vi.mock("@/lib/newton-db",()=>({isGoPaySimulation:()=>true}));

function setup(scope:"verification"|"reconciliation"|"paid",focus?:{kind:"code"|"id";value:string}){
  const booking={id:"b1",code:"NBC-001",event_id:"e1",user_id:"u1",player_name:"Pemain Uji",whatsapp:"08000",level:"Beginner",channel:"website",payment_method:"qris",payment_provider:"gopay_manual",status:"confirmed",amount:20000,created_at:"2026-12-30T10:00:00Z",updated_at:"2026-12-30T10:00:00Z",paid_at:"2026-12-30T10:00:00Z",events:null,booking_requests:[]};
  mock.from.mockImplementation((table:string)=>{
    const chain={
      select:()=>chain,eq:(...args:unknown[])=>{mock.filters.push([table,"eq",...args]);return chain;},
      not:(...args:unknown[])=>{mock.filters.push([table,"not",...args]);return chain;},
      or:(...args:unknown[])=>{mock.filters.push([table,"or",...args]);return chain;},
      order:()=>chain,range:()=>chain,
      then:(resolve:(value:unknown)=>void)=>Promise.resolve({data:table==="bookings"?[booking]:[],error:null,count:1}).then(resolve),
    };
    return chain;
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  render(<QueryClientProvider client={client}><BookingPanel scope={scope} {...(focus?{initialTarget:focus}:{})}/></QueryClientProvider>);
}
afterEach(()=>{cleanup();mock.filters.length=0;vi.clearAllMocks();});
describe("Payment Center booking scopes",()=>{
  it("focuses a QRIS candidate by exact booking code, not fuzzy search",async()=>{
    setup("verification",{kind:"code",value:"NBC-001"});
    expect(await screen.findByText("Pemain Uji")).toBeVisible();
    expect(mock.filters).toContainEqual(["bookings","eq","code","NBC-001"]);
    expect(mock.filters.some(row=>row[1]==="or")).toBe(false);
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it("limits reconciliation to GoPay and targets the exact booking ID",async()=>{
    setup("reconciliation",{kind:"id",value:"b1"});
    expect(await screen.findByText("Pemain Uji")).toBeVisible();
    expect(mock.filters).toContainEqual(["bookings","eq","payment_provider","gopay_manual"]);
    expect(mock.filters).toContainEqual(["bookings","eq","id","b1"]);
  });
  it("shows only bookings with payment timestamps and hides financial write controls in history",async()=>{
    setup("paid");
    expect(await screen.findByText("Pemain Uji")).toBeVisible();
    expect(mock.filters).toContainEqual(["bookings","not","paid_at","is",null]);
    fireEvent.click(screen.getByRole("button",{name:"Lihat booking NBC-001"}));
    expect(screen.getByRole("dialog")).toBeVisible();
    expect(screen.queryByText("Catat pembayaran")).toBeNull();
    expect(mock.rpc).not.toHaveBeenCalled();
  });
});
