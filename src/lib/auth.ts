import "server-only";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import type { NextRequest } from "next/server";
import type { DB } from "@/db";
import { staff, theaters, type StaffRole } from "@/db/schema";
import { AppError } from "./orders";

export const SESSION_COOKIE = "ss_staff";
const SESSION_HOURS = 12;

export type StaffSession = { id: string; name: string; role: StaffRole; theaterId: string; theaterName: string };

function secret() {
  const s = process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET (32+ chars) must be set in production");
    return new TextEncoder().encode("dev-only-secret-change-me-dev-only-secret");
  }
  return new TextEncoder().encode(s);
}

// --- naive in-memory brute-force guard (per username) ---
const attempts = new Map<string, { count: number; until: number }>();

export async function login(db: DB, username: string, pin: string) {
  const a = attempts.get(username);
  if (a && a.until > Date.now()) throw new AppError("Too many attempts. Try again in a few minutes.", 429);

  const row = db
    .select({ s: staff, theaterName: theaters.name })
    .from(staff)
    .innerJoin(theaters, eq(theaters.id, staff.theaterId))
    .where(eq(staff.username, username))
    .get();
  const ok = row && row.s.active && (await bcrypt.compare(pin, row.s.pinHash));
  if (!ok) {
    const count = (a?.count ?? 0) + 1;
    attempts.set(username, { count, until: count >= 5 ? Date.now() + 5 * 60_000 : 0 });
    throw new AppError("Wrong username or PIN.", 401);
  }
  attempts.delete(username);

  const session: StaffSession = {
    id: row.s.id,
    name: row.s.name,
    role: row.s.role,
    theaterId: row.s.theaterId,
    theaterName: row.theaterName,
  };
  const token = await new SignJWT(session)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(session.id)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_HOURS}h`)
    .sign(secret());
  return { token, session, maxAge: SESSION_HOURS * 3600 };
}

export async function readSession(req: NextRequest): Promise<StaffSession | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return {
      id: String(payload.id),
      name: String(payload.name),
      role: payload.role as StaffRole,
      theaterId: String(payload.theaterId),
      theaterName: String(payload.theaterName),
    };
  } catch {
    return null;
  }
}

export async function requireStaff(req: NextRequest, roles: StaffRole[]) {
  const s = await readSession(req);
  if (!s) throw new AppError("Please log in.", 401);
  if (s.role !== "ADMIN" && !roles.includes(s.role)) throw new AppError("You don't have access to this.", 403);
  return s;
}

export const hashPin = (pin: string) => bcrypt.hash(pin, 10);
