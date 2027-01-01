import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { hasServiceBearer, hasSchedulerToken } from "../_shared/social-worker-auth.ts";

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
test("scheduler accepts only configured dedicated secret", () => {
  assert.equal(hasSchedulerToken(token,token),true);
  for (const value of [null,"",service,token+"x"," "+token]) assert.equal(hasSchedulerToken(value,token),false);
  assert.equal(hasSchedulerToken(token,undefined),false);
  assert.equal(hasSchedulerToken("short","short"),false);
});
function handler(name, {admin, env={}, fetcher=()=>{throw Error("unexpected network")}}) {
  let fn;
  const source = readFileSync(new URL("../"+name+"/index.ts",import.meta.url),"utf8")
    .replace(/^import .*;\s*$/gm,"");
  runInNewContext(stripTypeScriptTypes(source), {
    Deno:{env:{get:key=>({SUPABASE_URL:"https://example.invalid",SUPABASE_SERVICE_ROLE_KEY:service,...env})[key]},serve:callback=>{fn=callback}},
    createClient:()=>admin, hasServiceBearer, hasSchedulerToken, fetch:fetcher,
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
test("actual scheduler denies caller and unconfigured secret before any DB or HTTP",async()=>{
  let calls=0;
  const admin={rpc:async()=>{calls++;return {data:[],error:null}}};
  const fetcher=async()=>{calls++;return Response.json({success:true})};
  for(const env of [{},{SOCIAL_SCHEDULER_TOKEN:token}]){
    const fn=handler("social-media-scheduler",{admin,env,fetcher});
    for(const headers of [{},{authorization:"Bearer "+service},{"x-newton-scheduler-token":"wrong"}]){
      const response=await call(fn,headers);
      assert.equal(response.status,401);
    }
  }
  assert.equal(calls,0);
});
test("actual scheduler authorized call uses service Bearer and claims once without publication",async()=>{
  let calls=0,claims=0;
  const admin={rpc:async(name,params)=>{
    assert.equal(name,"social_claim_due_publications");assert.equal(params.p_limit,10);claims++;
    return {data:[],error:null};
  }};
  const fetcher=async(url,init)=>{
    calls++;assert.equal(url,"https://example.invalid/functions/v1/social-oauth");
    assert.equal(init.headers.authorization,"Bearer "+service);
    assert.equal(JSON.parse(init.body).action,"refresh-due");
    return Response.json({success:true,checked:0,results:[]});
  };
  const fn=handler("social-media-scheduler",{admin,env:{SOCIAL_SCHEDULER_TOKEN:token},fetcher});
  const response=await call(fn,{"x-newton-scheduler-token":token});
  assert.equal(response.status,200);
  assert.equal((await response.json()).claimed,0);
  assert.equal(calls,1);assert.equal(claims,1);
});