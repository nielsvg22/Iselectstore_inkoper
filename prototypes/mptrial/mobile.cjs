const http = require("node:http");
const fs = require("node:fs");
const {spawn} = require("node:child_process");
const {setTimeout: wait} = require("node:timers/promises");
const dir = "/state/";
const socket = "/bridge/control.sock";
const relay = "/bridge/login.sock";
const remove = path => fs.rmSync(path, {force:true});

module.exports = function mobile({page,ctx,profile,clear,status,fresh,busy}) {
  let lease, expires, child, resetting = false, checking, state = fresh ? "out" : "unknown", locked = false;
  function end() {
    lease = null;
    clearTimeout(expires);
    if (child) {
      try {process.kill(-child.pid, "SIGTERM")} catch {}
      child = null;
    }
    remove(relay);
  }
  async function check() {
    if (fresh && !fs.existsSync(dir+"login.sock")) return;
    fresh = false;
    if (!checking) checking = (async()=>{
      let r;
      try {
        r = await ctx.request.get(profile,{maxRedirects:0, timeout:12000,headers:{"Cache-Control":"no-cache"}});
        if (r.status() !== 200) throw Error();
        const data = (await r.text()).match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
        const logged = JSON.parse(data[1]).props.pageProps.headerProps.navBar.userDetails.isLoggedIn;
        state = logged === true ? "in" : logged === false ? "out" : "unknown";
      } catch { state = "unknown"; }
      finally { if (r) await r.dispose(); checking = null; }
      if(state !== "in" && fs.existsSync(dir+"armed")) {
        clear();
        status("Gestopt. Controleer je Marktplaats-login.");
      }
    })();
    return checking;
  }
  async function run(action,owner) {
    if (resetting || !/^[a-f0-9]{64}$/.test(owner)) throw Error();
    if(action === "gate") return {ok:lease === owner && fs.existsSync(relay)};
    if(action === "stop") clear();
    else if(action === "logout") {
      clear(); end(); resetting = true;
      fs.writeFileSync(dir+"reset","1");
      setTimeout(async()=>{
        setTimeout(()=>process.exit(42),5000);
        await ctx.close().catch(()=>{});
        process.exit(42);
      },80);
      return {state:"resetting"};
    } else if(action === "open") {
      if(lease || busy() || fs.existsSync(dir+"armed") || fs.existsSync(dir+"login.sock")) throw Error();
      await check();
      if(state !== "out") return {state};
      fresh = false;
      await page.goto("https://www.marktplaats.nl/identity/v2/login",{waitUntil:"domcontentloaded"});
      if(new URL(page.url()).origin !== "https://www.marktplaats.nl") throw Error();
      lease = owner;
      child = spawn("sh",["control","mobile"],{detached:true,stdio:"ignore"});
      const proc = child;
      proc.once("exit",()=>{if(child === proc) end()});
      expires = setTimeout(end,600000);
      for(let i=0;i<50 && child && !fs.existsSync(relay);i++) await wait(100);
      if(!child || !fs.existsSync(relay)) {end(); throw Error()}
      await wait(600);
    } else if(action === "finish") {
      if(lease && lease !== owner) throw Error();
      await check();
      if(state === "in") {end(); await page.goto("about:blank");}
    } else if(action === "close") {
      if(lease !== owner) throw Error();
      end(); await page.goto("about:blank");
    } else if(action === "start") {
      if(lease || busy() || fs.existsSync(dir+"armed") || fs.existsSync(dir+"login.sock")) throw Error();
      await check();
      if(state !== "in") throw Error();
      status("Nulmeting wordt uitgevoerd");
      fs.writeFileSync(dir+"armed",String(Date.now()),{flag:"wx"});
    } else if(action === "check") await check();
    else if(action !== "status") throw Error();
    return {state,open:lease === owner,other:!!lease && lease !== owner,
      active:fs.existsSync(dir+"armed"),note:fs.readFileSync(dir+"status","utf8").slice(25).trim()};
  }
  remove(socket); remove(relay);
  http.createServer(async(req,res)=>{
    if(req.method !== "POST" || locked) return res.writeHead(409).end();
    locked=true;
    try {
      const result=await run(req.url.slice(1),req.headers["x-owner"]);
      res.end(JSON.stringify(result));
    } catch {res.writeHead(409).end()}
    finally {locked=false}
  }).listen(socket);
};
