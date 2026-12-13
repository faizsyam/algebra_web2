import { useRef } from 'react';

export type EnterMode = 'none' | 'drop' | 'flip';

/**
 * Decides how each tile on a layer should appear, so motion matches what happened:
 * - a tile that is new since the last render drops in,
 * - a tile whose sign changed flips over,
 * - everything present on the first render (opening a puzzle, undo to start) just sits there.
 * The mode is remembered per tile for as long as its sign and kind stay the same, so the element's
 * class never changes mid-life (a changed animation-name would replay the animation).
 */
export function useEnterModes() {
  const seen = useRef<Map<string, { kind: string; sign: number; mode: EnterMode }> | null>(null);
  const first = seen.current === null;
  if (first) seen.current = new Map();
  const map = seen.current!;
  const live = new Set<string>();
  const mode = (id: string, kind: string, sign: number): EnterMode => {
    live.add(id);
    const prev = map.get(id);
    let m: EnterMode;
    if (!prev) m = first ? 'none' : 'drop';
    else if (prev.kind !== kind) m = 'drop';
    else if (prev.sign !== sign) m = 'flip';
    else m = prev.mode;
    map.set(id, { kind, sign, mode: m });
    return m;
  };
  /** Call after the layer's items were visited: forget tiles that left, so a tile coming back drops in again. */
  const done = () => {
    for (const k of [...map.keys()]) if (!live.has(k)) map.delete(k);
  };
  return { mode, done };
}

export const enterClass = (m: EnterMode) => (m === 'none' ? 'tile-in' : `tile-in m-${m}`);
