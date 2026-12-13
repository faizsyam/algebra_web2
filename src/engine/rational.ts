/** Exact rational arithmetic. All tile values are computed with these. */
export interface Rat {
  readonly n: number;
  readonly d: number;
}

function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) {
    const t = a % b;
    a = b;
    b = t;
  }
  return a || 1;
}

export function rat(n: number, d = 1): Rat {
  if (d === 0) throw new Error('Division by zero');
  if (!Number.isInteger(n) || !Number.isInteger(d)) {
    const s = 1_000_000;
    return rat(Math.round(n * s), Math.round(d * s));
  }
  const g = gcd(n, d);
  const s = d < 0 ? -1 : 1;
  return { n: (s * n) / g + 0, d: (s * d) / g };
}

export const ZERO = rat(0);
export const ONE = rat(1);

export const radd = (a: Rat, b: Rat) => rat(a.n * b.d + b.n * a.d, a.d * b.d);
export const rneg = (a: Rat) => rat(-a.n, a.d);
export const rsub = (a: Rat, b: Rat) => radd(a, rneg(b));
export const rmul = (a: Rat, b: Rat) => rat(a.n * b.n, a.d * b.d);
export const rdiv = (a: Rat, b: Rat) => rat(a.n * b.d, a.d * b.n);
export const req = (a: Rat, b: Rat) => a.n === b.n && a.d === b.d;
export const rzero = (a: Rat) => a.n === 0;
export const rnum = (a: Rat) => a.n / a.d;
export const risInt = (a: Rat) => a.d === 1;
export const rcmp = (a: Rat, b: Rat) => a.n * b.d - b.n * a.d;
export const rabs = (a: Rat) => rat(Math.abs(a.n), a.d);

export const MINUS = '−';

/** Plain text, e.g. "5/2", "−3". */
export function ratStr(r: Rat, tex = false): string {
  const neg = r.n < 0;
  const a = Math.abs(r.n);
  const body = r.d === 1 ? String(a) : tex ? `\\tfrac{${a}}{${r.d}}` : `${a}/${r.d}`;
  return neg ? (tex ? '-' : MINUS) + body : body;
}

/** A number of the form a + b·√c (c square-free). Used for quadratic roots. */
export interface Surd {
  a: Rat;
  b: Rat;
  c: number;
}

export function surd(a: Rat, b: Rat = ZERO, c = 1): Surd {
  if (rzero(b) || c === 0) return { a, b: ZERO, c: 1 };
  if (c < 0) throw new Error('negative radicand');
  // pull square factors out of c
  let k = 1;
  let m = c;
  for (let f = 2; f * f <= m; f++) {
    while (m % (f * f) === 0) {
      m /= f * f;
      k *= f;
    }
  }
  const nb = rmul(b, rat(k));
  if (m === 1) return { a: radd(a, nb), b: ZERO, c: 1 };
  return { a, b: nb, c: m };
}

export const surdKey = (s: Surd) => `${s.a.n}/${s.a.d}|${s.b.n}/${s.b.d}|${s.c}`;
export const surdNum = (s: Surd) => rnum(s.a) + rnum(s.b) * Math.sqrt(s.c);

export function surdStr(s: Surd): string {
  if (rzero(s.b)) return ratStr(s.a);
  const bAbs = rabs(s.b);
  const bPart = (req(bAbs, ONE) ? '' : ratStr(bAbs)) + '√' + s.c;
  if (rzero(s.a)) return (s.b.n < 0 ? MINUS : '') + bPart;
  return ratStr(s.a) + (s.b.n < 0 ? ` ${MINUS} ` : ' + ') + bPart;
}
