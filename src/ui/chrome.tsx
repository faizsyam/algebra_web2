import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowUpDown,
  Ban,
  CircleOff,
  CirclePlus,
  CircleSlash,
  Columns2,
  Divide,
  Eraser,
  FlipVertical2,
  Group,
  Infinity as InfinityIcon,
  Layers,
  LayoutGrid,
  Link2,
  Merge,
  Redo2,
  Repeat,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  SquareRadical,
  Trash2,
  Undo2,
  Ungroup,
} from 'lucide-react';
import { Cmd, EqWS, Stock, WS, isPending, lockedSquare, sideValue, stockCount, wsValue } from '../engine/commands';
import { builderValue, edgePoly } from '../engine/frame';
import { countTiles, Tile } from '../engine/mat';
import { evalAt, fmtPoly, poly } from '../engine/poly';
import { Kind, Sign } from '../engine/tiles';
import type { Line } from '../engine/transcript';
import type { Level, Tool, TrayItem } from '../content/types';
import { useT } from '../i18n';
import { M, TileIcon } from './Tile';
import { beginPress, dropAttr, useDrag } from './dnd';
import type { WsUi } from './workspace/Workspace';
import { selectedCellKeys } from './workspace/BuilderLayer';

// ---------- Tray ----------

/** Unit size (px) per tile kind in the tile bar: big enough that every label reads clearly. */
const TRAY_U: Record<Kind, number> = {
  unit: 28,
  x: 24,
  x2: 16,
  ten: 12,
  hundred: 5.6,
  halfX: 24,
  halfUnit: 28,
  quarter: 36,
};

/**
 * The one tile panel. Counted tiles (a puzzle's own tiles, "×3") come first and stay visible when used up,
 * so the learner sees what is left; uncounted tiles can be taken as often as needed.
 */
export function Tray({
  items,
  onTap,
  u,
  label,
  counted = [],
  onTapCounted,
}: {
  items: TrayItem[];
  onTap: (k: Kind, s: Sign) => void;
  u: number;
  label: string;
  counted?: Stock[];
  onTapCounted?: (k: Kind, s: Sign) => void;
}) {
  const over = useDrag((s) => s.over);
  const active = useDrag((s) => s.active && s.payload?.from !== 'tray' && s.payload?.from !== 'stock');
  const countedBtn = (s: Stock) => (
    <button
      key={'s' + s.kind + s.sign}
      className={`tray-item counted${s.n === 0 ? ' used' : ''}`}
      disabled={s.n === 0}
      aria-label={`${s.kind} ${s.sign > 0 ? '+' : '−'} ×${s.n}`}
      onPointerDown={(e) => s.n > 0 && beginPress(e, { from: 'stock', kind: s.kind, sign: s.sign }, { u, onTap: () => onTapCounted?.(s.kind, s.sign) })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTapCounted?.(s.kind, s.sign);
        }
      }}
    >
      <TileIcon kind={s.kind} sign={s.sign} u={TRAY_U[s.kind]} labelPx={15} />
      <span className="tray-n" key={s.n}>
        ×{s.n}
      </span>
    </button>
  );
  const btn = (it: TrayItem) => (
    <button
      key={it.kind + it.sign}
      className="tray-item"
      aria-label={`${it.kind} ${it.sign > 0 ? '+' : '−'}`}
      onPointerDown={(e) => beginPress(e, { from: 'tray', kind: it.kind, sign: it.sign }, { u, onTap: () => onTap(it.kind, it.sign) })}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onTap(it.kind, it.sign);
        }
      }}
    >
      <TileIcon kind={it.kind} sign={it.sign} u={TRAY_U[it.kind]} labelPx={15} />
    </button>
  );
  // many tiles: one tidy row of positives, one of negatives
  const rows = items.length > 4 ? [items.filter((it) => it.sign > 0), items.filter((it) => it.sign < 0)].filter((r) => r.length) : [items];
  return (
    <div className={`tray${active ? ' drop-live' : ''}${over?.k === 'tray' ? ' over' : ''}`} data-drop={dropAttr({ k: 'tray' })} aria-label={label}>
      {counted.length > 0 && <div className="tray-row counted-row">{counted.map(countedBtn)}</div>}
      {items.length > 0 &&
        rows.map((r, i) => (
          <div key={i} className="tray-row">
            {r.map(btn)}
          </div>
        ))}
    </div>
  );
}

export function StockPanel({ stock, onTap, u, label }: { stock: Stock[]; onTap: (k: Kind, s: Sign) => void; u: number; label: string }) {
  if (!stockCount(stock)) return null;
  return (
    <div className="stock" aria-label={label}>
      <span className="stock-label">{label}</span>
      {stock.map((s) => (
        <button key={s.kind + s.sign} className="stock-item" onPointerDown={(e) => beginPress(e, { from: 'stock', kind: s.kind, sign: s.sign }, { u, onTap: () => onTap(s.kind, s.sign) })}>
          <TileIcon kind={s.kind} sign={s.sign} u={TRAY_U[s.kind] * 0.85} labelPx={14} />
          <span className="stock-n">×{s.n}</span>
        </button>
      ))}
    </div>
  );
}

// ---------- Readout ----------

export function readoutTex(ws: WS, lensX: number | null): string {
  const num = (p: ReturnType<typeof wsValue>) => (lensX !== null && p.length > 1 ? ` \\;=\\; ${round(evalAt(p, lensX))}` : '');
  if (ws.t === 'mat') {
    if (ws.zones) {
      const zs = ws.zones.map((_, i) => fmtPoly(wsValue(ws, i), true));
      return zs.join(' \\quad\\big|\\quad ');
    }
    const v = wsValue(ws);
    return fmtPoly(v, true) + num(v);
  }
  if (ws.t === 'frame') {
    const v = builderValue(ws.b);
    const l = edgePoly(ws.b, 'left');
    const t = edgePoly(ws.b, 'top');
    const edges = l && t ? `(${fmtPoly(l, true)})(${fmtPoly(t, true)}) = ` : '';
    const sq = ws.mode === 'arrange' ? lockedTex(ws) : null;
    return sq ?? edges + fmtPoly(v, true) + num(v);
  }
  const sq = lockedSquare(ws);
  const side = (s: 'L' | 'R') => (sq && sq.side === s ? (sq.h.n === 0 ? 'x^{2}' : `(${fmtPoly(poly(sq.h, 1), true)})^{2}`) : fmtPoly(sideValue(ws, s), true));
  return `${side('L')} ${isPending(ws) ? '\\neq' : '='} ${side('R')}`;
}
function lockedTex(ws: WS): string | null {
  if (ws.t !== 'frame') return null;
  return null;
}
const round = (v: number) => String(Math.round(v * 100) / 100).replace('-', '-');

export function Readout({ ws, level, lensX, peekLeft, onPeek }: { ws: WS; level: Level; lensX: number | null; peekLeft: boolean; onPeek: () => void }) {
  const { t } = useT();
  const show = level === 'L0' || (level === 'L1' && peekLeft);
  return (
    <div className="readout" aria-live="polite">
      {show ? (
        <span className="ro-val" key={readoutTex(ws, lensX)}>
          <M tex={readoutTex(ws, lensX)} />
        </span>
      ) : <span className="readout-hidden">{level === 'L1' ? t('readout.peek') : t('readout.hidden')}</span>}
      {level === 'L1' && (
        <button className="icon-btn" onClick={onPeek} aria-label={t('btn.peek')} title={t('btn.peek')}>
          <EyeIcon />
        </button>
      )}
    </div>
  );
}

export const EyeIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

// ---------- Tool rail ----------

type IconT = typeof Trash2;
export const TOOL_ICON: Record<string, IconT> = {
  remove: Trash2,
  flip: FlipVertical2,
  flipAll: Repeat,
  pair: Link2,
  addZeroPair: CirclePlus,
  stockZeroPair: CirclePlus,
  clearZeroPairs: Eraser,
  combine: Merge,
  rotate: RotateCw,
  break: Ungroup,
  bundle: Group,
  bulk: Layers,
  share: Divide,
  flipSide: ArrowUpDown,
  autoMirror: Columns2,
  arrange: LayoutGrid,
  findSide: SquareRadical,
  lens: SlidersHorizontal,
  impossible: Ban,
  noX: CircleOff,
  everyX: InfinityIcon,
  noReal: CircleSlash,
};

export const ANSWER_TOOLS = ['impossible', 'noX', 'everyX', 'noReal'] as const;
export type AnswerTool = (typeof ANSWER_TOOLS)[number];

interface ToolbarProps {
  ws: WS;
  tools: Tool[];
  dispatch: (c: Cmd) => boolean;
  ui: WsUi;
  trayKinds: Kind[];
  lensX: number | null;
  setLensX: (x: number | null) => void;
  onError: (k: string) => void;
  hot?: Set<string>;
  history?: {
    undo: () => void;
    redo: () => void;
    reset: () => void;
    canUndo: boolean;
    canRedo: boolean;
  };
  horizontal?: boolean;
}

export function Toolbar(p: ToolbarProps) {
  const { t } = useT();
  const [pop, setPop] = useState<null | 'zero' | 'bulk' | 'share'>(null);
  const [kind, setKind] = useState<Kind>(p.trayKinds[p.trayKinds.length - 1] ?? 'unit');
  const [n, setN] = useState(1);
  const [bulkSign, setBulkSign] = useState<Sign>(1);
  const [confirmReset, setConfirmReset] = useState(false);
  const has = (x: Tool) => p.tools.includes(x);
  const { ws, ui } = p;
  const cellKeys = selectedCellKeys(ui.sel);
  const sel = [...ui.sel].filter((x) => !x.startsWith('cell:'));
  const anySel = sel.length + cellKeys.length > 0;
  const tilesOf = (w: WS): Tile[] => (w.t === 'mat' ? w.tiles : w.t === 'eq' ? [...w.L, ...w.R] : []);
  const selTiles = tilesOf(ws).filter((x) => ui.sel.has(x.id));
  const side = ws.t === 'eq' ? ui.activeSide : undefined;
  const zone = ws.t === 'mat' && ws.zones ? ui.activeZone : undefined;
  const run = (c: Cmd) => {
    if (p.dispatch(c)) ui.setSel(new Set());
  };
  const sideName = side === 'R' ? t('tool.right') : t('tool.left');
  const kinds = [...new Set(p.trayKinds)];

  const buttons: ReactNode[] = [];
  const B = (
    key: string,
    icon: string,
    label: string,
    onClick: () => void,
    opts: {
      disabled?: boolean;
      active?: boolean;
      title?: string;
      needSel?: boolean;
    } = {},
  ) => {
    const Ico = TOOL_ICON[icon];
    const hot = p.hot?.has(icon) && !opts.disabled;
    buttons.push(
      <button
        key={key}
        className={`tool${opts.active ? ' active' : ''}${hot ? ' hot' : ''}`}
        disabled={opts.disabled}
        onClick={onClick}
        title={opts.disabled && opts.needSel ? `${label} — ${t('tool.selectFirst')}` : (opts.title ?? label)}
      >
        {Ico && <Ico size={18} strokeWidth={2.2} aria-hidden />}
        <span className="tool-label">{label}</span>
      </button>,
    );
  };

  // frames always get Remove and Flip sign for their selected cells, like tiles on the mat
  if (has('remove') || ws.t === 'frame')
    B('remove', 'remove', t('tool.remove'), () => (cellKeys.length ? run({ type: 'cellsRemove', keys: cellKeys }) : run({ type: 'remove', ids: sel })), {
      disabled: !anySel,
      needSel: true,
    });
  if ((has('flip') && ws.t === 'mat') || ws.t === 'frame')
    B('flip', 'flip', t('tool.flip'), () => (ws.t === 'frame' ? run({ type: 'cellsFlip', keys: cellKeys }) : run({ type: 'flip', ids: sel })), {
      disabled: ws.t === 'frame' ? !cellKeys.length : !sel.length,
      needSel: true,
    });
  if (has('flipAll')) B('flipAll', 'flipAll', t('tool.flipAll'), () => run({ type: 'flipAll' }));
  if (has('pair') && ws.t !== 'frame') {
    const pos = selTiles.find((x) => x.sign > 0 && selTiles.some((y) => y.kind === x.kind && y.sign < 0));
    const neg = pos && selTiles.find((y) => y.kind === pos.kind && y.sign < 0);
    B('pair', 'pair', t('tool.pair'), () => pos && neg && run({ type: 'pair', a: pos.id, b: neg.id }), { disabled: !pos, needSel: true });
  }
  if (has('addZeroPair')) B('zero', 'addZeroPair', t('tool.addZeroPair'), () => setPop(pop === 'zero' ? null : 'zero'), { active: pop === 'zero' });
  if (has('stockZeroPair')) B('szero', 'stockZeroPair', t('tool.addZeroPair'), () => setPop(pop === 'zero' ? null : 'zero'), { active: pop === 'zero' });
  if (has('clearZeroPairs')) B('clear', 'clearZeroPairs', t('tool.clearZeroPairs'), () => run({ type: 'clearZeroPairs', side }));
  if (has('combine') && ws.t === 'mat' && ws.zones) B('combine', 'combine', t('tool.combine'), () => run({ type: 'combine' }));
  if (has('rotate') && ws.t !== 'frame') {
    const one = selTiles.length === 1 && (selTiles[0].kind === 'x' || selTiles[0].kind === 'ten') ? selTiles[0] : null;
    B('rotate', 'rotate', t('tool.rotate'), () => one && run({ type: 'rotate', id: one.id }), { disabled: !one, needSel: true });
  }
  if (has('trade') && ws.t !== 'frame') {
    const brk = selTiles.length === 1 && (selTiles[0].kind === 'ten' || selTiles[0].kind === 'hundred');
    B('break', 'break', t('tool.break'), () => run({ type: 'trade', ids: sel, to: 'break' }), { disabled: !brk, needSel: true });
    B('bundle', 'bundle', t('tool.bundle'), () => run({ type: 'trade', ids: sel, to: 'bundle' }), { disabled: selTiles.length !== 10, needSel: true });
  }
  if (has('bulk') && ws.t !== 'frame') B('bulk', 'bulk', t('tool.bulk'), () => setPop(pop === 'bulk' ? null : 'bulk'), { active: pop === 'bulk' });
  if (has('share') && ws.t === 'eq') B('share', 'share', t('tool.share'), () => setPop(pop === 'share' ? null : 'share'), { active: pop === 'share', disabled: isPending(ws) });
  if (has('flipSide') && ws.t === 'eq') {
    B('flipL', 'flipSide', `${t('tool.flipSide')} (${t('tool.left')})`, () => run({ type: 'flipSide', side: 'L' }), { active: ws.flipPending === 'L' });
    B('flipR', 'flipSide', `${t('tool.flipSide')} (${t('tool.right')})`, () => run({ type: 'flipSide', side: 'R' }), { active: ws.flipPending === 'R' });
  }
  if (has('autoMirror') && ws.t === 'eq') B('mirror', 'autoMirror', t('tool.autoMirror'), () => run({ type: 'autoMirror', on: !ws.autoMirror }), { active: ws.autoMirror });
  if (has('arrange') && ws.t === 'eq') {
    const on = !!ws.arr;
    B(
      'arrange',
      'arrange',
      on ? t('tool.arrangeDone') : `${t('tool.arrange')} (${sideName})`,
      () =>
        run({
          type: 'arrange',
          side: on ? ws.arr!.side : ui.activeSide,
          on: !on,
        }),
      { active: on },
    );
  }
  if (has('findSide') && ws.t === 'eq')
    B('find', 'findSide', t('tool.findSide'), () => run({ type: 'findSide' }), {
      disabled: !lockedSquare(ws as EqWS),
    });
  if (has('lens')) B('lens', 'lens', t('tool.lens'), () => p.setLensX(p.lensX === null ? 3.6 : null), { active: p.lensX !== null });

  const h = p.history;
  if (!buttons.length && !h) return null;
  return (
    <div className={`rail${p.horizontal ? ' horizontal' : ''}${buttons.length > 4 ? ' rail-many' : ''}`} aria-label={t('rail.title')}>
      {h && (
        <div className="rail-history">
          <button className="hist-btn" onClick={h.undo} disabled={!h.canUndo} aria-label={t('btn.undo')} title={`${t('btn.undo')} (Ctrl+Z)`}>
            <Undo2 size={18} />
          </button>
          <button className="hist-btn" onClick={h.redo} disabled={!h.canRedo} aria-label={t('btn.redo')} title={t('btn.redo')}>
            <Redo2 size={18} />
          </button>
          <button
            className={`hist-btn${confirmReset ? ' warn' : ''}`}
            onClick={() => (confirmReset ? (h.reset(), setConfirmReset(false)) : setConfirmReset(true))}
            onBlur={() => setConfirmReset(false)}
            aria-label={t('btn.reset')}
            title={confirmReset ? t('btn.resetConfirm') : t('btn.reset')}
          >
            <RotateCcw size={18} />
          </button>
        </div>
      )}
      {confirmReset && <div className="rail-confirm">{t('btn.resetConfirm')}</div>}
      {buttons.length > 0 && (
        <>
          <div className="rail-title">{t('rail.title')}</div>
          <div className="rail-tools">{buttons}</div>
        </>
      )}
      {pop && (
        <div className="popover" role="dialog">
          {(pop === 'zero' || pop === 'bulk') && (
            <>
              <div className="pop-row">
                <span>{t('tool.which')}</span>
                {kinds.map((k) => (
                  <button key={k} className={`chip tile-chip${kind === k ? ' active' : ''}`} onClick={() => setKind(k)} aria-pressed={kind === k}>
                    <TileIcon kind={k} sign={pop === 'bulk' ? bulkSign : 1} u={TRAY_U[k] * 0.9} labelPx={14} />
                  </button>
                ))}
                {pop === 'bulk' && (
                  <button className="chip" onClick={() => setBulkSign((s) => (s * -1) as Sign)}>
                    ±
                  </button>
                )}
              </div>
              <div className="pop-row">
                <span>{t('tool.howMany')}</span>
                <button className="chip" onClick={() => setN(Math.max(1, n - 1))}>
                  −
                </button>
                <span className="stepper-n">{n}</span>
                <button className="chip" onClick={() => setN(Math.min(30, n + 1))}>
                  +
                </button>
                {ws.t === 'eq' && <span className="muted">({sideName})</span>}
              </div>
              <div className="pop-row">
                <button
                  className="btn primary small"
                  onClick={() => {
                    if (pop === 'zero') {
                      if (ws.t === 'frame') for (let i = 0; i < n; i++) p.dispatch({ type: 'stockZeroPair', kind });
                      else
                        run({
                          type: 'addZeroPair',
                          kind,
                          count: n,
                          side,
                          zone,
                        });
                    } else
                      run({
                        type: 'place',
                        kind,
                        sign: bulkSign,
                        count: n,
                        side,
                        zone,
                      });
                    setPop(null);
                  }}
                >
                  {t('tool.add')}
                </button>
                <button className="btn small ghost" onClick={() => setPop(null)}>
                  {t('btn.close')}
                </button>
              </div>
            </>
          )}
          {pop === 'share' && (
            <div className="pop-row">
              <span>{t('tool.groups')}</span>
              {[2, 3, 4, 5, 6].map((k) => (
                <button
                  key={k}
                  className="chip"
                  onClick={() => {
                    run({ type: 'share', k });
                    setPop(null);
                  }}
                >
                  {k}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function LensSlider({ lensX, setLensX }: { lensX: number | null; setLensX: (x: number | null) => void }) {
  const { t } = useT();
  if (lensX === null) return null;
  return (
    <div className="lens">
      <span>
        <M tex="x =" />
      </span>
      <input type="range" min={1} max={12} step={0.5} value={lensX} onChange={(e) => setLensX(Number(e.target.value))} aria-label={t('tool.lens')} />
      <b className="lens-val">{lensX}</b>
    </div>
  );
}

export function AnswerButtons({ tools, ws, onAnswer }: { tools: Tool[]; ws: WS; onAnswer: (k: AnswerTool) => void }) {
  const { t } = useT();
  const list = ANSWER_TOOLS.filter((k) => tools.includes(k));
  if (!list.length) return null;
  return (
    <div className="answer-btns">
      {list.map((k) => {
        const Ico = TOOL_ICON[k];
        return (
          <button key={k} className="answer-btn" onClick={() => onAnswer(k)}>
            <Ico size={18} aria-hidden />
            {k === 'impossible' && ws.t === 'frame' ? t('tool.impossibleFactor') : t('tool.' + k)}
          </button>
        );
      })}
    </div>
  );
}

// ---------- Notebook ----------

export function Notebook({ lines, final, onPick, picked, onContinue }: { lines: Line[]; final?: string | null; onPick?: (i: number | null) => void; picked?: number | null; onContinue?: () => void }) {
  const { t, note } = useT();
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'nearest' });
  }, [lines.length, final]);
  return (
    <div className="notebook">
      <h3>{t('notebook.title')}</h3>
      <ol>
        {lines.map((l, i) => (
          <li key={i} className={picked === i ? 'picked' : ''} onClick={() => onPick?.(picked === i ? null : i)}>
            <span className="nb-eq">
              {i > 0 && !l.tex.includes('=') && <span className="nb-eqsign">=</span>}
              <M tex={l.tex} />
            </span>
            {l.notes.length > 0 && <span className="nb-note">{l.notes.map(note).join(', ')}</span>}
            {picked === i && onContinue && i < lines.length - 1 && (
              <button className="btn small" onClick={(e) => (e.stopPropagation(), onContinue())}>
                {t('btn.continueHere')}
              </button>
            )}
          </li>
        ))}
        {final && (
          <li className="nb-final">
            <b>{t('notebook.so')}</b> <M tex={final} />
          </li>
        )}
      </ol>
      <div ref={endRef} />
    </div>
  );
}

// ---------- Keypad ----------

export function toTex(s: string): string {
  return s
    .replace(/−/g, '-')
    .replace(/\^2|²/g, '^{2}')
    .replace(/√\s*\(([^)]*)\)/g, '\\sqrt{$1}')
    .replace(/√\s*(\d+)/g, '\\sqrt{$1}')
    .replace(/±/g, '\\pm ')
    .replace(/\*/g, '\\times ')
    .replace(/(\d+)\/(\d+)/g, '\\tfrac{$1}{$2}')
    .replace(/\s*\bor\b\s*/g, '\\text{ or }');
}

export function Keypad({ value, onChange, onEnter, stage4, label }: { value: string; onChange: (v: string) => void; onEnter: () => void; stage4: boolean; label: string }) {
  const { t } = useT();
  const inputRef = useRef<HTMLInputElement>(null);
  const keys = ['7', '8', '9', '(', ')', '4', '5', '6', 'x', '²', '1', '2', '3', '+', '−', '0', '=', ',', ':', '⌫'];
  if (stage4) keys.push('±', '√', '/', 'atau');
  const press = (k: string) => {
    if (k === '⌫') onChange(value.slice(0, -1));
    else if (k === 'atau') onChange(value + ' or ');
    else onChange(value + k);
  };
  return (
    <div className="keypad">
      <label className="kp-label">{label}</label>
      {/* one display: the answer as it will be read (rendered maths); the real input sits invisibly
          on top so a physical keyboard still types into it */}
      <div className="kp-display" onClick={() => inputRef.current?.focus()}>
        <span className="kp-out" aria-hidden>
          {value ? <M tex={toTex(value)} /> : <span className="kp-ph">{t('answer.placeholder')}</span>}
          <span className="kp-caret" />
        </span>
        <input
          ref={inputRef}
          className="kp-input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onEnter()}
          inputMode="none"
          autoComplete="off"
          spellCheck={false}
          aria-label={label}
        />
      </div>
      <div className={`kp-keys${stage4 ? ' wide' : ''}`}>
        {keys.map((k) => (
          <button key={k} className={`kp-key${k === '²' ? ' kp-sq' : ''}`} onClick={() => press(k)} tabIndex={-1} aria-label={k === '²' ? t('answer.squared') : undefined}>
            {k === '²' ? (
              <>
                <span className="kp-box" aria-hidden />
                <span className="kp-exp">2</span>
              </>
            ) : k === 'atau' ? (
              t('kp.or')
            ) : k === 'x' ? (
              <span className="tile-var">x</span>
            ) : (
              k
            )}
          </button>
        ))}
      </div>
    </div>
  );
}

export function tileCountSummary(tiles: Tile[]) {
  return countTiles(tiles);
}
