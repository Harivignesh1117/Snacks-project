import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { listOrdersForStaff } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/**
 * GET /api/staff/orders?view=kitchen   -> all active orders
 * GET /api/staff/orders?view=delivery  -> READY orders + OUT_FOR_DELIVERY assigned to me
 */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const view = req.nextUrl.searchParams.get("view") === "delivery" ? "delivery" : "kitchen";
    const me = await requireStaff(req, view === "delivery" ? ["DELIVERY"] : ["KITCHEN"]);
    const db = await getDb();
    if (view === "kitchen") return Response.json(await listOrdersForStaff(db, me.theaterId), noStore);
    const rows = (await listOrdersForStaff(db, me.theaterId, ["READY", "OUT_FOR_DELIVERY"])).filter(
      (o) => o.status === "READY" || o.agentId === me.id,
    );
    return Response.json(rows, noStore);
  });
}
