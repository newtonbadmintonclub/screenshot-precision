import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { hasServiceBearer } from "../_shared/social-worker-auth.ts";

const service = "synthetic.service.key";
const token = "synthetic_scheduler_secret_0123456789";
test("valid service Bearer and case-insensitive prefix", () => {
  assert.equal(hasServiceBearer("Bearer " + service, service), true);
  assert.equal(hasServiceBearer("bEaReR " + service, service), true);
});
test("malformed or absent service authorization is rejected", () => {
  for (const value of [null,"",service,"Bearer", "Bearer "+service+",foo", "Bearer Bearer "+service, "Bearer wrong","Bearer "+token]) {
    assert.equal(hasServiceBearer(value, service), false);
  }
  assert.equal(hasServiceBearer("Bearer "+service, undefined), false);
});
function handler(name, {admin, env={}, fetcher=()=>{throw Error("unexpected network")}}) {
  let fn;
  const source = readFileSync(new URL("../"+name+"/index.ts",import.meta.url),"utf8")
    .replace(/^import .*;\s*$/gm,"");
  runInNewContext(stripTypeScriptTypes(source), {
    Deno:{env:{get:key=>({SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:service,...env})[key]},serve:callback=>{fn=callback}},
    createClient:()=>admin, hasServiceBearer, fetch:fetcher,
    URL, Response, Request, Headers, console, crypto, TextEncoder, TextDecoder, btoa, atob,
  });
  return fn;
}
const call=(fn,headers={},body={action:"refresh-due"})=>fn(new Request("https://example.invalid/worker",{method:"POST",headers:{"content-type":"application/json",...headers},body:JSON.stringify(body)}));
test("actual OAuth handler denies anonymous and wrong bearer; valid worker reaches DB once",async()=>{
  let queries=0;
  const admin={from:table=>{
    assert.equal(table,"social_platform_connections"); queries++;
    return {select:columns=>({lt:async()=>({data:[],error:null})})};
  }};
  const fn=handler("social-oauth",{admin});
  for(const auth of [undefined,"Bearer public-anon","Bearer "+token,service,"Bearer Bearer "+service]){
    const response=await call(fn,auth?{authorization:auth}:{});
    assert.equal(response.status,401);
  }
  assert.equal(queries,0);
  const response=await call(fn,{authorization:"Bearer "+service});
  assert.equal(response.status,200);
  assert.equal((await response.json()).checked,0);
  assert.equal(queries,1);
});
test("actual OAuth handler fails closed when service secret is missing",async()=>{
  const fn=handler("social-oauth",{admin:{from:()=>{throw Error("unexpected database query")}},env:{SUPABASE_SERVICE_ROLE_KEY:undefined}});
  const res=await call(fn,{authorization:"Bearer "+service});
  assert.equal(res.status,401);
});
test("actual OAuth CORS allows expected origin and rejects an unrelated origin",async()=>{
  const fn=handler("social-oauth",{admin:{}});
  const expected="https://newtonbadmintonclub.my.id";
  const ok=await fn(new Request("https://example.invalid/worker",{method:"OPTIONS",headers:{origin:expected}}));
  assert.equal(ok.status,204);
  assert.equal(ok.headers.get("access-control-allow-origin"),expected);
  const forbidden=await fn(new Request("https://example.invalid/worker",{method:"OPTIONS",headers:{origin:"https://example.invalid"}}));
  assert.equal(forbidden.status,403);
  assert.equal(forbidden.headers.get("access-control-allow-origin"),null);
});
test("actual OAuth cancellation callback remains a redirect without provider or DB calls",async()=>{
  const fn=handler("social-oauth",{admin:{from:()=>{throw Error("unexpected database query")}}});
  const result=await fn(new Request("https://example.invalid/worker?error=access_denied"));
  assert.equal(result.status,302);
  assert.equal(result.headers.get("location"),"https://newtonbadmintonclub.my.id/admin/social-media?oauth=cancelled");
});
