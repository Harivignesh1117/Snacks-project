import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { createShow, listShows } from "@/lib/shows";
import { handle, noStore } from "@/lib/http";

/** GET /api/admin/shows — today's and upcoming shows for this theater */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    return Response.json(await listShows(await getDb(), me.theaterId), noStore);
  });
}

/** POST /api/admin/shows — add a show { screenId, movieName, startsAt, endsAt, intervalAt? } */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const show = await createShow(await getDb(), me.theaterId, await req.json());
    return Response.json(show, { status: 201, ...noStore });
  });
}
