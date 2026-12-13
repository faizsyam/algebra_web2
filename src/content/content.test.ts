import { describe, expect, it } from 'vitest';
import { UNITS } from './index';
import { askFor } from './ask';
import type { Puzzle } from './types';

const all: { where: string; p: Puzzle }[] = [];
for (const u of Object.values(UNITS)) {
  for (const l of u.lessons) for (const p of l.puzzles) all.push({ where: l.num, p });
  for (const p of [...u.challenge, ...u.testOutPool]) all.push({ where: u.id, p });
}
const ANSWER_BUTTONS = ['impossible', 'noX', 'everyX', 'noReal'];

describe('every puzzle says what is expected', () => {
  it('a keypad or answer buttons always come with an explicit question', () => {
    const missing = all
      .filter(({ p }) => p.answer || p.tools.some((t) => ANSWER_BUTTONS.includes(t)))
      .filter(({ p }) => !askFor(p) && !(p.type === 'read' && /\?$/.test(p.text.id.trim())))
      .map(({ where, p }) => `${where} ${p.id}`);
    expect(missing).toEqual([]);
  });
  it('a typed check always has a keypad to type into', () => {
    const noKeypad = all.filter(({ p }) => p.validators.some((v) => v.type === 'typed' || (v.type === 'roots' && v.set !== 'none')) && !p.answer).map(({ p }) => p.id);
    expect(noKeypad).toEqual([]);
  });
  it('no example in a question gives an answer away', () => {
    for (const { p } of all) {
      const q = askFor(p);
      if (q) expect(q.id).not.toMatch(/x = -?\d/);
    }
  });
});
