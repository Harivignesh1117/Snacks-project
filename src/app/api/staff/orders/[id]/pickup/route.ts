import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { pickUp } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

export async function POST(req: NextRequest, ctx: RouteContext<"/api/staff/orders/[id]/pickup">) {
  return handle(async () => {
    const me = await requireStaff(req, ["DELIVERY"]);
    const { id } = await ctx.params;
    const o = await pickUp(await getDb(), me.theaterId, id, me.id);
    return Response.json({ id: o.id, status: o.status }, noStore);
  });
}
