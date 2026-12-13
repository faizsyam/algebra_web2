import { Poly, poly } from './poly';
import { MINUS, rat } from './rational';

export type Kind = 'unit' | 'ten' | 'hundred' | 'x' | 'x2' | 'halfX' | 'halfUnit' | 'quarter';
export type Sign = 1 | -1;
/** Lengths along a frame edge: X (unknown), T (ten), 1, H (half). */
export type Len = 'X' | 'T' | '1' | 'H';

/** x-strip length in u. Deliberately not a whole number (§5.2). */
export const DEFAULT_X = 3.6;

/** Display / grouping order: big to small. */
export const KINDS: Kind[] = ['x2', 'hundred', 'x', 'ten', 'halfX', 'unit', 'halfUnit', 'quarter'];

export const KIND_VALUE: Record<Kind, Poly> = {
  unit: poly(1),
  ten: poly(10),
  hundred: poly(100),
  x: poly(0, 1),
  x2: poly(0, 0, 1),
  halfX: poly(0, rat(1, 2)),
  halfUnit: poly(rat(1, 2)),
  quarter: poly(rat(1, 4)),
};

export function baseDims(kind: Kind, X: number): { w: number; h: number } {
  switch (kind) {
    case 'unit':
      return { w: 1, h: 1 };
    case 'ten':
      return { w: 10, h: 1 };
    case 'hundred':
      return { w: 10, h: 10 };
    case 'x':
      return { w: X, h: 1 };
    case 'x2':
      return { w: X, h: X };
    case 'halfX':
      return { w: X, h: 0.5 };
    case 'halfUnit':
      return { w: 1, h: 0.5 };
    case 'quarter':
      return { w: 0.5, h: 0.5 };
  }
}

export function dims(kind: Kind, rot: 0 | 1, X: number) {
  const d = baseDims(kind, X);
  return rot ? { w: d.h, h: d.w } : d;
}

export const isStrip = (k: Kind) => k === 'x' || k === 'ten' || k === 'halfX' || k === 'halfUnit';

export const lenSize = (l: Len, X: number) => (l === 'X' ? X : l === 'T' ? 10 : l === '1' ? 1 : 0.5);
export const LEN_VALUE: Record<Len, Poly> = {
  X: poly(0, 1),
  T: poly(10),
  '1': poly(1),
  H: poly(rat(1, 2)),
};
export const LEN_ORDER: Record<Len, number> = { X: 0, T: 0, '1': 1, H: 2 };

const CELL: Record<string, Kind> = {
  '1|1': 'unit',
  '1|X': 'x',
  'X|1': 'x',
  'X|X': 'x2',
  '1|T': 'ten',
  'T|1': 'ten',
  'T|T': 'hundred',
  'H|1': 'halfUnit',
  '1|H': 'halfUnit',
  'X|H': 'halfX',
  'H|X': 'halfX',
  'H|H': 'quarter',
};

/** Appendix B.2: kind of the cell with row height h and column width w. */
export const cellKind = (h: Len, w: Len): Kind | null => CELL[`${h}|${w}`] ?? null;

const LENS: Record<Kind, [Len, Len][]> = {
  unit: [['1', '1']],
  x: [
    ['1', 'X'],
    ['X', '1'],
  ],
  x2: [['X', 'X']],
  ten: [
    ['1', 'T'],
    ['T', '1'],
  ],
  hundred: [['T', 'T']],
  halfUnit: [
    ['H', '1'],
    ['1', 'H'],
  ],
  halfX: [
    ['H', 'X'],
    ['X', 'H'],
  ],
  quarter: [['H', 'H']],
};

/** Which [h, w] would this tile occupy in a cell whose row/col sizes may be unknown (null)? */
export function tileFits(kind: Kind, h: Len | null, w: Len | null): [Len, Len] | null {
  for (const [hh, ww] of LENS[kind]) if ((h === null || h === hh) && (w === null || w === ww)) return [hh, ww];
  return null;
}

export const EDGE_KIND: Record<Len, Kind> = { X: 'x', T: 'ten', '1': 'unit', H: 'halfUnit' };
export function kindLen(kind: Kind): Len | null {
  switch (kind) {
    case 'unit':
      return '1';
    case 'x':
      return 'X';
    case 'ten':
      return 'T';
    case 'halfUnit':
      return 'H';
    default:
      return null;
  }
}

export function tileLabel(kind: Kind, sign: Sign): string {
  const m = sign < 0 ? MINUS : '';
  switch (kind) {
    case 'unit':
      return sign > 0 ? '+' : MINUS;
    case 'ten':
      return m + '10';
    case 'hundred':
      return m + '100';
    case 'x':
      return m + 'x';
    case 'x2':
      return m + 'x²';
    case 'halfX':
      return m + '½x';
    case 'halfUnit':
      return m + '½';
    case 'quarter':
      return m + '¼';
  }
}

export type Hue = 'unit' | 'x' | 'x2' | 'neg';
export function tileHue(kind: Kind, sign: Sign): Hue {
  if (sign < 0) return 'neg';
  if (kind === 'x' || kind === 'ten' || kind === 'halfX') return 'x';
  if (kind === 'x2' || kind === 'hundred') return 'x2';
  return 'unit';
}

export const isBaseTen = (k: Kind) => k === 'ten' || k === 'hundred';
