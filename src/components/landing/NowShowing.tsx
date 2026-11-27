"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LedHeading } from "@/components/ui/Hall";
import { timeLabel } from "@/lib/format";
import type { NowShowing } from "@/lib/shows";

type DemoScreen = { id: string; scan?: { seat: string; path: string } };

/**
 * Home page "Now showing": every screen customers can order for, with a button to pick a seat.
 * In demo mode (DEMO_MODE=1 or local dev) each card also offers a "pretend you scanned the QR" link.
 */
export default function NowShowingList() {
  const [list, setList] = useState<NowShowing[] | null>(null);
  const [demo, setDemo] = useState<Record<string, DemoScreen["scan"]>>({});

  useEffect(() => {
    fetch("/api/now-showing", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then(setList)
      .catch(() => setList([]));
    // demo-only extras; this endpoint is 404 on a real deployment
    fetch("/api/demo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows: DemoScreen[]) => setDemo(Object.fromEntries(rows.map((r) => [r.id, r.scan]))))
      .catch(() => {});
  }, []);

  if (list === null) {
    return (
      <section className="mt-8">
        <LedHeading>Now showing</LedHeading>
        <div className="mt-3 h-20 animate-pulse rounded-[20px] bg-ink-800" />
      </section>
    );
  }

  return (
    <section className="mt-8">
      <LedHeading>Now showing</LedHeading>
      <p className="mt-0.5 text-sm text-ink-400">Pick your screen, then tap the seat you&apos;re sitting in.</p>
      {list.length === 0 && (
        <p className="panel mt-3 rounded-[20px] px-4 py-8 text-center text-sm text-ink-400">No shows open for snack ordering right now. Please check back closer to showtime.</p>
      )}
      <div className="mt-3 grid gap-2.5">
        {list.map((s, i) => {
          const scan = demo[s.screenId];
          return (
            <div key={s.screenId} className="panel fade-up overflow-hidden rounded-[20px] text-sm" style={{ animationDelay: `${0.15 + i * 0.06}s` }}>
              <Link href={`/order?s=${s.screenId}`} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-black/[0.03]">
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-xs text-ink-400">
                    {s.theaterName} · {s.screenName}
                  </span>
                  <b className="block truncate text-[15px]">{s.movieName}</b>
                  <span className="mt-0.5 block text-xs text-ink-400">
                    {timeLabel(s.startsAt)} – {timeLabel(s.endsAt)}
                  </span>
                </span>
                {s.orderingOpen ? (
                  <span className="shrink-0 rounded-lg bg-brand-500 px-3.5 py-2 text-xs font-bold text-white transition group-hover:bg-brand-600">Order ›</span>
                ) : (
                  <span className="shrink-0 rounded-lg bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-500">Opens {timeLabel(s.orderingOpensAt)}</span>
                )}
              </Link>
              {scan && (
                <Link
                  href={scan.path}
                  className="flex items-center justify-between border-t border-black/[0.06] px-4 py-2 text-xs text-ink-400 transition hover:bg-black/[0.03] hover:text-text"
                >
                  <span>📷 Demo: pretend you scanned the QR on seat {scan.seat}</span>
                  <span className="text-brand-500">✓ verified ›</span>
                </Link>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
