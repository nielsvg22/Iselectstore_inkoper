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

/**
 * Geeft het bericht door aan het userscript, indien geïnstalleerd. Faalt
 * nooit hard (de kopieer-en-open-flow moet altijd blijven werken), maar
 * retourneert wel een leesbare status, puur voor tijdelijke diagnose in de
 * UI (zie send-message-action.tsx / ad-actions.tsx).
 */
export async function stageMessageForBridge(url: string, text: string): Promise<string> {
  if (!window.__dealHunterBridge) return "brug niet gevonden op window (userscript niet actief of isolated world)";
  try {
    const ok = await window.__dealHunterBridge.stage(url, text);
    return ok ? "brug gevonden, stage() gaf true terug" : "brug gevonden, stage() gaf false terug";
  } catch (e) {
    return "brug gevonden, maar stage() gooide een fout: " + (e instanceof Error ? e.message : String(e));
  }
}

export function hasBridge(): boolean {
  return typeof window !== "undefined" && !!window.__dealHunterBridge;
}
