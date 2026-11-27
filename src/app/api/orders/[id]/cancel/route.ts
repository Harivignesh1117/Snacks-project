import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { cancelByCustomer } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** POST /api/orders/:id/cancel  body { k } — only while status is PLACED */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/orders/[id]/cancel">) {
  return handle(async () => {
    const { id } = await ctx.params;
    const { k } = (await req.json()) as { k?: string };
    return Response.json(await cancelByCustomer(await getDb(), id, k ?? null), noStore);
  });
}
