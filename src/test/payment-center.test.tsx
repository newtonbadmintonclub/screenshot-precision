import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { PaymentCenter, paymentCenterAllowed } from "@/components/admin/PaymentCenter";

const mock = vi.hoisted(() => ({
  config: { environment: "staging", url: "https://omezqvllcreewpcguftp.supabase.co" },
  from: vi.fn(), rpc: vi.fn(), filters: [] as unknown[][],
}));
vi.mock("@/lib/newton-db",()=>({newtonDbConfig:()=>mock.config}));
vi.mock("@/lib/newton-client",()=>({supabase:{from:mock.from,rpc:mock.rpc}}));
vi.mock("@/components/admin/BookingPanel",()=>({BookingPanel:({scope,initialTarget}:{scope:string;initialTarget?:{kind:string;value:string}})=><div>Booking {scope}{initialTarget&&<span>Fokus {initialTarget.kind}: {initialTarget.value}</span>}</div>}));
vi.mock("@/components/admin/GoPayNoticeMatch",()=>({GoPayNoticeMatch:({onSelectCode}:{onSelectCode:(code:string)=>void})=><button onClick={()=>onSelectCode("NBC-001")}>Pilih kandidat uji</button>}));
vi.mock("@/components/admin/RefundPanel",()=>({RefundPanel:()=> <div>Refund booking uji</div>}));

function setup(){
  const data:Record<string,unknown>={
    newton_gopay_receipts:[{booking_id:"b1",transaction_id:"REF-0001",gross_idr:20000,merchant_time:"2026-12-30T10:00:00Z"}],
    newton_gopay_exceptions:[{booking_id:"b2",transaction_id:"REF-0002",gross_idr:1000,merchant_time:"2026-12-30T10:00:00Z",category:"duplicate",status:"pending_review"}],
    bookings:[{id:"b1",code:"NBC-001"},{id:"b2",code:"NBC-002"}],
  };
  mock.from.mockImplementation((table:string)=>{
    const chain={
      select:()=>chain,
      eq:(...args:unknown[])=>{mock.filters.push([table,...args]);return chain;},
      in:(...args:unknown[])=>{mock.filters.push([table,...args]);return chain;},
      order:()=>chain, range:()=>chain,
      then:(resolve:(value:unknown)=>void)=>Promise.resolve({data:data[table]??[],error:null,count:1}).then(resolve),
    };
    return chain;
  });
  const client=new QueryClient({defaultOptions:{queries:{retry:false}}});
  return render(<QueryClientProvider client={client}><PaymentCenter/></QueryClientProvider>);
}
afterEach(()=>{cleanup();vi.clearAllMocks();mock.filters.length=0;mock.config={environment:"staging",url:"https://omezqvllcreewpcguftp.supabase.co"};});
describe("Payment Center",()=>{
  it("allows pinned staging and canonical production, blocks production preview",()=>{
    const prod={environment:"production",url:"https://urijsqkxagpmxxmfhwcv.supabase.co"};
    expect(paymentCenterAllowed(prod,"newtonbadmintonclub.my.id")).toBe(true);
    expect(paymentCenterAllowed(prod,"preview.vercel.app")).toBe(false);
    expect(paymentCenterAllowed(mock.config,"localhost")).toBe(true);
    expect(paymentCenterAllowed({...mock.config,url:prod.url},"localhost")).toBe(false);
  });
  it("blocks production preview before any queries or payment calls",async()=>{
    mock.config={environment:"production",url:"https://urijsqkxagpmxxmfhwcv.supabase.co"};
    setup();
    expect(await screen.findByRole("alert")).toHaveTextContent("hanya tersedia");
    expect(mock.from).not.toHaveBeenCalled();
    expect(mock.rpc).not.toHaveBeenCalled();
  });
  it("links QRIS candidate to exact booking and navigates refund, history, and exceptions without performing writes",async()=>{
    setup();
    fireEvent.click(await screen.findByText("Pilih kandidat uji"));
    expect(screen.getByText("Fokus code: NBC-001")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:/^Refund$/}));
    expect(screen.getByText("Refund booking uji")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:"Riwayat Pembayaran"}));
    expect(await screen.findByText("REF-0001")).toBeVisible();
    expect(screen.getByText("Booking paid")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:/^Buka rekonsiliasi$/}));
    expect(await screen.findByText("REF-0002")).toBeVisible();
    expect(screen.getByText("Fokus id: b1")).toBeVisible();
    fireEvent.click(screen.getByRole("button",{name:"Tinjau booking"}));
    expect(screen.getByText("Fokus id: b2")).toBeVisible();
    expect(mock.rpc).not.toHaveBeenCalled();
  });
});
