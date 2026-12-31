import { createServerFn } from "@tanstack/react-start";
import { createClient } from "@supabase/supabase-js";
import type { NewtonDatabase } from "@/lib/newton-schema";
import { lifecycleColumnsMissing } from "./event-lifecycle";
import { keyFetch, newtonDbConfig } from "./newton-db";

function publicClient() {
  const { url, publishableKey } = newtonDbConfig();
  return createClient<NewtonDatabase>(url, publishableKey, {
    auth: { storage: undefined, persistSession: false, autoRefreshToken: false },
    global: { fetch: keyFetch(publishableKey) },
  });
}

export type PublicEvent = {
  id: string;
  title: string;
  event_type: string;
  starts_at: string;
  time_slots: string;
  courts: string[];
  venue: string;
  address: string;
  maps_url: string;
  price: number;
  quota_max: number;
  is_featured: boolean;
  image_url: string | null;
  image_path: string | null;
  filled: number;
  waitlist: number;
};

export const listEvents = createServerFn({ method: "GET" }).handler(async (): Promise<PublicEvent[]> => {
  const sb = publicClient();
  const since = new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString();
  const findEvents = (lifecycle: boolean) => {
    const q = sb.from("events")
      .select("id,title,event_type,starts_at,time_slots,courts,venue,address,maps_url,price,quota_max,is_featured,image_url,image_path")
      .gte("starts_at", since).order("starts_at", { ascending: true });
    return lifecycle ? q.eq("status", "active").is("deleted_at", null) : q;
  };
  let [result, { data: quota, error: qErr }] = await Promise.all([findEvents(true), sb.rpc("event_quota")]);
  if (lifecycleColumnsMissing(result.error)) result = await findEvents(false);
  const {data:events,error}=result;
  if (error) throw new Error(error.message);
  if (qErr) throw new Error(qErr.message);
  const byId = new Map((quota ?? []).map((q) => [q.event_id, q]));
  return (events ?? []).map((e) => ({
    ...e,
    filled: byId.get(e.id)?.filled ?? 0,
    waitlist: byId.get(e.id)?.waitlist ?? 0,
  }));
});

export type PublicProduct = NewtonDatabase["public"]["Tables"]["products"]["Row"];

export const listProducts = createServerFn({ method: "GET" }).handler(async (): Promise<PublicProduct[]> => {
  const sb = publicClient();
  const { data, error } = await sb.from("products").select("*").order("sort_order");
  if (error) throw new Error(error.message);
  return data ?? [];
});
