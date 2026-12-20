import { afterEach, describe, it, vi, expect } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AttendanceScanner } from "../components/admin/AttendanceScanner";

const player = { id: "one", code: "NBC-123ABC", player_name: "Pemain Uji" };
function setup(checked: string[] = []) {
  const onCheckIn = vi.fn(async (_id: string) => {});
  const view = render(
    <AttendanceScanner
      players={[player]}
      checked={new Set(checked)}
      busy={false}
      onCheckIn={onCheckIn}
    />,
  );
  return { ...view, onCheckIn };
}
function enter(code: string) {
  fireEvent.change(screen.getByLabelText("Kode tiket"), { target: { value: code } });
  fireEvent.click(screen.getByText("Periksa"));
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});
describe("Absensi QR", () => {
  it("matches an exact code and requires confirmation", async () => {
    const { onCheckIn } = setup();
    enter(" nbc-123abc ");
    expect(onCheckIn).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Catat hadir"));
    expect(await screen.findByText(/tercatat hadir/)).toBeVisible();
    expect(onCheckIn).toHaveBeenCalledWith("one");
  });
  it("rejects other sessions and arbitrary URLs", () => {
    setup();
    for (const value of ["NBC-123", "NBC-999999", "https://example.com/NBC-123ABC"]) {
      enter(value);
      expect(screen.queryByText("Catat hadir")).toBeNull();
    }
  });
  it("prevents duplicate attendance", () => {
    setup(["one"]);
    enter(player.code);
    expect(screen.getByText(/sudah hadir/)).toBeVisible();
    expect(screen.queryByText("Catat hadir")).toBeNull();
  });
  it("stops camera after QR detection before writing anything", async () => {
    const stop = vi.fn();
    vi.stubGlobal(
      "BarcodeDetector",
      class {
        static async getSupportedFormats() {
          return ["qr_code"];
        }
        async detect() {
          return [{ rawValue: player.code }];
        }
      },
    );
    vi.stubGlobal("navigator", {
      mediaDevices: { getUserMedia: async () => ({ getTracks: () => [{ stop }] }) },
    });
    vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    const { onCheckIn } = setup();
    fireEvent.click(screen.getByText("Pindai QR"));
    expect(await screen.findByText("Catat hadir")).toBeVisible();
    expect(stop).toHaveBeenCalled();
    expect(onCheckIn).not.toHaveBeenCalled();
  });
  it("keeps manual entry when camera support is missing", async () => {
    vi.stubGlobal("BarcodeDetector", undefined);
    setup();
    fireEvent.click(screen.getByText("Pindai QR"));
    expect(await screen.findByLabelText("Kode tiket")).toBeVisible();
  });
});
