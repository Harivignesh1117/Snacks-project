"use client";

import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import type { MenuItem } from "@/db/schema";
import { api, useStaff } from "@/lib/client";
import { CATEGORY_EMOJI, money, timeLabel } from "@/lib/format";
import StaffShell from "./StaffShell";

type Overview = {
  summary: { orders: number; delivered: number; cancelled: number; active: number; revenuePaise: number };
  menu: MenuItem[];
  screens: { id: string; name: string; totalSeats: number | null }[];
  shows: { id: string; movieName: string; startsAt: string; endsAt: string; intervalAt: string | null; screenName: string }[];
};

export default function AdminPanel() {
  const me = useStaff("/admin");
  const [data, setData] = useState<Overview | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => api<Overview>("/api/admin/overview").then(setData).catch((e: Error) => setErr(e.message)), []);
  useEffect(() => {
    if (me) load();
  }, [me, load]);

  async function toggle(item: MenuItem) {
    setData((d) => d && { ...d, menu: d.menu.map((m) => (m.id === item.id ? { ...m, isAvailable: !m.isAvailable } : m)) });
    try {
      await api(`/api/admin/menu/${item.id}`, { method: "PATCH", json: { isAvailable: !item.isAvailable } });
    } catch (e) {
      setErr((e as Error).message);
      load();
    }
  }

  return (
    <StaffShell me={me} wide>
      <main className="mx-auto max-w-5xl space-y-5 p-4">
        {err && <p className="no-print rounded-xl bg-red-50 p-3 text-sm text-red-700">{err}</p>}
        {data && (
          <>
            <section className="no-print grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Orders today" value={data.summary.orders} />
              <Stat label="Active now" value={data.summary.active} />
              <Stat label="Delivered" value={data.summary.delivered} />
              <Stat label="Revenue (delivered)" value={money(data.summary.revenuePaise)} />
            </section>

            <section className="no-print rounded-2xl bg-white p-4">
              <h2 className="mb-1 text-lg font-extrabold">Menu availability</h2>
              <p className="mb-3 text-sm text-zinc-500">Switch an item off and it disappears from every customer&apos;s menu instantly.</p>
              <div className="grid gap-2 md:grid-cols-2">
                {data.menu.map((m) => (
                  <label key={m.id} className="flex cursor-pointer items-center gap-3 rounded-xl border border-zinc-200 p-3">
                    <span className="text-2xl">{CATEGORY_EMOJI[m.category]}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{m.name}</span>
                      <span className="text-sm text-zinc-500">{money(m.pricePaise)}</span>
                    </span>
                    <input type="checkbox" checked={m.isAvailable} onChange={() => toggle(m)} className="peer sr-only" />
                    <span className="relative h-7 w-12 rounded-full bg-zinc-300 transition peer-checked:bg-green-600 after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-white after:transition peer-checked:after:translate-x-5" />
                  </label>
                ))}
              </div>
            </section>

            <section className="no-print rounded-2xl bg-white p-4">
              <h2 className="mb-3 text-lg font-extrabold">Shows (now &amp; upcoming)</h2>
              <ul className="divide-y divide-zinc-100 text-sm">
                {data.shows.map((s) => {
                  const running = new Date(s.startsAt) <= new Date();
                  return (
                    <li key={s.id} className="flex items-center gap-3 py-2">
                      <span className={`rounded px-2 py-0.5 text-xs font-bold ${running ? "bg-green-100 text-green-700" : "bg-zinc-100 text-zinc-600"}`}>
                        {running ? "NOW" : timeLabel(s.startsAt)}
                      </span>
                      <span className="flex-1 font-semibold">{s.movieName}</span>
                      <span className="text-zinc-500">{s.screenName}</span>
                      <span className="text-zinc-500">ends {timeLabel(s.endsAt)}</span>
                    </li>
                  );
                })}
              </ul>
            </section>

            <QrGenerator screens={data.screens} />
          </>
        )}
      </main>
    </StaffShell>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl bg-white p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="mt-1 text-2xl font-extrabold">{value}</p>
    </div>
  );
}

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

function QrGenerator({ screens }: { screens: Overview["screens"] }) {
  const [screenId, setScreenId] = useState(screens[0]?.id ?? "");
  const [fromRow, setFromRow] = useState("A");
  const [toRow, setToRow] = useState("C");
  const [seats, setSeats] = useState(10);
  const [base, setBase] = useState(() => (typeof window === "undefined" ? "" : window.location.origin));
  const [codes, setCodes] = useState<{ seat: string; url: string; img: string }[]>([]);

  async function generate() {
    const rows = LETTERS.slice(LETTERS.indexOf(fromRow), LETTERS.indexOf(toRow) + 1).split("");
    const list: { seat: string; url: string; img: string }[] = [];
    for (const r of rows) {
      for (let n = 1; n <= seats; n++) {
        const seat = `${r}${n}`;
        const url = `${base}/order?s=${screenId}&seat=${seat}`;
        list.push({ seat, url, img: await QRCode.toDataURL(url, { margin: 1, width: 220, errorCorrectionLevel: "M" }) });
      }
    }
    setCodes(list);
  }

  const screenName = screens.find((s) => s.id === screenId)?.name ?? "";

  return (
    <section className="rounded-2xl bg-white p-4">
      <div className="no-print">
        <h2 className="mb-1 text-lg font-extrabold">Seat QR stickers</h2>
        <p className="mb-3 text-sm text-zinc-500">Generate, print and stick one on each seat. Each code opens the menu with that seat pre-filled.</p>
        <div className="flex flex-wrap items-end gap-3 text-sm">
          <label>
            Screen
            <select value={screenId} onChange={(e) => setScreenId(e.target.value)} className="mt-1 block h-10 rounded-lg border border-zinc-300 px-2">
              {screens.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Rows
            <span className="mt-1 flex items-center gap-1">
              <select value={fromRow} onChange={(e) => setFromRow(e.target.value)} className="h-10 rounded-lg border border-zinc-300 px-2">
                {LETTERS.split("").map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
              to
              <select value={toRow} onChange={(e) => setToRow(e.target.value)} className="h-10 rounded-lg border border-zinc-300 px-2">
                {LETTERS.split("").map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </span>
          </label>
          <label>
            Seats per row
            <input type="number" min={1} max={60} value={seats} onChange={(e) => setSeats(Math.max(1, Math.min(60, +e.target.value || 1)))} className="mt-1 block h-10 w-24 rounded-lg border border-zinc-300 px-2" />
          </label>
          <label className="min-w-64 flex-1">
            Site URL
            <input value={base} onChange={(e) => setBase(e.target.value.replace(/\/$/, ""))} className="mt-1 block h-10 w-full rounded-lg border border-zinc-300 px-2" />
          </label>
          <button onClick={generate} className="h-10 rounded-lg bg-zinc-900 px-4 font-bold text-white">
            Generate
          </button>
          {codes.length > 0 && (
            <button onClick={() => window.print()} className="h-10 rounded-lg bg-brand-500 px-4 font-bold text-white">
              Print {codes.length}
            </button>
          )}
        </div>
      </div>

      {codes.length > 0 && (
        <div className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 print:grid-cols-4">
          {codes.map((c) => (
            <div key={c.seat} className="break-inside-avoid rounded-xl border-2 border-dashed border-zinc-300 p-2 text-center">
              <p className="text-xl font-black">SEAT {c.seat}</p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={c.img} alt={`QR for seat ${c.seat}`} className="mx-auto w-full max-w-[160px]" />
              <p className="text-[10px] leading-tight text-zinc-600">🍿 Scan to order snacks to your seat · {screenName}</p>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
