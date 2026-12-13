import { P } from '../engine/parse';
import { coef } from '../engine/poly';
import { rnum } from '../engine/rational';
import { L, type L10n } from './types';

/**
 * Step-by-step hints worked out from the equation itself, so every equation level has a path:
 * hint 1 = the first move, hint 2 = the next, hint 3 = the rest and where it ends.
 * Hints describe tile actions (take, add, share, flip, arrange), not algebra rules.
 */

const n = (s: string, i: number) => rnum(coef(P(s), i));
const fmtNum = (v: number) => (Number.isInteger(v) ? String(v) : String(+v.toFixed(2)));

function unitMove(e: number, id: boolean): string {
  if (e > 0) return id ? `ambil ${e} satuan kuning dari kedua sisi` : `take ${pl(e, 'yellow unit', 'yellow units')} off both sides`;
  return id ? `tambah ${-e} satuan kuning ke kedua sisi (yang merah jadi pasangan nol)` : `add ${pl(-e, 'yellow unit', 'yellow units')} to both sides (${-e === 1 ? 'it cancels the red one' : 'they cancel the red ones'})`;
}
function stripMove(k: number, id: boolean): string {
  if (k > 0) return id ? `ambil ${k} ubin x biru dari kedua sisi` : `take ${pl(k, 'blue x strip', 'blue x strips')} off both sides`;
  return id ? `tambah ${-k} ubin x biru ke kedua sisi (yang merah jadi pasangan nol)` : `add ${pl(-k, 'blue x strip', 'blue x strips')} to both sides (${-k === 1 ? 'it cancels the red one' : 'they cancel the red ones'})`;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const pl = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
const root = (S: number) => (Number.isInteger(Math.sqrt(S)) ? String(Math.sqrt(S)) : `√${fmtNum(S)}`);

export function linearHints(Ls: string, Rs: string, v: number): L10n[] {
  let a = n(Ls, 1);
  let b = n(Ls, 0);
  let c = n(Rs, 1);
  let d = n(Rs, 0);
  const steps: [string, string][] = [];
  // only negative x on one side and none on the other: flip both sides first (lesson 3.5)
  if ((a < 0 && c === 0) || (c < 0 && a === 0)) {
    steps.push(['balik kedua sisi (Balik sisi), supaya ubin x menjadi biru', 'flip both sides (Flip side), so the x strips turn blue']);
    [a, b, c, d] = [-a, -b, -c, -d];
  }
  if (a !== 0 && c !== 0) {
    const k = Math.min(a, c);
    steps.push([stripMove(k, true), stripMove(k, false)]);
    a -= k;
    c -= k;
  }
  // x now lives on one side only
  const left = a !== 0;
  const m = left ? a : c;
  const e = left ? b : d;
  if (e !== 0) steps.push([unitMove(e, true) + (left ? ', supaya x sendirian di kiri' : ', supaya x sendirian di kanan'), unitMove(e, false) + (left ? ', so the x strips are alone on the left' : ', so the x strips are alone on the right')]);
  if (m > 1) steps.push([`tekan Bagi rata: bagi kedua sisi menjadi ${m} kelompok, simpan satu`, `press Share: split both sides into ${m} groups and keep one`]);
  steps.push([`sekarang x sendirian: x = ${v}`, `now x stands alone: x = ${v}`]);
  return pack(steps);
}

export function quadHints(Ls: string, Rs: string, roots: string[] | 'none'): L10n[] {
  const a = n(Ls, 2);
  let b = n(Ls, 1);
  let c = n(Ls, 0);
  let d = n(Rs, 0);
  const steps: [string, string][] = [];
  if (a > 1) {
    steps.push([`tekan Bagi rata: bagi kedua sisi menjadi ${a} kelompok, simpan satu`, `press Share: split both sides into ${a} groups and keep one`]);
    [b, c, d] = [b / a, c / a, d / a];
  }
  const h = b / 2;
  const corner = h * h;
  const S = d - c + corner;
  const side = h === 0 ? 'x' : h > 0 ? `x + ${fmtNum(h)}` : `x − ${fmtNum(-h)}`;
  if (c === corner && d === 0 && h !== 0) {
    steps.push([`sisi kiri sudah persegi: pilih sisi kiri, tekan Susun, ${Math.abs(h)} ubin x di kanan x² dan ${Math.abs(h)} di bawah, ${corner} satuan di sudut`, `the left side is already a square: select it, press Arrange, ${pl(Math.abs(h), 'strip', 'strips')} right of x² and ${Math.abs(h)} below, ${pl(corner, 'unit', 'units')} in the corner`]);
  } else {
    if (c !== 0) steps.push([unitMove(c, true) + ', supaya kiri hanya x² dan ubin x', unitMove(c, false) + ', so the left has only x² and strips']);
    steps.push([
      `pilih sisi kiri, tekan Susun: ${Math.abs(h)} ubin x di kanan x², ${Math.abs(h)} di bawah. Isi sudutnya dengan ${corner} satuan, lalu tambah ${corner} juga ke sisi kanan`,
      `select the left side and press Arrange: ${pl(Math.abs(h), 'strip', 'strips')} right of x², ${Math.abs(h)} below. Fill the corner with ${pl(corner, 'unit', 'units')}, then add ${corner} to the right side too`,
    ]);
  }
  if (S < 0) steps.push([`(${side})² = ${fmtNum(S)}. Persegi tidak pernah negatif, jadi tekan Tidak ada solusi real`, `(${side})² = ${fmtNum(S)}. A square is never negative, so press No real solution`]);
  else if (S === 0) steps.push([`(${side})² = 0, jadi sisinya 0: x = ${fmtNum(-h)}`, `(${side})² = 0, so the side is 0: x = ${fmtNum(-h)}`]);
  else {
    const r = roots === 'none' ? '' : roots.join(' dan ');
    const re = roots === 'none' ? '' : roots.join(' and ');
    steps.push([
      `(${side})² = ${fmtNum(S)}. Tekan Cari sisinya: ${side} = ${root(S)} atau −${root(S)}. Jadi x = ${r}`,
      `(${side})² = ${fmtNum(S)}. Press Find the side: ${side} = ${root(S)} or −${root(S)}. So x = ${re}`,
    ]);
  }
  return pack(steps);
}

/** Squeeze the moves into three hints: first move, second move, then everything else to the end. */
function pack(steps: [string, string][]): L10n[] {
  const join = (xs: [string, string][], i: 0 | 1) => xs.map((s, j) => (j === 0 ? cap(s[i]) : s[i])).join(i === 0 ? ', lalu ' : ', then ') + '.';
  if (steps.length <= 3) return steps.map((s) => L(cap(s[0]) + '.', cap(s[1]) + '.'));
  const rest = steps.slice(2);
  return [L(cap(steps[0][0]) + '.', cap(steps[0][1]) + '.'), L(cap(steps[1][0]) + '.', cap(steps[1][1]) + '.'), L(join(rest, 0), join(rest, 1))];
}
