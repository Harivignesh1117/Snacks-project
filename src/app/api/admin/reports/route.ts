import type { NextRequest } from "next/server";
import { z } from "zod";
import { getDb } from "@/db";
import { requireStaff } from "@/lib/auth";
import { clearReports, listReportedPhones } from "@/lib/orders";
import { handle, noStore } from "@/lib/http";

/** GET /api/admin/reports — numbers reported by delivery staff (last 30 days) */
export async function GET(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    return Response.json(await listReportedPhones(await getDb(), me.theaterId), noStore);
  });
}

/** POST /api/admin/reports { phone } — clear a number's reports so it can order normally again */
export async function POST(req: NextRequest) {
  return handle(async () => {
    const me = await requireStaff(req, ["ADMIN"]);
    const { phone } = z.object({ phone: z.string().min(1) }).parse(await req.json());
    return Response.json(await clearReports(await getDb(), me.theaterId, phone), noStore);
  });
}
