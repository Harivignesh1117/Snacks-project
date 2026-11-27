"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { buildLayout, SEAT_RE, type Row, type Tier } from "./seatLayout";

export type SeatPickerProps = {
  theaterName: string;
  screenName: string;
  movieName: string | null;
  totalSeats: number | null;
  initialSeat: string | null;
  onConfirm: (seat: string) => void;
  onCancel?: () => void;
  /** told about every seat tap, so another view can stay in sync */
  onSelect?: (seat: string) => void;
  /** replaces the step chip in the header (e.g. a view switcher) */
  toolbar?: ReactNode;
};

const MIN_ZOOM = 0.55;
const MAX_ZOOM = 1.8;

/**
 * Seat map in the style people know from cinema booking apps:
 * back rows at the top, the screen drawn at the bottom, numbered seats, sections by seat type.
 */
export default function SeatMap({ theaterName, screenName, movieName, totalSeats, initialSeat, onConfirm, onCancel, onSelect, toolbar }: SeatPickerProps) {
  const layout = useMemo(() => buildLayout(totalSeats, screenName), [totalSeats, screenName]);
  const [selected, setSelected] = useState<string | null>(initialSeat);
  const [typed, setTyped] = useState("");
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const [natural, setNatural] = useState({ w: 0, h: 0 });
  const scroller = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const placed = useRef(false);

  // back rows first, grouped into sections of the same seat type
  const sections = useMemo(() => {
    const out: { tier: Tier; rows: Row[] }[] = [];
    for (const row of [...layout.rows].reverse()) {
      const last = out[out.length - 1];
      if (last && last.tier === row.tier) last.rows.push(row);
      else out.push({ tier: row.tier, rows: [row] });
    }
    return out;
  }, [layout]);

  // measure the map at 100% and work out the zoom that fits the width
  useLayoutEffect(() => {
    const el = inner.current;
    const box = scroller.current;
    if (!el || !box) return;
    const measure = () => {
      const w = el.offsetWidth;
      const h = el.offsetHeight;
      setNatural({ w, h });
      const fitW = box.clientWidth / w;
      const fitH = box.clientHeight / h;
      const f = Math.min(1.25, fitW, Math.max(fitH, 0.8));
      setFit(f);
      // never start so small that seats are hard to tap; scroll sideways instead
      if (!placed.current) setZoom(f >= 0.65 ? f : 0.78);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(box);
    return () => ro.disconnect();
  }, [layout]);

  // keep the chosen seat (or the middle of the hall) centred whenever the scale changes
  const selectedRef = useRef(selected);
  useEffect(() => {
    selectedRef.current = selected;
  });
  useEffect(() => {
    const box = scroller.current;
    if (!box || natural.w === 0) return;
    const id = requestAnimationFrame(() => {
      placed.current = true;
      const seat = selectedRef.current;
      const target = seat ? box.querySelector<HTMLElement>(`[data-seat="${seat}"]`) : null;
      if (target) target.scrollIntoView({ block: "center", inline: "center" });
      else box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2;
    });
    return () => cancelAnimationFrame(id);
  }, [natural.w, zoom]);

  function pick(id: string) {
    setSelected(id);
    onSelect?.(id);
    navigator.vibrate?.(10);
  }

  function applyTyped() {
    const v = typed.replace(/\s+/g, "").toUpperCase();
    if (!SEAT_RE.test(v)) return;
    pick(v);
    setTyped("");
    requestAnimationFrame(() =>
      scroller.current?.querySelector<HTMLElement>(`[data-seat="${v}"]`)?.scrollIntoView({ block: "center", inline: "center", behavior: "smooth" }),
    );
  }

  const zoomBy = (d: number) => setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, +(z + d).toFixed(2))));
  const tier = selected ? layout.tierOf(selected) : null;
  const rowLetter = selected?.match(/^[A-Z]+/)?.[0];
  const seatNum = selected?.match(/\d+$/)?.[0];
  const typedOk = SEAT_RE.test(typed.replace(/\s+/g, "").toUpperCase());
  let rowIndex = 0;

  return (
    <div className="picker fixed inset-0 z-40 flex flex-col text-white">
      {/* header */}
      <header className="relative z-10 border-b border-white/[0.07] bg-[#0e0d13]/95 px-4 pb-3 pt-[max(0.75rem,env(safe-area-inset-top))] backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          {onCancel && (
            <button onClick={onCancel} aria-label="Back to menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/[0.06] text-lg transition hover:bg-white/10">
              ←
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-bold leading-tight">{movieName ?? "Choose your seat"}</h1>
            <p className="truncate text-xs text-white/50">
              {theaterName} · {screenName}
            </p>
          </div>
          {toolbar ?? <span className="shrink-0 rounded-full border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-white/60">Step 1 of 2</span>}
        </div>
      </header>

      {/* instruction + zoom */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-2.5">
        <p className="text-sm text-white/70">
          Tap the seat <b className="text-white">you&apos;re sitting in</b>
        </p>
        <div className="flex shrink-0 items-center overflow-hidden rounded-full border border-white/10 bg-white/[0.04] text-sm">
          <button onClick={() => zoomBy(-0.15)} disabled={zoom <= MIN_ZOOM} aria-label="Zoom out" className="h-8 w-9 transition hover:bg-white/10 disabled:opacity-30">
            −
          </button>
          <button onClick={() => setZoom(Math.max(MIN_ZOOM, fit))} className="h-8 border-x border-white/10 px-2.5 text-[11px] font-semibold text-white/70 transition hover:bg-white/10">
            Fit
          </button>
          <button onClick={() => zoomBy(0.15)} disabled={zoom >= MAX_ZOOM} aria-label="Zoom in" className="h-8 w-9 transition hover:bg-white/10 disabled:opacity-30">
            +
          </button>
        </div>
      </div>

      {/* seat map */}
      <div ref={scroller} className="map-scroll relative flex flex-1 flex-col overflow-auto overscroll-contain">
        <div className="m-auto shrink-0" style={{ width: natural.w * zoom || undefined, height: natural.h * zoom || undefined }}>
          <div ref={inner} className="w-max origin-top-left px-5 pb-8 pt-4" style={{ transform: `scale(${zoom})` }}>
            {sections.map((sec) => (
              <section key={sec.tier.key + sec.rows[0].letter} className="mb-5">
                <div className="seat-row mb-3 flex items-center gap-3" style={{ animationDelay: `${rowIndex * 35}ms` }}>
                  <span className="h-px flex-1 bg-gradient-to-r from-transparent to-white/15" />
                  <span className="text-[11px] font-bold uppercase tracking-[0.22em]" style={{ color: sec.tier.accent }}>
                    {sec.tier.name}
                  </span>
                  <span className="h-px flex-1 bg-gradient-to-l from-transparent to-white/15" />
                </div>
                {sec.rows.map((row) => (
                  <div key={row.letter} className="seat-row mb-2 flex items-center justify-center" style={{ animationDelay: `${rowIndex++ * 35}ms` }}>
                    <RowLabel letter={row.letter} />
                    {row.blocks.map((block, b) => (
                      <div key={b} className={`flex gap-1.5 ${b > 0 ? "ml-7" : ""}`}>
                        {block.map((n) => {
                          const id = `${row.letter}${n}`;
                          return (
                            <button
                              key={id}
                              type="button"
                              data-seat={id}
                              onClick={() => pick(id)}
                              aria-label={`Row ${row.letter}, seat ${n}, ${row.tier.name}`}
                              aria-pressed={selected === id}
                              className={`seat ${layout.recliner ? "seat-wide" : ""} ${selected === id ? "seat-on" : ""}`}
                              style={{ ["--accent" as string]: row.tier.accent }}
                            >
                              {n}
                            </button>
                          );
                        })}
                      </div>
                    ))}
                    <RowLabel letter={row.letter} />
                  </div>
                ))}
              </section>
            ))}

            {/* the screen, at the front of the hall */}
            <div className="screen-block relative mt-8 px-6">
              <div className="screen-glow" />
              <svg viewBox="0 0 400 28" preserveAspectRatio="none" className="relative h-7 w-full" aria-hidden>
                <defs>
                  <linearGradient id="scrStroke" x1="0" x2="1">
                    <stop offset="0" stopColor="#8ab4ff" stopOpacity="0.2" />
                    <stop offset="0.5" stopColor="#e7f0ff" />
                    <stop offset="1" stopColor="#8ab4ff" stopOpacity="0.2" />
                  </linearGradient>
                  <linearGradient id="scrFill" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0" stopColor="#b9d0ff" stopOpacity="0.28" />
                    <stop offset="1" stopColor="#b9d0ff" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path d="M2 24 Q200 0 398 24 L398 28 L2 28 Z" fill="url(#scrFill)" />
                <path d="M2 24 Q200 0 398 24" stroke="url(#scrStroke)" strokeWidth="3" fill="none" strokeLinecap="round" />
              </svg>
              <p className="mt-2 text-center text-[11px] font-semibold uppercase tracking-[0.35em] text-white/45">All eyes this way</p>
            </div>
          </div>
        </div>
      </div>

      {/* legend + confirm bar */}
      <footer className="relative z-10 border-t border-white/[0.07] bg-[#0e0d13]/95 px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-2.5 backdrop-blur">
        <div className="mx-auto max-w-3xl">
          <div className="mb-2.5 flex items-center justify-center gap-4 text-[11px] text-white/55">
            <span className="flex items-center gap-1.5">
              <span className="legend-seat" /> Available
            </span>
            <span className="flex items-center gap-1.5">
              <span className="legend-seat legend-on" /> Your seat
            </span>
            {sections.length > 1 && <span className="text-white/35">· Colour shows seat type</span>}
          </div>

          {selected ? (
            <div key={selected} className="bar-in flex items-center gap-3 rounded-2xl bg-white/[0.05] p-2 pl-3">
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-bold">
                  Row {rowLetter} · Seat {seatNum}
                </p>
                <p className="text-xs" style={{ color: tier?.accent ?? "rgb(255 255 255 / 0.55)" }}>
                  {tier ? `${tier.name} · ` : ""}snacks come to this seat
                </p>
              </div>
              <button
                onClick={() => onConfirm(selected)}
                className="h-12 shrink-0 rounded-xl bg-brand-500 px-6 font-bold text-white shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-95"
              >
                Confirm seat
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2 rounded-2xl bg-white/[0.05] p-2 pl-3">
              <p className="min-w-0 flex-1 text-sm text-white/60">Can&apos;t find it? Type it</p>
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && applyTyped()}
                placeholder="e.g. H12"
                maxLength={5}
                aria-label="Seat number"
                className="h-11 w-24 rounded-xl border border-white/10 bg-black/30 px-3 text-center font-semibold uppercase outline-none placeholder:normal-case placeholder:text-white/30 focus:border-brand-500"
              />
              <button onClick={applyTyped} disabled={!typedOk} className="h-11 rounded-xl bg-white/10 px-4 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-35">
                Go
              </button>
            </div>
          )}
        </div>
      </footer>
    </div>
  );
}

function RowLabel({ letter }: { letter: string }) {
  return <span className="w-8 shrink-0 text-center text-xs font-semibold text-white/40">{letter}</span>;
}
