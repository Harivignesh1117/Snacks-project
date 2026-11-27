"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { StaffOrder } from "@/lib/orders";
import type { OrderEvent } from "@/lib/events";
import { api, beep, useLiveEvents, useStaff, useTick } from "@/lib/client";
import { minutesSince, money, PAYMENT_LABEL, timeLabel } from "@/lib/format";
import StaffShell from "./StaffShell";
import { SeatCheck, SeatChip } from "@/components/ui/Hall";

const COLUMNS = [
  { key: "new", label: "New", statuses: ["PLACED"], accent: "border-t-brand-500" },
  { key: "kitchen", label: "In kitchen", statuses: ["ACCEPTED", "PREPARING"], accent: "border-t-blue-600" },
  { key: "ready", label: "Ready for pickup", statuses: ["READY"], accent: "border-t-green-600" },
  { key: "onway", label: "Out for delivery", statuses: ["OUT_FOR_DELIVERY"], accent: "border-t-purple-600" },
] as const;

const NEXT: Record<string, { label: string; to: "ACCEPTED" | "PREPARING" | "READY"; cls: string }> = {
  PLACED: { label: "Accept", to: "ACCEPTED", cls: "bg-brand-500" },
  ACCEPTED: { label: "Start preparing", to: "PREPARING", cls: "bg-blue-600" },
  PREPARING: { label: "Mark ready", to: "READY", cls: "bg-green-600" },
};

export default function KitchenBoard() {
  const me = useStaff("/kitchen");
  const [orders, setOrders] = useState<StaffOrder[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [sound, setSound] = useState(false);
  const [cancelFor, setCancelFor] = useState<StaffOrder | null>(null);
  const soundRef = useRef(sound);
  useEffect(() => {
    soundRef.current = sound;
  }, [sound]);
  useTick();

  const load = useCallback(async () => {
    try {
      setOrders(await api<StaffOrder[]>("/api/staff/orders?view=kitchen"));
    } catch (e) {
      setToast((e as Error).message);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch; state is set after the await
    if (me) load();
  }, [me, load]);

  const live = useLiveEvents(me ? "/api/staff/stream" : null, (data) => {
    const e = data as OrderEvent | null;
    if (e?.type === "order.created") {
      setToast(`🔔 New order #${e.number} · Seat ${e.seat}`);
      if (soundRef.current) beep();
    } else if (e?.status === "CANCELLED") {
      setToast(`Order #${e.number} cancelled`);
    }
    load();
  });

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  async function move(o: StaffOrder, to: string, reason?: string) {
    setBusy(o.id);
    try {
      await api(`/api/staff/orders/${o.id}/status`, { method: "POST", json: { status: to, reason } });
      await load();
    } catch (e) {
      setToast((e as Error).message);
      load();
    } finally {
      setBusy(null);
    }
  }

  return (
    <StaffShell me={me} live={live} wide>
      <div className="mx-auto max-w-[1600px] p-3">
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-lg font-extrabold">Kitchen board · {orders.length} active</h1>
          <button
            onClick={() => {
              setSound((s) => !s);
              if (!sound) beep();
            }}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold ${sound ? "bg-green-600 text-white" : "bg-white/10 text-zinc-300"}`}
          >
            {sound ? "🔔 Sound on" : "🔕 Sound off"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4">
          {COLUMNS.map((col) => {
            const list = orders.filter((o) => (col.statuses as readonly string[]).includes(o.status));
            return (
              <section key={col.key} className={`min-h-[40vh] rounded-2xl border border-t-4 border-white/[0.07] bg-ink-900 p-2 ${col.accent}`}>
                <header className="mb-2 flex items-center justify-between px-1 font-bold">
                  <span>{col.label}</span>
                  <span className="rounded-full bg-white/10 px-2.5 text-sm">{list.length}</span>
                </header>
                {list.length === 0 && <p className="py-8 text-center text-sm text-ink-400">Nothing here</p>}
                {list.map((o) => (
                  <OrderCard key={o.id} o={o} busy={busy === o.id} onNext={(to) => move(o, to)} onCancel={() => setCancelFor(o)} />
                ))}
              </section>
            );
          })}
        </div>
      </div>

      {toast && (
        <div className="leather fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-xl px-4 py-3 text-sm font-semibold text-white">{toast}</div>
      )}

      {cancelFor && (
        <CancelDialog
          order={cancelFor}
          onClose={() => setCancelFor(null)}
          onConfirm={(reason) => {
            const o = cancelFor;
            setCancelFor(null);
            move(o, "CANCELLED", reason);
          }}
        />
      )}
    </StaffShell>
  );
}

function OrderCard({ o, busy, onNext, onCancel }: { o: StaffOrder; busy: boolean; onNext: (to: string) => void; onCancel: () => void }) {
  const age = minutesSince(o.createdAt);
  const late = age >= 15 && ["PLACED", "ACCEPTED", "PREPARING"].includes(o.status);
  const next = NEXT[o.status];
  return (
    <article className={`leather mb-2 rounded-xl p-3 ${late ? "outline-2 outline-red-500" : ""}`}>
      <div className="flex items-center gap-3">
        <SeatChip seat={o.seat} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate font-bold">{o.screenName}</p>
          <p className="text-xs text-ink-400">
            #{o.number} · {age < 1 ? "just now" : `${age} min ago`} {late && <b className="exit-text">· LATE</b>}
          </p>
        </div>
      </div>

      <div className="mt-2 flex flex-wrap gap-1.5">
        <SeatCheck verified={o.seatVerified} />
        {o.deliveryPreference === "INTERVAL" ? (
          <span className="rounded bg-led-500/15 px-1.5 py-0.5 text-xs font-bold text-led-300">⏰ At interval {timeLabel(o.intervalAt)}</span>
        ) : (
          <span className="rounded bg-brand-500/15 px-1.5 py-0.5 text-xs font-bold text-brand-400">⚡ ASAP</span>
        )}
      </div>

      <ul className="mt-2 space-y-0.5 text-sm">
        {o.lines.map((l) => (
          <li key={l.id}>
            <b>{l.quantity}×</b> {l.name}
          </li>
        ))}
      </ul>
      {o.instructions && <p className="mt-2 rounded-md bg-amber-400/10 px-2 py-1 text-xs text-amber-100">📝 {o.instructions}</p>}
      <p className="mt-2 text-xs text-ink-400">
        {money(o.totalPaise)} · {PAYMENT_LABEL[o.paymentMode]}
        {o.agentName && ` · 🏃 ${o.agentName}`}
      </p>

      {(next || ["PLACED", "ACCEPTED", "PREPARING", "READY"].includes(o.status)) && (
        <div className="mt-3 flex gap-2">
          {next && (
            <button disabled={busy} onClick={() => onNext(next.to)} className={`h-10 flex-1 rounded-lg text-sm font-bold text-white disabled:opacity-50 ${next.cls}`}>
              {next.label}
            </button>
          )}
          <button disabled={busy} onClick={onCancel} className="h-10 rounded-lg px-3 text-sm font-semibold text-red-400 hover:bg-red-500/10 disabled:opacity-50">
            Cancel
          </button>
        </div>
      )}
    </article>
  );
}

const REASONS = ["Item not available", "Customer not at seat", "Duplicate order", "Show ended"];

function CancelDialog({ order, onClose, onConfirm }: { order: StaffOrder; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState(REASONS[0]);
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onClick={onClose}>
      <div className="panel w-full max-w-sm rounded-2xl p-5" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-lg font-extrabold">
          Cancel #{order.number} · Seat {order.seat}?
        </h2>
        <p className="text-sm text-ink-400">The customer will see this reason.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {REASONS.map((r) => (
            <button key={r} onClick={() => setReason(r)} className={`rounded-full border px-3 py-1 text-sm ${reason === r ? "border-red-500 bg-red-500/15 text-red-200" : "border-white/15 text-zinc-300"}`}>
              {r}
            </button>
          ))}
        </div>
        <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={255} className="dark-input mt-3" />
        <div className="mt-4 flex gap-2">
          <button onClick={onClose} className="h-11 flex-1 rounded-xl border border-white/15 font-semibold">
            Keep
          </button>
          <button onClick={() => onConfirm(reason)} className="h-11 flex-1 rounded-xl bg-red-600 font-bold text-white">
            Cancel order
          </button>
        </div>
      </div>
    </div>
  );
}
