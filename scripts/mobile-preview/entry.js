const routes = Object.values(
  import.meta.glob(["/src/routes/api/public/*.ts", "!/src/routes/api/public/xendit-webhook.ts"], {
    eager: true,
    import: "Route",
  }),
);

export async function handle(request) {
  const parts = new URL(request.url).pathname
    .replace(/^\/(functions\/v1\/)?mobile-api\//, "/")
    .split("/");
  for (const { path, handlers } of routes) {
    const expected = path.split("/");
    const params = {};
    if (
      expected.length !== parts.length ||
      !expected.every((piece, i) => {
        if (piece === "$id") {
          params.id = parts[i];
          return !!parts[i];
        }
        return piece === parts[i];
      })
    )
      continue;
    if (!Object.hasOwn(handlers, request.method)) return new Response(null, { status: 405 });
    const response = await handlers[request.method]({ request, params });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }
  return new Response(null, { status: 404 });
}
if (typeof Deno !== "undefined") {
  if (Deno.env.get("SUPABASE_URL") !== import.meta.env.VITE_NEWTON_SUPABASE_URL)
    throw Error("Wrong staging project");
  Deno.serve(handle);
}
