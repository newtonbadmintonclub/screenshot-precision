import { createClient } from "npm:@supabase/supabase-js@2.119.2";
import { hasSchedulerToken } from "../_shared/social-worker-auth.ts";

type DuePublication = {
  id: string;
  content_id: string;
  account_id: string;
  platform: "instagram" | "tiktok";
  scheduled_at: string;
  caption: string;
};

const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") {
    return Response.json({ error: "Method not allowed" }, { status: 405 });
  }

  if (!hasSchedulerToken(req.headers.get("x-newton-scheduler-token"), Deno.env.get("SOCIAL_SCHEDULER_TOKEN"))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const refreshResponse = await fetch(`${supabaseUrl}/functions/v1/social-oauth`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${serviceRoleKey}` },
      body: JSON.stringify({ action: "refresh-due" }),
    });
    const refreshResult = await refreshResponse.json().catch(() => ({ success: false }));
    if (!refreshResponse.ok) console.error("social token refresh worker failed", { status: refreshResponse.status });

    const { data: jobs, error: claimError } = await admin.rpc(
      "social_claim_due_publications",
      { p_limit: 10 },
    );
    if (claimError) throw claimError;

    const deferred: Array<{ id: string; platform: string; reason: string }> = [];
    const failures: Array<{ id: string; error: string }> = [];

    for (const job of (jobs ?? []) as DuePublication[]) {
      const { data: account, error: accountError } = await admin
        .from("social_accounts")
        .select("connection_status")
        .eq("id", job.account_id)
        .maybeSingle();

      let reason = "";
      if (accountError) {
        reason = "Status akun platform tidak dapat diverifikasi.";
      } else if (!account || account.connection_status !== "connected") {
        reason = "Akun platform belum terhubung melalui OAuth resmi.";
      } else {
        reason = "Adapter publikasi resmi belum diaktifkan. Konten tetap dalam antrean dan tidak dikirim.";
      }

      const { error: updateError } = await admin
        .from("social_content_platforms")
        .update({
          publish_status: "scheduled",
          locked_at: null,
          next_attempt_at: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
          last_error: reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", job.id)
        .eq("publish_status", "publishing");

      if (updateError) {
        failures.push({ id: job.id, error: updateError.message });
        continue;
      }

      await admin.from("social_activity_logs").insert({
        action: "publication_deferred",
        entity_type: "social_content_platform",
        entity_id: job.id,
        details: {
          content_id: job.content_id,
          platform: job.platform,
          reason,
          scheduled_at: job.scheduled_at,
        },
      });

      deferred.push({ id: job.id, platform: job.platform, reason });
    }

    return Response.json({
      success: true,
      claimed: (jobs ?? []).length,
      deferred,
      failures,
      token_refresh: refreshResult,
      note: "Worker memperbarui token yang mendekati kedaluwarsa dan menyiapkan antrean. Publikasi eksternal menunggu adapter API resmi.",
    });
  } catch (error) {
    console.error("social-media-scheduler error", error);
    return Response.json(
      { success: false, error: error instanceof Error ? error.message : "Unknown error" },
      { status: 500 },
    );
  }
});
