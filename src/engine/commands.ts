import {
  Builder,
  builderValue,
  emptyBuilder,
  flipAllCells,
  flipCell,
  placeCell,
  moveCell,
  removeCell,
  removeCells,
  setEdge,
  Slot,
  squareInfo,
  measureEdges,
  ck,
} from './frame';
import {
  Rect,
  Tile,
  canPair,
  center,
  clearZeroPairs,
  countTiles,
  flipTiles,
  isSimplified,
  layoutFlow,
  moveTiles,
  placeTiles,
  rectOf,
  removeTiles,
  tilesValue,
} from './mat';
import { P0, Poly, coef, fmtPoly, isConst, isZeroP, padd, peq, pneg, poly, pscale } from './poly';
import { Rat, rat, rneg, rnum } from './rational';
import { KINDS, KIND_VALUE, Kind, Sign, dims } from './tiles';

export type Side = 'L' | 'R';
export interface Pt {
  x: number;
  y: number;
}
export interface Stock {
  kind: Kind;
  sign: Sign;
  n: number;
}
export type FrameMode = 'multiply' | 'divide' | 'factor' | 'arrange';

export interface MatWS {
  t: 'mat';
  tiles: Tile[];
  area: Rect;
  zones: Rect[] | null;
}
export interface FrameWS {
  t: 'frame';
  mode: FrameMode;
  b: Builder;
  stock: Stock[];
}
export interface Arr {
  side: Side;
  b: Builder;
  stock: Stock[];
}
export interface EqWS {
  t: 'eq';
  L: Tile[];
  R: Tile[];
  areaL: Rect;
  areaR: Rect;
  netL: Poly;
  netR: Poly;
  flipPending: Side | null;
  arr: Arr | null;
  otherBranch: string | null;
  /** After Find the side: (x + h)² = k, so two equations to solve. `cur` is the one on the board (0 = neither). */
  cases?: { side: Side; h: number; k: number; cur: 1 | -1 | 0 } | null;
  autoMirror: boolean;
}
export type WS = MatWS | FrameWS | EqWS;

export type Cmd =
  | { type: 'place'; kind: Kind; sign: Sign; at?: Pt; side?: Side; zone?: number; count?: number }
  | { type: 'move'; ids: string[]; dx: number; dy: number }
  | { type: 'remove'; ids: string[] }
  | { type: 'flip'; ids: string[] }
  | { type: 'flipAll' }
  | { type: 'pair'; a: string; b: string }
  | { type: 'addZeroPair'; kind: Kind; count?: number; side?: Side; zone?: number }
  | { type: 'clearZeroPairs'; side?: Side }
  | { type: 'combine' }
  | { type: 'rotate'; id: string }
  | { type: 'trade'; ids: string[]; to: 'break' | 'bundle' }
  | { type: 'cellPlace'; kind: Kind; sign: Sign; r: Slot; c: Slot; from: 'stock' | 'tray' }
  | { type: 'cellRemove'; r: number; c: number }
  | { type: 'cellFlip'; r: number; c: number }
  | { type: 'cellMove'; r: number; c: number; toR: Slot; toC: Slot }
  | { type: 'cellsRemove'; keys: string[] }
  | { type: 'cellsFlip'; keys: string[] }
  | { type: 'edgeSet'; edge: 'left' | 'top'; i: number; sign: Sign | null }
  | { type: 'edgeFlip'; edge: 'left' | 'top'; i: number }
  | { type: 'stockZeroPair'; kind: Kind }
  | { type: 'stockRemove'; kind: Kind; sign: Sign }
  | { type: 'flipSide'; side: Side }
  | { type: 'share'; k: number }
  | { type: 'arrange'; side: Side; on: boolean }
  | { type: 'findSide' }
  | { type: 'showCase'; sign: 1 | -1 }
  | { type: 'autoMirror'; on: boolean };

export interface Note {
  key: string;
  n?: number;
  p?: string;
}
export type Cls = 'silent' | 'neutral' | 'change';
export interface Result {
  ws: WS;
  cls: Cls;
  note?: Note;
}
export type Outcome = Result | { err: string };

// ---------- derived values ----------

export function stockValue(stock: readonly Stock[]): Poly {
  return stock.reduce<Poly>((s, e) => padd(s, pscale(KIND_VALUE[e.kind], e.sign * e.n)), P0);
}
export const stockCount = (stock: readonly Stock[]) => stock.reduce((s, e) => s + e.n, 0);

export function sideTiles(ws: EqWS, side: Side) {
  return side === 'L' ? ws.L : ws.R;
}
export function sideValue(ws: EqWS, side: Side): Poly {
  let v = tilesValue(sideTiles(ws, side));
  if (ws.arr?.side === side) v = padd(v, padd(builderValue(ws.arr.b), stockValue(ws.arr.stock)));
  return v;
}
export function zoneOf(ws: MatWS, t: Tile): number {
  if (!ws.zones) return 0;
  const c = center(rectOf(t));
  const i = ws.zones.findIndex((z) => c.x >= z.x && c.x < z.x + z.w);
  return i < 0 ? 0 : i;
}
export function wsValue(ws: WS, zone?: number): Poly {
  if (ws.t === 'mat') return tilesValue(zone === undefined ? ws.tiles : ws.tiles.filter((t) => zoneOf(ws, t) === zone));
  if (ws.t === 'frame') return builderValue(ws.b);
  return psub0(sideValue(ws, 'L'), sideValue(ws, 'R'));
}
const psub0 = (a: Poly, b: Poly) => padd(a, pneg(b));

export const isPending = (ws: EqWS) => ws.flipPending !== null || !peq(ws.netL, ws.netR);

/** Locked square on an equation side: arrange builder complete, square, nothing left in stock. */
export function lockedSquare(ws: EqWS): { side: Side; h: Rat } | null {
  if (!ws.arr || ws.arr.stock.some((s) => s.n > 0) || sideTiles(ws, ws.arr.side).length) return null;
  const sq = squareInfo(ws.arr.b);
  return sq ? { side: ws.arr.side, h: sq.h } : null;
}

/** §12.4 solved form: one side exactly one +x tile, the other only constants (simplified). */
export function solvedValue(ws: EqWS): Rat | null {
  if (isPending(ws) || ws.arr) return null;
  for (const [a, b] of [
    [ws.L, ws.R],
    [ws.R, ws.L],
  ] as const) {
    if (a.length === 1 && a[0].kind === 'x' && a[0].sign === 1 && b.every((t) => isConst(KIND_VALUE[t.kind])) && isSimplified(b))
      return coef(tilesValue(b), 0);
  }
  return null;
}

// ---------- helpers ----------

/** Lay out x + h on the square's side and the number it equals (positive or negative) on the other. */
function sideCase(ws: EqWS, side: Side, h: number, value: number): EqWS {
  const area = (s: Side) => (s === 'L' ? ws.areaL : ws.areaR);
  const o: Side = side === 'L' ? 'R' : 'L';
  const specs: { kind: Kind; sign: Sign }[] = [{ kind: 'x', sign: 1 }];
  for (let i = 0; i < Math.abs(h); i++) specs.push({ kind: 'unit', sign: h > 0 ? 1 : -1 });
  const units = Array.from({ length: Math.abs(value) }, () => ({ kind: 'unit' as Kind, sign: (value > 0 ? 1 : -1) as Sign }));
  const own = layoutFlow(placeTiles([], specs, area(side), {}).tiles, area(side));
  const oth = layoutFlow(placeTiles([], units, area(o), {}).tiles, area(o));
  return { ...ws, L: side === 'L' ? own : oth, R: side === 'R' ? own : oth };
}

function areaFor(ws: MatWS, zone?: number): Rect {
  return ws.zones && zone !== undefined ? ws.zones[zone] ?? ws.area : ws.area;
}
function findTile(ws: WS, id: string): { tile: Tile; side?: Side } | null {
  if (ws.t === 'mat') {
    const t = ws.tiles.find((x) => x.id === id);
    return t ? { tile: t } : null;
  }
  if (ws.t === 'eq') {
    const l = ws.L.find((x) => x.id === id);
    if (l) return { tile: l, side: 'L' };
    const r = ws.R.find((x) => x.id === id);
    if (r) return { tile: r, side: 'R' };
  }
  return null;
}
function adjustStock(stock: Stock[], kind: Kind, sign: Sign, delta: number): Stock[] | null {
  const out = stock.map((s) => ({ ...s }));
  const e = out.find((s) => s.kind === kind && s.sign === sign);
  if (e) e.n += delta;
  else out.push({ kind, sign, n: delta });
  if (out.some((s) => s.n < 0)) return null;
  return out.filter((s) => s.n > 0).sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.sign - a.sign);
}
const tv = (kind: Kind, sign: Sign, n = 1) => pscale(KIND_VALUE[kind], sign * n);

function tilesToStock(tiles: readonly Tile[]): Stock[] {
  let s: Stock[] = [];
  for (const t of tiles) s = adjustStock(s, t.kind, t.sign, 1)!;
  return s;
}

// ---------- mat-like ops on a tile list (shared by Mat and Equation sides) ----------

interface ListOp {
  tiles: Tile[];
  delta: Poly;
  cls: Cls;
  note?: Note;
}

function listOp(tiles: Tile[], area: Rect, cmd: Cmd): ListOp | { err: string } {
  switch (cmd.type) {
    case 'place': {
      const n = cmd.count ?? 1;
      const specs = Array.from({ length: n }, () => ({ kind: cmd.kind, sign: cmd.sign }));
      const r = placeTiles(tiles, specs, area, { at: cmd.at });
      return { tiles: r.tiles, delta: tv(cmd.kind, cmd.sign, n), cls: 'change', note: { key: 'note.placed', n, p: fmtPoly(tv(cmd.kind, cmd.sign, n)) } };
    }
    case 'remove': {
      const gone = tiles.filter((t) => cmd.ids.includes(t.id));
      if (!gone.length) return { err: 'err.nothing' };
      const d = tilesValue(gone);
      return { tiles: removeTiles(tiles, cmd.ids), delta: pneg(d), cls: 'change', note: { key: 'note.removed', n: gone.length, p: fmtPoly(d) } };
    }
    case 'move':
      return { tiles: moveTiles(tiles, cmd.ids, cmd.dx, cmd.dy, area), delta: P0, cls: 'silent' };
    case 'flip': {
      const fl = tiles.filter((t) => cmd.ids.includes(t.id));
      return { tiles: flipTiles(tiles, cmd.ids), delta: pscale(tilesValue(fl), -2), cls: 'change', note: { key: 'note.flipped', n: fl.length } };
    }
    case 'pair': {
      const a = tiles.find((t) => t.id === cmd.a);
      const b = tiles.find((t) => t.id === cmd.b);
      if (!a || !b) return { err: 'err.nothing' };
      if (a.kind !== b.kind) return { err: 'err.unlike' };
      if (!canPair(a, b)) return { err: 'err.same' };
      return { tiles: removeTiles(tiles, [a.id, b.id]), delta: P0, cls: 'neutral', note: { key: 'note.pairs', n: 1 } };
    }
    case 'addZeroPair': {
      const n = cmd.count ?? 1;
      const specs = [];
      for (let i = 0; i < n; i++) specs.push({ kind: cmd.kind, sign: 1 as Sign }, { kind: cmd.kind, sign: -1 as Sign });
      const r = placeTiles(tiles, specs, area, {});
      return { tiles: r.tiles, delta: P0, cls: 'neutral', note: { key: 'note.addedPairs', n } };
    }
    case 'clearZeroPairs': {
      const r = clearZeroPairs(tiles);
      if (!r.pairs.length) return { err: 'err.noPairs' };
      return { tiles: r.tiles, delta: P0, cls: 'neutral', note: { key: 'note.pairs', n: r.pairs.length } };
    }
    case 'rotate': {
      const t = tiles.find((x) => x.id === cmd.id);
      if (!t) return { err: 'err.nothing' };
      const rot: 0 | 1 = t.rot ? 0 : 1;
      const d = dims(t.kind, rot, 3.6);
      const others = tiles.filter((x) => x.id !== t.id);
      const nt = { ...t, rot };
      const moved = moveTiles([...others, nt], [t.id], 0, 0, { ...area, h: Math.max(area.h, d.h) });
      return { tiles: moved, delta: P0, cls: 'silent' };
    }
    case 'trade': {
      const sel = tiles.filter((t) => cmd.ids.includes(t.id));
      if (cmd.to === 'break') {
        if (sel.length !== 1 || (sel[0].kind !== 'ten' && sel[0].kind !== 'hundred')) return { err: 'err.trade' };
        const t = sel[0];
        const into: Kind = t.kind === 'ten' ? 'unit' : 'ten';
        const rest = removeTiles(tiles, [t.id]);
        const r = placeTiles(rest, Array.from({ length: 10 }, () => ({ kind: into, sign: t.sign })), area, { at: { x: t.x, y: t.y } });
        return { tiles: r.tiles, delta: P0, cls: 'neutral', note: { key: 'note.broke', p: t.kind } };
      }
      const k = sel[0]?.kind;
      if (sel.length !== 10 || (k !== 'unit' && k !== 'ten') || sel.some((t) => t.kind !== k || t.sign !== sel[0].sign)) return { err: 'err.bundle' };
      const into: Kind = k === 'unit' ? 'ten' : 'hundred';
      const rest = removeTiles(tiles, cmd.ids);
      const r = placeTiles(rest, [{ kind: into, sign: sel[0].sign }], area, { at: { x: sel[0].x, y: sel[0].y } });
      return { tiles: r.tiles, delta: P0, cls: 'neutral', note: { key: 'note.bundled', p: into } };
    }
    default:
      return { err: 'err.tool' };
  }
}

// ---------- reducer ----------

export function apply(ws: WS, cmd: Cmd): Outcome {
  if (ws.t === 'mat') return applyMat(ws, cmd);
  if (ws.t === 'frame') return applyFrame(ws, cmd);
  return applyEq(ws, cmd);
}

function applyMat(ws: MatWS, cmd: Cmd): Outcome {
  if (cmd.type === 'combine') {
    if (!ws.zones) return { err: 'err.tool' };
    return { ws: { ...ws, zones: null, tiles: layoutFlow(ws.tiles, ws.area) }, cls: 'neutral', note: { key: 'note.combined' } };
  }
  if (cmd.type === 'flipAll') {
    const r = listOp(ws.tiles, ws.area, { type: 'flip', ids: ws.tiles.map((t) => t.id) });
    if ('err' in r) return r;
    return { ws: { ...ws, tiles: r.tiles }, cls: 'change', note: { key: 'note.flippedAll' } };
  }
  let area = ws.area;
  if (cmd.type === 'place' || cmd.type === 'addZeroPair') area = areaFor(ws, cmd.zone);
  if (cmd.type === 'move' && ws.zones) area = ws.area;
  const r = listOp(ws.tiles, area, cmd);
  if ('err' in r) return r;
  return { ws: { ...ws, tiles: r.tiles }, cls: r.cls, note: r.note };
}

function applyBuilderCmd(
  b: Builder,
  stock: Stock[],
  cmd: Cmd,
  trayAllowed: boolean,
): { b: Builder; stock: Stock[]; delta: Poly; cls: Cls; note?: Note } | { err: string } {
  switch (cmd.type) {
    case 'cellPlace': {
      let ns = stock;
      let delta: Poly = P0;
      if (cmd.from === 'stock') {
        const s = adjustStock(stock, cmd.kind, cmd.sign, -1);
        if (!s) return { err: 'err.noStock' };
        ns = s;
      } else {
        if (!trayAllowed) return { err: 'err.tool' };
        delta = tv(cmd.kind, cmd.sign);
      }
      const nb = placeCell(b, cmd.kind, cmd.sign, cmd.r, cmd.c);
      if (typeof nb === 'string') return { err: nb };
      return { b: nb, stock: ns, delta, cls: cmd.from === 'tray' ? 'change' : 'silent', note: cmd.from === 'tray' ? { key: 'note.placed', n: 1, p: fmtPoly(delta) } : undefined };
    }
    case 'cellRemove': {
      const r = removeCell(b, cmd.r, cmd.c);
      if (!r) return { err: 'err.nothing' };
      return { b: r.b, stock: adjustStock(stock, r.cell.kind, r.cell.sign, 1)!, delta: P0, cls: 'silent' };
    }
    case 'cellFlip': {
      const cell = b.cells[ck(cmd.r, cmd.c)];
      if (!cell) return { err: 'err.nothing' };
      return { b: flipCell(b, cmd.r, cmd.c), stock, delta: pscale(tv(cell.kind, cell.sign), -2), cls: 'change', note: { key: 'note.flipped', n: 1 } };
    }
    case 'cellMove': {
      const nb = moveCell(b, cmd.r, cmd.c, cmd.toR, cmd.toC);
      if (typeof nb === 'string') return { err: nb };
      return { b: nb, stock, delta: P0, cls: 'silent' };
    }
    case 'cellsRemove': {
      const r = removeCells(b, cmd.keys);
      if (!r.cells.length) return { err: 'err.nothing' };
      let ns = stock;
      for (const c of r.cells) ns = adjustStock(ns, c.kind, c.sign, 1)!;
      return { b: r.b, stock: ns, delta: P0, cls: 'silent' };
    }
    case 'cellsFlip': {
      let nb = b;
      let delta: Poly = P0;
      for (const k of cmd.keys) {
        const cell = b.cells[k];
        if (!cell) continue;
        const [r, c] = k.split(',').map(Number);
        nb = flipCell(nb, r, c);
        delta = padd(delta, pscale(tv(cell.kind, cell.sign), -2));
      }
      if (nb === b) return { err: 'err.nothing' };
      return { b: nb, stock, delta, cls: 'change', note: { key: 'note.flipped', n: cmd.keys.length } };
    }
    case 'stockZeroPair': {
      let s = adjustStock(stock, cmd.kind, 1, 1)!;
      s = adjustStock(s, cmd.kind, -1, 1)!;
      return { b, stock: s, delta: P0, cls: 'neutral', note: { key: 'note.addedPairs', n: 1 } };
    }
    case 'stockRemove': {
      const s = adjustStock(stock, cmd.kind, cmd.sign, -1);
      if (!s) return { err: 'err.nothing' };
      return { b, stock: s, delta: pneg(tv(cmd.kind, cmd.sign)), cls: 'change', note: { key: 'note.removed', n: 1, p: fmtPoly(tv(cmd.kind, cmd.sign)) } };
    }
    default:
      return { err: 'err.tool' };
  }
}

function applyFrame(ws: FrameWS, cmd: Cmd): Outcome {
  switch (cmd.type) {
    case 'edgeSet':
      // divide / factor frames measure their own sides (measureEdges); only free frames take hand-built edges
      if (ws.mode !== 'arrange') return { err: 'err.edgeGiven' };
      return { ws: { ...ws, b: setEdge(ws.b, cmd.edge, cmd.i, cmd.sign) }, cls: 'silent' };
    case 'edgeFlip': {
      if (ws.mode !== 'arrange') return { err: 'err.edgeGiven' };
      const cur = (cmd.edge === 'left' ? ws.b.rowSigns : ws.b.colSigns)[cmd.i];
      if (!cur) return { err: 'err.nothing' };
      return { ws: { ...ws, b: setEdge(ws.b, cmd.edge, cmd.i, (cur * -1) as Sign) }, cls: 'silent' };
    }
    case 'flipAll':
      return { ws: { ...ws, b: flipAllCells(ws.b) }, cls: 'change', note: { key: 'note.flippedAll' } };
    case 'cellRemove':
      if (ws.mode === 'multiply') {
        const r = removeCell(ws.b, cmd.r, cmd.c);
        if (!r) return { err: 'err.nothing' };
        return { ws: { ...ws, b: r.b }, cls: 'silent' };
      }
      break;
    case 'cellsRemove':
      if (ws.mode === 'multiply') {
        const r = removeCells(ws.b, cmd.keys);
        if (!r.cells.length) return { err: 'err.nothing' };
        return { ws: { ...ws, b: r.b }, cls: 'silent' };
      }
      break;
  }
  const trayAllowed = ws.mode === 'multiply' || ws.mode === 'arrange';
  const r = applyBuilderCmd(ws.b, ws.stock, cmd, trayAllowed);
  if ('err' in r) return r;
  const cls: Cls = ws.mode === 'multiply' && cmd.type === 'cellPlace' ? 'silent' : r.cls;
  const b = ws.mode === 'divide' || ws.mode === 'factor' ? measureEdges(r.b, stockCount(r.stock) === 0) : r.b;
  return { ws: { ...ws, b, stock: r.stock }, cls, note: r.note };
}

function balanceNote(d: Poly): Note {
  const allNeg = d.every((c) => c.n <= 0);
  return allNeg ? { key: 'note.tookBoth', p: fmtPoly(pneg(d)) } : { key: 'note.addedBoth', p: fmtPoly(d) };
}

function withSide(ws: EqWS, side: Side, tiles: Tile[]): EqWS {
  return side === 'L' ? { ...ws, L: tiles } : { ...ws, R: tiles };
}
const other = (s: Side): Side => (s === 'L' ? 'R' : 'L');

function applyEq(ws: EqWS, cmd: Cmd): Outcome {
  if (ws.flipPending && !(cmd.type === 'flipSide' && cmd.side !== ws.flipPending))
    return { err: 'err.finishFlip' };

  let next: EqWS = ws;
  let dL: Poly = P0;
  let dR: Poly = P0;
  let cls: Cls = 'silent';
  let note: Note | undefined;
  const area = (s: Side) => (s === 'L' ? ws.areaL : ws.areaR);

  switch (cmd.type) {
    case 'autoMirror':
      return { ws: { ...ws, autoMirror: cmd.on }, cls: 'silent' };
    case 'flipSide': {
      if (ws.arr) return { err: 'err.arrangeOn' };
      if (!peq(ws.netL, ws.netR)) return { err: 'err.finishMove' };
      const tiles = sideTiles(ws, cmd.side);
      next = withSide(ws, cmd.side, flipTiles(tiles, tiles.map((t) => t.id)));
      const flipPending = ws.flipPending ? null : cmd.side;
      next = { ...next, flipPending };
      if (flipPending) return { ws: next, cls: 'change' };
      return { ws: next, cls: 'change', note: { key: 'note.flippedBoth' } };
    }
    case 'share': {
      if (isPending(ws)) return { err: 'err.finishMove' };
      if (ws.arr) return { err: 'err.arrangeOn' };
      const k = cmd.k;
      if (!isSimplified(ws.L) || !isSimplified(ws.R)) return { err: 'err.shareSimplify' };
      const half = (tiles: Tile[], a: Rect): Tile[] | null => {
        const c = countTiles(tiles);
        const keep: Tile[] = [];
        for (const kind of KINDS) {
          const e = c[kind];
          if (!e) continue;
          if (e.pos % k || e.neg % k) return null;
          let p = e.pos / k;
          let n = e.neg / k;
          for (const t of tiles)
            if (t.kind === kind) {
              if (t.sign > 0 && p > 0) {
                keep.push(t);
                p--;
              } else if (t.sign < 0 && n > 0) {
                keep.push(t);
                n--;
              }
            }
        }
        return layoutFlow(keep, a);
      };
      const L = half(ws.L, ws.areaL);
      const R = half(ws.R, ws.areaR);
      if (!L || !R) return { err: 'err.shareEven' };
      return { ws: { ...ws, L, R }, cls: 'change', note: { key: 'note.shared', n: k } };
    }
    case 'arrange': {
      if (cmd.on) {
        if (ws.arr) return { err: 'err.tool' };
        const tiles = sideTiles(ws, cmd.side);
        next = withSide(ws, cmd.side, []);
        next = { ...next, arr: { side: cmd.side, b: emptyBuilder(), stock: tilesToStock(tiles) } };
        return { ws: next, cls: 'silent' };
      }
      if (!ws.arr) return { err: 'err.tool' };
      const s = ws.arr.side;
      const back: Tile[] = [];
      for (const c of Object.values(ws.arr.b.cells)) back.push({ id: '', kind: c.kind, sign: c.sign, x: 0, y: 0, rot: 0 });
      for (const st of ws.arr.stock) for (let i = 0; i < st.n; i++) back.push({ id: '', kind: st.kind, sign: st.sign, x: 0, y: 0, rot: 0 });
      const placed = placeTiles(sideTiles(ws, s), back, area(s), {}).tiles;
      next = withSide({ ...ws, arr: null }, s, layoutFlow(placed, area(s)));
      return { ws: next, cls: 'silent' };
    }
    case 'findSide': {
      if (isPending(ws)) return { err: 'err.finishMove' };
      const sq = lockedSquare(ws);
      if (!sq) return { err: 'err.needSquare' };
      const o = other(sq.side);
      const ot = sideTiles(ws, o);
      if (!ot.every((t) => isConst(KIND_VALUE[t.kind]))) return { err: 'err.needConst' };
      const k = rnum(coef(tilesValue(ot), 0));
      if (k < 0) return { err: 'err.negSquare' };
      const h = rnum(sq.h);
      const lhs = fmtPoly(poly(sq.h, 1));
      const root = Math.round(Math.sqrt(k));
      // not a whole-number side: tiles can't show it, but the two cases are still shown
      if (root * root !== k)
        return { ws: { ...ws, cases: { side: sq.side, h, k, cur: 0 } }, cls: 'change', note: { key: 'note.foundSidePM', p: `${lhs} = √${k}` } };
      next = sideCase(ws, sq.side, h, root);
      next = { ...next, arr: null, otherBranch: root ? `${lhs} = ${fmtPoly(poly(-root))}` : null, cases: root ? { side: sq.side, h, k, cur: 1 } : null };
      return { ws: next, cls: 'change', note: { key: root ? 'note.foundSidePM' : 'note.foundSide', p: root ? `${lhs} = ${root}` : undefined } };
    }
    case 'showCase': {
      const c = ws.cases;
      const root = c ? Math.round(Math.sqrt(c.k)) : 0;
      if (!c || !root || root * root !== c.k) return { err: 'err.tool' };
      next = sideCase(ws, c.side, c.h, cmd.sign * root);
      next = {
        ...next,
        arr: null,
        netL: P0,
        netR: P0,
        flipPending: null,
        otherBranch: `${fmtPoly(poly(rat(c.h), 1))} = ${fmtPoly(poly(-cmd.sign * root))}`,
        cases: { ...c, cur: cmd.sign },
      };
      return { ws: next, cls: 'silent' };
    }
    case 'cellPlace':
    case 'cellRemove':
    case 'cellFlip':
    case 'cellMove':
    case 'cellsRemove':
    case 'cellsFlip':
    case 'stockRemove':
    case 'stockZeroPair': {
      if (!ws.arr) return { err: 'err.tool' };
      const r = applyBuilderCmd(ws.arr.b, ws.arr.stock, cmd, true);
      if ('err' in r) return r;
      next = { ...ws, arr: { ...ws.arr, b: r.b, stock: r.stock } };
      if (ws.arr.side === 'L') dL = r.delta;
      else dR = r.delta;
      cls = r.cls;
      note = r.note;
      if (cmd.type === 'cellPlace' && cmd.from === 'tray' && ws.autoMirror) {
        const o = other(ws.arr.side);
        const placed = placeTiles(sideTiles(next, o), [{ kind: cmd.kind, sign: cmd.sign }], area(o), {}).tiles;
        next = withSide(next, o, placed);
        if (o === 'L') dL = padd(dL, tv(cmd.kind, cmd.sign));
        else dR = padd(dR, tv(cmd.kind, cmd.sign));
      }
      break;
    }
    case 'place':
    case 'addZeroPair':
    case 'clearZeroPairs': {
      const side = cmd.side ?? 'L';
      if (ws.arr?.side === side && cmd.type !== 'place') return { err: 'err.arrangeOn' };
      if (ws.arr?.side === side) return { err: 'err.arrangeOn' };
      const r = listOp(sideTiles(ws, side), area(side), cmd);
      if ('err' in r) return r;
      next = withSide(ws, side, r.tiles);
      if (side === 'L') dL = r.delta;
      else dR = r.delta;
      cls = r.cls;
      note = r.note;
      if (cmd.type === 'place' && ws.autoMirror) {
        const o = other(side);
        if (ws.arr?.side !== o) {
          const r2 = listOp(sideTiles(next, o), area(o), { ...cmd, at: undefined });
          if (!('err' in r2)) {
            next = withSide(next, o, r2.tiles);
            if (o === 'L') dL = padd(dL, r2.delta);
            else dR = padd(dR, r2.delta);
          }
        }
      }
      break;
    }
    case 'remove':
    case 'move':
    case 'flip':
    case 'pair':
    case 'rotate':
    case 'trade': {
      const firstId = cmd.type === 'pair' ? cmd.a : cmd.type === 'rotate' ? cmd.id : cmd.ids[0];
      const f = firstId ? findTile(ws, firstId) : null;
      if (!f?.side) return { err: 'err.nothing' };
      const side = f.side;
      if (cmd.type === 'pair' && !sideTiles(ws, side).some((t) => t.id === cmd.b)) return { err: 'err.otherSide' };
      if (cmd.type === 'flip') return { err: 'err.flipEq' };
      const r = listOp(sideTiles(ws, side), area(side), cmd);
      if ('err' in r) return r;
      next = withSide(ws, side, r.tiles);
      if (side === 'L') dL = r.delta;
      else dR = r.delta;
      cls = r.cls;
      note = r.note;
      if (cmd.type === 'remove' && ws.autoMirror) {
        const o = other(side);
        let ot = sideTiles(next, o);
        const removed = sideTiles(ws, side).filter((t) => cmd.ids.includes(t.id));
        let dO: Poly = P0;
        for (const t of removed) {
          const match = ot.find((x) => x.kind === t.kind && x.sign === t.sign);
          if (match) ot = removeTiles(ot, [match.id]);
          else ot = placeTiles(ot, [{ kind: t.kind, sign: (t.sign * -1) as Sign }], area(o), {}).tiles;
          dO = padd(dO, tv(t.kind, (t.sign * -1) as Sign));
        }
        next = withSide(next, o, ot);
        if (o === 'L') dL = padd(dL, dO);
        else dR = padd(dR, dO);
      }
      break;
    }
    default:
      return { err: 'err.tool' };
  }

  const netL = padd(ws.netL, dL);
  const netR = padd(ws.netR, dR);
  next = { ...next, netL, netR };
  if (!isZeroP(dL) || !isZeroP(dR)) {
    if (peq(netL, netR)) {
      note = isZeroP(netL) ? note : balanceNote(netL);
      next = { ...next, netL: P0, netR: P0 };
      cls = 'change';
    } else cls = 'change';
  }
  return { ws: next, cls, note };
}

// ---------- constructors ----------

export function makeMat(specs: { kind: Kind; sign: Sign }[], w: number, h: number, zoneSpecs?: { kind: Kind; sign: Sign }[][]): MatWS {
  const area = { x: 0, y: 0, w, h };
  if (zoneSpecs) {
    const n = zoneSpecs.length;
    const zw = (w - (n - 1)) / n;
    const zones = zoneSpecs.map((_, i) => ({ x: i * (zw + 1), y: 0, w: zw, h }));
    let tiles: Tile[] = [];
    zoneSpecs.forEach((zs, i) => {
      const placed = placeTiles([], zs, zones[i], {}).tiles;
      tiles = [...tiles, ...layoutFlow(placed, zones[i])];
    });
    return { t: 'mat', tiles, area, zones };
  }
  const placed = placeTiles([], specs, area, {}).tiles;
  return { t: 'mat', tiles: layoutFlow(placed, area), area, zones: null };
}

export function makeEq(L: { kind: Kind; sign: Sign }[], R: { kind: Kind; sign: Sign }[], w: number, h: number): EqWS {
  const sw = (w - 2) / 2;
  const areaL = { x: 0, y: 0, w: sw, h };
  const areaR = { x: sw + 2, y: 0, w: sw, h };
  return {
    t: 'eq',
    L: layoutFlow(placeTiles([], L, areaL, {}).tiles, areaL),
    R: layoutFlow(placeTiles([], R, areaR, {}).tiles, areaR),
    areaL,
    areaR,
    netL: P0,
    netR: P0,
    flipPending: null,
    arr: null,
    otherBranch: null,
    autoMirror: false,
  };
}

export const negRat = rneg;
export { rat };
