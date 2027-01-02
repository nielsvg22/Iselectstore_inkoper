// Test compose only. Forward the bundled noVNC client over a private Unix socket.
const http = require("node:http");
const net = require("node:net");
const fs = require("node:fs");
const host = "deals-test.85.190.105.138.nip.io";
const socketPath = "/bridge/login.sock";
const prefix = "/mp-remote/";
const origin = "https://" + host;
async function allowed(req) {
  if(req.headers.host !== host || !req.headers.cookie || !fs.existsSync(socketPath)) return false;
  const r = await fetch("http://127.0.0.1:3000/api/mp-session",{
    method:"POST",headers:{cookie:req.headers.cookie,"content-type":"application/json",
    origin,"x-forwarded-host":host},body:'{"action":"gate"}',signal:AbortSignal.timeout(4000)
  });
  return r.ok && (await r.json()).ok === true;
}
async function boot() {
  const app = require("next")({dev:false,httpServer:http.createServer(),hostname:"0.0.0.0",port:3000});
  await app.prepare();
  const next=app.getRequestHandler();
  const server=http.createServer(async(req,res)=>{
    if(!req.url.startsWith(prefix)) return next(req,res);
    const path=req.url.split("?")[0].slice(prefix.length);
    if(req.method!=="GET" || !/^(vnc\.html|(?:app|core|vendor)\/[\w./-]+)$/.test(path) ||
       path.includes("..") || !await allowed(req).catch(()=>false)) return res.writeHead(403).end();
    const local=http.get({socketPath,path:"/"+path},r=>{
      res.writeHead(r.statusCode,{
        "Content-Type":r.headers["content-type"]||"application/octet-stream",
        "Cache-Control":"no-store","X-Frame-Options":"DENY","Referrer-Policy":"no-referrer",
        "Content-Security-Policy":"default-src 'self'; connect-src 'self' wss://"+host+"; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'"
      });
      r.pipe(res);
    });
    local.on("error",()=>res.destroy());
  });
  server.on("upgrade",async(req,socket,head)=>{
    socket.on("error",()=>socket.destroy());
    if(req.url!==prefix+"socket" || req.headers.origin!==origin ||
       !await allowed(req).catch(()=>false)) return socket.destroy();
    const local=net.connect(socketPath,()=>{
      local.write(["GET /websockify HTTP/1.1","Host: localhost","Connection: Upgrade","Upgrade: websocket",
        "Sec-WebSocket-Version: 13",...(req.headers["sec-websocket-protocol"] ? ["Sec-WebSocket-Protocol: binary"] : []),
        "Sec-WebSocket-Key: "+req.headers["sec-websocket-key"],"",""].join("\r\n"));
      if(head.length) local.write(head);
      socket.pipe(local).pipe(socket);
    });
    const timer=setInterval(async()=>{
      if(!await allowed(req).catch(()=>false)) socket.destroy();
    },15000);
    socket.on("close",()=>{clearInterval(timer);local.destroy()});
    local.on("error",()=>socket.destroy());
    local.on("close",()=>socket.destroy());
  });
  server.listen(3000,"0.0.0.0");
}
boot().catch(()=>process.exit(1));
