import { outreachBid } from "../format-outreach";
import type { Advertisement, AppleProduct, DealAnalysis, ProductSpecification } from "@prisma/client";
import { formatEuro } from "../format";

export interface OutreachMessage {
  id: string;
  label: string;
  text: string;
}

function specValue(specs: ProductSpecification[], key: string): string | null {
  return specs.find((s) => s.key === key)?.value ?? null;
}

/**
 * Bouwt een paar kant-en-klare openingsberichten op basis van de al geanalyseerde
 * advertentiegegevens. Puur template-gebaseerd (geen AI-aanroep): snel, gratis,
 * en bevat nooit verzonnen cijfers, omdat alleen al vastgestelde velden worden
 * ingevuld. Twan plakt het bericht zelf in de Marktplaats-chat en verstuurt zelf.
 */
export function buildOutreachMessages(
  ad: Pick<Advertisement, "title">,
  product: Pick<AppleProduct, "modelLabel"> | null,
  specs: ProductSpecification[],
  current: Pick<DealAnalysis, "maxBidCents"> | null,
): OutreachMessage[] {
  const naam = product?.modelLabel || ad.title;
  const battery = specValue(specs, "batteryHealth");
  const messages: OutreachMessage[] = [];

  messages.push({
    id: "beschikbaar",
    label: "Vraag of 'm nog te koop is",
    text: `Hoi,\n\nIs de ${naam} nog te koop? Zou je er nog een paar extra foto's van kunnen sturen?\n\nAlvast bedankt!`,
  });

  if (!battery) {
    messages.push({
      id: "conditie",
      label: "Vraag naar batterij/conditie",
      text: `Hoi,\n\nIk heb interesse in je ${naam}. Wat is de batterijconditie (percentage) en zijn er gebruikssporen of schade?\n\nGroet!`,
    });
  }

  const bid = outreachBid(current?.maxBidCents ?? 0);
  if (bid > 0) {
    messages.push({
      id: "bod",
      label: "Doe een bod",
      text: `Hoi,\n\nLeuk toestel! Zou je 'm willen verkopen voor ${formatEuro(bid)}? Ik kan snel ophalen of overmaken.\n\nGroet!`,
    });
  }

  return messages;
}
