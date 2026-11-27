import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { reportFakeOrder } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** POST — delivery agent at the seat: "the person sitting here didn't order this". Cancels + records a strike on the phone. */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/staff/orders/[id]/report">) {
  return handle(async () => {
    const me = await requireStaff(req, ["DELIVERY"]);
    const { id } = await ctx.params;
    const o = await reportFakeOrder(await getDb(), me.theaterId, id, me.id);
    return Response.json({ id: o.id, status: o.status }, noStore);
  });
}
