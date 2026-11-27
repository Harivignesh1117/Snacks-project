import type { NextRequest } from "next/server";
import { getDb } from "@/db";
import { login, SESSION_COOKIE } from "@/lib/auth";
import { loginSchema } from "@/lib/validation";
import { handle, noStore } from "@/lib/http";

export async function POST(req: NextRequest) {
  return handle(async () => {
    const { username, pin } = loginSchema.parse(await req.json());
    const { token, session, maxAge } = await login(await getDb(), username, pin);
    const res = Response.json(session, noStore);
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.headers.append("Set-Cookie", `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
    return res;
  });
}
