import { beforeEach, describe, expect, it } from "vitest";
import { createDb, type DB } from "@/db";
import { menuItems, screens, theaters } from "@/db/schema";
import { AppError, findOrderableShow, placeOrder } from "./orders";
import { createShow, deleteShow, endShowNow, listShows } from "./shows";
import { seatToken } from "./seatToken";

let db: DB;
let theaterId: string, otherTheater: string, screenId: string, otherScreen: string, pepsi: string;
const min = (m: number) => new Date(Date.now() + m * 60_000);

beforeEach(() => {
  db = createDb(":memory:");
  theaterId = db.insert(theaters).values({ name: "T" }).returning().get().id;
  otherTheater = db.insert(theaters).values({ name: "Other" }).returning().get().id;
  screenId = db.insert(screens).values({ theaterId, name: "Screen 1" }).returning().get().id;
  otherScreen = db.insert(screens).values({ theaterId: otherTheater, name: "Theirs" }).returning().get().id;
  pepsi = db.insert(menuItems).values({ name: "Pepsi", category: "Beverages", pricePaise: 15000 }).returning().get().id;
});

const add = (over: Record<string, unknown> = {}) =>
  createShow(db, theaterId, { screenId, movieName: "Leo", startsAt: min(60), endsAt: min(220), intervalAt: min(140), ...over } as never);

const expectError = (fn: () => unknown, status: number, msg?: RegExp) => {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).status).toBe(status);
    if (msg) expect((e as AppError).message).toMatch(msg);
    return;
  }
  throw new Error("expected error");
};

describe("show schedule", () => {
  it("adds a show and opens ordering 30 min before it starts", () => {
    const s = add({ startsAt: min(20), endsAt: min(180), intervalAt: null });
    expect(s.movieName).toBe("Leo");
    expect(findOrderableShow(db, screenId)?.id).toBe(s.id);
    const listed = listShows(db, theaterId)[0];
    expect(listed.state).toBe("upcoming");
    expect(listed.orderingOpen).toBe(true);
  });

  it("is not orderable when the show is still far away", () => {
    add();
    expect(findOrderableShow(db, screenId)).toBeUndefined();
    expect(listShows(db, theaterId)[0].orderingOpen).toBe(false);
  });

  it("rejects bad times, overlaps and other theaters' screens", () => {
    expectError(() => add({ endsAt: min(50) }), 400, /end after/);
    expectError(() => add({ endsAt: min(70) }), 400, /30 minutes/);
    expectError(() => add({ startsAt: min(-300), endsAt: min(-10), intervalAt: null }), 400, /already ended/);
    expectError(() => add({ intervalAt: min(10) }), 400, /interval/);
    expectError(() => add({ movieName: "  " }), 400, /movie name/);
    add();
    expectError(() => add({ startsAt: min(200), endsAt: min(350), intervalAt: null }), 409, /already has/);
    add({ startsAt: min(230), endsAt: min(380), intervalAt: null }); // back-to-back is fine
    expectError(() => add({ screenId: otherScreen }), 404);
  });

  it("ends a show now, which closes ordering", () => {
    const s = add({ startsAt: min(-30), endsAt: min(120), intervalAt: min(40) });
    expect(findOrderableShow(db, screenId)?.id).toBe(s.id);
    const ended = endShowNow(db, theaterId, s.id);
    expect(ended.endsAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(ended.intervalAt).toBeNull();
    expect(findOrderableShow(db, screenId)).toBeUndefined();
    expectError(() => endShowNow(db, theaterId, s.id), 409);
  });

  it("deletes only shows without orders", () => {
    const empty = add();
    deleteShow(db, theaterId, empty.id);
    expect(listShows(db, theaterId)).toHaveLength(0);

    const running = add({ startsAt: min(-10), endsAt: min(150), intervalAt: null });
    placeOrder(db, {
      screenId,
      seat: "A1",
      seatToken: seatToken(screenId, "A1"),
      customerPhone: "9876543210",
      paymentMode: "CASH_AT_SEAT",
      lines: [{ menuItemId: pepsi, quantity: 1 }],
    } as never);
    expectError(() => deleteShow(db, theaterId, running.id), 409, /End now/);
    expectError(() => deleteShow(db, otherTheater, running.id), 404);
  });
});
