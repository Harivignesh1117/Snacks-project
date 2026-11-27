import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type DB } from "@/db";
import { menuItems, screens, theaters } from "@/db/schema";
import { AppError, findOrderableShow, placeOrder } from "./orders";
import { createShow, deleteShow, endShowNow, listNowShowing, listShows } from "./shows";
import { seatToken } from "./seatToken";

let db: DB;
let theaterId: string, otherTheater: string, screenId: string, otherScreen: string, pepsi: string;
const min = (m: number) => new Date(Date.now() + m * 60_000);

beforeEach(async () => {
  db = await createDb(":memory:");
  theaterId = (await db.insert(theaters).values({ name: "T" }).returning().get()).id;
  otherTheater = (await db.insert(theaters).values({ name: "Other" }).returning().get()).id;
  screenId = (await db.insert(screens).values({ theaterId, name: "Screen 1" }).returning().get()).id;
  otherScreen = (await db.insert(screens).values({ theaterId: otherTheater, name: "Theirs" }).returning().get()).id;
  pepsi = (await db.insert(menuItems).values({ name: "Pepsi", category: "Beverages", pricePaise: 15000 }).returning().get()).id;
});

const add = async (over: Record<string, unknown> = {}) =>
  await createShow(db, theaterId, { screenId, movieName: "Leo", startsAt: min(60), endsAt: min(220), intervalAt: min(140), ...over } as never);

const expectError = async (fn: () => unknown, status: number, msg?: RegExp) => {
  try {
    await fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).status).toBe(status);
    if (msg) expect((e as AppError).message).toMatch(msg);
    return;
  }
  throw new Error("expected error");
};

describe("show schedule", () => {
  it("adds a show and opens ordering 30 min before it starts", async () => {
    const s = await add({ startsAt: min(20), endsAt: min(180), intervalAt: null });
    expect(s.movieName).toBe("Leo");
    expect((await findOrderableShow(db, screenId))?.id).toBe(s.id);
    const listed = (await listShows(db, theaterId))[0];
    expect(listed.state).toBe("upcoming");
    expect(listed.orderingOpen).toBe(true);
  });

  it("is not orderable when the show is still far away", async () => {
    await add();
    expect(await findOrderableShow(db, screenId)).toBeUndefined();
    expect((await listShows(db, theaterId))[0].orderingOpen).toBe(false);
  });

  it("rejects bad times, overlaps and other theaters' screens", async () => {
    await expectError(async () => await add({ endsAt: min(50) }), 400, /end after/);
    await expectError(async () => await add({ endsAt: min(70) }), 400, /30 minutes/);
    await expectError(async () => await add({ startsAt: min(-300), endsAt: min(-10), intervalAt: null }), 400, /already ended/);
    await expectError(async () => await add({ intervalAt: min(10) }), 400, /interval/);
    await expectError(async () => await add({ movieName: "  " }), 400, /movie name/);
    await add();
    await expectError(async () => await add({ startsAt: min(200), endsAt: min(350), intervalAt: null }), 409, /already has/);
    await add({ startsAt: min(230), endsAt: min(380), intervalAt: null }); // back-to-back is fine
    await expectError(async () => await add({ screenId: otherScreen }), 404);
  });

  it("ends a show now, which closes ordering", async () => {
    const s = await add({ startsAt: min(-30), endsAt: min(120), intervalAt: min(40) });
    expect((await findOrderableShow(db, screenId))?.id).toBe(s.id);
    const ended = await endShowNow(db, theaterId, s.id);
    expect(ended.endsAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(ended.intervalAt).toBeNull();
    expect(await findOrderableShow(db, screenId)).toBeUndefined();
    await expectError(async () => await endShowNow(db, theaterId, s.id), 409);
  });

  it("deletes only shows without orders", async () => {
    const empty = await add();
    await deleteShow(db, theaterId, empty.id);
    expect(await listShows(db, theaterId)).toHaveLength(0);

    const running = await add({ startsAt: min(-10), endsAt: min(150), intervalAt: null });
    await placeOrder(db, {
      screenId,
      seat: "A1",
      seatToken: seatToken(screenId, "A1"),
      customerPhone: "9876543210",
      paymentMode: "CASH_AT_SEAT",
      lines: [{ menuItemId: pepsi, quantity: 1 }],
    } as never);
    await expectError(async () => await deleteShow(db, theaterId, running.id), 409, /End now/);
    await expectError(async () => await deleteShow(db, otherTheater, running.id), 404);
  });
});

describe("now showing (public home page list)", () => {
  it("lists one show per screen: open ones first, later-today ones with their opening time", async () => {
    const screen2 = (await db.insert(screens).values({ theaterId, name: "Screen 2" }).returning().get()).id;
    const screen3 = (await db.insert(screens).values({ theaterId, name: "Screen 3" }).returning().get()).id;
    await add({ startsAt: min(-20), endsAt: min(130), intervalAt: null }); // open now
    await add({ startsAt: min(140), endsAt: min(290), intervalAt: null }); // same screen, later: hidden
    await add({ screenId: screen2, startsAt: min(90), endsAt: min(240), intervalAt: null }); // opens in 60 min
    await createShow(db, theaterId, { screenId: screen3, movieName: "Ending", startsAt: min(-150), endsAt: min(10) }); // ordering closed
    const list = await listNowShowing(db);
    expect(list.map((s) => [s.screenName, s.orderingOpen])).toEqual([
      ["Screen 1", true],
      ["Screen 2", false],
    ]);
    expect(list[1].movieName).toBe("Leo");
  });
});
