"use client";
import { useCallback, useEffect, useRef, useState } from "react";

type Status = { state: "in"|"out"|"unknown"|"resetting"; active?: boolean; open?: boolean; other?: boolean; note?: string };
const browser = "/mp-remote/vnc.html?autoconnect=true&resize=scale&path=mp-remote%2Fsocket";
const button = "w-full rounded-2xl px-4 py-3.5 text-base font-semibold disabled:opacity-50";
export default function Phone() {
  const [s,set] = useState<Status>({state:"unknown"});
  const [busy,working] = useState("");
  const [error,warn] = useState("");
  const pending = useRef(false);
  const call = useCallback(async (action:string) => {
    if(pending.current) return;
    if(action==="logout" && !confirm("De test stoppen en alle Marktplaats-inloggegevens uit de testbrowser wissen?")) return;
    if(action==="start" && !confirm("Maximaal 3 echte berichten versturen naar verkoper 26607609 bij nieuwe advertenties binnen één uur?")) return;
    pending.current = true;
    working(action);
    warn("");
    try {
      const r=await fetch("/api/mp-session",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({action}),cache:"no-store"});
      if(!r.ok) throw Error();
      const next:Status=await r.json();
      set(next);
      if(action==="open" && next.open) location.assign(browser);
      if(action==="finish" && next.state!=="in") warn("Inloggen is nog niet bevestigd. Open het venster opnieuw of controleer je sessie.");
    } catch {
      if(action!=="status") warn("Geen bevestiging van de testserver. Controleer de status opnieuw.");
    } finally {pending.current=false;working("")}
  },[]);
  useEffect(()=>{
    const refresh=()=>{if(!document.hidden) void call("check")};
    refresh();
    window.addEventListener("pageshow",refresh);
    document.addEventListener("visibilitychange",refresh);
    const id=setInterval(()=>{if(!document.hidden) void call("status")},15000);
    return ()=>{clearInterval(id);window.removeEventListener("pageshow",refresh);document.removeEventListener("visibilitychange",refresh)};
  },[call]);
  useEffect(()=>{
    if(s.state!=="resetting") return;
    let attempts=0;
    const id=setInterval(()=>{
      if(++attempts>15) {
        clearInterval(id);
        set({state:"unknown"});
        warn("De browser is nog niet bereikbaar. Tik op Sessie controleren.");
        return;
      }
      void call("status");
    },1200);
    return ()=>clearInterval(id);
  },[s.state,call]);
  const logged=s.state==="in";
  return <section className="mx-auto mt-6 max-w-lg space-y-5">
    <div><p className="text-sm font-semibold text-muted">Deal Hunter · Testomgeving</p>
      <h1 className="text-3xl font-semibold">Marktplaats</h1></div>
    <div className="space-y-4 rounded-3xl border border-current/15 p-5">
      <h2 className="text-xl font-semibold" aria-live="polite">{busy==="check"?"Sessie controleren…":({in:"Ingelogd",out:"Uitgelogd",unknown:"Sessie onbekend",resetting:"Uitloggen…"})[s.state]}</h2>
      {s.other?<p>Een andere beheerder heeft het inlogvenster geopend.</p>:s.open?<>
        <p>Rond het inloggen af in de testbrowser. Ga daarna terug naar dit scherm.</p>
        <a className="block text-center underline" href={browser}>Terug naar inlogvenster</a>
        <button className={button+" bg-teal-700 text-white"} disabled={!!busy} onClick={()=>call("finish")}>Inloggen afronden</button>
        <button className={button} disabled={!!busy} onClick={()=>call("close")}>Venster sluiten</button>
      </>:s.state==="out"?<>
        <p>Je bedient de testbrowser op de server. Log in als afzender. Tik voor het toetsenbord op het pijltje aan de zijkant en daarna op het toetsenbord. Ga na het inloggen met Safari terug.</p>
        <button className={button+" bg-teal-700 text-white"} disabled={!!busy||!!s.active} onClick={()=>call("open")}>{busy==="open"?"Browser openen…":"Inloggen bij Marktplaats"}</button>
        <p className="text-sm text-muted">Het venster sluit na 10 minuten. De sessie blijft op de testserver bewaard.</p>
      </>:null}
      <button className={button+" border border-current/20"} disabled={!!busy} onClick={()=>call("check")}>Sessie controleren</button>
      <button className={button+" text-red-500"} disabled={!!busy||s.state==="resetting"} onClick={()=>call("logout")}>Uitloggen op testserver</button>
    </div>
    {error&&<p role="alert" className="rounded-xl border border-red-500 p-3">{error}</p>}
    <div className="space-y-3 rounded-3xl border border-current/15 p-5">
      <h2 className="text-xl font-semibold">Berichtentest · {s.active===undefined?"onbekend":s.active?"aan":"uit"}</h2>
      <p>Alleen verkoper <strong>26607609</strong>. Maximaal 3 berichten in één uur. Plaats pas een nieuwe advertentie als de nulmeting klaar is.</p>
      <p className="text-sm text-muted" role="status">{s.note}</p>
      {s.active===false?<button disabled={!!busy||!logged||s.open||s.other||!!error} className={button+" bg-teal-700 text-white"} onClick={()=>call("start")}>Test starten</button>:<button className={button+" bg-red-700 text-white"} disabled={!!busy} onClick={()=>call("stop")}>Test stoppen</button>}
    </div>
  </section>;
}
