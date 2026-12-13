import { WS, makeEq, makeMat, solvedValue, stockCount, wsValue, EqWS } from '../engine/commands';
import { builderFromEdges, emptyBuilder, frameValid, isComplete } from '../engine/frame';
import { tilesValue, type TileSpec } from '../engine/mat';
import { P } from '../engine/parse';
import { coef, peq } from '../engine/poly';
import { rnum } from '../engine/rational';
import { Kind, Sign } from '../engine/tiles';
import type { Validator } from '../engine/validators';
import { L, L10n, Level, Phase, Puzzle, PuzzleType, Tool, TrayItem } from './types';

export type TS = { kind: Kind; sign: Sign };

const KIND_TOK: Record<string, Kind> = { '': 'unit', x: 'x', x2: 'x2', t: 'ten', h: 'hundred', hx: 'halfX', hu: 'halfUnit', q: 'quarter' };

/** Token list: "4 -3 2x -x x2 1t -1h" → tiles. */
export function T(spec: string): TS[] {
  const out: TS[] = [];
  for (const tok of spec.trim().split(/\s+/).filter(Boolean)) {
    const m = /^(-?)(\d*)(x2|x|t|h|hx|hu|q|)$/.exec(tok);
    if (!m) throw new Error('bad token ' + tok);
    const sign: Sign = m[1] ? -1 : 1;
    const kind = KIND_TOK[m[3]];
    const n = m[2] ? Number(m[2]) : 1;
    for (let i = 0; i < n; i++) out.push({ kind, sign });
  }
  return out;
}

/** Simplified tiles for an integer-coefficient polynomial. */
export function fromP(expr: string): TS[] {
  const p = P(expr);
  const out: TS[] = [];
  const kinds: Kind[] = ['unit', 'x', 'x2'];
  [2, 1, 0].forEach((d) => {
    const c = rnum(coef(p, d));
    for (let i = 0; i < Math.abs(c); i++) out.push({ kind: kinds[d], sign: c < 0 ? -1 : 1 });
  });
  return out;
}

export function specs(tiles: TS[]): TileSpec[] {
  const m = new Map<string, TileSpec>();
  for (const t of tiles) {
    const k = t.kind + t.sign;
    const e = m.get(k) ?? { kind: t.kind, sign: t.sign, n: 0 };
    e.n++;
    m.set(k, e);
  }
  return [...m.values()];
}

// ---------- trays ----------
export const TR = {
  pos1: [{ kind: 'unit', sign: 1 }] as TrayItem[],
  unit: [
    { kind: 'unit', sign: 1 },
    { kind: 'unit', sign: -1 },
  ] as TrayItem[],
  ten: [
    { kind: 'hundred', sign: 1 },
    { kind: 'ten', sign: 1 },
    { kind: 'unit', sign: 1 },
    { kind: 'hundred', sign: -1 },
    { kind: 'ten', sign: -1 },
    { kind: 'unit', sign: -1 },
  ] as TrayItem[],
  x: [
    { kind: 'x', sign: 1 },
    { kind: 'unit', sign: 1 },
    { kind: 'x', sign: -1 },
    { kind: 'unit', sign: -1 },
  ] as TrayItem[],
  alg: [
    { kind: 'x2', sign: 1 },
    { kind: 'x', sign: 1 },
    { kind: 'unit', sign: 1 },
    { kind: 'x2', sign: -1 },
    { kind: 'x', sign: -1 },
    { kind: 'unit', sign: -1 },
  ] as TrayItem[],
  none: [] as TrayItem[],
};

// ---------- workspace factories ----------
export const mat = (tiles: TS[] | string, w = 14, h = 7) => () => makeMat(typeof tiles === 'string' ? T(tiles) : tiles, w, h);
export const zoned = (zs: (TS[] | string)[], w = 20, h = 7) => () =>
  makeMat([], w, h, zs.map((z) => (typeof z === 'string' ? T(z) : z)));
export const eqws = (Ls: TS[] | string, Rs: TS[] | string, w = 26, h = 8) => () =>
  makeEq(typeof Ls === 'string' ? fromP(Ls) : Ls, typeof Rs === 'string' ? fromP(Rs) : Rs, w, h);

const edge = (tiles: TS[]) => tiles.map((t) => ({ kind: t.kind, sign: t.sign }));
export const frameMul = (left: TS[], top: TS[]) => (): WS => ({ t: 'frame', mode: 'multiply', b: builderFromEdges(edge(left), edge(top)), stock: [] });
export const frameDiv = (left: TS[], interior: TS[]) => (): WS => ({ t: 'frame', mode: 'divide', b: builderFromEdges(edge(left), null), stock: specs(interior) });
export const frameFactor = (interior: TS[]) => (): WS => ({ t: 'frame', mode: 'factor', b: emptyBuilder(), stock: specs(interior) });
export const frameArrange = (interior: TS[]) => (): WS => ({ t: 'frame', mode: 'arrange', b: emptyBuilder(), stock: specs(interior) });

/** Integer or polynomial as edge tiles: "x+2" → [x, 1, 1]; "-3" → [−1,−1,−1]. */
export const edgeOf = (expr: string) => fromP(expr);

// ---------- step conditions ----------
export const val = (p: string, zone?: number) => (ws: WS) => peq(wsValue(ws, zone), P(p));
export const count = (n: number) => (ws: WS) => ws.t === 'mat' && ws.tiles.length === n;
export const countKind = (kind: Kind, sign: Sign, n: number) => (ws: WS) =>
  ws.t === 'mat' && ws.tiles.filter((t) => t.kind === kind && t.sign === sign).length === n;
export const noZones = (ws: WS) => ws.t === 'mat' && !ws.zones;
export const frameValidC = (ws: WS) => ws.t === 'frame' && frameValid(ws.b);
export const frameFull = (ws: WS) => ws.t === 'frame' && isComplete(ws.b);
/** A divide / factor rectangle is finished: every tile used, no gaps, signs agree (so its sides are measured). */
export const rectDone = (ws: WS) => ws.t === 'frame' && stockCount(ws.stock) === 0 && frameValid(ws.b);
export const stockEmpty = (ws: WS) => ws.t === 'frame' && stockCount(ws.stock) === 0;
export const eqSolved = (v: number) => (ws: WS) => ws.t === 'eq' && rnum(solvedValue(ws) ?? { n: 999, d: 1 }) === v;
export const eqSide = (side: 'L' | 'R', p: string) => (ws: WS) => {
  if (ws.t !== 'eq') return false;
  const e = ws as EqWS;
  return !e.arr && peq(tilesValue(side === 'L' ? e.L : e.R), P(p));
};
/** Units laid out as an exact grid of rows × cols (for "rows" pictures). */
export const gridMat = (rows: number, cols: number, sign: Sign = 1, w = 14, h = 7) => (): WS => {
  const ws = makeMat([], w, h);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) ws.tiles.push({ id: `g${r}_${c}_${Math.random().toString(36).slice(2, 6)}`, kind: 'unit', sign, x: 1 + c * 1.5, y: 1 + r * 1.5, rot: 0 });
  return ws;
};
export const and = (...fs: ((ws: WS) => boolean)[]) => (ws: WS) => fs.every((f) => f(ws));

// ---------- puzzle builder ----------
interface Base {
  goal?: string;
  text: L10n;
  ws: () => WS;
  extent?: { w: number; h: number };
  tray?: TrayItem[];
  tools?: Tool[];
  readout?: Level;
  validators?: Validator[];
}
export type PzOpts = Partial<Omit<Puzzle, 'id' | 'phase' | 'type'>>;

export function pz(id: string, phase: Phase, type: PuzzleType, base: Base & PzOpts): Puzzle {
  return {
    extent: { w: 14, h: 7 },
    tray: TR.unit,
    tools: ['remove'],
    readout: phase === 'discover' ? 'L0' : phase === 'try' ? 'L0' : 'L1',
    validators: [],
    ...base,
    id,
    phase,
    type,
  } as Puzzle;
}

export const num = (n: number) => String(n);
export const tex = (s: string) => s.replace(/−/g, '-');
export { L };
