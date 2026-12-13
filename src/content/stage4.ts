import { lockedSquare, type WS } from '../engine/commands';
import type { Validator } from '../engine/validators';
import { L, TR, eqws, frameArrange, frameMul, frameValidC, fromP, pz } from './dsl';
import { quadHints } from './eqHints';
import type { Lesson, Phase, Puzzle, Tool, Unit } from './types';

const sq = (h: number) => (h < 0 ? `x - ${-h}` : `x + ${h}`);

function squareMul(id: string, phase: Phase, h: number, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  const typed: Validator[] = r === 'L2' || r === 'L3' ? [{ type: 'typed', p: `(${sq(h)})^2`, form: 'expanded' }] : [];
  return pz(id, phase, 'square', {
    goal: `(${sq(h)})^2`,
    text: L('Kedua sisi sama. Isi persegi itu.', 'Both edges are the same. Fill the square.'),
    ws: frameMul(fromP(sq(h)), fromP(sq(h))),
    tray: TR.alg,
    tools: [],
    ghosts: 'full',
    readout: r,
    validators: [{ type: 'square' }, ...typed],
    answer: typed.length ? { form: 'expanded' } : undefined,
    ...opts,
  });
}

function arrange(id: string, phase: Phase, start: string, opts: Partial<Puzzle> & { typed?: string; form?: 'factored' | 'number' } = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  const typed: Validator[] = opts.typed ? [{ type: 'typed', p: opts.typed, form: opts.form }] : [];
  return pz(id, phase, 'square', {
    goal: start.replace(/\^2/g, '^2'),
    text: L('Susun menjadi persegi: x² di sudut, ubin x dibagi rata ke kanan dan ke bawah. Lengkapi sudutnya.', 'Make it a square: x² in the corner, strips split evenly right and below. Complete the corner.'),
    ws: frameArrange(fromP(start)),
    // extra (uncounted) tiles are only for filling a missing corner: when the start has no units (x² + bx), offer +1 tiles; otherwise everything needed is in the stock
    tray: fromP(start).some((t) => t.kind === 'unit') ? TR.none : TR.pos1,
    tools: [],
    ghosts: 'none',
    readout: r,
    validators: [{ type: 'square' }, ...typed],
    answer: typed.length ? { form: opts.form } : undefined,
    ...opts,
  });
}

const QTOOLS: Tool[] = ['remove', 'pair', 'addZeroPair', 'bulk', 'arrange', 'findSide', 'share'];

function quad(id: string, phase: Phase, Ls: string, Rs: string, roots: string[] | 'none', opts: Partial<Puzzle> = {}) {
  return pz(id, phase, 'solveQuadratic', {
    goal: `${Ls} = ${Rs}`,
    text: L('Lengkapi kuadratnya, cari sisinya, lalu tulis semua penyelesaian.', 'Complete the square, find the side, then type all the solutions.'),
    ws: eqws(Ls, Rs, 34, 12),
    extent: { w: 34, h: 12 },
    tray: TR.x,
    tools: [...QTOOLS, 'noReal'],
    readout: 'L1',
    validators: [{ type: 'roots', set: roots }],
    // always a keypad: hiding it when there is no real solution would give the answer away
    answer: { roots: true },
    hints: quadHints(Ls, Rs, roots),
    ...opts,
  });
}

const choiceSq = (yes: boolean) => ({
  q: L('Apakah ini persegi sempurna?', 'Is it a perfect square?'),
  options: [
    { id: 'yes', label: L('Ya', 'Yes') },
    { id: 'no', label: L('Tidak', 'No') },
  ],
  _ans: yes,
});

const l41: Lesson = {
  id: 's4.l1',
  num: '4.1',
  title: L('Membangun persegi', 'Squares from tiles'),
  desc: L('(x + a)² = x² + 2ax + a²', '(x + a)² = x² + 2ax + a²'),
  puzzles: [
    squareMul('s4.l1.d1', 'discover', 3, {
      steps: [{ text: L('Isi bingkai dengan x + 3 di kedua sisi.', 'Fill the frame with x + 3 on both edges.'), done: frameValidC }],
      success: L('(x + 3)² = x² + 6x + 9: x², 3 ubin x di kanan, 3 di bawah, 9 satuan di sudut.', '(x + 3)² = x² + 6x + 9: x², 3 strips right, 3 below, 9 units in the corner.'),
    }),
    arrange('s4.l1.d2', 'discover', 'x^2+6x+9', {
      steps: [{ text: L('Sekarang ubinnya lepas. Jadikan persegi: bagi 6 ubin x jadi 3 dan 3.', 'Now the tiles are loose. Make a square: split the 6 strips 3 and 3.'), done: (ws) => ws.t === 'frame' && ws.stock.length === 0 && !!ws.b.rows.length && [...ws.b.rows].sort().join() === [...ws.b.cols].sort().join() && Object.keys(ws.b.cells).length === ws.b.rows.length ** 2 }],
      insight: 'middleHalf',
      success: L('Bagian tengah dibagi dua: setengah ubin x di tiap sisi.', 'The middle is split in half: half the strips on each side.'),
    }),
    squareMul('s4.l1.t1', 'try', 1),
    squareMul('s4.l1.t2', 'try', 2, { ghosts: 'size' }),
    arrange('s4.l1.m1', 'master', 'x^2+4x+4'),
    pz('s4.l1.m2', 'master', 'square', {
      goal: 'x^2 + 4x + 3',
      text: L('Coba jadikan persegi.', 'Try to make it a square.'),
      ws: frameArrange(fromP('x^2+4x+3')),
      tray: TR.none,
      tools: [],
      readout: 'L1',
      choice: choiceSq(false),
      validators: [{ type: 'choice', c: 'no' }],
      success: L('Bukan persegi: ini persegi panjang (x + 1)(x + 3).', 'Not a square: it’s a rectangle, (x + 1)(x + 3).'),
    }),
    arrange('s4.l1.m3', 'master', 'x^2+2x+1', { readout: 'L2', typed: '(x+1)^2', form: 'factored' }),
    squareMul('s4.l1.b1', 'bonus', 3, {
      type: 'fixit',
      ghosts: 'size',
      text: L('Rani bilang (x + 3)² = x² + 9. Bangun dan periksa.', 'Rani says (x + 3)² = x² + 9. Build it and check.'),
      choice: {
        q: L('Apa yang dilupakan Rani?', 'What did Rani forget?'),
        options: [
          { id: 'strips', label: L('dua kelompok 3 ubin x', 'two groups of 3 strips') },
          { id: 'none', label: L('tidak ada, Rani benar', 'nothing, Rani is right') },
        ],
      },
      validators: [{ type: 'square' }, { type: 'choice', c: 'strips' }],
      success: L('(x + 3)² = x² + 6x + 9 ≠ x² + 9.', '(x + 3)² = x² + 6x + 9 ≠ x² + 9.'),
    }),
  ],
};

const l42: Lesson = {
  id: 's4.l2',
  num: '4.2',
  title: L('Persegi dengan lawan', 'Squares with opposites'),
  desc: L('(x − a)²: sudutnya tetap positif.', '(x − a)²: the corner is still positive.'),
  puzzles: [
    squareMul('s4.l2.d1', 'discover', -3, {
      steps: [{ text: L('Isi bingkai. Perhatikan warna sudutnya!', 'Fill the frame. Watch the colour of the corner!'), done: frameValidC }],
      success: L('Ubin x-nya merah (−), tetapi sudutnya kuning (+), karena (−3) × (−3) = +9. Jadi (x − 3)² = x² − 6x + 9.', 'The strips are red (−), but the corner is yellow (+), because (−3) × (−3) = +9. So (x − 3)² = x² − 6x + 9.'),
    }),
    squareMul('s4.l2.t1', 'try', -1, { ghosts: 'size' }),
    pz('s4.l2.t2', 'try', 'square', {
      goal: 'x^2 - 4x - 4',
      text: L('Coba susun menjadi persegi: x² di sudut, ubin x dibagi rata ke kanan dan ke bawah, satuan di sudut. Perhatikan tanda ubin di sudut.', 'Try to arrange it as a square: x² in the corner, strips split evenly right and below, units in the corner. Watch the sign of the corner tiles.'),
      hints: [
        L('Ubin x merah berarti sisinya x − 2. Sudutnya (−2) × (−2) = ?', 'Red strips mean each side is x − 2. The corner is (−2) × (−2) = ?'),
        L('(−2) × (−2) = +4: sudutnya butuh 4 satuan kuning. Satuan yang ada merah (−4).', '(−2) × (−2) = +4: the corner needs 4 yellow units. The units here are red (−4).'),
      ],
      ws: frameArrange(fromP('x^2-4x-4')),
      tray: TR.none,
      tools: [],
      choice: choiceSq(false),
      validators: [{ type: 'choice', c: 'no' }],
      success: L(
        'Bentuknya memang persegi, tetapi tandanya salah. Ubin x merah berarti kedua sisinya x − 2, jadi sudutnya (−2) × (−2) = +4: harus 4 satuan kuning. Di sini satuannya −4 (merah), jadi x² − 4x − 4 bukan persegi sempurna.',
        'The shape is square, but the signs are wrong. Red strips mean both sides are x − 2, so the corner is (−2) × (−2) = +4: it needs 4 yellow units. Here the units are −4 (red), so x² − 4x − 4 is not a perfect square.',
      ),
    }),
    squareMul('s4.l2.m1', 'master', -4, { ghosts: 'size', readout: 'L2' }),
    arrange('s4.l2.m2', 'master', 'x^2+10x+25', { readout: 'L2', typed: '(x+5)^2', form: 'factored' }),
    arrange('s4.l2.b1', 'bonus', 'x^2-8x+16', {
      text: L('Persegi mana yang punya 16 di sudut dan −8x di tengah? Susun dan tulis.', 'Which square has 16 in its corner and −8x in the middle? Arrange it and write it.'),
      readout: 'L2',
      typed: '(x-4)^2',
      form: 'factored',
    }),
  ],
};

function complete(id: string, phase: Phase, start: string, add: number, opts: Partial<Puzzle> & { typed?: string; form?: 'factored' | 'number' } = {}) {
  return arrange(id, phase, start, {
    text: L('Susun menjadi persegi: x² di sudut, setengah ubin x di kanan, setengah di bawah. Lalu isi sudut yang kosong dengan satuan kuning.', 'Make a square: x² in the corner, half the strips on the right, half below. Then fill the empty corner with yellow units.'),
    jadi: undefined,
    tray: TR.pos1,
    success: L(`Tambah ${add} satuan untuk melengkapi kuadrat.`, `Add ${add} units to complete the square.`),
    ...opts,
  });
}

const l43: Lesson = {
  id: 's4.l3',
  num: '4.3',
  title: L('Lengkapi perseginya', 'Complete the square'),
  desc: L('x² + bx kehilangan sudut (b/2)².', 'x² + bx is missing a (b/2)² corner.'),
  puzzles: [
    complete('s4.l3.d1', 'discover', 'x^2+6x', 9, {
      steps: [
        { text: L('Letakkan x² dan bagi ubin x: 3 di kanan, 3 di bawah.', 'Place x² and split the strips: 3 right, 3 below.'), done: (ws) => ws.t === 'frame' && ws.stock.length === 0 },
        { text: L('Lihat sudut yang kosong? Isi dengan satuan kuning.', 'See the empty corner? Fill it with yellow units.'), done: (ws) => ws.t === 'frame' && Object.keys(ws.b.cells).length === ws.b.rows.length * ws.b.cols.length && ws.b.rows.length > 1 },
      ],
      success: L('x² + 6x + 9 = (x + 3)². Sekarang, lengkapi kuadratnya!', 'x² + 6x + 9 = (x + 3)². Now, complete the square!'),
    }),
    complete('s4.l3.t1', 'try', 'x^2+4x', 4),
    complete('s4.l3.t2', 'try', 'x^2-6x', 9, { success: L('Sisinya x − 3, jadi sudutnya (−3) × (−3) = +9: 9 satuan kuning. (x − 3)² = x² − 6x + 9.', 'Each side is x − 3, so the corner is (−3) × (−3) = +9: 9 yellow units. (x − 3)² = x² − 6x + 9.') }),
    complete('s4.l3.t3', 'try', 'x^2+8x', 16),
    complete('s4.l3.m1', 'master', 'x^2+10x', 25, {
      readout: 'L2',
      typed: '(x+5)^2',
      form: 'factored',
      text: L('Tulis dulu bentuk perseginya, lalu bangun.', 'Write the square first, then build it.'),
      insight: 'completeSquare',
      success: L('Sudut = (setengah banyak ubin x)².', 'Corner = (half the strips)².'),
    }),
    complete('s4.l3.m2', 'master', 'x^2-4x', 4, { readout: 'L2', typed: '(x-2)^2', form: 'factored' }),
    complete('s4.l3.b1', 'bonus', 'x^2+6x+5', 4, {
      text: L('x² + 6x + 5: berapa satuan lagi untuk menjadi persegi? Susun dan tulis jumlahnya.', 'x² + 6x + 5: how many more units make a square? Arrange it and type the number.'),
      readout: 'L1',
      typed: '4',
      form: 'number',
      ask: L('Ketik berapa satuan yang kamu tambahkan.', 'Type how many units you added.'),
    }),
  ],
};

const arrSide = (ws: WS) => ws.t === 'eq' && !!ws.arr && ws.arr.stock.every((s) => s.kind === 'unit');
const locked = (ws: WS) => ws.t === 'eq' && !!lockedSquare(ws) && ws.netL.length === 0 && ws.netR.length === 0;
const branched = (ws: WS) => ws.t === 'eq' && !!ws.otherBranch;

const l45: Lesson = {
  id: 's4.l5',
  num: '4.5',
  title: L('Menyelesaikan dengan persegi', 'Solving with squares'),
  desc: L('Tambah sudutnya ke kedua sisi, cari sisinya, ingat ±.', 'Add the corner to both sides, find the side, remember ±.'),
  puzzles: [
    quad('s4.l5.d1', 'discover', 'x^2 + 6x', '7', ['1', '-7'], {
      steps: [
        { text: L('Pilih sisi kiri, tekan Susun, dan buat x² dengan 3 ubin x di kanan dan 3 di bawah.', 'Select the left side, press Arrange, and build x² with 3 strips right and 3 below.'), done: arrSide },
        { text: L('Isi sudut yang kosong dengan 9 satuan kuning (≠ muncul). Lalu tambah 9 ke sisi kanan (Tambah banyak).', 'Fill the empty corner with 9 yellow units (≠ appears). Then add 9 to the right side (Add many).'), done: locked },
        { text: L('(x + 3)² = 16. Tekan Cari sisinya.', '(x + 3)² = 16. Press Find the side.'), done: branched },
        {
          text: L(
            'Selesaikan x + 3 = 4 dengan ubin. Ubin menunjukkan panjang, dan panjang selalu positif. Tapi (−4) × (−4) = 16 juga! Jadi x + 3 = −4 juga. Tulis kedua penyelesaian.',
            'Solve x + 3 = 4 with tiles. Tiles show lengths, and lengths are positive. But (−4) × (−4) = 16 too! So x + 3 = −4 as well. Type both solutions.',
          ),
          done: () => false,
        },
      ],
      success: L('x = 1 atau x = −7. Periksa: 1 + 6 = 7 ✓, 49 − 42 = 7 ✓', 'x = 1 or x = −7. Check: 1 + 6 = 7 ✓, 49 − 42 = 7 ✓'),
    }),
    quad('s4.l5.t1', 'try', 'x^2 - 4x', '5', ['5', '-1']),
    quad('s4.l5.t2', 'try', 'x^2 + 2x - 8', '0', ['2', '-4'], { success: L('Jawaban sama seperti memfaktorkan (x − 2)(x + 4) di Tahap 2!', 'Same answers as factoring (x − 2)(x + 4) in Stage 2!') }),
    quad('s4.l5.m1', 'master', 'x^2 + 2x - 4', '0', ['-1+√5', '-1-√5'], {
      hints: [L('Pindahkan dulu satuannya: tambah 4 ke kedua sisi.', 'First move the units: add 4 to both sides.'), L('(x + 1)² = 5. Lima satuan tidak bisa menjadi persegi bilangan bulat.', '(x + 1)² = 5. Five units can’t form a whole-number square.'), L('Sisinya adalah bilangan yang kuadratnya 5: √5. Jadi x = −1 ± √5.', 'The side is the number that squares to 5: √5. So x = −1 ± √5.')],
    }),
    quad('s4.l5.m2', 'master', 'x^2 + 10x + 8', '0', ['-5+√17', '-5-√17'], { extent: { w: 40, h: 14 }, ws: eqws('x^2 + 10x + 8', '0', 40, 14) }),
    quad('s4.l5.b1', 'bonus', '3x^2 + 24x + 12', '0', ['-4+√12', '-4-√12'], {
      text: L('Bagi rata jadi 3 kelompok dulu, lalu lengkapi kuadratnya.', 'Share into 3 groups first, then complete the square.'),
      extent: { w: 44, h: 16 },
      ws: eqws('3x^2 + 24x + 12', '0', 44, 16),
    }),
  ],
};

const l46: Lesson = {
  id: 's4.l6',
  num: '4.6',
  title: L('Berapa banyak penyelesaian?', 'How many solutions?'),
  desc: L('Persegi tidak pernah negatif.', 'A square is never negative.'),
  puzzles: [
    quad('s4.l6.d1', 'discover', 'x^2 + 8x + 16', '0', ['-4'], {
      text: L('Ini sudah (x + 4)² = 0. Persegi dengan luas nol punya sisi nol.', 'This is already (x + 4)² = 0. A square of area zero has side zero.'),
      success: L('Satu penyelesaian: x = −4.', 'One solution: x = −4.'),
    }),
    quad('s4.l6.d2', 'discover', 'x^2 + 4x + 7', '0', 'none', {
      text: L(
        'Ambil 7 dari kedua sisi, lalu lengkapi kuadratnya: kamu mendapat (x + 2)² = −3. Bilangan apa pun dikali dirinya sendiri tidak pernah negatif: (+) × (+) = + dan (−) × (−) = +. Jadi adakah x yang membuat (x + 2)² = −3?',
        'Take 7 from both sides, then complete the square: you get (x + 2)² = −3. Any number times itself is never negative: (+) × (+) = + and (−) × (−) = +. So is there any x with (x + 2)² = −3?',
      ),
      insight: 'noNegSquare',
      success: L('Persegi dari dua sisi yang sama tidak pernah negatif, jadi tidak ada penyelesaian real.', 'A square built from two equal sides can never be negative, so there is no real solution.'),
    }),
    quad('s4.l6.m1', 'master', 'x^2 + 6x + 5', '0', ['-1', '-5']),
    quad('s4.l6.m2', 'master', 'x^2 - 2x + 1', '0', ['1']),
    quad('s4.l6.m3', 'master', 'x^2 + 2x + 5', '0', 'none'),
    arrange('s4.l6.b1', 'bonus', 'x^2+6x', {
      goal: 'x^2 + 6x + c = 0',
      text: L('Pilih c supaya x² + 6x + c = 0 tepat punya satu penyelesaian. Susun untuk melihatnya, lalu tulis c.', 'Choose c so x² + 6x + c = 0 has exactly one solution. Arrange it to see, then type c.'),
      validators: [{ type: 'typed', p: '9', form: 'number' }],
      answer: { form: 'number' },
      ask: L('Ketik nilai c.', 'Type the value of c.'),
      success: L('c = 9 memberi (x + 3)² = 0. Untuk c > 9 tidak ada penyelesaian.', 'c = 9 gives (x + 3)² = 0. Any c > 9 gives no solution.'),
    }),
  ],
};

const ch = (p: Puzzle): Puzzle => ({ ...p, phase: 'challenge' });
const challenge = [
  ch(squareMul('s4.c1', 'master', -5, { readout: 'L2', ghosts: 'none' })),
  ch(arrange('s4.c2', 'master', 'x^2+12x+36', { readout: 'L2', typed: '(x+6)^2', form: 'factored' })),
  ch(complete('s4.c3', 'master', 'x^2-8x', 16, { readout: 'L2', typed: '(x-4)^2', form: 'factored' })),
  ch(quad('s4.c4', 'master', 'x^2 + 4x', '12', ['2', '-6'], { readout: 'L2' })),
  ch(quad('s4.c5', 'master', 'x^2 - 6x + 9', '0', ['3'], { readout: 'L2' })),
  ch(quad('s4.c6', 'master', 'x^2 + 2x + 3', '0', 'none', { readout: 'L2' })),
];

export const unit4: Unit = {
  id: 's4',
  title: L('Kuadrat Sempurna', 'Perfect Squares'),
  lessons: [l41, l42, l43, l45, l46],
  challenge,
  testOutPool: challenge,
  requires: ['s2b', 's3'],
};
