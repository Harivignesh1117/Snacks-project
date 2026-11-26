import { asc, eq } from "drizzle-orm";
import { connection } from "next/server";
import { getDb } from "@/db";
import { screens, theaters } from "@/db/schema";

/** Demo helper: lists screens so the landing page can offer "try a seat" links. Disabled in production unless DEMO_MODE=1. */
export async function GET() {
  await connection();
  if (process.env.NODE_ENV === "production" && process.env.DEMO_MODE !== "1") {
    return Response.json({ error: "Not found" }, { status: 404 });
  }
  const rows = getDb()
    .select({ id: screens.id, name: screens.name, theater: theaters.name })
    .from(screens)
    .innerJoin(theaters, eq(theaters.id, screens.theaterId))
    .orderBy(asc(screens.name))
    .all();
  return Response.json(rows, { headers: { "Cache-Control": "no-store" } });
}
