import { describe, expect, it } from 'vitest';
import { UNITS } from '../content';
import { runCheck } from './feedback';

const all = Object.values(UNITS).flatMap((u) => [...u.lessons.flatMap((l) => l.puzzles), ...u.challenge]);
const byId = (id: string) => all.find((p) => p.id === id)!;
const check = (id: string, typed: string) => runCheck(byId(id), byId(id).ws(), { typed });

describe('wrong answers to "type all solutions" say what to do next', () => {
  it('names the right one and the equation that gives the other', () => {
    expect(check('s4.l5.d1', 'x=1,x=-1')).toMatchObject({ key: 'fb.rootOneBad', params: { ok: '1', bad: '−1', eq: 'x + 3 = −4' } });
    expect(check('s4.l5.d1', '1')).toMatchObject({ key: 'fb.rootOneMore', params: { eq: 'x + 3 = −4' } });
    expect(check('s4.l5.m1', '-1+√5')).toMatchObject({ key: 'fb.rootOneMore', params: { eq: 'x + 1 = −√5' } });
  });
  it('every quadratic level gives a specific message, never the generic one', () => {
    for (const p of all.filter((p) => p.type === 'solveQuadratic'))
      for (const typed of ['100', 'x=', '100,-100']) {
        const r = runCheck(p, p.ws(), { typed });
        if (!r.ok) expect(r.key, p.id).not.toBe('fb.typed');
      }
  });
});
