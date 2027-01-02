// ==UserScript==
// @name         Apple Deal Hunter - Marktplaats bridge PROTOTYPE
// @namespace    iselectstore.apple-deal-hunter
// @version      0.2.0
// @description  Prototype. Stages a message from Apple Deal Hunter and fills it into the Marktplaats message box. Never sends automatically, the user must always click Send themselves.
// @match        https://deals-test.85.190.105.138.nip.io/*
// @match        https://www.marktplaats.nl/v/*
// @grant        GM.setValue
// @grant        GM.getValue
// @grant        GM.deleteValue
// @inject-into  content
// @noframes
// @run-at       document-idle
// ==/UserScript==

/**
 * WAAROM EEN SCRIPT MET TWEE @match-REGELS (niet twee losse scripts):
 * GM.setValue/GM.getValue in Tampermonkey/Violentmonkey/Userscripts (iOS) is
 * opgeslagen PER SCRIPT (een eigen sandboxed storage-namespace per
 * geinstalleerd script), niet per domein en niet gedeeld tussen scripts.
 * Een script dat op meerdere domeinen matcht, deelt wel zijn eigen opslag
 * tussen die domeinen - dat is de enige manier waarop dit werkt zonder een
 * eigen server/backend nodig te hebben. [BRON: officiele documentatie van
 * Violentmonkey (violentmonkey.github.io/api/gm/) en Tampermonkey; dit is
 * platformgedrag, niet iets wat per site kan verschillen - NIET apart
 * live getest omdat het geen Marktplaats-specifiek gedrag is.]
 *
 * SLEUTEL: het Marktplaats-ADVERTENTIENUMMER (bijv. m2483133120), niet
 * het interne Apple Deal Hunter ad-id. Dat nummer staat zowel in de
 * advertentie-URL op Apple Deal Hunter (ad.url bevat ...-m2483133120...)
 * als in de Marktplaats-URL zelf - dus beide scripthelften kunnen het
 * onafhankelijk herleiden uit hun eigen pagina, zonder dat er iets van het
 * ene domein naar het andere hoeft te worden doorgegeven buiten de
 * GM-opslag om.
 *
 * NIET GEVERIFIEERD (zie README.md, Onzekerheden):
 * - Of de exacte DOM-structuur van het Marktplaats-berichtenformulier
 *   (selectors hieronder) nog klopt na hun eigen wijzigingen - dit MOET
 *   Twan zelf, ingelogd, op een echte advertentie testen. Ik kon dit zelf
 *   niet met een echt account testen: ik wilde geen Marktplaats-
 *   inloggegevens gebruiken in een geautomatiseerde sessie, want dat is
 *   precies het soort actie dat als bot-gedrag gezien kan worden en
 *   buiten de afgesproken grenzen valt (zie de veiligheidsvoorwaarden in
 *   de opdracht). Ik heb wel bevestigd dat de site zonder inloggen een
 *   inlogscherm toont in plaats van het berichtenvak - dus dit script kan
 *   pas vanaf dat punt verder getest worden, door Twan zelf.
 * - Of React (waarop Marktplaats frontend draait) de onderstaande
 *   native-setter-plus-input-event-techniek accepteert. Dit is een
 *   algemeen bekende, in talloze andere React-apps werkende techniek
 *   (zie README.md voor bronnen) maar NIET live bevestigd op Marktplaats
 *   eigen berichtenformulier, om dezelfde reden als hierboven.
 */
(function () {
  "use strict";

  if (window !== window.top) return;
  const STORE_KEY = "dealhunter:pending-messages"; // { [adNumber]: { text, createdAt } }
  const MAX_AGE_MS = 10 * 60 * 1000;

  async function readStore() {
    const raw = await GM.getValue(STORE_KEY, "{}");
    try {
      return JSON.parse(raw);
    } catch {
      return {};
    }
  }

  async function writeStore(store) {
    await GM.setValue(STORE_KEY, JSON.stringify(store));
  }

  function extractAdNumber(urlOrPath) {
    const m = /[-/](m\d{6,})(?:[-/]|$)/i.exec(urlOrPath);
    return m ? m[1].toLowerCase() : null;
  }

  // Tijdelijke, zichtbare statusmelding op de pagina zelf (geen devtools nodig
  // om te zien of het script uberhaupt draait). Gedeeld door beide helften.
  // Verwijder dit banner-mechanisme zodra alles bevestigd werkt.
  function showBanner(msg, color) {
    let el = document.getElementById("dealhunter-bridge-banner");
    if (!el) {
      el = document.createElement("div");
      el.id = "dealhunter-bridge-banner";
      el.style.cssText =
        "position:fixed;top:0;left:0;right:0;z-index:2147483647;padding:8px 12px;" +
        "font:13px/1.4 -apple-system,sans-serif;color:#fff;text-align:center;" +
        "box-shadow:0 2px 6px rgba(0,0,0,.3)";
      document.documentElement.appendChild(el);
    }
    el.style.background = color || "#1f3049";
    el.textContent = "[dealhunter-bridge] " + msg;
  }

  // ---------------------------------------------------------------------
  // HELFT A: draait op Apple Deal Hunter (zender)
  // ---------------------------------------------------------------------
  if (location.hostname.endsWith(".nip.io")) {
    async function stage(adUrlOrNumber, text) {
      const adNumber = extractAdNumber(new URL(adUrlOrNumber).pathname);
      if (!adNumber || !text) {
        showBanner("stage() kreeg geen geldig advertentienummer uit: " + adUrlOrNumber, "#a33");
        return false;
      }
      const store = await readStore();
      const now = Date.now();
      for (const key of Object.keys(store)) {
        if (!store[key] || now - store[key].createdAt > MAX_AGE_MS) delete store[key];
      }
      store[adNumber] = { text, createdAt: now };
      await writeStore(store);
      showBanner("bericht klaargezet voor " + adNumber, "#2a7");
      return true;
    }

    document.addEventListener("adh:stage:v2", async (event) => {
      let id;
      const reply = (status) => document.dispatchEvent(new CustomEvent("adh:ack:v2", {
        detail: JSON.stringify({ id, status })
      }));
      try {
        const data = JSON.parse(event.detail);
        id = data.id;
        if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return;
        showBanner("v2: aanvraag ontvangen");
        const url = new URL(data.url);
        if (url.origin !== "https://www.marktplaats.nl" || !url.pathname.startsWith("/v/") ||
            typeof data.text !== "string" || !data.text.trim() || data.text.length > 10000) {
          return reply("ongeldige invoer");
        }
        const ad = extractAdNumber(url.pathname);
        if (!ad || !await stage(url.href, data.text)) return reply("ongeldig nummer");
        const entry = (await readStore())[ad];
        if (!entry || entry.text !== data.text) throw Error();
        reply("opslag bevestigd " + ad);
      } catch {
        showBanner("v2: opslag mislukt", "#a33");
        if (id) reply("opslag mislukt");
      }
    });
    document.documentElement.setAttribute("data-dealhunter-bridge", "v2");
    showBanner("v2 brug actief op deze pagina (Apple Deal Hunter)", "#1f3049");
  }

  // ---------------------------------------------------------------------
  // HELFT B: draait op marktplaats.nl (ontvanger/invuller)
  // ---------------------------------------------------------------------
  if (location.hostname === "www.marktplaats.nl") {
    const adNumber = extractAdNumber(location.pathname);
    if (!adNumber) return; // geen advertentiepagina

    async function consumePendingMessage() {
      const store = await readStore();
      const entry = store[adNumber];
      if (!entry) return null;
      delete store[adNumber]; // eenmalig gebruik: voorkomt dat een oud bericht
      await writeStore(store); // per ongeluk bij een andere/volgende advertentie terechtkomt
      if (!Number.isFinite(entry.createdAt) || Date.now() - entry.createdAt > MAX_AGE_MS) return null;
      return entry.text;
    }

    function setReactControlledValue(el, text) {
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    async function fill() {
      const text = await consumePendingMessage();
      if (!text) return showBanner("Geen bericht voor " + adNumber, "#a33");
      showBanner("Bericht klaar. Tik op Bericht voor " + adNumber);
      const timer = setInterval(() => {
        if (extractAdNumber(location.pathname) !== adNumber) return clearInterval(timer);
        const fields = Array.from(document.querySelectorAll('textarea,input[type="text"]')).filter(el =>
          el.getClientRects().length && !el.disabled && !el.readOnly &&
          (el.closest('[data-testid*="message" i]') ||
          /bericht|message/i.test([el.name,el.placeholder,el.getAttribute("aria-label")].join(" "))));
        if (fields.length !== 1) return;
        clearInterval(timer);
        clearTimeout(deadline);
        const el = fields[0];
        if (el.value) return showBanner("Bestaande tekst behouden");
        setReactControlledValue(el, text);
        showBanner("Ingevuld voor " + adNumber + " - controleer zelf, niet verstuurd", "#287");
      }, 250);
      const deadline = setTimeout(() => {
        clearInterval(timer);
        showBanner("Geen uniek berichtveld gevonden. Plak handmatig.", "#a33");
      }, 60000);
    }
    fill().catch(() => showBanner("Opslag lezen mislukt", "#a33"));
  }
})();
