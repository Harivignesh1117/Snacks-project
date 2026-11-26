import type { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { channels, sseResponse } from "@/lib/events";
import { handle } from "@/lib/http";

/** GET /api/staff/stream — live events for the staff member's theater */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["KITCHEN", "DELIVERY"]);
    return sseResponse(channels.theater(me.theaterId), req.signal);
  });
}
