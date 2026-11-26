import type { NextRequest } from "next/server";
import { requireStaff } from "@/lib/auth";
import { handle, noStore } from "@/lib/http";

export async function GET(req: NextRequest) {
  return handle(async () => Response.json(await requireStaff(req, ["KITCHEN", "DELIVERY"]), noStore));
}
