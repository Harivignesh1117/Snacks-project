"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { timeLabel } from "@/lib/format";
import type { listReportedPhones } from "@/lib/orders";

type Reported = Awaited<ReturnType<typeof listReportedPhones>>[number];

const fmtPhone = (p: string) => `${p.slice(0, 5)} ${p.slice(5)}`;

/** Admin: numbers that delivery staff reported for fake orders, with a way to clear mistakes. */
export default function ReportsTab({ onChanged }: { onChanged: (count: number) => void }) {
  const [list, setList] = useState<Reported[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);

  const load = useCallback(
    () =>
      api<Reported[]>("/api/admin/reports")
        .then((l) => {
          setList(l);
          onChanged(l.length);
        })
        .catch((e: Error) => setErr(e.message)),
    [onChanged],
  );
  useEffect(() => {
    load();
  }, [load]);

  async function clear(r: Reported) {
    if (!window.confirm(`Clear ${r.reports} report${r.reports > 1 ? "s" : ""} for ${fmtPhone(r.phone)}? The number can order normally again.`)) return;
    setErr(null);
    setOk(null);
    try {
      await api("/api/admin/reports", { method: "POST", json: { phone: r.phone } });
      setOk(`Cleared ${fmtPhone(r.phone)}. They can order again.`);
      await load();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  return (
    <section className="panel rounded-[20px] p-4">
      <h2 className="mb-1 text-lg font-bold">Reported numbers</h2>
      <p className="mb-3 text-sm text-ink-400">
        When delivery staff tap “The person at this seat didn&apos;t order this”, the number gets a report. With 1 report it must scan its seat QR to
        order; with 2 it is paused for 30 days. Clear a number if the report was a mistake.
      </p>
      {err && <p className="mb-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {ok && <p className="mb-3 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{ok}</p>}
      {list === null && <p className="py-8 text-center text-sm text-ink-400">Loading…</p>}
      {list?.length === 0 && <p className="py-8 text-center text-sm text-ink-400">No reported numbers 🎉</p>}
      <ul className="divide-y divide-black/[0.06]">
        {list?.map((r) => (
          <li key={r.phone} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{fmtPhone(r.phone)}</p>
              <p className="text-xs text-ink-400">
                {r.reports} report{r.reports > 1 ? "s" : ""} · seat{r.seats.length > 1 ? "s" : ""} {r.seats.join(", ")} · last{" "}
                {new Date(r.lastReportedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} {timeLabel(r.lastReportedAt)}
              </p>
            </div>
            {r.status === "blocked" ? (
              <span className="rounded-md bg-red-50 px-2 py-1 text-xs font-semibold text-red-700">Paused</span>
            ) : (
              <span className="rounded-md bg-amber-50 px-2 py-1 text-xs font-semibold text-amber-800">Seat QR required</span>
            )}
            <button onClick={() => clear(r)} className="rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold transition hover:border-black/40">
              Clear reports
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
