import { describe, expect, it } from "vitest";
import { buildOutreachMessages } from "@/lib/messages/templates";

describe("openingsberichten", () => {
  it("vraagt naar batterijconditie als die onbekend is", () => {
    const messages = buildOutreachMessages({ title: "iPhone 13 128GB" }, { modelLabel: "iPhone 13 128GB" }, [], null);
    expect(messages.some((m) => m.id === "conditie")).toBe(true);
    expect(messages.some((m) => m.id === "bod")).toBe(false);
  });

  it("laat de batterijvraag weg als de batterijconditie al bekend is", () => {
    const messages = buildOutreachMessages(
      { title: "iPhone 13 128GB" },
      { modelLabel: "iPhone 13 128GB" },
      [{ id: "s1", productId: "p1", key: "batteryHealth", value: "92", source: "SELLER_CLAIM", evidence: "batterij 92%" }],
      null,
    );
    expect(messages.some((m) => m.id === "conditie")).toBe(false);
  });

  it("voegt een bod-bericht toe als er een maximaal bod bekend is", () => {
    const messages = buildOutreachMessages({ title: "iPhone 13 128GB" }, { modelLabel: "iPhone 13 128GB" }, [], { maxBidCents: 35000 });
    const bod = messages.find((m) => m.id === "bod");
    expect(bod?.text).toContain("350");
    expect(bod?.text).toMatch(/€\s?350/);
  });

  it("gebruikt de advertentietitel als er nog geen productherkenning is", () => {
    const messages = buildOutreachMessages({ title: "Mooie iPad te koop" }, null, [], null);
    expect(messages[0].text).toContain("Mooie iPad te koop");
  });
});
