import { HttpError } from "@/lib/auth";
import { routeP } from "@/lib/api";
import { getAdDetail } from "@/lib/queries";
import { createProvider } from "@/lib/ai/provider";
import { generateAiOutreachMessage } from "@/lib/messages/ai";
import { getConfig, getSecret } from "@/lib/settings/store";

/** Genereert op aanvraag één AI-conceptbericht. Nooit automatisch en nooit verstuurd door het systeem zelf. */
export const POST = routeP<{ id: string }>(async (_req, { params }) => {
  const d = await getAdDetail(params.id);
  if (!d) throw new HttpError(404, "Advertentie niet gevonden");
  const cfg = await getConfig();
  const provider = createProvider(cfg, await getSecret("ai.apiKey"));
  const result = await generateAiOutreachMessage(d.ad, d.ad.product, d.ad.product?.specs ?? [], d.current, cfg, provider);
  if (!result.text) throw new HttpError(422, result.skippedReason ?? "Kon geen conceptbericht genereren");
  return { text: result.text };
});
