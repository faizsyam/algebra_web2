import { Cls, EqWS, Note, WS, lockedSquare, stockValue } from './commands';
import { builderValue } from './frame';
import { Tile, countTiles } from './mat';
import { fmtPoly, padd, poly } from './poly';
import { rat, ratStr } from './rational';
import { KINDS, KIND_VALUE, Kind } from './tiles';

/** Notation for a set of tiles, unsimplified: "7 + (−3)", "2x + 3 + (−3)". TeX output. */
export function fmtTiles(tiles: readonly Tile[]): string {
  const c = countTiles(tiles);
  const parts: string[] = [];
  const order: Kind[] = KINDS;
  // merge ten/hundred into constants visually as their own terms
  for (const k of order) {
    const e = c[k];
    if (!e) continue;
    const term = (n: number) => fmtPoly(KIND_VALUE[k].map((r) => rat(r.n * n, r.d)), true);
    if (e.pos) parts.push(term(e.pos));
    if (e.neg) parts.push(parts.length ? `(${term(-e.neg)})` : term(-e.neg));
  }
  return parts.length ? parts.join(' + ') : '0';
}

export function fmtSide(ws: EqWS, side: 'L' | 'R'): string {
  const tiles = side === 'L' ? ws.L : ws.R;
  if (ws.arr?.side === side) {
    const sq = lockedSquare(ws);
    if (sq) return sq.h.n === 0 ? 'x^{2}' : `(${fmtPoly(poly(sq.h, 1), true)})^{2}`;
    const v = padd(builderValue(ws.arr.b), stockValue(ws.arr.stock));
    return fmtPoly(v, true);
  }
  return fmtTiles(tiles);
}

export function notation(ws: WS): string {
  if (ws.t === 'mat') return fmtTiles(ws.tiles);
  if (ws.t === 'frame') return fmtPoly(builderValue(ws.b), true);
  const eq = `${fmtSide(ws, 'L')} = ${fmtSide(ws, 'R')}`;
  return eq;
}

export interface Entry {
  ws: WS;
  cls: Cls;
  note?: Note;
}
export interface Line {
  tex: string;
  notes: Note[];
  idx: number;
}

const balanced = (ws: WS) => ws.t !== 'eq' || (ws.flipPending === null && ws.netL.length === 0 && ws.netR.length === 0);

/** §6.5: committed states only; merge runs of value-neutral moves. */
export function transcript(hist: readonly Entry[], upto: number, firstTex?: string): Line[] {
  const lines: Line[] = [{ tex: firstTex ?? notation(hist[0].ws), notes: [], idx: 0 }];
  let pendingNotes: Note[] = [];
  for (let i = 1; i <= upto && i < hist.length; i++) {
    const e = hist[i];
    if (e.cls === 'silent' && !e.note) continue;
    if (e.note) pendingNotes.push(e.note);
    if (!balanced(e.ws)) continue;
    const tex = notation(e.ws) + (e.ws.t === 'eq' && e.ws.otherBranch ? ` \\;\\text{or}\\; ${e.ws.otherBranch.replace(/−/g, '-')}` : '');
    const prev = lines[lines.length - 1];
    const merged = mergeNotes(pendingNotes);
    pendingNotes = [];
    if (prev.tex === tex) {
      prev.notes = mergeNotes([...prev.notes, ...merged]);
      prev.idx = i;
      continue;
    }
    if (e.cls === 'neutral' && prev.idx > 0 && hist[prev.idx].cls === 'neutral' && prev.notes.length && merged.length && prev.notes[0].key === merged[0].key) {
      prev.tex = tex;
      prev.notes = mergeNotes([...prev.notes, ...merged]);
      prev.idx = i;
      continue;
    }
    lines.push({ tex, notes: merged, idx: i });
  }
  return lines;
}

function mergeNotes(notes: Note[]): Note[] {
  const out: Note[] = [];
  for (const n of notes) {
    const last = out[out.length - 1];
    if (last && last.key === n.key && (n.key === 'note.pairs' || n.key === 'note.addedPairs')) last.n = (last.n ?? 1) + (n.n ?? 1);
    else if (last && last.key === n.key && n.key === 'note.placed') {
      last.n = (last.n ?? 1) + (n.n ?? 1);
      last.p = undefined;
    } else if (last && last.key === n.key && n.key === 'note.removed') {
      last.n = (last.n ?? 1) + (n.n ?? 1);
      last.p = undefined;
    } else out.push({ ...n });
  }
  return out.slice(-2);
}

export const texNum = (r: { n: number; d: number }) => ratStr(r as never, true);
