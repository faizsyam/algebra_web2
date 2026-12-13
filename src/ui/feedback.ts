import { WS, isPending, solvedValue, stockCount, wsValue } from '../engine/commands';
import { edgesComplete, isComplete, signErrors } from '../engine/frame';
import { isSimplified } from '../engine/mat';
import { P, parseExpr, parseRoots, parseSolved } from '../engine/parse';
import { Poly, P0, fmtPoly, isZeroP, padd, peq, pneg, pscale } from '../engine/poly';
import { ratStr, req, surdKey } from '../engine/rational';
import { KIND_VALUE, Kind } from '../engine/tiles';
import { AnswerState, Validator, check, diffKinds } from '../engine/validators';
import type { Puzzle } from '../content/types';

export type CheckResult =
  | { ok: true }
  | { ok: false; key: string; params?: Record<string, string | number>; highlight?: Kind[]; badCells?: Set<string> };

function goalOf(v: Validator): Poly | null {
  if (v.type === 'value' || v.type === 'simplest' || v.type === 'distinct' || v.type === 'usesAll') return P(v.p);
  if (v.type === 'exact') return v.tiles.reduce<Poly>((s, t) => padd(s, pscale(KIND_VALUE[t.kind], t.sign * t.n)), P0);
  return null;
}

/** Validate on Check and pick one targeted message (§8.4: first matching rule wins). */
export function runCheck(pz: Puzzle, ws: WS, ans: AnswerState): CheckResult {
  if (pz.impossible) return ans.impossible ? { ok: true } : { ok: false, key: 'fb.impossibleCheck' };
  if (ans.impossible) return { ok: false, key: 'fb.notImpossible' };
  if (ws.t === 'eq' && isPending(ws)) return { ok: false, key: 'fb.pending' };

  for (const v of pz.validators) {
    if (check(v, ws, ans)) continue;
    const goal = goalOf(v);
    const zone = 'zone' in v ? v.zone : undefined;
    if (goal) {
      const cur = wsValue(ws, zone);
      if (v.type === 'simplest' && peq(cur, goal)) return { ok: false, key: 'fb.F1' };
      if (v.type === 'usesAll' && ws.t === 'frame' && stockCount(ws.stock)) return { ok: false, key: 'fb.F7' };
      if (v.type === 'exact' && peq(cur, goal)) return { ok: false, key: 'fb.value', params: { cur: fmtPoly(cur), goal: fmtPoly(goal) } };
      if (!isZeroP(cur) && peq(cur, pneg(goal))) return { ok: false, key: 'fb.F2', highlight: diffKinds(goal, cur) };
      const d = diffKinds(goal, cur);
      if (d.length === 1 && !(ws.t === 'mat' && !isSimplified(ws.tiles) && false)) return { ok: false, key: `fb.F3.${d[0]}`, highlight: d };
      return { ok: false, key: 'fb.value', params: { cur: fmtPoly(cur), goal: fmtPoly(goal) }, highlight: d };
    }
    switch (v.type) {
      case 'tileCount':
        return { ok: false, key: 'fb.tileCount', params: { n: v.n } };
      case 'frameValid':
        if (ws.t !== 'frame') break;
        if (!isComplete(ws.b)) return { ok: false, key: 'fb.F6' };
        if (!edgesComplete(ws.b)) return { ok: false, key: 'fb.F6b' };
        return { ok: false, key: 'fb.F5', badCells: new Set(signErrors(ws.b)) };
      case 'frameEdges':
        return { ok: false, key: 'fb.edges' };
      case 'square':
        return { ok: false, key: 'fb.square' };
      case 'solved':
        return { ok: false, key: 'fb.F8' };
      case 'typed': {
        if (!ans.typed?.trim()) return { ok: false, key: 'fb.typedEmpty' };
        if (v.form === 'solved' && ws.t === 'eq') {
          const s = solvedValue(ws);
          const tv = parseSolved(ans.typed);
          if (s && tv && !req(s, tv)) return { ok: false, key: 'fb.F9', params: { a: ratStr(s), b: ratStr(tv) } };
        }
        const e = parseExpr(ans.typed);
        if (e && peq(e.p, P(v.p)) && v.form) return { ok: false, key: 'fb.F10', params: { form: `form.${v.form}` } };
        return { ok: false, key: 'fb.typed' };
      }
      case 'roots': {
        if (v.set === 'none') return { ok: false, key: 'fb.noSolution' };
        if (ans.noSolution) return { ok: false, key: 'fb.noSolution' };
        if (!ans.typed?.trim()) return { ok: false, key: 'fb.typedEmpty' };
        const got = parseRoots(ans.typed) ?? [];
        const want = new Set((parseRoots(v.set.join(',')) ?? []).map(surdKey));
        if (got.length && got.every((g) => want.has(surdKey(g))) && got.length < want.size) return { ok: false, key: 'fb.F11' };
        return { ok: false, key: 'fb.typed' };
      }
      case 'choice':
        return { ok: false, key: ans.choice ? 'fb.choice' : 'fb.choiceEmpty' };
    }
    return { ok: false, key: 'fb.generic' };
  }
  return { ok: true };
}
