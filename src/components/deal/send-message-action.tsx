"use client";
import { MessageSquareText, Sparkles } from "lucide-react";
import * as React from "react";
import { useToast } from "@/components/toast";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { api, ApiError } from "@/lib/client-api";
import { stageMessageForBridge } from "@/lib/dealhunter-bridge";

interface OutreachMessage {
  id: string;
  label: string;
  text: string;
}

/** Compacte "Stuur bericht"-knop voor in lijst-/kaartweergaven (Radar, Deals). Zelfde endpoints als de ad-detailpagina. */
export function SendMessageAction({ adId, url, isDemo }: { adId: string; url: string; isDemo: boolean }) {
  const toast = useToast();
  const [open, setOpen] = React.useState(false);
  const [messages, setMessages] = React.useState<OutreachMessage[] | null>(null);
  const [aiBusy, setAiBusy] = React.useState(false);

  if (isDemo) return null;

  async function openDialog() {
    setOpen(true);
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
    // Kopiëren blijft altijd gebeuren, ongeacht of de experimentele
    // invulbrug (userscript) geïnstalleerd is — dit is de gegarandeerde
    // terugvaloptie (zie prototypes/marktplaats-userscript-bridge/README.md).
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
    <>
      <button type="button" className="inline-flex items-center gap-1 text-sm text-muted hover:text-foreground" onClick={openDialog}>
        <MessageSquareText className="h-3.5 w-3.5" />Stuur bericht
      </button>
      <Dialog open={open} onClose={() => setOpen(false)} title="Stuur bericht">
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
                    Kopieer &amp; open Marktplaats
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Dialog>
    </>
  );
}
