import { useRef } from 'react';
import { enterClass, useEnterModes } from './enter';
import { Builder, ck, isComplete } from '../../engine/frame';
import type { Cmd } from '../../engine/commands';
import { EDGE_KIND, Kind, Sign, cellKind, lenSize, tileFits } from '../../engine/tiles';
import { Glyph, TileShape } from '../Tile';
import { Payload, beginPress, dropAttr, useDrag } from '../dnd';
import { BGeom, EDGE_T, GAP, PAD } from './geometry';
import type { Ghosts } from '../../content/types';

interface Props {
  b: Builder;
  g: BGeom;
  X: number;
  u: number;
  ghosts: Ghosts;
  edges: boolean;
  /** show empty edge shadows for these edges */
  edgeShadows: { left: boolean; top: boolean };
  /** all tiles used but the rectangle has gaps: mark the gaps */
  stuck?: boolean;
  lockedEdges: { left: boolean; top: boolean };
  dispatch: (c: Cmd) => boolean;
  badCells?: Set<string>;
  /** Arrange mode: tiles whose sign cannot match their row × column (shown while building). */
  clash?: Set<string>;
  showMissingCorner?: boolean;
  labels: boolean;
  /** selected cells, as "cell:r,c" keys shared with the toolbar */
  sel?: Set<string>;
  setSel?: (s: Set<string>) => void;
}

export const cellSelKey = (k: string) => `cell:${k}`;
export const selectedCellKeys = (sel: Set<string>) => [...sel].filter((x) => x.startsWith('cell:')).map((x) => x.slice(5));

function fitsSlot(p: Payload | null, b: Builder, r: number | 'new', c: number | 'new'): boolean {
  if (!p || (p.from !== 'tray' && p.from !== 'stock' && p.from !== 'cell')) return false;
  const h = r === 'new' ? null : b.rows[r];
  const w = c === 'new' ? null : b.cols[c];
  return !!tileFits(p.kind, h, w);
}

export function BuilderLayer({ b, g, X, u, edges, edgeShadows, lockedEdges, dispatch, badCells, clash, showMissingCorner, labels, sel, setSel, stuck }: Props) {
  const payload = useDrag((s) => s.payload);
  const over = useDrag((s) => s.over);
  const lastTap = useRef<{ k: string; t: number }>({ k: '', t: 0 });
  const enter = useEnterModes();
  const tapOrDouble = (k: string, double: () => void, single?: () => void) => {
    const now = Date.now();
    if (lastTap.current.k === k && now - lastTap.current.t < 350) {
      lastTap.current = { k: '', t: 0 };
      double();
    } else {
      lastTap.current = { k, t: now };
      single?.();
    }
  };
  const toggleSel = (k: string) => {
    if (!sel || !setSel) return;
    const n = new Set(sel);
    const key = cellSelKey(k);
    if (n.has(key)) n.delete(key);
    else n.add(key);
    setSel(n);
  };
  const clearSel = (k: string) => {
    if (!sel || !setSel || !sel.has(cellSelKey(k))) return;
    const n = new Set(sel);
    n.delete(cellSelKey(k));
    setSel(n);
  };
  const isOver = (r: number | 'new', c: number | 'new') => over?.k === 'slot' && over.r === r && over.c === c;
  const out: React.ReactNode[] = [];
  const complete = isComplete(b);

  // missing corner (Square guide, §5.6)
  let cornerCells = new Set<string>();
  if (showMissingCorner && b.rows[0] === 'X' && b.cols[0] === 'X') {
    const nr = b.rows.filter((l) => l === '1').length;
    const nc = b.cols.filter((l) => l === '1').length;
    const edgesFull = b.rows.every((_, r) => b.cells[ck(r, 0)]) && b.cols.every((_, c) => b.cells[ck(0, c)]);
    if (nr === nc && nr > 0 && edgesFull) for (let r = 1; r < b.rows.length; r++) for (let c = 1; c < b.cols.length; c++) if (!b.cells[ck(r, c)]) cornerCells.add(ck(r, c));
  }
  if (cornerCells.size) {
    const x0 = g.ox + g.colX[1];
    const y0 = g.oy + g.rowY[1];
    out.push(<rect key="corner" className="corner-guide" x={x0} y={y0} width={g.totalW - g.colX[1]} height={g.totalH - g.rowY[1]} rx={0.12} />);
  }

  // frame background (L)
  if (edges) {
    const fw = Math.max(g.totalW, 2) + EDGE_T + GAP + 0.3;
    const fh = Math.max(g.totalH, 2) + EDGE_T + GAP + 0.3;
    out.push(
      <path
        key="frame"
        className="frame-l"
        d={`M${PAD - 0.15},${PAD - 0.15} h${fw} v${EDGE_T + 0.3} h${-(fw - EDGE_T - 0.3)} v${fh - EDGE_T - 0.3} h${-(EDGE_T + 0.3)} Z`}
      />,
    );
  }

  // cells
  b.rows.forEach((rl, r) =>
    b.cols.forEach((cl, c) => {
      const x = g.ox + g.colX[c];
      const y = g.oy + g.rowY[r];
      const w = lenSize(cl, X);
      const h = lenSize(rl, X);
      const cell = b.cells[ck(r, c)];
      const k = ck(r, c);
      if (cell) {
        out.push(
          <g
            key={'c' + k}
            className={`cell-tile${badCells?.has(k) ? ' bad' : ''}${sel?.has(cellSelKey(k)) ? ' selected' : ''}`}
            transform={`translate(${x},${y})`}
            data-drop={dropAttr({ k: 'slot', r, c })}
            onPointerDown={(e) =>
              beginPress(e, { from: 'cell', r, c, kind: cell.kind, sign: cell.sign, w, h }, {
                u,
                X,
                onTap: () =>
                  tapOrDouble(
                    k,
                    () => {
                      clearSel(k);
                      dispatch({ type: 'cellFlip', r, c });
                    },
                    () => toggleSel(k),
                  ),
              })
            }
          >
            <g className={enterClass(enter.mode(k, cell.kind, cell.sign))} key={cell.kind + cell.sign}>
              <TileShape kind={cell.kind} sign={cell.sign} w={w} h={h} showLabel={labels} />
            </g>
            {sel?.has(cellSelKey(k)) && <rect className="sel-ring" x={-0.06} y={-0.06} width={w + 0.12} height={h + 0.12} rx={0.18} />}
            {clash?.has(k) && (
              <g className="clash">
                <rect className="clash-ring" x={0.03} y={0.03} width={w - 0.06} height={h - 0.06} rx={0.14} />
                <circle cx={w - 0.18} cy={0.18} r={0.17} className="clash-dot" />
                <Glyph sym="!" cx={w - 0.18} cy={0.18} fs={0.3} className="clash-mark" />
              </g>
            )}
            {badCells?.has(k) && <rect className="bad-ring" x={0.02} y={0.02} width={w - 0.04} height={h - 0.04} rx={0.14} />}
          </g>,
        );
      } else {
        const corner = cornerCells.has(k);
        out.push(
          <g key={'e' + k} transform={`translate(${x},${y})`} data-drop={dropAttr({ k: 'slot', r, c })} className={`slot${isOver(r, c) && fitsSlot(payload, b, r, c) ? ' over' : ''}${corner ? ' corner' : ''}${stuck ? ' hole' : ''}`}>
            <rect className="slot-bg" x={0.04} y={0.04} width={w - 0.08} height={h - 0.08} rx={0.1} />
            {/* empty slots stay blank: no colour, sign or label that would give away what belongs there */}
          </g>,
        );
      }
    }),
  );

  // growth slots
  const empty = !b.rows.length && !b.cols.length;
  if (empty) {
    out.push(
      <g key="start" transform={`translate(${g.ox},${g.oy})`} data-drop={dropAttr({ k: 'slot', r: 'new', c: 'new' })} className={`slot slot-new${isOver('new', 'new') ? ' over' : ''}`}>
        <rect className="slot-bg" x={0} y={0} width={2} height={2} rx={0.15} />
        <Glyph sym="+" cx={1} cy={1} fs={0.8} className="slot-plus" />
      </g>,
    );
  } else {
    if (g.growC)
      b.rows.forEach((rl, r) => {
        const y = g.oy + g.rowY[r];
        const ok = fitsSlot(payload, b, r, 'new');
        out.push(
          <g key={'gr' + r} transform={`translate(${g.ox + g.totalW + GAP},${y})`} data-drop={dropAttr({ k: 'slot', r, c: 'new' })} className={`slot slot-new${isOver(r, 'new') && ok ? ' over' : ''}${payload && ok ? ' live' : ''}`}>
            <rect className="slot-bg" x={0} y={0.04} width={1.2} height={lenSize(rl, X) - 0.08} rx={0.1} />
          </g>,
        );
      });
    if (g.growR)
      b.cols.forEach((cl, c) => {
        const x = g.ox + g.colX[c];
        const ok = fitsSlot(payload, b, 'new', c);
        out.push(
          <g key={'gc' + c} transform={`translate(${x},${g.oy + g.totalH + GAP})`} data-drop={dropAttr({ k: 'slot', r: 'new', c })} className={`slot slot-new${isOver('new', c) && ok ? ' over' : ''}${payload && ok ? ' live' : ''}`}>
            <rect className="slot-bg" x={0.04} y={0} width={lenSize(cl, X) - 0.08} height={1.2} rx={0.1} />
          </g>,
        );
      });
  }

  // edges
  if (edges) {
    const edgeEl = (edge: 'left' | 'top', i: number, len: (typeof b.rows)[number], sign: Sign | null, x: number, y: number) => {
      const L = lenSize(len, X);
      const w = edge === 'left' ? EDGE_T : L;
      const h = edge === 'left' ? L : EDGE_T;
      const kind: Kind = EDGE_KIND[len];
      const show = sign !== null || (edge === 'left' ? edgeShadows.left : edgeShadows.top);
      if (!show) return null;
      const k = `${edge}${i}`;
      const isOverE = over?.k === 'edge' && over.edge === edge && over.i === i;
      const locked = edge === 'left' ? lockedEdges.left : lockedEdges.top;
      return (
        <g
          key={k}
          transform={`translate(${x},${y})`}
          data-drop={dropAttr({ k: 'edge', edge, i })}
          className={`edge-slot${isOverE && payload?.from === 'tray' && payload.kind === kind ? ' over' : ''}`}
          onPointerDown={
            sign !== null && !locked
              ? (e) => beginPress(e, { from: 'edge', edge, i }, { u, X, onTap: () => tapOrDouble(k, () => dispatch({ type: 'edgeFlip', edge, i })) })
              : undefined
          }
        >
          {sign !== null ? (
            <g className={enterClass(enter.mode(k, kind, sign))} key={sign}>
              <TileShape kind={kind} sign={sign} w={w} h={h} showLabel={labels} />
            </g>
          ) : (
            <rect className="edge-shadow" x={0.05} y={0.05} width={w - 0.1} height={h - 0.1} rx={0.1} />
          )}
        </g>
      );
    };
    b.rows.forEach((l, r) => out.push(edgeEl('left', r, l, b.rowSigns[r] ?? null, PAD, g.oy + g.rowY[r])));
    b.cols.forEach((l, c) => out.push(edgeEl('top', c, l, b.colSigns[c] ?? null, g.ox + g.colX[c], PAD)));
  }
  void complete;
  enter.done();
  return <>{out}</>;
}

export { cellKind };
