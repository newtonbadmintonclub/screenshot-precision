const TZ = "Asia/Jakarta";

export function formatRp(value: number) {
  return "Rp " + Math.round(value || 0).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function part(iso: string, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat("id-ID", { ...options, timeZone: TZ }).format(new Date(iso)).replace(".", "");
}

export function dayParts(iso: string) {
  return {
    day: part(iso, { day: "numeric" }),
    month: part(iso, { month: "short" }),
    weekday: part(iso, { weekday: "long" }),
  };
}

export function longDate(iso: string) {
  return part(iso, { weekday: "long", day: "numeric", month: "long" });
}

export function slotsLeft(filled: number, quotaMax: number) {
  const remaining = Math.max(0, quotaMax - filled);
  return { remaining, isFull: remaining === 0, share: quotaMax > 0 ? Math.min(1, filled / quotaMax) : 0 };
}

const STATUS: Record<string, string> = {
  awaiting_payment: "Menunggu pembayaran",
  confirmed: "Terkonfirmasi",
  pending_verification: "Menunggu verifikasi",
  waiting_list: "Waiting list",
  cancel_requested: "Batal diajukan",
  swap_requested: "Oper slot diajukan",
  cancelled: "Dibatalkan",
};

export function statusLabel(status: string) {
  return STATUS[status] ?? "Diproses";
}
