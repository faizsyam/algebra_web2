import { Cases } from '../Cases';
import { InfoTip } from './common';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { WS, makeEq, makeMat } from '../../engine/commands';
import { emptyBuilder } from '../../engine/frame';
import { transcript } from '../../engine/transcript';
import type { Tool, TrayItem } from '../../content/types';
import { useT } from '../../i18n';
import { useStore } from '../../state/store';
import { LensSlider, Notebook, Readout, Toolbar, Tray } from '../chrome';
import { selectedCellKeys } from '../workspace/BuilderLayer';
import { ArrowLeft } from 'lucide-react';
import { useDrag } from '../dnd';
import { useSession } from '../useSession';
import { play } from '../sound';
import { dropCmds, tapCmds } from '../workspace/drop';
import { DragGhost, Workspace, WsUi, useFxTimer } from '../workspace/Workspace';

type Kind3 = 'mat' | 'frame' | 'eq';

/** Papan Bebas (§6.7): every tile and tool, no goals. */
export function FreeMat() {
  const { t } = useT();
  const settings = useStore((s) => s.settings);
  // Nothing is locked: every tile and workspace is available.
  const unlocked = { neg: true, ten: true, x: true, x2: true, frame: true, eq: true };
  const [kind, setKind] = useState<Kind3>('mat');
  const [readout, setReadout] = useState(true);
  const [nb, setNb] = useState(false);
  const [labels, setLabels] = useState(true);
  const [toast, setToast] = useState<string | null>(null);
  const tm = useRef(0);
  const showErr = useCallback(
    (k: string) => {
      play('error');
      setToast(t(k));
      window.clearTimeout(tm.current);
      tm.current = window.setTimeout(() => setToast(null), 2400);
    },
    [t],
  );
  const tray: TrayItem[] = useMemo(() => {
    const out: TrayItem[] = [];
    const add = (k: TrayItem['kind']) => {
      out.push({ kind: k, sign: 1 });
    };
    if (unlocked.x2) add('x2');
    if (unlocked.x) add('x');
    if (unlocked.ten && kind === 'mat') {
      add('hundred');
      add('ten');
    }
    add('unit');
    if (unlocked.neg) for (const it of [...out]) out.push({ kind: it.kind, sign: -1 });
    return out;
  }, [unlocked.x2, unlocked.x, unlocked.ten, unlocked.neg, kind]);
  const init = useCallback((): WS => {
    if (kind === 'eq') return makeEq([], [], 30, 10);
    if (kind === 'frame') return { t: 'frame', mode: 'arrange', b: emptyBuilder(), stock: [] };
    return makeMat([], 28, 12);
  }, [kind]);
  return <FreeInner key={kind} {...{ init, kind, setKind, tray, unlocked, readout, setReadout, nb, setNb, labels, setLabels, showErr, toast, settings }} />;
}

function FreeInner(p: {
  init: () => WS;
  kind: Kind3;
  setKind: (k: Kind3) => void;
  tray: TrayItem[];
  unlocked: Record<string, boolean>;
  readout: boolean;
  setReadout: (b: boolean) => void;
  nb: boolean;
  setNb: (b: boolean) => void;
  labels: boolean;
  setLabels: (b: boolean) => void;
  showErr: (k: string) => void;
  toast: string | null;
  settings: { tileSize: string };
}) {
  const { t } = useT();
  const s = useSession(p.init, p.showErr);
  useFxTimer(s.fx, s.setFx);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [activeSide, setActiveSide] = useState<'L' | 'R'>('L');
  const [activeZone, setActiveZone] = useState(0);
  const [lensX, setLensX] = useState<number | null>(null);
  const ui: WsUi = { sel, setSel, activeSide, setActiveSide, activeZone, setActiveZone };
  const dispatch = s.dispatch;
  useEffect(() => {
    useDrag.getState().setOnDrop((payload, target) => {
      const r = dropCmds(s.ws, payload, target);
      if ('err' in r) return p.showErr(r.err);
      for (const c of r) if (!dispatch(c)) break;
      setSel(new Set());
    });
    return () => useDrag.getState().setOnDrop(null);
  }, [s.ws, dispatch, p]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCellKeys(sel).length) {
        e.preventDefault();
        if (dispatch({ type: 'cellsRemove', keys: selectedCellKeys(sel) })) setSel(new Set());
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, sel, dispatch]);
  const tools: Tool[] =
    p.kind === 'mat'
      ? ['remove', 'flip', 'flipAll', 'pair', 'addZeroPair', 'clearZeroPairs', 'rotate', 'bulk', ...(p.unlocked.ten ? (['trade'] as Tool[]) : []), ...(p.unlocked.x ? (['lens'] as Tool[]) : [])]
      : p.kind === 'eq'
        ? ['remove', 'pair', 'addZeroPair', 'clearZeroPairs', 'bulk', 'share', 'flipSide', 'autoMirror', 'arrange', 'findSide']
        : ['flipAll'];
  const lines = useMemo(() => transcript(s.hist, s.idx), [s.hist, s.idx]);
  const u = p.settings.tileSize === 'large' ? 44 : 36;
  return (
    <div className="player free">
      <header className="topbar">
        <Link to="/" className="icon-btn" aria-label={t('btn.back')}>
          <ArrowLeft size={20} />
        </Link>
        <div className="tb-title">
          <b>{t('free.title')}</b>
        </div>
        <div className="seg small">
          <button className={p.kind === 'mat' ? 'active' : ''} onClick={() => p.setKind('mat')}>
            {t('free.mat')}
          </button>
          {p.unlocked.frame && (
            <button className={p.kind === 'frame' ? 'active' : ''} onClick={() => p.setKind('frame')}>
              {t('free.frame')}
            </button>
          )}
          {p.unlocked.eq && (
            <button className={p.kind === 'eq' ? 'active' : ''} onClick={() => p.setKind('eq')}>
              {t('free.eq')}
            </button>
          )}
        </div>
        <label className="switch small">
          <input type="checkbox" checked={p.readout} onChange={(e) => p.setReadout(e.target.checked)} /> {t('free.readout')}
        </label>
        <label className="switch small">
          <input type="checkbox" checked={p.nb} onChange={(e) => p.setNb(e.target.checked)} /> {t('free.notebook')}
        </label>
        <label className="switch small">
          <input type="checkbox" checked={p.labels} onChange={(e) => p.setLabels(e.target.checked)} /> {t('free.labels')}
        </label>
      </header>
      <div className="play free-play">
        <section className="board-col">
          <div className="board-row">
            <div className="board-main">
          <div className="tray-strip">
          <div className="tray-side">
            <div className="col-label">
              {t('ws.tray')}
              <InfoTip text={t('free.new') + ' ' + t('ws.trayHelp')} />
            </div>
          </div>
          <Tray
            items={p.tray}
            u={u}
            label={t('ws.tray')}
            counted={s.ws.t === 'eq' && s.ws.arr ? s.ws.arr.stock : []}
            onTapCounted={(k, sg) => {
              const r = tapCmds(s.ws, k, sg, activeSide, activeZone, true);
              if ('err' in r) return p.showErr(r.err);
              r.forEach((c) => dispatch(c));
            }}
            onTap={(k, sg) => {
              const r = tapCmds(s.ws, k, sg, activeSide, activeZone);
              if ('err' in r) return p.showErr(r.err);
              r.forEach((c) => dispatch(c));
            }}
          />
          </div>
            <div className="board-head">
              {p.readout ? <Readout ws={s.ws} level="L0" lensX={lensX} peekLeft={false} onPeek={() => {}} /> : <span />}
              <LensSlider lensX={lensX} setLensX={setLensX} />
              <Cases ws={s.ws} hist={s.hist.slice(0, s.idx + 1).map((h) => h.ws)} onShow={(sign) => s.dispatch({ type: 'showCase', sign })} />
            </div>
            <div className="ws-wrap">
              <Workspace ws={s.ws} dispatch={dispatch} ui={ui} X={lensX ?? 3.6} lens={lensX !== null} ghosts="none" fx={s.fx} labels={p.labels} scale={p.settings.tileSize === 'large' ? 1.25 : 1} onError={p.showErr} />
            </div>
            </div>
            <Toolbar
              ws={s.ws}
              tools={tools}
              dispatch={dispatch}
              ui={ui}
              trayKinds={[...new Set(p.tray.map((x) => x.kind))]}
              lensX={lensX}
              setLensX={setLensX}
              onError={p.showErr}
              history={{ undo: s.undo, redo: s.redo, reset: s.reset, canUndo: s.canUndo, canRedo: s.canRedo }}
            />
          </div>
          {p.nb && (
            <div className="nb-drawer open">
              <div className="nb-body">
                <Notebook lines={lines} />
              </div>
            </div>
          )}
          <p className="muted small kbd-help">{t('kbd.help')}</p>
        </section>
      </div>
      {p.toast && (
        <div className="toast" key={p.toast}>
          {p.toast}
        </div>
      )}
      <DragGhost />
    </div>
  );
}
