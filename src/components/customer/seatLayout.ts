/** Seat layout for a screen, derived from its seat count. Row A is the front row (nearest the screen). */

export type TierKey = "classic" | "prime" | "recliner";
export type Tier = { key: TierKey; name: string; accent: string };

export const TIERS: Record<TierKey, Tier> = {
  recliner: { key: "recliner", name: "Recliner", accent: "#f5b942" },
  prime: { key: "prime", name: "Prime", accent: "#f0627d" },
  classic: { key: "classic", name: "Classic", accent: "#7c9cff" },
};

export type Row = { letter: string; tier: Tier; blocks: number[][] };
export type Layout = { rows: Row[]; perRow: number; recliner: boolean; tierOf: (seat: string) => Tier | null };

export const SEAT_RE = /^[A-Z]{1,2}[0-9]{1,3}$/;

export function buildLayout(totalSeats: number | null, screenName: string): Layout {
  const total = Math.max(totalSeats ?? 160, 30);
  const recliner = /recliner/i.test(screenName) || total <= 80;
  const perRow = recliner ? 10 : total > 190 ? 18 : 16;
  const split = recliner ? [5, 5] : perRow === 18 ? [4, 10, 4] : [4, 8, 4];
  const rowCount = Math.min(Math.ceil(total / perRow), 18);

  const rows: Row[] = [];
  for (let r = 0; r < rowCount; r++) {
    const fromBack = rowCount - 1 - r;
    const tier = recliner || fromBack < 2 ? TIERS.recliner : r < 3 ? TIERS.classic : TIERS.prime;
    let n = 1;
    rows.push({ letter: String.fromCharCode(65 + r), tier, blocks: split.map((len) => Array.from({ length: len }, () => n++)) });
  }
  const byLetter = new Map(rows.map((r) => [r.letter, r]));
  return {
    rows,
    perRow,
    recliner,
    tierOf: (seat) => {
      const m = seat.match(/^([A-Z]+)(\d+)$/);
      const row = m ? byLetter.get(m[1]) : undefined;
      return row && Number(m![2]) <= perRow ? row.tier : null;
    },
  };
}
