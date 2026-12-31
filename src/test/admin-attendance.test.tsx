import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MatchmakingPanel } from "@/components/admin/MatchmakingPanel";

const mock = vi.hoisted(() => ({
  from: vi.fn(),
  players: [
    { id: "p1", code: "NBC-001", player_name: "Andi Uji", whatsapp: "080001", level: "Beginner", created_at: "2026-12-30" },
    { id: "p2", code: "NBC-002", player_name: "Budi Uji", whatsapp: "080002", level: "Intermediate", created_at: "2026-12-30" },
  ],
  attendance: [{ id: "a1", event_id: "e1", booking_id: "p1", status: "checked_in", checked_in_at: "2026-12-30T11:00:00Z" }],
}));
vi.mock("@/lib/newton-client", () => ({
  supabase: { from: mock.from },
}));

afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Menu Absensi tanpa tiket", () => {
  it("shows confirmed names, filters presence, and does not load match plans", async () => {
    const data: Record<string, unknown> = {
      events: [{ id: "e1", title: "Mabar Uji", starts_at: "2026-12-30T10:00:00Z", venue: "GOR Uji", courts: [] }],
      bookings: mock.players,
      event_attendance: mock.attendance,
    };
    const bookingFilters: unknown[][] = [];
    mock.from.mockImplementation((table: string) => {
      const chain = {
        select: () => chain,
        eq: (...args: unknown[]) => { if (table === "bookings") bookingFilters.push(args); return chain; },
        order: () => chain,
        then: (resolve: (value: unknown) => void) => Promise.resolve({ data: data[table] ?? [], error: null }).then(resolve),
      };
      return chain;
    });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<QueryClientProvider client={client}><MatchmakingPanel mode="attendance" /></QueryClientProvider>);
    await screen.findByRole("option", { name: /Mabar Uji/ });
    fireEvent.change(screen.getByLabelText("Pilih jadwal mabar"), { target: { value: "e1" } });
    expect(await screen.findByText("Andi Uji")).toBeVisible();
    expect(screen.getByText("Budi Uji")).toBeVisible();
    expect(bookingFilters).toContainEqual(["status", "confirmed"]);
    expect(screen.queryByText("Simpan jadwal pertandingan")).toBeNull();
    expect(mock.from.mock.calls.some(([table]) => table === "event_match_plans")).toBe(false);
    fireEvent.change(screen.getByLabelText("Filter kehadiran"), { target: { value: "present" } });
    expect(screen.queryByText("Budi Uji")).toBeNull();
    expect(screen.getByText("Andi Uji")).toBeVisible();
    fireEvent.change(screen.getByLabelText("Filter kehadiran"), { target: { value: "all" } });
    fireEvent.change(screen.getByLabelText("Cari pemain"), { target: { value: "Budi" } });
    expect(screen.queryByText("Andi Uji")).toBeNull();
    expect(screen.getByText("Budi Uji")).toBeVisible();
    client.clear();
  });
});
