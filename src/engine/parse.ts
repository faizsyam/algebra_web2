import { P0, Poly, isConst, padd, pmul, pneg, poly, pscale, coef, peq } from './poly';
import { ONE, Rat, Surd, ZERO, radd, rat, rdiv, risInt, rmul, rneg, rzero, surd, surdKey, req } from './rational';

/** Keypad / keyboard input → polynomial or root set, with a form tag (§12.4). */

type Tok = { t: 'num'; v: Rat } | { t: 'x' } | { t: 'op'; v: string };

type Node =
  | { k: 'num'; v: Rat }
  | { k: 'x' }
  | { k: 'add' | 'sub' | 'mul' | 'div' | 'pm'; a: Node; b: Node }
  | { k: 'neg' | 'sqrt' | 'paren'; a: Node }
  | { k: 'pow'; a: Node; n: number };

export function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/[−–—]/g, '-')
    .replace(/[×·*]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/²/g, '^2')
    .replace(/½/g, '(1/2)')
    .replace(/¼/g, '(1/4)')
    .replace(/\+-|\+\/-/g, '±')
    .replace(/sqrt/g, '√')
    .replace(/\s+(or|atau|dan|and)\s+/g, ',')
    .replace(/;/g, ',')
    .replace(/\s+/g, '');
}

function lex(s: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/[0-9.]/.test(ch)) {
      let j = i;
      while (j < s.length && /[0-9.]/.test(s[j])) j++;
      const str = s.slice(i, j);
      if (str.includes('.')) {
        const [a, b] = str.split('.');
        out.push({ t: 'num', v: rat(Number(a + b), 10 ** b.length) });
      } else out.push({ t: 'num', v: rat(Number(str)) });
      i = j;
    } else if (ch === 'x') {
      out.push({ t: 'x' });
      i++;
    } else if ('+-*/^()=,±√'.includes(ch)) {
      out.push({ t: 'op', v: ch });
      i++;
    } else throw new Error('bad char ' + ch);
  }
  return out;
}

class Parser {
  i = 0;
  constructor(private toks: Tok[]) {}
  peek() {
    return this.toks[this.i];
  }
  isOp(v: string) {
    const t = this.peek();
    return t?.t === 'op' && t.v === v;
  }
  eat(v: string) {
    if (!this.isOp(v)) throw new Error('expected ' + v);
    this.i++;
  }
  done() {
    return this.i >= this.toks.length;
  }
  expr(): Node {
    let n: Node;
    if (this.isOp('±')) {
      this.i++;
      n = { k: 'pm', a: { k: 'num', v: ZERO }, b: this.term() };
    } else n = this.term();
    for (;;) {
      if (this.isOp('+')) {
        this.i++;
        n = { k: 'add', a: n, b: this.term() };
      } else if (this.isOp('-')) {
        this.i++;
        n = { k: 'sub', a: n, b: this.term() };
      } else if (this.isOp('±')) {
        this.i++;
        n = { k: 'pm', a: n, b: this.term() };
      } else return n;
    }
  }
  startsPrimary() {
    const t = this.peek();
    return t && (t.t === 'num' || t.t === 'x' || (t.t === 'op' && (t.v === '(' || t.v === '√')));
  }
  term(): Node {
    let n = this.factor();
    for (;;) {
      if (this.isOp('*')) {
        this.i++;
        n = { k: 'mul', a: n, b: this.factor() };
      } else if (this.isOp('/')) {
        this.i++;
        n = { k: 'div', a: n, b: this.factor() };
      } else if (this.startsPrimary()) n = { k: 'mul', a: n, b: this.power() };
      else return n;
    }
  }
  factor(): Node {
    if (this.isOp('-')) {
      this.i++;
      return { k: 'neg', a: this.factor() };
    }
    if (this.isOp('+')) {
      this.i++;
      return this.factor();
    }
    return this.power();
  }
  power(): Node {
    const base = this.primary();
    if (this.isOp('^')) {
      this.i++;
      const t = this.peek();
      if (t?.t !== 'num' || !risInt(t.v)) throw new Error('bad exponent');
      this.i++;
      return { k: 'pow', a: base, n: t.v.n };
    }
    return base;
  }
  primary(): Node {
    const t = this.peek();
    if (!t) throw new Error('unexpected end');
    if (t.t === 'num') {
      this.i++;
      return { k: 'num', v: t.v };
    }
    if (t.t === 'x') {
      this.i++;
      return { k: 'x' };
    }
    if (t.v === '(') {
      this.i++;
      const e = this.expr();
      this.eat(')');
      return { k: 'paren', a: e };
    }
    if (t.v === '√') {
      this.i++;
      return { k: 'sqrt', a: this.power() };
    }
    throw new Error('unexpected ' + t.v);
  }
}

function toPoly(n: Node): Poly {
  switch (n.k) {
    case 'num':
      return poly(n.v);
    case 'x':
      return poly(0, 1);
    case 'paren':
      return toPoly(n.a);
    case 'neg':
      return pneg(toPoly(n.a));
    case 'add':
      return padd(toPoly(n.a), toPoly(n.b));
    case 'sub':
      return padd(toPoly(n.a), pneg(toPoly(n.b)));
    case 'mul':
      return pmul(toPoly(n.a), toPoly(n.b));
    case 'div': {
      const d = toPoly(n.b);
      if (!isConst(d) || !d.length) throw new Error('bad divisor');
      return pscale(toPoly(n.a), rdiv(ONE, coef(d, 0)));
    }
    case 'pow': {
      let r: Poly = poly(1);
      const b = toPoly(n.a);
      for (let i = 0; i < n.n; i++) r = pmul(r, b);
      return r;
    }
    default:
      throw new Error('not a polynomial');
  }
}

const strip = (n: Node): Node => (n.k === 'paren' ? strip(n.a) : n.k === 'neg' ? strip(n.a) : n);
const isSum = (n: Node): boolean => {
  const s = n.k === 'paren' ? n.a : n;
  return (s.k === 'add' || s.k === 'sub') && !isConst(toPoly(s));
};

function hasProductOfSum(n: Node): boolean {
  switch (n.k) {
    case 'mul':
      return isSum(n.a) || isSum(n.b) || hasProductOfSum(n.a) || hasProductOfSum(n.b);
    case 'pow':
      return isSum(n.a) || n.a.k === 'paren';
    case 'add':
    case 'sub':
    case 'div':
      return hasProductOfSum(n.a) || hasProductOfSum(n.b);
    case 'neg':
    case 'paren':
      return hasProductOfSum(n.a);
    default:
      return false;
  }
}

export type Form = 'expanded' | 'factored' | 'number' | 'solved';

export interface ParsedExpr {
  p: Poly;
  forms: Set<Form>;
}

function formsOf(n: Node, p: Poly): Set<Form> {
  const f = new Set<Form>();
  if (isConst(p)) f.add('number');
  if (!hasProductOfSum(n)) f.add('expanded');
  const s = strip(n);
  if ((s.k === 'mul' || s.k === 'pow') && hasProductOfSum(s)) f.add('factored');
  return f;
}

export function parseExpr(input: string): ParsedExpr | null {
  try {
    const s = normalize(input);
    if (!s) return null;
    const pr = new Parser(lex(s));
    const n = pr.expr();
    if (!pr.done()) return null;
    const p = toPoly(n);
    return { p, forms: formsOf(n, p) };
  } catch {
    return null;
  }
}

/** "x = 3", "3 = x" or "3" → 3. */
export function parseSolved(input: string): Rat | null {
  const s = normalize(input);
  const parts = s.split('=');
  let rhs = s;
  if (parts.length === 2) {
    if (parts[0] === 'x') rhs = parts[1];
    else if (parts[1] === 'x') rhs = parts[0];
    else return null;
  } else if (parts.length > 2) return null;
  const e = parseExpr(rhs);
  if (!e || !isConst(e.p)) return null;
  return coef(e.p, 0);
}

function toSurd(n: Node, pmSign: 1 | -1): Surd {
  switch (n.k) {
    case 'num':
      return surd(n.v);
    case 'paren':
      return toSurd(n.a, pmSign);
    case 'neg': {
      const s = toSurd(n.a, pmSign);
      return surd(rneg(s.a), rneg(s.b), s.c);
    }
    case 'sqrt': {
      const v = toSurd(n.a, pmSign);
      if (!rzero(v.b) || !risInt(v.a) || v.a.n < 0) throw new Error('bad radicand');
      return surd(ZERO, ONE, v.a.n);
    }
    case 'add':
    case 'sub':
    case 'pm': {
      const a = toSurd(n.a, pmSign);
      let b = toSurd(n.b, pmSign);
      const sg = n.k === 'add' ? 1 : n.k === 'sub' ? -1 : pmSign;
      if (sg < 0) b = surd(rneg(b.a), rneg(b.b), b.c);
      if (!rzero(a.b) && !rzero(b.b) && a.c !== b.c) throw new Error('mixed radicals');
      return surd(radd(a.a, b.a), radd(a.b, b.b), rzero(a.b) ? b.c : a.c);
    }
    case 'mul': {
      const a = toSurd(n.a, pmSign);
      const b = toSurd(n.b, pmSign);
      if (rzero(a.b)) return surd(rmul(a.a, b.a), rmul(a.a, b.b), b.c);
      if (rzero(b.b)) return surd(rmul(a.a, b.a), rmul(b.a, a.b), a.c);
      if (a.c !== b.c) throw new Error('mixed radicals');
      return surd(radd(rmul(a.a, b.a), rmul(rmul(a.b, b.b), rat(a.c))), radd(rmul(a.a, b.b), rmul(a.b, b.a)), a.c);
    }
    case 'div': {
      const a = toSurd(n.a, pmSign);
      const b = toSurd(n.b, pmSign);
      if (!rzero(b.b) || rzero(b.a)) throw new Error('bad divisor');
      return surd(rdiv(a.a, b.a), rdiv(a.b, b.a), a.c);
    }
    default:
      throw new Error('not a number');
  }
}

const hasPm = (n: Node): boolean =>
  n.k === 'pm' || ('a' in n && typeof n.a === 'object' && hasPm(n.a)) || ('b' in n && typeof n.b === 'object' && hasPm((n as { b: Node }).b));

/** "x = 1 or x = −7", "1, −7", "−1 ± √5" → list of surds (deduplicated). */
export function parseRoots(input: string): Surd[] | null {
  try {
    const s = normalize(input);
    if (!s) return null;
    const out = new Map<string, Surd>();
    for (let piece of s.split(',')) {
      if (!piece) continue;
      if (piece.startsWith('x=')) piece = piece.slice(2);
      const pr = new Parser(lex(piece));
      const n = pr.expr();
      if (!pr.done()) return null;
      const signs: (1 | -1)[] = hasPm(n) ? [1, -1] : [1];
      for (const sg of signs) {
        const v = toSurd(n, sg);
        out.set(surdKey(v), v);
      }
    }
    return [...out.values()];
  } catch {
    return null;
  }
}

export function sameRoots(a: Surd[], b: Surd[]): boolean {
  const ka = new Set(a.map(surdKey));
  const kb = new Set(b.map(surdKey));
  return ka.size === kb.size && [...ka].every((k) => kb.has(k));
}

/** Convenience for content: parse or throw. */
export function P(s: string): Poly {
  const e = parseExpr(s);
  if (!e) throw new Error('Cannot parse polynomial: ' + s);
  return e.p;
}

export const polyEquiv = (a: string, b: Poly) => {
  const e = parseExpr(a);
  return !!e && peq(e.p, b);
};
export { req, P0 };
