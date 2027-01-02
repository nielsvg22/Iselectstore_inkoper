import { readFile } from "node:fs/promises";
import path from "node:path";
export const dynamic = "force-dynamic";
export async function GET() {
  const script = await readFile(path.join(process.cwd(), "prototypes/marktplaats-userscript-bridge/combined.user.js"), "utf8");
  return new Response(script, {headers: {
    "Content-Type": "application/octet-stream",
    "Content-Disposition": 'attachment; filename="DealHunter-v2.user.js"',
    "Cache-Control": "no-store"
  }});
}
