import { useT } from '../i18n';
import { WS, solvedValue } from '../engine/commands';
import { fmtPoly, poly } from '../engine/poly';
import { ONE, ZERO, rat, ratStr, rnum, surd, surdStr } from '../engine/rational';
import { M } from './Tile';

const tex = (s: string) => s.replace(/−/g, '-').replace(/√(\d+)/g, '\\sqrt{$1}');

/**
 * After Find the side, (x + h)² = k means two equations. Both are shown; each whole-number one can be
 * put on the board and solved with tiles, and ticks off once x stands alone.
 */
export function Cases({ ws, hist, onShow }: { ws: WS; hist: WS[]; onShow: (sign: 1 | -1) => void }) {
  const { t } = useT();
  if (ws.t !== 'eq' || !ws.cases) return null;
  const { h, k, cur } = ws.cases;
  const root = Math.round(Math.sqrt(k));
  const whole = root * root === k;
  const side = fmtPoly(poly(rat(h), 1));
  const cases = ([1, -1] as const).map((sign) => {
    const value = whole ? String(sign * root).replace('-', '−') : surdStr(surd(ZERO, sign === 1 ? ONE : rat(-1), k));
    const want = sign * root - h;
    // found once the board showed this case with x alone and the right number
    const found =
      whole &&
      hist.some((w) => {
        if (w.t !== 'eq' || w.cases?.cur !== sign) return false;
        const v = solvedValue(w);
        return !!v && rnum(v) === want;
      });
    return { sign, value, found, x: found ? ratStr(rat(want)) : null };
  });
  const all = cases.every((c) => c.found);
  return (
    <div className="cases" role="status">
      <p className="cases-title">{t(!whole ? 'cases.surd' : all ? 'cases.done' : 'cases.title')}</p>
      {cases.map((c) => (
        <div key={c.sign} className={`case${cur === c.sign ? ' current' : ''}${c.found ? ' found' : ''}`}>
          <M tex={tex(`${side} = ${c.value}`)} />
          {whole && <span className="case-x">{c.found ? `✓ x = ${c.x}` : 'x = ?'}</span>}
          {whole &&
            (cur === c.sign ? (
              <span className="case-state">{t('cases.now')}</span>
            ) : (
              <button className="btn small" onClick={() => onShow(c.sign)}>
                {t('cases.show')}
              </button>
            ))}
        </div>
      ))}
    </div>
  );
}
