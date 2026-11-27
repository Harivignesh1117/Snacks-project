import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { confirmDelivery } from "@/lib/orders";
import { deliverSchema } from "@/lib/validation";
import { handle, noStore } from "@/lib/http";

/** Delivery agent at the seat: verify customer's OTP + payment collected */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/staff/orders/[id]/deliver">) {
  return handle(async () => {
    const me = await requireStaff(req, ["DELIVERY"]);
    const { id } = await ctx.params;
    const { otp, paymentCollected } = deliverSchema.parse(await req.json());
    const o = await confirmDelivery(await getDb(), me.theaterId, id, me.id, otp, paymentCollected);
    return Response.json({ id: o.id, status: o.status }, noStore);
  });
}
