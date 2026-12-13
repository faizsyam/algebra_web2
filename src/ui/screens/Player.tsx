import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Stock, WS, solvedValue, sideValue, stockCount } from '../../engine/commands';
import { countTiles } from '../../engine/mat';
import { holeCount, signClashes } from '../../engine/frame';
import { P } from '../../engine/parse';
import { evalAt, fmtPoly } from '../../engine/poly';
import { rnum } from '../../engine/rational';
import { KINDS, Kind } from '../../engine/tiles';
import { notation, transcript } from '../../engine/transcript';
import { INSIGHTS, UNITS, findLesson, pickTestOut, ALL_LESSONS, stageOfUnit } from '../../content';
import { L, L10n, Puzzle, PuzzleType, UnitId, InsightId } from '../../content/types';
import { useT } from '../../i18n';
import { Attempt, useStore } from '../../state/store';
import { ANSWER_TOOLS, type AnswerTool, AnswerButtons, Keypad, LensSlider, Notebook, Readout, Toolbar, Tray } from '../chrome';
import { selectedCellKeys } from '../workspace/BuilderLayer';
import { askFor } from '../../content/ask';
import { autoSolved, isAutoPuzzle, stepProgress } from '../../content/steps';
import { ArrowLeft, Check, ChevronDown, ChevronUp, CircleCheck, Lightbulb, NotebookPen, SkipForward, Target, Trophy, Zap } from 'lucide-react';
import { useDrag } from '../dnd';
import { CheckResult, runCheck } from '../feedback';
import { M } from '../Tile';
import { useSession } from '../useSession';
import { play } from '../sound';
import { nudgeFor } from '../nudge';
import { Cases } from '../Cases';
import { dropCmds, tapCmds } from '../workspace/drop';
import { DragGhost, Workspace, WsUi, useFxTimer } from '../workspace/Workspace';
import { InfoTip, InsightCard, Marks } from './common';

type Mode = 'lesson' | 'challenge' | 'testout';

const H1: Record<PuzzleType, L10n> = {
  build: L('Kuning positif, merah negatif. Berapa yang kamu perlukan?', 'Yellow is positive, red is negative. How many do you need?'),
  read: L('Hitung setiap jenis ubin. Merah dihitung negatif.', 'Count each kind of tile. Red counts as negative.'),
  simplify: L('Ubin sejenis yang berlawanan menjadi nol.', 'Like tiles that are opposites make zero.'),
  operate: L('Apa yang terjadi saat ubin berlawanan bertemu? Kurang ubin? Tambah pasangan nol.', 'What happens when opposite tiles meet? Short of tiles? Add zero pairs.'),
  compare: L('Kerjakan kedua sisi satu per satu, lalu bandingkan.', 'Work out each side, then compare.'),
  many: L('Pasangan nol tidak mengubah nilai.', 'Zero pairs don’t change the value.'),
  constraint: L('Setiap pasangan nol menambah 2 ubin.', 'Every zero pair adds 2 tiles.'),
  frameMultiply: L('Ukuran tiap sel berasal dari baris dan kolomnya. Tanda sama → kuning.', 'Each cell’s size comes from its row and column. Same signs → yellow.'),
  frameDivide: L('Letakkan ubin besar dulu. Persegi panjangnya harus penuh.', 'Place the big tiles first. The rectangle must be completely filled.'),
  factor: L('x² di sudut, ubin x di kanan dan di bawah, satuan di sudut seberang.', 'x² in the corner, strips right and below, units in the far corner.'),
  solveLinear: L('Apa yang ada di samping x? Ambil dari kedua sisi.', 'What is next to x? Take it from both sides.'),
  solveQuadratic: L('Jadikan sisi x² sebuah persegi dulu.', 'Make the x² side into a square first.'),
  square: L('Setengah ubin x ke kanan, setengah ke bawah.', 'Half the strips go right, half go below.'),
  predict: L('Tebak dulu, lalu coba.', 'Guess first, then try it.'),
  fixit: L('Bangun versi yang benar, lalu bandingkan.', 'Build the correct version, then compare.'),
};

function goalText(pz: Puzzle): string {
  for (const v of pz.validators) {
    if (v.type === 'value' || v.type === 'simplest' || v.type === 'distinct') return fmtPoly(P(v.p));
    if (v.type === 'solved') return 'x = ' + v.v;
    if (v.type === 'roots') return v.set === 'none' ? '∅' : v.set.join(', ');
    if (v.type === 'frameEdges') return `(${v.a})(${v.b})`;
    if (v.type === 'typed') return fmtPoly(P(v.p));
    if (v.type === 'choice') return '';
  }
  return pz.jadi?.replace(/\\times/g, '×').replace(/\\div/g, '÷') ?? '';
}

function substitution(pz: Puzzle, ws: WS): string | null {
  if (!pz.eq || ws.t !== 'eq') return null;
  const v = solvedValue(ws);
  if (!v) return null;
  const x = rnum(v);
  const a = evalAt(P(pz.eq.L), x);
  const b = evalAt(P(pz.eq.R), x);
  return `x = ${x}:\\; ${pz.eq.L} \\to ${a},\\; ${pz.eq.R} \\to ${b} \\; ${a === b ? '\\checkmark' : '\\neq'}`;
}

export function Player({ mode }: { mode: Mode }) {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { t, tr } = useT();
  const store = useStore();
  const ctx = useMemo(() => {
    if (mode === 'lesson') {
      const f = findLesson(id);
      if (!f) return null;
      return { title: tr(f.lesson.title), num: f.lesson.num, aim: tr(f.lesson.desc), puzzles: f.lesson.puzzles, unit: f.unit, lessonId: f.lesson.id };
    }
    const u = UNITS[id as UnitId];
    if (!u) return null;
    return {
      title: (mode === 'challenge' ? t('stage.challenge') : t('stage.testOut')) + ' · ' + tr(u.title),
      num: '',
      aim: '',
      puzzles: mode === 'challenge' ? u.challenge : pickTestOut(u),
      unit: u,
      lessonId: null as string | null,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, id]);

  const startIdx = mode === 'lesson' && store.resume?.lessonId === id ? Math.min(store.resume.puzzleIndex, (ctx?.puzzles.length ?? 1) - 1) : 0;
  const [i, setI] = useState(startIdx);
  const results = useRef<Record<string, Attempt & { skipped?: boolean }>>({});
  const earned = useRef<InsightId[]>([]);
  const jadis = useRef<string[]>([]);
  const [done, setDone] = useState(false);

  if (!ctx) return <div className="center-msg">Not found. <Link to="/">Home</Link></div>;
  const pz = ctx.puzzles[i];

  const advance = () => {
    const ni = i + 1;
    if (ni >= ctx.puzzles.length) {
      finish();
      return;
    }
    setI(ni);
    if (ctx.lessonId) store.setResume({ lessonId: ctx.lessonId, puzzleIndex: ni });
  };

  const finish = () => {
    const res = results.current;
    if (mode === 'lesson' && ctx.lessonId) {
      const master = ctx.puzzles.filter((p) => p.phase === 'master');
      const indep = master.filter((p) => {
        const a = res[p.id];
        return a?.solved && a.maxHint <= 1 && a.checks <= 2 && a.peeks <= 2;
      }).length;
      const bonus = ctx.puzzles.filter((p) => p.phase === 'bonus').some((p) => res[p.id]?.solved);
      store.setLesson(ctx.lessonId, { complete: true, mastered: indep >= master.length - 1, bonus, lastPuzzle: 0 });
      store.setResume(undefined);
    } else {
      const ok = ctx.puzzles.filter((p) => res[p.id]?.solved && res[p.id].maxHint < 3).length >= ctx.puzzles.length - 1;
      if (ok) store.setUnit(ctx.unit.id, mode === 'challenge' ? { challengePassed: true } : { testedOut: true });
    }
    setDone(true);
    if (mode === 'lesson' || ctx.puzzles.filter((p) => res[p.id]?.solved && res[p.id].maxHint < 3).length >= ctx.puzzles.length - 1) play('complete');
  };

  if (done) {
    const res = results.current;
    const passed = mode !== 'lesson' && ctx.puzzles.filter((p) => res[p.id]?.solved && res[p.id].maxHint < 3).length >= ctx.puzzles.length - 1;
    const lp = ctx.lessonId ? useStore.getState().lessons[ctx.lessonId] : undefined;
    const idx = ctx.lessonId ? ALL_LESSONS.findIndex((l) => l.id === ctx.lessonId) : -1;
    const next = idx >= 0 ? ALL_LESSONS[idx + 1] : undefined;
    const sameUnit = next && ctx.unit.lessons.some((l) => l.id === next.id);
    return (
      <div className="wrap-screen">
        <div className="wrap-card">
          <h1>{mode === 'lesson' ? t('wrap.title') : passed ? t('wrap.passed') : t('wrap.notPassed')}</h1>
          <p className="muted">{ctx.title}</p>
          {mode === 'lesson' && lp && (
            <div className="wrap-marks">
              <Marks p={lp} size={36} labels />
            </div>
          )}
          {earned.current.map((iid) => (
            <InsightCard key={iid} id={iid} />
          ))}
          {jadis.current.length > 0 && (
            <div className="wrap-replay">
              <h3>{t('notebook.title')}</h3>
              <ol>
                {jadis.current.map((j, k) => (
                  <li key={k} style={{ animationDelay: `${k * 120}ms` }}>
                    <b>{t('notebook.so')}</b> <M tex={j} />
                  </li>
                ))}
              </ol>
            </div>
          )}
          <div className="wrap-actions">
            {mode === 'lesson' && next && sameUnit && (
              <button className="btn primary" onClick={() => nav(`/lesson/${next.id}`)}>
                {t('btn.nextLesson')}
              </button>
            )}
            {mode === 'lesson' && (!next || !sameUnit) && (
              <button className="btn primary" onClick={() => nav(`/stage/${stageOfUnit(ctx.unit.id).id}`)}>
                {t('stage.challenge')}
              </button>
            )}
            {mode !== 'lesson' && (
              <button className="btn primary" onClick={() => nav('/')}>
                {t('btn.home')}
              </button>
            )}
            <button className="btn" onClick={() => window.location.reload()}>
              {t('btn.replay')}
            </button>
            <button className="btn ghost" onClick={() => nav(`/stage/${stageOfUnit(ctx.unit.id).id}`)}>
              {t('btn.back')}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <PuzzleRun
      key={pz.id + ':' + i}
      pz={pz}
      title={ctx.title}
      num={ctx.num}
      aim={ctx.aim}
      index={i}
      total={ctx.puzzles.length}
      phases={ctx.puzzles.map((p) => p.phase)}
      stage={stageOfUnit(ctx.unit.id).n}
      allowSkip={mode !== 'lesson' || pz.phase === 'bonus'}
      mode={mode}
      onBack={() => nav(`/stage/${stageOfUnit(ctx.unit.id).id}`)}
      onSolved={(a) => {
        results.current[pz.id] = a;
        store.recordAttempt(pz.id, a);
        if (pz.insight && !earned.current.includes(pz.insight)) {
          earned.current.push(pz.insight);
          store.addInsight(pz.insight);
          window.setTimeout(() => play('insight'), 650);
        }
        if (pz.jadi) jadis.current.push(pz.jadi);
      }}
      onNext={advance}
      onSkip={() => {
        results.current[pz.id] = { solved: false, checks: 0, maxHint: 0, peeks: 0, ms: 0, skipped: true };
        advance();
      }}
    />
  );
}

interface RunProps {
  pz: Puzzle;
  title: string;
  /** what this lesson is about, shown above every task so the purpose is never lost */
  aim: string;
  num: string;
  index: number;
  total: number;
  phases: Puzzle['phase'][];
  stage: number;
  allowSkip: boolean;
  mode: Mode;
  onBack: () => void;
  onSolved: (a: Attempt) => void;
  onNext: () => void;
  onSkip: () => void;
}

function PuzzleRun(p: RunProps) {
  const { pz } = p;
  const { t, tr } = useT();
  const settings = useStore((s) => s.settings);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<number>(0);
  const showErr = useCallback(
    (k: string) => {
      play('error');
      setToast(t(k));
      nudgeFor(k);
      window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 2600);
    },
    [t],
  );
  const s = useSession(pz.ws, showErr);
  useFxTimer(s.fx, s.setFx);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [activeSide, setActiveSide] = useState<'L' | 'R'>('L');
  const [activeZone, setActiveZone] = useState(0);
  const ui: WsUi = { sel, setSel, activeSide, setActiveSide, activeZone, setActiveZone };
  const [lensX, setLensX] = useState<number | null>(pz.lensAt ?? null);
  const [typed, setTyped] = useState('');
  const [choice, setChoice] = useState<string | null>(null);
  const [predicted, setPredicted] = useState<string | null>(pz.predict ? null : 'n/a');
  const [hint, setHint] = useState(0);
  const [hintOpen, setHintOpen] = useState(false);
  const [checks, setChecks] = useState(0);
  const [peeks, setPeeks] = useState(0);
  const [peekUntil, setPeekUntil] = useState(0);
  const [sheet, setSheet] = useState<CheckResult | null>(null);
  const [solved, setSolved] = useState(false);
  const [highlight, setHighlight] = useState<Kind[] | undefined>();
  const [badCells, setBadCells] = useState<Set<string> | undefined>();
  const [saved, setSaved] = useState<string[]>([]);
  const [nbOpen, setNbOpen] = useState(false);
  const [picked, setPicked] = useState<number | null>(null);
  const start = useRef(Date.now());
  const stepReached = useRef(0);
  const [, force] = useState(0);

  // live: clear diff highlights once the student acts
  useEffect(() => {
    setHighlight(undefined);
    setBadCells(undefined);
  }, [s.idx]);

  // peek timer
  useEffect(() => {
    if (!peekUntil) return;
    const h = window.setTimeout(() => setPeekUntil(0), Math.max(0, peekUntil - Date.now()));
    return () => window.clearTimeout(h);
  }, [peekUntil]);

  const succeed = useCallback(() => {
    if (solved) return;
    setSolved(true);
    p.onSolved({ solved: true, checks, maxHint: hint as 0 | 1 | 2 | 3, peeks, ms: Date.now() - start.current });
    setSheet({ ok: true });
    play('correct');
  }, [solved, checks, hint, peeks, p]);

  useEffect(() => {
    if (sheet && !sheet.ok) play('wrong');
  }, [sheet]);

  // discover steps
  useEffect(() => {
    if (!pz.steps) return;
    const auto = isAutoPuzzle(pz);
    let n = stepProgress(pz.steps, s.ws, stepReached.current, s.hist[0].ws);
    // a correct board finishes the puzzle even if it was reached by a route the steps did not foresee
    if (auto && n < pz.steps.length && autoSolved(pz, s.ws, n, s.idx > 0)) n = pz.steps.length;
    if (n !== stepReached.current) {
      if (n > stepReached.current && n < pz.steps.length) play('step');
      stepReached.current = n;
      force((x) => x + 1);
    }
    if (auto && n === pz.steps.length && !solved) {
      const h = window.setTimeout(succeed, 450);
      return () => window.clearTimeout(h);
    }
  }, [s.ws, s.hist, s.idx, pz, solved, succeed]);

  // drop handler registration
  const dispatch = s.dispatch;
  useEffect(() => {
    useDrag.getState().setOnDrop((payload, target) => {
      const r = dropCmds(s.ws, payload, target);
      if ('err' in r) {
        showErr(r.err);
        return;
      }
      for (const c of r) if (!dispatch(c)) break;
      setSel(new Set());
    });
    return () => useDrag.getState().setOnDrop(null);
  }, [s.ws, dispatch, showErr]);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === 'INPUT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        s.redo();
      } else if ((e.key === 'z' || e.key === 'Z') && !e.ctrlKey && pz.tools.includes('addZeroPair')) {
        dispatch({ type: 'addZeroPair', kind: 'unit', side: s.ws.t === 'eq' ? activeSide : undefined });
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCellKeys(sel).length) {
        e.preventDefault();
        if (dispatch({ type: 'cellsRemove', keys: selectedCellKeys(sel) })) setSel(new Set());
      } else if (e.key === 'Enter' && sheet?.ok) p.onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [s, sheet, p, pz.tools, dispatch, activeSide, sel]);

  const onTray = (kind: Kind, sign: 1 | -1, fromStock = false) => {
    const r = tapCmds(s.ws, kind, sign, activeSide, activeZone, fromStock);
    if ('err' in r) return showErr(r.err);
    for (const c of r) if (!dispatch(c)) break;
  };

  const doCheck = (extra: { impossible?: boolean; noSolution?: boolean; choice?: string } = {}) => {
    const ans = { typed, choice: extra.choice ?? choice ?? undefined, impossible: extra.impossible, noSolution: extra.noSolution };
    setChecks((c) => c + 1);
    if (pz.distinct) {
      const others = { ...pz, validators: pz.validators.filter((v) => v.type !== 'distinct') };
      const base = runCheck({ ...others, validators: [...others.validators, pz.validators.find((v) => v.type === 'distinct')!] }, s.ws, ans);
      if (!base.ok) return (setSheet(base), nudgeFor(base.key));
      const key = s.ws.t === 'mat' ? JSON.stringify(countTiles(s.ws.tiles)) : '';
      if (s.ws.t === 'mat' && !s.ws.tiles.length) return (setSheet({ ok: false, key: 'fb.boardEmpty' }), nudgeFor('fb.boardEmpty'));
      if (saved.includes(key)) return setSheet({ ok: false, key: 'fb.distinctSame' });
      const ns = [...saved, key];
      setSaved(ns);
      if (ns.length >= pz.distinct) return succeed();
      play('step');
      setToast(t('fb.distinctSaved', { k: pz.distinct - ns.length }));
      s.reset();
      return;
    }
    const r = runCheck(pz, s.ws, ans);
    if (r.ok) return succeed();
    setHighlight(r.highlight);
    setBadCells(r.badCells);
    setSheet(r);
    nudgeFor(r.key);
  };

  const onAnswerButton = (k: AnswerTool) => {
    if (k === 'impossible') doCheck({ impossible: true });
    else if (k === 'noReal') doCheck({ noSolution: true });
    else {
      setChoice(k);
      doCheck({ choice: k });
    }
  };

  const stepText = pz.steps && stepReached.current < pz.steps.length ? tr(pz.steps[stepReached.current].text) : null;
  const level = pz.readout;
  const clashNote = useMemo(() => {
    const b = s.ws.t === 'frame' && (s.ws.mode === 'arrange' || s.ws.mode === 'factor') ? s.ws.b : s.ws.t === 'eq' && s.ws.arr ? s.ws.arr.b : null;
    const c = b ? signClashes(b)[0] : undefined;
    if (!c) return null;
    const sg = (x: number) => (x > 0 ? '+' : '−');
    const col = (x: number, id: boolean) => (x > 0 ? (id ? 'kuning' : 'yellow') : id ? 'merah' : 'red');
    return L(
      `Ubin bertanda ! salah tanda. Di barisnya ada ubin x ${col(c.rs, true)} (${sg(c.rs)}) dan di kolomnya ubin x ${col(c.cs, true)} (${sg(c.cs)}), jadi ubin di sini harus (${sg(c.rs)}) × (${sg(c.cs)}) = ${sg(c.want)}: ${col(c.want, true)}.`,
      `The tiles marked ! have the wrong sign. Their row has a ${col(c.rs, false)} strip (${sg(c.rs)}) and their column a ${col(c.cs, false)} strip (${sg(c.cs)}), so a tile here must be (${sg(c.rs)}) × (${sg(c.cs)}) = ${sg(c.want)}: ${col(c.want, false)}.`,
    );
  }, [s.ws]);
  // all tiles used but the rectangle still has gaps: say so on the board, next to the marked gaps
  const holeNote = useMemo(() => {
    if (pz.impossible || s.ws.t !== 'frame' || (s.ws.mode !== 'divide' && s.ws.mode !== 'factor')) return null;
    const holes = holeCount(s.ws.b);
    if (!holes || stockCount(s.ws.stock) > 0 || !Object.keys(s.ws.b.cells).length) return null;
    return holes === 1 ? t('board.hole1') : t('board.holes', { n: holes });
  }, [s.ws, t, pz.impossible]);
  const lines = useMemo(() => transcript(s.hist, s.idx, s.hist[0].ws.t === 'eq' ? pz.goal : undefined), [s.hist, s.idx, pz.goal]);
  const showFinal = solved ? pz.jadi ?? null : null;
  const stock = s.ws.t === 'frame' ? s.ws.stock : s.ws.t === 'eq' && s.ws.arr ? s.ws.arr.stock : [];
  // the puzzle's own (counted) tiles, kept in view at ×0 once used so the learner sees nothing is left
  const counted = useMemo(() => {
    const hasStock = s.ws.t === 'frame' || (s.ws.t === 'eq' && !!s.ws.arr);
    if (!hasStock) return [];
    const seen = new Map<string, Stock>();
    for (const h of s.hist.slice(0, s.idx + 1)) {
      const st = h.ws.t === 'frame' ? h.ws.stock : h.ws.t === 'eq' && h.ws.arr ? h.ws.arr.stock : [];
      for (const e of st) if (!seen.has(e.kind + e.sign)) seen.set(e.kind + e.sign, { kind: e.kind, sign: e.sign, n: 0 });
    }
    for (const e of stock) seen.set(e.kind + e.sign, { ...e });
    return [...seen.values()].sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || b.sign - a.sign);
  }, [s.hist, s.idx, s.ws, stock]);
  // kinds offered by Add zero pair / Add many: the extra tiles plus every kind the puzzle started with
  // (not only what is left, or a used-up x strip could never get a zero pair). Zero pairs of x² never help a rectangle.
  // With x² in play a zero pair of strips is always an option, even when the puzzle starts with no strips (x² − 9).
  const zeroExtra: Kind[] = s.ws.t === 'frame' && pz.tools.includes('stockZeroPair') ? [...(counted.some((x) => x.kind === 'x2') ? (['x'] as Kind[]) : []), 'unit'] : [];
  const trayKinds = [...new Set([...pz.tray.map((x) => x.kind), ...counted.map((x) => x.kind).filter((k) => !(s.ws.t === 'frame' && k === 'x2')), ...zeroExtra])].sort((a, b) => KINDS.indexOf(a) - KINDS.indexOf(b));
  const uTray = settings.tileSize === 'large' ? 44 : 36;
  const notebookShown = level !== 'L2' && level !== 'L3' ? true : solved;
  const hintTexts = [pz.hints?.[0] ?? H1[pz.type], pz.hints?.[1], pz.hints?.[2]];
  const hintBody = (n: number) => {
    if (n === 1) return tr(hintTexts[0]);
    if (n === 2) return hintTexts[1] ? tr(hintTexts[1]) : t('hint.H2', { tools: pz.tools.map((x) => t('tool.' + x)).join(', ') || '—' });
    return hintTexts[2] ? tr(hintTexts[2]) : t('hint.H3', { goal: goalText(pz) || '…' });
  };
  const sub = solved ? substitution(pz, s.ws) : null;
  void notation;
  void sideValue;

  const promptText = tr(pz.text);
  const hot = useMemo(() => {
    const txt = ((stepText ?? '') + ' ' + promptText).toLowerCase();
    return new Set(pz.tools.filter((x) => txt.includes(t('tool.' + x).toLowerCase())).concat(pz.tools.includes('stockZeroPair') && txt.includes(t('tool.addZeroPair').toLowerCase()) ? ['stockZeroPair'] : []));
  }, [promptText, stepText, pz.tools, t]);
  const ask = askFor(pz);
  const needsAnswer = !!(pz.answer || pz.choice || pz.tools.some((x) => (ANSWER_TOOLS as readonly string[]).includes(x)));
  const autoDone = !!pz.steps && !needsAnswer;
  const lastLine = lines[lines.length - 1];

  return (
    <div className={`player stage-${p.stage}${p.mode !== 'lesson' ? ' test-mode' : ''}`}>
      <header className="topbar">
        <button className="icon-btn" onClick={p.onBack} aria-label={t('btn.back')} title={t('btn.back')}>
          <ArrowLeft size={20} />
        </button>
        {p.mode !== 'lesson' && (
          <span className={`test-badge ${p.mode}`}>
            {p.mode === 'challenge' ? <Trophy size={14} /> : <Zap size={14} />} {t('stage.kindTest')}
          </span>
        )}
        <div className="tb-title">
          <b>{p.num}</b> {p.title}
        </div>
        <div className="dots" aria-label={`${p.index + 1} / ${p.total}`}>
          {p.phases.map((ph, k) => (
            <span key={k} className={`dot ${ph}${k < p.index ? ' done' : ''}${k === p.index ? ' cur' : ''}`} />
          ))}
          <span className="dots-n">
            {p.index + 1}/{p.total}
          </span>
        </div>
        <button className={`btn small hint-btn${checks >= 3 && !hintOpen ? ' pulse' : ''}`} onClick={() => (setHintOpen(true), setHint((h) => Math.max(h, 1)))}>
          <Lightbulb size={16} /> <span className="hide-sm">{t('btn.hint')}</span>
        </button>
      </header>

      <div className="play">
        <aside className="task-col">
          <div className="prompt" key={'p' + pz.id}>
            <div className="prompt-top">
              <span className={`phase-chip ${pz.phase}`}>{t('phase.' + pz.phase)}</span>
              <span className="task-label">{t('task.title')}</span>
            </div>
            {p.aim && (
              <p className="prompt-aim">
                <Target size={14} aria-hidden /> {p.aim}
              </p>
            )}
            {pz.goal && (
              <div className="prompt-goal">
                <M tex={pz.goal} />
              </div>
            )}
            <p className="prompt-text">{promptText}</p>
            {pz.steps && (
              <ol className="steps">
                {pz.steps.map((st, k) => (
                  <li key={k} className={`step${k < stepReached.current ? ' done' : ''}${k === stepReached.current ? ' cur' : ''}`}>
                    <span className="step-dot">{k < stepReached.current ? <Check size={12} strokeWidth={3} /> : k + 1}</span>
                    <span className="step-txt">{tr(st.text)}</span>
                  </li>
                ))}
              </ol>
            )}

          </div>

          <div className="answer-panel" key={'a' + pz.id}>
            {ask ? (
              <div className="answer-q">
                <span className="task-label">{t('task.ask')}</span>
                <span>{tr(ask)}</span>
              </div>
            ) : (
              needsAnswer && !pz.answer && <div className="col-label">{t('task.answer')}</div>
            )}
            {pz.choice && (
              <div className="choice">
                <span className="choice-q">{tr(pz.choice.q)}</span>
                <div className="choice-opts">
                  {pz.choice.options.map((o) => (
                    <button key={o.id} className={`chip big${choice === o.id ? ' active' : ''}`} onClick={() => setChoice(o.id)}>
                      {tr(o.label)}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {pz.answer && (
              <Keypad value={typed} onChange={setTyped} onEnter={() => doCheck()} stage4={p.stage === 4} label={ask ? t('answer.label') : pz.answer.roots ? t('answer.roots') : pz.answer.label ? tr(pz.answer.label) : t('answer.label')} />
            )}
            <AnswerButtons tools={pz.tools} ws={s.ws} onAnswer={onAnswerButton} />
            {!needsAnswer && !autoDone && <p className="muted small answer-note">{t('task.buildThenCheck')}</p>}
            {autoDone && !solved && <p className="muted small answer-note">{t('task.auto')}</p>}

            <div className="check-row">
              {p.allowSkip && !solved && (
                <button className="btn ghost small" onClick={p.onSkip}>
                  <SkipForward size={16} /> {pz.phase === 'bonus' ? t('btn.skip') : t('btn.skipQ')}
                </button>
              )}
              {!autoDone && (
                <button className="btn primary check-btn" onClick={() => doCheck()} disabled={solved}>
                  <CircleCheck size={18} /> {pz.distinct ? t('btn.saveWay') : t('btn.check')}
                </button>
              )}
            </div>
          </div>
        </aside>

        <section className="board-col">
          <div className="board-row">
            <div className="board-main">
          {(pz.tray.length > 0 || counted.length > 0) && (
            <div className="tray-strip">
              <div className="tray-side">
                <div className="col-label">
                  {t('ws.tray')}
                  <InfoTip text={t(counted.length ? (pz.tray.length ? 'ws.mixedHelp' : 'ws.countedHelp') : 'ws.trayHelp')} />
                </div>
              </div>
              <Tray items={pz.tray} counted={counted} u={uTray} onTap={(k, sg) => onTray(k, sg)} onTapCounted={(k, sg) => onTray(k, sg, true)} label={t('ws.tray')} />
            </div>
          )}
            <div className="board-head">
              <Readout ws={s.ws} level={level} lensX={lensX} peekLeft={peekUntil > Date.now()} onPeek={() => (setPeeks((n) => n + 1), setPeekUntil(Date.now() + 2000))} />
              <LensSlider lensX={lensX} setLensX={setLensX} />
              <Cases ws={s.ws} hist={s.hist.slice(0, s.idx + 1).map((h) => h.ws)} onShow={(sign) => s.dispatch({ type: 'showCase', sign })} />
              {clashNote ? (
                <p className="board-note warn" role="status">
                  {tr(clashNote)}
                </p>
              ) : (
                holeNote && (
                  <p className="board-note warn" role="status" key="holes">
                    {holeNote}
                  </p>
                )
              )}
            </div>
            <div className="ws-wrap">
              <Workspace
                ws={s.ws}
                dispatch={dispatch}
                ui={ui}
                X={lensX ?? 3.6}
                lens={lensX !== null}
                ghosts={pz.ghosts ?? 'full'}
                zoneLabels={pz.zoneLabels?.map(tr)}
                highlight={highlight}
                badCells={badCells}
                fx={s.fx}
                labels
                scale={settings.tileSize === 'large' ? 1.25 : 1}
                onError={showErr}
              />
            </div>
            </div>
            <Toolbar
              ws={s.ws}
              tools={pz.tools}
              dispatch={dispatch}
              ui={ui}
              trayKinds={trayKinds.length ? trayKinds : ['unit']}
              lensX={lensX}
              setLensX={setLensX}
              onError={showErr}
              hot={hot}
              history={{ undo: s.undo, redo: s.redo, reset: s.reset, canUndo: s.canUndo, canRedo: s.canRedo }}
            />
          </div>

          <div className={`nb-drawer${nbOpen ? ' open' : ''}`}>
            <button className="nb-bar" onClick={() => setNbOpen((o) => !o)} aria-expanded={nbOpen}>
              <NotebookPen size={16} />
              <b>{t('notebook.title')}</b>
              {!nbOpen && notebookShown && lastLine && lines.length > 1 && (
                <span className="nb-last">
                  <M tex={lastLine.tex} />
                </span>
              )}
              <span className="nb-toggle-txt">
                {nbOpen ? t('notebook.hide') : t('notebook.show')} {nbOpen ? <ChevronDown size={16} /> : <ChevronUp size={16} />}
              </span>
            </button>
            {nbOpen && (
              <div className="nb-body">
                {notebookShown ? (
                  <Notebook
                    lines={lines}
                    final={showFinal}
                    picked={picked}
                    onPick={setPicked}
                    onContinue={() => {
                      if (picked !== null) s.goTo(lines[picked].idx);
                      setPicked(null);
                    }}
                  />
                ) : (
                  <p className="muted notebook">{t('readout.hidden')}</p>
                )}
              </div>
            )}
          </div>
        </section>

      </div>

      {pz.predict && predicted === null && (
        <div className="overlay">
          <div className="modal">
            <h3>{tr(pz.predict.q)}</h3>
            <div className="choice">
              {pz.predict.options.map((o) => (
                <button key={o.id} className="chip big" onClick={() => setPredicted(o.id)}>
                  {tr(o.label)}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {hintOpen && (
        <div className="hint-panel" role="dialog">
          <div className="hint-head">
            <b>
              {t('hint.title')} {hint}/3
            </b>
            <button className="icon-btn" onClick={() => setHintOpen(false)} aria-label={t('btn.close')}>
              ×
            </button>
          </div>
          {[1, 2, 3].filter((n) => n <= hint).map((n) => (
            <p key={n} className={`hint-l${n}`}>
              {hintBody(n)}
            </p>
          ))}
          {hint < 3 && (
            <button className="btn small" onClick={() => setHint((h) => h + 1)}>
              {t('hint.more')}
            </button>
          )}
        </div>
      )}

      {sheet && (
        <div className={`sheet ${sheet.ok ? 'ok' : 'bad'}`} role="status">
          {sheet.ok ? (
            <>
              <div className="sheet-row">
                <span className="sheet-icon">✓</span>
                <div>
                  <b>{t('fb.correct')}</b>
                  <p>{pz.success ? tr(pz.success) : pz.jadi ? '' : ''}</p>
                  {!pz.success && pz.jadi && (
                    <p>
                      {t('notebook.so')} <M tex={pz.jadi} />
                    </p>
                  )}
                  {sub && (
                    <p className="sub-check">
                      {t('notebook.check')}: <M tex={sub} />
                    </p>
                  )}
                </div>
              </div>
              {pz.insight && <InsightCard id={pz.insight} compact />}
              <button className="btn primary" onClick={p.onNext} autoFocus>
                {t('btn.next')}
              </button>
            </>
          ) : (
            <>
              <div className="sheet-row">
                <span className="sheet-icon">•</span>
                <div>
                  <b>{t('fb.tryAgain')}</b>
                  <p>
                    {t(sheet.key, Object.fromEntries(Object.entries(sheet.params ?? {}).map(([k, v]) => [k, typeof v === 'string' && v.startsWith('form.') ? t(v) : v])))}
                  </p>
                </div>
              </div>
              <button className="btn" onClick={() => setSheet(null)}>
                {t('btn.close')}
              </button>
            </>
          )}
        </div>
      )}
      {toast && (
        <div className="toast" key={toast}>
          {toast}
        </div>
      )}
      <DragGhost />
    </div>
  );
}

export { INSIGHTS };
