// PRODUCTION only. No merchant credentials or payment modification.
const PRODUCTION = "https://urijsqkxagpmxxmfhwcv.supabase.co";
const reply=(status:number,state:string)=>new Response(JSON.stringify({state}),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async req=>{
  if(req.method!=="POST")return reply(405,"method_not_allowed");
  const token=req.headers.get("authorization")?.match(/^Bearer ([a-f0-9]{64})$/)?.[1];
  if(!token)return reply(401,"unauthorized");
  if(!req.headers.get("content-type")?.startsWith("application/json"))return reply(415,"invalid");
  let body:Record<string,unknown>;
  try {
    const reader=req.body?.getReader(); if(!reader)return reply(400,"invalid");
    const chunks:Uint8Array[]=[];let size=0;
    while(true){const next=await reader.read();if(next.done)break;size+=next.value.byteLength;if(size>1024){await reader.cancel();return reply(413,"invalid");}chunks.push(next.value);}
    const all=new Uint8Array(size);let offset=0;for(const chunk of chunks){all.set(chunk,offset);offset+=chunk.byteLength;}
    body=JSON.parse(new TextDecoder().decode(all));
    if(!body||typeof body!=="object"||Array.isArray(body))return reply(400,"invalid");
  }catch{return reply(400,"invalid");}
  const {eventKey,grossIdr,noticeAt}=body;
  const ping=Object.keys(body).length===1&&body.kind==="ping";
  if(!ping&&(Object.keys(body).sort().join(",")!=="eventKey,grossIdr,noticeAt"||typeof eventKey!=="string"||! /^[a-f0-9]{64}$/.test(eventKey)
   ||typeof grossIdr!=="number"||!Number.isInteger(grossIdr)||grossIdr<=0||grossIdr>2147483647
   ||typeof noticeAt!=="string"||! /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/.test(noticeAt)||!Number.isFinite(Date.parse(noticeAt))))return reply(400,"invalid");
  const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(url!==PRODUCTION||!key)return reply(503,"unavailable");
  try{
    const res=await fetch(PRODUCTION+"/rest/v1/rpc/"+(ping?"record_gopay_bridge_ping":"record_gopay_bridge_hint"),{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(ping?{_token:token}:{_token:token,_event_key:eventKey,_gross_idr:grossIdr,_notice_at:noticeAt}),signal:AbortSignal.timeout(8000)});
    if(!res.ok)return reply(503,"unavailable");
    const state=await res.json();
    switch(state){case "connected":case "accepted":case "duplicate":return reply(200,state);case "unauthorized":return reply(401,state);case "invalid":return reply(400,state);case "conflict":return reply(409,state);case "rate_limited":return reply(429,state);default:return reply(503,"unavailable");}
  }catch{return reply(503,"unavailable");}
});
