import {createHmac} from "node:crypto";
import {isIP} from "node:net";
export function clientNetwork(request){
  // Trust only the client address set by Vercel on deployed functions.
  // Local tests use one shared bucket, not caller-supplied forwarding data.
  if(process.env.VERCEL!=="1")return "local";
  const ip=(request.headers.get("x-vercel-forwarded-for")||"").split(",")[0].trim();
  return isIP(ip)?ip:"unknown";
}
export async function consumeRateLimit(db,request,scope,subject,limit,seconds,{shared=false}={}){
  const secret=process.env.RATE_LIMIT_SECRET;
  if(!secret||secret.length<32)throw new Error("Missing rate limiting secret");
  const material=JSON.stringify([scope,shared?"shared":clientNetwork(request),String(subject).slice(0,320)]);
  const key=createHmac("sha256",secret).update(material).digest("hex");
  const {data,error}=await db.rpc("snapkey_consume_rate_limit",{p_key:key,p_limit:limit,p_seconds:seconds});
  if(error||typeof data!=="boolean")throw new Error("Rate limiter unavailable");
  return data;
}
