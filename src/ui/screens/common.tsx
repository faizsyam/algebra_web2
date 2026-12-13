import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { Info } from 'lucide-react';
import { INSIGHTS, findLesson } from '../../content';
import type { InsightId } from '../../content/types';
import { useT } from '../../i18n';
import type { LessonProg } from '../../state/store';
import { M, TileIcon, TileShape } from '../Tile';

/** A small (i) that shows its help text on hover, keyboard focus or tap. */
export function InfoTip({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <span className={`info-tip${open ? ' open' : ''}`} onMouseLeave={() => setOpen(false)}>
      <button type="button" className="info-btn" aria-label={text} aria-describedby={id} data-sfx="off" onClick={() => setOpen((o) => !o)} onBlur={() => setOpen(false)}>
        <Info size={14} aria-hidden />
      </button>
      <span role="tooltip" id={id} className="info-pop">
        {text}
      </span>
    </span>
  );
}

/** Language flags, drawn in SVG (Windows shows flag emoji as plain letters). */
export function Flag({ loc, h = 14 }: { loc: 'id' | 'en'; h?: number }) {
  const w = h * 1.5;
  if (loc === 'id')
    return (
      <svg className="flag" width={w} height={h} viewBox="0 0 3 2" aria-hidden>
        <rect width="3" height="1" fill="#ce1126" />
        <rect y="1" width="3" height="1" fill="#fff" />
      </svg>
    );
  return (
    <svg className="flag" width={w} height={h} viewBox="0 0 60 40" preserveAspectRatio="none" aria-hidden>
      <clipPath id="uk-c">
        <path d="M0,0 v40 h60 v-40 z" />
      </clipPath>
      <clipPath id="uk-t">
        <path d="M30,20 h30 v20 z v20 h-30 z h-30 v-20 z v-20 h30 z" />
      </clipPath>
      <g clipPath="url(#uk-c)">
        <path d="M0,0 v40 h60 v-40 z" fill="#012169" />
        <path d="M0,0 L60,40 M60,0 L0,40" stroke="#fff" strokeWidth="8" />
        <path d="M0,0 L60,40 M60,0 L0,40" clipPath="url(#uk-t)" stroke="#c8102e" strokeWidth="5" />
        <path d="M30,0 v40 M0,20 h60" stroke="#fff" strokeWidth="12" />
        <path d="M30,0 v40 M0,20 h60" stroke="#c8102e" strokeWidth="7" />
      </g>
    </svg>
  );
}

/** Lesson marks (§8.7): unit = complete, x-strip = mastered, x² = bonus. */
export function Marks({ p, size = 18, labels }: { p?: LessonProg; size?: number; labels?: boolean }) {
  const { t } = useT();
  const u = size / 3.6;
  const item = (on: boolean, kind: 'unit' | 'x' | 'x2', label: string) => (
    <span className={`mark${on ? ' on' : ''}`} title={label}>
      <svg width={kind === 'unit' ? size * 0.42 : kind === 'x' ? size : size * 0.62} height={size * 0.62} viewBox={kind === 'unit' ? '0 0 1 1' : kind === 'x' ? '0 0 3.6 1' : '0 0 3.6 3.6'}>
        {kind === 'unit' && <TileShape kind="unit" sign={1} w={1} h={1} showLabel={false} />}
        {kind === 'x' && <TileShape kind="x" sign={1} w={3.6} h={1} showLabel={false} />}
        {kind === 'x2' && <TileShape kind="x2" sign={1} w={3.6} h={3.6} showLabel={false} />}
      </svg>
      {labels && <small>{label}</small>}
    </span>
  );
  void u;
  return (
    <span className="marks">
      {item(!!p?.complete, 'unit', t('wrap.complete'))}
      {item(!!p?.mastered, 'x', t('wrap.mastered'))}
      {item(!!p?.bonus, 'x2', t('wrap.bonus'))}
    </span>
  );
}

/** fresh = just discovered (lesson end, success sheet); on the Insights page the kicker names the lesson instead. */
export function InsightCard({ id, compact, locked, fresh = true }: { id: InsightId; compact?: boolean; locked?: boolean; fresh?: boolean }) {
  const { t, tr } = useT();
  const ins = INSIGHTS.find((i) => i.id === id)!;
  const from = findLesson(ins.lesson)?.lesson;
  return (
    <div className={`insight-card${compact ? ' compact' : ''}${locked ? ' locked' : ''}`}>
      <div className="ic-kicker">{fresh ? t('wrap.insight') : from ? t('ins.from', { n: from.num }) : null}</div>
      <h3>{locked ? t('ins.locked') : tr(ins.title)}</h3>
      {!locked && (
        <>
          <p>{tr(ins.text)}</p>
          <div className="ic-tex">
            <M tex={ins.tex} />
          </div>
          {!compact && (
            <Link className="ic-replay" to={`/lesson/${ins.lesson}`}>
              {t('ins.replay')}
            </Link>
          )}
        </>
      )}
    </div>
  );
}

export function StageArt({ art, size = 56 }: { art: 'pair' | 'poly' | 'eq' | 'square'; size?: number }) {
  const s = size;
  if (art === 'pair')
    return (
      <span className="stage-art">
        <TileIcon kind="unit" sign={1} u={s * 0.36} />
        <TileIcon kind="unit" sign={-1} u={s * 0.36} />
      </span>
    );
  if (art === 'poly')
    return (
      <svg className="stage-art" width={s} height={s} viewBox="0 0 5 5">
        <TileShape kind="x2" sign={1} w={3.6} h={3.6} showLabel={false} />
        <g transform="translate(3.75,0)">
          <TileShape kind="x" sign={1} w={1} h={3.6} showLabel={false} />
        </g>
        <g transform="translate(0,3.75)">
          <TileShape kind="x" sign={1} w={3.6} h={1} showLabel={false} />
        </g>
      </svg>
    );
  if (art === 'eq')
    return (
      <svg className="stage-art" width={s} height={s} viewBox="0 0 6 6">
        <rect x="0" y="1" width="2.4" height="4" rx="0.3" className="art-side" />
        <rect x="3.6" y="1" width="2.4" height="4" rx="0.3" className="art-side" />
        <text x="3" y="3.4" textAnchor="middle" fontSize="2" className="art-eq">
          =
        </text>
        <g transform="translate(0.3,1.5)">
          <TileShape kind="x" sign={1} w={1.8} h={0.7} showLabel={false} />
        </g>
        <g transform="translate(4.1,1.5)">
          <TileShape kind="unit" sign={1} w={0.7} h={0.7} showLabel={false} />
        </g>
      </svg>
    );
  return (
    <svg className="stage-art" width={s} height={s} viewBox="0 0 6 6">
      <TileShape kind="x2" sign={1} w={3.6} h={3.6} showLabel={false} />
      <g transform="translate(3.7,0)">
        <TileShape kind="x" sign={1} w={1} h={3.6} showLabel={false} />
      </g>
      <g transform="translate(0,3.7)">
        <TileShape kind="x" sign={1} w={3.6} h={1} showLabel={false} />
      </g>
      <rect x="3.75" y="3.75" width="1" height="1" rx="0.12" className="art-corner" />
    </svg>
  );
}
