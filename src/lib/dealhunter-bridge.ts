export function hasBridge(): boolean {
  return typeof document !== "undefined" && document.documentElement.dataset.dealhunterBridge === "v2";
}

export function stageMessageForBridge(url: string, text: string): Promise<string> {
  const panel = document.getElementById("adh-status") ?? document.createElement("div");
  panel.id = "adh-status";
  panel.style.cssText = "position:fixed;bottom:15%;left:5%;z-index:2147483647;background:#143;color:white;padding:10px";
  panel.onclick = () => panel.remove();
  (document.querySelector("dialog[open]") ?? document.body).appendChild(panel);
  const marker = document.documentElement.dataset.dealhunterBridge ?? "geen";
  panel.textContent = "React v2 gestart, script: " + marker;
  return new Promise<string>((resolve) => {
    const id = crypto.randomUUID();
    function finish(status: string) {
      window.clearTimeout(timer);
      document.removeEventListener("adh:ack:v2", ack);
      panel.textContent = "React v2 / " + marker + " / " + status;
      resolve(status);
    }
    function ack(event: Event) {
      try {
        const data = JSON.parse((event as CustomEvent).detail);
        if (data.id === id && typeof data.status === "string") finish(data.status);
      } catch { /* negeer ongeldige antwoorden */ }
    }
    const timer = window.setTimeout(() => finish("geen antwoord"), 1200);
    document.addEventListener("adh:ack:v2", ack);
    document.dispatchEvent(new CustomEvent("adh:stage:v2", { detail: JSON.stringify({ id, url, text }) }));
  });
}

// Mobile Safari may revoke popup activation while the bridge writes storage.
export async function copyAndOpenAd(url: string, text: string, toast: (msg: string, tone?: "ok" | "err") => void) {
  let target: URL;
  try {
    target = new URL(url);
    if (target.protocol !== "https:" || !/^(?:[a-z0-9-]+\.)*marktplaats\.nl$/i.test(target.hostname)) throw Error();
  } catch {
    toast("Ongeldige Marktplaats-link", "err");
    return;
  }
  const staging = stageMessageForBridge(target.href, text).catch(() => "brug niet beschikbaar");
  try {
    await Promise.race([
      navigator.clipboard.writeText(text),
      new Promise<never>((_, reject) => window.setTimeout(reject, 1800)),
    ]);
  } catch {
    toast("Kopiëren niet bevestigd. Controleer het bericht.", "err");
  }
  await staging;
  if (navigator.maxTouchPoints === 0) {
    try {
      const tab = window.open("about:blank", "_blank");
      if (tab && !tab.closed) {
        tab.opener = null;
        tab.location.replace(target.href);
        return;
      }
    } catch { /* use same tab */ }
  }
  window.location.assign(target.href);
}
