import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createDb, type DB } from "@/db";
import { menuItems, orders, screens, shows, staff, theaters } from "@/db/schema";
import { subscribe, channels, type OrderEvent } from "./events";
import {
  AppError,
  cancelByCustomer,
  canTransition,
  confirmDelivery,
  getMenuContext,
  getOrderForCustomer,
  kitchenUpdateStatus,
  listOrdersForStaff,
  pickUp,
  FAKE_ORDER_REASON,
  clearReports,
  listReportedPhones,
  placeOrder,
  reportFakeOrder,
  returnToCounter,
  todaySummary,
} from "./orders";
import { seatLinkPath, seatToken, verifySeatToken } from "./seatToken";

let db: DB;
let theaterId: string, screenId: string, popcorn: string, pepsi: string, nachos: string, agentA: string, agentB: string;
const min = (m: number) => new Date(Date.now() + m * 60_000);

beforeEach(() => {
  db = createDb(":memory:");
  theaterId = db.insert(theaters).values({ name: "Test Cinemas" }).returning().get().id;
  screenId = db.insert(screens).values({ theaterId, name: "Screen 1" }).returning().get().id;
  db.insert(shows).values({ screenId, movieName: "Test Movie", startsAt: min(-20), endsAt: min(120), intervalAt: min(50) }).run();
  popcorn = db.insert(menuItems).values({ name: "Popcorn", category: "Popcorn", pricePaise: 25000, theaterId }).returning().get().id;
  pepsi = db.insert(menuItems).values({ name: "Pepsi", category: "Beverages", pricePaise: 15000 }).returning().get().id;
  nachos = db.insert(menuItems).values({ name: "Nachos", category: "Snacks", pricePaise: 20000, isAvailable: false }).returning().get().id;
  agentA = db.insert(staff).values({ theaterId, name: "A", username: "a", role: "DELIVERY", pinHash: "x" }).returning().get().id;
  agentB = db.insert(staff).values({ theaterId, name: "B", username: "b", role: "DELIVERY", pinHash: "x" }).returning().get().id;
});

const order = (over: Record<string, unknown> = {}) =>
  placeOrder(db, {
    screenId,
    seat: "h 12",
    customerName: "Deeraj",
    customerPhone: "+91 98765 43210",
    paymentMode: "UPI_AT_SEAT",
    // the normal path: the phone scanned the signed QR sticker on seat H12
    seatToken: seatToken(screenId, "H12"),
    lines: [
      { menuItemId: popcorn, quantity: 2 },
      { menuItemId: pepsi, quantity: 1 },
      { menuItemId: pepsi, quantity: 1 },
    ],
    ...over,
  } as never);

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

const toReady = (id: string) => {
  kitchenUpdateStatus(db, theaterId, id, "ACCEPTED");
  kitchenUpdateStatus(db, theaterId, id, "PREPARING");
  kitchenUpdateStatus(db, theaterId, id, "READY");
};

describe("menu", () => {
  it("returns only available items and the running show", () => {
    const ctx = getMenuContext(db, screenId, "h12");
    expect(ctx.seat).toBe("H12");
    expect(ctx.orderingOpen).toBe(true);
    expect(ctx.show?.movieName).toBe("Test Movie");
    expect(ctx.items.map((i) => i.name).sort()).toEqual(["Pepsi", "Popcorn"]);
  });

  it("is closed when no show is running", () => {
    db.delete(shows).run();
    const ctx = getMenuContext(db, screenId, "A1");
    expect(ctx.orderingOpen).toBe(false);
    expect(ctx.closedMessage).toBeTruthy();
  });

  it("rejects bad seat and unknown screen", () => {
    expectError(() => getMenuContext(db, screenId, "12-XYZ"), 400, /Seat/);
    expectError(() => getMenuContext(db, "nope", "A1"), 404);
  });
});

describe("placing orders", () => {
  it("merges lines, prices on the server, normalises seat + phone", () => {
    const res = order();
    const o = db.select().from(orders).where(eq(orders.id, res.orderId)).get()!;
    expect(o.totalPaise).toBe(2 * 25000 + 2 * 15000);
    expect(o.itemCount).toBe(4);
    expect(o.seat).toBe("H12");
    expect(o.customerPhone).toBe("9876543210");
    expect(o.otp).toMatch(/^[0-9]{4}$/);
    expect(o.status).toBe("PLACED");
    expect(res.number).toBe(1001);
    expect(order().number).toBe(1002);
  });

  it("rejects unavailable items, bad quantities, empty cart, bad phone", () => {
    expectError(() => order({ lines: [{ menuItemId: nachos, quantity: 1 }] }), 409, /no longer available/);
    expectError(() => order({ lines: [{ menuItemId: popcorn, quantity: 11 }] }), 400);
    expectError(() => order({ lines: [] }), 400, /empty/);
    expectError(() => order({ customerPhone: "12345" }), 400, /mobile/);
    expectError(
      () => order({ lines: [{ menuItemId: popcorn, quantity: 6 }, { menuItemId: popcorn, quantity: 6 }] }),
      400,
    );
  });

  it("is closed outside show time", () => {
    db.delete(shows).run();
    expectError(() => order(), 409, /closed/);
  });

  it("limits open orders per phone per show", () => {
    order();
    order();
    order();
    expectError(() => order(), 429);
  });

  it("falls back to ASAP when interval has passed", () => {
    db.update(shows).set({ intervalAt: min(-5) }).run();
    const res = order({ deliveryPreference: "INTERVAL" });
    expect(db.select().from(orders).where(eq(orders.id, res.orderId)).get()!.deliveryPreference).toBe("ASAP");
  });
});

describe("customer tracking", () => {
  it("needs the access key and hides OTP after completion", () => {
    const res = order();
    expect(getOrderForCustomer(db, res.orderId, res.accessKey).otp).toMatch(/^\d{4}$/);
    expectError(() => getOrderForCustomer(db, res.orderId, "wrong"), 404);
    expectError(() => getOrderForCustomer(db, res.orderId, null), 404);
    const cancelled = cancelByCustomer(db, res.orderId, res.accessKey);
    expect(cancelled.status).toBe("CANCELLED");
    expect(cancelled.otp).toBeNull();
  });

  it("cannot cancel once the kitchen accepted", () => {
    const res = order();
    kitchenUpdateStatus(db, theaterId, res.orderId, "ACCEPTED");
    expectError(() => cancelByCustomer(db, res.orderId, res.accessKey), 409);
  });
});

describe("kitchen → seat flow", () => {
  it("runs the full happy path and publishes live events", () => {
    const res = order();
    const seen: OrderEvent[] = [];
    const off = subscribe(channels.order(res.orderId), (e) => seen.push(e));

    toReady(res.orderId);
    pickUp(db, theaterId, res.orderId, agentA);
    expectError(() => pickUp(db, theaterId, res.orderId, agentB), 409);
    expectError(() => confirmDelivery(db, theaterId, res.orderId, agentB, "0000", true), 403);
    expectError(() => confirmDelivery(db, theaterId, res.orderId, agentA, "0000", true), 422, /OTP/);

    const otp = db.select().from(orders).where(eq(orders.id, res.orderId)).get()!.otp;
    expectError(() => confirmDelivery(db, theaterId, res.orderId, agentA, otp, false), 422, /payment/);
    confirmDelivery(db, theaterId, res.orderId, agentA, otp, true);
    off();

    const o = db.select().from(orders).where(eq(orders.id, res.orderId)).get()!;
    expect(o.status).toBe("DELIVERED");
    expect(o.paymentStatus).toBe("PAID");
    expect(o.agentId).toBe(agentA);
    expect([o.acceptedAt, o.readyAt, o.pickedUpAt, o.deliveredAt].every(Boolean)).toBe(true);
    expect(seen.map((e) => e.status)).toEqual(["ACCEPTED", "PREPARING", "READY", "OUT_FOR_DELIVERY", "DELIVERED"]);
    expect(listOrdersForStaff(db, theaterId)).toHaveLength(0);
    expect(todaySummary(db, theaterId)).toMatchObject({ delivered: 1, revenuePaise: 80000 });
  });

  it("agent can return an order to the counter", () => {
    const res = order();
    toReady(res.orderId);
    pickUp(db, theaterId, res.orderId, agentA);
    expectError(() => returnToCounter(db, theaterId, res.orderId, agentB), 403);
    const back = returnToCounter(db, theaterId, res.orderId, agentA);
    expect(back.status).toBe("READY");
    expect(back.agentId).toBeNull();
  });

  it("blocks skipping steps and cross-theater access", () => {
    const res = order();
    expectError(() => kitchenUpdateStatus(db, theaterId, res.orderId, "READY"), 409, /Cannot move/);
    expectError(() => kitchenUpdateStatus(db, "other-theater", res.orderId, "ACCEPTED"), 404);
    expect(canTransition("DELIVERED", "CANCELLED")).toBe(false);
  });

  it("staff list never leaks OTP or access key", () => {
    order();
    const row = listOrdersForStaff(db, theaterId)[0] as Record<string, unknown>;
    expect(row.otp).toBeUndefined();
    expect(row.accessKey).toBeUndefined();
    expect(row.lines).toHaveLength(2);
  });

  it("kitchen cancel stores the reason shown to the customer", () => {
    const res = order();
    kitchenUpdateStatus(db, theaterId, res.orderId, "CANCELLED", "Popcorn machine down");
    expect(getOrderForCustomer(db, res.orderId, res.accessKey).cancelReason).toBe("Popcorn machine down");
  });
});

describe("seat fraud protection", () => {
  const handPicked = (over: Record<string, unknown> = {}) => order({ seatToken: undefined, lines: [{ menuItemId: pepsi, quantity: 1 }], ...over });

  it("signs seat links so a changed seat or screen fails verification", () => {
    const t = seatToken(screenId, "H12");
    expect(verifySeatToken(screenId, "H12", t)).toBe(true);
    expect(verifySeatToken(screenId, "h12", t)).toBe(true);
    expect(verifySeatToken(screenId, "H13", t)).toBe(false);
    expect(verifySeatToken("other-screen", "H12", t)).toBe(false);
    expect(verifySeatToken(screenId, "H12", undefined)).toBe(false);
    expect(seatLinkPath(screenId, "H12")).toContain(`t=${t}`);
  });

  it("marks scanned seats verified and hand-picked or tampered seats unverified", () => {
    expect(order().seatVerified).toBe(true);
    expect(handPicked({ customerPhone: "9000000001" }).seatVerified).toBe(false);
    // a valid token for H12 used to order for H13
    expect(order({ seat: "H13", customerPhone: "9000000002" }).seatVerified).toBe(false);
    const staffView = listOrdersForStaff(db, theaterId);
    expect(staffView.map((o) => o.seatVerified)).toEqual([true, false, false]);
  });

  it("allows only one open order, up to ₹1,500, for a hand-picked seat", () => {
    handPicked();
    expectError(() => handPicked(), 429, /Scan the QR/);
    expectError(() => handPicked({ customerPhone: "9000000003", lines: [{ menuItemId: popcorn, quantity: 7 }] }), 422, /limited/);
    // the same phone can still order more after scanning the seat QR
    expect(order().seatVerified).toBe(true);
  });

  it("stops one phone ordering for two different seats in the same show", () => {
    order();
    expectError(() => order({ seat: "J4", seatToken: seatToken(screenId, "J4") }), 409, /seat H12/);
  });

  it("caps open orders on one seat across different phones", () => {
    order({ customerPhone: "9000000011" });
    order({ customerPhone: "9000000012" });
    order({ customerPhone: "9000000013" });
    expectError(() => order({ customerPhone: "9000000014" }), 429, /already has 3 orders/);
  });

  it("lets delivery staff report a fake order: first strike needs the QR, second blocks the phone", () => {
    const report = () => {
      const res = order();
      toReady(res.orderId);
      pickUp(db, theaterId, res.orderId, agentA);
      expectError(() => reportFakeOrder(db, theaterId, res.orderId, agentB), 403);
      reportFakeOrder(db, theaterId, res.orderId, agentA);
      expect(getOrderForCustomer(db, res.orderId, res.accessKey).cancelReason).toBe(FAKE_ORDER_REASON);
    };
    report();
    expectError(() => handPicked(), 403, /scan the QR/);
    report(); // still allowed with the scanned seat QR, and gets reported again
    expectError(() => order(), 403, /paused/);
  });
});

describe("clearing staff reports", () => {
  it("lists reported numbers and lets the manager clear them so the number can order again", () => {
    for (let i = 0; i < 2; i++) {
      const res = order();
      toReady(res.orderId);
      pickUp(db, theaterId, res.orderId, agentA);
      reportFakeOrder(db, theaterId, res.orderId, agentA);
    }
    expect(listReportedPhones(db, theaterId)).toEqual([expect.objectContaining({ phone: "9876543210", reports: 2, status: "blocked", seats: ["H12"] })]);
    expectError(() => order(), 403, /paused/);

    expect(clearReports(db, theaterId, "+91 98765 43210").cleared).toBe(2);
    expect(listReportedPhones(db, theaterId)).toEqual([]);
    expect(order().seatVerified).toBe(true);
    expectError(() => clearReports(db, theaterId, "9876543210"), 404);
  });
});
