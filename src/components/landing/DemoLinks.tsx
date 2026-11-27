"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { LedHeading } from "@/components/ui/Hall";

type Screen = { id: string; name: string; theater: string; scan?: { seat: string; path: string } };

export default function DemoLinks() {
  const [list, setList] = useState<Screen[] | null>(null);
  useEffect(() => {
    fetch("/api/demo", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then(setList)
      .catch(() => setList(null));
  }, []);
  if (!list?.length) return null;
  return (
    <section className="mt-8">
      <LedHeading>Demo · walk into a screen</LedHeading>
      <div className="mt-3 grid gap-2">
        {list.map((s, i) => (
          <div key={s.id} className="panel fade-up overflow-hidden rounded-2xl text-sm" style={{ animationDelay: `${0.45 + i * 0.08}s` }}>
            <Link href={`/order?s=${s.id}`} className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-white/[0.03]">
              <span className="led-dot" />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-ink-400">{s.theater}</span>
                <b>{s.name}</b>
              </span>
              <span className="font-semibold text-brand-400 transition group-hover:translate-x-1">Pick your seat ›</span>
            </Link>
            {s.scan && (
              <Link
                href={s.scan.path}
                className="flex items-center justify-between border-t border-white/[0.06] px-4 py-2 text-xs text-ink-400 transition hover:bg-white/[0.03] hover:text-white"
              >
                <span>📷 Pretend you scanned the QR on seat {s.scan.seat}</span>
                <span className="text-led-300">✓ verified ›</span>
              </Link>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
