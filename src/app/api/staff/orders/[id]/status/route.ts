import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { kitchenUpdateStatus } from "@/lib/orders";
import { statusChangeSchema } from "@/lib/validation";
import { handle, noStore } from "@/lib/http";

/** Kitchen: ACCEPTED / PREPARING / READY / CANCELLED */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/staff/orders/[id]/status">) {
  return handle(async () => {
    const me = await requireStaff(req, ["KITCHEN"]);
    const { id } = await ctx.params;
    const { status, reason } = statusChangeSchema.parse(await req.json());
    const o = await kitchenUpdateStatus(await getDb(), me.theaterId, id, status, reason);
    return Response.json({ id: o.id, status: o.status }, noStore);
  });
}
