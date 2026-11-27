import type { NextRequest } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/db";
import { menuItems } from "@/db/schema";
import { requireStaff } from "@/lib/auth";
import { AppError } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

const patchSchema = z.object({
  isAvailable: z.boolean().optional(),
  pricePaise: z.number().int().min(100).max(1_000_000).optional(),
});

/** PATCH /api/admin/menu/:id — toggle availability (e.g. popcorn machine down) or change price */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/menu/[id]">) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const { id } = await ctx.params;
    const patch = patchSchema.parse(await req.json());
    const db = await getDb();
    const item = await db.select().from(menuItems).where(eq(menuItems.id, id)).get();
    if (!item || (item.theaterId && item.theaterId !== me.theaterId)) throw new AppError("Item not found.", 404);
    const updated = await db.update(menuItems).set(patch).where(eq(menuItems.id, id)).returning().get();
    return Response.json(updated, noStore);
  });
}
