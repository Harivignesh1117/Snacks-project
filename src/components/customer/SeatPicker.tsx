"use client";

import { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import SeatMap, { type SeatPickerProps } from "./SeatMap";
import { buildLayout, SEAT_RE } from "./seatLayout";
import { buildHall3D } from "./hall3d/hallGeometry";
import type { Mode } from "./hall3d/Hall3D";

const Hall3DView = dynamic(() => import("./hall3d/Hall3D"), {
  ssr: false,
  loading: () => <div className="flex h-full items-center justify-center text-xs uppercase tracking-[0.4em] text-white/40">Opening the hall…</div>,
});

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

type View = "hall" | "map";

export default function SeatPicker(props: SeatPickerProps) {
  const [webgl] = useState(hasWebGL);
  const [view, setView] = useState<View>(webgl ? "hall" : "map");
  const [selected, setSelected] = useState<string | null>(props.initialSeat);
  const [enteredHall, setEnteredHall] = useState(false);

  const toolbar = webgl ? <ViewSwitch view={view} onChange={setView} /> : undefined;

  if (view === "map") {
    return <SeatMap {...props} initialSeat={selected} onSelect={setSelected} toolbar={toolbar} />;
  }
  return (
    <HallPicker
      {...props}
      selected={selected}
      onSelect={setSelected}
      toolbar={toolbar}
      skipIntro={enteredHall}
      onEntered={() => setEnteredHall(true)}
    />
  );
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div className="flex shrink-0 rounded-full border border-white/10 bg-white/[0.05] p-0.5 text-[11px] font-semibold">
      {(
        [
          ["hall", "3D Hall"],
          ["map", "Seat map"],
        ] as const
      ).map(([v, label]) => (
        <button
          key={v}
          onClick={() => onChange(v)}
          className={`rounded-full px-3 py-1.5 transition ${view === v ? "bg-white text-black shadow" : "text-white/65 hover:text-white"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

function HallPicker({
  theaterName,
  screenName,
  movieName,
  totalSeats,
  onConfirm,
  onCancel,
  selected,
  onSelect,
  toolbar,
  skipIntro,
  onEntered,
}: SeatPickerProps & { selected: string | null; skipIntro: boolean; onEntered: () => void }) {
  const layout = useMemo(() => buildLayout(totalSeats, screenName), [totalSeats, screenName]);
  const hall = useMemo(() => buildHall3D(layout), [layout]);
  const [mode, setMode] = useState<Mode>(skipIntro ? "overview" : "intro");
  const [focus, setFocus] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [typed, setTyped] = useState("");

  useEffect(() => {
    if (mode !== "intro" || !ready) return;
    const t = setTimeout(() => setMode("overview"), 2200);
    return () => clearTimeout(t);
  }, [mode, ready]);
  useEffect(() => {
    if (mode === "overview") onEntered();
  }, [mode, onEntered]);

  function pick(id: string) {
    onSelect?.(id);
    setFocus(hall.byId.has(id) ? id : null);
    navigator.vibrate?.(10);
  }
  function confirm() {
    if (!selected) return;
    setMode("leaving");
    setTimeout(() => onConfirm(selected), 1100);
  }
  function applyTyped() {
    const v = typed.replace(/\s+/g, "").toUpperCase();
    if (!SEAT_RE.test(v)) return;
    pick(v);
    setTyped("");
  }

  const tier = selected ? layout.tierOf(selected) : null;
  const inHall = selected ? hall.byId.has(selected) : false;
  const rowLetter = selected?.match(/^[A-Z]+/)?.[0];
  const seatNum = selected?.match(/\d+$/)?.[0];
  const seated = mode === "pov" || mode === "leaving";

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[#060607] text-white" onPointerDown={() => mode === "intro" && ready && setMode("overview")}>
      <header
        className={`absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-black/85 via-black/50 to-transparent px-4 pb-8 pt-[max(0.75rem,env(safe-area-inset-top))] transition-all duration-500 ${seated ? "pointer-events-none -translate-y-full opacity-0" : ""}`}
      >
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          {onCancel && (
            <button onClick={onCancel} aria-label="Back to menu" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-lg backdrop-blur transition hover:bg-white/20">
              ←
            </button>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[17px] font-bold leading-tight drop-shadow">{movieName ?? "Choose your seat"}</h1>
            <p className="truncate text-xs text-white/60">
              {theaterName} · {screenName}
            </p>
          </div>
          {toolbar}
        </div>
      </header>

      <div className="relative flex-1">
        <div className={`absolute inset-0 transition-opacity duration-700 ${ready ? "opacity-100" : "opacity-0"}`}>
          <Hall3DView hall={hall} movieName={movieName} mode={mode} selectedId={selected} focusId={focus} onSelect={pick} onReady={() => setReady(true)} />
        </div>
        {!ready && <div className="absolute inset-0 flex items-center justify-center text-xs uppercase tracking-[0.4em] text-white/40">Opening the hall…</div>}

        {mode === "overview" && !selected && (
          <div className="fade-up pointer-events-none absolute inset-x-0 top-[max(5.2rem,calc(env(safe-area-inset-top)+4.6rem))] flex justify-center" style={{ animationDelay: "1.4s" }}>
            <span className="rounded-full bg-black/60 px-4 py-2 text-xs text-white/90 backdrop-blur">Tap the seat you&apos;re sitting in · drag to look around</span>
          </div>
        )}
        {mode === "overview" && focus && (
          <button onClick={() => setFocus(null)} className="fade-up absolute right-4 top-[max(5.2rem,calc(env(safe-area-inset-top)+4.6rem))] rounded-full bg-black/60 px-3.5 py-2 text-xs font-semibold backdrop-blur transition hover:bg-black/80">
            ⤢ Whole hall
          </button>
        )}
        {mode === "leaving" && <div className="hall-fade pointer-events-none absolute inset-0 bg-black" />}
      </div>

      {/* bottom bar */}
      {(mode === "overview" || mode === "intro") && (
        <footer className="relative z-10 border-t border-white/[0.08] bg-[#0e0d12] px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto max-w-3xl">
            {selected ? (
              <div key={selected} className="bar-in flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <p className="text-[15px] font-bold">
                    Row {rowLetter} · Seat {seatNum}
                  </p>
                  <p className="text-xs" style={{ color: tier?.accent ?? "rgb(255 255 255 / 0.55)" }}>
                    {tier ? `${tier.name} recliner · ` : ""}snacks come to this seat
                  </p>
                </div>
                {inHall && (
                  <button onClick={() => setMode("pov")} className="h-12 shrink-0 rounded-xl border border-white/15 px-3.5 text-sm font-semibold transition hover:bg-white/10">
                    👁 Your view
                  </button>
                )}
                <button onClick={confirm} className="h-12 shrink-0 rounded-xl bg-brand-500 px-5 font-bold shadow-lg shadow-brand-500/25 transition hover:bg-brand-600 active:scale-95">
                  Confirm
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <p className="min-w-0 flex-1 text-sm text-white/60">Can&apos;t find it? Type it</p>
                <input
                  value={typed}
                  onChange={(e) => setTyped(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && applyTyped()}
                  placeholder="e.g. H12"
                  maxLength={5}
                  aria-label="Seat number"
                  className="h-11 w-24 rounded-xl border border-white/10 bg-black/40 px-3 text-center font-semibold uppercase outline-none placeholder:normal-case placeholder:text-white/30 focus:border-brand-500"
                />
                <button
                  onClick={applyTyped}
                  disabled={!SEAT_RE.test(typed.replace(/\s+/g, "").toUpperCase())}
                  className="h-11 rounded-xl bg-white/10 px-4 text-sm font-semibold transition hover:bg-white/15 disabled:opacity-35"
                >
                  Go
                </button>
              </div>
            )}
          </div>
        </footer>
      )}

      {seated && (
        <footer className="bar-in relative z-10 bg-black px-4 pb-[max(0.85rem,env(safe-area-inset-bottom))] pt-3">
          <div className={`mx-auto flex max-w-3xl flex-wrap items-center gap-3 transition-opacity ${mode === "leaving" ? "opacity-0" : ""}`}>
            <div className="min-w-0 basis-full text-center sm:flex-1 sm:basis-auto sm:text-left">
              <p className="text-[10px] uppercase tracking-[0.35em] text-white/50">Your view from</p>
              <p className="text-xl font-bold">
                Row {rowLetter} · Seat {seatNum}
              </p>
            </div>
            <button onClick={() => setMode("overview")} className="h-12 flex-1 rounded-xl border border-white/20 px-4 text-sm font-semibold sm:flex-none">
              Change seat
            </button>
            <button onClick={confirm} className="h-12 flex-[2] rounded-xl bg-brand-500 px-6 font-bold shadow-lg shadow-brand-500/25 sm:flex-none">
              This is my seat
            </button>
          </div>
        </footer>
      )}
    </div>
  );
}
