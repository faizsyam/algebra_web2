import { Cmd, EqWS, MatWS, Side, WS, zoneOf } from '../../engine/commands';
import { firstFit, isComplete } from '../../engine/frame';
import type { Tile } from '../../engine/mat';
import { Kind, Sign, dims, kindLen } from '../../engine/tiles';
import type { Payload, Target } from '../dnd';

export type DropResult = Cmd[] | { err: string };

function find(ws: MatWS | EqWS, id: string): { t: Tile; side?: Side } | null {
  if (ws.t === 'mat') {
    const t = ws.tiles.find((x) => x.id === id);
    return t ? { t } : null;
  }
  const l = ws.L.find((x) => x.id === id);
  if (l) return { t: l, side: 'L' };
  const r = ws.R.find((x) => x.id === id);
  return r ? { t: r, side: 'R' } : null;
}

export function dropCmds(ws: WS, p: Payload, t: Target): DropResult {
  if (ws.t === 'frame') {
    switch (p.from) {
      case 'tray':
      case 'stock':
        if (t.k === 'slot') return [{ type: 'cellPlace', kind: p.kind, sign: p.sign, r: t.r, c: t.c, from: p.from === 'tray' && ws.mode !== 'divide' && ws.mode !== 'factor' ? 'tray' : 'stock' }];
        if (t.k === 'edge' && p.from === 'tray') {
          const len = t.edge === 'left' ? ws.b.rows[t.i] : ws.b.cols[t.i];
          if (kindLen(p.kind) !== len) return { err: 'err.size' };
          return [{ type: 'edgeSet', edge: t.edge, i: t.i, sign: p.sign }];
        }
        if (p.from === 'stock' && (t.k === 'tray' || t.k === 'out') && ws.mode === 'arrange') return [{ type: 'stockRemove', kind: p.kind, sign: p.sign }];
        return [];
      case 'cell':
        if (t.k === 'tray' || t.k === 'out') return [{ type: 'cellRemove', r: p.r, c: p.c }];
        if (t.k === 'slot') return t.r === p.r && t.c === p.c ? [] : [{ type: 'cellMove', r: p.r, c: p.c, toR: t.r, toC: t.c }];
        return [];
      case 'edge':
        if (t.k === 'tray' || t.k === 'out') return [{ type: 'edgeSet', edge: p.edge, i: p.i, sign: null }];
        return [];
      default:
        return [];
    }
  }

  const isEq = ws.t === 'eq';
  switch (p.from) {
    case 'tray': {
      if (t.k === 'area') {
        const d = dims(p.kind, 0, 3.6);
        return [{ type: 'place', kind: p.kind, sign: p.sign, at: { x: t.pt.x - d.w / 2, y: t.pt.y - d.h / 2 }, side: t.side, zone: t.zone }];
      }
      if (t.k === 'tile') {
        const f = find(ws, t.id);
        if (!f) return [];
        return [{ type: 'place', kind: p.kind, sign: p.sign, at: { x: f.t.x, y: f.t.y }, side: f.side, zone: ws.t === 'mat' ? zoneOf(ws, f.t) : undefined }];
      }
      if (t.k === 'slot' && isEq && (ws as EqWS).arr) return [{ type: 'cellPlace', kind: p.kind, sign: p.sign, r: t.r, c: t.c, from: 'tray' }];
      return [];
    }
    case 'stock':
      if (t.k === 'slot') return [{ type: 'cellPlace', kind: p.kind, sign: p.sign, r: t.r, c: t.c, from: 'stock' }];
      if (t.k === 'tray' || t.k === 'out') return [{ type: 'stockRemove', kind: p.kind, sign: p.sign }];
      return [];
    case 'cell':
      if (t.k === 'tray' || t.k === 'out' || t.k === 'area') return [{ type: 'cellRemove', r: p.r, c: p.c }];
      if (t.k === 'slot') return t.r === p.r && t.c === p.c ? [] : [{ type: 'cellMove', r: p.r, c: p.c, toR: t.r, toC: t.c }];
      return [];
    case 'edge':
      return [];
    case 'tiles': {
      if (t.k === 'tray' || t.k === 'out') return [{ type: 'remove', ids: p.ids }];
      const prim = find(ws, p.primary);
      if (!prim) return [];
      if (t.k === 'tile') {
        if (p.ids.includes(t.id)) return [];
        const target = find(ws, t.id);
        if (!target) return [];
        if (isEq && target.side !== prim.side) return { err: 'err.crossSide' };
        if (p.ids.length === 1) {
          if (target.t.kind !== prim.t.kind) return { err: 'err.unlike' };
          if (target.t.sign !== prim.t.sign) return [{ type: 'pair', a: prim.t.id, b: target.t.id }];
        }
        return [{ type: 'move', ids: p.ids, dx: target.t.x + 0.5 - prim.t.x, dy: target.t.y + 0.5 - prim.t.y }];
      }
      if (t.k === 'area') {
        if (isEq && t.side !== prim.side) return { err: 'err.crossSide' };
        return [{ type: 'move', ids: p.ids, dx: t.pt.x - p.grab.x - prim.t.x, dy: t.pt.y - p.grab.y - prim.t.y }];
      }
      return [];
    }
  }
}

/** Tap on a tray tile: put it in the next sensible spot (§9.4 tap to place). */
export function tapCmds(ws: WS, kind: Kind, sign: Sign, activeSide: Side, activeZone: number, fromStock = false): DropResult {
  if (ws.t === 'mat') return fromStock ? [] : [{ type: 'place', kind, sign, zone: ws.zones ? activeZone : undefined }];
  if (ws.t === 'eq') {
    if (ws.arr && (fromStock || ws.arr.side === activeSide)) {
      const f = firstFit(ws.arr.b, kind);
      if (!f) return { err: 'err.size' };
      return [{ type: 'cellPlace', kind, sign, r: f[0], c: f[1], from: fromStock ? 'stock' : 'tray' }];
    }
    if (fromStock) return [];
    return [{ type: 'place', kind, sign, side: activeSide }];
  }
  const b = ws.b;
  if (!fromStock) {
    const edgesEditable = ws.mode === 'factor' ? ['left', 'top'] : ws.mode === 'divide' ? ['top'] : [];
    if (edgesEditable.length && (isComplete(b) || ws.mode === 'divide')) {
      const len = kindLen(kind);
      for (const edge of edgesEditable as ('left' | 'top')[]) {
        const lens = edge === 'left' ? b.rows : b.cols;
        const signs = edge === 'left' ? b.rowSigns : b.colSigns;
        const i = lens.findIndex((l, j) => l === len && signs[j] === null);
        if (i >= 0 && isComplete(b)) return [{ type: 'edgeSet', edge, i, sign }];
      }
    }
    if (ws.mode === 'divide' || ws.mode === 'factor') return { err: 'err.size' };
  }
  const f = firstFit(b, kind);
  if (!f) return { err: 'err.size' };
  return [{ type: 'cellPlace', kind, sign, r: f[0], c: f[1], from: fromStock ? 'stock' : 'tray' }];
}
