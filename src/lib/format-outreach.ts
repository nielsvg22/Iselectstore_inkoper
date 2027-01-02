export function formatOutreach(text: string): string {
  return text.trim().replace(/\r\n?/g, "\n")
    .replace(/^((?:Hi|Hoi|Hey|Hallo|Dag|Beste|Goedemorgen|Goedemiddag|Goedenavond)(?: [\p{L}'’-]+){0,3}[,!])\s+([a-zà-ÿ]?)/iu,
      (_, greeting, letter) => greeting + "\n\n" + letter.toUpperCase())
    .replace(/([.!?]|\n)\s*(Groet(?:jes)?|(?:Met )?vriendelijke groet(?:en)?|Mvg|Alvast bedankt|Bedankt)([!.]?|,\s*[\p{L}'’-]+(?: [\p{L}'’-]+){0,3})$/iu,
      (_, end, closing, suffix) => end.trim() + "\n\n" + closing + suffix.replace(/^,\s*/, ",\n"));
}

// Alleen het conceptbod afronden, nooit de opgeslagen inkoopgrens.
export function outreachBid(cents: number): number {
  return Math.max(Math.floor(cents / 1000) * 1000, Math.floor(cents / 2500) * 2500);
}
