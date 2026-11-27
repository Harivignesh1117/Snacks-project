import { connection } from "next/server";
import { getDb } from "@/db";
import { listNowShowing } from "@/lib/shows";
import { handle, noStore } from "@/lib/http";

/** GET /api/now-showing — public: screens customers can order for now / later today */
export async function GET() {
  await connection();
  return handle(async () => Response.json(await listNowShowing(await getDb()), noStore));
}
