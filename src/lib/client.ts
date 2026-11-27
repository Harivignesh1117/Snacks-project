"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export async function api<T>(url: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const { json, ...rest } = init ?? {};
  const res = await fetch(url, {
    ...rest,
    headers: { ...(json !== undefined ? { "Content-Type": "application/json" } : {}), ...rest.headers },
    body: json !== undefined ? JSON.stringify(json) : rest.body,
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? "Something went wrong", res.status);
  return data as T;
}

/**
 * Subscribe to a Server-Sent Events endpoint. Calls `onEvent` for every `order` event,
 * and also on a slow fallback interval so the screen never goes stale if SSE drops.
 */
/**
 * Serverless hosts (Vercel) can't keep a live connection open or share events between
 * instances, so there the screens simply re-check every few seconds instead of using SSE.
 */
const POLL_ONLY = !!process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.NEXT_PUBLIC_LIVE_MODE === "poll";
const POLL_MS = 4_000;

export function useLiveEvents(url: string | null, onEvent: (data: unknown) => void, fallbackMs = 20_000) {
  const cb = useRef(onEvent);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    cb.current = onEvent;
  });

  useEffect(() => {
    if (!url || !POLL_ONLY) return;
    // polling mode: refresh often, and immediately when the screen comes back
    const timer = setInterval(() => document.visibilityState === "visible" && cb.current(null), POLL_MS);
    const onVisible = () => document.visibilityState === "visible" && cb.current(null);
    document.addEventListener("visibilitychange", onVisible);
    const live = setTimeout(() => setConnected(true), 0);
    return () => {
      clearInterval(timer);
      clearTimeout(live);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url]);

  useEffect(() => {
    if (!url || POLL_ONLY) return;
    const es = new EventSource(url);
    es.addEventListener("ready", () => setConnected(true));
    es.addEventListener("order", (e) => {
      try {
        cb.current(JSON.parse((e as MessageEvent).data));
      } catch {
        cb.current(null);
      }
    });
    es.onerror = () => setConnected(false);
    const timer = setInterval(() => cb.current(null), fallbackMs);
    const onVisible = () => document.visibilityState === "visible" && cb.current(null);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      es.close();
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [url, fallbackMs]);

  return connected;
}

export type StaffMe = { id: string; name: string; role: "KITCHEN" | "DELIVERY" | "ADMIN"; theaterId: string; theaterName: string };

/** Loads the logged-in staff member or redirects to the login page. */
export function useStaff(next: string) {
  const router = useRouter();
  const [me, setMe] = useState<StaffMe | null>(null);
  useEffect(() => {
    api<StaffMe>("/api/staff/me")
      .then(setMe)
      .catch(() => router.replace(`/staff/login?next=${encodeURIComponent(next)}`));
  }, [next, router]);
  return me;
}

/** Re-render every `ms` so "x min ago" labels stay fresh. */
export function useTick(ms = 30_000) {
  const [, set] = useState(0);
  useEffect(() => {
    const t = setInterval(() => set((n) => n + 1), ms);
    return () => clearInterval(t);
  }, [ms]);
}

// ---------- remember the customer's orders on this phone ----------
export type SavedOrder = { id: string; k: string; number: number; seat: string; screenId: string; at: number };
const KEY = "seatSnacks.orders";

export function getSavedOrders(): SavedOrder[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]") as SavedOrder[];
    return list.filter((o) => Date.now() - o.at < 6 * 3600_000);
  } catch {
    return [];
  }
}

export function saveOrder(o: SavedOrder) {
  try {
    localStorage.setItem(KEY, JSON.stringify([o, ...getSavedOrders().filter((x) => x.id !== o.id)].slice(0, 10)));
  } catch {
    /* private mode */
  }
}

/** Short beep for new kitchen orders (Web Audio, no asset needed). */
export function beep() {
  try {
    const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = "sine";
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.3, ctx.currentTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.5);
    o.connect(g).connect(ctx.destination);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  } catch {
    /* audio not allowed */
  }
}

// ---------- seat QR signatures remembered on this phone ----------
// Scanning a seat's QR gives a signed token for that seat. Keeping it means re-opening the
// menu later for the same seat (e.g. from the tracking page) still counts as a scanned seat.
const SEAT_TOKENS = "seatSnacks.seatTokens";

export function loadSeatTokens(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(SEAT_TOKENS) ?? "{}");
  } catch {
    return {};
  }
}

export function rememberSeatToken(screenId: string, seat: string, token: string) {
  try {
    const all = loadSeatTokens();
    all[`${screenId}:${seat}`] = token;
    // keep only the most recent few
    const entries = Object.entries(all).slice(-20);
    localStorage.setItem(SEAT_TOKENS, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    /* private mode */
  }
}
