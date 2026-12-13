import { EqWS, WS, lockedSquare, sideValue, solvedValue, stockCount, wsValue, zoneOf } from './commands';
import { builderValue, edgePoly, frameValid, isComplete, signErrors, squareInfo } from './frame';
import { TileSpec, Tile, countTiles, isSimplified } from './mat';
import { Form, P, parseExpr, parseRoots, parseSolved, sameRoots } from './parse';
import { Poly, coef, deg, isConst, peq, pneg, psub } from './poly';
import { req } from './rational';
import { KINDS, Kind } from './tiles';

export type Validator =
  | { type: 'value'; p: string; zone?: number }
  | { type: 'exact'; tiles: TileSpec[]; zone?: number }
  | { type: 'simplest'; p: string; zone?: number }
  | { type: 'tileCount'; n: number }
  | { type: 'distinct'; k: number; p: string }
  | { type: 'frameValid' }
  | { type: 'frameEdges'; a: string; b: string }
  | { type: 'usesAll'; p: string }
  | { type: 'square' }
  | { type: 'solved'; v: string }
  | { type: 'roots'; set: string[] | 'none' }
  | { type: 'typed'; p: string; form?: Form }
  | { type: 'choice'; c: string }
  | { type: 'impossible' };

export interface AnswerState {
  typed?: string;
  choice?: string;
  impossible?: boolean;
  noSolution?: boolean;
}

function zoneTiles(ws: WS, zone?: number): Tile[] {
  if (ws.t !== 'mat') return [];
  return zone === undefined ? ws.tiles : ws.tiles.filter((t) => zoneOf(ws, t) === zone);
}

export function exactMatch(tiles: Tile[], spec: TileSpec[]): boolean {
  const c = countTiles(tiles);
  const want: Record<string, number> = {};
  for (const s of spec) want[`${s.kind}${s.sign}`] = (want[`${s.kind}${s.sign}`] ?? 0) + s.n;
  for (const k of KINDS) {
    const e = c[k] ?? { pos: 0, neg: 0 };
    if ((want[`${k}1`] ?? 0) !== e.pos || (want[`${k}-1`] ?? 0) !== e.neg) return false;
  }
  return true;
}

function frameEdgesOk(ws: WS, a: Poly, b: Poly): boolean {
  if (ws.t !== 'frame') return false;
  const l = edgePoly(ws.b, 'left');
  const t = edgePoly(ws.b, 'top');
  if (!l || !t) return false;
  const pairs: [Poly, Poly][] = [[a, b]];
  if (ws.mode === 'factor') pairs.push([b, a], [pneg(a), pneg(b)], [pneg(b), pneg(a)]);
  return pairs.some(([x, y]) => peq(l, x) && peq(t, y));
}

export function isSquare(ws: WS): boolean {
  if (ws.t === 'frame') {
    if (ws.mode === 'arrange') return !!squareInfo(ws.b) && stockCount(ws.stock) === 0;
    const l = edgePoly(ws.b, 'left');
    const t = edgePoly(ws.b, 'top');
    return frameValid(ws.b) && !!l && !!t && peq(l, t);
  }
  if (ws.t === 'eq') return !!lockedSquare(ws);
  return false;
}

export function typedOk(typed: string | undefined, p: string, form?: Form): boolean {
  if (!typed) return false;
  const want = P(p);
  if (form === 'solved' || form === 'number') {
    const v = parseSolved(typed);
    return !!v && isConst(want) && req(v, coef(want, 0));
  }
  const e = parseExpr(typed);
  if (!e || !peq(e.p, want)) return false;
  return !form || e.forms.has(form);
}

export function check(v: Validator, ws: WS, ans: AnswerState): boolean {
  switch (v.type) {
    case 'value':
      return peq(wsValue(ws, v.zone), P(v.p));
    case 'exact':
      return exactMatch(zoneTiles(ws, v.zone), v.tiles);
    case 'simplest':
      return peq(wsValue(ws, v.zone), P(v.p)) && isSimplified(zoneTiles(ws, v.zone));
    case 'tileCount':
      return ws.t === 'mat' && ws.tiles.length === v.n;
    case 'distinct':
      return peq(wsValue(ws), P(v.p));
    case 'frameValid':
      return ws.t === 'frame' && frameValid(ws.b);
    case 'frameEdges':
      return frameEdgesOk(ws, P(v.a), P(v.b));
    case 'usesAll':
      return ws.t === 'frame' && stockCount(ws.stock) === 0 && peq(builderValue(ws.b), P(v.p));
    case 'square':
      return isSquare(ws);
    case 'solved': {
      if (ws.t !== 'eq') return false;
      const s = solvedValue(ws);
      return !!s && peq([s], P(v.v)) || (!!s && s.n === 0 && P(v.v).length === 0);
    }
    case 'roots': {
      if (v.set === 'none') return !!ans.noSolution;
      if (ans.noSolution) return false;
      const got = parseRoots(ans.typed ?? '');
      const want = parseRoots(v.set.join(','));
      return !!got && !!want && sameRoots(got, want);
    }
    case 'typed':
      return typedOk(ans.typed, v.p, v.form);
    case 'choice':
      return ans.choice === v.c;
    case 'impossible':
      return !!ans.impossible;
  }
}

/** Visual difference (§8.2): tile kinds whose degree differs between goal and current. */
export function diffKinds(goal: Poly, cur: Poly): Kind[] {
  const d = psub(goal, cur);
  const out: Kind[] = [];
  for (let i = 0; i <= Math.max(deg(d), 0); i++) if (coef(d, i).n !== 0) out.push(i === 0 ? 'unit' : i === 1 ? 'x' : 'x2');
  return out;
}

export function eqSideValues(ws: EqWS) {
  return { L: sideValue(ws, 'L'), R: sideValue(ws, 'R') };
}

export { isComplete, signErrors };
