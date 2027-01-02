import { request } from "node:http";
import { createHash } from "node:crypto";
import { route } from "@/lib/api";
import { SESSION_COOKIE } from "@/lib/auth";

export const POST = route(async req => {
  if (process.env.MP_MOBILE !== "1" || req.headers.get("origin") !== "https://deals-test.85.190.105.138.nip.io"
      || req.headers.get("content-type") !== "application/json") return new Response(null,{status:403});
  const { action } = await req.json();
  if (typeof action !== "string" || !["open","status","check","gate","close","finish","logout","start","stop"].includes(action))
    return new Response(null,{status:400});
  const token = req.headers.get("cookie")?.match(new RegExp("(?:^|;\\s*)"+SESSION_COOKIE+"=([^;]+)"))?.[1];
  if (!token) return new Response(null,{status:403});
  const owner = createHash("sha256").update(token).digest("hex");
  return new Promise<Response>(resolve=>{
    const fail = () => resolve(new Response(null,{status:409}));
    const r = request({socketPath:"/bridge/control.sock",path:"/"+action,method:"POST",
      headers:{"x-owner":owner},timeout:35000},s=>{
      let body="";
      s.on("data",chunk=>{body+=chunk});
      s.on("error",fail);
      s.on("end",()=>resolve(new Response(body,{status:s.statusCode,
        headers:{"Content-Type":"application/json","Cache-Control":"private, no-store"}})));
    });
    r.on("timeout",()=>r.destroy());
    r.on("error",fail);
    r.end();
  });
},{admin:true});
