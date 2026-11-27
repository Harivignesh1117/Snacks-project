import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Signed seat links. The QR sticker on each seat carries `t`, an HMAC of (screen, seat)
 * made with a server-only secret. Changing the seat in the URL breaks the signature, so an
 * order can only count as "seat verified" if the phone actually scanned that seat's sticker.
 */

function secret() {
  const s = process.env.SEAT_LINK_SECRET || process.env.AUTH_SECRET;
  if (!s || s.length < 32) {
    if (process.env.NODE_ENV === "production") throw new Error("SEAT_LINK_SECRET or AUTH_SECRET (32+ chars) must be set in production");
    return "dev-only-seat-link-secret-change-me-please";
  }
  return s;
}

/** 16 url-safe chars (96 bits) — short enough for a small QR code. */
export function seatToken(screenId: string, seat: string) {
  return createHmac("sha256", secret()).update(`seat:${screenId}:${seat.toUpperCase()}`).digest("base64url").slice(0, 16);
}

export function verifySeatToken(screenId: string, seat: string, token: string | null | undefined) {
  if (!token || token.length !== 16) return false;
  const a = Buffer.from(token);
  const b = Buffer.from(seatToken(screenId, seat));
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Path (without origin) printed into a seat's QR code. */
export function seatLinkPath(screenId: string, seat: string) {
  return `/order?s=${encodeURIComponent(screenId)}&seat=${encodeURIComponent(seat)}&t=${seatToken(screenId, seat)}`;
}
