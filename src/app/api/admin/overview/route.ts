import type { NextRequest } from "next/server";
import { and, asc, eq, gte, isNull, or } from "drizzle-orm";
import { getDb } from "@/db";
import { menuItems, screens, shows } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { todaySummary } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** GET /api/admin/overview — today's numbers, menu, screens + upcoming shows */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const db = await getDb();
    const menu = await db
      .select()
      .from(menuItems)
      .where(or(eq(menuItems.theaterId, me.theaterId), isNull(menuItems.theaterId)))
      .orderBy(asc(menuItems.category), asc(menuItems.name))
      .all();
    const scr = await db.select().from(screens).where(eq(screens.theaterId, me.theaterId)).orderBy(asc(screens.name)).all();
    const now = new Date();
    const upcoming = await db
      .select({ show: shows, screenName: screens.name })
      .from(shows)
      .innerJoin(screens, eq(screens.id, shows.screenId))
      .where(and(eq(screens.theaterId, me.theaterId), gte(shows.endsAt, now)))
      .orderBy(asc(shows.startsAt))
      .limit(20)
      .all();
    return Response.json(
      {
        summary: await todaySummary(db, me.theaterId),
        menu,
        screens: scr,
        shows: upcoming.map((u) => ({ ...u.show, screenName: u.screenName })),
      },
      noStore,
    );
  });
}
