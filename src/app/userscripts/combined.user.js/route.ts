import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";

/**
 * Serveert het prototype-userscript als een echte download (Content-Disposition:
 * attachment), zoals Tampermonkey/Violentmonkey/Userscripts (iOS) verwachten voor
 * hun "tik op een .user.js-link" installatieflow. Een gewone, inline weergegeven
 * pagina (zoals via public/ static serving) laat Safari het bestand als tekst
 * renderen in plaats van als downloadbaar bestand aanbieden, wat de
 * metadata-detectie van de userscript-extensie onbetrouwbaar maakt.
 */
export async function GET() {
  const filePath = path.join(process.cwd(), "prototypes/marktplaats-userscript-bridge/combined.user.js");
  const content = await readFile(filePath, "utf-8");
  return new NextResponse(content, {
    status: 200,
    headers: {
      "Content-Type": "text/javascript; charset=utf-8",
      "Content-Disposition": 'attachment; filename="combined.user.js"',
      "Cache-Control": "no-store",
    },
  });
}
