"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import type { CustomerOrder } from "@/lib/orders";
import { api, useLiveEvents } from "@/lib/client";
import { money, PAYMENT_LABEL, STATUS_LABEL, timeLabel } from "@/lib/format";

const STEPS = [
  { status: "PLACED", label: "Order placed", icon: "📝" },
  { status: "ACCEPTED", label: "Accepted by kitchen", icon: "👍" },
  { status: "PREPARING", label: "Preparing", icon: "👨‍🍳" },
  { status: "READY", label: "Packed & ready", icon: "📦" },
  { status: "OUT_FOR_DELIVERY", label: "On the way to your seat", icon: "🏃" },
  { status: "DELIVERED", label: "Delivered", icon: "🍿" },
] as const;

export default function TrackApp() {
  const { id } = useParams<{ id: string }>();
  const k = useSearchParams().get("k") ?? "";
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [flash, setFlash] = useState(0);

  const load = useCallback(async () => {
    try {
      const o = await api<CustomerOrder>(`/api/orders/${id}?k=${encodeURIComponent(k)}`);
      setOrder((prev) => {
        if (prev && prev.status !== o.status) {
          setFlash((n) => n + 1);
          if ("vibrate" in navigator) navigator.vibrate?.(150);
        }
        return o;
      });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id, k]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial data fetch; state is set after the await
    load();
  }, [load]);

  const final = order?.status === "DELIVERED" || order?.status === "CANCELLED";
  const live = useLiveEvents(order && !final ? `/api/orders/${id}/stream?k=${encodeURIComponent(k)}` : null, () => load(), 15_000);

  async function cancel() {
    setBusy(true);
    try {
      setOrder(await api<CustomerOrder>(`/api/orders/${id}/cancel`, { method: "POST", json: { k } }));
    } catch (e) {
      setError((e as Error).message);
      load();
    } finally {
      setBusy(false);
    }
  }

  if (error && !order) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-6xl">🎟️</div>
        <p className="text-ink-400">{error}</p>
        <Link href="/" className="rounded-xl border border-ink-700 px-5 py-2.5 font-semibold">
          Go home
        </Link>
      </main>
    );
  }
  if (!order) return <main className="mx-auto min-h-dvh max-w-md animate-pulse p-4"><div className="h-40 rounded-2xl bg-ink-800" /></main>;

  const currentIdx = STEPS.findIndex((s) => s.status === order.status);
  const cancelled = order.status === "CANCELLED";
  const delivered = order.status === "DELIVERED";

  const sub = (() => {
    switch (order.status) {
      case "PLACED":
        return "Waiting for the kitchen to accept your order…";
      case "OUT_FOR_DELIVERY":
        return `${order.agentName ?? "Our staff"} is walking to seat ${order.seat}. Keep your OTP ready.`;
      case "DELIVERED":
        return `Delivered at ${timeLabel(order.deliveredAt)}. Enjoy the movie!`;
      case "CANCELLED":
        return order.cancelReason ?? "This order was cancelled.";
      default:
        return order.deliveryPreference === "INTERVAL"
          ? `We'll bring it to your seat at the interval (${timeLabel(order.intervalAt)}).`
          : "We'll bring it to your seat as soon as it's ready.";
    }
  })();

  return (
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
      <div className="flex items-center justify-between text-xs text-ink-400">
        <span>
          Order #{order.number} · {order.theaterName}
        </span>
        {!final && (
          <span className="flex items-center gap-1.5">
            <span className={`h-2 w-2 rounded-full ${live ? "bg-green-500" : "bg-zinc-500"}`} /> {live ? "Live" : "Updating"}
          </span>
        )}
      </div>

      <section key={flash} className={`mt-3 rounded-3xl border border-ink-700 bg-ink-900 p-5 text-center ${flash ? "flash-in" : ""}`}>
        <div className="text-5xl">{cancelled ? "❌" : STEPS[Math.max(currentIdx, 0)].icon}</div>
        <h1 className="mt-2 text-2xl font-extrabold">{cancelled ? "Order cancelled" : STATUS_LABEL[order.status]}</h1>
        <p className="mt-1 text-sm text-ink-400">{sub}</p>
        <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-ink-800 px-4 py-1.5 text-sm">
          🎬 {order.screenName} · <b className="text-brand-400">Seat {order.seat}</b>
        </div>
      </section>

      {order.otp && (
        <section className="mt-4 rounded-3xl bg-gradient-to-br from-brand-500 to-[#ff5e3a] p-5 text-center text-white">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] opacity-90">Delivery OTP</p>
          <p className="my-1 font-mono text-5xl font-black tracking-[0.4em]">{order.otp}</p>
          <p className="text-xs opacity-90">Share only with the staff member at your seat</p>
        </section>
      )}

      {!cancelled && (
        <ol className="mt-4 rounded-3xl border border-ink-700 bg-ink-900 p-4">
          {STEPS.map((s, i) => {
            const state = delivered || i < currentIdx ? "done" : i === currentIdx ? "current" : "todo";
            return (
              <li key={s.status} className="relative flex items-center gap-3 py-2">
                {i < STEPS.length - 1 && (
                  <span className={`absolute left-[17px] top-11 h-4 w-0.5 ${state === "done" ? "bg-green-600" : "bg-ink-700"}`} />
                )}
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-lg ${
                    state === "done" ? "bg-green-600/20" : state === "current" ? "ping-soft bg-brand-500" : "bg-ink-800 opacity-40 grayscale"
                  }`}
                >
                  {state === "done" ? "✓" : s.icon}
                </span>
                <span className={state === "todo" ? "text-ink-400" : state === "current" ? "font-bold" : ""}>{s.label}</span>
              </li>
            );
          })}
        </ol>
      )}

      <section className="mt-4 rounded-3xl border border-ink-700 bg-ink-900 p-4">
        <h2 className="mb-2 font-bold">Items</h2>
        {order.lines.map((l, i) => (
          <div key={i} className="flex justify-between py-1 text-sm">
            <span>
              {l.quantity} × {l.name}
            </span>
            <span>{money(l.totalPaise)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t border-ink-700 pt-2">
          <span className="text-sm text-ink-400">
            {PAYMENT_LABEL[order.paymentMode]} · {order.paymentStatus === "PAID" ? "Paid ✅" : "Pay on delivery"}
          </span>
          <b>{money(order.totalPaise)}</b>
        </div>
      </section>

      {error && <p className="mt-3 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{error}</p>}

      <div className="mt-5 space-y-3">
        {order.status === "PLACED" && (
          <button disabled={busy} onClick={cancel} className="h-12 w-full rounded-2xl border border-ink-700 font-semibold text-zinc-300 disabled:opacity-50">
            Cancel order
          </button>
        )}
        <Link
          href={`/order?s=${order.screenId}&seat=${order.seat}`}
          className={`flex h-12 w-full items-center justify-center rounded-2xl font-bold ${
            final ? "bg-brand-500 text-white" : "border border-ink-700 text-zinc-300"
          }`}
        >
          {final ? "Order something else" : "+ Add more items (new order)"}
        </Link>
      </div>
    </main>
  );
}
