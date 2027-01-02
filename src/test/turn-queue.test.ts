import { describe, expect, it } from "vitest";
import { nextOnCourt, playerTurn, turnStates, turnSummary, type QueueMatch } from "@/lib/turn-queue";

const m = (id: string, match_no: number, court: string, status: string): QueueMatch => ({ id, match_no, court, status });

describe("giliran main", () => {
  const queue = [
    m("a1", 1, "Lapangan A", "in_progress"),
    m("b1", 2, "Lapangan B", "completed"),
    m("a2", 3, "Lapangan A", "planned"),
    m("b2", 4, "Lapangan B", "planned"),
    m("a3", 5, "Lapangan A", "planned"),
  ];

  it("the match after the one being played on a court is told to get ready, one match away", () => {
    expect(turnStates(queue).get("a2")).toEqual({ state: "ready", ahead: 1 });
  });
  it("a later match on that court keeps waiting, two matches away", () => {
    expect(turnStates(queue).get("a3")).toEqual({ state: "waiting", ahead: 2 });
  });
  it("on a free court the next match is ready with nothing ahead", () => {
    expect(turnStates(queue).get("b2")).toEqual({ state: "ready", ahead: 0 });
  });
  it("finishing a match calls the next planned match on the same court", () => {
    expect(nextOnCourt(queue, "Lapangan A")?.id).toBe("a2");
    expect(nextOnCourt(queue, "Lapangan C")).toBeUndefined();
  });
  it("a player sees the match being played before a later one, and nothing once all are done", () => {
    expect(playerTurn(queue, ["a3", "a1"])?.match.id).toBe("a1");
    expect(playerTurn(queue, ["a3", "b2"])?.turn.state).toBe("ready");
    expect(playerTurn(queue, ["b1"])).toBeNull();
  });
  it("the WhatsApp summary lists who is playing and who gets ready per court", () => {
    const text = turnSummary("MABAR SABTU", queue, (id) => id.toUpperCase());
    expect(text).toContain("Sedang main:\n• Lapangan A: A1 (Partai 1)");
    expect(text).toContain("Bersiap berikutnya:\n• Lapangan A: A2 (Partai 3)\n• Lapangan B: B2 (Partai 4)");
    expect(text).not.toContain("A3");
  });
});
