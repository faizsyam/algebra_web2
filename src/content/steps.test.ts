import { describe, expect, it } from 'vitest';
import { Cmd, WS, apply } from '../engine/commands';
import { UNITS } from './index';
import { autoSolved, isAutoPuzzle, stepProgress } from './steps';
import type { Puzzle } from './types';

const all: Puzzle[] = [];
for (const u of Object.values(UNITS)) {
  for (const l of u.lessons) all.push(...l.puzzles);
  all.push(...u.challenge, ...u.testOutPool);
}
const byId = (id: string) => all.find((p) => p.id === id)!;

function run(ws: WS, cmds: (Cmd | ((ws: WS) => Cmd))[]): WS {
  for (const c of cmds) {
    const o = apply(ws, typeof c === 'function' ? c(ws) : c);
    if ('err' in o) throw new Error(o.err);
    ws = o.ws;
  }
  return ws;
}
/** What the player decides after this board: steps reached and whether the puzzle finishes. */
function finishes(pz: Puzzle, ws: WS, init: WS) {
  const n = stepProgress(pz.steps!, ws, 0, init);
  return autoSolved(pz, ws, n, true);
}
const unitIds = (ws: WS, sign: 1 | -1, n: number) => (ws.t === 'mat' ? ws.tiles.filter((t) => t.kind === 'unit' && t.sign === sign).slice(0, n).map((t) => t.id) : []);

describe('auto-finishing puzzles', () => {
  const autos = all.filter(isAutoPuzzle);

  it('there are auto puzzles to check', () => {
    expect(autos.length).toBeGreaterThan(15);
  });

  it.each(autos.map((p) => [p.id, p] as const))('%s is not already finished on the starting board', (_, pz) => {
    const init = pz.ws();
    expect(stepProgress(pz.steps!, init, 0, init)).toBeLessThan(pz.steps!.length);
    expect(autoSolved(pz, init, 0, true)).toBe(false);
  });

  it.each(autos.map((p) => [p.id, p] as const))('%s has a final step that can be met', (_, pz) => {
    expect(pz.steps!.at(-1)!.done.toString().replace(/\s/g, '')).not.toBe('()=>false');
  });
});

describe('shortcuts still finish', () => {
  it('1.1: dropping all five tiles at once', () => {
    const pz = byId('s1.l1.d1');
    const init = pz.ws();
    expect(finishes(pz, run(init, [{ type: 'place', kind: 'unit', sign: 1, count: 5 }]), init)).toBe(true);
  });

  it('1.5: four zero pairs instead of three, then take 7 yellow', () => {
    const pz = byId('s1.l5.d3');
    const init = pz.ws();
    const ws = run(init, [{ type: 'addZeroPair', kind: 'unit', count: 4 }, (w) => ({ type: 'remove', ids: unitIds(w, 1, 7) })]);
    expect(finishes(pz, ws, init)).toBe(true);
  });

  it('1.8: building 132 straight from hundreds, tens and units', () => {
    const pz = byId('s1.l8.d1');
    const init = pz.ws();
    const ws = run(init, [
      { type: 'place', kind: 'hundred', sign: 1 },
      { type: 'place', kind: 'ten', sign: 1, count: 3 },
      { type: 'place', kind: 'unit', sign: 1, count: 2 },
    ]);
    expect(finishes(pz, ws, init)).toBe(true);
  });

  it('2.8: a smaller rectangle with tiles left over does not finish', () => {
    const pz = byId('s2.l8.d1');
    const init = pz.ws();
    const ws = run(init, [
      { type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' },
      ...[0, 1, 2].map(() => ({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' }) as Cmd),
    ]);
    expect(finishes(pz, ws, init)).toBe(false);
  });

  it('2.8: 4 strips right, 2 below and the 8 units finishes', () => {
    const pz = byId('s2.l8.d1');
    const init = pz.ws();
    const cmds: Cmd[] = [{ type: 'cellPlace', kind: 'x2', sign: 1, r: 'new', c: 'new', from: 'stock' }];
    for (let i = 0; i < 4; i++) cmds.push({ type: 'cellPlace', kind: 'x', sign: 1, r: 0, c: 'new', from: 'stock' });
    for (let i = 0; i < 2; i++) cmds.push({ type: 'cellPlace', kind: 'x', sign: 1, r: 'new', c: 0, from: 'stock' });
    for (let r = 1; r <= 2; r++) for (let c = 1; c <= 4; c++) cmds.push({ type: 'cellPlace', kind: 'unit', sign: 1, r, c, from: 'stock' });
    expect(finishes(pz, run(init, cmds), init)).toBe(true);
  });

  it('steps already true at the start are not skipped to', () => {
    const pz = byId('s3.l2.d1');
    const init = pz.ws();
    expect(stepProgress(pz.steps!, init, 0, init)).toBe(0);
  });
});
