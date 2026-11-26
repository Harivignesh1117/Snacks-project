import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { getMenuContext } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** GET /api/menu?s=<screenId>&seat=H12 — menu + current show for the scanned seat */
export async function GET(req: NextRequest) {
  return handle(() => {
    const s = req.nextUrl.searchParams;
    return Response.json(getMenuContext(getDb(), s.get("s") ?? "", s.get("seat") ?? ""), noStore);
  });
}
