import { P0, Poly, padd, pscale } from './poly';
import { DEFAULT_X, KINDS, KIND_VALUE, Kind, Sign, dims } from './tiles';

export interface Tile {
  id: string;
  kind: Kind;
  sign: Sign;
  x: number;
  y: number;
  rot: 0 | 1;
}
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface TileSpec {
  kind: Kind;
  sign: Sign;
  n: number;
}

let counter = 0;
const salt = Math.random().toString(36).slice(2, 6);
export const newId = () => `t${salt}${(++counter).toString(36)}`;

export const X0 = DEFAULT_X;
const EPS = 1e-6;

export function rectOf(t: Tile, X = X0): Rect {
  const d = dims(t.kind, t.rot, X);
  return { x: t.x, y: t.y, w: d.w, h: d.h };
}
export const overlap = (a: Rect, b: Rect) =>
  a.x < b.x + b.w - EPS && b.x < a.x + a.w - EPS && a.y < b.y + b.h - EPS && b.y < a.y + a.h - EPS;
export const inside = (a: Rect, area: Rect) =>
  a.x >= area.x - EPS && a.y >= area.y - EPS && a.x + a.w <= area.x + area.w + EPS && a.y + a.h <= area.y + area.h + EPS;
const snap = (v: number) => Math.round(v * 2) / 2;
export const center = (r: Rect) => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });

/** Find a free top-left spot for a w×h tile. 'near' = closest to `want`, 'flow' = reading order. */
export function findSpot(
  w: number,
  h: number,
  area: Rect,
  obstacles: Rect[],
  want?: { x: number; y: number },
  mode: 'near' | 'flow' = 'near',
): { x: number; y: number } | null {
  const free = (x: number, y: number) => {
    const r = { x, y, w, h };
    return inside(r, area) && !obstacles.some((o) => overlap(r, o));
  };
  const maxX = area.x + area.w - w;
  const maxY = area.y + area.h - h;
  if (mode === 'flow' || !want) {
    for (let y = area.y; y <= maxY + EPS; y += 0.5) for (let x = area.x; x <= maxX + EPS; x += 0.5) if (free(x, y)) return { x, y };
    return null;
  }
  const wx = Math.min(Math.max(snap(want.x), area.x), maxX);
  const wy = Math.min(Math.max(snap(want.y), area.y), maxY);
  if (free(wx, wy)) return { x: wx, y: wy };
  const cands: [number, number, number][] = [];
  for (let y = area.y; y <= maxY + EPS; y += 0.5)
    for (let x = area.x; x <= maxX + EPS; x += 0.5) cands.push([(x - wx) ** 2 + (y - wy) ** 2 * 1.3, x, y]);
  cands.sort((a, b) => a[0] - b[0]);
  for (const [, x, y] of cands) if (free(x, y)) return { x, y };
  return null;
}

export function tilesValue(tiles: readonly Tile[]): Poly {
  return tiles.reduce<Poly>((s, t) => padd(s, pscale(KIND_VALUE[t.kind], t.sign)), P0);
}

export type Counts = Partial<Record<Kind, { pos: number; neg: number }>>;
export function countTiles(tiles: readonly Tile[]): Counts {
  const c: Counts = {};
  for (const t of tiles) {
    const e = (c[t.kind] ??= { pos: 0, neg: 0 });
    if (t.sign > 0) e.pos++;
    else e.neg++;
  }
  return c;
}

export function isSimplified(tiles: readonly Tile[]): boolean {
  return Object.values(countTiles(tiles)).every((e) => !(e!.pos && e!.neg));
}

export function zeroPairCount(tiles: readonly Tile[]): number {
  return Object.values(countTiles(tiles)).reduce((s, e) => s + Math.min(e!.pos, e!.neg), 0);
}

/** Place tiles; returns new array and the created tiles. */
export function placeTiles(
  tiles: readonly Tile[],
  specs: { kind: Kind; sign: Sign; rot?: 0 | 1 }[],
  area: Rect,
  opts: { at?: { x: number; y: number }; mode?: 'near' | 'flow' } = {},
): { tiles: Tile[]; created: Tile[] } {
  const out = [...tiles];
  const created: Tile[] = [];
  for (const s of specs) {
    let rot: 0 | 1 = s.rot ?? 0;
    let d = dims(s.kind, rot, X0);
    if (d.w > area.w && d.h <= area.w) {
      rot = rot ? 0 : 1;
      d = dims(s.kind, rot, X0);
    }
    const obstacles = out.map((t) => rectOf(t));
    let spot = findSpot(d.w, d.h, area, obstacles, opts.at, opts.mode ?? (opts.at ? 'near' : 'flow'));
    if (!spot) spot = { x: area.x + Math.random() * Math.max(0, area.w - d.w), y: area.y + Math.random() * Math.max(0, area.h - d.h) };
    const t: Tile = { id: newId(), kind: s.kind, sign: s.sign, x: spot.x, y: spot.y, rot };
    out.push(t);
    created.push(t);
  }
  return { tiles: out, created };
}

export function expandSpecs(specs: readonly TileSpec[]): { kind: Kind; sign: Sign }[] {
  const out: { kind: Kind; sign: Sign }[] = [];
  for (const s of specs) for (let i = 0; i < s.n; i++) out.push({ kind: s.kind, sign: s.sign });
  return out;
}

/** Tidy layout: one band per kind, positives then negatives. Falls back to free search. */
export function layoutFlow(tiles: readonly Tile[], area: Rect, X = X0): Tile[] {
  const sorted = [...tiles].sort(
    (a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.sign - a.sign || a.y - b.y || a.x - b.x,
  );
  const out: Tile[] = [];
  let y = area.y;
  let i = 0;
  let overflow = false;
  while (i < sorted.length) {
    const kind = sorted[i].kind;
    let x = area.x;
    let rowH = 0;
    while (i < sorted.length && sorted[i].kind === kind) {
      const t = sorted[i];
      const rot: 0 | 1 = 0;
      const d = dims(t.kind, rot, X);
      if (x + d.w > area.x + area.w + EPS && x > area.x) {
        x = area.x;
        y += rowH + 0.5;
        rowH = 0;
      }
      if (y + d.h > area.y + area.h + EPS) overflow = true;
      out.push({ ...t, x, y, rot });
      x += d.w + 0.5;
      rowH = Math.max(rowH, d.h);
      i++;
    }
    y += rowH + 0.75;
  }
  if (!overflow) return out;
  // fallback: free search in reading order
  const placed: Tile[] = [];
  for (const t of sorted) {
    const d = dims(t.kind, t.rot, X);
    const s = findSpot(d.w, d.h, area, placed.map((p) => rectOf(p, X)), undefined, 'flow') ?? { x: t.x, y: t.y };
    placed.push({ ...t, ...s });
  }
  return placed;
}

/** Move a group by (dx, dy); tiles that would collide are nudged to the nearest free spot. */
export function moveTiles(tiles: readonly Tile[], ids: readonly string[], dx: number, dy: number, area: Rect): Tile[] {
  const set = new Set(ids);
  const fixed = tiles.filter((t) => !set.has(t.id));
  const obstacles = fixed.map((t) => rectOf(t));
  const moved: Tile[] = [];
  for (const t of tiles.filter((t) => set.has(t.id))) {
    const r = rectOf(t);
    const want = { x: snap(t.x + dx), y: snap(t.y + dy) };
    const s = findSpot(r.w, r.h, area, obstacles, want, 'near') ?? { x: t.x, y: t.y };
    const nt = { ...t, ...s };
    obstacles.push(rectOf(nt));
    moved.push(nt);
  }
  return [...fixed, ...moved];
}

export function removeTiles(tiles: readonly Tile[], ids: readonly string[]): Tile[] {
  const set = new Set(ids);
  return tiles.filter((t) => !set.has(t.id));
}

export function flipTiles(tiles: readonly Tile[], ids: readonly string[]): Tile[] {
  const set = new Set(ids);
  return tiles.map((t) => (set.has(t.id) ? { ...t, sign: (t.sign * -1) as Sign } : t));
}

export const canPair = (a: Tile, b: Tile) => a.kind === b.kind && a.sign !== b.sign;

/** Remove every matching pair; returns removed ids in pair order. */
export function clearZeroPairs(tiles: readonly Tile[]): { tiles: Tile[]; pairs: [string, string][] } {
  const pairs: [string, string][] = [];
  const byKind = new Map<Kind, { pos: Tile[]; neg: Tile[] }>();
  for (const t of tiles) {
    const e = byKind.get(t.kind) ?? { pos: [], neg: [] };
    (t.sign > 0 ? e.pos : e.neg).push(t);
    byKind.set(t.kind, e);
  }
  for (const e of byKind.values()) for (let i = 0; i < Math.min(e.pos.length, e.neg.length); i++) pairs.push([e.pos[i].id, e.neg[i].id]);
  const gone = new Set(pairs.flat());
  return { tiles: tiles.filter((t) => !gone.has(t.id)), pairs };
}

/** The tile of kind/sign nearest to point p. */
export function nearest(tiles: readonly Tile[], pred: (t: Tile) => boolean, p: { x: number; y: number }): Tile | undefined {
  let best: Tile | undefined;
  let bd = Infinity;
  for (const t of tiles) {
    if (!pred(t)) continue;
    const c = center(rectOf(t));
    const d = (c.x - p.x) ** 2 + (c.y - p.y) ** 2;
    if (d < bd) {
      bd = d;
      best = t;
    }
  }
  return best;
}
