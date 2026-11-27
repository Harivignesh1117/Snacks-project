import { and, asc, eq, gt, gte, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db";
import { orders, screens, shows, theaters } from "@/db/schema";
import { AppError } from "./orders";
import { LIMITS } from "./validation";

/**
 * Show schedule, managed by the theater admin. Ordering for a screen is open from
 * `orderOpensMinsBeforeStart` before a show starts until `orderClosesMinsBeforeEnd` before it ends.
 */

export const showInputSchema = z.object({
  screenId: z.string().min(1),
  movieName: z.string().trim().min(1, "Enter the movie name.").max(120),
  startsAt: z.coerce.date(),
  endsAt: z.coerce.date(),
  intervalAt: z.coerce.date().optional().nullable(),
});
export type ShowInput = z.input<typeof showInputSchema>;

const MAX_SHOW_MINUTES = 6 * 60;
const MAX_DAYS_AHEAD = 30;

async function screenOf(db: DB, theaterId: string, screenId: string) {
  const s = await db.select().from(screens).where(and(eq(screens.id, screenId), eq(screens.theaterId, theaterId))).get();
  if (!s) throw new AppError("Screen not found.", 404);
  return s;
}

export function orderingWindow(show: { startsAt: Date; endsAt: Date }) {
  return {
    opensAt: new Date(show.startsAt.getTime() - LIMITS.orderOpensMinsBeforeStart * 60_000),
    closesAt: new Date(show.endsAt.getTime() - LIMITS.orderClosesMinsBeforeEnd * 60_000),
  };
}

export async function createShow(db: DB, theaterId: string, input: ShowInput, now = new Date()) {
  const parsed = showInputSchema.safeParse(input);
  if (!parsed.success) throw new AppError(parsed.error.issues[0].message);
  const { screenId, movieName, startsAt, endsAt, intervalAt } = parsed.data;
  const screen = await screenOf(db, theaterId, screenId);

  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (minutes <= 0) throw new AppError("The show must end after it starts.");
  if (minutes < 30) throw new AppError("A show must be at least 30 minutes long.");
  if (minutes > MAX_SHOW_MINUTES) throw new AppError("A show can't be longer than 6 hours.");
  if (endsAt <= now) throw new AppError("This show has already ended. Pick a time in the future.");
  if (startsAt.getTime() > now.getTime() + MAX_DAYS_AHEAD * 86_400_000) throw new AppError(`Shows can be added up to ${MAX_DAYS_AHEAD} days ahead.`);
  if (intervalAt && (intervalAt <= startsAt || intervalAt >= endsAt)) throw new AppError("The interval must be between the start and the end of the show.");

  // one screen can only run one show at a time
  const clash = await db
    .select({ movieName: shows.movieName, startsAt: shows.startsAt })
    .from(shows)
    .where(and(eq(shows.screenId, screen.id), lt(shows.startsAt, endsAt), gt(shows.endsAt, startsAt)))
    .get();
  if (clash) {
    const at = clash.startsAt.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
    throw new AppError(`${screen.name} already has “${clash.movieName}” at ${at} during that time.`, 409);
  }

  return db.insert(shows).values({ screenId: screen.id, movieName, startsAt, endsAt, intervalAt: intervalAt ?? null }).returning().get();
}

async function showOf(db: DB, theaterId: string, showId: string) {
  const row = await db
    .select({ show: shows })
    .from(shows)
    .innerJoin(screens, eq(screens.id, shows.screenId))
    .where(and(eq(shows.id, showId), eq(screens.theaterId, theaterId)))
    .get();
  if (!row) throw new AppError("Show not found.", 404);
  return row.show;
}

/** Stop a running (or upcoming) show now — ordering for it closes immediately. */
export async function endShowNow(db: DB, theaterId: string, showId: string, now = new Date()) {
  const show = await showOf(db, theaterId, showId);
  if (show.endsAt <= now) throw new AppError("This show has already ended.", 409);
  // the show ends now, so its ordering window (which closes before the end) is shut too;
  // an upcoming show is pulled back so it never ends before it starts
  return db
    .update(shows)
    .set({
      startsAt: show.startsAt < now ? show.startsAt : new Date(now.getTime() - 60_000),
      endsAt: now,
      intervalAt: show.intervalAt && show.intervalAt < now ? show.intervalAt : null,
    })
    .where(eq(shows.id, show.id))
    .returning()
    .get();
}

/** Delete a show that nobody has ordered for (orders keep a reference to their show). */
export async function deleteShow(db: DB, theaterId: string, showId: string) {
  const show = await showOf(db, theaterId, showId);
  const n = (await db.select({ c: sql<number>`count(*)` }).from(orders).where(eq(orders.showId, show.id)).get())!.c;
  if (n > 0) throw new AppError(`This show has ${n} order${n > 1 ? "s" : ""}, so it can't be deleted. Use “End now” instead.`, 409);
  await db.delete(shows).where(eq(shows.id, show.id)).run();
  return { id: show.id };
}

/** Today's and upcoming shows for the admin, with whether ordering is open right now. */
export async function listShows(db: DB, theaterId: string, now = new Date()) {
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const rows = await db
    .select({ show: shows, screenName: screens.name, orderCount: sql<number>`(select count(*) from ${orders} where ${orders.showId} = ${shows.id})` })
    .from(shows)
    .innerJoin(screens, eq(screens.id, shows.screenId))
    .where(and(eq(screens.theaterId, theaterId), gte(shows.endsAt, startOfDay)))
    .orderBy(asc(shows.startsAt))
    .limit(200)
    .all();
  return rows.map(({ show, screenName, orderCount }) => {
    const w = orderingWindow(show);
    const state = show.endsAt <= now ? "ended" : show.startsAt <= now ? "running" : "upcoming";
    return {
      id: show.id,
      screenId: show.screenId,
      screenName,
      movieName: show.movieName,
      startsAt: show.startsAt.toISOString(),
      endsAt: show.endsAt.toISOString(),
      intervalAt: show.intervalAt?.toISOString() ?? null,
      state,
      orderingOpen: now >= w.opensAt && now <= w.closesAt,
      orderingOpensLater: now < w.opensAt,
      orderingOpensAt: w.opensAt.toISOString(),
      orderingClosesAt: w.closesAt.toISOString(),
      orderCount,
    };
  });
}
export type AdminShow = Awaited<ReturnType<typeof listShows>>[number];

/**
 * Public "Now showing" list for the home page: for every screen, the show customers can order
 * for now (or the next one within 12 hours). Only names and times — nothing that grants seat verification.
 */
export async function listNowShowing(db: DB, now = new Date()) {
  // shows starting in the next 12 hours (late shows can run past midnight)
  const horizon = new Date(now.getTime() + 12 * 3_600_000);
  const rows = await db
    .select({ show: shows, screenName: screens.name, theaterName: theaters.name })
    .from(shows)
    .innerJoin(screens, eq(screens.id, shows.screenId))
    .innerJoin(theaters, eq(theaters.id, screens.theaterId))
    .where(and(eq(theaters.active, true), gt(shows.endsAt, now), lt(shows.startsAt, horizon)))
    .orderBy(asc(shows.startsAt))
    .all();
  const byScreen = new Map<string, (typeof rows)[number] & { open: boolean }>();
  for (const r of rows) {
    const w = orderingWindow(r.show);
    const open = now >= w.opensAt && now <= w.closesAt;
    if (now > w.closesAt) continue; // ordering already over for this show
    const cur = byScreen.get(r.show.screenId);
    // prefer the show that is open now, otherwise the earliest upcoming one
    if (!cur || (open && !cur.open)) byScreen.set(r.show.screenId, { ...r, open });
  }
  return [...byScreen.values()]
    .map((r) => ({
      screenId: r.show.screenId,
      screenName: r.screenName,
      theaterName: r.theaterName,
      movieName: r.show.movieName,
      startsAt: r.show.startsAt.toISOString(),
      endsAt: r.show.endsAt.toISOString(),
      orderingOpen: r.open,
      orderingOpensAt: orderingWindow(r.show).opensAt.toISOString(),
    }))
    .sort((a, b) => Number(b.orderingOpen) - Number(a.orderingOpen) || a.screenName.localeCompare(b.screenName));
}
export type NowShowing = Awaited<ReturnType<typeof listNowShowing>>[number];
