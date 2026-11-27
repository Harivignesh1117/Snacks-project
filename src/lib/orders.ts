import { and, asc, desc, eq, gte, inArray, isNull, lte, or, sql, notInArray } from "drizzle-orm";
import { randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import type { DB } from "@/db";
import {
  menuItems,
  orderItems,
  orders,
  screens,
  shows,
  staff,
  theaters,
  type Order,
  type OrderStatus,
  CATEGORIES,
} from "@/db/schema";
import { publishOrderEvent } from "./events";
import { LIMITS, phoneSchema, placeOrderSchema, seatSchema, type PlaceOrderInput } from "./validation";
import { verifySeatToken } from "./seatToken";

export class AppError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}

// ------------------------------------------------------------------ state machine

export const TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  PLACED: ["ACCEPTED", "CANCELLED"],
  ACCEPTED: ["PREPARING", "CANCELLED"],
  PREPARING: ["READY", "CANCELLED"],
  READY: ["OUT_FOR_DELIVERY", "CANCELLED"],
  OUT_FOR_DELIVERY: ["DELIVERED", "READY", "CANCELLED"], // READY = agent returns it to the counter; CANCELLED = reported as a fake order
  DELIVERED: [],
  CANCELLED: [],
};
export const ACTIVE_STATUSES: OrderStatus[] = ["PLACED", "ACCEPTED", "PREPARING", "READY", "OUT_FOR_DELIVERY"];
const FINAL: OrderStatus[] = ["DELIVERED", "CANCELLED"];

export const canTransition = (from: OrderStatus, to: OrderStatus) => TRANSITIONS[from].includes(to);

/** Cancel reason recorded when delivery staff report that the person at the seat didn't order. Counted as a strike against the phone. */
export const FAKE_ORDER_REASON = "Reported at the seat: the person sitting there did not place this order";

const newOtp = () => String(randomInt(1000, 10000));
const newAccessKey = () => randomBytes(24).toString("base64url");

function safeEqual(a: string, b: string) {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

// ------------------------------------------------------------------ customer side

export async function findOrderableShow(db: DB, screenId: string, now = new Date()) {
  const opensBy = new Date(now.getTime() + LIMITS.orderOpensMinsBeforeStart * 60_000);
  const closesAfter = new Date(now.getTime() + LIMITS.orderClosesMinsBeforeEnd * 60_000);
  return db
    .select()
    .from(shows)
    .where(and(eq(shows.screenId, screenId), lte(shows.startsAt, opensBy), gte(shows.endsAt, closesAfter)))
    .orderBy(desc(shows.startsAt))
    .get();
}

async function loadScreen(db: DB, screenId: string) {
  const row = await db
    .select({ screen: screens, theater: theaters })
    .from(screens)
    .innerJoin(theaters, eq(theaters.id, screens.theaterId))
    .where(eq(screens.id, screenId))
    .get();
  if (!row || !row.theater.active) throw new AppError("In-seat ordering is not available for this screen.", 404);
  return row;
}

export async function getMenuContext(db: DB, screenId: string, rawSeat: string, now = new Date()) {
  // An empty seat is allowed: the customer then picks it on the seat map.
  const seat = rawSeat?.trim() ? seatSchema.safeParse(rawSeat) : null;
  if (seat && !seat.success) throw new AppError(seat.error.issues[0].message);
  const { screen, theater } = await loadScreen(db, screenId);
  const show = await findOrderableShow(db, screen.id, now);
  const items = (await db
    .select()
    .from(menuItems)
    .where(and(eq(menuItems.isAvailable, true), or(eq(menuItems.theaterId, theater.id), isNull(menuItems.theaterId))))
    .orderBy(asc(menuItems.name))
    .all())
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category));

  return {
    theater: { id: theater.id, name: theater.name },
    screen: { id: screen.id, name: screen.name, totalSeats: screen.totalSeats },
    seat: seat?.data ?? null,
    show: show
      ? {
          id: show.id,
          movieName: show.movieName,
          intervalAt: show.intervalAt && show.intervalAt > now ? show.intervalAt.toISOString() : null,
        }
      : null,
    orderingOpen: !!show,
    closedMessage: show
      ? null
      : `Ordering opens ${LIMITS.orderOpensMinsBeforeStart} min before the show and closes ${LIMITS.orderClosesMinsBeforeEnd} min before it ends.`,
    items: items.map((i) => ({
      id: i.id,
      name: i.name,
      category: i.category,
      pricePaise: i.pricePaise,
      description: i.description,
      imageUrl: i.imageUrl,
      isVeg: i.isVeg,
      prepMins: i.prepMins,
    })),
  };
}

export async function placeOrder(db: DB, input: PlaceOrderInput, now = new Date()) {
  const parsed = placeOrderSchema.safeParse(input);
  if (!parsed.success) throw new AppError(parsed.error.issues[0].message);
  const req = parsed.data;

  const { screen, theater } = await loadScreen(db, req.screenId);
  const show = await findOrderableShow(db, screen.id, now);
  if (!show) throw new AppError("Ordering is closed for this screen right now.", 409);

  const preference = req.deliveryPreference === "INTERVAL" && show.intervalAt && show.intervalAt > now ? "INTERVAL" : "ASAP";

  // merge duplicate lines
  const qty = new Map<string, number>();
  for (const l of req.lines) qty.set(l.menuItemId, (qty.get(l.menuItemId) ?? 0) + l.quantity);
  const totalQty = [...qty.values()].reduce((a, b) => a + b, 0);
  if ([...qty.values()].some((q) => q > LIMITS.maxQtyPerLine)) throw new AppError("Invalid quantity in cart.");
  if (totalQty > LIMITS.maxItemsPerOrder) throw new AppError(`Maximum ${LIMITS.maxItemsPerOrder} items per order.`);

  // Did this phone scan the signed QR sticker on this exact seat?
  const seatVerified = verifySeatToken(screen.id, req.seat, req.seatToken);

  const result = await db.transaction(async (tx) => {
    // 1. phones reported by staff for fake orders lose the right to pick a seat by hand, then get blocked
    const since = new Date(now.getTime() - LIMITS.reportWindowDays * 86_400_000);
    const reports = (await tx
      .select({ c: sql<number>`count(*)` })
      .from(orders)
      .where(and(eq(orders.customerPhone, req.customerPhone), eq(orders.cancelReason, FAKE_ORDER_REASON), gte(orders.createdAt, since)))
      .get())!.c;
    if (reports >= LIMITS.reportsToBlock) {
      throw new AppError("Orders from this number are paused after reports from our staff. Please order at the snack counter.", 403);
    }
    if (reports >= LIMITS.reportsToRequireQr && !seatVerified) {
      throw new AppError("Please scan the QR code on your seat to order.", 403);
    }

    // 2. one phone, one seat per show: no ordering for a different seat while an order is open
    const mine = await tx
      .select({ seat: orders.seat })
      .from(orders)
      .where(and(eq(orders.customerPhone, req.customerPhone), eq(orders.showId, show.id), notInArray(orders.status, FINAL)))
      .all();
    const otherSeat = mine.find((o) => o.seat !== req.seat);
    if (otherSeat) {
      throw new AppError(`You already have an order in progress for seat ${otherSeat.seat}. You can order for another seat once it's delivered.`, 409);
    }
    const open = mine.length;
    if (open >= LIMITS.maxOpenOrdersPerPhonePerShow) {
      throw new AppError(`You already have ${open} orders in progress for this show.`, 429);
    }
    if (!seatVerified && open >= LIMITS.maxOpenUnverifiedPerPhonePerShow) {
      throw new AppError("You already have an order in progress. Scan the QR code on your seat to place more than one at a time.", 429);
    }

    // 3. a seat can't be flooded with orders from many phones
    const seatOpen = (await tx
      .select({ c: sql<number>`count(*)` })
      .from(orders)
      .where(and(eq(orders.showId, show.id), eq(orders.seat, req.seat), notInArray(orders.status, FINAL)))
      .get())!.c;
    if (seatOpen >= LIMITS.maxOpenOrdersPerSeat) {
      throw new AppError(`Seat ${req.seat} already has ${seatOpen} orders on the way. Please wait for them to arrive.`, 429);
    }

    // Prices ALWAYS come from the database, never from the client
    const items = await tx
      .select()
      .from(menuItems)
      .where(
        and(
          inArray(menuItems.id, [...qty.keys()]),
          eq(menuItems.isAvailable, true),
          or(eq(menuItems.theaterId, theater.id), isNull(menuItems.theaterId)),
        ),
      )
      .all();
    if (items.length !== qty.size) {
      throw new AppError("Some items in your cart are no longer available. Please refresh the menu.", 409);
    }

    const total = items.reduce((s, i) => s + i.pricePaise * qty.get(i.id)!, 0);
    if (!seatVerified && total > LIMITS.maxUnverifiedOrderPaise) {
      throw new AppError(
        `Orders for a seat picked by hand are limited to ₹${LIMITS.maxUnverifiedOrderPaise / 100}. Scan the QR code on your seat to order more.`,
        422,
      );
    }
    const nextNumber =
      ((await tx
        .select({ n: sql<number | null>`max(${orders.number})` })
        .from(orders)
        .where(eq(orders.theaterId, theater.id))
        .get())?.n ?? 1000) + 1;

    const order = await tx
      .insert(orders)
      .values({
        number: nextNumber,
        theaterId: theater.id,
        screenId: screen.id,
        showId: show.id,
        seat: req.seat,
        seatVerified,
        customerName: req.customerName || "Guest",
        customerPhone: req.customerPhone,
        deliveryPreference: preference,
        paymentMode: req.paymentMode,
        instructions: req.instructions || null,
        totalPaise: total,
        itemCount: totalQty,
        otp: newOtp(),
        accessKey: newAccessKey(),
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();

    await tx.insert(orderItems)
      .values(
        items.map((i) => ({
          orderId: order.id,
          menuItemId: i.id,
          name: i.name,
          unitPricePaise: i.pricePaise,
          quantity: qty.get(i.id)!,
        })),
      )
      .run();
    return order;
  });

  publishOrderEvent({
    type: "order.created",
    orderId: result.id,
    theaterId: result.theaterId,
    number: result.number,
    seat: result.seat,
    status: result.status,
    at: Date.now(),
  });
  return { orderId: result.id, number: result.number, accessKey: result.accessKey, seatVerified: result.seatVerified };
}

async function loadOrderDetail(db: DB, orderId: string) {
  const row = await db
    .select({ order: orders, screenName: screens.name, theaterName: theaters.name, movieName: shows.movieName, intervalAt: shows.intervalAt, agentName: staff.name })
    .from(orders)
    .innerJoin(screens, eq(screens.id, orders.screenId))
    .innerJoin(theaters, eq(theaters.id, orders.theaterId))
    .innerJoin(shows, eq(shows.id, orders.showId))
    .leftJoin(staff, eq(staff.id, orders.agentId))
    .where(eq(orders.id, orderId))
    .get();
  if (!row) return null;
  const lines = await db.select().from(orderItems).where(eq(orderItems.orderId, orderId)).all();
  return { ...row, lines };
}

/** Customer view. Requires the secret access key; never exposes staff-only data. */
export async function getOrderForCustomer(db: DB, orderId: string, accessKey: string | null) {
  const d = await loadOrderDetail(db, orderId);
  if (!d || !accessKey || !safeEqual(accessKey, d.order.accessKey)) throw new AppError("Order not found.", 404);
  const o = d.order;
  return {
    id: o.id,
    number: o.number,
    status: o.status,
    seat: o.seat,
    screenId: o.screenId,
    screenName: d.screenName,
    theaterName: d.theaterName,
    movieName: d.movieName,
    totalPaise: o.totalPaise,
    otp: FINAL.includes(o.status) ? null : o.otp,
    deliveryPreference: o.deliveryPreference,
    intervalAt: d.intervalAt?.toISOString() ?? null,
    paymentMode: o.paymentMode,
    paymentStatus: o.paymentStatus,
    agentName: d.agentName ? d.agentName.split(" ")[0] : null,
    cancelReason: o.cancelReason,
    createdAt: o.createdAt.toISOString(),
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    lines: d.lines.map((l) => ({ name: l.name, quantity: l.quantity, totalPaise: l.quantity * l.unitPricePaise })),
  };
}
export type CustomerOrder = Awaited<ReturnType<typeof getOrderForCustomer>>;

export async function cancelByCustomer(db: DB, orderId: string, accessKey: string | null) {
  const current = await getOrderForCustomer(db, orderId, accessKey);
  if (current.status !== "PLACED") {
    throw new AppError("The kitchen has already started on this order, so it can't be cancelled now.", 409);
  }
  await applyTransition(db, orderId, "CANCELLED", { cancelReason: "Cancelled by customer" });
  return getOrderForCustomer(db, orderId, accessKey);
}

// ------------------------------------------------------------------ staff side

/** Atomic status change: only succeeds if the order is still in the expected status. */
async function applyTransition(
  db: DB,
  orderId: string,
  to: OrderStatus,
  extra: Partial<Pick<Order, "cancelReason" | "agentId" | "paymentStatus">> = {},
  opts: { expectFrom?: OrderStatus; theaterId?: string } = {},
) {
  const now = new Date();
  const updated = await db.transaction(async (tx) => {
    const cur = await tx.select().from(orders).where(eq(orders.id, orderId)).get();
    if (!cur || (opts.theaterId && cur.theaterId !== opts.theaterId)) throw new AppError("Order not found.", 404);
    if (opts.expectFrom && cur.status !== opts.expectFrom) {
      throw new AppError("This order was already updated by someone else.", 409);
    }
    if (!canTransition(cur.status, to)) {
      throw new AppError(`Cannot move order #${cur.number} from ${cur.status} to ${to}.`, 409);
    }
    const patch: Partial<Order> = { status: to, updatedAt: now, ...extra };
    if (to === "ACCEPTED") patch.acceptedAt = now;
    if (to === "READY" && cur.status === "OUT_FOR_DELIVERY") {
      patch.agentId = null;
      patch.pickedUpAt = null;
    } else if (to === "READY") patch.readyAt = now;
    if (to === "OUT_FOR_DELIVERY") patch.pickedUpAt = now;
    if (to === "DELIVERED") patch.deliveredAt = now;
    if (to === "CANCELLED") {
      patch.cancelReason = extra.cancelReason || "Cancelled";
      if (cur.paymentStatus === "PAID") patch.paymentStatus = "REFUNDED";
    }
    // optimistic concurrency guard on status
    const row = await tx
      .update(orders)
      .set(patch)
      .where(and(eq(orders.id, orderId), eq(orders.status, cur.status)))
      .returning()
      .get();
    if (!row) throw new AppError("This order was already updated by someone else.", 409);
    return { row, previous: cur.status };
  });

  publishOrderEvent({
    type: "order.updated",
    orderId: updated.row.id,
    theaterId: updated.row.theaterId,
    number: updated.row.number,
    seat: updated.row.seat,
    status: updated.row.status,
    previousStatus: updated.previous,
    at: Date.now(),
  });
  return updated.row;
}

export async function kitchenUpdateStatus(
  db: DB,
  theaterId: string,
  orderId: string,
  to: "ACCEPTED" | "PREPARING" | "READY" | "CANCELLED",
  reason?: string,
) {
  return applyTransition(db, orderId, to, to === "CANCELLED" ? { cancelReason: reason || "Cancelled by theater" } : {}, {
    theaterId,
  });
}

export async function pickUp(db: DB, theaterId: string, orderId: string, agentId: string) {
  return applyTransition(db, orderId, "OUT_FOR_DELIVERY", { agentId }, { expectFrom: "READY", theaterId });
}

export async function returnToCounter(db: DB, theaterId: string, orderId: string, agentId: string) {
  const cur = await db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!cur || cur.theaterId !== theaterId || cur.agentId !== agentId) throw new AppError("This order is not assigned to you.", 403);
  return applyTransition(db, orderId, "READY", {}, { expectFrom: "OUT_FOR_DELIVERY", theaterId });
}

export async function confirmDelivery(
  db: DB,
  theaterId: string,
  orderId: string,
  agentId: string,
  otp: string,
  paymentCollected: boolean,
) {
  const cur = await db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!cur || cur.theaterId !== theaterId) throw new AppError("Order not found.", 404);
  if (cur.status !== "OUT_FOR_DELIVERY" || cur.agentId !== agentId) throw new AppError("This order is not assigned to you.", 403);
  if (!safeEqual(otp.trim(), cur.otp)) throw new AppError("Wrong OTP. Ask the customer to check the code on their phone.", 422);
  if (cur.paymentStatus !== "PAID" && !paymentCollected) throw new AppError("Collect the payment before marking it delivered.", 422);
  return applyTransition(db, orderId, "DELIVERED", { paymentStatus: "PAID" }, { expectFrom: "OUT_FOR_DELIVERY", theaterId });
}

/** Reason a report is rewritten to when a manager clears it — no longer counts as a strike. */
export const REPORT_CLEARED_REASON = "Reported at the seat, later cleared by the manager";

/** Phone numbers with staff reports inside the look-back window, and what each one can still do. */
export async function listReportedPhones(db: DB, theaterId: string, now = new Date()) {
  const since = new Date(now.getTime() - LIMITS.reportWindowDays * 86_400_000);
  const rows = await db
    .select({
      phone: orders.customerPhone,
      reports: sql<number>`count(*)`,
      lastAt: sql<number>`max(${orders.updatedAt})`,
      seats: sql<string>`group_concat(distinct ${orders.seat})`,
    })
    .from(orders)
    .where(and(eq(orders.theaterId, theaterId), eq(orders.cancelReason, FAKE_ORDER_REASON), gte(orders.createdAt, since)))
    .groupBy(orders.customerPhone)
    .orderBy(desc(sql`max(${orders.updatedAt})`))
    .all();
  return rows.map((r) => ({
    phone: r.phone,
    reports: r.reports,
    lastReportedAt: new Date(r.lastAt).toISOString(),
    seats: r.seats ? r.seats.split(",") : [],
    status: r.reports >= LIMITS.reportsToBlock ? ("blocked" as const) : ("qr-only" as const),
  }));
}

/** Manager forgives a number (e.g. staff reported the wrong seat): its reports stop counting. */
export async function clearReports(db: DB, theaterId: string, rawPhone: string) {
  const phone = phoneSchema.safeParse(rawPhone);
  if (!phone.success) throw new AppError("Invalid phone number.");
  const res = await db
    .update(orders)
    .set({ cancelReason: REPORT_CLEARED_REASON })
    .where(and(eq(orders.theaterId, theaterId), eq(orders.customerPhone, phone.data), eq(orders.cancelReason, FAKE_ORDER_REASON)))
    .run();
  if (res.rowsAffected === 0) throw new AppError("No reports found for this number.", 404);
  return { phone: phone.data, cleared: res.rowsAffected };
}

/**
 * Delivery staff reached the seat and the person sitting there says they didn't order.
 * The order is cancelled and counts as a strike against the ordering phone.
 */
export async function reportFakeOrder(db: DB, theaterId: string, orderId: string, agentId: string) {
  const cur = await db.select().from(orders).where(eq(orders.id, orderId)).get();
  if (!cur || cur.theaterId !== theaterId) throw new AppError("Order not found.", 404);
  if (cur.status !== "OUT_FOR_DELIVERY" || cur.agentId !== agentId) throw new AppError("This order is not assigned to you.", 403);
  return applyTransition(db, orderId, "CANCELLED", { cancelReason: FAKE_ORDER_REASON }, { expectFrom: "OUT_FOR_DELIVERY", theaterId });
}

/** Staff card — no OTP, no access key. */
export async function listOrdersForStaff(db: DB, theaterId: string, statuses: OrderStatus[] = ACTIVE_STATUSES) {
  const rows = await db
    .select({ order: orders, screenName: screens.name, movieName: shows.movieName, intervalAt: shows.intervalAt, agentName: staff.name })
    .from(orders)
    .innerJoin(screens, eq(screens.id, orders.screenId))
    .innerJoin(shows, eq(shows.id, orders.showId))
    .leftJoin(staff, eq(staff.id, orders.agentId))
    .where(and(eq(orders.theaterId, theaterId), inArray(orders.status, statuses)))
    .orderBy(asc(orders.createdAt))
    .limit(500)
    .all();
  const ids = rows.map((r) => r.order.id);
  const lines = ids.length ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids)).all() : [];
  return rows.map(({ order: o, ...r }) => ({
    id: o.id,
    number: o.number,
    status: o.status,
    seat: o.seat,
    seatVerified: o.seatVerified,
    screenName: r.screenName,
    movieName: r.movieName,
    intervalAt: r.intervalAt?.toISOString() ?? null,
    customerName: o.customerName,
    customerPhone: o.customerPhone,
    deliveryPreference: o.deliveryPreference,
    paymentMode: o.paymentMode,
    paymentStatus: o.paymentStatus,
    totalPaise: o.totalPaise,
    itemCount: o.itemCount,
    instructions: o.instructions,
    agentId: o.agentId,
    agentName: r.agentName,
    createdAt: o.createdAt.toISOString(),
    lines: lines.filter((l) => l.orderId === o.id).map((l) => ({ id: l.id, name: l.name, quantity: l.quantity })),
  }));
}
export type StaffOrder = Awaited<ReturnType<typeof listOrdersForStaff>>[number];

export async function todaySummary(db: DB, theaterId: string) {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const rows = await db
    .select({ status: orders.status, c: sql<number>`count(*)`, total: sql<number>`coalesce(sum(${orders.totalPaise}),0)` })
    .from(orders)
    .where(and(eq(orders.theaterId, theaterId), gte(orders.createdAt, start)))
    .groupBy(orders.status)
    .all();
  const by = Object.fromEntries(rows.map((r) => [r.status, r]));
  const delivered = by.DELIVERED ?? { c: 0, total: 0 };
  return {
    orders: rows.reduce((s, r) => s + r.c, 0),
    delivered: delivered.c,
    cancelled: by.CANCELLED?.c ?? 0,
    active: ACTIVE_STATUSES.reduce((s, st) => s + (by[st]?.c ?? 0), 0),
    revenuePaise: delivered.total,
  };
}
