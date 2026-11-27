"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import type { CustomerOrder } from "@/lib/orders";
import { api, useLiveEvents } from "@/lib/client";
import { money, PAYMENT_LABEL, STATUS_LABEL, timeLabel } from "@/lib/format";
import { AppBar, LedHeading, ScreenBanner, SeatChip } from "@/components/ui/Hall";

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
        <p className="exit-text text-sm font-black tracking-[0.3em]">ORDER NOT FOUND</p>
        <p className="text-ink-400">{error}</p>
        <Link href="/" className="rounded-xl border border-black/10 px-5 py-2.5 font-semibold">
          Go home
        </Link>
      </main>
    );
  }
  if (!order) return <main className="mx-auto min-h-dvh max-w-md px-4 pt-24"><div className="h-28 animate-pulse rounded-[20px] bg-ink-800" /></main>;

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
    <main className="mx-auto min-h-dvh max-w-md px-4 pb-10 pt-[max(0.25rem,env(safe-area-inset-top))]">
      <AppBar />
      <div className="mb-2 flex items-center justify-between text-xs text-ink-400">
        <span>
          Order #{order.number} · {order.theaterName}
        </span>
        {!final && (
          <span className="flex items-center gap-1.5">
            <span className={`led-dot ${live ? "" : "led-dot-off"}`} /> {live ? "Live" : "Updating"}
          </span>
        )}
      </div>

      <div key={flash} className={flash ? "flash-in rounded-md" : ""}>
        <ScreenBanner
          eyebrow={`${cancelled ? "❌" : STEPS[Math.max(currentIdx, 0)].icon}  ${order.screenName}`}
          title={cancelled ? "Order cancelled" : STATUS_LABEL[order.status]}
          subtitle={sub}
          aside={<SeatChip seat={order.seat} gold={!cancelled} />}
        />
      </div>

      {order.otp && (
        <section className="fade-up rounded-[20px] border border-brand-500/15 bg-brand-50 p-5 text-center">
          <p className="text-[11px] font-bold uppercase tracking-[0.3em] text-ink-400">Delivery OTP</p>
          <p className="gold-text my-1 pl-[0.4em] font-mono text-5xl font-black tracking-[0.4em]">{order.otp}</p>
          <p className="text-xs text-ink-400">Share only with the staff member at your seat</p>
        </section>
      )}

      {!cancelled && (
        <ol className="panel mt-4 rounded-2xl p-4">
          {STEPS.map((s, i) => {
            const state = delivered || i < currentIdx ? "done" : i === currentIdx ? "current" : "todo";
            return (
              <li key={s.status} className="relative flex items-center gap-3 py-2">
                {i < STEPS.length - 1 && (
                  <span className={`absolute left-[17px] top-11 h-4 w-0.5 ${state === "done" ? "bg-led-500 shadow-[0_0_6px_#3d8bff]" : "bg-ink-700"}`} />
                )}
                <span
                  className={`flex h-9 w-9 items-center justify-center rounded-full text-lg ${
                    state === "done" ? "bg-brand-50 text-base font-bold text-brand-500" : state === "current" ? "ping-led bg-brand-500 text-white" : "bg-ink-800 opacity-50 grayscale"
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

      <section className="panel mt-4 rounded-2xl p-4">
        <LedHeading className="mb-2">Items</LedHeading>
        {order.lines.map((l, i) => (
          <div key={i} className="flex justify-between py-1 text-sm">
            <span>
              {l.quantity} × {l.name}
            </span>
            <span>{money(l.totalPaise)}</span>
          </div>
        ))}
        <div className="mt-2 flex justify-between border-t border-black/10 pt-2">
          <span className="text-sm text-ink-400">
            {PAYMENT_LABEL[order.paymentMode]} · {order.paymentStatus === "PAID" ? "Paid ✅" : "Pay on delivery"}
          </span>
          <b>{money(order.totalPaise)}</b>
        </div>
      </section>

      {error && <p className="mt-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</p>}

      <div className="mt-5 space-y-3">
        {order.status === "PLACED" && (
          <button disabled={busy} onClick={cancel} className="h-12 w-full rounded-2xl border border-red-200 font-semibold text-red-700 transition hover:bg-red-50 disabled:opacity-50">
            Cancel order
          </button>
        )}
        <Link
          href={`/order?s=${order.screenId}&seat=${order.seat}`}
          className={`flex h-12 w-full items-center justify-center rounded-2xl font-bold ${
            final ? "bg-brand-500 text-white" : "border border-black/10 text-ink-400 hover:bg-black/[0.04]"
          }`}
        >
          {final ? "Order something else" : "+ Add more items (new order)"}
        </Link>
      </div>
    </main>
  );
}
