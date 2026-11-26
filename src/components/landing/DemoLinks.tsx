"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type Screen = { id: string; name: string; theater: string };
const SEATS = ["H12", "B4", "K7"];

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
    <section className="mt-8 rounded-3xl border border-dashed border-ink-700 p-4">
      <p className="text-xs font-bold uppercase tracking-widest text-ink-400">Demo · pretend you scanned a seat</p>
      <div className="mt-3 grid gap-2">
        {list.map((s, i) => (
          <Link
            key={s.id}
            href={`/order?s=${s.id}&seat=${SEATS[i % SEATS.length]}`}
            className="flex items-center justify-between rounded-xl bg-ink-800 px-4 py-3 text-sm"
          >
            <span>
              {s.theater} · {s.name}
            </span>
            <b className="text-brand-400">Seat {SEATS[i % SEATS.length]} ›</b>
          </Link>
        ))}
      </div>
    </section>
  );
}
