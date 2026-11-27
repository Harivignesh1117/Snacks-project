import type { ReactNode } from "react";

/**
 * Shared District-style building blocks used across every page.
 * (File name kept from the earlier hall theme so imports stay stable.)
 */

/** Page header card: small grey eyebrow, big bold title, optional right-side element. */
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
    <div className={`hero-tint fade-up flex items-center gap-3 rounded-[20px] border border-black/[0.06] px-4 py-4 ${className}`}>
      <div className="min-w-0 flex-1">
        {eyebrow && <p className="truncate text-xs font-medium text-ink-400">{eyebrow}</p>}
        <h1 className="mt-0.5 text-[22px] font-bold leading-tight tracking-tight text-text">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-ink-400">{subtitle}</p>}
      </div>
      {aside}
    </div>
  );
}

/** Seat number badge. `gold` = highlighted (filled purple). */
export function SeatChip({ seat, size = "md", label = "Seat", gold = false }: { seat: string; size?: "sm" | "md" | "lg"; label?: string; gold?: boolean }) {
  const text = size === "lg" ? "text-2xl" : size === "md" ? "text-xl" : "text-base";
  const pad = size === "lg" ? "px-4 py-2 min-w-20" : size === "md" ? "px-3 py-1.5 min-w-16" : "px-2.5 py-1 min-w-14";
  return (
    <span
      className={`inline-flex shrink-0 flex-col items-center rounded-xl ${pad} ${
        gold ? "bg-brand-500 text-white" : "border border-brand-500/20 bg-brand-50 text-brand-500"
      }`}
    >
      <span className={`text-[9px] font-semibold uppercase tracking-[0.18em] ${gold ? "text-white/75" : "text-ink-400"}`}>{label}</span>
      <span className={`${text} font-bold leading-none`}>{seat}</span>
    </span>
  );
}

/** Section title, District style ("All movies"). */
export function LedHeading({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <h2 className={`text-[17px] font-semibold text-text ${className}`}>{children}</h2>;
}

/** Underline tabs with optional counts. */
export function Tabs<T extends string>({
  value,
  onChange,
  items,
  className = "",
}: {
  value: T;
  onChange: (v: T) => void;
  items: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}) {
  return (
    <div role="tablist" className={`tabs ${className}`}>
      {items.map((it) => (
        <button key={it.value} role="tab" aria-selected={it.value === value} data-on={it.value === value} onClick={() => onChange(it.value)}>
          {it.label}
          {it.count !== undefined && <span className="tab-count">{it.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Did the customer scan the seat's signed QR, or type the seat in by hand? */
export function SeatCheck({ verified }: { verified: boolean }) {
  return verified ? (
    <span className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-1.5 py-0.5 text-[11px] font-semibold text-brand-500">✓ QR seat</span>
  ) : (
    <span
      className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700"
      title="Seat picked by hand — check the customer has the OTP before handing over"
    >
      ⚠ Seat typed in
    </span>
  );
}

/** Top app bar with the wordmark, like District's header. */
export function AppBar({ right }: { right?: ReactNode }) {
  return (
    <div className="flex items-center justify-between py-3">
      <span className="flex items-center gap-2 text-[19px] font-extrabold tracking-tight text-text">
        <span className="flex h-8 w-8 items-center justify-center rounded-[10px] bg-brand-500 text-base">🍿</span>
        seat<span className="-ml-2 text-brand-500">snacks</span>
      </span>
      {right}
    </div>
  );
}
