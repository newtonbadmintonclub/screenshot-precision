import { describe, it, expect } from "vitest";
import { confirmationWhatsApp } from "@/lib/mabar-confirmation";

const item = {
  playerName: "Pemain Uji", whatsapp: "0812 3456 7890", code: "NBC-TEST", amount: 20000,
  event: { title: "Fun Mabar", starts_at: "2027-01-02T12:00:00Z", venue: "Galaxy Arena", time_slots: "19:00–21:00", maps_url: "https://example.com/maps" },
};
describe("Mabar confirmation WhatsApp", () => {
  it("normalizes local number and includes exact details without issuing a ticket", () => {
    const result = confirmationWhatsApp(item)!;
    expect(result.url).toContain("https://wa.me/6281234567890?text=");
    expect(result.message).toContain("Berhasil".toLowerCase());
    expect(result.message).toContain(item.event.title);
    expect(result.message).toContain(item.code);
    expect(result.message).toContain("20.000");
    expect(result.message).toContain("tidak perlu tiket");
  });
  it("rejects an invalid destination", () => expect(confirmationWhatsApp({...item, whatsapp: "invalid"})).toBeNull());
});
