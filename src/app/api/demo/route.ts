import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db";
import { screens, theaters } from "@/db/schema";
import { seatLinkPath } from "@/lib/seatToken";

/** Demo helper: lists screens so the landing page can offer "try a seat" links. Disabled in production unless DEMO_MODE=1. */
export async function GET() {
  await connection();
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const rows = await (await getDb())
    .select({ id: screens.id, name: screens.name, theater: theaters.name })
    .from(screens)
    .innerJoin(theaters, eq(theaters.id, screens.theaterId))
    .orderBy(asc(screens.name))
    .all();
  // a signed link per screen, to try the "scanned the seat QR" path without printing stickers
  const withScan = rows.map((r) => ({ ...r, scan: { seat: "H12", path: seatLinkPath(r.id, "H12") } }));
  return Response.json(withScan, { headers: { "Cache-Control": "no-store" } });
}
