import { describe, expect, it } from 'vitest';
import type { Stock, WS } from '../engine/commands';
import { Builder, ck, edgePoly, measureEdges } from '../engine/frame';
import { P } from '../engine/parse';
import { Poly, coef, padd, peq } from '../engine/poly';
import { rnum } from '../engine/rational';
import { KINDS, Kind, Len, Sign, tileFits } from '../engine/tiles';
import { check } from '../engine/validators';
import { UNITS } from './index';
import type { Puzzle } from './types';

/**
 * Every rectangle / square level must be finishable with what the level actually offers:
 * its counted tiles, the extra tiles, and the zero pairs the Add zero pair picker shows
 * (the kinds the puzzle started with, except x²). A level that needs zero pairs must say so in a hint.
 */
const all: Puzzle[] = [];
for (const u of Object.values(UNITS)) {
  for (const l of u.lessons) all.push(...l.puzzles);
  all.push(...u.challenge, ...u.testOutPool);
}

type Seg = [Len, Sign];
function segs(p: Poly, tens: boolean): Seg[] {
  const out: Seg[] = [];
  const a = rnum(coef(p, 1));
  for (let i = 0; i < Math.abs(a); i++) out.push(['X', a > 0 ? 1 : -1]);
  let c = rnum(coef(p, 0));
  const s: Sign = c >= 0 ? 1 : -1;
  c = Math.abs(c);
  if (tens) for (; c >= 10; c -= 10) out.push(['T', s]);
  for (let i = 0; i < c; i++) out.push(['1', s]);
  return out;
}
const kindFor = (h: Len, w: Len): Kind => {
  const k = KINDS.find((k) => {
    const f = tileFits(k, h, w);
    return f && f[0] === h && f[1] === w;
  });
  if (!k) throw new Error('no tile ' + h + w);
  return k;
};
const stockPoly = (st: Stock[]) => st.reduce<Poly>((acc, e) => padd(acc, e.kind === 'x2' ? P(`${e.sign * e.n}x^2`) : e.kind === 'x' ? P(`${e.sign * e.n}x`) : P(String(e.sign * e.n * (e.kind === 'ten' ? 10 : e.kind === 'hundred' ? 100 : 1)))), []);

interface Verdict {
  ok: boolean;
  why?: string;
  zeroPairs: number;
}
function solve(pz: Puzzle): Verdict | null {
  const ws0 = pz.ws();
  if (ws0.t !== 'frame') return null;
  if (pz.validators.some((v) => v.type === 'impossible' || v.type === 'choice')) return null;
  if (pz.validators.every((v) => v.type === 'typed')) return null;
  const st0 = ws0.stock;
  const tens = st0.some((e) => e.kind === 'ten' || e.kind === 'hundred') || ws0.b.rows.includes('T') || pz.tray.some((e) => e.kind === 'ten');
  let L: Seg[];
  let T: Seg[];
  const fe = pz.validators.find((v) => v.type === 'frameEdges');
  if (ws0.mode === 'multiply') {
    L = ws0.b.rows.map((r, i) => [r, ws0.b.rowSigns[i] ?? 1]);
    T = ws0.b.cols.map((c, i) => [c, ws0.b.colSigns[i] ?? 1]);
  } else if (fe && fe.type === 'frameEdges') {
    const a = P(fe.a);
    const b = P(fe.b);
    if (ws0.b.fixedRows) {
      const left = edgePoly(ws0.b, 'left')!;
      L = ws0.b.rows.map((r, i) => [r, ws0.b.rowSigns[i]!]);
      T = segs(peq(left, a) ? b : a, tens);
    } else {
      L = segs(a, tens);
      T = segs(b, tens);
    }
  } else if (pz.validators.some((v) => v.type === 'square')) {
    const h = rnum(coef(stockPoly(st0), 1)) / 2;
    L = segs(P(`x${h >= 0 ? '+' : ''}${h}`), false);
    T = L;
  } else if (pz.validators.some((v) => v.type === 'frameValid' || v.type === 'usesAll')) {
    // no edges named (e.g. 4x + 8 as identical rows): greatest number of rows
    const p = stockPoly(st0);
    const a = rnum(coef(p, 1));
    const c = rnum(coef(p, 0));
    let g = Math.abs(a);
    while (g > 1 && (a % g || c % g)) g--;
    L = segs(P(String(g)), false);
    T = segs(P(`${a / g}x+${c / g}`), false);
  } else return { ok: false, why: 'no target', zeroPairs: 0 };

  const cells: Builder['cells'] = {};
  const need = new Map<string, number>();
  L.forEach(([h, rs], r) =>
    T.forEach(([w, cs], c) => {
      const kind = kindFor(h, w);
      const sign = (rs * cs) as Sign;
      cells[ck(r, c)] = { kind, sign };
      need.set(kind + sign, (need.get(kind + sign) ?? 0) + 1);
    }),
  );
  const have = (k: Kind, s: Sign) => st0.find((e) => e.kind === k && e.sign === s)?.n ?? 0;
  const trayHas = (k: Kind, s: Sign) => pz.tray.some((e) => e.kind === k && e.sign === s) || (ws0.mode === 'multiply' && pz.tools.includes('flipAll') && pz.tray.some((e) => e.kind === k));
  const zeroKinds = pz.tools.includes('stockZeroPair') ? new Set<Kind>(([...pz.tray.map((e) => e.kind), ...st0.map((e) => e.kind), ...(st0.some((e) => e.kind === 'x2') ? ['x'] : []), 'unit'] as Kind[]).filter((k) => k !== 'x2')) : new Set<Kind>();
  let zeroPairs = 0;
  for (const k of KINDS) {
    let dp = (need.get(k + 1) ?? 0) - have(k, 1);
    let dn = (need.get(k + -1) ?? 0) - have(k, -1);
    if (dp < 0 || dn < 0) return { ok: false, why: `${-Math.min(dp, dn)} ${k} left over`, zeroPairs };
    if (zeroKinds.has(k)) {
      const z = Math.min(dp, dn);
      zeroPairs += z;
      dp -= z;
      dn -= z;
    }
    if (dp > 0 && !trayHas(k, 1)) return { ok: false, why: `short of ${dp} +${k}`, zeroPairs };
    if (dn > 0 && !trayHas(k, -1)) return { ok: false, why: `short of ${dn} -${k}`, zeroPairs };
  }
  let b: Builder = {
    ...ws0.b,
    rows: L.map((s) => s[0]),
    cols: T.map((s) => s[0]),
    rowSigns: ws0.mode === 'multiply' || ws0.b.fixedRows ? L.map((s) => s[1]) : L.map(() => null),
    colSigns: ws0.mode === 'multiply' ? T.map((s) => s[1]) : T.map(() => null),
    cells,
  };
  if (ws0.mode === 'divide' || ws0.mode === 'factor') b = measureEdges(b, true);
  if (ws0.mode === 'arrange') b = { ...b, rowSigns: L.map((s) => s[1]), colSigns: T.map((s) => s[1]) };
  const ws: WS = { ...ws0, b, stock: [] };
  for (const v of pz.validators) {
    if (v.type === 'typed') continue;
    if (!check(v, ws, {})) return { ok: false, why: 'validator fails: ' + v.type, zeroPairs };
  }
  return { ok: true, zeroPairs };
}

describe('every rectangle and square level can be finished', () => {
  for (const pz of all) {
    const v = solve(pz);
    if (!v) continue;
    it(pz.id, () => {
      expect(v.why ?? 'ok').toBe('ok');
      if (v.zeroPairs > 0) {
        const txt = [pz.text, ...(pz.hints ?? []), ...(pz.steps ?? []).map((s) => s.text)].map((x) => x.en.toLowerCase()).join(' ');
        expect(txt.includes('zero pair'), `${pz.id} needs ${v.zeroPairs} zero pair(s) but no hint says so`).toBe(true);
      }
    });
  }
});
