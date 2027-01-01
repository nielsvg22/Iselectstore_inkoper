# Marktplaats-berichten automatiseren — onderzoek + prototype

Status: **prototype, lokaal, niet gedeployed.** Niets hiervan verstuurt berichten of biedingen automatisch; de bestaande kopieerfunctie blijft in alle gevallen werken. Niets hiervan is naar productie of test gepusht zonder akkoord.

## 1. Samenvatting / aanbeveling

De beste haalbare oplossing die **ook op telefoon werkt** is een **userscript-brug**: één gebruikersscript (te installeren via een gratis userscript-manager — Safari: "Userscripts"-app op iOS, Android: Violentmonkey in Firefox, desktop: Tampermonkey/Violentmonkey) dat op Apple Deal Hunter het bericht klaarzet, en op marktplaats.nl datzelfde bericht automatisch in het berichtenvak invult. De gebruiker hoeft dan alleen nog te controleren en zelf op **Versturen** te klikken — er wordt nooit iets automatisch verstuurd.

Dit is **beter dan kopiëren-en-plakken** (bespaart de plak-stap, werkt overal), maar **vereist eenmalige installatie door Twan** van een gratis app/extensie — dat is geen softwarekosten, wel een kleine eenmalige handeling. Een volledig native app (iOS/Android) zou dezelfde eindervaring kunnen geven zonder userscript-manager te hoeven installeren, maar kost aanzienlijk meer tijd/geld en moet door een appstore-reviewproces (zie §5).

## 2. Wat is bewezen vs. aanname vs. nog te testen

**Bewezen (live getest, in deze sessie):**
- Marktplaats heeft geen officiële berichten-API voor reguliere verkopers (eerder onderzoek, bevestigd).
- Marktplaats' berichtenwidget (`SellerContactOptions`-JS-bundel) leest alleen een `ACTION`-sleutel uit de URL-hash, géén berichttekst-parameter — live nagekeken in hun eigen, actuele minified JS.
- Marktplaats ondersteunt wél **Universal Links (iOS)** en **App Links (Android)** naar een eigen native app (`nl.marktplaats.android`, app-ID's `4ANFEUTV3A.com.marktplaats.iphone` / `2BE77TMBUN.com.marktplaats.iphone`) — live opgehaald uit hun eigen `.well-known/apple-app-site-association` en `.well-known/assetlinks.json`. De paden omvatten inderdaad `/link/ad/*`, `/link/messages/*`, `/link/mijnberichten/*`, `/link/deal/*`, `/link/aanbieding/*`, `/link/open/*`, zoals ook in eerder onderzoek gevonden. Dit zijn echter **navigatie**-deeplinks (open deze pagina/dit scherm in de app); er is **geen bewijs gevonden** van een parameter die een bericht vooraf invult.
- De kern-techniek om een React-controlled tekstveld programmatisch te vullen (native property-setter + `input`-event, in plaats van `.value =`) **werkt aantoonbaar**: getest tegen een echte, live React-component (niet Marktplaats zelf, zie §3) — naief instellen liet de verstuurknop uitgeschakeld, de workaround schakelde 'm aantoonbaar in, zonder ooit te klikken.
- `GM.setValue`/`GM.getValue` in userscript-managers is per-script opgeslagen (niet per domein) — dit is gedocumenteerd platformgedrag (violentmonkey.github.io/api/gm/), niet iets Marktplaats-specifieks, dus niet apart live getest.

**Expliciet NIET getest, en waarom niet:**
- Of de exacte CSS-selector van het échte, ingelogde Marktplaats-berichtenveld overeenkomt met de gok in `combined.user.js`. Om dit te testen moet je ingelogd zijn. Ik heb **bewust geen Marktplaats-inloggegevens gebruikt** in een geautomatiseerde (headless-browser) sessie — dat is precies het soort actie dat als geautomatiseerd/bot-gedrag gezien kan worden en buiten de afgesproken veiligheidsgrenzen valt. Dit moet Twan zelf, handmatig ingelogd, testen (zie §6, stappenplan).
- Of de React-workaround-techniek specifiek op Marktplaats' eigen berichtenformulier werkt (wel aantoonbaar op React in het algemeen, zie hierboven) — zelfde reden.
- Gedrag bij de officiële Marktplaats-app op de telefoon (zie §4) — vereist een echt toestel.

## 3. Hoe het prototype werkt

Eén bestand, `combined.user.js`, met twee `@match`-regels:
- Op `deals(-test).85.190.105.138.nip.io`: registreert `window.__dealHunterBridge.stage(url, tekst)`. De bestaande "Stuur bericht"-knop (`send-message-action.tsx`, `ad-actions.tsx`) roept dit — via het nieuwe, feature-detecte hulpbestand `src/lib/dealhunter-bridge.ts` — aan vlak vóórdat hij zoals altijd het klembord vult en de advertentie opent. **Is het script niet geïnstalleerd, dan gebeurt er niets anders dan vandaag.**
- Op `www.marktplaats.nl/v/*`: haalt het advertentienummer (bijv. `m2483133120`) uit de eigen URL, zoekt in de gedeelde `GM`-opslag naar een klaarstaand bericht voor precies dát nummer, en vult — als gevonden — het berichtenveld in met de React-veilige techniek. Het bericht wordt na gebruik direct uit de opslag verwijderd (voorkomt dat het later bij de verkeerde advertentie belandt).

Sleutelkeuze: het **Marktplaats-advertentienummer**, niet Apple Deal Hunter's eigen interne ID — zodat beide scripthelften onafhankelijk, puur op basis van hun eigen pagina-URL, weten welk bericht bij welke advertentie hoort. Dit voorkomt ook de "bericht bij verkeerde verkoper"-situatie bij meerdere tegelijk geopende tabbladen: elk tabblad leest alleen de entry die bij zíjn eigen advertentienummer hoort.

Bestanden:
- `combined.user.js` — het userscript zelf
- `src/lib/dealhunter-bridge.ts` — feature-detect-hook in de bestaande app
- Aanpassingen in `send-message-action.tsx` / `ad-actions.tsx` — roepen de hook aan, vóór het bestaande kopieer-en-open-gedrag (dat **altijd** blijft gebeuren)

## 4. Open vragen die alleen op een echt toestel te beantwoorden zijn

- **Opent de officiële Marktplaats-app de advertentie in plaats van de browser?** Omdat onze "Ga naar advertentie"/"Stuur bericht"-knoppen de link via JavaScript (`window.open()`) openen in plaats van een directe `<a>`-tik, is de kans kleiner dat iOS/Android de Universal/App Link naar de native app omleidt (dat gebeurt doorgaans alleen bij een directe, door de gebruiker getikte link). Dit is **aannemelijk maar niet hard bevestigd** — als Twan nu al zonder problemen "Ga naar advertentie" gebruikt en in de browser blijft, is dat in de praktijk al het bewijs. Gebeurt het wél (de native app opent), dan werkt het userscript sowieso niet (userscripts draaien alleen in een browser, niet in de native app) — in dat geval blijft alleen de bestaande kopieerfunctie over, en moet Twan het bericht zelf in de app plakken.
- **Exacte DOM-structuur van het ingelogde berichtenformulier** (zie §2).
- **Werkt "Userscripts" op iOS Safari zonder haperingen op marktplaats.nl specifiek?** (de app zelf is bekend en werkt algemeen goed, maar is niet site-specifiek getest door mij).

## 5. Alternatieve oplossingsrichtingen (uit de opdracht), kort afgewogen

| Optie | Haalbaarheid | Ontwikkeltijd | Kosten | Oordeel |
|---|---|---|---|---|
| **Userscript-brug (dit prototype)** | Hoog qua techniek (bewezen kern-mechanisme), onzeker qua exacte selectors | 1–3 dagen incl. testen door Twan | €0 (gratis userscript-managers) | **Aanbevolen volgende stap** |
| Safari Web Extension in een eigen native iOS-app | Technisch mogelijk (iOS 15+), maar vereist Apple Developer-account (€99/jaar), App Store-review, Swift/Xcode-project | Weken, niet dagen | €99/jaar + bouwtijd | Alleen zinvol als userscript-aanpak om een andere reden niet werkt |
| Android Accessibility Service | Technisch mogelijk, maar Google Play hanteert sinds 2023 strenge beperkingen op Accessibility Services voor dit soort doeleinden (reëel afwijzingsrisico) | Weken | Play Developer-fee (eenmalig $25) + bouwtijd | Afgeraden: regelgevingsrisico weegt niet op tegen de winst t.o.v. de userscript-aanpak |
| Marktplaats-deeplinks met voorinvulling | **Niet mogelijk** — alleen navigatie-deeplinks bevestigd, geen content-parameter gevonden | n.v.t. | n.v.t. | Afgevallen |
| Web Share Target API | Marktplaats' eigen (web)app registreert zich niet als share-target voor platte tekst naar een specifiek gesprek — alleen relevant als Marktplaats dat ooit zelf zou aanbieden | n.v.t. | n.v.t. | Afgevallen, geen aanknopingspunt gevonden |

## 6. Concreet stappenplan om dit prototype echt te verifiëren (door Twan, niet door mij)

1. Installeer de userscript-manager (Userscripts op iOS / Violentmonkey op Android-Firefox of desktop).
2. Installeer `combined.user.js` (voeg de `@match`-regel toe voor `deals.85.190.105.138.nip.io` in plaats van alleen de testomgeving, zodra akkoord).
3. Open Apple Deal Hunter, klik op "Stuur bericht" bij een echte advertentie, kies een conceptbericht.
4. **Niet** op "Versturen" klikken op Marktplaats — alleen checken: staat het bericht al in het veld? Is de selector dus goed, of moet die worden aangepast?
5. Pas zo nodig de selector in `findMessageTextarea()` aan op basis van wat je ziet (rechtermuisknop → Inspecteren op het werkelijke veld), en herhaal.
6. Pas als dit betrouwbaar werkt: overwegen of Twan zelf voortaan op "Versturen" klikt (blijft altijd zo) en of we dit breder willen uitrollen (eigen hosting van het script + instructie, geen extra serverkosten nodig).

## 7. Veiligheid — hoe dit aan de gestelde voorwaarden voldoet

- Geen automatische verzending: het script vult alleen het tekstveld; de `Versturen`-knop wordt nooit aangeklikt door code.
- Geen automatische biedingen: niet geïmplementeerd, niet onderzocht als automatisering.
- Geen massa-acties: één advertentie per keer, geïnitieerd door een expliciete klik van Twan.
- Geen opslag/uitlezen van Marktplaats-inloggegevens: het script raakt nooit cookies, sessietokens of wachtwoorden aan; het enige dat wordt opgeslagen is de klaargezette bErichttekst zelf, tijdelijk (10 minuten), lokaal in de userscript-manager's eigen opslag op het apparaat van Twan.
- Minimale rechten: `@match` is beperkt tot exact de twee relevante domeinen, geen `@match *://*/*`.
- Bestaande kopieerfunctie blijft altijd de terugvaloptie, ongeacht of het script actief is.
