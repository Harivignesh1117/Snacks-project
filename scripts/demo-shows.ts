/**
 * Gives every screen a show that is running right now, so ordering is open again in a demo.
 * Unlike db:seed it does NOT wipe anything — orders, menu and staff are kept.
 * (In normal use, add shows in Admin → Shows instead.)
 *   npm run db:demo-shows
 */
import "dotenv/config";
import { createDb, databaseUrl } from "../src/db";
import { screens, shows } from "../src/db/schema";
import { findOrderableShow } from "../src/lib/orders";

const MOVIES = ["Interstellar (Re-release)", "Avatar: Fire and Ash", "Local Blockbuster"];
const min = (m: number) => new Date(Date.now() + m * 60_000);

async function main() {
  const db = await createDb(databaseUrl(), { authToken: process.env.TURSO_AUTH_TOKEN });
  const all = await db.select().from(screens).all();
  for (const [i, s] of all.entries()) {
    if (await findOrderableShow(db, s.id)) {
      console.log(`  ${s.name}: already has a show open for ordering`);
      continue;
    }
    await db
      .insert(shows)
      .values({ screenId: s.id, movieName: MOVIES[i % MOVIES.length], startsAt: min(-10), endsAt: min(170), intervalAt: min(80) })
      .run();
    console.log(`  ${s.name}: added a show running now (ordering open for ~2.5 h)`);
  }
  console.log("✅ Done");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
