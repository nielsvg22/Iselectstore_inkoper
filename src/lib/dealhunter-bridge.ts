/**
 * PROTOTYPE-koppelpunt met het experimentele userscript
 * (prototypes/marktplaats-userscript-bridge/combined.user.js). Puur
 * feature-detect: als niemand dat script heeft geïnstalleerd, bestaat
 * `window.__dealHunterBridge` niet en verandert er niets aan het bestaande
 * kopieer-en-open-gedrag. Zet hier nooit iets automatisch door zonder dat
 * de gebruiker zelf al op "kopieer & open" heeft geklikt.
 */
interface DealHunterBridge {
  stage(adUrlOrNumber: string, text: string): Promise<boolean>;
  version: string;
}

declare global {
  interface Window {
    __dealHunterBridge?: DealHunterBridge;
  }
}

/** Geeft het bericht door aan het userscript, indien geïnstalleerd. Faalt stil. */
export async function stageMessageForBridge(url: string, text: string): Promise<void> {
  try {
    await window.__dealHunterBridge?.stage(url, text);
  } catch {
    // Geen hard falen: de kopieer-en-open-flow moet altijd blijven werken.
  }
}

export function hasBridge(): boolean {
  return typeof window !== "undefined" && !!window.__dealHunterBridge;
}
