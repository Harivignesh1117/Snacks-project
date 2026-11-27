import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { returnToCounter } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/staff/orders/[id]/return">) {
  return handle(async () => {
    const me = await requireStaff(req, ["DELIVERY"]);
    const { id } = await ctx.params;
    const o = await returnToCounter(await getDb(), me.theaterId, id, me.id);
    return Response.json({ id: o.id, status: o.status }, noStore);
  });
}
