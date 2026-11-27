import type { ReactNode } from "react";

/**
 * Shared pieces of the "real hall" look used across every page:
 * the white cinema screen, wood wainscot, LED strip lines and blue seat LEDs.
 */

/** Fixed page background: black ceiling with downlights and the stepped white LED strip from the hall walls. */
export function HallBackdrop() {
  return (
    <div className="hall-backdrop" aria-hidden>
      <svg viewBox="0 0 1000 90" preserveAspectRatio="none">
        <defs>
          <filter id="ledGlow" x="-5%" y="-200%" width="110%" height="500%">
            <feGaussianBlur stdDeviation="3" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        <polyline
          points="0,70 330,70 380,30 1000,30"
          fill="none"
          stroke="#fff8ec"
          strokeWidth="1.6"
          vectorEffect="non-scaling-stroke"
          filter="url(#ledGlow)"
        />
      </svg>
    </div>
  );
}

/** The cinema screen with wood panelling under it — the header of a page. */
export function ScreenBanner({
  eyebrow,
  title,
  subtitle,
  aside,
  className = "",
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  aside?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`fade-up ${className}`}>
      <div className="screen-panel flex items-center gap-3 px-4 py-4">
        <div className="min-w-0 flex-1">
          {eyebrow && <p className="truncate text-[10px] font-bold uppercase tracking-[0.28em] text-zinc-500">{eyebrow}</p>}
          <h1 className="mt-0.5 text-2xl font-black leading-tight tracking-tight text-zinc-900">{title}</h1>
          {subtitle && <p className="mt-1 text-[13px] text-zinc-600">{subtitle}</p>}
        </div>
        {aside}
      </div>
      <div className="wood mx-1 h-3 rounded-b-md" />
      <div className="floor-glow mx-8 h-6" />
    </div>
  );
}

/** Black-leather chip with the seat number lit in blue, like the badge on each recliner. */
export function SeatChip({ seat, size = "md", label = "Seat", gold = false }: { seat: string; size?: "sm" | "md" | "lg"; label?: string; gold?: boolean }) {
  const text = size === "lg" ? "text-3xl" : size === "md" ? "text-2xl" : "text-lg";
  const pad = size === "lg" ? "px-4 py-2 min-w-20" : size === "md" ? "px-3 py-1.5 min-w-16" : "px-2.5 py-1 min-w-14";
  return (
    <span className={`leather inline-flex shrink-0 flex-col items-center rounded-xl ${pad}`}>
      <span className="text-[8px] font-bold uppercase tracking-[0.3em] text-white/45">{label}</span>
      <span className={`${text} font-black leading-none ${gold ? "gold-text" : "led-text"}`}>{seat}</span>
    </span>
  );
}

/** Small section title with the LED strip running beside it. */
export function LedHeading({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`flex items-center gap-3 ${className}`}>
      <span className="shrink-0 text-[11px] font-bold uppercase tracking-[0.25em] text-white/55">{children}</span>
      <span className="led-line flex-1 opacity-40" />
    </div>
  );
}


/** Did the customer scan the seat's signed QR, or type the seat in by hand? */
export function SeatCheck({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded bg-led-500/15 px-1.5 py-0.5 text-[11px] font-bold text-led-300">✓ QR seat</span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded bg-amber-400/15 px-1.5 py-0.5 text-[11px] font-bold text-amber-200" title="Seat picked by hand — check the customer has the OTP before handing over">
      ⚠ Seat typed in
    </span>
  );
}
