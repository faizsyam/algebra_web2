import type { WS } from '../engine/commands';
import { check } from '../engine/validators';
import type { Puzzle, Step } from './types';

/**
 * How many guided steps are reached. Never goes back. A later step that holds now implies the earlier
 * ones (the learner may take a shortcut or do two steps in one move), so progress jumps to it, unless that
 * step's check already held on the starting board (then it says nothing about what the learner did).
 */
export function stepProgress(steps: Step[], ws: WS, cur: number, init: WS): number {
  let n = cur;
  for (let k = steps.length; k > n; k--) {
    if (steps[k - 1].done(ws) && !steps[k - 1].done(init)) {
      n = k;
      break;
    }
  }
  while (n < steps.length && steps[n].done(ws)) n++;
  return n;
}

/** Puzzles that finish by themselves (guided steps, nothing to type or press). */
export function isAutoPuzzle(pz: Puzzle): boolean {
  return !!pz.steps && !pz.answer && !pz.choice && !pz.tools.some((t) => t === 'impossible' || t === 'noX' || t === 'everyX' || t === 'noReal');
}

/** An auto puzzle is solved when every step is reached, or when its own validators all pass on a changed board. */
export function autoSolved(pz: Puzzle, ws: WS, reached: number, changed: boolean): boolean {
  if (!pz.steps) return false;
  if (reached >= pz.steps.length) return true;
  return changed && pz.validators.length > 0 && pz.validators.every((v) => check(v, ws, {}));
}
