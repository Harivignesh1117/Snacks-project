"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import { timeLabel } from "@/lib/format";
import type { AdminShow } from "@/lib/shows";

type ScreenOption = { id: string; name: string };

const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/** the next half-hour slot at least 30 min away */
function nextSlot() {
  const d = new Date(Date.now() + 30 * 60_000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return { date: localDate(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` };
}
const lengthLabel = (m: number) => `${Math.floor(m / 60)}h${m % 60 ? ` ${m % 60}m` : ""}`;

/** Admin: add shows, end them early, delete unused ones. Snack ordering follows this schedule. */
export default function ShowsTab({ screens, onChanged }: { screens: ScreenOption[]; onChanged: () => void }) {
  const [list, setList] = useState<AdminShow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [slot] = useState(nextSlot);
  const [screenId, setScreenId] = useState(screens[0]?.id ?? "");
  const [movie, setMovie] = useState("");
  const [date, setDate] = useState(slot.date);
  const [time, setTime] = useState(slot.time);
  const [length, setLength] = useState(150);
  const [withInterval, setWithInterval] = useState(true);
  const [intervalAfter, setIntervalAfter] = useState(75);

  const load = useCallback(() => api<AdminShow[]>("/api/admin/shows").then(setList).catch((e: Error) => setErr(e.message)), []);
  useEffect(() => {
    load();
  }, [load]);

  const start = new Date(`${date}T${time}`);
  const valid = !Number.isNaN(start.getTime()) && length >= 30;
  const end = new Date(start.getTime() + length * 60_000);
  const opens = new Date(start.getTime() - 30 * 60_000);
  const closes = new Date(end.getTime() - 15 * 60_000);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    setOk(null);
    setBusy(true);
    try {
      await api("/api/admin/shows", {
        method: "POST",
        json: {
          screenId,
          movieName: movie,
          startsAt: start.toISOString(),
          endsAt: end.toISOString(),
          intervalAt: withInterval ? new Date(start.getTime() + intervalAfter * 60_000).toISOString() : null,
        },
      });
      setOk(`Added “${movie.trim()}” at ${timeLabel(start)}.`);
      setMovie("");
      await load();
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function act(s: AdminShow, kind: "end" | "delete") {
    const question =
      kind === "end"
        ? `End “${s.movieName}” now? Snack ordering for ${s.screenName} closes immediately.`
        : `Delete “${s.movieName}” at ${timeLabel(s.startsAt)}?`;
    if (!window.confirm(question)) return;
    setErr(null);
    setOk(null);
    try {
      await api(`/api/admin/shows/${s.id}`, kind === "end" ? { method: "PATCH", json: { action: "end" } } : { method: "DELETE" });
      await load();
      onChanged();
    } catch (e) {
      setErr((e as Error).message);
    }
  }

  const label = "block text-xs font-medium text-ink-400";
  const field = "dark-input mt-1 text-sm text-text";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,380px)_1fr]">
      <form onSubmit={add} className="panel h-fit space-y-3 rounded-[20px] p-4">
        <h2 className="text-lg font-bold">Add a show</h2>
        <label className={label}>
          Screen
          <select value={screenId} onChange={(e) => setScreenId(e.target.value)} className={field}>
            {screens.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Movie
          <input value={movie} onChange={(e) => setMovie(e.target.value)} maxLength={120} placeholder="e.g. Leo" className={field} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className={label}>
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} />
          </label>
          <label className={label}>
            Starts at
            <input type="time" value={time} onChange={(e) => setTime(e.target.value)} className={field} />
          </label>
        </div>
        <div className={label}>
          Running time
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {[120, 150, 180].map((m) => (
              <button key={m} type="button" className="chip" data-on={length === m} onClick={() => setLength(m)}>
                {lengthLabel(m)}
              </button>
            ))}
            <input
              type="number"
              min={30}
              max={360}
              value={length}
              onChange={(e) => setLength(Math.max(0, Number(e.target.value) || 0))}
              aria-label="Running time in minutes"
              className="dark-input !h-9 !w-20 text-sm text-text"
            />
            <span className="text-xs">min</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <input id="with-interval" type="checkbox" checked={withInterval} onChange={(e) => setWithInterval(e.target.checked)} className="h-4 w-4 accent-brand-500" />
          <label htmlFor="with-interval">Interval</label>
          {withInterval && (
            <>
              <input
                type="number"
                min={10}
                max={Math.max(10, length - 10)}
                value={intervalAfter}
                onChange={(e) => setIntervalAfter(Math.max(0, Number(e.target.value) || 0))}
                aria-label="Interval, minutes after start"
                className="dark-input !h-9 !w-20 text-sm"
              />
              <span className="text-xs text-ink-400">min after start{valid ? ` (${timeLabel(new Date(start.getTime() + intervalAfter * 60_000))})` : ""}</span>
            </>
          )}
        </div>
        {valid && (
          <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs leading-relaxed text-text">
            Ends <b>{timeLabel(end)}</b> · snack ordering opens <b>{timeLabel(opens)}</b> and closes <b>{timeLabel(closes)}</b>
          </p>
        )}
        {err && <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        {ok && <p className="rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-sm text-green-700">{ok}</p>}
        <button
          disabled={busy || !valid || !movie.trim() || !screenId}
          className="h-11 w-full rounded-xl bg-brand-500 font-bold text-white transition hover:bg-brand-600 disabled:opacity-40"
        >
          {busy ? "Adding…" : "Add show"}
        </button>
      </form>

      <section className="panel rounded-[20px] p-4">
        <h2 className="mb-1 text-lg font-bold">Today &amp; upcoming</h2>
        <p className="mb-3 text-sm text-ink-400">Snack ordering opens 30 min before a show and closes 15 min before it ends.</p>
        {list === null && <p className="py-8 text-center text-sm text-ink-400">Loading…</p>}
        {list?.length === 0 && <p className="py-8 text-center text-sm text-ink-400">No shows yet. Add one to open snack ordering.</p>}
        <ul className="divide-y divide-black/[0.06]">
          {list?.map((s) => (
            <li key={s.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1.5 py-3 ${s.state === "ended" ? "opacity-55" : ""}`}>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">{s.movieName}</p>
                <p className="text-xs text-ink-400">
                  {s.screenName} · {new Date(s.startsAt).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" })} ·{" "}
                  {timeLabel(s.startsAt)}–{timeLabel(s.endsAt)}
                  {s.intervalAt ? ` · interval ${timeLabel(s.intervalAt)}` : ""}
                  {s.orderCount ? ` · ${s.orderCount} order${s.orderCount > 1 ? "s" : ""}` : ""}
                </p>
              </div>
              <StatusBadge s={s} />
              {s.state !== "ended" && (
                <button onClick={() => act(s, "end")} className="rounded-lg border border-black/15 px-2.5 py-1 text-xs font-semibold transition hover:border-black/40">
                  End now
                </button>
              )}
              {s.orderCount === 0 && (
                <button onClick={() => act(s, "delete")} className="rounded-lg px-2.5 py-1 text-xs font-semibold text-red-600 transition hover:bg-red-50">
                  Delete
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function StatusBadge({ s }: { s: AdminShow }) {
  if (s.orderingOpen) {
    return (
      <span className="flex items-center gap-1.5 rounded-md bg-green-50 px-2 py-1 text-xs font-semibold text-green-700">
        <span className="led-dot" /> Ordering open
      </span>
    );
  }
  if (s.state === "ended") return <span className="rounded-md bg-ink-800 px-2 py-1 text-xs font-semibold text-ink-400">Ended</span>;
  return (
    <span className="rounded-md bg-brand-50 px-2 py-1 text-xs font-semibold text-brand-500">
      {s.orderingOpensLater ? `Ordering opens ${timeLabel(s.orderingOpensAt)}` : "Ordering closed"}
    </span>
  );
}
