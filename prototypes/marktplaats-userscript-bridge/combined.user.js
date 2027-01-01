// ==UserScript==
// @name         Apple Deal Hunter - Marktplaats bridge PROTOTYPE
// @namespace    iselectstore.apple-deal-hunter
// @version      0.1.1
// @description  Prototype. Stages a message from Apple Deal Hunter and fills it into the Marktplaats message box. Never sends automatically, the user must always click Send themselves.
// @match        https://deals-test.85.190.105.138.nip.io/*
// @match        https://deals.85.190.105.138.nip.io/*
// @match        https://www.marktplaats.nl/v/*
// @grant        GM.setValue
// @grant        GM.getValue
// @grant        GM.deleteValue
// @grant        unsafeWindow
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
      const adNumber = extractAdNumber(adUrlOrNumber) || adUrlOrNumber;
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

    // Openbare hook die send-message-action.tsx feature-detect't:
    //   if (window.__dealHunterBridge) { await window.__dealHunterBridge.stage(url, text); }
    //   window.open(url, ...); // blijft ALTIJD ook gebeuren, brug of niet
    //
    // BELANGRIJK: dit MOET via unsafeWindow, niet via het gewone window-
    // object. Userscripts draaien in een geisoleerde JS-context (eigen
    // "world"), die een ander window-object heeft dan de React-pagina zelf.
    // Zetten via het gewone window hier zou onzichtbaar blijven voor de
    // pagina, ook al lijkt het script zelf prima te draaien (en de
    // "brug actief"-banner hierboven correct te tonen).
    const target = typeof unsafeWindow !== "undefined" ? unsafeWindow : window;
    target.__dealHunterBridge = { stage, version: "0.1.0" };
    document.documentElement.setAttribute("data-dealhunter-bridge", "active");
    showBanner("brug actief op deze pagina (Apple Deal Hunter)", "#1f3049");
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
      return entry.text;
    }

    function setReactControlledValue(el, text) {
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    function findMessageTextarea() {
      // NIET-GEVERIFIEERDE SELECTOR - placeholder, moet door Twan bevestigd/
      // aangepast worden tegen de echte, ingelogde DOM. Zoekt zowel naar
      // <textarea> als naar een los tekstveld <input type="text">, omdat
      // Marktplaats' berichtenveld mogelijk een eenregelig invoerveld is
      // in plaats van een meerregelige textarea.
      const visible = (el) => el && el.offsetParent !== null;
      return (
        document.querySelector('[data-testid*="message"] textarea') ||
        document.querySelector('textarea[name*="message" i]') ||
        document.querySelector('[data-testid*="message"] input[type="text"]') ||
        document.querySelector('input[name*="message" i]') ||
        document.querySelector('[placeholder*="bericht" i]') ||
        document.querySelector('[aria-label*="bericht" i]') ||
        Array.from(document.querySelectorAll("textarea")).find(visible) ||
        Array.from(document.querySelectorAll('input[type="text"], input:not([type])')).find(visible) ||
        null
      );
    }

    showBanner("script actief op marktplaats.nl, advertentienummer: " + adNumber, "#1f3049");

    async function tryAutofill() {
      const text = await consumePendingMessage();
      if (!text) {
        showBanner("geen klaarstaand bericht gevonden voor " + adNumber, "#a33");
        return;
      }
      showBanner("bericht gevonden, zoeken naar tekstveld...", "#1f3049");

      // Wacht tot het berichtenformulier (na evt. klik op "Bericht") verschijnt.
      // Klikt bewust NIET zelf op "Bericht" in deze eerste, voorzichtige versie
      // - Twan klikt dat zelf aan, zodat er geen enkele twijfel is dat dit
      // script uit zichzelf een formulier opent. Zie README.md voor de
      // afweging om dit later evt. wel te automatiseren.
      const observer = new MutationObserver(() => {
        const textarea = findMessageTextarea();
        if (textarea && !textarea.value) {
          setReactControlledValue(textarea, text);
          observer.disconnect();
          showBanner("tekstveld gevonden en ingevuld - NIET verstuurd, controleer zelf", "#2a7");
          console.info("[dealhunter-bridge] Bericht ingevuld - NIET verstuurd. Controleer en verstuur zelf.");
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });

      // Ook direct proberen, voor het geval het veld al open staat.
      const immediate = findMessageTextarea();
      if (immediate && !immediate.value) {
        setReactControlledValue(immediate, text);
        observer.disconnect();
        showBanner("tekstveld gevonden en ingevuld - NIET verstuurd, controleer zelf", "#2a7");
      }

      // Stop na 60s sowieso met zoeken, om niet oneindig te blijven draaien.
      setTimeout(() => {
        observer.disconnect();
        showBanner("60s verstreken, geen tekstveld gevonden om in te vullen", "#a33");
      }, 60000);
    }

    tryAutofill();
    // Marktplaats' eigen flow gebruikt een URL-hash (#action=...) om het
    // berichtvenster na een verplichte login opnieuw te openen - vang dat op.
    window.addEventListener("hashchange", tryAutofill);
  }
})();
