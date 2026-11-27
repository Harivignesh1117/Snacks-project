"use client";

import { useCallback, useEffect, useState } from "react";
import type { StaffOrder } from "@/lib/orders";
import { api, useLiveEvents, useStaff } from "@/lib/client";
import { money, PAYMENT_LABEL, timeLabel } from "@/lib/format";
import StaffShell from "./StaffShell";
import { SeatCheck, SeatChip } from "@/components/ui/Hall";

export default function DeliveryDesk() {
  const me = useStaff("/delivery");
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [otp, setOtp] = useState<Record<string, string>>({});
  const [paid, setPaid] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [reportFor, setReportFor] = useState<StaffOrder | null>(null);

  const load = useCallback(async () => {
    try {
      setOrders(await api<StaffOrder[]>("/api/staff/orders?view=delivery"));
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false });
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch; state is set after the await
    if (me) load();
  }, [me, load]);
  const live = useLiveEvents(me ? "/api/staff/stream" : null, () => load());

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3500);
    return () => clearTimeout(t);
  }, [msg]);

  async function act(id: string, path: string, body: unknown, success: string) {
    setBusy(id);
    try {
      await api(`/api/staff/orders/${id}/${path}`, { method: "POST", json: body });
      setMsg({ text: success, ok: true });
      setOtp((s) => omit(s, id));
      setPaid((s) => omit(s, id));
    } catch (e) {
      setMsg({ text: (e as Error).message, ok: false });
    } finally {
      setBusy(null);
      load();
    }
  }

  const mine = orders.filter((o) => o.status === "OUT_FOR_DELIVERY" && o.agentId === me?.id);
  const ready = orders.filter((o) => o.status === "READY");

  return (
    <StaffShell me={me} live={live}>
      <main className="mx-auto max-w-2xl p-3 pb-20">
        {mine.length > 0 && (
          <>
            <h2 className="mb-2 mt-1 text-xs font-bold uppercase tracking-wider text-ink-400">My deliveries</h2>
            {mine.map((o) => (
              <article key={o.id} className="leather mb-3 rounded-2xl p-4 outline-2 outline-purple-500/70">
                <SeatHeader o={o} />
                <ul className="mt-3 space-y-0.5">
                  {o.lines.map((l) => (
                    <li key={l.id}>
                      <b>{l.quantity}×</b> {l.name}
                    </li>
                  ))}
                </ul>
                {o.instructions && <p className="mt-2 rounded-md bg-amber-400/10 px-2 py-1 text-sm text-amber-100">📝 {o.instructions}</p>}

                <label className="mt-4 block text-sm font-semibold">
                  Customer&apos;s OTP
                  <input
                    inputMode="numeric"
                    maxLength={4}
                    value={otp[o.id] ?? ""}
                    onChange={(e) => setOtp((s) => ({ ...s, [o.id]: e.target.value.replace(/\D/g, "") }))}
                    placeholder="• • • •"
                    className="dark-input mt-1 !h-14 text-center font-mono text-3xl tracking-[0.6em]"
                  />
                </label>

                {o.paymentStatus === "PAID" ? (
                  <p className="mt-3 font-semibold text-green-400">✅ Already paid</p>
                ) : (
                  <label className="mt-3 flex items-center gap-3 rounded-xl bg-white/5 p-3">
                    <input
                      type="checkbox"
                      className="h-6 w-6 accent-green-600"
                      checked={!!paid[o.id]}
                      onChange={(e) => setPaid((s) => ({ ...s, [o.id]: e.target.checked }))}
                    />
                    <span>
                      Collected <b>{money(o.totalPaise)}</b> by {PAYMENT_LABEL[o.paymentMode]}
                    </span>
                  </label>
                )}

                <div className="mt-4 flex gap-2">
                  <button
                    disabled={busy === o.id || (otp[o.id] ?? "").length !== 4}
                    onClick={() => act(o.id, "deliver", { otp: otp[o.id], paymentCollected: !!paid[o.id] }, `✅ #${o.number} delivered`)}
                    className="h-12 flex-1 rounded-xl bg-green-600 font-bold text-white disabled:opacity-40"
                  >
                    Confirm delivery
                  </button>
                  <button
                    disabled={busy === o.id}
                    onClick={() => act(o.id, "return", {}, `#${o.number} returned to counter`)}
                    className="h-12 rounded-xl border border-white/15 px-3 text-sm font-semibold"
                  >
                    Return
                  </button>
                </div>
                <button
                  disabled={busy === o.id}
                  onClick={() => setReportFor(o)}
                  className="mt-2 w-full rounded-xl py-2 text-sm font-semibold text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                >
                  🚫 The person at this seat didn&apos;t order this
                </button>
              </article>
            ))}
          </>
        )}

        <h2 className="mb-2 mt-3 text-xs font-bold uppercase tracking-wider text-ink-400">Ready at counter ({ready.length})</h2>
        {ready.length === 0 && <p className="panel rounded-2xl py-10 text-center text-ink-400">No orders waiting 🎬</p>}
        {ready.map((o) => (
          <article key={o.id} className="panel mb-2 rounded-2xl p-3">
            <SeatHeader o={o}>
              <button
                disabled={busy === o.id}
                onClick={() => act(o.id, "pickup", {}, `Picked up #${o.number} → Seat ${o.seat}`)}
                className="h-12 rounded-xl bg-white px-5 font-bold text-black transition hover:bg-zinc-200 disabled:opacity-50"
              >
                Pick up
              </button>
            </SeatHeader>
          </article>
        ))}
      </main>

      {msg && (
        <div
          className={`fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-semibold text-white shadow-2xl ${msg.ok ? "bg-green-700" : "bg-red-600"}`}
        >
          {msg.text}
        </div>
      )}
      {reportFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={() => setReportFor(null)}>
          <div className="panel w-full max-w-sm rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
            <h2 className="text-lg font-extrabold">
              Report #{reportFor.number} · Seat {reportFor.seat}?
            </h2>
            <p className="mt-1 text-sm text-ink-400">
              Use this only if the person sitting there says they didn&apos;t order and has no OTP. The order is cancelled and the phone number gets a
              strike. One strike means it must scan its seat QR to order; two strikes block it for 30 days.
            </p>
            <div className="mt-4 flex gap-2">
              <button onClick={() => setReportFor(null)} className="h-11 flex-1 rounded-xl border border-white/15 font-semibold">
                Back
              </button>
              <button
                onClick={() => {
                  const o = reportFor;
                  setReportFor(null);
                  act(o.id, "report", {}, `#${o.number} reported and cancelled`);
                }}
                className="h-11 flex-1 rounded-xl bg-red-600 font-bold text-white"
              >
                Report & cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </StaffShell>
  );
}

function omit<T>(obj: Record<string, T>, key: string) {
  const copy = { ...obj };
  delete copy[key];
  return copy;
}

function SeatHeader({ o, children }: { o: StaffOrder; children?: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <SeatChip seat={o.seat} size="lg" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-bold">{o.screenName}</p>
        <p className="text-sm text-ink-400">
          #{o.number} · {o.itemCount} items · {money(o.totalPaise)}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5">
          <SeatCheck verified={o.seatVerified} />
          {o.deliveryPreference === "INTERVAL" && <span className="text-xs font-bold text-led-300">⏰ Deliver at interval {timeLabel(o.intervalAt)}</span>}
        </div>
      </div>
      {children}
    </div>
  );
}
