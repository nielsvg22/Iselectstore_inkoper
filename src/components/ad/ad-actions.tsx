"use client";
import { ArrowUpRight, Copy, EyeOff, MessageSquareText, RefreshCw, ShoppingCart, Sliders, Sparkles, Star, ThumbsUp } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/form";
import { api, ApiError } from "@/lib/client-api";
import { eurosToCents } from "@/lib/format";
import { stageMessageForBridge } from "@/lib/dealhunter-bridge";

interface OutreachMessage {
  id: string;
  label: string;
  text: string;
}

export function AdActions({ adId, url, isDemo, userState, purchased, askingCents }: { adId: string; url: string; isDemo: boolean; userState: string; purchased: boolean; askingCents: number | null }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [buyOpen, setBuyOpen] = React.useState(false);
  const [price, setPrice] = React.useState(askingCents != null ? String(askingCents / 100) : "");
  const [msgOpen, setMsgOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<OutreachMessage[] | null>(null);
  const [aiBusy, setAiBusy] = React.useState(false);

  async function run(key: string, fn: () => Promise<unknown>, ok: string) {
    setBusy(key);
    try {
      await fn();
      toast(ok);
      router.refresh();
    } catch (e) {
      toast((e as Error).message, "err");
    } finally {
      setBusy(null);
    }
  }
  const setState = (s: string, ok: string) => run(s, () => api(`/api/ads/${adId}`, { method: "PATCH", body: { userState: s } }), ok);

  async function openMessageDialog() {
    setMsgOpen(true);
    if (messages) return;
    try {
      const r = await api<{ messages: OutreachMessage[] }>(`/api/ads/${adId}/messages`);
      setMessages(r.messages);
    } catch (e) {
      toast((e as Error).message, "err");
      setMessages([]);
    }
  }

  async function genAi() {
    setAiBusy(true);
    try {
      const r = await api<{ text: string }>(`/api/ads/${adId}/messages/ai`, { method: "POST", body: {} });
      setMessages((prev) => [{ id: `ai-${Date.now()}`, label: "AI-concept", text: r.text }, ...(prev ?? [])]);
    } catch (e) {
      toast(e instanceof ApiError ? e.message : (e as Error).message, "err");
    } finally {
      setAiBusy(false);
    }
  }

  async function copyAndOpen(text: string) {
    const staging = stageMessageForBridge(url, text);
    try {
      await navigator.clipboard.writeText(text);
      toast("Bericht gekopieerd — plak het in de chat op Marktplaats");
    } catch {
      toast("Kopiëren mislukt — selecteer en kopieer de tekst handmatig", "err");
    }
    const bridgeStatus = await staging;
    toast("[brug] " + bridgeStatus);
    window.open(url, "_blank", "noopener,noreferrer");
  }

  return (
    <div className="space-y-2.5">
      {isDemo ? (
        <Button variant="outline" className="w-full" disabled title="Voorbeelddata heeft geen echte advertentie">Geen echte advertentie (voorbeeld)</Button>
      ) : (
        <>
          <a href={url} target="_blank" rel="noopener noreferrer" className="block">
            <Button className="w-full">Bekijk op Marktplaats <ArrowUpRight className="h-4 w-4" /></Button>
          </a>
          <Button variant="secondary" className="w-full" onClick={openMessageDialog}>
            <MessageSquareText className="h-4 w-4" />Stuur bericht
          </Button>
        </>
      )}
      <div className="grid grid-cols-2 gap-2">
        <Button variant={userState === "INTERESTING" ? "soft" : "secondary"} size="sm" loading={busy === "INTERESTING"} onClick={() => setState(userState === "INTERESTING" ? "NONE" : "INTERESTING", userState === "INTERESTING" ? "Markering verwijderd" : "Gemarkeerd als interessant")}>
          <ThumbsUp className="h-3.5 w-3.5" />{userState === "INTERESTING" ? "Interessant ✓" : "Interessant"}
        </Button>
        <Button variant={userState === "FAVORITE" ? "soft" : "secondary"} size="sm" loading={busy === "FAVORITE"} onClick={() => setState(userState === "FAVORITE" ? "NONE" : "FAVORITE", userState === "FAVORITE" ? "Uit favorieten gehaald" : "Toegevoegd aan favorieten")}>
          <Star className="h-3.5 w-3.5" />{userState === "FAVORITE" ? "Favoriet ✓" : "Favoriet"}
        </Button>
        <Button variant="secondary" size="sm" loading={busy === "IGNORED"} onClick={() => run("IGNORED", async () => { await api(`/api/ads/${adId}`, { method: "PATCH", body: { userState: "IGNORED" } }); router.push("/"); }, "Advertentie genegeerd")}>
          <EyeOff className="h-3.5 w-3.5" />Negeren
        </Button>
        <Button variant="secondary" size="sm" disabled={purchased} onClick={() => setBuyOpen(true)}>
          <ShoppingCart className="h-3.5 w-3.5" />{purchased ? "Gekocht ✓" : "Gekocht"}
        </Button>
      </div>
      <Button variant="outline" size="sm" className="w-full" loading={busy === "re"} onClick={() => run("re", () => api(`/api/ads/${adId}/reanalyze`, { method: "POST", body: {} }), "Analyse opnieuw berekend")}>
        <RefreshCw className="h-3.5 w-3.5" />Herbereken analyse
      </Button>
      <Button variant="ghost" size="sm" className="w-full" onClick={() => document.getElementById("kosten")?.scrollIntoView({ behavior: "smooth" })}>
        <Sliders className="h-3.5 w-3.5" />Bewerk kosten &amp; correcties
      </Button>
      <Dialog open={buyOpen} onClose={() => setBuyOpen(false)} title="Markeer als gekocht">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run("buy", async () => { await api(`/api/ads/${adId}/purchase`, { body: { status: "BOUGHT", buyPriceCents: eurosToCents(price) } }); setBuyOpen(false); }, "Toegevoegd aan Mijn inkopen");
          }}
        >
          <Field label="Werkelijke inkoopprijs (€)" htmlFor="buyprice" hint="Overige gegevens (reparatie, verkoop) vul je in bij Mijn inkopen.">
            <Input id="buyprice" type="number" min="0" step="1" required value={price} onChange={(e) => setPrice(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" loading={busy === "buy"}>Opslaan</Button>
        </form>
      </Dialog>
      <Dialog open={msgOpen} onClose={() => setMsgOpen(false)} title="Stuur bericht">
        <a className="block p-2 text-sm underline" href="/api/adh-bridge-v2" download>Download Safari-brug v0.2.0</a>
        <div className="space-y-3">
          <p className="text-sm text-muted">
            Kies een conceptbericht, kopieer het en plak het zelf in de Marktplaats-chat. Er wordt nooit automatisch iets verstuurd.
          </p>
          <Button variant="outline" size="sm" className="w-full" loading={aiBusy} onClick={genAi}>
            <Sparkles className="h-3.5 w-3.5" />Genereer met AI
          </Button>
          {messages === null ? (
            <p className="py-4 text-center text-sm text-muted">Bezig met laden…</p>
          ) : messages.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted">Geen conceptberichten beschikbaar.</p>
          ) : (
            <ul className="space-y-2">
              {messages.map((m) => (
                <li key={m.id} className="rounded-2xl border border-card-border p-3">
                  <p className="mb-2 text-xs font-medium text-muted">{m.label}</p>
                  <p className="mb-3 whitespace-pre-wrap text-sm">{m.text}</p>
                  <Button size="sm" variant="secondary" className="w-full" onClick={() => copyAndOpen(m.text)}>
                    <Copy className="h-3.5 w-3.5" />Kopieer &amp; open Marktplaats
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </div>
  );
}
