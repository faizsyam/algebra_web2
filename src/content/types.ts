import type { WS } from '../engine/commands';
import type { Form } from '../engine/parse';
import type { Kind, Sign } from '../engine/tiles';
import type { Validator } from '../engine/validators';

export interface L10n {
  id: string;
  en: string;
}
export const L = (id: string, en: string): L10n => ({ id, en });

export type Phase = 'warmup' | 'discover' | 'try' | 'master' | 'bonus' | 'challenge';
export type PuzzleType =
  | 'build'
  | 'read'
  | 'simplify'
  | 'operate'
  | 'compare'
  | 'many'
  | 'constraint'
  | 'frameMultiply'
  | 'frameDivide'
  | 'factor'
  | 'solveLinear'
  | 'solveQuadratic'
  | 'square'
  | 'predict'
  | 'fixit';

export type Tool =
  | 'remove'
  | 'flip'
  | 'flipAll'
  | 'pair'
  | 'addZeroPair'
  | 'clearZeroPairs'
  | 'combine'
  | 'rotate'
  | 'trade'
  | 'bulk'
  | 'share'
  | 'flipSide'
  | 'autoMirror'
  | 'arrange'
  | 'findSide'
  | 'lens'
  | 'impossible'
  | 'noX'
  | 'everyX'
  | 'noReal'
  | 'stockZeroPair';

export type Level = 'L0' | 'L1' | 'L2' | 'L3';
export type Ghosts = 'full' | 'size' | 'none';
export interface TrayItem {
  kind: Kind;
  sign: Sign;
}
export interface Step {
  text: L10n;
  done: (ws: WS) => boolean;
}
export interface Choice {
  q: L10n;
  options: { id: string; label: L10n }[];
}

export type InsightId =
  | 'opposite'
  | 'zeroPair'
  | 'subtractAdd'
  | 'signs'
  | 'rectangle'
  | 'xLength'
  | 'likeTiles'
  | 'xSquared'
  | 'everyPart'
  | 'partMeetsPart'
  | 'factorSides'
  | 'keepEqual'
  | 'addOpposite'
  | 'shareEvery'
  | 'strangeEq'
  | 'middleHalf'
  | 'completeSquare'
  | 'noNegSquare';

export interface Puzzle {
  id: string;
  phase: Phase;
  type: PuzzleType;
  /** Goal in TeX. */
  goal?: string;
  text: L10n;
  ws: () => WS;
  extent: { w: number; h: number };
  tray: TrayItem[];
  tools: Tool[];
  readout: Level;
  ghosts?: Ghosts;
  validators: Validator[];
  /** The explicit question before checking (what to type / which button). Default comes from askFor(); null = the text already is the question. */
  ask?: L10n | null;
  /** Keypad answer required; label shown above it. */
  answer?: { label?: L10n; form?: Form; roots?: boolean };
  choice?: Choice;
  predict?: Choice;
  steps?: Step[];
  hints?: L10n[];
  success?: L10n;
  insight?: InsightId;
  zoneLabels?: L10n[];
  impossible?: boolean;
  distinct?: number;
  /** Final "Jadi, …" sentence (TeX). */
  jadi?: string;
  /** For equation puzzles: original sides (for substitution check). */
  eq?: { L: string; R: string };
  /** Show lens open at this x when the puzzle starts. */
  lensAt?: number;
}

export interface Lesson {
  id: string;
  num: string;
  title: L10n;
  desc: L10n;
  optional?: boolean;
  puzzles: Puzzle[];
}

export type UnitId = 's1' | 's2a' | 's2b' | 's3' | 's4';

export interface Unit {
  id: UnitId;
  title: L10n;
  lessons: Lesson[];
  challenge: Puzzle[];
  testOutPool: Puzzle[];
  requires: UnitId[];
}

export interface Stage {
  n: number;
  id: string;
  title: L10n;
  question: L10n;
  units: Unit[];
  art: 'pair' | 'poly' | 'eq' | 'square';
}
