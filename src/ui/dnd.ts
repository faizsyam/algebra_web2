import { create } from 'zustand';
import type { Pt, Side } from '../engine/commands';
import type { Slot } from '../engine/frame';
import type { Kind, Sign } from '../engine/tiles';

export type Payload =
  | { from: 'tray'; kind: Kind; sign: Sign }
  | { from: 'stock'; kind: Kind; sign: Sign }
  | { from: 'tiles'; ids: string[]; primary: string; grab: Pt; ghost: { kind: Kind; sign: Sign; dx: number; dy: number; w: number; h: number }[] }
  | { from: 'cell'; r: number; c: number; kind: Kind; sign: Sign; w: number; h: number }
  | { from: 'edge'; edge: 'left' | 'top'; i: number };

export type Target =
  | { k: 'area'; side?: Side; zone?: number; pt: Pt }
  | { k: 'tile'; id: string; side?: Side }
  | { k: 'slot'; r: Slot; c: Slot }
  | { k: 'edge'; edge: 'left' | 'top'; i: number }
  | { k: 'tray' }
  | { k: 'out' };

interface DragState {
  payload: Payload | null;
  active: boolean;
  x: number;
  y: number;
  u: number;
  X: number;
  over: Target | null;
  onDrop: ((p: Payload, t: Target) => void) | null;
  setOnDrop(f: ((p: Payload, t: Target) => void) | null): void;
}

export const useDrag = create<DragState>((set) => ({
  payload: null,
  active: false,
  x: 0,
  y: 0,
  u: 40,
  X: 3.6,
  over: null,
  onDrop: null,
  setOnDrop: (onDrop) => set({ onDrop }),
}));

/** Map a screen point to a drop target via data-drop attributes. */
export function resolveTarget(x: number, y: number): Target {
  const el = document.elementFromPoint(x, y) as Element | null;
  const hit = el?.closest('[data-drop]');
  if (!hit) return { k: 'out' };
  try {
    const t = JSON.parse(hit.getAttribute('data-drop')!) as Target;
    if (t.k === 'area') {
      const svg = (hit as SVGGraphicsElement).ownerSVGElement ?? (hit as SVGSVGElement);
      const m = svg.getScreenCTM();
      if (m) {
        const p = new DOMPoint(x, y).matrixTransform(m.inverse());
        return { ...t, pt: { x: p.x, y: p.y } };
      }
    }
    return t;
  } catch {
    return { k: 'out' };
  }
}

/**
 * Begin a press on a draggable thing. Becomes a drag after 4px of movement (§9.4);
 * otherwise reports a tap.
 */
export function beginPress(
  e: React.PointerEvent,
  payload: Payload,
  opts: { u: number; X?: number; onTap?: () => void; disabled?: boolean },
) {
  if (e.button !== 0 && e.pointerType === 'mouse') return;
  e.stopPropagation();
  const sx = e.clientX;
  const sy = e.clientY;
  let active = false;
  let raf = 0;
  const move = (ev: PointerEvent) => {
    if (!active && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 4) {
      if (opts.disabled) return;
      active = true;
      useDrag.setState({ payload, active: true, u: opts.u, X: opts.X ?? 3.6 });
      document.body.classList.add('dragging');
    }
    if (active) {
      ev.preventDefault();
      const x = ev.clientX;
      const y = ev.clientY;
      useDrag.setState({ x, y });
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => useDrag.setState({ over: resolveTarget(x, y) }));
    }
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    cancelAnimationFrame(raf);
    document.body.classList.remove('dragging');
    if (active) {
      const t = resolveTarget(ev.clientX, ev.clientY);
      const { onDrop } = useDrag.getState();
      useDrag.setState({ payload: null, active: false, over: null });
      onDrop?.(payload, t);
    } else opts.onTap?.();
  };
  const cancel = () => {
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', cancel);
    document.body.classList.remove('dragging');
    useDrag.setState({ payload: null, active: false, over: null });
  };
  window.addEventListener('pointermove', move, { passive: false });
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', cancel);
}

export const dropAttr = (t: Target) => JSON.stringify(t);
