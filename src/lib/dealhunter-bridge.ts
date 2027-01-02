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
