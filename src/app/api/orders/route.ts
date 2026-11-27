import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { placeOrder } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** POST /api/orders — place an order (guest, no login). Prices are computed server-side. */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const body = await req.json();
    return Response.json(await placeOrder(await getDb(), body), { status: 201, ...noStore });
  });
}
