import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { getOrderForCustomer } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** GET /api/orders/:id?k=<accessKey> — customer tracking */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/orders/[id]">) {
  return handle(async () => {
    const { id } = await ctx.params;
    return Response.json(await getOrderForCustomer(await getDb(), id, req.nextUrl.searchParams.get("k")), noStore);
  });
}
