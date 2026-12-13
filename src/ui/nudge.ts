/**
 * "Look here": when feedback asks the learner to act in a specific place (type on the keypad,
 * pick an option, finish the other side, use the remaining tiles…), briefly pulse that place
 * and bring it into view.
 */

/** Feedback / error key → the area it points to (CSS selector, first match wins). */
const TARGET: Record<string, string> = {
  'fb.typedEmpty': '.answer-panel .keypad',
  'fb.choiceEmpty': '.answer-panel .choice',
  'fb.impossibleCheck': '.answer-panel .answer-btns',
  'fb.boardEmpty': '.board-main .ws-host',
  'fb.rootOneMore': '.cases',
  'fb.rootOneBad': '.cases',
  'fb.rootsNone': '.cases',
  'err.negSquare': '.answer-panel .answer-btns',
  'fb.pending': '.board-main .ws-host',
  'err.finishMove': '.board-main .ws-host',
  'err.needSquare': '.board-main .ws-host',
  'fb.F6': '.board-main .ws-host',
  'fb.F7': '.tray-strip',
  'err.noStock': '.tray-strip',
};

const timers = new WeakMap<Element, number>();

export function nudgeFor(key: string | undefined): void {
  const sel = key && TARGET[key];
  if (!sel) return;
  const el = document.querySelector(sel);
  if (!el) return;
  el.classList.remove('attn');
  void (el as HTMLElement).offsetWidth; // restart the animation when asked twice in a row
  el.classList.add('attn');
  el.scrollIntoView({ block: 'nearest', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  window.clearTimeout(timers.get(el));
  timers.set(
    el,
    window.setTimeout(() => el.classList.remove('attn'), 1900),
  );
}
