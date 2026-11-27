"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import type { getMenuContext } from "@/lib/orders";
import { api, getSavedOrders, loadSeatTokens, rememberSeatToken, saveOrder, type SavedOrder } from "@/lib/client";
import { CATEGORY_EMOJI, money, timeLabel } from "@/lib/format";
import SeatPicker from "./SeatPicker";
import { SeatChip, ScreenBanner } from "@/components/ui/Hall";

type Menu = ReturnType<typeof getMenuContext>;
type Item = Menu["items"][number];
type Flyer = { id: number; x: number; y: number; dx: number; dy: number; emoji: string };
const MAX_QTY = 10;
const normSeat = (s: string) => s.replace(/\s+/g, "").toUpperCase();

export default function OrderApp() {
  const params = useSearchParams();
  const router = useRouter();
  const screenId = params.get("s") ?? "";
  const seatParam = normSeat(params.get("seat") ?? "");
  const tokenParam = params.get("t") ?? "";

  const [menu, setMenu] = useState<Menu | null>(null);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const error = !screenId ? "Please scan the QR code printed on your seat to start ordering." : fetchError;
  const [seat, setSeat] = useState<string | null>(seatParam || null);
  const [picking, setPicking] = useState(!seatParam);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [recent, setRecent] = useState<SavedOrder | null>(null);
  const [flyers, setFlyers] = useState<Flyer[]>([]);
  /** signed QR tokens this phone has scanned, keyed `screen:seat` */
  const [seatTokens, setSeatTokens] = useState<Record<string, string>>({});
  const cartRef = useRef<HTMLButtonElement>(null);
  const flyerSeq = useRef(0);
  const cartKey = `seatSnacks.cart.${screenId}`;

  // The menu doesn't depend on the seat, so load it once per screen.
  const initialSeat = useRef(seatParam);
  const initialToken = useRef(tokenParam);
  useEffect(() => {
    if (!screenId) return;
    api<Menu>(`/api/menu?s=${encodeURIComponent(screenId)}&seat=${encodeURIComponent(initialSeat.current)}`)
      .then((m) => {
        setMenu(m);
        try {
          const saved = sessionStorage.getItem(`seatSnacks.cart.${screenId}`);
          if (saved) setCart(JSON.parse(saved));
        } catch {}
        setRecent(getSavedOrders().find((o) => o.screenId === screenId) ?? null);
        if (initialSeat.current && initialToken.current) rememberSeatToken(screenId, initialSeat.current, initialToken.current);
        setSeatTokens(loadSeatTokens());
      })
      .catch((e: Error) => setFetchError(e.message));
  }, [screenId]);

  useEffect(() => {
    if (!menu) return;
    try {
      sessionStorage.setItem(cartKey, JSON.stringify(cart));
    } catch {}
  }, [cart, menu, cartKey]);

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

  const add = useCallback((id: string) => setCart((c) => ({ ...c, [id]: Math.min((c[id] ?? 0) + 1, MAX_QTY) })), []);
  const remove = useCallback(
    (id: string) =>
      setCart((c) => {
        const n = { ...c };
        if ((n[id] ?? 0) <= 1) delete n[id];
        else n[id] -= 1;
        return n;
      }),
    [],
  );

  /** Add + throw the item's emoji into the cart bar. */
  const addWithFlight = (item: Item, e: React.MouseEvent) => {
    add(item.id);
    const target = cartRef.current?.getBoundingClientRect();
    const tx = target ? target.left + 40 : window.innerWidth / 2;
    const ty = target ? target.top + target.height / 2 : window.innerHeight - 40;
    const f: Flyer = {
      id: ++flyerSeq.current,
      x: e.clientX,
      y: e.clientY,
      dx: tx - e.clientX,
      dy: ty - e.clientY,
      emoji: CATEGORY_EMOJI[item.category] ?? "🍽️",
    };
    setFlyers((l) => [...l, f]);
    setTimeout(() => setFlyers((l) => l.filter((x) => x.id !== f.id)), 800);
  };

  const tokenFor = (s: string | null) => (s ? seatTokens[`${screenId}:${s}`] : undefined);
  const seatToken = tokenFor(seat);

  const pickSeat = (s: string) => {
    setSeat(s);
    setPicking(false);
    const t = tokenFor(s);
    router.replace(`/order?s=${encodeURIComponent(screenId)}&seat=${encodeURIComponent(s)}${t ? `&t=${t}` : ""}`, { scroll: false });
  };

  if (error) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-3 p-6 text-center">
        <div className="float-y text-7xl">🎬</div>
        <h1 className="text-2xl font-black">Oops!</h1>
        <p className="text-ink-400">{error}</p>
        <Link href="/" className="mt-2 rounded-xl border border-ink-700 px-5 py-2.5 font-semibold">
          Go home
        </Link>
      </main>
    );
  }

  if (!menu) return <MenuSkeleton />;

  if (picking || !seat) {
    return (
      <SeatPicker
        theaterName={menu.theater.name}
        screenName={menu.screen.name}
        movieName={menu.show?.movieName ?? null}
        totalSeats={menu.screen.totalSeats}
        initialSeat={seat}
        onConfirm={pickSeat}
        onCancel={seat ? () => setPicking(false) : undefined}
      />
    );
  }

  return (
    <main className="fade-in mx-auto min-h-dvh max-w-md pb-32">
      {/* the cinema screen, with your seat beside it */}
      <header className="px-4 pt-[max(5.6rem,calc(env(safe-area-inset-top)+4.6rem))]">
        <ScreenBanner
          eyebrow={`${menu.theater.name} · ${menu.screen.name}`}
          title={menu.show?.movieName ?? "No show right now"}
          subtitle={menu.show?.intervalAt ? `Now showing · interval around ${timeLabel(menu.show.intervalAt)}` : menu.show ? "Now showing" : undefined}
          aside={
            <button onClick={() => setPicking(true)} className="seat-badge flex flex-col items-center gap-1" aria-label="Change seat">
              <SeatChip seat={seat} label={seatToken ? "Seat ✓" : "Seat"} />
              <span className="text-[10px] font-semibold text-zinc-500 underline decoration-dotted">change</span>
            </button>
          }
        />
      </header>

      {recent && (
        <Link
          href={`/track/${recent.id}?k=${recent.k}`}
          className="panel fade-up mx-4 mb-3 flex items-center justify-between rounded-2xl px-4 py-3 text-sm"
        >
          <span className="flex items-center gap-2.5">
            <span className="led-dot" /> Track order <b>#{recent.number}</b>
          </span>
          <span className="font-semibold text-brand-400">View ›</span>
        </Link>
      )}

      {!menu.orderingOpen && (
        <div className="panel mx-4 mb-2 rounded-xl px-4 py-3 text-sm"><b className="exit-text mr-1.5 text-xs tracking-widest">CLOSED</b><span className="text-zinc-300">{menu.closedMessage}</span></div>
      )}

      {/* Search + filters (sticky) */}
      <div className="sticky top-0 z-10 space-y-2 border-b border-white/[0.06] bg-ink-950/90 px-4 pb-2 pt-2 backdrop-blur-xl">
        <div className="flex gap-2">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="🔍  Search popcorn, coffee…"
            className="dark-input min-w-0 flex-1 text-sm placeholder:text-ink-400"
          />
          <button
            onClick={() => setVegOnly((v) => !v)}
            className={`flex h-11 items-center gap-1.5 rounded-xl border px-3 text-sm font-semibold transition ${
              vegOnly ? "border-green-600 bg-green-600/15 text-green-400 shadow-[0_0_16px_rgb(22_163_74/0.3)]" : "border-ink-700 text-zinc-300"
            }`}
            aria-pressed={vegOnly}
          >
            <VegDot veg /> Veg
          </button>
        </div>
        <nav className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {categories.map((c) => (
            <button
              key={c}
              onClick={() => setCategory(c)}
              className={`shrink-0 rounded-full border px-4 py-1.5 text-sm transition-all duration-300 ${
                c === category
                  ? "border-white bg-white font-bold text-black shadow-lg shadow-white/10"
                  : "border-white/10 bg-white/[0.04] text-zinc-300 hover:text-white"
              }`}
            >
              {c === "All" ? "All" : `${CATEGORY_EMOJI[c] ?? "🍽️"} ${c}`}
            </button>
          ))}
        </nav>
      </div>

      {/* Items */}
      <section key={`${category}-${vegOnly}`} className="space-y-3 px-4 pt-2">
        {visible.length === 0 && <p className="py-10 text-center text-sm text-ink-400">Nothing matches that.</p>}
        {visible.map((item, i) => (
          <MenuRow
            key={item.id}
            index={i}
            item={item}
            qty={cart[item.id] ?? 0}
            disabled={!menu.orderingOpen}
            onAdd={(e) => addWithFlight(item, e)}
            onRemove={() => remove(item.id)}
          />
        ))}
      </section>

      {/* Cart bar */}
      {count > 0 && !sheetOpen && (
        <button
          ref={cartRef}
          onClick={() => setSheetOpen(true)}
          className="cart-bar fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-20 mx-auto flex max-w-[calc(28rem-1.5rem)] items-center justify-between overflow-hidden rounded-2xl bg-brand-500 px-4 py-3.5 text-left text-white shadow-2xl shadow-brand-500/30"
        >
          <span className="flex items-center gap-3">
            <span key={count} className="bump flex h-10 w-10 items-center justify-center rounded-xl bg-black/25 text-lg font-black">
              {count}
            </span>
            <span>
              <span className="block text-xs opacity-90">
                item{count > 1 ? "s" : ""} · Seat {seat}
              </span>
              <span className="text-lg font-extrabold">{money(total)}</span>
            </span>
          </span>
          <span className="font-bold">View cart ›</span>
        </button>
      )}

      {flyers.map((f) => (
        <span
          key={f.id}
          className="flyer"
          style={{ left: f.x, top: f.y, ["--dx" as string]: `${f.dx}px`, ["--dy" as string]: `${f.dy}px` }}
        >
          {f.emoji}
        </span>
      ))}

      {sheetOpen && (
        <CheckoutSheet
          menu={menu}
          seat={seat}
          seatToken={seatToken}
          lines={lines}
          total={total}
          onAdd={add}
          onRemove={remove}
          onClose={() => setSheetOpen(false)}
          onPlaced={(res, phoneSeat) => {
            saveOrder({ id: res.orderId, k: res.accessKey, number: res.number, seat: phoneSeat, screenId, at: Date.now() });
            setCart({});
            try {
              sessionStorage.removeItem(cartKey);
            } catch {}
            router.push(`/track/${res.orderId}?k=${res.accessKey}`);
          }}
        />
      )}
    </main>
  );
}

function MenuRow({
  item,
  index,
  qty,
  disabled,
  onAdd,
  onRemove,
}: {
  item: Item;
  index: number;
  qty: number;
  disabled: boolean;
  onAdd: (e: React.MouseEvent) => void;
  onRemove: () => void;
}) {
  return (
    <article
      className={`menu-card panel flex gap-4 rounded-2xl p-3 transition-colors ${qty > 0 ? "!border-gold-400/45" : ""}`}
      style={{ animationDelay: `${Math.min(index, 10) * 55}ms` }}
    >
      <div className="min-w-0 flex-1 py-1">
        <VegDot veg={item.isVeg} />
        <h3 className="mt-1 text-[15px] font-bold leading-snug">{item.name}</h3>
        <p className="mt-0.5 font-extrabold text-white">{money(item.pricePaise)}</p>
        {item.description && <p className="mt-1.5 line-clamp-2 text-xs text-ink-400">{item.description}</p>}
        {item.prepMins ? <p className="mt-1.5 text-xs text-ink-400">⏱ ~{item.prepMins} min</p> : null}
      </div>
      <div className="relative w-28 shrink-0 pb-4">
        <div className="h-24 w-28 overflow-hidden rounded-xl">
          {item.imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.imageUrl} alt={item.name} className="img-zoom h-full w-full object-cover" loading="lazy" />
          ) : (
            <div className="img-zoom leather flex h-full w-full items-center justify-center text-5xl">
              {CATEGORY_EMOJI[item.category] ?? "🍽️"}
            </div>
          )}
        </div>
        <div className="absolute inset-x-2 bottom-0">
          {qty === 0 ? (
            <button
              disabled={disabled}
              onClick={onAdd}
              className="h-9 w-full rounded-xl bg-white text-sm font-extrabold text-black shadow-lg shadow-black/50 transition hover:bg-zinc-200 active:scale-90 disabled:text-zinc-400"
            >
              {disabled ? "CLOSED" : "ADD +"}
            </button>
          ) : (
            <div key={qty} className="pop">
              <Stepper qty={qty} onAdd={onAdd} onRemove={onRemove} max={qty >= MAX_QTY} />
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function Stepper({
  qty,
  onAdd,
  onRemove,
  max,
  small,
}: {
  qty: number;
  onAdd: (e: React.MouseEvent) => void;
  onRemove: () => void;
  max?: boolean;
  small?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-between rounded-xl bg-brand-500 font-extrabold text-white shadow-lg shadow-black/50 ${
        small ? "h-8 w-24" : "h-9 w-full"
      }`}
    >
      <button onClick={onRemove} className="h-full w-8 text-lg" aria-label="Remove one">
        −
      </button>
      <span>{qty}</span>
      <button onClick={onAdd} disabled={max} className="h-full w-8 text-lg disabled:text-white/40" aria-label="Add one">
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

type PlaceResult = { orderId: string; number: number; accessKey: string; seatVerified: boolean };

function CheckoutSheet({
  menu,
  seat,
  seatToken,
  lines,
  total,
  onAdd,
  onRemove,
  onClose,
  onPlaced,
}: {
  menu: Menu;
  seat: string;
  seatToken?: string;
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
          seat,
          seatToken,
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
      onPlaced(res, seat);
    } catch (e) {
      setErr((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="fade-in fixed inset-0 z-30 flex flex-col justify-end bg-black/70 backdrop-blur-sm" onClick={onClose}>
      <div
        className="sheet-up mx-auto max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[1.75rem] border-t border-white/10 bg-ink-900 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="led-line mx-auto mb-4 w-24 opacity-70" />
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-black">Your order</h2>
            <p className="text-xs text-ink-400">{menu.screen.name}</p>
          </div>
          <SeatChip seat={seat} size="sm" />
        </div>

        <ul className="mt-3 divide-y divide-ink-700/60">
          {lines.map(({ item, qty }, i) => (
            <li key={item.id} className="fade-up flex items-center gap-3 py-2.5" style={{ animationDelay: `${i * 50}ms` }}>
              <VegDot veg={item.isVeg} />
              <span className="min-w-0 flex-1 truncate text-sm">{item.name}</span>
              <Stepper small qty={qty} onAdd={() => onAdd(item.id)} onRemove={() => onRemove(item.id)} max={qty >= MAX_QTY} />
              <span className="w-16 text-right text-sm">{money(item.pricePaise * qty)}</span>
            </li>
          ))}
        </ul>

        <div className="panel mt-4 space-y-3 rounded-2xl p-4">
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

        {err && <p className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">{err}</p>}

        <button
          disabled={busy || !menu.orderingOpen}
          onClick={submit}
          className="relative mt-4 flex h-14 w-full items-center justify-between overflow-hidden rounded-2xl bg-brand-500 px-5 text-lg font-extrabold text-white shadow-lg shadow-brand-500/30 transition hover:bg-brand-600 active:scale-[0.98] disabled:opacity-60"
        >
          <span>{busy ? "Placing order…" : "Place order"}</span>
          <span>{money(total)}</span>
        </button>
        {!seatToken && (
          <p className="mt-3 rounded-xl border border-amber-400/25 bg-amber-400/10 px-3 py-2.5 text-xs leading-relaxed text-amber-100">
            You picked seat <b>{seat}</b> by hand, so you can have <b>one order at a time, up to ₹1,500</b>. Scan the QR code on your seat to
            remove these limits. Orders sent to someone else&apos;s seat are reported by our staff and block the number.
          </p>
        )}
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
          className={`h-11 flex-1 rounded-xl border text-sm font-semibold transition-all ${
            o.value === value ? "border-white bg-white text-black" : "border-white/10 text-zinc-300 hover:text-white"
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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-5 p-6 text-center">
      <div className="screen-panel h-24 w-64 animate-pulse" />
      <div className="led-line w-48" />
      <p className="text-xs uppercase tracking-[0.4em] text-white/45">House lights coming up…</p>
    </main>
  );
}
