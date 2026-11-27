/**
 * Demo data: 1 theater, 3 screens, shows running NOW, a menu and 4 staff logins.
 *   npm run db:seed          (wipes and re-creates demo data)
 *
 * Local: recreates ./data/seat-snacks.db (or DB_FILE).
 * Turso: set TURSO_DATABASE_URL + TURSO_AUTH_TOKEN; all rows are deleted and re-inserted.
 */
import "dotenv/config";
import bcrypt from "bcryptjs";
import fs from "node:fs";
import { createDb, databaseUrl } from "../src/db";
import { menuItems, orderItems, orders, screens, shows, staff, theaters } from "../src/db/schema";
import { seatLinkPath } from "../src/lib/seatToken";

async function main() {
  const url = databaseUrl();
  if (url.startsWith("file:")) {
    const file = url.slice("file:".length);
    for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
  }
  const db = await createDb(url, { authToken: process.env.TURSO_AUTH_TOKEN });
  if (!url.startsWith("file:")) {
    // hosted database: empty every table (children first)
    for (const t of [orderItems, orders, menuItems, shows, staff, screens, theaters]) await db.delete(t).run();
  }

  const min = (m: number) => new Date(Date.now() + m * 60_000);

  const theater = await db.insert(theaters).values({ name: "Galaxy Cinemas", city: "Chennai", address: "OMR, Chennai" }).returning().get();

  const [s1, s2, s3] = await db
    .insert(screens)
    .values([
      { theaterId: theater.id, name: "Screen 1", totalSeats: 220 },
      { theaterId: theater.id, name: "Screen 2 · IMAX", totalSeats: 180 },
      { theaterId: theater.id, name: "Screen 3 · Recliner", totalSeats: 60 },
    ])
    .returning()
    .all();

  await db
    .insert(shows)
    .values([
      { screenId: s1.id, movieName: "Interstellar (Re-release)", startsAt: min(-10), endsAt: min(160), intervalAt: min(75) },
      { screenId: s1.id, movieName: "Interstellar (Re-release)", startsAt: min(190), endsAt: min(360), intervalAt: min(265) },
      { screenId: s2.id, movieName: "Avatar: Fire and Ash", startsAt: min(20), endsAt: min(215), intervalAt: min(110) },
      { screenId: s3.id, movieName: "Local Blockbuster", startsAt: min(-60), endsAt: min(90), intervalAt: min(5) },
    ])
    .run();

  const rupees = (r: number) => r * 100;
  await db
    .insert(menuItems)
    .values([
      { name: "Salted Popcorn (Regular)", category: "Popcorn", pricePaise: rupees(220), prepMins: 3, description: "Freshly popped, classic salted" },
      { name: "Caramel Popcorn (Large)", category: "Popcorn", pricePaise: rupees(340), prepMins: 3, description: "Sweet, crunchy caramel coating" },
      { name: "Cheese Popcorn (Large)", category: "Popcorn", pricePaise: rupees(360), prepMins: 3 },
      { name: "Pepsi 500ml", category: "Beverages", pricePaise: rupees(160), prepMins: 1 },
      { name: "Cold Coffee", category: "Beverages", pricePaise: rupees(190), prepMins: 4, description: "Thick, chilled, not too sweet" },
      { name: "Mineral Water", category: "Beverages", pricePaise: rupees(60), prepMins: 1 },
      { name: "Nachos with Cheese Dip", category: "Snacks", pricePaise: rupees(250), prepMins: 5 },
      { name: "Veg Puff", category: "Snacks", pricePaise: rupees(90), prepMins: 4 },
      { name: "Samosa (2 pcs)", category: "Snacks", pricePaise: rupees(80), prepMins: 3 },
      { name: "Chicken Burger", category: "Snacks", pricePaise: rupees(280), prepMins: 8, isVeg: false },
      { name: "Chicken Puff", category: "Snacks", pricePaise: rupees(120), prepMins: 4, isVeg: false },
      { name: "Chocolate Sundae", category: "Desserts", pricePaise: rupees(210), prepMins: 3 },
      { name: "Couple Combo", category: "Combos", pricePaise: rupees(599), prepMins: 5, description: "1 Large popcorn + 2 Pepsi + 1 Nachos", theaterId: theater.id },
      { name: "Family Combo", category: "Combos", pricePaise: rupees(999), prepMins: 7, description: "2 Large popcorn + 4 Pepsi + 2 Nachos", theaterId: theater.id },
    ])
    .run();

  const pin = (p: string) => bcrypt.hashSync(p, 10);
  await db
    .insert(staff)
    .values([
      { theaterId: theater.id, name: "Kavin (Kitchen)", username: "kitchen", role: "KITCHEN", pinHash: pin("1111") },
      { theaterId: theater.id, name: "Arun Kumar", username: "arun", role: "DELIVERY", pinHash: pin("2222") },
      { theaterId: theater.id, name: "Priya S", username: "priya", role: "DELIVERY", pinHash: pin("3333") },
      { theaterId: theater.id, name: "Manager", username: "admin", role: "ADMIN", pinHash: pin("9999") },
    ])
    .run();

  console.log("✅ Seeded", url.startsWith("file:") ? url : "Turso database");
  console.log("\nCustomer test links:");
  console.log(`  <site>${seatLinkPath(s1.id, "H12")}`);
  console.log(`  <site>${seatLinkPath(s3.id, "B4")}`);
  console.log("\nStaff logins (username / PIN):");
  console.log("  kitchen / 1111   →  /kitchen");
  console.log("  arun    / 2222   →  /delivery");
  console.log("  priya   / 3333   →  /delivery");
  console.log("  admin   / 9999   →  /admin  (shows, menu on/off, QR codes, today's sales)");
  console.log("\nChange these PINs before real use.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
