import { useGlobalSearchParams } from "expo-router";

import type { ListEventsOutput } from "./api.gen";

/**
 * Sample-data mode for store screenshots: a link with `?lovable-sample-data=1` turns it on and
 * `=0` turns it off. Held in memory only, so a restart turns it off; writes are never touched.
 */
let on = false;

/** Reads the link's switch and reports whether screens should show made-up records. */
export function useSampleData(): boolean {
  const { "lovable-sample-data": flag } = useGlobalSearchParams<{ "lovable-sample-data"?: string }>();
  if (!__DEV__) return false;
  if (flag === "1") on = true;
  if (flag === "0") on = false;
  return on;
}

const venue = {
  venue: "Galaxy Badminton Arena",
  address: "Jl. Contoh No. 5, Kota Malang",
  mapsUrl: "https://example.com/maps",
};

/** A day `days` from now at `hour`:00 in Asia/Jakarta (UTC+7). */
function upcoming(days: number, hour: number): string {
  const day = new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
  return new Date(`${day}T${String(hour).padStart(2, "0")}:00:00+07:00`).toISOString();
}

export async function sampleEvents(): Promise<ListEventsOutput> {
  const session = (n: number, title: string, eventType: string, days: number, timeSlots: string, filled: number, quotaMax: number, price: number) => ({
    id: `00000000-0000-4000-8000-00000000000${n}`,
    title,
    eventType,
    startsAt: upcoming(days, 19),
    timeSlots,
    ...venue,
    price,
    quotaMax,
    filled,
    waitlist: 0,
  });
  return {
    events: [
      session(1, "Fun Mabar Rabu", "Fun Mabar", 2, "19.00 – 22.00 WIB", 17, 24, 20000),
      session(2, "Fun Mabar Sabtu", "Fun Mabar", 5, "18.00 – 21.00 WIB", 9, 24, 20000),
      session(3, "Sparring Intermediate", "Sparring", 7, "19.00 – 22.00 WIB", 12, 16, 25000),
      session(4, "Fun Mabar Rabu", "Fun Mabar", 9, "19.00 – 22.00 WIB", 4, 24, 20000),
      session(5, "Mini Turnamen Ganda", "Turnamen", 12, "08.00 – 13.00 WIB", 20, 32, 35000),
      session(6, "Fun Mabar Sabtu", "Fun Mabar", 14, "18.00 – 21.00 WIB", 2, 24, 20000),
    ],
  };
}
