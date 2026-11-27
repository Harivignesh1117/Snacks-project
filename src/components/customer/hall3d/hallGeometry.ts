import type { Layout, Tier } from "../seatLayout";

/**
 * Real-world measurements (metres) of a modern recliner hall, built from the seat layout.
 * Screen on the front wall at z = 0, rows straight and stepped up towards the back (+z).
 * Row A is the front row.
 */
export type Seat3D = { id: string; row: number; letter: string; num: number; tier: Tier; x: number; y: number; z: number; aisleSide: -1 | 0 | 1 };

export type Hall3D = {
  seats: Seat3D[];
  byId: Map<string, Seat3D>;
  rows: number;
  W: number;
  D: number;
  H: number;
  halfW: number;
  frontZ: number;
  backZ: number;
  lastY: number;
  ceilY: number;
  /** x centres of every walkway (side aisles + gaps between blocks) */
  aisleX: number[];
  screen: { w: number; h: number; bottom: number; cy: number };
  floorAt: (z: number) => number;
};

export function buildHall3D(layout: Layout): Hall3D {
  const rec = layout.recliner;
  const W = rec ? 1.0 : 0.8;
  const D = rec ? 1.6 : 1.3;
  const H = rec ? 0.36 : 0.3;
  const aisle = 1.3;
  const frontZ = 6.2;

  const split = layout.rows[0].blocks.map((b) => b.length);
  const S = layout.perRow * W + (split.length - 1) * aisle;
  const halfW = S / 2 + 1.7;

  // x of each seat across a row, and of the walkways
  const xs: { x: number; side: -1 | 0 | 1 }[] = [];
  const aisleX = [-(S / 2 + 0.85), S / 2 + 0.85];
  let x = -S / 2;
  split.forEach((len, b) => {
    if (b > 0) {
      aisleX.push(x + aisle / 2);
      x += aisle;
    }
    for (let i = 0; i < len; i++) {
      xs.push({ x: x + W / 2, side: i === 0 ? -1 : i === len - 1 ? 1 : 0 });
      x += W;
    }
  });

  const seats: Seat3D[] = [];
  layout.rows.forEach((row, r) => {
    let i = 0;
    for (const block of row.blocks) {
      for (const num of block) {
        const p = xs[i++];
        seats.push({ id: `${row.letter}${num}`, row: r, letter: row.letter, num, tier: row.tier, x: p.x, y: r * H, z: frontZ + r * D, aisleSide: p.side });
      }
    }
  });

  const rows = layout.rows.length;
  const lastY = (rows - 1) * H;
  const backZ = frontZ + (rows - 1) * D + D / 2 + 2.4;
  const screenW = Math.min(2 * halfW - 3.4, 16);
  const screenH = screenW / 2.2;
  const bottom = 1.7;
  const ceilY = Math.max(bottom + screenH + 1.6, lastY + 3.8);

  return {
    seats,
    byId: new Map(seats.map((s) => [s.id, s])),
    rows,
    W,
    D,
    H,
    halfW,
    frontZ,
    backZ,
    lastY,
    ceilY,
    aisleX,
    screen: { w: screenW, h: screenH, bottom, cy: bottom + screenH / 2 },
    floorAt: (z) => {
      const r = Math.floor((z - frontZ + D / 2) / D);
      return r < 0 ? 0 : Math.min(r, rows - 1) * H;
    },
  };
}
