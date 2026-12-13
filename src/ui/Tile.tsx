import { createContext, memo, useContext, type ReactElement } from 'react';
import katex from 'katex';
import { Kind, Sign, tileHue, tileLabel } from '../engine/tiles';

export const R = 0.12;

/** Smallest label size, in tile units, for tiles drawn on a board (set from the board scale so labels stay legible). */
export const LabelMin = createContext(0);

/** One tile at (0,0) of size w×h in u. Always-upright label (§10.4). */
export const TileShape = memo(function TileShape({
  kind,
  sign,
  w,
  h,
  ghost,
  showLabel = true,
  labelU,
}: {
  kind: Kind;
  sign: Sign;
  w: number;
  h: number;
  ghost?: 'full' | 'size';
  showLabel?: boolean;
  /** label size in tile units, overriding the default (still kept inside the tile) */
  labelU?: number;
}) {
  const hue = tileHue(kind, sign);
  const label = tileLabel(kind, sign);
  const minU = useContext(LabelMin);
  const want = labelU ?? (minU > 0.46 ? minU : 0);
  const fs = want ? Math.min(want, Math.min(w, h) * 0.8, (w / Math.max(label.length, 1)) * 1.1) : Math.min(0.46, Math.min(w, h) * 0.62, (w / Math.max(label.length, 1)) * 0.95);
  const inset = 0.03;
  if (ghost === 'size')
    return <rect className="tile-ghost-size" x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} rx={R} />;
  const ten = kind === 'ten' || kind === 'hundred';
  return (
    <g className={`tile hue-${hue}${sign < 0 ? ' neg' : ' pos'}${ghost ? ' ghost' : ''}`}>
      <rect className="tile-body" x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} rx={R} />
      {sign > 0 && !ghost && <path className="tile-edge" d={edgePath(w, h, inset)} />}
      {sign < 0 && !ghost && <rect className="tile-inset" x={inset} y={inset} width={w - 2 * inset} height={h - 2 * inset} rx={R} />}
      {ten && <Scoring kind={kind} w={w} h={h} />}
      {showLabel &&
        (label === '+' || label === '−' ? (
          <Glyph sym={label} cx={w / 2} cy={h / 2} fs={fs} className="tile-label" />
        ) : (
          <text className="tile-label" x={w / 2} y={h / 2} fontSize={fs} dominantBaseline="central" textAnchor="middle">
            {/* the variable x is set as an italic math letter so it never reads as a times sign */}
            {label.split(/(x)/).map((part, i) =>
              part === 'x' ? (
                <tspan key={i} className="tile-var">
                  x
                </tspan>
              ) : (
                part
              ),
            )}
          </text>
        ))}
    </g>
  );
});

/**
 * Pure symbols drawn as geometry, centred exactly on (cx, cy). Font glyphs for + − = ≠ sit on the font's math axis,
 * which is below the em-box centre, so as text they always look low inside tiles and badges.
 * fs is the equivalent font size; bars inherit the class's fill colour.
 */
export function Glyph({ sym, cx, cy, fs, className }: { sym: '+' | '−' | '=' | '≠' | '!'; cx: number; cy: number; fs: number; className?: string }) {
  const L = fs * 0.58; // bar length
  const T = fs * 0.13; // bar thickness (matches the bold label weight)
  const bar = (x: number, y: number, w: number, h: number, k: string | number, rot?: number) => (
    <rect key={k} x={x - w / 2} y={y - h / 2} width={w} height={h} rx={Math.min(w, h) / 2} transform={rot ? `rotate(${rot} ${x} ${y})` : undefined} />
  );
  const gap = fs * 0.15;
  const parts =
    sym === '+'
      ? [bar(cx, cy, L, T, 0), bar(cx, cy, T, L, 1)]
      : sym === '−'
        ? [bar(cx, cy, L, T, 0)]
        : sym === '!'
          ? [bar(cx, cy - fs * 0.1, T, fs * 0.42, 0), <circle key={1} cx={cx} cy={cy + fs * 0.24} r={T * 0.6} />]
          : [bar(cx, cy - gap, L, T, 0), bar(cx, cy + gap, L, T, 1), ...(sym === '≠' ? [bar(cx, cy, T, L * 1.05, 2, 28)] : [])];
  return (
    <g className={className} aria-hidden>
      {parts}
    </g>
  );
}

function edgePath(w: number, h: number, i: number) {
  const t = 0.07;
  return `M${w - i - t},${i + R} V${h - i - R} Q${w - i - t},${h - i - t} ${w - i - R},${h - i - t} H${i + R}`;
}

function Scoring({ kind, w, h }: { kind: Kind; w: number; h: number }) {
  const lines: ReactElement[] = [];
  const horizontal = w >= h;
  if (kind === 'ten') {
    for (let i = 1; i < 10; i++)
      lines.push(horizontal ? <line key={i} x1={(i * w) / 10} x2={(i * w) / 10} y1={0.08} y2={h - 0.08} /> : <line key={i} y1={(i * h) / 10} y2={(i * h) / 10} x1={0.08} x2={w - 0.08} />);
  } else {
    for (let i = 1; i < 10; i++) {
      lines.push(<line key={'v' + i} x1={(i * w) / 10} x2={(i * w) / 10} y1={0.08} y2={h - 0.08} />);
      lines.push(<line key={'h' + i} y1={(i * h) / 10} y2={(i * h) / 10} x1={0.08} x2={w - 0.08} />);
    }
  }
  return <g className="tile-scoring">{lines}</g>;
}

/** KaTeX math. */
export function M({ tex, block, className }: { tex: string; block?: boolean; className?: string }) {
  const html = katex.renderToString(tex, { throwOnError: false, displayMode: !!block, strict: false });
  return <span className={'math ' + (className ?? '')} dangerouslySetInnerHTML={{ __html: html }} />;
}

/** A small standalone SVG of a tile (tray chips, insight cards). */
export function TileIcon({ kind, sign, u, X = 3.6, rot = 0, labelPx }: { kind: Kind; sign: Sign; u: number; X?: number; rot?: 0 | 1; labelPx?: number }) {
  const d = baseDims2(kind, X);
  const w = rot ? d.h : d.w;
  const h = rot ? d.w : d.h;
  return (
    <svg width={w * u} height={h * u} viewBox={`0 0 ${w} ${h}`} className="tile-icon" aria-hidden>
      <TileShape kind={kind} sign={sign} w={w} h={h} labelU={labelPx ? labelPx / u : undefined} />
    </svg>
  );
}

function baseDims2(kind: Kind, X: number) {
  switch (kind) {
    case 'unit':
      return { w: 1, h: 1 };
    case 'ten':
      return { w: 10, h: 1 };
    case 'hundred':
      return { w: 10, h: 10 };
    case 'x':
      return { w: X, h: 1 };
    case 'x2':
      return { w: X, h: X };
    case 'halfX':
      return { w: X, h: 0.5 };
    case 'halfUnit':
      return { w: 1, h: 0.5 };
    case 'quarter':
      return { w: 0.5, h: 0.5 };
  }
}
