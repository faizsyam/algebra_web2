import { isPending, type WS } from '../engine/commands';
import type { Validator } from '../engine/validators';
import { L, TR, and, eqSide, eqSolved, eqws, pz } from './dsl';
import { linearHints } from './eqHints';
import type { Level, Lesson, Phase, Puzzle, Tool, Unit } from './types';

const BASE_TOOLS: Tool[] = ['remove', 'pair', 'addZeroPair', 'bulk'];

function solve(id: string, phase: Phase, Ls: string, Rs: string, v: number, opts: Partial<Puzzle> & { tools?: Tool[] } = {}) {
  const r: Level = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  const goal = `${Ls} = ${Rs}`;
  const typed: Validator[] = r === 'L2' || r === 'L3' ? [{ type: 'typed', p: String(v), form: 'solved' }] : [];
  return pz(id, phase, 'solveLinear', {
    goal,
    text: L('Lakukan langkah yang sama di kedua sisi sampai x sendirian.', 'Make the same move on both sides until x stands alone.'),
    ws: eqws(Ls, Rs, opts.extent?.w ?? 22, opts.extent?.h ?? 8),
    extent: { w: 28, h: 8 },
    tray: TR.x,
    tools: BASE_TOOLS,
    readout: r,
    validators: [{ type: 'solved', v: String(v) }, ...typed],
    answer: typed.length ? { form: 'solved' } : undefined,
    eq: { L: Ls, R: Rs },
    jadi: `x = ${v}`,
    hints: linearHints(Ls, Rs, v),
    ...opts,
  });
}

const pending = (ws: WS) => ws.t === 'eq' && isPending(ws);
const notPending = (ws: WS) => ws.t === 'eq' && !isPending(ws);
const choiceNo = (who: string) => ({
  q: L(`Apakah ${who} benar?`, `Is ${who} right?`),
  options: [
    { id: 'yes', label: L('Ya', 'Yes') },
    { id: 'no', label: L('Tidak', 'No') },
  ],
});

const l31: Lesson = {
  id: 's3.l1',
  num: '3.1',
  title: L('Dua sisi, satu nilai', 'Two sides, one value'),
  desc: L('"=" berarti nilainya sama. Lakukan hal sama di kedua sisi.', '"=" means equal value. Do the same to both sides.'),
  puzzles: [
    solve('s3.l1.d1', 'discover', 'x + 3', '5', 2, {
      tools: ['remove'],
      text: L('Tanda = berjanji kedua sisi bernilai sama.', 'The = promises both sides are worth the same.'),
      steps: [
        { text: L('Ambil satu satuan dari sisi kiri. Lihat = berubah menjadi ≠?', 'Take one unit from the left. See the = turn into ≠?'), done: pending },
        { text: L('Lakukan hal yang sama di sisi kanan.', 'Do the same on the other side.'), done: and(notPending, eqSide('L', 'x+2')) },
        { text: L('Teruskan sampai x sendirian.', 'Keep going until x stands alone.'), done: eqSolved(2) },
      ],
      insight: 'keepEqual',
      success: L('x = 2. Periksa: 2 + 3 = 5 ✓', 'x = 2. Check: 2 + 3 = 5 ✓'),
    }),
    solve('s3.l1.t1', 'try', 'x + 1', '7', 6),
    solve('s3.l1.t2', 'try', '2 + x', '6', 4),
    solve('s3.l1.t3', 'try', 'x + 5', '5', 0, { success: L('x bisa nol!', 'x can be zero!') }),
    solve('s3.l1.m1', 'master', 'x + 4', '9', 5),
    solve('s3.l1.m2', 'master', 'x + 2', '10', 8, { readout: 'L2' }),
    solve('s3.l1.b1', 'bonus', 'x + 2', '7', 5, {
      type: 'fixit',
      text: L('Andi mengambil 2 dari sisi kiri x + 2 = 7 saja, lalu bilang x = 7. Selesaikan dengan benar.', 'Andi took 2 from the left of x + 2 = 7 only, and said x = 7. Solve it properly.'),
      choice: choiceNo('Andi'),
      validators: [{ type: 'solved', v: '5' }, { type: 'choice', c: 'no' }],
    }),
  ],
};

const l32: Lesson = {
  id: 's3.l2',
  num: '3.2',
  title: L('Memakai pasangan nol', 'Using zero pairs'),
  desc: L('Tambah lawannya ke kedua sisi.', 'Add the opposite to both sides.'),
  puzzles: [
    solve('s3.l2.d1', 'discover', 'x - 2', '3', 5, {
      steps: [
        { text: L('Apa yang meniadakan 2 merah? Tambah 2 kuning di sisi kiri.', 'What cancels 2 red tiles? Add 2 yellow on the left.'), done: pending },
        { text: L('Sekarang tambah 2 kuning di sisi kanan.', 'Now add 2 yellow on the right.'), done: notPending },
        { text: L('Pasangkan pasangan nolnya.', 'Pair off the zero pairs.'), done: eqSolved(5) },
      ],
    }),
    solve('s3.l2.d2', 'discover', 'x + 4', '1', -3, {
      steps: [
        {
          text: L('Mengambil 4 dari kanan tidak mungkin, hanya ada 1. Tambah 3 pasangan nol di kanan: = tetap utuh!', 'Taking 4 from the right is impossible with 1 unit. Add 3 zero pairs on the right: the = stays solid!'),
          done: (ws) => ws.t === 'eq' && !isPending(ws) && ws.R.filter((t) => t.sign > 0).length >= 4,
        },
        { text: L('Pasangan nol tidak mengubah nilai, jadi selalu boleh. Sekarang ambil 4 kuning dari kedua sisi.', 'Zero pairs don’t change a side’s value, so they’re always allowed. Now take 4 yellow from both sides.'), done: eqSolved(-3) },
      ],
      success: L('x = −3. Periksa: −3 + 4 = 1 ✓', 'x = −3. Check: −3 + 4 = 1 ✓'),
    }),
    solve('s3.l2.t1', 'try', 'x - 3', '-5', -2),
    solve('s3.l2.t2', 'try', 'x + 2', '-4', -6),
    solve('s3.l2.m1', 'master', 'x - 6', '2', 8, {
      insight: 'addOpposite',
      success: L('Tambah lawannya ke kedua sisi. Itulah arti sebenarnya "pindah ruas, ganti tanda".', 'Add the opposite to both sides. That’s what “move it across and change its sign” really means.'),
    }),
    solve('s3.l2.m2', 'master', 'x + 5', '-1', -6, { readout: 'L2' }),
    solve('s3.l2.b1', 'bonus', 'x - 5', '-5', 0),
  ],
};

const l33: Lesson = {
  id: 's3.l3',
  num: '3.3',
  title: L('Bagi rata', 'Sharing'),
  desc: L('2x = 6: bagi kedua sisi jadi 2 kelompok, ambil satu.', '2x = 6: share both sides into 2 groups, keep one.'),
  puzzles: [
    solve('s3.l3.d1', 'discover', '2x', '6', 3, {
      tools: ['share'],
      steps: [{ text: L('Tekan Bagi rata dan pilih 2. Setiap kelompok menunjukkan x = 3.', 'Press Share and choose 2. Each group shows x = 3.'), done: eqSolved(3) }],
      insight: 'shareEvery',
      success: L('Bagi setiap bagian, di kedua sisi.', 'Share every part, on both sides.'),
    }),
    solve('s3.l3.t1', 'try', '3x', '-9', -3, { tools: [...BASE_TOOLS, 'share'] }),
    solve('s3.l3.t2', 'try', '2x + 1', '7', 3, { tools: [...BASE_TOOLS, 'share'] }),
    solve('s3.l3.m1', 'master', '3x - 2', '10', 4, { tools: [...BASE_TOOLS, 'share'] }),
    solve('s3.l3.m2', 'master', '4x + 3', '-5', -2, { tools: [...BASE_TOOLS, 'share'], readout: 'L2' }),
    solve('s3.l3.b1', 'bonus', '2x + 4', '10', 3, {
      type: 'fixit',
      tools: [...BASE_TOOLS, 'share'],
      text: L('Ani mengubah 2x + 4 = 10 menjadi x + 4 = 5. Selesaikan dengan benar.', 'Ani turned 2x + 4 = 10 into x + 4 = 5. Solve it properly.'),
      choice: choiceNo('Ani'),
      validators: [{ type: 'solved', v: '3' }, { type: 'choice', c: 'no' }],
      success: L('Membagi semua ubin memberi x + 2 = 5, jadi x = 3.', 'Sharing every tile gives x + 2 = 5, so x = 3.'),
    }),
  ],
};

const T34: Tool[] = [...BASE_TOOLS, 'share'];
const l34: Lesson = {
  id: 's3.l4',
  num: '3.4',
  title: L('x di kedua sisi', 'x on both sides'),
  desc: L('Ambil ubin x dari kedua sisi.', 'Take x-strips from both sides.'),
  puzzles: [
    solve('s3.l4.d1', 'discover', '3x + 2', 'x + 6', 2, {
      tools: T34,
      steps: [
        { text: L('Ambil satu x dari setiap sisi.', 'Take one x from each side.'), done: and(notPending, eqSide('L', '2x+2'), eqSide('R', '6')) },
        { text: L('Selesaikan.', 'Finish solving.'), done: eqSolved(2) },
      ],
      success: L('x = 2. Periksa: 3(2) + 2 = 8, 2 + 6 = 8 ✓', 'x = 2. Check: 3(2) + 2 = 8, 2 + 6 = 8 ✓'),
    }),
    solve('s3.l4.t1', 'try', '4x + 1', '2x + 9', 4, { tools: T34 }),
    solve('s3.l4.t2', 'try', 'x + 7', '3x - 1', 4, { tools: T34, success: L('4 = x sama saja dengan x = 4.', '4 = x is the same as x = 4.') }),
    solve('s3.l4.m1', 'master', '2x - 3', '5x + 6', -3, {
      tools: T34,
      hints: [L('Ada ubin x di kedua sisi. Sisi mana yang lebih sedikit?', 'There are x-strips on both sides. Which side has fewer?'), L('Ambil 2x dari kedua sisi.', 'Take 2x from both sides.'), L('−3 = 3x + 6 → tambah 6 merah ke kedua sisi → −9 = 3x → bagi 3.', '−3 = 3x + 6 → add 6 red to both → −9 = 3x → share into 3.')],
    }),
    solve('s3.l4.m2', 'master', '5x - 4', '2x + 8', 4, { tools: [...T34, 'autoMirror'], readout: 'L2', text: L('Cermin otomatis terbuka: setiap langkah dilakukan di kedua sisi.', 'Auto-mirror is open: each move is applied to both sides.') }),
    solve('s3.l4.b1', 'bonus', '6 - 3x', 'x - 10', 4, { tools: [...T34, 'autoMirror'] }),
  ],
};

const T35: Tool[] = [...T34, 'flipSide', 'autoMirror'];
const l35: Lesson = {
  id: 's3.l5',
  num: '3.5',
  title: L('Lawan dari x', 'The opposite of x'),
  desc: L('−x = 4: balik kedua sisi.', '−x = 4: flip both sides.'),
  puzzles: [
    solve('s3.l5.d1', 'discover', '-x', '4', -4, {
      tools: ['flipSide'],
      text: L('Kalau lawan x adalah 4, berapa x?', 'If the opposite of x is 4, what is x?'),
      steps: [
        { text: L('Balik sisi kiri.', 'Flip the left side.'), done: pending },
        { text: L('Balik juga sisi kanan.', 'Flip the right side too.'), done: eqSolved(-4) },
      ],
    }),
    solve('s3.l5.t1', 'try', '5 - 2x', '1', 2, { tools: T35 }),
    solve('s3.l5.m1', 'master', '-3x + 2', '8', -2, { tools: T35, readout: 'L2' }),
    solve('s3.l5.m2', 'master', '-x - 1', '3', -4, { tools: T35 }),
    solve('s3.l5.b1', 'bonus', '-2x - 3', 'x + 9', -4, { tools: T35 }),
  ],
};

const l36: Lesson = {
  id: 's3.l6',
  num: '3.6',
  title: L('Kurung dan cerita', 'Brackets and stories'),
  desc: L('2(x + 1) = 8: jabarkan dulu, atau bagi dulu.', '2(x + 1) = 8: expand first, or share first.'),
  puzzles: [
    solve('s3.l6.d1', 'discover', '2x + 2', '8', 3, {
      goal: '2(x + 1) = 8',
      tools: T35,
      text: L(
        'Sisi kiri adalah 2 baris berisi (x + 1). Bagi rata jadi 2 dulu (cara elegan!), atau ambil 2 dulu.',
        'The left side is 2 rows of (x + 1). Share into 2 first (the elegant route!), or take 2 first.',
      ),
      steps: [{ text: L('Selesaikan dengan cara pilihanmu.', 'Solve it your way.'), done: eqSolved(3) }],
    }),
    solve('s3.l6.t1', 'try', '3x - 6', 'x + 4', 5, { goal: '3(x - 2) = x + 4', tools: T35 }),
    solve('s3.l6.t2', 'try', '2x + 6', '4x', 3, { goal: '2(x + 3) = 4x', tools: T35 }),
    solve('s3.l6.m1', 'master', '3x + 2', '14', 4, {
      goal: '3x + 2 = 14',
      tools: T35,
      text: L('3 kantong berisi kelereng sama banyak. Ditambah 2 kelereng lepas, semuanya 14. Berapa isi tiap kantong?', '3 bags hold the same number of marbles. With 2 loose marbles there are 14 in all. How many per bag?'),
    }),
    solve('s3.l6.m2', 'master', '2x + 5', 'x + 9', 4, {
      tools: T35,
      readout: 'L2',
      text: L('2 kotak pensil dan 5 pensil lepas sama dengan 1 kotak dan 9 pensil lepas. Berapa isi tiap kotak?', '2 boxes of pencils and 5 loose pencils equal 1 box and 9 loose pencils. How many per box?'),
    }),
    solve('s3.l6.b1', 'bonus', '4x - 4', '2x + 6', 5, { goal: '4(x - 1) = 2x + 6', tools: T35 }),
  ],
};

function strange(id: string, phase: Phase, Ls: string, Rs: string, ans: 'noX' | 'everyX', goal?: string, opts: Partial<Puzzle> = {}) {
  return pz(id, phase, 'solveLinear', {
    goal: goal ?? `${Ls} = ${Rs}`,
    text: L('Coba selesaikan. Apa yang terjadi?', 'Try to solve it. What happens?'),
    ws: eqws(Ls, Rs, 22, 8),
    extent: { w: 28, h: 8 },
    tray: TR.x,
    tools: [...T35, 'lens', 'noX', 'everyX'],
    readout: 'L0',
    validators: [{ type: 'choice', c: ans }],
    ...opts,
  });
}

const l37: Lesson = {
  id: 's3.l7',
  num: '3.7',
  title: L('Persamaan aneh', 'Strange equations'),
  desc: L('Tidak ada solusi, atau semua x bisa.', 'No solution, or every x works.'),
  optional: true,
  puzzles: [
    strange('s3.l7.d1', 'discover', 'x + 1', 'x + 3', 'noX', undefined, {
      success: L('Ambil x dari kedua sisi: 1 = 3. Tidak pernah benar. Tidak ada x yang memenuhi.', 'Take x from both sides: 1 = 3. Never true. No x works.'),
    }),
    strange('s3.l7.d2', 'discover', '2x + 2', '2x + 2', 'everyX', '2(x + 1) = 2x + 2', {
      insight: 'strangeEq',
      success: L('Semuanya saling meniadakan: 0 = 0. Selalu benar. Semua x memenuhi.', 'Everything pairs off: 0 = 0. Always true. Every x works.'),
    }),
    strange('s3.l7.m1', 'master', '3x + 3', '3x + 3', 'everyX', '3(x + 1) = 3x + 3'),
    strange('s3.l7.b1', 'bonus', '2x + 1', '2x - 4', 'noX'),
  ],
};

const ch = (p: Puzzle): Puzzle => ({ ...p, phase: 'challenge' });
const challenge = [
  ch(solve('s3.c1', 'master', 'x - 4', '-1', 3, { readout: 'L2', tools: T35 })),
  ch(solve('s3.c2', 'master', '3x + 5', '-4', -3, { readout: 'L2', tools: T35 })),
  ch(solve('s3.c3', 'master', '5x - 2', '2x + 7', 3, { readout: 'L2', tools: T35 })),
  ch(solve('s3.c4', 'master', '6 - x', '2', 4, { readout: 'L2', tools: T35 })),
  ch(solve('s3.c5', 'master', '2x - 6', 'x + 1', 7, { goal: '2(x - 3) = x + 1', readout: 'L2', tools: T35 })),
  ch(strange('s3.c6', 'master', 'x + 2', 'x - 2', 'noX')),
];

export const unit3: Unit = {
  id: 's3',
  title: L('Persamaan Linear', 'Linear Equations'),
  lessons: [l31, l32, l33, l34, l35, l36, l37],
  challenge,
  testOutPool: [...challenge, ch(solve('s3.x1', 'master', '2x + 3', '11', 4, { readout: 'L2', tools: T35 })), ch(solve('s3.x2', 'master', '4 - x', '7', -3, { readout: 'L2', tools: T35 }))],
  requires: ['s2a'],
};
