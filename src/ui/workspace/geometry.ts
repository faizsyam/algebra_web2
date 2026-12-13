import type { Builder } from '../../engine/frame';
import { lenSize } from '../../engine/tiles';

export interface BGeom {
  ox: number;
  oy: number;
  rowY: number[];
  colX: number[];
  totalW: number;
  totalH: number;
  W: number;
  H: number;
  growR: boolean;
  growC: boolean;
}

export const EDGE_T = 1;
export const GAP = 0.25;
export const PAD = 0.4;

/** Layout of a rectangle builder: interior origin, row/col offsets and overall size (u). */
export function builderGeom(b: Builder, X: number, edges: boolean, interactive = true): BGeom {
  const ox = edges ? PAD + EDGE_T + GAP : PAD;
  const oy = edges ? PAD + EDGE_T + GAP : PAD;
  const rowY: number[] = [];
  let y = 0;
  for (const r of b.rows) {
    rowY.push(y);
    y += lenSize(r, X);
  }
  const colX: number[] = [];
  let x = 0;
  for (const c of b.cols) {
    colX.push(x);
    x += lenSize(c, X);
  }
  const growC = interactive && !b.fixedCols;
  const growR = interactive && !b.fixedRows;
  const empty = !b.rows.length && !b.cols.length;
  const totalW = x;
  const totalH = y;
  const W = ox + Math.max(totalW, empty ? 2 : 0) + (growC ? GAP + 1.2 : 0) + PAD;
  const H = oy + Math.max(totalH, empty ? 2 : 0) + (growR ? GAP + 1.2 : 0) + PAD;
  return { ox, oy, rowY, colX, totalW, totalH, W, H, growR, growC };
}
