"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { getMenuContext } from "@/lib/orders";
import { api, getSavedOrders, saveOrder, type SavedOrder } from "@/lib/client";
import { CATEGORY_EMOJI, money, timeLabel } from "@/lib/format";

type Menu = ReturnType<typeof getMenuContext>;
type Item = Menu["items"][number];
const MAX_QTY = 10;

export default function OrderApp() {
  const params = useSearchParams();
  const router = useRouter();
  const screenId = params.get("s") ?? "";
  const seatParam = params.get("seat") ?? "";

  const [menu, setMenu] = useState<Menu | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const error = !screenId || !seatParam ? "Please scan the QR code printed on your seat to start ordering." : fetchError;
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [recent, setRecent] = useState<SavedOrder | null>(null);

  useEffect(() => {
    if (!screenId || !seatParam) return;
    api<Menu>(`/api/menu?s=${encodeURIComponent(screenId)}&seat=${encodeURIComponent(seatParam)}`)
      .then((m) => {
        setMenu(m);
        // restore an unfinished cart for this seat + show the last order on this phone
        try {
          const saved = sessionStorage.getItem(`seatSnacks.cart.${screenId}.${seatParam}`);
          if (saved) setCart(JSON.parse(saved));
        } catch {}
        setRecent(getSavedOrders().find((o) => o.screenId === screenId) ?? null);
      })
      .catch((e: Error) => setFetchError(e.message));
  }, [screenId, seatParam]);

  useEffect(() => {
    if (!menu) return;
    try {
      sessionStorage.setItem(`seatSnacks.cart.${screenId}.${seatParam}`, JSON.stringify(cart));
    } catch {}
  }, [cart, menu, screenId, seatParam]);

  const categories = useMemo(() => {
    const set = new Set((menu?.items ?? []).map((i) => i.category));
    return ["All", ...set];
  }, [menu]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (menu?.items ?? []).filter(
      (i) =>
        (category === "All" || i.category === category) &&
        (!vegOnly || i.isVeg) &&
        (!q || i.name.toLowerCase().includes(q) || i.description?.toLowerCase().includes(q)),
    );
  }, [menu, category, query, vegOnly]);

  const lines = useMemo(() => {
    const byId = new Map((menu?.items ?? []).map((i) => [i.id, i]));
    return Object.entries(cart)
      .filter(([id, q]) => q > 0 && byId.has(id))
      .map(([id, qty]) => ({ item: byId.get(id)!, qty }));
  }, [cart, menu]);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.qty * l.item.pricePaise, 0);

  const add = (id: string) => setCart((c) => ({ ...c, [id]: Math.min((c[id] ?? 0) + 1, MAX_QTY) }));
  const remove = (id: string) =>
    setCart((c) => {
      const n = { ...c };
      if ((n[id] ?? 0) <= 1) delete n[id];
      else n[id] -= 1;
      return n;
    });

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="text-6xl">🎬</div>
        <h1 className="text-xl font-bold">Oops!</h1>
        <p className="text-ink-400">{error}</p>
        <Link href="/" className="mt-2 rounded-xl border border-ink-700 px-5 py-2.5 font-semibold">
          Go home
        </Link>
      </main>
    );
  }

  if (!menu) return <MenuSkeleton />;

  return (
    <main className="mx-auto min-h-dvh max-w-md pb-28">
      {/* Hero */}
      <header className="bg-gradient-to-b from-[#2b1a0e] to-ink-950 px-4 pb-4 pt-[max(1.25rem,env(safe-area-inset-top))]">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs text-ink-400">
              {menu.theater.name} · {menu.screen.name}
            </p>
            <h1 className="mt-0.5 truncate text-xl font-extrabold">{menu.show?.movieName ?? "No show right now"}</h1>
            {menu.show?.intervalAt && (
              <p className="mt-1 text-xs text-ink-400">Interval around {timeLabel(menu.show.intervalAt)}</p>
            )}
          </div>
          <div className="flex shrink-0 flex-col items-center rounded-xl bg-brand-500 px-3 py-1.5 text-white shadow-lg shadow-brand-500/20">
            <span className="text-[10px] tracking-[0.2em] opacity-90">SEAT</span>
            <span className="text-2xl font-black leading-none">{menu.seat}</span>
          </div>
        </div>
        <p className="mt-3 text-sm text-zinc-300">Order from your seat — we&apos;ll bring it to you 🍿</p>
      </header>

      {recent && (
        <Link
          href={`/track/${recent.id}?k=${recent.k}`}
          className="mx-4 mb-2 flex items-center justify-between rounded-xl border border-brand-500/40 bg-brand-500/10 px-4 py-3 text-sm"
        >
          <span>
            Track order <b>#{recent.number}</b>
          </span>
          <span className="font-semibold text-brand-400">View ›</span>
        </Link>
      )}

      {!menu.orderingOpen && (
        <div className="mx-4 mb-2 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">{menu.closedMessage}</div>
      )}

      {/* Search + filters (sticky) */}
      <div className="sticky top-0 z-10 space-y-2 bg-ink-950/95 px-4 pb-2 pt-2 backdrop-blur">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search popcorn, coffee…"
            className="h-10 min-w-0 flex-1 rounded-xl border border-ink-700 bg-ink-800 px-3 text-sm outline-none placeholder:text-ink-400 focus:border-brand-500"
          />
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={`flex h-10 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold ${
              vegOnly ? "border-green-600 bg-green-600/15 text-green-400" : "border-ink-700 text-zinc-300"
            }`}
            aria-pressed={vegOnly}
          >
            <VegDot veg /> Veg
          </button>
        </div>
        <nav className="no-scrollbar flex gap-2 overflow-x-auto">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full border px-3.5 py-1.5 text-sm ${
                c === category ? "border-brand-500 bg-brand-500 font-semibold text-white" : "border-ink-700 bg-ink-800 text-zinc-200"
              }`}
            >
              {c === "All" ? "All" : `${CATEGORY_EMOJI[c] ?? "🍽️"} ${c}`}
            </button>
          ))}
        </nav>
      </div>

      {/* Items */}
      <section className="px-4">
        {visible.length === 0 && <p className="py-10 text-center text-sm text-ink-400">Nothing matches that.</p>}
        {visible.map((item) => (
          <MenuRow
            key={item.id}
            item={item}
            qty={cart[item.id] ?? 0}
            disabled={!menu.orderingOpen}
            onAdd={() => add(item.id)}
            onRemove={() => remove(item.id)}
          />
        ))}
      </section>

      {/* Cart bar */}
      {count > 0 && !sheetOpen && (
        <button
          onClick={() => setSheetOpen(true)}
          className="fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-[calc(28rem-1.5rem)] items-center justify-between rounded-2xl bg-green-600 px-4 py-3 text-left text-white shadow-2xl shadow-black/50"
        >
          <span>
            <span className="block text-xs opacity-90">
              {count} item{count > 1 ? "s" : ""} · Seat {menu.seat}
            </span>
            <span className="text-lg font-extrabold">{money(total)}</span>
          </span>
          <span className="font-bold">View cart ›</span>
        </button>
      )}

      {sheetOpen && (
        <CheckoutSheet
          menu={menu}
          lines={lines}
          total={total}
          onAdd={add}
          onRemove={remove}
          onClose={() => setSheetOpen(false)}
          onPlaced={(res, phoneSeat) => {
            saveOrder({ id: res.orderId, k: res.accessKey, number: res.number, seat: phoneSeat, screenId, at: Date.now() });
            setCart({});
            try {
              sessionStorage.removeItem(`seatSnacks.cart.${screenId}.${seatParam}`);
            } catch {}
            router.push(`/track/${res.orderId}?k=${res.accessKey}`);
          }}
        />
      )}
    </main>
  );
}

function MenuRow({ item, qty, disabled, onAdd, onRemove }: { item: Item; qty: number; disabled: boolean; onAdd: () => void; onRemove: () => void }) {
  return (
    <article className="flex gap-4 border-b border-dashed border-ink-700 py-4">
      <div className="min-w-0 flex-1">
        <VegDot veg={item.isVeg} />
        <h3 className="mt-1 font-bold leading-snug">{item.name}</h3>
        <p className="mt-0.5 font-medium">{money(item.pricePaise)}</p>
        {item.description && <p className="mt-1.5 line-clamp-2 text-xs text-ink-400">{item.description}</p>}
        {item.prepMins ? <p className="mt-1.5 text-xs text-ink-400">⏱ ~{item.prepMins} min</p> : null}
      </div>
      <div className="relative w-28 shrink-0 pb-4">
        {item.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.imageUrl} alt={item.name} className="h-24 w-28 rounded-xl object-cover" loading="lazy" />
        ) : (
          <div className="flex h-24 w-28 items-center justify-center rounded-xl bg-ink-800 text-5xl">{CATEGORY_EMOJI[item.category] ?? "🍽️"}</div>
        )}
        <div className="absolute inset-x-2 bottom-0">
          {qty === 0 ? (
            <button
              disabled={disabled}
              onClick={onAdd}
              className="h-9 w-full rounded-lg border border-zinc-200 bg-white text-sm font-extrabold text-green-700 shadow-lg shadow-black/40 disabled:text-zinc-400"
            >
              ADD
            </button>
          ) : (
            <Stepper qty={qty} onAdd={onAdd} onRemove={onRemove} max={qty >= MAX_QTY} />
          )}
        </div>
      </div>
    </article>
  );
}

function Stepper({ qty, onAdd, onRemove, max, small }: { qty: number; onAdd: () => void; onRemove: () => void; max?: boolean; small?: boolean }) {
  return (
    <div
      className={`flex items-center justify-between rounded-lg border border-zinc-200 bg-white font-extrabold text-green-700 shadow-lg shadow-black/40 ${
        small ? "h-8 w-24" : "h-9 w-full"
      }`}
    >
      <button onClick={onRemove} className="h-full w-8 text-lg" aria-label="Remove one">
        −
      </button>
      <span>{qty}</span>
      <button onClick={onAdd} disabled={max} className="h-full w-8 text-lg disabled:text-zinc-300" aria-label="Add one">
        +
      </button>
    </div>
  );
}

function VegDot({ veg }: { veg: boolean }) {
  return (
    <span
      title={veg ? "Veg" : "Non-veg"}
      className={`inline-flex h-3.5 w-3.5 items-center justify-center rounded-[3px] border-2 ${veg ? "border-green-600" : "border-red-600"}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${veg ? "bg-green-600" : "bg-red-600"}`} />
    </span>
  );
}

type PlaceResult = { orderId: string; number: number; accessKey: string };

function CheckoutSheet({
  menu,
  lines,
  total,
  onAdd,
  onRemove,
  onClose,
  onPlaced,
}: {
  menu: Menu;
  lines: { item: Item; qty: number }[];
  total: number;
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onClose: () => void;
  onPlaced: (r: PlaceResult, seat: string) => void;
}) {
  const [name, setName] = useState(() => readCustomer().name ?? "");
  const [phone, setPhone] = useState(() => readCustomer().phone ?? "");
  const [pref, setPref] = useState<"ASAP" | "INTERVAL">("ASAP");
  const [pay, setPay] = useState<"UPI_AT_SEAT" | "CASH_AT_SEAT">("UPI_AT_SEAT");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (lines.length === 0) onClose();
  }, [lines.length, onClose]);

  const phoneOk = /^(\+?91[\s-]?)?[6-9]\d{4}[\s-]?\d{5}$/.test(phone.trim());

  async function submit() {
    setErr(null);
    if (!phoneOk) return setErr("Enter a valid 10-digit mobile number.");
    setBusy(true);
    try {
      const res = await api<PlaceResult>("/api/orders", {
        method: "POST",
        json: {
          screenId: menu.screen.id,
          seat: menu.seat,
          customerName: name,
          customerPhone: phone,
          deliveryPreference: pref,
          paymentMode: pay,
          instructions: notes || undefined,
          lines: lines.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })),
        },
      });
      try {
        localStorage.setItem("seatSnacks.customer", JSON.stringify({ name, phone }));
      } catch {}
      onPlaced(res, menu.seat);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-30 flex flex-col justify-end bg-black/60" onClick={onClose}>
      <div
        className="sheet-up mx-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-ink-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-ink-700" />
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-extrabold">Your order</h2>
          <span className="rounded-full border border-ink-700 px-3 py-1 text-xs">
            Seat {menu.seat} · {menu.screen.name}
          </span>
        </div>

        <ul className="mt-3 divide-y divide-ink-700/60">
          {lines.map(({ item, qty }) => (
            <li key={item.id} className="flex items-center gap-3 py-2.5">
              <VegDot veg={item.isVeg} />
              <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
              <Stepper small qty={qty} onAdd={() => onAdd(item.id)} onRemove={() => onRemove(item.id)} max={qty >= MAX_QTY} />
              <span className="w-16 text-right text-sm">{money(item.pricePaise * qty)}</span>
            </li>
          ))}
        </ul>

        <div className="mt-4 space-y-3 rounded-2xl bg-ink-800 p-4">
          <Field label="Mobile number *">
            <input
              inputMode="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98765 43210"
              className="input"
            />
          </Field>
          <Field label="Your name">
            <input autoComplete="given-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" className="input" />
          </Field>

          <Field label="When should we bring it?">
            <Segmented
              value={pref}
              onChange={setPref}
              options={[
                { value: "ASAP", label: "⚡ Right now" },
                ...(menu.show?.intervalAt ? [{ value: "INTERVAL" as const, label: `⏰ Interval (${timeLabel(menu.show.intervalAt)})` }] : []),
              ]}
            />
          </Field>

          <Field label="Pay at your seat">
            <Segmented
              value={pay}
              onChange={setPay}
              options={[
                { value: "UPI_AT_SEAT", label: "📱 UPI" },
                { value: "CASH_AT_SEAT", label: "💵 Cash" },
              ]}
            />
          </Field>

          <Field label="Instructions">
            <input value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={255} placeholder="Less salt, no ice…" className="input" />
          </Field>
        </div>

        {err && <p className="mt-3 rounded-xl bg-red-500/10 px-4 py-3 text-sm text-red-300">{err}</p>}

        <button
          disabled={busy || !menu.orderingOpen}
          onClick={submit}
          className="mt-4 flex h-14 w-full items-center justify-between rounded-2xl bg-brand-500 px-5 text-lg font-extrabold text-white active:bg-brand-600 disabled:opacity-60"
        >
          <span>{busy ? "Placing order…" : "Place order"}</span>
          <span>{money(total)}</span>
        </button>
        <p className="mt-2 text-center text-xs text-ink-400">You&apos;ll get a 4-digit OTP. Show it to our staff when they reach your seat.</p>
      </div>
    </div>
  );
}

function readCustomer(): { name?: string; phone?: string } {
  try {
    return JSON.parse(localStorage.getItem("seatSnacks.customer") ?? "{}");
  } catch {
    return {};
  }
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink-400">{label}</span>
      {children}
    </label>
  );
}

function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div className="flex gap-2">
      {options.map((o) => (
        <button
          type="button"
          key={o.value}
          onClick={() => onChange(o.value)}
          className={`h-11 flex-1 rounded-xl border text-sm font-semibold ${
            o.value === value ? "border-brand-500 bg-brand-500/15 text-brand-400" : "border-ink-700 text-zinc-300"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function MenuSkeleton() {
  return (
    <main className="mx-auto max-w-md animate-pulse p-4">
      <div className="h-20 rounded-2xl bg-ink-800" />
      <div className="mt-4 flex gap-2">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-8 w-20 rounded-full bg-ink-800" />
        ))}
      </div>
      {[1, 2, 3, 4, 5].map((i) => (
        <div key={i} className="mt-4 flex gap-4">
          <div className="flex-1 space-y-2">
            <div className="h-4 w-2/3 rounded bg-ink-800" />
            <div className="h-4 w-1/4 rounded bg-ink-800" />
          </div>
          <div className="h-24 w-28 rounded-xl bg-ink-800" />
        </div>
      ))}
    </main>
  );
}
