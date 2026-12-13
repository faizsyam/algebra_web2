import { Link } from 'react-router-dom';
import { INSIGHTS, findLesson } from '../../content';
import type { InsightId } from '../../content/types';
import { useT } from '../../i18n';
import type { LessonProg } from '../../state/store';
import { M, TileIcon, TileShape } from '../Tile';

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
