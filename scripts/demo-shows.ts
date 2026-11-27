/**
 * Gives every screen a show that is running right now, so ordering is open again in a demo.
 * Unlike db:seed it does NOT wipe anything — orders, menu and staff are kept.
 *   npm run db:demo-shows
 */
import "dotenv/config";
import path from "node:path";
import { createDb } from "../src/db";
import { screens, shows } from "../src/db/schema";
import { findOrderableShow } from "../src/lib/orders";

const MOVIES = ["Interstellar (Re-release)", "Avatar: Fire and Ash", "Local Blockbuster"];
const file = process.env.DB_FILE ?? path.join(process.cwd(), "data", "seat-snacks.db");
const db = createDb(file);
const min = (m: number) => new Date(Date.now() + m * 60_000);

const all = db.select().from(screens).all();
all.forEach((s, i) => {
  if (findOrderableShow(db, s.id)) {
    console.log(`  ${s.name}: already has a show open for ordering`);
    return;
  }
  db.insert(shows)
    .values({ screenId: s.id, movieName: MOVIES[i % MOVIES.length], startsAt: min(-10), endsAt: min(170), intervalAt: min(80) })
    .run();
  console.log(`  ${s.name}: added a show running now (ordering open for ~2.5 h)`);
});
console.log("✅ Done");
