// Newton BC mobile staging smoke test — Node 20+; no dependencies.
// Intentionally pinned to STAGING. The publishable key is not a secret.
// Leaves one synthetic booking + PNG in staging; no real payment/message is sent.
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import { randomUUID } from "node:crypto";

const BASE = "https://omezqvllcreewpcguftp.supabase.co";
const KEY = "sb_publishable_PTgXDepdRM7aTN0xe9Xfcg_2w6MkUcW";
const bucket = "booking-payment-proofs";
let muted = false;
const output = new Writable({
  write(chunk, encoding, callback) {
    if (!muted) process.stdout.write(chunk, encoding);
    callback();
  },
});
const rl = createInterface({ input: process.stdin, output, terminal: true });
const assert = (condition, message) => { if (!condition) throw new Error(message); };
async function password(label) {
  process.stdout.write(label);
  muted = true;
  try { return await rl.question(""); }
  finally { muted = false; process.stdout.write("\n"); }
}
async function request(path, { token, method = "GET", json, bytes, contentType } = {}) {
  const url = new URL(path, BASE);
  assert(url.origin === BASE, "STOP: request outside staging.");
  const headers = { apikey: KEY };
  if (token) headers.Authorization = "Bearer " + token;
  if (json !== undefined) headers["Content-Type"] = "application/json";
  if (contentType) headers["Content-Type"] = contentType;
  const res = await fetch(url, {
    method, headers,
    body: json === undefined ? bytes : JSON.stringify(json),
    redirect: "error", signal: AbortSignal.timeout(30000),
  });
  const body = res.headers.get("content-type")?.includes("json")
    ? await res.json() : await res.arrayBuffer();
  return { status: res.status, ok: res.ok, body };
}
function ok(label, result) {
  assert(result.ok, label + " failed (HTTP " + result.status + ")");
  console.log("PASS:", label, "(" + result.status + ")");
  return result.body;
}
async function login(label) {
  const email = (await rl.question(label + " email: ")).trim();
  let pw = await password(label + " password (hidden): ");
  try {
    const session = ok(label + " sign-in", await request("/auth/v1/token?grant_type=password", {
      method:"POST", json:{ email, password:pw },
    }));
    assert(session.user?.id && session.access_token, "No session for " + label);
    const roles = ok(label + " role query", await request("/rest/v1/user_roles?select=role", { token:session.access_token }));
    assert(roles.length === 1 && roles[0].role === "user", "Not an ordinary staging player.");
    const profiles = ok(label + " profile query", await request("/rest/v1/profiles?select=id", { token:session.access_token }));
    assert(profiles.length === 1 && profiles[0].id === session.user.id, "Profile isolation failed.");
    return { token:session.access_token, id:session.user.id };
  } finally { pw = ""; }
}
async function run() {
  assert(process.stdin.isTTY, "Run interactively from Terminal to keep passwords hidden.");
  console.log("Newton BC STAGING ONLY — no real transfers, no Production.");
  console.log("This test leaves a [TEST] booking and 1x1 PNG in the staging database.");
  assert((await rl.question("Type STAGING to continue: ")).trim() === "STAGING", "Cancelled.");
  const a = await login("Player A");
  const b = await login("Player B");
  assert(a.id !== b.id, "Use two different accounts.");
  const events = ok("synthetic event catalog", await request("/rest/v1/events?select=id,title,starts_at"));
  const event = events.find(e => e.title === "[TEST] Mabar Kuota Tersedia" && new Date(e.starts_at).getTime() > Date.now() - 3*3600*1000);
  assert(event, "No upcoming [TEST] Mabar event. Ask maintainer to refresh staging dates.");
  const existing = ok("Player A existing bookings", await request("/rest/v1/bookings?select=id,status,payment_method&event_id=eq."+event.id, { token:a.token }));
  let booking = existing.find(x => x.status === "pending_verification" && x.payment_method === "transfer");
  if (!booking) {
    assert(!existing.some(x => x.status !== "cancelled"), "Existing non-transfer booking; use fresh test account.");
    const data = ok("create synthetic transfer booking", await request("/rest/v1/rpc/book_event", {
      method:"POST", token:a.token, json:{ _event_id:event.id,_player_name:"[TEST] Pemain A",_whatsapp:"0000000000",_level:"Beginner",_payment_method:"transfer" },
    }));
    booking = Array.isArray(data) ? data[0] : data;
  }
  assert(booking?.id && booking.status === "pending_verification", "Booking did not enter pending verification.");
  const own = ok("Player A reads booking", await request("/rest/v1/bookings?select=id&id=eq."+booking.id, { token:a.token }));
  assert(own.length === 1, "Owner cannot read booking.");
  const other = ok("Player B RLS query", await request("/rest/v1/bookings?select=id&id=eq."+booking.id, { token:b.token }));
  assert(other.length === 0, "Cross-player booking leak.");
  console.log("PASS: Player B cannot read Player A booking.");
  const path = a.id + "/" + booking.id + "/" + randomUUID() + ".png";
  const signPath = "/storage/v1/object/upload/sign/" + bucket + "/" + path;
  const rejected = await request(signPath, { method:"POST", token:b.token, json:{} });
  assert([400,401,403,404].includes(rejected.status), "Cross-player upload signing not denied.");
  console.log("PASS: Player B cannot sign upload to Player A folder.");
  const signed = ok("Player A signs upload", await request(signPath, { method:"POST", token:a.token, json:{} }));
  assert(typeof signed.url === "string" && signed.url.startsWith("/object/upload/sign/"), "Unexpected signed URL format.");
  const uploadUrl = new URL("/storage/v1"+signed.url, BASE);
  assert(uploadUrl.pathname === signPath && uploadUrl.searchParams.has("token"), "Unexpected signed upload destination.");
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=", "base64");
  ok("signed synthetic PNG upload", await request(uploadUrl, { method:"PUT", token:a.token, bytes:png, contentType:"image/png" }));
  ok("attach proof", await request("/rest/v1/rpc/submit_booking_transfer_proof", { method:"POST",token:a.token,json:{_booking_id:booking.id,_proof_path:path} }));
  const rows = ok("verify attached proof", await request("/rest/v1/bookings?select=payment_proof_uploaded_at&id=eq."+booking.id,{token:a.token}));
  assert(rows.length === 1 && rows[0].payment_proof_uploaded_at, "Proof attachment missing.");
  const downloadPath = "/storage/v1/object/authenticated/"+bucket+"/"+path;
  ok("Player A downloads own proof", await request(downloadPath,{token:a.token}));
  const foreign = await request(downloadPath,{token:b.token});
  assert([400,401,403,404].includes(foreign.status), "Cross-player private proof download not denied.");
  console.log("PASS: Player B cannot download Player A proof.");
  console.log("ALL STAGING AUTH/BOOKING/STORAGE TESTS PASSED.");
}
try { await run(); }
catch (error) {
  // Do not log raw response bodies, headers, URLs, passwords or tokens.
  console.error("FAIL:", error.message === "fetch failed" ? "Network request failed." : error.message);
  process.exitCode = 1;
} finally { rl.close(); }
