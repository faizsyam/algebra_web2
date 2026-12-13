import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { apply, makeEq, makeMat, solvedValue, wsValue, EqWS, WS, FrameWS, Cmd, lockedSquare, Stock } from './commands';
import { builderFromEdges, builderValue, edgePoly, emptyBuilder, frameValid, isComplete, placeCell, setEdge, signClashes, solveSigns, squareInfo, holeCount, Builder } from './frame';
import { clearZeroPairs, isSimplified, tilesValue, Tile } from './mat';
import { P, parseExpr, parseRoots, parseSolved, sameRoots } from './parse';
import { fmtPoly, peq, pmul, pneg, poly } from './poly';
import { rat, surdStr } from './rational';
import { Kind, Sign, cellKind } from './tiles';
import { check, typedOk } from './validators';

const units = (n: number) => Array.from({ length: Math.abs(n) }, () => ({ kind: 'unit' as Kind, sign: (n < 0 ? -1 : 1) as Sign }));
const xs = (n: number) => Array.from({ length: Math.abs(n) }, () => ({ kind: 'x' as Kind, sign: (n < 0 ? -1 : 1) as Sign }));
const ok = (o: ReturnType<typeof apply>): WS => {
  if ('err' in o) throw new Error(o.err);
  return o.ws;
};

describe('rational & polynomial', () => {
  it('normalises fractions', () => {
    expect(rat(2, -4)).toEqual({ n: -1, d: 2 });
    expect(rat(0, 5)).toEqual({ n: 0, d: 1 });
  });
  it('multiplies binomials (B.5)', () => {
    expect(fmtPoly(pmul(P('x+1'), P('x+2')))).toBe('x² + 3x + 2');
    expect(fmtPoly(pmul(P('x-1'), P('x+4')))).toBe('x² + 3x − 4');
    expect(fmtPoly(pmul(P('x+3'), P('x-3')))).toBe('x² − 9');
    expect(peq(P('(x+5/2)^2'), P('x^2+5x+25/4'))).toBe(true);
  });
  it('integers (B.5)', () => {
    const cases: [string, number][] = [['2+(-7)', -5], ['-6+4', -2], ['4-7', -3], ['-6-(-2)', -4], ['3-(-2)', 5], ['-3-(-8)', 5], ['(-2)(-3)', 6], ['-12/(-3)', 4], ['11*12', 132], ['13*12', 156], ['23+(-15)', 8], ['100+(-37)', 63]];
    for (const [e, v] of cases) expect(peq(P(e), poly(v))).toBe(true);
  });
});

describe('parser', () => {
  it('parses forms', () => {
    expect(parseExpr('(x+2)(x+4)')!.forms.has('factored')).toBe(true);
    expect(parseExpr('x^2+6x+8')!.forms.has('expanded')).toBe(true);
    expect(parseExpr('x²−5x+6')!.forms.has('expanded')).toBe(true);
    expect(parseExpr('3(x+1)')!.forms.has('factored')).toBe(true);
    expect(peq(parseExpr('1 + x')!.p, P('x+1'))).toBe(true);
  });
  it('parses solved answers', () => {
    expect(parseSolved('x = -3')).toEqual(rat(-3));
    expect(parseSolved('4 = x')).toEqual(rat(4));
    expect(parseSolved('−7')).toEqual(rat(-7));
  });
  it('parses root sets', () => {
    expect(sameRoots(parseRoots('x = 1 or x = -7')!, parseRoots('-7, 1')!)).toBe(true);
    expect(sameRoots(parseRoots('-1 ± √5')!, parseRoots('-1+√5, -1-√5')!)).toBe(true);
    expect(sameRoots(parseRoots('-4 ± √12')!, parseRoots('-4 ± 2√3')!)).toBe(true);
    expect(surdStr(parseRoots('-5+√17')![0])).toBe('−5 + √17');
  });
  it('typed validator respects form', () => {
    expect(typedOk('(x+2)(x+4)', 'x^2+6x+8', 'factored')).toBe(true);
    expect(typedOk('x^2+6x+8', 'x^2+6x+8', 'factored')).toBe(false);
  });
  it('round-trips format/parse', () => {
    fc.assert(
      fc.property(fc.integer({ min: -9, max: 9 }), fc.integer({ min: -9, max: 9 }), fc.integer({ min: -9, max: 9 }), (a, b, c) => {
        const p = poly(c, b, a);
        expect(peq(parseExpr(fmtPoly(p))!.p, p)).toBe(true);
      }),
    );
  });
});

describe('mat', () => {
  it('zero pairs: 4 − 7', () => {
    let ws: WS = makeMat(units(4), 12, 6);
    ws = ok(apply(ws, { type: 'addZeroPair', kind: 'unit', count: 3 }));
    expect(peq(wsValue(ws), poly(4))).toBe(true);
    if (ws.t !== 'mat') throw 0;
    const pos = ws.tiles.filter((t) => t.sign > 0).slice(0, 7).map((t) => t.id);
    ws = ok(apply(ws, { type: 'remove', ids: pos }));
    expect(peq(wsValue(ws), poly(-3))).toBe(true);
  });
  it('refuses to pair unlike tiles', () => {
    const ws = makeMat([...units(-1), ...xs(1)], 12, 6);
    const [a, b] = ws.tiles;
    const r = apply(ws, { type: 'pair', a: a.id, b: b.id });
    expect('err' in r && r.err).toBe('err.unlike');
  });
  const tileArb = fc.record({ kind: fc.constantFrom<Kind>('unit', 'x', 'x2'), sign: fc.constantFrom<Sign>(1, -1) });
  it('property: zero pairs preserve value; flip-all negates; clear leaves simplified', () => {
    fc.assert(
      fc.property(fc.array(tileArb, { maxLength: 14 }), fc.constantFrom<Kind>('unit', 'x', 'x2'), (specs, k) => {
        const ws = makeMat(specs, 30, 20);
        const v = wsValue(ws);
        const z = ok(apply(ws, { type: 'addZeroPair', kind: k, count: 2 }));
        expect(peq(wsValue(z), v)).toBe(true);
        const f = ok(apply(ws, { type: 'flipAll' }));
        expect(peq(wsValue(f), pneg(v))).toBe(true);
        const ff = ok(apply(f, { type: 'flipAll' }));
        expect(peq(wsValue(ff), v)).toBe(true);
        const c = clearZeroPairs((z as { tiles: Tile[] }).tiles);
        expect(isSimplified(c.tiles)).toBe(true);
        expect(peq(tilesValue(c.tiles), v)).toBe(true);
      }),
    );
  });
});

describe('frame', () => {
  it('cell table', () => {
    expect(cellKind('X', 'X')).toBe('x2');
    expect(cellKind('1', 'X')).toBe('x');
    expect(cellKind('T', 'T')).toBe('hundred');
    expect(cellKind('H', 'H')).toBe('quarter');
  });
  function fillMultiply(left: { kind: Kind; sign: Sign }[], top: { kind: Kind; sign: Sign }[]): Builder {
    let b = builderFromEdges(left, top);
    for (let r = 0; r < b.rows.length; r++)
      for (let c = 0; c < b.cols.length; c++) {
        const nb = placeCell(b, cellKind(b.rows[r], b.cols[c])!, (b.rowSigns[r]! * b.colSigns[c]!) as Sign, r, c);
        if (typeof nb === 'string') throw new Error(nb);
        b = nb;
      }
    return b;
  }
  it('property: frame product = left × top', () => {
    const edge = fc.record({ x: fc.integer({ min: 0, max: 1 }), xs: fc.constantFrom<Sign>(1, -1), u: fc.integer({ min: -4, max: 4 }) });
    fc.assert(
      fc.property(edge, edge, (a, b) => {
        const mk = (e: typeof a) => [...(e.x ? [{ kind: 'x' as Kind, sign: e.xs }] : []), ...units(e.u)];
        const L = mk(a);
        const T = mk(b);
        if (!L.length || !T.length) return;
        const B = fillMultiply(L, T);
        expect(frameValid(B)).toBe(true);
        expect(peq(builderValue(B), pmul(edgePoly(B, 'left')!, edgePoly(B, 'top')!))).toBe(true);
      }),
    );
  });
  it('factor x² + 2x − 8 with zero pairs: signs solve to (x − 2)(x + 4)', () => {
    let b = emptyBuilder();
    const put = (k: Kind, s: Sign, r: number | 'new', c: number | 'new') => {
      const nb = placeCell(b, k, s, r, c);
      if (typeof nb === 'string') throw new Error(nb);
      b = nb;
    };
    put('x2', 1, 'new', 'new');
    for (let i = 0; i < 4; i++) put('x', 1, 0, 'new');
    for (let i = 0; i < 2; i++) put('x', -1, 'new', 0);
    for (let r = 1; r <= 2; r++) for (let c = 1; c <= 4; c++) put('unit', -1, r, c);
    expect(isComplete(b)).toBe(true);
    const s = solveSigns(b);
    expect('rows' in s).toBe(true);
    if (!('rows' in s)) return;
    s.rows.forEach((sg, i) => (b = setEdge(b, 'left', i, sg)));
    s.cols.forEach((sg, i) => (b = setEdge(b, 'top', i, sg)));
    expect(frameValid(b)).toBe(true);
    expect(fmtPoly(edgePoly(b, 'left')!)).toBe('x − 2');
    expect(fmtPoly(edgePoly(b, 'top')!)).toBe('x + 4');
  });
  it('square info for (x − 3)²', () => {
    const b = fillMultiply([{ kind: 'x', sign: 1 }, ...units(-3)], [{ kind: 'x', sign: 1 }, ...units(-3)]);
    expect(squareInfo(b)?.h).toEqual(rat(-3));
  });
  it('rejects wrong sizes', () => {
    const b = builderFromEdges([{ kind: 'x', sign: 1 }], [{ kind: 'unit', sign: 1 }]);
    expect(placeCell(b, 'unit', 1, 0, 0)).toBe('err.size');
  });
});

describe('frame cell editing', () => {
  const arrangeWs = (): FrameWS => ({ t: 'frame', mode: 'arrange', b: emptyBuilder(), stock: [{ kind: 'x2', sign: 1, n: 1 }, { kind: 'x', sign: 1, n: 2 }] }) as FrameWS;
  const place = (w: WS, kind: Kind, r: number | 'new', c: number | 'new') => ok(apply(w, { type: 'cellPlace', kind, sign: 1, r, c, from: 'stock' }));
  it('moves a placed x from the right of x² to below it', () => {
    let w: WS = place(arrangeWs(), 'x2', 'new', 'new');
    w = place(w, 'x', 0, 'new'); // right of x²: column of width 1
    let b = (w as FrameWS).b;
    expect(b.cols).toEqual(['X', '1']);
    w = ok(apply(w, { type: 'cellMove', r: 0, c: 1, toR: 'new', toC: 0 })); // below x²
    b = (w as FrameWS).b;
    expect(b.rows).toEqual(['X', '1']);
    expect(b.cols).toEqual(['X']);
    expect(b.cells['1,0']).toEqual({ kind: 'x', sign: 1 });
  });
  it('rejects a move into a slot the tile does not fit', () => {
    let w: WS = place(arrangeWs(), 'x2', 'new', 'new');
    w = place(w, 'x', 0, 'new');
    w = place(w, 'x', 'new', 0);
    // empty corner cell (1,1) is 1×1: an x tile cannot go there
    expect('err' in apply(w, { type: 'cellMove', r: 0, c: 1, toR: 1, toC: 1 })).toBe(true);
  });
  it('removes selected cells back to the stock and prunes empty rows', () => {
    let w: WS = place(arrangeWs(), 'x2', 'new', 'new');
    w = place(w, 'x', 'new', 0);
    w = ok(apply(w, { type: 'cellsRemove', keys: ['1,0'] }));
    const fw = w as FrameWS;
    expect(fw.b.rows).toEqual(['X']);
    expect(fw.stock.find((x) => x.kind === 'x')?.n).toBe(2);
  });
  it('flips selected cells', () => {
    let w: WS = place(arrangeWs(), 'x2', 'new', 'new');
    w = ok(apply(w, { type: 'cellsFlip', keys: ['0,0'] }));
    expect((w as FrameWS).b.cells['0,0'].sign).toBe(-1);
  });
});

describe('equation', () => {
  it('3x + 2 = x + 6 → 2', () => {
    let ws: WS = makeEq([...xs(3), ...units(2)], [...xs(1), ...units(6)], 26, 8);
    const e = () => ws as EqWS;
    // take x from both
    ws = ok(apply(ws, { type: 'remove', ids: [e().L.find((t) => t.kind === 'x')!.id] }));
    expect(e().netL.length).toBeGreaterThan(0);
    ws = ok(apply(ws, { type: 'remove', ids: [e().R.find((t) => t.kind === 'x')!.id] }));
    expect(e().netL.length).toBe(0);
    const lu = e().L.filter((t) => t.kind === 'unit').map((t) => t.id);
    ws = ok(apply(ws, { type: 'remove', ids: lu }));
    ws = ok(apply(ws, { type: 'remove', ids: e().R.slice(0, 2).map((t) => t.id) }));
    ws = ok(apply(ws, { type: 'share', k: 2 }));
    expect(solvedValue(e())).toEqual(rat(2));
    expect(check({ type: 'solved', v: '2' }, ws, {})).toBe(true);
  });
  it('zero pairs on one side keep balance; share needs even counts', () => {
    let ws: WS = makeEq([...xs(1), ...units(4)], units(1), 26, 8);
    ws = ok(apply(ws, { type: 'addZeroPair', kind: 'unit', count: 3, side: 'R' }));
    expect((ws as EqWS).netR.length).toBe(0);
    const r = apply(makeEq([...xs(2), ...units(1)], units(7), 26, 8), { type: 'share', k: 2 });
    expect('err' in r).toBe(true);
  });
  it('flip side is pending until both flipped', () => {
    let ws: WS = makeEq(xs(-1), units(4), 26, 8);
    ws = ok(apply(ws, { type: 'flipSide', side: 'L' }));
    expect('err' in apply(ws, { type: 'place', kind: 'unit', sign: 1, side: 'L' })).toBe(true);
    ws = ok(apply(ws, { type: 'flipSide', side: 'R' }));
    expect(solvedValue(ws as EqWS)).toEqual(rat(-4));
  });
  it('property: balanced moves preserve the solution', () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 4 }), fc.integer({ min: -5, max: 5 }), fc.integer({ min: -6, max: 6 }), fc.array(fc.integer({ min: -3, max: 3 }), { maxLength: 4 }), (a, sol, b, moves) => {
        const c = a * sol + b;
        let ws: WS = makeEq([...xs(a), ...units(b)], units(c), 40, 12);
        for (const m of moves) {
          if (!m) continue;
          ws = ok(apply(ws, { type: 'place', kind: 'unit', sign: m > 0 ? 1 : -1, side: 'L', count: Math.abs(m) }));
          ws = ok(apply(ws, { type: 'place', kind: 'unit', sign: m > 0 ? 1 : -1, side: 'R', count: Math.abs(m) }));
        }
        const e = ws as EqWS;
        expect(e.netL.length + e.netR.length).toBe(0);
        // L − R evaluated at sol is 0
        const v = wsValue(ws);
        const atSol = v.reduce((s, cf, i) => s + (cf.n / cf.d) * sol ** i, 0);
        expect(atSol).toBe(0);
      }),
    );
  });
  it('complete the square and find the side: x² + 6x = 7', () => {
    let ws: WS = makeEq([{ kind: 'x2', sign: 1 }, ...xs(6)], units(7), 30, 12);
    const run = (c: Cmd) => (ws = ok(apply(ws, c)));
    run({ type: 'arrange', side: 'L', on: true });
    run({ type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' });
    for (let i = 0; i < 3; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' });
    for (let i = 0; i < 3; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 'new', c: 0, from: 'stock' });
    for (let r = 1; r <= 3; r++) for (let c = 1; c <= 3; c++) run({ type: 'cellPlace', kind: 'unit', sign: 1, r, c, from: 'tray' });
    expect((ws as EqWS).netL.length).toBeGreaterThan(0);
    run({ type: 'place', kind: 'unit', sign: 1, side: 'R', count: 9 });
    expect(lockedSquare(ws as EqWS)?.h).toEqual(rat(3));
    run({ type: 'findSide' });
    const e = ws as EqWS;
    expect(e.otherBranch).toBe('x + 3 = −4');
    expect(peq(tilesValue(e.L), P('x+3'))).toBe(true);
    expect(peq(tilesValue(e.R), poly(4))).toBe(true);

    // the second case can be put on the board and solved with tiles: x + 3 = −4 → x = −7
    run({ type: 'showCase', sign: -1 });
    expect((ws as EqWS).cases?.cur).toBe(-1);
    expect(peq(tilesValue((ws as EqWS).R), poly(-4))).toBe(true);
    run({ type: 'place', kind: 'unit', sign: -1, side: 'L', count: 3 });
    run({ type: 'place', kind: 'unit', sign: -1, side: 'R', count: 3 });
    const w = ws as EqWS;
    for (const u of w.L.filter((t) => t.kind === 'unit' && t.sign === 1)) {
      const neg = (ws as EqWS).L.find((t) => t.kind === 'unit' && t.sign === -1)!;
      run({ type: 'pair', a: u.id, b: neg.id });
    }
    expect(solvedValue(ws as EqWS)).toEqual(rat(-7));
  });
  it('find the side shows both cases when the side is not a whole number', () => {
    let ws: WS = makeEq([{ kind: 'x2', sign: 1 }], units(5), 30, 12);
    ws = ok(apply(ws, { type: 'arrange', side: 'L', on: true }));
    ws = ok(apply(ws, { type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' }));
    ws = ok(apply(ws, { type: 'findSide' }));
    expect((ws as EqWS).cases).toMatchObject({ k: 5, cur: 0 });
  });
  it('find the side refuses a negative square', () => {
    let ws: WS = makeEq([{ kind: 'x2', sign: 1 }], units(-3), 30, 12);
    ws = ok(apply(ws, { type: 'arrange', side: 'L', on: true }));
    ws = ok(apply(ws, { type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' }));
    const r = apply(ws, { type: 'findSide' });
    expect('err' in r && r.err).toBe('err.negSquare');
  });
});

describe('frame workspace validators', () => {
  it('divide (x² + 3x − 4) ÷ (x − 1) needs an extra zero pair', () => {
    let ws: WS = {
      t: 'frame',
      mode: 'divide',
      b: builderFromEdges([{ kind: 'x', sign: 1 }, { kind: 'unit', sign: -1 }], null),
      stock: [{ kind: 'x2', sign: 1, n: 1 }, { kind: 'x', sign: 1, n: 3 }, { kind: 'unit', sign: -1, n: 4 }],
    } as FrameWS;
    const run = (c: Cmd) => (ws = ok(apply(ws, c)));
    run({ type: 'stockZeroPair', kind: 'x' });
    run({ type: 'cellPlace', kind: 'x2', sign: 1, r: 0, c: 'new', from: 'stock' });
    for (let i = 0; i < 4; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' });
    run({ type: 'cellPlace', kind: 'x', sign: -1, r: 1, c: 0, from: 'stock' });
    for (let c = 1; c <= 4; c++) run({ type: 'cellPlace', kind: 'unit', sign: -1, r: 1, c, from: 'stock' });
    // the top edge is measured from the finished rectangle, nothing to build by hand
    expect(check({ type: 'frameValid' }, ws, {})).toBe(true);
    expect(check({ type: 'usesAll', p: 'x^2+3x-4' }, ws, {})).toBe(true);
    expect(check({ type: 'frameEdges', a: 'x-1', b: 'x+4' }, ws, {})).toBe(true);
  });
});

describe('arranged square signs', () => {
  const build = (cells: [number, number, Kind, Sign][]) => {
    const b: Builder = { rows: ['X', '1', '1'], cols: ['X', '1', '1'], cells: {}, rowSigns: [null, null, null], colSigns: [null, null, null], fixedRows: false, fixedCols: false };
    for (const [r, c, kind, sign] of cells) b.cells[r + ',' + c] = { kind, sign };
    return b;
  };
  const edges = (s: Sign): [number, number, Kind, Sign][] => [[0, 0, 'x2', 1], [0, 1, 'x', s], [0, 2, 'x', s], [1, 0, 'x', s], [2, 0, 'x', s]];
  const corner = (s: Sign): [number, number, Kind, Sign][] => [[1, 1, 'unit', s], [1, 2, 'unit', s], [2, 1, 'unit', s], [2, 2, 'unit', s]];
  it('flags red corner units under red strips (x² − 4x − 4)', () => {
    const b = build([...edges(-1), ...corner(-1)]);
    const c = signClashes(b);
    expect(c.map((x) => x.k).sort()).toEqual(['1,1', '1,2', '2,1', '2,2']);
    expect(c[0]).toMatchObject({ want: 1, rs: -1, cs: -1 });
    expect(squareInfo(b)).toBeNull();
  });
  it('accepts the real square (x − 2)²', () => {
    const b = build([...edges(-1), ...corner(1)]);
    expect(signClashes(b)).toEqual([]);
    expect(squareInfo(b)?.h).toEqual(rat(-2));
  });
});

describe('² key input', () => {
  it('accepts ² after a bracket or x', () => {
    expect(typedOk('(x+1)²', '(x+1)^2', 'factored')).toBe(true);
    expect(typedOk('(x−4)²', '(x-4)^2', 'factored')).toBe(true);
    expect(typedOk('x²−8x+16', '(x-4)^2', 'expanded')).toBe(true);
  });
});

describe('square found wherever x² sits', () => {
  it('(x + 2)² with x² in the bottom-right corner', () => {
    const cells: Record<string, { kind: 'x2' | 'x' | 'unit'; sign: 1 }> = {};
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 3; c++) cells[`${r},${c}`] = { kind: r === 2 && c === 2 ? 'x2' : r === 2 || c === 2 ? 'x' : 'unit', sign: 1 };
    const b = { ...emptyBuilder(), rows: ['1', '1', 'X'], cols: ['1', '1', 'X'], cells } as Builder;
    expect(squareInfo(b)?.h).toEqual(rat(2));
  });
});

describe('frames measure their own sides', () => {
  const factor = (area: Stock[]): WS => ({ t: 'frame', mode: 'factor', b: emptyBuilder(), stock: area }) as FrameWS;
  it('x² + 6x + 8: 4 strips right, 2 below gives (x + 2)(x + 4)', () => {
    let ws = factor([{ kind: 'x2', sign: 1, n: 1 }, { kind: 'x', sign: 1, n: 6 }, { kind: 'unit', sign: 1, n: 8 }]);
    const run = (c: Cmd) => (ws = ok(apply(ws, c)));
    run({ type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' });
    for (let i = 0; i < 4; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' });
    for (let i = 0; i < 2; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 'new', c: 0, from: 'stock' });
    expect(check({ type: 'frameEdges', a: 'x+2', b: 'x+4' }, ws, {})).toBe(false);
    for (let r = 1; r <= 2; r++) for (let c = 1; c <= 4; c++) run({ type: 'cellPlace', kind: 'unit', sign: 1, r, c, from: 'stock' });
    expect(check({ type: 'frameValid' }, ws, {})).toBe(true);
    expect(check({ type: 'frameEdges', a: 'x+2', b: 'x+4' }, ws, {})).toBe(true);
  });
  it('x² + 6x + 8 as 3 and 3 leaves one hole and no sides', () => {
    let ws = factor([{ kind: 'x2', sign: 1, n: 1 }, { kind: 'x', sign: 1, n: 6 }, { kind: 'unit', sign: 1, n: 8 }]);
    const run = (c: Cmd) => (ws = ok(apply(ws, c)));
    run({ type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' });
    for (let i = 0; i < 3; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' });
    for (let i = 0; i < 3; i++) run({ type: 'cellPlace', kind: 'x', sign: 1, r: 'new', c: 0, from: 'stock' });
    let n = 0;
    for (let r = 1; r <= 3; r++) for (let c = 1; c <= 3; c++) if (n++ < 8) run({ type: 'cellPlace', kind: 'unit', sign: 1, r, c, from: 'stock' });
    const b = (ws as FrameWS).b;
    expect(holeCount(b)).toBe(1);
    expect(edgePoly(b, 'top')).toBeNull();
  });
  it('a given edge cannot be rebuilt by hand', () => {
    const ws: WS = { t: 'frame', mode: 'divide', b: builderFromEdges([{ kind: 'unit', sign: 1 }], null), stock: [] } as FrameWS;
    expect('err' in apply(ws, { type: 'edgeSet', edge: 'top', i: 0, sign: 1 })).toBe(true);
  });
});
