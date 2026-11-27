/**
 * Applies pending schema migrations (drizzle/) to the database.
 *   npm run db:migrate
 * On Vercel this runs as part of the build (see the "vercel-build" script), so the
 * serverless functions never have to migrate at request time.
 */
import "dotenv/config";
import { createDb, databaseUrl } from "../src/db";

async function main() {
  const url = databaseUrl();
  if (process.env.VERCEL === "1" && url.startsWith("file:")) {
    throw new Error("TURSO_DATABASE_URL is not set. Add it (and TURSO_AUTH_TOKEN) in Vercel → Settings → Environment Variables.");
  }
  await createDb(url, { authToken: process.env.TURSO_AUTH_TOKEN, migrations: true });
  console.log("✅ Database schema is up to date:", url.startsWith("file:") ? url : "Turso database");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
