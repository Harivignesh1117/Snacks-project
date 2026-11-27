import { sqliteTable, text, integer, index, uniqueIndex } from "drizzle-orm/sqlite-core";

const id = () => text("id").primaryKey().$defaultFn(() => crypto.randomUUID());
const ts = (name: string) => integer(name, { mode: "timestamp_ms" });

export const ORDER_STATUSES = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const CATEGORIES = ["Popcorn", "Beverages", "Combos", "Snacks", "Desserts"] as const;
export type Category = (typeof CATEGORIES)[number];

export const STAFF_ROLES = ["KITCHEN", "DELIVERY", "ADMIN"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export const theaters = sqliteTable("theaters", {
  id: id(),
  name: text("name").notNull(),
  city: text("city"),
  address: text("address"),
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const screens = sqliteTable(
  "screens",
  {
    id: id(),
    theaterId: text("theater_id").notNull().references(() => theaters.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    totalSeats: integer("total_seats"),
  },
  (t) => [index("screens_theater_idx").on(t.theaterId)],
);

export const shows = sqliteTable(
  "shows",
  {
    id: id(),
    screenId: text("screen_id").notNull().references(() => screens.id, { onDelete: "cascade" }),
    movieName: text("movie_name").notNull(),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    intervalAt: ts("interval_at"),
  },
  (t) => [index("shows_screen_time_idx").on(t.screenId, t.startsAt)],
);

export const menuItems = sqliteTable(
  "menu_items",
  {
    id: id(),
    /** null = available in every theater */
    theaterId: text("theater_id").references(() => theaters.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    category: text("category", { enum: CATEGORIES }).notNull(),
    pricePaise: integer("price_paise").notNull(),
    description: text("description"),
    imageUrl: text("image_url"),
    isVeg: integer("is_veg", { mode: "boolean" }).notNull().default(true),
    isAvailable: integer("is_available", { mode: "boolean" }).notNull().default(true),
    prepMins: integer("prep_mins"),
  },
  (t) => [index("menu_theater_idx").on(t.theaterId)],
);

export const staff = sqliteTable(
  "staff",
  {
    id: id(),
    theaterId: text("theater_id").notNull().references(() => theaters.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    username: text("username").notNull(),
    role: text("role", { enum: STAFF_ROLES }).notNull(),
    pinHash: text("pin_hash").notNull(),
    /** wrong-PIN counter + lock, kept in the DB so it holds across serverless instances */
    failedLogins: integer("failed_logins").notNull().default(0),
    lockedUntil: ts("locked_until"),
    active: integer("active", { mode: "boolean" }).notNull().default(true),
  },
  (t) => [uniqueIndex("staff_username_uq").on(t.username)],
);

export const orders = sqliteTable(
  "orders",
  {
    id: id(),
    number: integer("number").notNull(),
    theaterId: text("theater_id").notNull().references(() => theaters.id),
    screenId: text("screen_id").notNull().references(() => screens.id),
    showId: text("show_id").notNull().references(() => shows.id),
    seat: text("seat").notNull(),
    /** true when the phone scanned the signed QR sticker on this seat */
    seatVerified: integer("seat_verified", { mode: "boolean" }).notNull().default(false),
    customerName: text("customer_name").notNull(),
    customerPhone: text("customer_phone").notNull(),
    status: text("status", { enum: ORDER_STATUSES }).notNull().default("PLACED"),
    deliveryPreference: text("delivery_preference", { enum: ["ASAP", "INTERVAL"] }).notNull().default("ASAP"),
    paymentMode: text("payment_mode", { enum: ["UPI_AT_SEAT", "CASH_AT_SEAT"] }).notNull(),
    paymentStatus: text("payment_status", { enum: ["PENDING", "PAID", "REFUNDED"] }).notNull().default("PENDING"),
    instructions: text("instructions"),
    totalPaise: integer("total_paise").notNull(),
    itemCount: integer("item_count").notNull(),
    otp: text("otp").notNull(),
    accessKey: text("access_key").notNull(),
    agentId: text("agent_id").references(() => staff.id),
    cancelReason: text("cancel_reason"),
    createdAt: ts("created_at").notNull().$defaultFn(() => new Date()),
    acceptedAt: ts("accepted_at"),
    readyAt: ts("ready_at"),
    pickedUpAt: ts("picked_up_at"),
    deliveredAt: ts("delivered_at"),
    updatedAt: ts("updated_at").notNull().$defaultFn(() => new Date()),
  },
  (t) => [
    uniqueIndex("orders_theater_number_uq").on(t.theaterId, t.number),
    index("orders_theater_status_idx").on(t.theaterId, t.status),
    index("orders_phone_show_idx").on(t.customerPhone, t.showId),
    index("orders_show_seat_idx").on(t.showId, t.seat),
  ],
);

export const orderItems = sqliteTable(
  "order_items",
  {
    id: id(),
    orderId: text("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    menuItemId: text("menu_item_id").notNull().references(() => menuItems.id),
    /** snapshot so later menu edits never change old orders */
    name: text("name").notNull(),
    unitPricePaise: integer("unit_price_paise").notNull(),
    quantity: integer("quantity").notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

export type Order = typeof orders.$inferSelect;
export type OrderItem = typeof orderItems.$inferSelect;
export type MenuItem = typeof menuItems.$inferSelect;
export type Staff = typeof staff.$inferSelect;
