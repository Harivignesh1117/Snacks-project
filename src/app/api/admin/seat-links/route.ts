import type { NextRequest } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { screens } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { AppError } from "@/lib/orders";
import { seatSchema } from "@/lib/validation";
import { seatLinkPath } from "@/lib/seatToken";
import { handle, noStore } from "@/lib/http";

const bodySchema = z.object({
  screenId: z.string().min(1),
  seats: z.array(seatSchema).min(1).max(2000),
});

/** POST /api/admin/seat-links — signed links for the seat QR stickers (the secret never leaves the server). */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const { screenId, seats } = bodySchema.parse(await req.json());
    const screen = await (await getDb()).select().from(screens).where(and(eq(screens.id, screenId), eq(screens.theaterId, me.theaterId))).get();
    if (!screen) throw new AppError("Screen not found.", 404);
    return Response.json(
      seats.map((seat) => ({ seat, path: seatLinkPath(screenId, seat) })),
      noStore,
    );
  });
}
