import { MINUS, ONE, Rat, ZERO, radd, rat, ratStr, rabs, req, rmul, rneg, rnum, rzero } from './rational';

/** Polynomial in x as coefficient list; index = degree. Always trimmed. */
export type Poly = readonly Rat[];

function trim(cs: Rat[]): Poly {
  let n = cs.length;
  while (n > 0 && rzero(cs[n - 1])) n--;
  return cs.slice(0, n);
}

export function poly(...cs: (number | Rat)[]): Poly {
  return trim(cs.map((c) => (typeof c === 'number' ? rat(c) : c)));
}

export const P0: Poly = [];
export const coef = (p: Poly, i: number): Rat => p[i] ?? ZERO;
export const deg = (p: Poly) => p.length - 1;
export const isZeroP = (p: Poly) => p.length === 0;
export const isConst = (p: Poly) => p.length <= 1;

export function padd(a: Poly, b: Poly): Poly {
  const n = Math.max(a.length, b.length);
  const out: Rat[] = [];
  for (let i = 0; i < n; i++) out.push(radd(coef(a, i), coef(b, i)));
  return trim(out);
}
export const pneg = (a: Poly): Poly => a.map(rneg);
export const psub = (a: Poly, b: Poly) => padd(a, pneg(b));
export const pscale = (a: Poly, r: Rat | number): Poly =>
  trim(a.map((c) => rmul(c, typeof r === 'number' ? rat(r) : r)));

export function pmul(a: Poly, b: Poly): Poly {
  if (!a.length || !b.length) return P0;
  const out: Rat[] = Array.from({ length: a.length + b.length - 1 }, () => ZERO);
  a.forEach((ca, i) => b.forEach((cb, j) => (out[i + j] = radd(out[i + j], rmul(ca, cb)))));
  return trim(out);
}

export function peq(a: Poly, b: Poly): boolean {
  if (a.length !== b.length) return false;
  return a.every((c, i) => req(c, b[i]));
}

export const evalAt = (p: Poly, x: number) => p.reduce((s, c, i) => s + rnum(c) * x ** i, 0);
export const constVal = (p: Poly): Rat => coef(p, 0);

/** Format in standard (descending) order: "x² + 3x − 4". */
export function fmtPoly(p: Poly, tex = false): string {
  if (!p.length) return '0';
  const parts: string[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const c = p[i];
    if (rzero(c)) continue;
    const neg = c.n < 0;
    const a = rabs(c);
    let body: string;
    const v = i === 0 ? '' : i === 1 ? 'x' : tex ? `x^{${i}}` : i === 2 ? 'x²' : `x^${i}`;
    if (i === 0) body = ratStr(a, tex);
    else if (req(a, ONE)) body = v;
    else body = ratStr(a, tex) + v;
    if (!parts.length) parts.push((neg ? (tex ? '-' : MINUS) : '') + body);
    else parts.push((neg ? (tex ? ' - ' : ` ${MINUS} `) : ' + ') + body);
  }
  return parts.join('');
}

/** Monomial text for "n copies of kind" style labels: 3, 2x, x². */
export function fmtTerm(c: Rat, d: number, tex = false): string {
  return fmtPoly(d === 0 ? [c] : d === 1 ? [ZERO, c] : [ZERO, ZERO, c], tex);
}
