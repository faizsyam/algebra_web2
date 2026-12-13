import { useCallback, useRef, useState } from 'react';
import { Cmd, WS, apply } from '../engine/commands';
import type { Entry } from '../engine/transcript';
import { pairFx, Fx } from './workspace/Workspace';
import { Sfx, play } from './sound';

function sfxFor(cmd: Cmd): Sfx | null {
  switch (cmd.type) {
    case 'place':
    case 'cellPlace':
    case 'addZeroPair':
    case 'stockZeroPair':
      return 'place';
    case 'edgeSet':
      return cmd.sign === null ? 'remove' : 'place';
    case 'move':
    case 'cellMove':
      return 'move';
    case 'remove':
    case 'cellRemove':
    case 'cellsRemove':
    case 'stockRemove':
      return 'remove';
    case 'flip':
    case 'flipAll':
    case 'flipSide':
    case 'cellFlip':
    case 'cellsFlip':
    case 'edgeFlip':
      return 'flip';
    case 'pair':
    case 'clearZeroPairs':
      return 'pair';
    case 'autoMirror':
      return null;
    default:
      return 'shift';
  }
}

let fxId = 0;

export function useSession(init: () => WS, onError: (k: string) => void) {
  const ref = useRef<{ hist: Entry[]; idx: number }>(null as never);
  if (!ref.current) ref.current = { hist: [{ ws: init(), cls: 'silent' }], idx: 0 };
  const [, bump] = useState(0);
  const [fx, setFx] = useState<Fx[]>([]);

  const dispatch = useCallback(
    (cmd: Cmd) => {
      const { hist, idx } = ref.current;
      const cur = hist[idx].ws;
      const o = apply(cur, cmd);
      if ('err' in o) {
        onError(o.err);
        return false;
      }
      ref.current = { hist: [...hist.slice(0, idx + 1), o], idx: idx + 1 };
      const sfx = sfxFor(cmd);
      if (sfx) play(sfx);
      if (cmd.type === 'pair' || cmd.type === 'clearZeroPairs') {
        const pts = pairFx(cur, o.ws);
        setFx(pts.map((p) => ({ ...p, id: ++fxId })));
      }
      bump((n) => n + 1);
      return true;
    },
    [onError],
  );

  const undo = useCallback(() => {
    if (ref.current.idx > 0) {
      play('undo');
      ref.current = { ...ref.current, idx: ref.current.idx - 1 };
      bump((n) => n + 1);
    }
  }, []);
  const redo = useCallback(() => {
    if (ref.current.idx < ref.current.hist.length - 1) {
      play('undo');
      ref.current = { ...ref.current, idx: ref.current.idx + 1 };
      bump((n) => n + 1);
    }
  }, []);
  const reset = useCallback(() => {
    if (ref.current.idx > 0) play('remove');
    ref.current = { hist: [{ ws: init(), cls: 'silent' }], idx: 0 };
    bump((n) => n + 1);
  }, [init]);
  const goTo = useCallback((i: number) => {
    ref.current = { hist: ref.current.hist.slice(0, i + 1), idx: i };
    bump((n) => n + 1);
  }, []);
  /** Replace the current state without history (e.g. lens relayout is view-only, so unused). */
  const { hist, idx } = ref.current;
  return { ws: hist[idx].ws, hist, idx, dispatch, undo, redo, reset, goTo, fx, setFx, canUndo: idx > 0, canRedo: idx < hist.length - 1 };
}
