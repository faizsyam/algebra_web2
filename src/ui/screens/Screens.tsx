import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { INSIGHTS, STAGES, findLesson, stageOfUnit, lessonState, nextLesson, pendingPrereqs, requiredLessons, unitStatus, type LessonState, type UnitStatus } from '../../content';
import { ArrowLeft, ArrowRight, BookOpen, CircleCheck, Info, RotateCcw, Settings, Shapes, Sparkles, Trophy, Zap } from 'lucide-react';
import { useT, useLocale, detectLocale } from '../../i18n';
import { M, TileShape } from '../Tile';
import type { Kind } from '../../engine/tiles';
import { useStore } from '../../state/store';
import { Flag, Marks, StageArt, InsightCard } from './common';
import { play } from '../sound';

export function StatusIcon({ state, size = 22 }: { state: LessonState; size?: number }) {
  const { t } = useT();
  const label = state === 'done' ? t('status.done') : state === 'partial' ? t('status.partial') : t('status.new');
  return (
    <svg className={`status-icon ${state}`} width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={label}>
      <title>{label}</title>
      <circle cx="12" cy="12" r="10" className="si-ring" />
      {state === 'partial' && <path d="M12 2 A10 10 0 0 1 12 22 Z" className="si-fill" />}
      {state === 'done' && (
        <>
          <circle cx="12" cy="12" r="10" className="si-fill" />
          <path d="M7.5 12.5l3 3 6-6.5" className="si-check" />
        </>
      )}
    </svg>
  );
}

function unitState(st: UnitStatus): LessonState {
  return st === 'complete' || st === 'testedOut' ? 'done' : st === 'partial' ? 'partial' : 'new';
}

export function Home() {
  const { t, tr } = useT();
  const save = useStore();
  const nav = useNavigate();
  const resume = save.resume ? findLesson(save.resume.lessonId)?.lesson : null;
  const next = resume ?? nextLesson(save);
  const nextAt = next ? findLesson(next.id) : null;
  const nextStage = nextAt ? stageOfUnit(nextAt.unit.id) : null;
  // a first visit (nothing started yet) gets the welcome instead of a Continue card
  const isNew = !save.resume && Object.keys(save.lessons).length === 0 && Object.keys(save.units).length === 0;
  return (
    <div className="page home">
      <header className="home-head">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <StageArt art="square" size={34} />
          </span>
          <div>
            <h1>{t('app.name')}</h1>
            <p className="muted brand-tag">{t('app.tag')}</p>
          </div>
        </div>
        <nav className="home-nav">
          <Link to="/insights" className="btn ghost nav-insights" aria-label={`${t('home.insights')} (${save.insights.length})`}>
            <Sparkles size={16} /> <span className="hide-sm">{t('home.insights')}</span>
            <span className="nav-count">{save.insights.length}</span>
          </Link>
          <Link to="/settings" className="icon-btn" aria-label={t('home.settings')} title={t('home.settings')}>
            <Settings size={20} />
          </Link>
        </nav>
      </header>

      <Welcome
        cont={
          isNew
            ? { label: t('welcome.start'), go: () => (save.setPlacement('beginning'), nav('/lesson/s1.l1')) }
            : next && nextAt && nextStage
              ? { label: t('welcome.continue'), where: `${next.num} ${tr(next.title)} · ${tr(nextStage.title)}`, go: () => nav(`/lesson/${next.id}`) }
              : null
        }
      />

      <ol className="stage-list">
        {STAGES.map((st) => {
          const statuses = st.units.map((u) => unitStatus(u.id, save));
          const state: LessonState = statuses.every((x) => unitState(x) === 'done') ? 'done' : statuses.some((x) => x !== 'new') ? 'partial' : 'new';
          const req = st.units.flatMap((u) => requiredLessons(u));
          const nDone = req.filter((l) => save.lessons[l.id]?.complete).length;
          return (
            <li key={st.id} className={`stage-row ${state}`}>
              <Link to={`/stage/${st.id}`} className="stage-link">
                <StageArt art={st.art} />
                <div className="stage-info">
                  <div className="stage-title">
                    <span className="stage-n">{st.n}</span> {tr(st.title)}
                  </div>
                  <div className="lesson-bar">
                    {st.units.map((u, ui) => (
                      <span key={u.id} className="lb-unit">
                        {ui > 0 && <span className="lb-sep" />}
                        {u.lessons.map((l) => (
                          <span key={l.id} className={`lb-tile ${lessonState(l, save)}${l.optional ? ' opt' : ''}`} title={`${l.num} ${tr(l.title)}`} />
                        ))}
                        <span className={`lb-test${save.units[u.id]?.challengePassed || save.units[u.id]?.testedOut ? ' on' : ''}`} title={t('stage.challenge')}>
                          <Trophy size={12} />
                        </span>
                      </span>
                    ))}
                  </div>
                  <div className="stage-meta small">
                    <span className={`status-text ${state}`}>
                      {statuses.includes('testedOut') && state === 'done' ? t('status.testedOut') : t('status.' + (state === 'done' ? 'done' : state === 'partial' ? 'partial' : 'new'))}
                    </span>
                    <span className="muted"> · {t('home.lessonsDone', { n: nDone, m: req.length })}</span>
                  </div>
                </div>
                <StatusIcon state={state} size={26} />
              </Link>
            </li>
          );
        })}
      </ol>

      <Link to="/free" className="btn free-btn">
        <Shapes size={16} /> {t('home.freeMat')}
      </Link>
    </div>
  );
}

export function StageScreen() {
  const { id } = useParams();
  const { t, tr } = useT();
  const save = useStore();
  const st = STAGES.find((s) => s.id === id);
  if (!st) return <div className="center-msg">Not found</div>;
  return (
    <div className="page stage-page">
      <header className="page-head">
        <Link to="/" className="icon-btn" aria-label={t('btn.back')}>
          <ArrowLeft size={20} />
        </Link>
        <div>
          <h1>
            <span className="stage-n">{st.n}</span> {tr(st.title)}
          </h1>
          <p className="muted">{tr(st.question)}</p>
        </div>
      </header>
      {st.units.map((u) => {
        const status = unitStatus(u.id, save);
        const pre = pendingPrereqs(u, save);
        const up = save.units[u.id];
        const chTried = u.challenge.some((p) => save.attempts[p.id]);
        return (
          <section key={u.id} className="unit">
            {st.units.length > 1 && <h2 className="unit-head">{u.id === 's2a' ? t('stage.partA') : t('stage.partB')}</h2>}
            {pre.length > 0 && status === 'new' && (
              <p className="advice small">
                <Info size={14} />{' '}
                {t('stage.recommended', {
                  u: pre.map((x) => tr(x.title)).join(' + '),
                })}
              </p>
            )}
            <h3 className="sec-head">
              <BookOpen size={16} /> {t('stage.lessons')}
            </h3>
            <ol className="lesson-list">
              {u.lessons.map((l) => {
                const ls = lessonState(l, save);
                return (
                  <li key={l.id} className={`lesson-row ${ls}`}>
                    <Link to={`/lesson/${l.id}`}>
                      <StatusIcon state={ls} />
                      <span className="lr-num">{l.num}</span>
                      <span className="lr-body">
                        <span className="lr-title">
                          {tr(l.title)} {l.optional && <em className="muted small">({t('stage.optional')})</em>}
                        </span>
                        <span className="lr-desc muted">{tr(l.desc)}</span>
                      </span>
                      <Marks p={save.lessons[l.id]} />
                    </Link>
                  </li>
                );
              })}
            </ol>
            <h3 className="sec-head tests">
              <Trophy size={16} /> {t('stage.tests')} <span className="muted small">— {t('stage.testsDesc')}</span>
            </h3>
            <div className="test-cards">
              <Link to={`/challenge/${u.id}`} className={`test-card challenge${up?.challengePassed ? ' passed' : ''}`}>
                <span className="tc-icon">
                  <Trophy size={22} />
                </span>
                <span className="tc-body">
                  <span className="tc-kind">{t('stage.kindTest')}</span>
                  <b>{t('stage.challenge')}</b>
                  <span className="small muted">{t('stage.challengeDesc')}</span>
                </span>
                <span className={`pill ${up?.challengePassed ? 'ok' : chTried ? 'warn' : ''}`}>{up?.challengePassed ? t('status.passed') : chTried ? t('status.notPassed') : t('status.new')}</span>
              </Link>
              {u.id !== 's4' && (
                <Link to={`/testout/${u.id}`} className={`test-card quick${up?.testedOut ? ' passed' : ''}`}>
                  <span className="tc-icon">
                    <Zap size={22} />
                  </span>
                  <span className="tc-body">
                    <span className="tc-kind">{t('stage.kindTest')}</span>
                    <b>{t('stage.testOut')}</b>
                    <span className="small muted">{t('stage.testOutDesc')}</span>
                  </span>
                  <span className={`pill ${up?.testedOut ? 'ok' : ''}`}>{up?.testedOut ? t('status.passed') : t('status.new')}</span>
                </Link>
              )}
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function Insights() {
  const { t } = useT();
  const have = useStore((s) => s.insights);
  return (
    <div className="page">
      <header className="page-head">
        <Link to="/" className="icon-btn" aria-label={t('btn.back')}>
          <ArrowLeft size={20} />
        </Link>
        <h1>{t('ins.title')}</h1>
      </header>
      {!have.length && <p className="muted">{t('ins.empty')}</p>}
      <div className="insight-grid">
        {INSIGHTS.map((i) => (
          <InsightCard key={i.id} id={i.id} locked={!have.includes(i.id)} fresh={false} />
        ))}
      </div>
    </div>
  );
}

export function SettingsScreen() {
  const { t } = useT();
  const s = useStore();
  const [resetState, setResetState] = useState<'idle' | 'confirm' | 'done'>('idle');
  const hasProgress = !!(s.resume || s.insights.length || Object.keys(s.lessons).length || Object.keys(s.units).length || Object.keys(s.attempts).length);
  const [imp, setImp] = useState('');
  const [exp, setExp] = useState('');
  const loc = s.locale ?? detectLocale();
  return (
    <div className="page settings">
      <header className="page-head">
        <Link to="/" className="icon-btn" aria-label={t('btn.back')}>
          <ArrowLeft size={20} />
        </Link>
        <h1>{t('set.title')}</h1>
      </header>
      <section className="set-group">
        <h3>{t('set.language')}</h3>
        <div className="seg">
          <button className={`lang-opt${loc === 'id' ? ' active' : ''}`} onClick={() => s.setLocale('id')} aria-pressed={loc === 'id'}>
            <Flag loc="id" /> Bahasa Indonesia
          </button>
          <button className={`lang-opt${loc === 'en' ? ' active' : ''}`} onClick={() => s.setLocale('en')} aria-pressed={loc === 'en'}>
            <Flag loc="en" /> English
          </button>
        </div>
      </section>
      <section className="set-group">
        <h3>{t('set.motion')}</h3>
        <div className="seg">
          {(['system', 'full', 'reduced'] as const).map((m) => (
            <button key={m} className={s.settings.motion === m ? 'active' : ''} onClick={() => s.setSettings({ motion: m })}>
              {t('set.motion.' + m)}
            </button>
          ))}
        </div>
      </section>
      <section className="set-group">
        <h3>{t('set.tiles')}</h3>
        <div className="seg">
          {(['normal', 'large'] as const).map((m) => (
            <button key={m} className={s.settings.tileSize === m ? 'active' : ''} onClick={() => s.setSettings({ tileSize: m })}>
              {t('set.tiles.' + m)}
            </button>
          ))}
        </div>
      </section>
      <section className="set-group">
        <label className="switch">
          <input type="checkbox" checked={s.settings.highContrast} onChange={(e) => s.setSettings({ highContrast: e.target.checked })} />
          {t('set.contrast')}
        </label>
      </section>
      <section className="set-group">
        <label className="switch">
          <input type="checkbox" checked={s.settings.sound} onChange={(e) => s.setSettings({ sound: e.target.checked })} />
          {t('set.sound')}
        </label>
      </section>
      <section className="set-group">
        <h3>{t('set.export')}</h3>
        <button className="btn small" onClick={() => setExp(s.exportSave())}>
          {t('set.export')}
        </button>
        {exp && <textarea readOnly value={exp} rows={3} onFocus={(e) => e.target.select()} />}
        <h3>{t('set.import')}</h3>
        <textarea value={imp} onChange={(e) => setImp(e.target.value)} rows={2} />
        <button className="btn small" onClick={() => imp && s.importSave(imp) && setImp('')}>
          {t('set.import')}
        </button>
      </section>
      <section className="set-group">
        <h3>{t('set.reset')}</h3>
        {resetState === 'done' ? (
          <div className="reset-done" role="status">
            <CircleCheck size={20} />
            <div>
              <b>{t('set.resetDone')}</b>
              <p className="muted small">{t('set.resetDoneSub')}</p>
            </div>
            <Link to="/" className="btn small">
              {t('set.resetHome')}
            </Link>
          </div>
        ) : resetState === 'confirm' ? (
          <div className="reset-confirm" role="alertdialog" aria-label={t('set.reset')}>
            <p>{t('set.resetConfirm')}</p>
            <div className="reset-actions">
              <button
                className="btn small danger"
                autoFocus
                onClick={() => {
                  s.resetAll();
                  play('remove');
                  setResetState('done');
                }}
              >
                {t('set.resetYes')}
              </button>
              <button className="btn small ghost" onClick={() => setResetState('idle')}>
                {t('set.resetCancel')}
              </button>
            </div>
          </div>
        ) : (
          <>
            <button className="btn small" onClick={() => setResetState('confirm')} disabled={!hasProgress}>
              <RotateCcw size={15} /> {t('set.reset')}
            </button>
            {!hasProgress && <p className="muted small">{t('set.resetNone')}</p>}
          </>
        )}
      </section>
      <section className="set-group">
        <h3>{t('set.about')}</h3>
        <dl className="credits">
          <div>
            <dt>{t('about.dev')}</dt>
            <dd>Faizuddarain Syam, S.Kom., M.Sc.</dd>
          </div>
          <div>
            <dt>{t('about.concept')}</dt>
            <dd>Prof. Dr. Syamsudhuha, M.Sc.</dd>
          </div>
          <div>
            <dt>{t('about.sources')}</dt>
            <dd>{t('about.source1')}</dd>
            <dd>{t('about.source2')}</dd>
          </div>
        </dl>
        <p className="muted small">{t('about.storage')}</p>
      </section>
    </div>
  );
}


/** First visit: a tiny tile story (x², two x and one unit snap into a square) and one clear way in. */
/** Always on Home. First visit: start lesson 1.1; afterwards the same button continues the last lesson. */
function Welcome({ cont }: { cont: { label: string; where?: string; go: () => void } | null }) {
  const { t } = useT();
  const s = useStore();
  const loc = useLocale();
  const G = 0.12; // gap between tiles
  const pieces: { kind: Kind; w: number; h: number; x: number; y: number; from: string }[] = [
    { kind: 'x2', w: 3, h: 3, x: 0, y: 0, from: '-1.2px, -1px' },
    { kind: 'x', w: 1, h: 3, x: 3 + G, y: 0, from: '2px, -1.4px' },
    { kind: 'x', w: 3, h: 1, x: 0, y: 3 + G, from: '-1.6px, 1.8px' },
    { kind: 'unit', w: 1, h: 1, x: 3 + G, y: 3 + G, from: '1.8px, 1.8px' },
  ];
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="wc-art" aria-hidden>
        <svg viewBox="-0.35 -0.35 4.82 4.82" className="wc-svg">
          <rect className="wc-outline" x={-0.12} y={-0.12} width={4 + G + 0.24} height={4 + G + 0.24} rx={0.3} />
          {pieces.map((p, i) => (
            <g key={i} transform={`translate(${p.x},${p.y})`}>
              <g className="wc-piece" style={{ ['--from' as string]: p.from, animationDelay: `${180 + i * 110}ms` }}>
                <TileShape kind={p.kind} sign={1} w={p.w} h={p.h} showLabel />
              </g>
            </g>
          ))}
        </svg>
        <div className="wc-eq">
          <M tex="x^2 + 2x + 1 = (x + 1)^2" />
        </div>
      </div>
      <div className="wc-text">
        <div className="wc-top">
          <span className="wc-kicker">{t('welcome.kicker')}</span>
          <div className="seg small wc-lang" role="group" aria-label={t('first.lang')}>
            <button className={loc === 'id' ? 'active' : ''} onClick={() => s.setLocale('id')} aria-pressed={loc === 'id'} aria-label="Bahasa Indonesia" title="Bahasa Indonesia">
              <Flag loc="id" />
            </button>
            <button className={loc === 'en' ? 'active' : ''} onClick={() => s.setLocale('en')} aria-pressed={loc === 'en'} aria-label="English" title="English">
              <Flag loc="en" />
            </button>
          </div>
        </div>
        <h2 id="welcome-title" className="wc-title">
          {t('welcome.title')}
        </h2>
        <p className="wc-body">{t('welcome.body')}</p>
        <ul className="wc-steps">
          <li>
            <span className="wc-dot unit" /> {t('welcome.s1')}
          </li>
          <li>
            <span className="wc-dot x" /> {t('welcome.s2')}
          </li>
          <li>
            <span className="wc-dot x2" /> {t('welcome.s3')}
          </li>
        </ul>
        <div className="wc-actions">
          {cont && (
            <button className="btn wc-start" onClick={cont.go}>
              {cont.label} <ArrowRight size={18} strokeWidth={2.4} />
            </button>
          )}
          {cont?.where ? (
            <span className="wc-where">
              <span className="muted small">{t('welcome.lastAt')}</span>
              <b>{cont.where}</b>
            </span>
          ) : (
            <span className="muted small">{t('welcome.orPick')}</span>
          )}
        </div>
      </div>
    </section>
  );
}
