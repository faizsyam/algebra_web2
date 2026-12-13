import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { enterClass, useEnterModes } from './enter';
import { type Builder, signClashes } from '../../engine/frame';
import { Cmd, EqWS, FrameWS, MatWS, Side, WS, isPending, lockedSquare, stockCount, zoneOf } from '../../engine/commands';
import { layoutFlow, rectOf, Rect, Tile, canPair, center, nearest } from '../../engine/mat';
import { fmtPoly, psub, isZeroP, poly } from '../../engine/poly';
import { Kind, dims } from '../../engine/tiles';
import type { Ghosts } from '../../content/types';
import { Glyph, LabelMin, TileShape } from '../Tile';
import { beginPress, dropAttr, useDrag } from '../dnd';
import { BuilderLayer } from './BuilderLayer';
import { builderGeom } from './geometry';
import { useT } from '../../i18n';

export interface Fx {
  id: number;
  x: number;
  y: number;
}

export interface WsUi {
  sel: Set<string>;
  setSel: (s: Set<string>) => void;
  activeSide: Side;
  setActiveSide: (s: Side) => void;
  activeZone: number;
  setActiveZone: (z: number) => void;
}

interface Props {
  ws: WS;
  dispatch: (c: Cmd) => boolean;
  ui: WsUi;
  X: number;
  lens: boolean;
  ghosts: Ghosts;
  zoneLabels?: string[];
  highlight?: Kind[];
  badCells?: Set<string>;
  fx: Fx[];
  labels: boolean;
  scale: number;
  minExtent?: { w: number; h: number };
  readOnly?: boolean;
  onError?: (k: string) => void;
}

function useFit(extW: number, extH: number, scale: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 500 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);
  const u = Math.max(14, Math.min(48 * scale, (size.w - 8) / extW, (size.h - 8) / extH));
  return { ref, u };
}

export function Workspace(p: Props) {
  const { ws } = p;
  const geom = useMemo(() => {
    if (ws.t === 'frame') {
      const g = builderGeom(ws.b, p.X, ws.mode !== 'arrange', !p.readOnly);
      return { w: Math.max(g.W, p.minExtent?.w ?? 0), h: Math.max(g.H, p.minExtent?.h ?? 0) };
    }
    if (ws.t === 'mat') return { w: ws.area.w + 0.6, h: ws.area.h + 0.6 };
    let h = ws.areaL.h;
    if (ws.arr) {
      const g = builderGeom(ws.arr.b, p.X, false, !p.readOnly);
      h = Math.max(h, g.H + 0.5);
    }
    return { w: ws.areaR.x + ws.areaR.w + 0.6, h: h + 0.6 };
  }, [ws, p.X, p.minExtent, p.readOnly]);
  const { ref, u } = useFit(geom.w, geom.h, p.scale);
  // frame cells shift when rows/cols grow or shrink: drop stale cell selections whenever the builder changes
  const builder = ws.t === 'frame' ? ws.b : ws.t === 'eq' ? ws.arr?.b : undefined;
  useEffect(() => {
    const { sel, setSel } = p.ui;
    if ([...sel].some((k) => k.startsWith('cell:'))) setSel(new Set([...sel].filter((k) => !k.startsWith('cell:'))));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [builder]);
  // publish the visible board width so the tile bar above can match it exactly
  useLayoutEffect(() => {
    const host = ref.current;
    const row = host?.closest<HTMLElement>('.board-row');
    if (!host || !row) return;
    const areas = [...host.querySelectorAll('.area-bg')].map((e) => e.getBoundingClientRect());
    const svg = host.querySelector('svg')?.getBoundingClientRect();
    const w = areas.length ? Math.max(...areas.map((r) => r.right)) - Math.min(...areas.map((r) => r.left)) : (svg?.width ?? 0);
    if (w > 0) row.style.setProperty('--board-w', `${Math.round(w)}px`);
  });
  return (
    <div className="ws-host" ref={ref} style={{ ['--ar' as string]: (geom.w / geom.h).toFixed(3) }}>
      <svg
        className={`ws-svg ws-${ws.t}`}
        width={geom.w * u}
        height={geom.h * u}
        viewBox={`-0.3 -0.3 ${geom.w} ${geom.h}`}
        role="application"
        aria-label="workspace"
      >
        <defs>
          <pattern id="dots" width="1" height="1" patternUnits="userSpaceOnUse">
            <circle cx="0.5" cy="0.5" r="0.045" className="grid-dot" />
          </pattern>
        </defs>
        {/* tile labels never smaller than ~14px on screen, however small the board scale gets */}
        <LabelMin.Provider value={14 / u}>
          {ws.t === 'mat' && <MatView {...p} ws={ws} u={u} />}
          {ws.t === 'eq' && <EqView {...p} ws={ws} u={u} />}
          {ws.t === 'frame' && <FrameView {...p} ws={ws} u={u} />}
        </LabelMin.Provider>
        {p.fx.map((f) => (
          <text key={f.id} className="pop-zero" x={f.x} y={f.y} textAnchor="middle" fontSize={0.7}>
            0
          </text>
        ))}
      </svg>
    </div>
  );
}

// ---------- tiles layer (Mat and Equation sides) ----------

function svgPoint(e: { clientX: number; clientY: number }, el: Element) {
  const svg = (el as SVGGraphicsElement).ownerSVGElement ?? (el as SVGSVGElement);
  const m = svg.getScreenCTM();
  if (!m) return { x: 0, y: 0 };
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
  return { x: p.x, y: p.y };
}

function TileLayer({
  tiles,
  area,
  side,
  p,
  u,
  allTiles,
}: {
  tiles: Tile[];
  area: Rect;
  side?: Side;
  p: Props;
  u: number;
  allTiles: Tile[];
}) {
  const payload = useDrag((s) => s.payload);
  const over = useDrag((s) => s.over);
  const lastTap = useRef<{ id: string; t: number }>({ id: '', t: 0 });
  const display = useMemo(() => (p.lens ? layoutFlow(tiles, area, p.X) : tiles), [tiles, area, p.lens, p.X]);
  const enter = useEnterModes();
  const dragIds = payload?.from === 'tiles' ? new Set(payload.ids) : null;
  const dragged = payload?.from === 'tiles' && payload.ids.length === 1 ? allTiles.find((t) => t.id === payload.primary) : null;

  const onDown = (e: React.PointerEvent, t: Tile) => {
    if (p.readOnly) return;
    const { sel, setSel } = p.ui;
    p.ui.setActiveSide(side ?? 'L');
    const ids = sel.has(t.id) ? [...sel] : [t.id];
    const pt = svgPoint(e, e.currentTarget);
    const group = allTiles.filter((x) => ids.includes(x.id));
    const ghost = group.map((x) => {
      const d = dims(x.kind, x.rot, p.X);
      return { kind: x.kind, sign: x.sign, dx: x.x - t.x, dy: x.y - t.y, w: d.w, h: d.h };
    });
    beginPress(
      e,
      { from: 'tiles', ids, primary: t.id, grab: { x: pt.x - t.x, y: pt.y - t.y }, ghost },
      {
        u,
        X: p.X,
        disabled: p.lens,
        onTap: () => {
          const now = Date.now();
          if (lastTap.current.id === t.id && now - lastTap.current.t < 350) {
            lastTap.current = { id: '', t: 0 };
            if (p.ws.t === 'eq') p.onError?.('err.flipEq');
            else p.dispatch({ type: 'flip', ids: [t.id] });
          } else {
            lastTap.current = { id: t.id, t: now };
            const n = new Set(sel);
            if (n.has(t.id)) n.delete(t.id);
            else n.add(t.id);
            setSel(n);
          }
        },
      },
    );
  };

  const onKey = (e: React.KeyboardEvent, t: Tile) => {
    if (p.readOnly) return;
    const k = e.key;
    const mv = (dx: number, dy: number) => p.dispatch({ type: 'move', ids: [t.id], dx, dy });
    if (k === 'ArrowLeft') mv(-0.5, 0);
    else if (k === 'ArrowRight') mv(0.5, 0);
    else if (k === 'ArrowUp') mv(0, -0.5);
    else if (k === 'ArrowDown') mv(0, 0.5);
    else if (k === 'f' || k === 'F') {
      if (p.ws.t === 'eq') p.onError?.('err.flipEq');
      else p.dispatch({ type: 'flip', ids: [t.id] });
    } else if (k === 'Delete' || k === 'Backspace') p.dispatch({ type: 'remove', ids: [t.id] });
    else if (k === 'p' || k === 'P') {
      const o = nearest(tiles, (x) => canPair(x, t), center(rectOf(t)));
      if (o) p.dispatch({ type: 'pair', a: t.id, b: o.id });
    } else return;
    e.preventDefault();
  };

  return (
    <g>
      {display.map((t) => {
        const d = dims(t.kind, t.rot, p.X);
        const isOver = over?.k === 'tile' && over.id === t.id;
        const pairable = isOver && dragged && dragged.id !== t.id && canPair(dragged, t);
        const unlike = isOver && dragged && dragged.kind !== t.kind;
        const hl = p.highlight?.includes(t.kind === 'halfX' ? 'x' : t.kind === 'ten' || t.kind === 'hundred' || t.kind === 'halfUnit' || t.kind === 'quarter' ? 'unit' : t.kind);
        const cls = [
          'tile-g',
          p.ui.sel.has(t.id) ? 'selected' : '',
          dragIds?.has(t.id) ? 'drag-src' : '',
          pairable ? 'pairable' : '',
          unlike ? 'unlike' : '',
          hl ? 'diff' : '',
        ].join(' ');
        return (
          <g
            key={t.id}
            className={cls}
            style={{ transform: `translate(${t.x}px, ${t.y}px)` }}
            data-drop={dropAttr({ k: 'tile', id: t.id, side })}
            tabIndex={p.readOnly ? -1 : 0}
            role="button"
            aria-label={`${t.kind} ${t.sign > 0 ? '+' : '−'}`}
            onPointerDown={(e) => onDown(e, t)}
            onKeyDown={(e) => onKey(e, t)}
          >
            <g className={enterClass(enter.mode(t.id, t.kind, t.sign))} key={t.sign}>
              <TileShape kind={t.kind} sign={t.sign} w={d.w} h={d.h} showLabel={p.labels} />
            </g>
            {p.ui.sel.has(t.id) && <rect className="sel-ring" x={-0.08} y={-0.08} width={d.w + 0.16} height={d.h + 0.16} rx={0.2} />}
          </g>
        );
      })}
    </g>
  );
}

/** Background with rubber-band selection. */
function AreaBg({ area, side, zone, p, tiles, className }: { area: Rect; side?: Side; zone?: number; p: Props; tiles: Tile[]; className?: string }) {
  const [band, setBand] = useState<Rect | null>(null);
  const over = useDrag((s) => s.over);
  const payload = useDrag((s) => s.payload);
  const isOver = payload?.from === 'tray' && over?.k === 'area' && over.side === side && over.zone === zone;
  const onDown = (e: React.PointerEvent) => {
    if (p.readOnly) return;
    if (side) p.ui.setActiveSide(side);
    if (zone !== undefined) p.ui.setActiveZone(zone);
    const start = svgPoint(e, e.currentTarget);
    const el = e.currentTarget;
    let moved = false;
    const move = (ev: PointerEvent) => {
      const q = svgPoint(ev, el);
      if (Math.abs(q.x - start.x) + Math.abs(q.y - start.y) > 0.2) moved = true;
      setBand({ x: Math.min(start.x, q.x), y: Math.min(start.y, q.y), w: Math.abs(q.x - start.x), h: Math.abs(q.y - start.y) });
    };
    const up = (ev: PointerEvent) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      const q = svgPoint(ev, el);
      const r = { x: Math.min(start.x, q.x), y: Math.min(start.y, q.y), w: Math.abs(q.x - start.x), h: Math.abs(q.y - start.y) };
      setBand(null);
      if (!moved) {
        p.ui.setSel(new Set());
        return;
      }
      const hit = tiles.filter((t) => {
        const tr = rectOf(t, p.X);
        return tr.x < r.x + r.w && r.x < tr.x + tr.w && tr.y < r.y + r.h && r.y < tr.y + tr.h;
      });
      p.ui.setSel(new Set(hit.map((t) => t.id)));
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };
  return (
    <>
      <rect
        className={`area-bg ${className ?? ''}${isOver ? ' over' : ''}`}
        x={area.x - 0.2}
        y={area.y - 0.2}
        width={area.w + 0.4}
        height={area.h + 0.4}
        rx={0.4}
        data-drop={dropAttr({ k: 'area', side, zone, pt: { x: 0, y: 0 } })}
        onPointerDown={onDown}
      />
      <rect className="area-dots" x={area.x - 0.2} y={area.y - 0.2} width={area.w + 0.4} height={area.h + 0.4} rx={0.4} fill="url(#dots)" pointerEvents="none" />
      {band && <rect className="band" x={band.x} y={band.y} width={band.w} height={band.h} />}
    </>
  );
}

function MatView(p: Props & { ws: MatWS; u: number }) {
  const { ws } = p;
  if (ws.zones) {
    return (
      <>
        {ws.zones.map((z, i) => (
          <g key={i}>
            <AreaBg area={z} zone={i} p={p} tiles={ws.tiles} className={p.ui.activeZone === i ? 'active' : ''} />
            {p.zoneLabels?.[i] && (
              <text className="zone-label" x={z.x + z.w / 2} y={z.y + z.h - 0.25} textAnchor="middle" fontSize={0.42}>
                {p.zoneLabels[i]}
              </text>
            )}
          </g>
        ))}
        {ws.zones.map((z, i) => (
          <TileLayer key={'t' + i} tiles={ws.tiles.filter((t) => zoneOf(ws, t) === i)} area={z} p={p} u={p.u} allTiles={ws.tiles} />
        ))}
      </>
    );
  }
  return (
    <>
      <AreaBg area={ws.area} p={p} tiles={ws.tiles} />
      <TileLayer tiles={ws.tiles} area={ws.area} p={p} u={p.u} allTiles={ws.tiles} />
    </>
  );
}

function EqView(p: Props & { ws: EqWS; u: number }) {
  const { ws } = p;
  const { t } = useT();
  const pending = isPending(ws);
  const all = useMemo(() => [...ws.L, ...ws.R], [ws.L, ws.R]);
  const midX = ws.areaL.x + ws.areaL.w + 1;
  const h = Math.max(ws.areaL.h, ws.arr ? builderGeom(ws.arr.b, p.X, false).H + 0.5 : 0);
  const need = psub(ws.netL, ws.netR);
  const lag: Side | null = ws.flipPending ? (ws.flipPending === 'L' ? 'R' : 'L') : !isZeroP(need) ? 'R' : null;
  const needText = ws.flipPending ? t('tool.flipSide') : fmtPoly(need);
  const sq = lockedSquare(ws);
  const side = (s: Side) => {
    const area = s === 'L' ? ws.areaL : ws.areaR;
    const tall = { ...area, h };
    const tiles = s === 'L' ? ws.L : ws.R;
    const arr = ws.arr?.side === s ? ws.arr : null;
    const g = arr ? builderGeom(arr.b, p.X, false, !p.readOnly && !sq) : null;
    return (
      <g key={s}>
        <AreaBg area={tall} side={s} p={p} tiles={tiles} className={p.readOnly ? '' : ws.autoMirror || p.ui.activeSide === s ? 'active' : 'inactive'} />
        {arr && g && (
          <g transform={`translate(${area.x + Math.max(0, (area.w - g.W) / 2)},${area.y})`} className={sq ? 'locked-square' : ''}>
            <BuilderLayer
              b={arr.b}
              g={g}
              X={p.X}
              u={p.u}
              ghosts="none"
              clash={clashSet(arr.b)}
              edges={false}
              edgeShadows={{ left: false, top: false }}
              lockedEdges={{ left: true, top: true }}
              dispatch={p.dispatch}
              showMissingCorner
              labels={p.labels}
              sel={p.readOnly ? undefined : p.ui.sel}
              setSel={p.ui.setSel}
            />
          </g>
        )}
        <TileLayer tiles={tiles} area={tall} side={s} p={p} u={p.u} allTiles={all} />
        {lag === s && (
          <g className="need-badge" transform={`translate(${area.x + area.w / 2},${h - 0.6})`}>
            <rect x={-4} y={-0.45} width={8} height={0.9} rx={0.45} />
            <text textAnchor="middle" dominantBaseline="central" fontSize={0.42}>
              {ws.flipPending ? t('ws.doSame', { p: needText }) : t('ws.doSame', { p: (need[0]?.n ?? 0) < 0 || (need[1]?.n ?? 0) < 0 || (need[2]?.n ?? 0) < 0 ? needText : '+' + needText })}
            </text>
          </g>
        )}
      </g>
    );
  };
  return (
    <>
      {side('L')}
      {side('R')}
      <g className={`eq-divider${pending ? ' pending' : ' balanced'}`}>
        <line x1={midX} x2={midX} y1={-0.1} y2={h + 0.1} />
        <rect x={midX - 0.75} y={h / 2 - 0.75} width={1.5} height={1.5} rx={0.75} className="eq-badge" />
        <Glyph key={pending ? 'ne' : 'eq'} sym={pending ? '≠' : '='} cx={midX} cy={h / 2} fs={1.05} className="eq-sign eq-swap" />
      </g>
    </>
  );
}

const clashSet = (b: Builder) => {
  const c = signClashes(b);
  return c.length ? new Set(c.map((x) => x.k)) : undefined;
};

function FrameView(p: Props & { ws: FrameWS; u: number }) {
  const { ws } = p;
  const g = builderGeom(ws.b, p.X, ws.mode !== 'arrange', !p.readOnly);
  const measured = ws.mode === 'divide' || ws.mode === 'factor';
  // every tile is used but the rectangle still has gaps: show the gaps, that is why it is not finished
  const stuck = measured && stockCount(ws.stock) === 0 && Object.keys(ws.b.cells).length > 0;
  return (
    <BuilderLayer
      b={ws.b}
      g={g}
      X={p.X}
      u={p.u}
      ghosts={p.ghosts}
      edges={ws.mode !== 'arrange'}
      edgeShadows={{ left: false, top: false }}
      lockedEdges={{ left: true, top: true }}
      stuck={stuck}
      dispatch={p.dispatch}
      badCells={p.badCells}
      clash={ws.mode === 'arrange' || ws.mode === 'factor' ? clashSet(ws.b) : undefined}
      showMissingCorner={ws.mode === 'arrange'}
      labels={p.labels}
      sel={p.readOnly ? undefined : p.ui.sel}
      setSel={p.ui.setSel}
    />
  );
}

// ---------- drag ghost ----------

export function DragGhost() {
  const { payload, active, x, y, u, X } = useDrag();
  if (!payload || !active) return null;
  let items: { kind: Kind; sign: 1 | -1; dx: number; dy: number; w: number; h: number }[] = [];
  let gx = 0.5;
  let gy = 0.5;
  if (payload.from === 'tray' || payload.from === 'stock') {
    const d = dims(payload.kind, 0, X);
    items = [{ kind: payload.kind, sign: payload.sign, dx: 0, dy: 0, w: d.w, h: d.h }];
    gx = d.w / 2;
    gy = d.h / 2;
  } else if (payload.from === 'tiles') {
    items = payload.ghost;
    gx = payload.grab.x;
    gy = payload.grab.y;
  } else if (payload.from === 'cell') {
    items = [{ kind: payload.kind, sign: payload.sign, dx: 0, dy: 0, w: payload.w, h: payload.h }];
    gx = payload.w / 2;
    gy = payload.h / 2;
  } else return null;
  const minX = Math.min(...items.map((i) => i.dx));
  const minY = Math.min(...items.map((i) => i.dy));
  const maxX = Math.max(...items.map((i) => i.dx + i.w));
  const maxY = Math.max(...items.map((i) => i.dy + i.h));
  const W = maxX - minX;
  const H = maxY - minY;
  return (
    <svg
      className="drag-ghost"
      style={{ left: x - (gx - minX) * u, top: y - (gy - minY) * u, width: W * u, height: H * u }}
      viewBox={`${minX} ${minY} ${W} ${H}`}
    >
      {items.map((i, k) => (
        <g key={k} transform={`translate(${i.dx},${i.dy})`}>
          <TileShape kind={i.kind} sign={i.sign} w={i.w} h={i.h} />
        </g>
      ))}
    </svg>
  );
}

/** Pops: return midpoints of tiles removed by pairing so the view can float a "0". */
export function pairFx(before: WS, after: WS): { x: number; y: number }[] {
  const tilesOf = (w: WS) => (w.t === 'mat' ? w.tiles : w.t === 'eq' ? [...w.L, ...w.R] : []);
  const a = tilesOf(before);
  const bIds = new Set(tilesOf(after).map((t) => t.id));
  const gone = a.filter((t) => !bIds.has(t.id));
  const out: { x: number; y: number }[] = [];
  const pos = gone.filter((t) => t.sign > 0);
  const neg = gone.filter((t) => t.sign < 0);
  for (let i = 0; i < Math.min(pos.length, neg.length); i++) {
    const c1 = center(rectOf(pos[i]));
    const c2 = center(rectOf(neg[i]));
    out.push({ x: (c1.x + c2.x) / 2, y: (c1.y + c2.y) / 2 });
  }
  return out;
}

export function useFxTimer(fx: Fx[], setFx: (f: Fx[]) => void) {
  useEffect(() => {
    if (!fx.length) return;
    const t = window.setTimeout(() => setFx([]), 700);
    return () => window.clearTimeout(t);
  }, [fx, setFx]);
}

export const ZERO_POLY = poly(0);
