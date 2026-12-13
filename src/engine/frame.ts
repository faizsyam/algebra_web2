import { P0, Poly, padd, pscale } from './poly';
import { Rat, rat } from './rational';
import { KIND_VALUE, LEN_ORDER, LEN_VALUE, Kind, Len, Sign, cellKind, kindLen, tileFits } from './tiles';

export interface Cell {
  kind: Kind;
  sign: Sign;
}

/**
 * Rectangle builder (§5.6). Rows/cols grow as tiles are placed unless fixed.
 * Multiply mode = rows & cols fixed with signs given. Divide = rows fixed. Factor = nothing fixed.
 */
export interface Builder {
  rows: Len[];
  cols: Len[];
  cells: Record<string, Cell>;
  rowSigns: (Sign | null)[];
  colSigns: (Sign | null)[];
  fixedRows: boolean;
  fixedCols: boolean;
}

export const ck = (r: number, c: number) => `${r},${c}`;

export function emptyBuilder(): Builder {
  return { rows: [], cols: [], cells: {}, rowSigns: [], colSigns: [], fixedRows: false, fixedCols: false };
}

export function builderFromEdges(left: Cell[] | null, top: Cell[] | null): Builder {
  const b = emptyBuilder();
  if (left) {
    b.rows = left.map((t) => kindLen(t.kind)!);
    b.rowSigns = left.map((t) => t.sign);
    b.fixedRows = true;
  }
  if (top) {
    b.cols = top.map((t) => kindLen(t.kind)!);
    b.colSigns = top.map((t) => t.sign);
    b.fixedCols = true;
  }
  return sortBuilder(b);
}

function perm(lens: Len[]): number[] {
  return lens.map((_, i) => i).sort((a, b) => LEN_ORDER[lens[a]] - LEN_ORDER[lens[b]] || a - b);
}

/** Keep X/T rows and cols at the corner, then units, then halves (§5.4 edge order). */
export function sortBuilder(b: Builder): Builder {
  const pr = perm(b.rows);
  const pc = perm(b.cols);
  const invR: number[] = [];
  pr.forEach((old, i) => (invR[old] = i));
  const invC: number[] = [];
  pc.forEach((old, i) => (invC[old] = i));
  const cells: Record<string, Cell> = {};
  for (const [k, v] of Object.entries(b.cells)) {
    const [r, c] = k.split(',').map(Number);
    cells[ck(invR[r], invC[c])] = v;
  }
  return {
    ...b,
    rows: pr.map((i) => b.rows[i]),
    cols: pc.map((i) => b.cols[i]),
    rowSigns: pr.map((i) => b.rowSigns[i] ?? null),
    colSigns: pc.map((i) => b.colSigns[i] ?? null),
    cells,
  };
}

export type Slot = number | 'new';

/** Returns a new builder or an error key. */
export function placeCell(b: Builder, kind: Kind, sign: Sign, r: Slot, c: Slot): Builder | string {
  if (r === 'new' && b.fixedRows) return 'err.size';
  if (c === 'new' && b.fixedCols) return 'err.size';
  const h = r === 'new' ? null : b.rows[r];
  const w = c === 'new' ? null : b.cols[c];
  if (h === undefined || w === undefined) return 'err.size';
  const fit = tileFits(kind, h, w);
  if (!fit) return 'err.size';
  if (r !== 'new' && c !== 'new' && b.cells[ck(r, c)]) return 'err.occupied';
  const nb: Builder = { ...b, rows: [...b.rows], cols: [...b.cols], rowSigns: [...b.rowSigns], colSigns: [...b.colSigns], cells: { ...b.cells } };
  let ri = r as number;
  let ci = c as number;
  if (r === 'new') {
    ri = nb.rows.length;
    nb.rows.push(fit[0]);
    nb.rowSigns.push(null);
  }
  if (c === 'new') {
    ci = nb.cols.length;
    nb.cols.push(fit[1]);
    nb.colSigns.push(null);
  }
  nb.cells[ck(ri, ci)] = { kind, sign };
  return sortBuilder(nb);
}

export function removeCell(b: Builder, r: number, c: number): { b: Builder; cell: Cell } | null {
  const cell = b.cells[ck(r, c)];
  if (!cell) return null;
  const cells = { ...b.cells };
  delete cells[ck(r, c)];
  let nb: Builder = { ...b, cells };
  // prune empty rows / cols that are not fixed
  const rowUsed = (i: number) => nb.cols.some((_, j) => nb.cells[ck(i, j)]);
  const colUsed = (j: number) => nb.rows.some((_, i) => nb.cells[ck(i, j)]);
  if (!nb.fixedRows && !rowUsed(r)) nb = dropIndex(nb, 'row', r);
  if (!nb.fixedCols && !colUsed(c)) nb = dropIndex(nb, 'col', c);
  return { b: nb, cell };
}

/** Drop every empty row / column that is not fixed (after removals and moves). */
export function pruneEmpty(b: Builder): Builder {
  let nb = b;
  if (!nb.fixedRows) for (let r = nb.rows.length - 1; r >= 0; r--) if (!nb.cols.some((_, j) => nb.cells[ck(r, j)])) nb = dropIndex(nb, 'row', r);
  if (!nb.fixedCols) for (let c = nb.cols.length - 1; c >= 0; c--) if (!nb.rows.some((_, i) => nb.cells[ck(i, c)])) nb = dropIndex(nb, 'col', c);
  return nb;
}

/** Remove several cells at once; returns the removed cells. */
export function removeCells(b: Builder, keys: string[]): { b: Builder; cells: Cell[] } {
  const cells = { ...b.cells };
  const gone: Cell[] = [];
  for (const k of keys)
    if (cells[k]) {
      gone.push(cells[k]);
      delete cells[k];
    }
  return { b: pruneEmpty({ ...b, cells }), cells: gone };
}

/** Move a placed cell to another slot (an empty cell or a growth slot). Returns the new builder or an error key. */
export function moveCell(b: Builder, r: number, c: number, tr: Slot, tc: Slot): Builder | string {
  const cell = b.cells[ck(r, c)];
  if (!cell) return 'err.nothing';
  if (tr === r && tc === c) return b;
  const cells = { ...b.cells };
  delete cells[ck(r, c)];
  const nb = placeCell({ ...b, cells }, cell.kind, cell.sign, tr, tc);
  if (typeof nb === 'string') return nb;
  return pruneEmpty(nb);
}

function dropIndex(b: Builder, which: 'row' | 'col', idx: number): Builder {
  const cells: Record<string, Cell> = {};
  for (const [k, v] of Object.entries(b.cells)) {
    let [r, c] = k.split(',').map(Number);
    if (which === 'row') {
      if (r === idx) continue;
      if (r > idx) r--;
    } else {
      if (c === idx) continue;
      if (c > idx) c--;
    }
    cells[ck(r, c)] = v;
  }
  if (which === 'row')
    return { ...b, cells, rows: b.rows.filter((_, i) => i !== idx), rowSigns: b.rowSigns.filter((_, i) => i !== idx) };
  return { ...b, cells, cols: b.cols.filter((_, i) => i !== idx), colSigns: b.colSigns.filter((_, i) => i !== idx) };
}

export function flipCell(b: Builder, r: number, c: number): Builder {
  const cell = b.cells[ck(r, c)];
  if (!cell) return b;
  return { ...b, cells: { ...b.cells, [ck(r, c)]: { ...cell, sign: (cell.sign * -1) as Sign } } };
}

export function flipAllCells(b: Builder): Builder {
  const cells: Record<string, Cell> = {};
  for (const [k, v] of Object.entries(b.cells)) cells[k] = { ...v, sign: (v.sign * -1) as Sign };
  return { ...b, cells };
}

export function setEdge(b: Builder, edge: 'left' | 'top', i: number, sign: Sign | null): Builder {
  if (edge === 'left') {
    const rowSigns = [...b.rowSigns];
    rowSigns[i] = sign;
    return { ...b, rowSigns };
  }
  const colSigns = [...b.colSigns];
  colSigns[i] = sign;
  return { ...b, colSigns };
}

export const cellCount = (b: Builder) => Object.keys(b.cells).length;
export const isComplete = (b: Builder) => b.rows.length > 0 && b.cols.length > 0 && cellCount(b) === b.rows.length * b.cols.length;

export function builderValue(b: Builder): Poly {
  return Object.values(b.cells).reduce<Poly>((s, c) => padd(s, pscale(KIND_VALUE[c.kind], c.sign)), P0);
}

export function edgePoly(b: Builder, edge: 'left' | 'top'): Poly | null {
  const lens = edge === 'left' ? b.rows : b.cols;
  const signs = edge === 'left' ? b.rowSigns : b.colSigns;
  if (!lens.length || signs.some((s) => s === null)) return null;
  return lens.reduce<Poly>((s, l, i) => padd(s, pscale(LEN_VALUE[l], signs[i]!)), P0);
}

export const edgesComplete = (b: Builder) => edgePoly(b, 'left') !== null && edgePoly(b, 'top') !== null;

/** Expected cell (kind, sign) given edges; sign null if an edge sign is missing. */
export function expectedCell(b: Builder, r: number, c: number): { kind: Kind | null; sign: Sign | null } {
  const kind = cellKind(b.rows[r], b.cols[c]);
  const rs = b.rowSigns[r];
  const cs = b.colSigns[c];
  return { kind, sign: rs && cs ? ((rs * cs) as Sign) : null };
}

/** Cells whose sign disagrees with row sign × column sign (edges must be set). */
export function signErrors(b: Builder): string[] {
  const bad: string[] = [];
  for (const [k, v] of Object.entries(b.cells)) {
    const [r, c] = k.split(',').map(Number);
    const e = expectedCell(b, r, c);
    if (e.sign !== null && e.sign !== v.sign) bad.push(k);
  }
  return bad;
}

/**
 * §12.4: solve r_i·c_j = s_ij over the filled cells by BFS. Fixes the first X/T row (else row 0) to +1.
 * Returns signs, or the conflicting cell keys.
 */
export function solveSigns(b: Builder): { rows: Sign[]; cols: Sign[] } | { conflicts: string[] } {
  const R = b.rows.length;
  const C = b.cols.length;
  const rs: (Sign | 0)[] = Array(R).fill(0);
  const cs: (Sign | 0)[] = Array(C).fill(0);
  const conflicts: string[] = [];
  const order = [...Array(R).keys()].sort((a, c) => LEN_ORDER[b.rows[a]] - LEN_ORDER[b.rows[c]] || a - c);
  for (const start of order) {
    if (rs[start]) continue;
    rs[start] = 1;
    const queue: ['r' | 'c', number][] = [['r', start]];
    while (queue.length) {
      const [t, i] = queue.shift()!;
      if (t === 'r') {
        for (let j = 0; j < C; j++) {
          const cell = b.cells[ck(i, j)];
          if (!cell) continue;
          const want = (cell.sign * rs[i]) as Sign;
          if (!cs[j]) {
            cs[j] = want;
            queue.push(['c', j]);
          } else if (cs[j] !== want) conflicts.push(ck(i, j));
        }
      } else {
        for (let r = 0; r < R; r++) {
          const cell = b.cells[ck(r, i)];
          if (!cell) continue;
          const want = (cell.sign * cs[i]) as Sign;
          if (!rs[r]) {
            rs[r] = want;
            queue.push(['r', r]);
          } else if (rs[r] !== want) conflicts.push(ck(r, i));
        }
      }
    }
  }
  if (conflicts.length) return { conflicts: [...new Set(conflicts)] };
  return { rows: rs.map((s) => (s || 1) as Sign), cols: cs.map((s) => (s || 1) as Sign) };
}

/**
 * Arrange mode (no edges built): tiles whose sign cannot match their row × column.
 * With x² in the top-left, a row's sign is read from its tile in column 0 and a column's from its tile in row 0,
 * so e.g. red strips on both sides force a yellow (+) corner. Returns each clashing cell with the sign it should have.
 */
export function signClashes(b: Builder): { k: string; want: Sign; rs: Sign; cs: Sign }[] {
  const x2 = b.cells[ck(0, 0)];
  const out: { k: string; want: Sign; rs: Sign; cs: Sign }[] = [];
  if (!x2 || b.rows[0] !== 'X' || b.cols[0] !== 'X') {
    const r = solveSigns(b);
    if ('conflicts' in r) for (const k of r.conflicts) { const v = b.cells[k]; if (v) out.push({ k, want: (-v.sign) as Sign, rs: 1, cs: 1 }); }
    return out;
  }
  for (const [k, v] of Object.entries(b.cells)) {
    const [r, c] = k.split(',').map(Number);
    if (r === 0 || c === 0) continue;
    const left = b.cells[ck(r, 0)];
    const top = b.cells[ck(0, c)];
    if (!left || !top) continue;
    const rs = (left.sign * x2.sign) as Sign;
    const cs = top.sign;
    const want = (rs * cs) as Sign;
    if (want !== v.sign) out.push({ k, want, rs, cs });
  }
  return out;
}

/**
 * Divide / factor frames: the sides are read off the rectangle, not built by hand. Once the inside is a complete
 * rectangle whose signs agree, every unknown edge gets its sign (row × column = cell). Given edges never change;
 * unknown edges stay empty while the rectangle is incomplete or its signs clash.
 */
export function measureEdges(b: Builder, allUsed = true): Builder {
  const blankR = b.fixedRows ? b.rowSigns : b.rows.map(() => null);
  const blankC = b.fixedCols ? b.colSigns : b.cols.map(() => null);
  // the sides are the answer, so they only appear once every tile is in a complete rectangle
  if (!allUsed || !isComplete(b)) return { ...b, rowSigns: blankR, colSigns: blankC };
  if (b.fixedRows && b.fixedCols) return b;
  if (b.fixedRows) {
    const colSigns = b.cols.map((_, j) => {
      const s = new Set(b.rows.map((_, i) => b.cells[ck(i, j)].sign * (b.rowSigns[i] ?? 1)));
      return s.size === 1 ? ([...s][0] as Sign) : null;
    });
    return { ...b, colSigns };
  }
  const r = solveSigns(b);
  if ('conflicts' in r) return { ...b, rowSigns: blankR, colSigns: blankC };
  return { ...b, rowSigns: r.rows, colSigns: r.cols };
}

/** Empty cells inside the current rectangle (what is still missing to make it whole). */
export const holeCount = (b: Builder) => (b.rows.length && b.cols.length ? b.rows.length * b.cols.length - cellCount(b) : 0);

export function frameValid(b: Builder): boolean {
  if (!isComplete(b) || !edgesComplete(b)) return false;
  for (const [k, v] of Object.entries(b.cells)) {
    const [r, c] = k.split(',').map(Number);
    const e = expectedCell(b, r, c);
    if (e.kind !== v.kind || e.sign !== v.sign) return false;
  }
  return true;
}

/** If the builder is a complete square (x + h)², return h. Rows/cols: one X plus n units. */
export function squareInfo(b: Builder): { h: Rat } | null {
  if (!isComplete(b)) return null;
  const sorted = (l: Len[]) => [...l].sort().join('');
  if (sorted(b.rows) !== sorted(b.cols)) return null;
  // one X and only units on each edge; the x² may sit in any corner of the arrangement
  const xr = b.rows.indexOf('X');
  const xc = b.cols.indexOf('X');
  if (xr < 0 || xc < 0 || b.rows.some((l, i) => i !== xr && l !== '1') || b.cols.some((l, i) => i !== xc && l !== '1')) return null;
  const x2 = b.cells[ck(xr, xc)];
  if (!x2 || x2.sign !== 1) return null;
  const n = b.rows.length - 1;
  let s: Sign | null = null;
  for (const [k, v] of Object.entries(b.cells)) {
    const [r, c] = k.split(',').map(Number);
    if (r === xr && c === xc) continue;
    if (r === xr || c === xc) {
      if (s === null) s = v.sign;
      else if (s !== v.sign) return null;
    } else if (v.sign !== 1) return null;
  }
  return { h: rat(n * (s ?? 1)) };
}

/** First empty cell this tile fits into (tap-to-place). */
export function firstFit(b: Builder, kind: Kind): [Slot, Slot] | null {
  for (let r = 0; r < b.rows.length; r++)
    for (let c = 0; c < b.cols.length; c++) if (!b.cells[ck(r, c)] && cellKind(b.rows[r], b.cols[c]) === kind) return [r, c];
  if (!b.rows.length && !b.cols.length) return ['new', 'new'];
  // try growing
  if (!b.fixedCols) for (let r = 0; r < b.rows.length; r++) if (tileFits(kind, b.rows[r], null)) return [r, 'new'];
  if (!b.fixedRows) for (let c = 0; c < b.cols.length; c++) if (tileFits(kind, null, b.cols[c])) return ['new', c];
  return null;
}
