import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { deleteShow, endShowNow } from "@/lib/shows";
import { handle, noStore } from "@/lib/http";

const patchSchema = z.object({ action: z.literal("end") });

/** PATCH /api/admin/shows/:id { action: "end" } — end the show now (closes ordering) */
export async function PATCH(req: NextRequest, ctx: RouteContext<"/api/admin/shows/[id]">) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    patchSchema.parse(await req.json());
    const { id } = await ctx.params;
    return Response.json(await endShowNow(await getDb(), me.theaterId, id), noStore);
  });
}

/** DELETE /api/admin/shows/:id — only for shows nobody has ordered for */
export async function DELETE(req: NextRequest, ctx: RouteContext<"/api/admin/shows/[id]">) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const { id } = await ctx.params;
    return Response.json(await deleteShow(await getDb(), me.theaterId, id), noStore);
  });
}
