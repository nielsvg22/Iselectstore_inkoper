import { HttpError } from "@/lib/auth";
import { routeP } from "@/lib/api";
import { getAdDetail } from "@/lib/queries";
import { buildOutreachMessages } from "@/lib/messages/templates";

/** Kant-en-klare, template-gebaseerde openingsberichten. Geen AI-aanroep, dus altijd beschikbaar. */
export const GET = routeP<{ id: string }>(async (_req, { params }) => {
  const d = await getAdDetail(params.id);
  if (!d) throw new HttpError(404, "Advertentie niet gevonden");
  const messages = buildOutreachMessages(d.ad, d.ad.product, d.ad.product?.specs ?? [], d.current);
  return { messages };
});
