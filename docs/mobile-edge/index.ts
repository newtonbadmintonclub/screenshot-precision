// The random job ID is a single-use capability. The caller cannot supply
// recipients or message content. Only the server role can claim a pending job.
Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response(null, { status: 405 });
  const id = req.headers.get("x-job-id");
  if (!id || !/^([0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12})$/.test(id))
    return new Response(null, { status: 401 });
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const response = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/claim_player_push", {
    method: "POST",
    headers: { apikey: key, Authorization: "Bearer " + key, "Content-Type": "application/json" },
    body: JSON.stringify({ _job: id }),
  });
  if (!response.ok) return new Response(null, { status: 503 });
  const messages = await response.json();
  if (!messages?.length) return new Response(null, { status: 404 });
  for (let i = 0; i < messages.length; i += 100) {
    const sent = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(messages.slice(i, i + 100)),
    });
    if (!sent.ok) return new Response(null, { status: 502 });
    const tickets = await sent.json();
    if (!tickets.data?.every((t: { status: string }) => t.status === "ok"))
      return new Response(null, { status: 502 });
  }
  return new Response(null, { status: 204 });
});
