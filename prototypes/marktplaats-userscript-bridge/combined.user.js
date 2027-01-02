// ==UserScript==
// @name         Apple Deal Hunter - Marktplaats bridge PROTOTYPE
// @namespace    iselectstore.apple-deal-hunter
// @version      0.3.0
// @description  Manual drafts plus explicit single-seller send test on deals-test.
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
  const TEST_TEXT = "Hoi,\n\nDit is een testbericht van Deal Hunter. Je hoeft niet te reageren.\n\nGroet!";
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
    el.textContent = "[Brug 0.3.0] " + msg;
  }

  // ---------------------------------------------------------------------
  // HELFT A: draait op Apple Deal Hunter (zender)
  // ---------------------------------------------------------------------
  if (location.hostname.endsWith(".nip.io")) {
    const test = document.createElement("button");
    test.textContent = "Testbericht 26607609";
    test.style.cssText = "position:fixed;bottom:12px;right:12px;z-index:2147483647;background:#075;color:white;padding:10px;border-radius:12px";
    document.body.append(test);
    test.onclick = async e => {
      if (!e.isTrusted || test.disabled) return;
      const raw = prompt("Plak de Marktplaats-link van verkoper 26607609");
      if (!raw) return;
      try {
        const url = new URL(raw.trim());
        const ad = extractAdNumber(url.pathname);
        if (!ad || !((url.origin === "https://link.marktplaats.nl" && url.pathname === "/" + ad) ||
            (url.origin === "https://www.marktplaats.nl" && url.pathname.startsWith("/v/"))))
          return showBanner("Gebruik een directe advertentielink of link.marktplaats.nl", "#a33");
        if (!confirm("Een echt bericht automatisch versturen naar 26607609 voor " + ad + "?\n\n" + TEST_TEXT)) return;
        test.disabled = true;
        const key = "adh-test:" + ad;
        const old = await GM.getValue(key, "");
        if (old === "used" || (old && Date.now() - JSON.parse(old).created < 60000)) return showBanner("Test al gestart of gebruikt.", "#a33");
        const nonce = crypto.randomUUID();
        const value = JSON.stringify({nonce, created: Date.now()});
        await GM.setValue(key, value);
        if (await GM.getValue(key) !== value) throw Error();
        location.assign(url.origin + url.pathname + "#adh-test=" + nonce);
      } catch {
        showBanner("Link of testopslag ongeldig.", "#a33");
      } finally { test.disabled = false; }
    };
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
      store[adNumber] = { text, createdAt: now, autoOpen: true };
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

    function setReactControlledValue(el, text) {
      const proto = el.tagName === "TEXTAREA" ? window.HTMLTextAreaElement.prototype : window.HTMLInputElement.prototype;
      const setter = Object.getOwnPropertyDescriptor(proto, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    }

    const edited = new WeakSet();
    document.addEventListener("input", e => {
      if (e.isTrusted && e.target instanceof HTMLTextAreaElement) edited.add(e.target);
    }, true);

    function isMessageField(el) {
      if (!el.getClientRects().length || el.disabled || el.readOnly) return false;
      for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
        const labels = Array.from(box.querySelectorAll('button,[role="button"],input[type="submit"]'))
          .filter(b => b.getClientRects().length)
          .map(b => (b.textContent || b.value || b.getAttribute("aria-label") || "").trim().toLowerCase());
        if (labels.includes("stuur bericht") && labels.includes("annuleren") &&
            box.querySelectorAll("textarea").length === 1) return true;
      }
      return false;
    }

    function verified() {
      const configs = Array.from(document.scripts).map(s => s.textContent.trim())
        .filter(t => t.includes("window." + "__CONFIG__ = {"));
      if (configs.length !== 1) return false;
      const raw = configs[0].split("window." + "__CONFIG__ = ");
      if (raw.length !== 2) return false;
      const listing = JSON.parse(raw[1].replace(/;$/, "")).listing;
      return listing.itemId === adNumber && listing.seller.id === 26607609 &&
        /^\/u\/[^/]+\/26607609\/$/.test(listing.seller.sellerProfileUrl);
    }

    async function fill() {
      const key = "adh-test:" + adNumber;
      const record = await GM.getValue(key, "");
      const trial = record && record !== "used" ? JSON.parse(record) : null;
      const testing = !!trial && location.hash === "#adh-test=" + trial.nonce;
      const href = location.href;
      const safe = () => testing && location.href === href && !document.hidden &&
        Date.now() >= trial.created && Date.now() - trial.created < 60000 && verified();
      if (testing && !safe()) return showBanner("Test geblokkeerd. Controleer verkoper en starttijd.", "#a33");
      const entry = testing ? {text: TEST_TEXT, createdAt: trial.created, autoOpen:true} : (await readStore())[adNumber];
      if (!entry || !entry.text || !Number.isFinite(entry.createdAt) ||
          Date.now() - entry.createdAt > MAX_AGE_MS) return showBanner("Geen actueel bericht voor " + adNumber);
      showBanner("Bericht klaar voor " + adNumber);
      const visible = el => el.getClientRects().length && getComputedStyle(el).visibility === "visible" && getComputedStyle(el).opacity !== "0";
      const opener = () => {
        if (document.hidden || document.querySelectorAll("dialog[open]").length ||
            Array.from(document.querySelectorAll('[role="dialog"],[aria-modal="true"],textarea')).some(visible)) return null;
        const buttons = Array.from(document.querySelectorAll("button")).filter(b =>
          visible(b) && !b.form && !b.matches(":disabled") &&
          !b.closest('form,[inert],[hidden],[aria-hidden="true"],[aria-disabled="true"]') &&
          !b.matches('[type="submit" i],[type="reset" i],[form],[formaction]') &&
          b.innerText.trim().toLowerCase() === "bericht" &&
          (!b.getAttribute("aria-label") || b.getAttribute("aria-label").trim().toLowerCase() === "bericht"));
        return buttons.length === 1 ? buttons[0] : null;
      };
      let attempted = false;
      const start = Date.now();
      const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
      const end = Math.min(Date.now() + 120000, entry.createdAt + MAX_AGE_MS);
      const sameAd = () => extractAdNumber(location.pathname) === adNumber;
      const fields = () => Array.from(document.querySelectorAll("textarea")).filter(isMessageField);
      while (sameAd() && Date.now() < end) {
        await sleep(250);
        const list = fields();
        if (list.length !== 1) {
          if (!attempted && sameAd() && entry.autoOpen && Date.now() >= entry.createdAt &&
              Date.now() - entry.createdAt < 30000 && Date.now() - start < 6000) {
            const button = opener();
            if (button) {
              attempted = true;
              if (testing) {
                if (safe()) button.click();
                continue;
              }
              const store = await readStore();
              const pending = store[adNumber];
              if (!pending || !pending.autoOpen || pending.createdAt !== entry.createdAt) continue;
              pending.autoOpen = false;
              await writeStore(store);
              if (sameAd() && opener() === button) button.click();
            }
          }
          if (Date.now() - start > 3000 && Date.now() - start < 3500)
            showBanner("Nog geen berichtveld. Tik zo nodig zelf op Bericht.");
          continue;
        }
        attempted = true;
        const el = list[0];
        const initial = el.value;
        await sleep(300);
        const current = testing ? entry : (await readStore())[adNumber];
        if (!sameAd() || !current || current.createdAt !== entry.createdAt ||
            current.text !== entry.text || Date.now() >= end) return;
        const check = fields();
        if (check.length !== 1 || check[0] !== el || el.value !== initial) continue;
        const standard = /^Beste [^,\r\n]+,\s*\n\s*Ik heb een vraag over '[^\r\n]+'\.\s*\n\s*Met vriendelijke groet,\s*\n[^\r\n]+$/.test(initial.trim());
        if (edited.has(el) || (initial.trim() && !standard)) return showBanner("Eigen of onbekende tekst behouden. Plak indien nodig.");
        if (testing && !safe()) return showBanner("Test geblokkeerd.", "#a33");
        setReactControlledValue(el, entry.text);
        await sleep(500);
        if (!sameAd() || !el.isConnected || el.value !== entry.text)
          return showBanner("Invullen niet bevestigd. Controleer het veld.", "#a33");
        if (testing) {
          const stop = () => showBanner("Test gestopt. Geen automatische herhaling.", "#a33");
          if (!navigator.locks || !attempted) return stop();
          return navigator.locks.request(key, async () => {
            const ready = () => {
              if (!safe() || edited.has(el) || !el.isConnected || fields().length !== 1 ||
                  !isMessageField(el) || el.value !== TEST_TEXT) return null;
              const buttons = Array.from(document.querySelectorAll("button")).filter(b =>
                visible(b) && b.innerText.trim().toLowerCase() === "stuur bericht");
              const b = buttons[0];
              if (buttons.length !== 1 || b.matches(":disabled,[aria-disabled=true],[formaction],[form]")) return null;
              for (let box = el.parentElement; box && box !== document.body; box = box.parentElement) {
                if (!box.contains(b)) continue;
                if (box.querySelectorAll("textarea").length !== 1 ||
                    Array.from(box.querySelectorAll("input")).some(i => i.type !== "hidden" && i.value) ||
                    !Array.from(box.querySelectorAll("button")).some(c => visible(c) && c.innerText.trim() === "Annuleren")) return null;
                return b;
              }
            };
            if (await GM.getValue(key) !== record || !ready()) return stop();
            await GM.setValue(key, "used");
            if (await GM.getValue(key) !== "used") return stop();
            const button = ready();
            if (!button) return stop();
            button.click();
            showBanner("Test: verzendknop ingedrukt. Controleer ontvangst.", "#287");
          });
        }
        const store = await readStore();
        if (store[adNumber]?.createdAt === entry.createdAt && store[adNumber].text === entry.text) {
          delete store[adNumber];
          await writeStore(store);
        }
        return showBanner("Ingevuld voor " + adNumber + " - controleer zelf, niet verstuurd", "#287");
      }
      showBanner("Geen uniek berichtvenster gevonden. Plak handmatig.");
    }
    fill().catch(() => showBanner("Fout bij lezen of invullen. Controleer het veld.", "#a33"));
  }
})();
