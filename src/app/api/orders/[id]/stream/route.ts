import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { getOrderForCustomer } from "@/lib/orders";
import { channels, sseResponse } from "@/lib/events";
import { handle } from "@/lib/http";

/** GET /api/orders/:id/stream?k= — Server-Sent Events for one order */
export async function GET(req: NextRequest, ctx: RouteContext<"/api/orders/[id]/stream">) {
  return handle(async () => {
    const { id } = await ctx.params;
    await getOrderForCustomer(await getDb(), id, req.nextUrl.searchParams.get("k")); // throws 404 on bad key
    return sseResponse(channels.order(id), req.signal);
  });
}
