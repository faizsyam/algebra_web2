import type { Validator } from '../engine/validators';
import { L, T, TR, and, count, countKind, edgeOf, frameDiv, frameFull, frameMul, frameValidC, gridMat, mat, noZones, pz, stockEmpty, val, zoned } from './dsl';
import type { Level, Lesson, Phase, Puzzle, Unit } from './types';

const ZL = [L('kelompok pertama', 'first group'), L('kelompok kedua', 'second group')];
const typedIf = (r: Level | undefined, ans: string): Validator[] => (r === 'L2' || r === 'L3' ? [{ type: 'typed', p: ans, form: 'number' }] : []);
const ansIf = (r: Level | undefined) => (r === 'L2' || r === 'L3' ? { form: 'number' as const } : undefined);

function build(id: string, phase: Phase, n: number, opts: Partial<Puzzle> = {}) {
  return pz(id, phase, 'build', {
    goal: String(n),
    text: L('Bangun bilangan ini dengan ubin.', 'Build this number with tiles.'),
    ws: mat(''),
    validators: [{ type: 'value', p: String(n) }],
    ...opts,
  });
}

function read(id: string, phase: Phase, spec: string, ans: string, opts: Partial<Puzzle> = {}) {
  return pz(id, phase, 'read', {
    text: L('Bilangan berapa yang digambarkan oleh model?', 'What number does the model show?'),
    ws: mat(spec),
    tray: TR.none,
    tools: [],
    readout: 'L2',
    answer: { form: 'number' },
    validators: [{ type: 'typed', p: ans, form: 'number' }],
    ...opts,
  });
}

/** Add with two zones: build, combine, pair off. */
function add(id: string, phase: Phase, a: string, b: string, ans: number, opts: Partial<Puzzle> = {}) {
  const goal = `${a} + ${b.startsWith('-') ? `(${b})` : b}`;
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'operate', {
    goal,
    text: L('Gabungkan kedua kelompok, lalu pasangkan yang saling meniadakan.', 'Combine the groups, then pair off opposites.'),
    ws: zoned([a, b], 20, 7),
    extent: { w: 20, h: 7 },
    zoneLabels: ZL,
    tools: ['combine', 'pair', 'remove'],
    readout: r,
    validators: [{ type: 'simplest', p: String(ans) }, ...typedIf(r, String(ans))],
    answer: ansIf(r),
    jadi: `${goal} = ${ans}`,
    success: L(`Jadi, ${goal.replace(/-/g, '−')} = ${String(ans).replace('-', '−')}.`, `So ${goal.replace(/-/g, '−')} = ${String(ans).replace('-', '−')}.`),
    ...opts,
  });
}

/** Take away on a mat, adding zero pairs when short. */
function sub(id: string, phase: Phase, goal: string, start: string, ans: number, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'operate', {
    goal,
    text: L('Mulai dari bilangan pertama. Ambil yang kedua. Kurang? Tambah pasangan nol dulu.', 'Start with the first number. Take away the second. Not enough? Add zero pairs first.'),
    ws: mat(start, 16, 7),
    extent: { w: 16, h: 7 },
    tools: ['remove', 'addZeroPair', 'pair'],
    readout: r,
    validators: [{ type: 'simplest', p: String(ans) }, ...typedIf(r, String(ans))],
    answer: ansIf(r),
    jadi: `${goal} = ${ans}`,
    ...opts,
  });
}

const u = (n: number) => edgeOf(String(n));

/** Frame multiply a × b with units. */
function mul(id: string, phase: Phase, a: number, b: number, opts: Partial<Puzzle> = {}) {
  const goal = `${a < 0 ? `(${a})` : a} \\times ${b < 0 ? `(${b})` : b}`;
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'frameMultiply', {
    goal,
    text: L('Sisi kiri = banyak baris (pengali). Isi bagian dalam bingkai.', 'The left edge is the number of rows (the counter). Fill the inside of the frame.'),
    ws: frameMul(u(a), u(b)),
    tools: ['flipAll'],
    ghosts: 'full',
    readout: r,
    validators: [{ type: 'frameValid' }, ...typedIf(r, String(a * b))],
    answer: ansIf(r),
    jadi: `${goal} = ${a * b}`,
    ...opts,
  });
}

/** Frame divide: interior n tiles, divisor d on the left. */
function div(id: string, phase: Phase, n: number, d: number, opts: Partial<Puzzle> = {}) {
  const goal = `${n} : ${d < 0 ? `(${d})` : d}`;
  const q = n / d;
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'frameDivide', {
    goal,
    text: L('Bagi ubin ke dalam baris-baris sama banyak. Lalu bangun sisi atas: berapa panjang tiap baris?', 'Share the tiles into equal rows. Then build the top edge: how long is each row?'),
    ws: frameDiv(u(d), u(n)),
    tools: [],
    ghosts: 'size',
    readout: r,
    validators: [{ type: 'frameValid' }, { type: 'usesAll', p: String(n) }, { type: 'frameEdges', a: String(d), b: String(q) }, ...typedIf(r, String(q))],
    answer: ansIf(r),
    jadi: `${goal} = ${q}`,
    ...opts,
  });
}

// ---------- lessons ----------

const l11: Lesson = {
  id: 's1.l1',
  num: '1.1',
  title: L('Kenalan dengan ubin', 'Meet the tile'),
  desc: L('Ubin kuning bernilai 1.', 'A yellow tile is worth 1.'),
  puzzles: [
    pz('s1.l1.d1', 'discover', 'build', {
      goal: '1, 2, \\dots',
      text: L('Seret ubin kuning ke papan.', 'Drag yellow tiles onto the mat.'),
      ws: mat(''),
      tray: TR.pos1,
      steps: [
        { text: L('Seret satu ubin kuning dari baki ke papan.', 'Drag one yellow tile from the tray onto the mat.'), done: val('1') },
        { text: L('Bagus: nilainya 1. Seret satu lagi.', 'Nice: that’s 1. Drag in another.'), done: val('2') },
        { text: L('Sekarang seret tiga lagi.', 'Now drag in three more.'), done: val('5') },
      ],
      success: L('Setiap ubin kuning bernilai 1. Nilai papan adalah banyaknya ubin.', 'Each yellow tile is worth 1. The mat’s value is the count.'),
    }),
    build('s1.l1.t1', 'try', 3, { tray: TR.pos1 }),
    build('s1.l1.t2', 'try', 7, { tray: TR.pos1 }),
    pz('s1.l1.t3', 'try', 'build', {
      goal: '6',
      text: L('Ambil ubin sampai tersisa 6. Letaknya tidak penting, hanya banyaknya.', 'Take tiles away until 6 are left. Where they are doesn’t matter, only how many.'),
      ws: mat('9'),
      tray: TR.pos1,
      validators: [{ type: 'value', p: '6' }],
    }),
    build('s1.l1.m1', 'master', 9, { tray: TR.pos1, readout: 'L1' }),
    read('s1.l1.m2', 'master', '', '8', { ws: gridMat(2, 4) }),
    build('s1.l1.m3', 'master', 4, { tray: TR.pos1, readout: 'L2', answer: { form: 'number' }, validators: [{ type: 'value', p: '4' }, { type: 'typed', p: '4', form: 'number' }] }),
    pz('s1.l1.b1', 'bonus', 'read', {
      text: L('Ada berapa baris berisi 4?', 'How many rows of 4 are there?'),
      ws: gridMat(3, 4),
      tray: TR.none,
      tools: [],
      readout: 'L2',
      choice: { q: L('Berapa baris?', 'How many rows?'), options: [{ id: '2', label: L('2', '2') }, { id: '3', label: L('3', '3') }, { id: '4', label: L('4', '4') }] },
      validators: [{ type: 'choice', c: '3' }],
      success: L('3 baris berisi 4 = 12. Itu cikal bakal perkalian!', '3 rows of 4 = 12. That’s where multiplication starts!'),
    }),
  ],
};

const l12: Lesson = {
  id: 's1.l2',
  num: '1.2',
  title: L('Lawan', 'Opposites'),
  desc: L('Sisi merah adalah lawannya: −1.', 'The red side is the opposite: −1.'),
  puzzles: [
    pz('s1.l2.d1', 'discover', 'build', {
      goal: '1 \\to -1',
      text: L('Setiap ubin punya dua sisi.', 'Every tile has two sides.'),
      ws: mat('1'),
      tools: ['flip'],
      steps: [{ text: L('Ketuk dua kali ubin kuning untuk membaliknya.', 'Double-tap the yellow tile to flip it.'), done: val('-1') }],
      success: L('Ini lawan dari 1: −1. Setiap bilangan punya lawan.', 'This is the opposite of 1: −1. Every number has an opposite.'),
      insight: 'opposite',
    }),
    build('s1.l2.t1', 'try', -3, { tools: ['remove', 'flip'] }),
    build('s1.l2.t2', 'try', -5, { tools: ['remove', 'flip'] }),
    pz('s1.l2.t3', 'try', 'build', {
      goal: '-(4)',
      text: L('Balik semua ubin. Kamu mendapat lawan dari 4.', 'Flip every tile. You get the opposite of 4.'),
      ws: mat('4'),
      tools: ['flipAll', 'flip'],
      validators: [{ type: 'value', p: '-4' }],
    }),
    read('s1.l2.m1', 'master', '-6', '-6'),
    pz('s1.l2.m2', 'master', 'build', {
      goal: '-(-2)',
      text: L('Bangun lawan dari −2.', 'Build the opposite of −2.'),
      ws: mat(''),
      tools: ['remove', 'flip'],
      validators: [{ type: 'value', p: '2' }],
    }),
    pz('s1.l2.b1', 'bonus', 'predict', {
      goal: '-(-(4))',
      text: L('Apa lawan dari lawan 4? Coba balik dua kali.', 'What is the opposite of the opposite of 4? Try flipping twice.'),
      ws: mat('4'),
      tools: ['flipAll'],
      choice: { q: L('Lawan dari lawan 4 adalah…', 'The opposite of the opposite of 4 is…'), options: [{ id: '4', label: L('4', '4') }, { id: '-4', label: L('−4', '−4') }] },
      validators: [{ type: 'choice', c: '4' }],
      success: L('Membalik dua kali kembali ke awal: −(−4) = 4.', 'Flipping twice brings you back: −(−4) = 4.'),
    }),
  ],
};

const l13: Lesson = {
  id: 's1.l3',
  num: '1.3',
  title: L('Pasangan nol', 'Zero pairs'),
  desc: L('+1 dan −1 menjadi 0.', '+1 and −1 make 0.'),
  puzzles: [
    pz('s1.l3.d1', 'discover', 'simplify', {
      goal: '1 + (-1)',
      text: L('Satu kuning, satu merah.', 'One yellow, one red.'),
      ws: mat('1 -1'),
      tools: ['pair'],
      steps: [{ text: L('Seret ubin kuning ke atas ubin merah.', 'Drag the yellow tile onto the red one.'), done: count(0) }],
      success: L('Ubin dan lawannya menjadi nol. Itu pasangan nol.', 'A tile and its opposite make zero. That’s a zero pair.'),
      insight: 'zeroPair',
      jadi: '1 + (-1) = 0',
    }),
    pz('s1.l3.t1', 'try', 'build', {
      goal: '1 + (-1)',
      text: L('Buat model 1 + (−1).', 'Model 1 + (−1).'),
      ws: mat(''),
      tools: ['remove', 'flip'],
      validators: [{ type: 'exact', tiles: [{ kind: 'unit', sign: 1, n: 1 }, { kind: 'unit', sign: -1, n: 1 }] }],
    }),
    pz('s1.l3.t2', 'try', 'simplify', {
      goal: '3 + (-3)',
      text: L('Pasangkan semuanya.', 'Pair everything off.'),
      ws: mat('3 -3'),
      tools: ['pair', 'remove'],
      validators: [{ type: 'simplest', p: '0' }],
      jadi: '3 + (-3) = 0',
    }),
    read('s1.l3.t3', 'try', '4 -1', '3'),
    pz('s1.l3.m1', 'master', 'many', {
      goal: '0',
      text: L('Buat 0 dengan tiga cara berbeda (pakai ubin). Simpan setiap cara.', 'Make 0 in three different ways (using tiles). Save each way.'),
      ws: mat(''),
      tools: ['remove', 'flip'],
      distinct: 3,
      validators: [{ type: 'distinct', k: 3, p: '0' }],
      success: L('Nol punya banyak bentuk: 1, 2, 5 pasangan… semuanya 0.', 'Zero has many forms: 1, 2, 5 pairs… all of them are 0.'),
    }),
    read('s1.l3.m2', 'master', '2 -5', '-3'),
    pz('s1.l3.m3', 'master', 'constraint', {
      goal: '2',
      text: L('Bangun 2 dengan tepat 6 ubin.', 'Build 2 using exactly 6 tiles.'),
      ws: mat(''),
      tools: ['remove', 'flip'],
      validators: [{ type: 'value', p: '2' }, { type: 'tileCount', n: 6 }],
      success: L('4 kuning + 2 merah = 2, dengan 6 ubin.', '4 yellow + 2 red = 2, with 6 tiles.'),
    }),
    pz('s1.l3.b1', 'bonus', 'constraint', {
      goal: '2',
      text: L('Bangun 2 dengan tepat 5 ubin. Atau bisakah?', 'Build 2 using exactly 5 tiles. Or can you?'),
      ws: mat(''),
      tools: ['remove', 'flip', 'impossible'],
      impossible: true,
      validators: [{ type: 'impossible' }],
      success: L(
        'Tidak bisa! Banyak ubin dan nilainya selalu sama-sama genap atau sama-sama ganjil. Setiap pasangan nol menambah 2 ubin.',
        'Impossible! Tile count and value are always both even or both odd. Every zero pair adds 2 tiles.',
      ),
    }),
  ],
};

const l14: Lesson = {
  id: 's1.l4',
  num: '1.4',
  title: L('Penjumlahan', 'Adding'),
  desc: L('Menjumlah berarti menggabungkan.', 'Adding means combining.'),
  puzzles: [
    pz('s1.l4.d1', 'discover', 'operate', {
      goal: '5 + 3',
      text: L('Dua kelompok ubin.', 'Two groups of tiles.'),
      ws: zoned(['5', '3']),
      extent: { w: 20, h: 7 },
      zoneLabels: ZL,
      tools: ['combine'],
      steps: [{ text: L('Tekan Gabungkan untuk menyatukan kedua kelompok.', 'Press Combine to put the groups together.'), done: and(noZones, val('8')) }],
      jadi: '5 + 3 = 8',
      success: L('Menjumlah berarti menggabungkan: 5 + 3 = 8.', 'Adding means combining: 5 + 3 = 8.'),
    }),
    add('s1.l4.t1', 'try', '2', '-7', -5, {
      hints: [
        L('Setelah digabung, pasangan kuning–merah mana yang bisa dihapus?', 'After combining, which yellow–red pairs can go?'),
        L('Seret tiap ubin kuning ke atas ubin merah.', 'Drag each yellow tile onto a red one.'),
        L('2 pasangan nol hilang, tersisa 5 merah: −5.', '2 zero pairs vanish, 5 red remain: −5.'),
      ],
    }),
    add('s1.l4.t2', 'try', '-6', '4', -2),
    add('s1.l4.t3', 'try', '9', '-3', 6),
    add('s1.l4.m1', 'master', '4', '-9', -5),
    add('s1.l4.m2', 'master', '-3', '-8', -11),
    add('s1.l4.m3', 'master', '-5', '5', 0, { readout: 'L2' }),
    add('s1.l4.b1', 'bonus', '-4', '7', 3, {
      predict: { q: L('Apakah −4 + 7 positif atau negatif?', 'Will −4 + 7 be positive or negative?'), options: [{ id: 'pos', label: L('Positif', 'Positive') }, { id: 'neg', label: L('Negatif', 'Negative') }] },
    }),
  ],
};

const l15: Lesson = {
  id: 's1.l5',
  num: '1.5',
  title: L('Pengurangan', 'Taking away'),
  desc: L('Ambil. Kalau kurang, tambah pasangan nol dulu.', 'Take away; if short, add zero pairs first.'),
  puzzles: [
    pz('s1.l5.d1', 'discover', 'operate', {
      goal: '6 - 2',
      text: L('Mulai dari 6.', 'Start with 6.'),
      ws: mat('6'),
      tools: ['remove'],
      steps: [{ text: L('Ambil 2 ubin kuning: seret keluar papan.', 'Take away 2 yellow tiles: drag them off the mat.'), done: and(val('4'), count(4)) }],
      jadi: '6 - 2 = 4',
    }),
    pz('s1.l5.d2', 'discover', 'operate', {
      goal: '-6 - (-2)',
      text: L('Mulai dari −6.', 'Start with −6.'),
      ws: mat('-6'),
      tools: ['remove'],
      steps: [{ text: L('Ambil 2 ubin merah.', 'Take away 2 red tiles.'), done: and(val('-4'), count(4)) }],
      jadi: '-6 - (-2) = -4',
    }),
    pz('s1.l5.d3', 'discover', 'operate', {
      goal: '4 - 7',
      text: L('Mulai dari 4. Ambil 7.', 'Start with 4. Take away 7.'),
      ws: mat('4', 16, 7),
      extent: { w: 16, h: 7 },
      tray: TR.none,
      tools: ['remove', 'addZeroPair', 'pair'],
      steps: [
        {
          text: L(
            'Hanya ada 4 kuning, tidak cukup untuk mengambil 7. Apa yang bisa ditambahkan tanpa mengubah nilai? Tambah 3 pasangan nol.',
            'There are only 4 yellow, not enough to take 7. What could you add that doesn’t change the value? Add 3 zero pairs.',
          ),
          done: and(countKind('unit', 1, 7), val('4')),
        },
        { text: L('Nilainya tetap 4! Sekarang ambil 7 ubin kuning.', 'The value is still 4! Now take away 7 yellow tiles.'), done: and(val('-3'), countKind('unit', 1, 0)) },
      ],
      jadi: '4 - 7 = -3',
      success: L('Kamu menambah 3 pasangan nol supaya bisa mengambil 7. Tersisa 3 merah: −3.', 'You added 3 zero pairs so you could take away 7. That left 3 red tiles: −3.'),
    }),
    sub('s1.l5.t1', 'try', '2 - 6', '2', -4),
    sub('s1.l5.t2', 'try', '3 - (-2)', '3', 5, {
      hints: [L('Kamu perlu mengambil 2 merah. Ada berapa merah?', 'You need to take away 2 red tiles. How many red are there?'), L('Tambah 2 pasangan nol, lalu ambil 2 merah.', 'Add 2 zero pairs, then take 2 red.'), L('Tersisa 5 kuning: 5.', '5 yellow remain: 5.')],
    }),
    sub('s1.l5.t3', 'try', '-3 - 8', '-3', -11),
    pz('s1.l5.m1', 'master', 'compare', {
      goal: '2 - 6 \\;\\text{vs}\\; 2 + (-6)',
      text: L('Kiri: ambil 6 dari 2. Kanan: gabungkan 2 dan −6. Sama atau beda?', 'Left: take 6 from 2. Right: combine 2 and −6. Same or different?'),
      ws: zoned(['2', '2 -6'], 22, 7),
      extent: { w: 22, h: 7 },
      zoneLabels: [L('2 − 6', '2 − 6'), L('2 + (−6)', '2 + (−6)')],
      tools: ['remove', 'addZeroPair', 'pair'],
      choice: { q: L('Hasilnya…', 'The results are…'), options: [{ id: 'same', label: L('sama', 'the same') }, { id: 'diff', label: L('berbeda', 'different') }] },
      validators: [{ type: 'simplest', p: '-4', zone: 0 }, { type: 'simplest', p: '-4', zone: 1 }, { type: 'choice', c: 'same' }],
    }),
    pz('s1.l5.m2', 'master', 'compare', {
      goal: '-3 - 8 \\;\\text{vs}\\; -3 + (-8)',
      text: L('Kerjakan keduanya. Sama atau beda?', 'Work out both. Same or different?'),
      ws: zoned(['-3', '-3 -8'], 24, 7),
      extent: { w: 24, h: 7 },
      zoneLabels: [L('−3 − 8', '−3 − 8'), L('−3 + (−8)', '−3 + (−8)')],
      tools: ['remove', 'addZeroPair', 'pair'],
      readout: 'L1',
      choice: { q: L('Hasilnya…', 'The results are…'), options: [{ id: 'same', label: L('sama', 'the same') }, { id: 'diff', label: L('berbeda', 'different') }] },
      validators: [{ type: 'simplest', p: '-11', zone: 0 }, { type: 'simplest', p: '-11', zone: 1 }, { type: 'choice', c: 'same' }],
      insight: 'subtractAdd',
      success: L('Mengurangi sama dengan menambah lawannya.', 'Subtracting is the same as adding the opposite.'),
    }),
    sub('s1.l5.m3', 'master', '-3 - (-8)', '-3', 5, { readout: 'L2' }),
    sub('s1.l5.b1', 'bonus', '5 - (-2)', '5', 7, {
      type: 'fixit',
      text: L('Budi bilang 5 − (−2) = 3. Bangun dan periksa.', 'Budi says 5 − (−2) = 3. Build it and check.'),
      choice: { q: L('Apakah Budi benar?', 'Is Budi right?'), options: [{ id: 'yes', label: L('Ya', 'Yes') }, { id: 'no', label: L('Tidak', 'No') }] },
      validators: [{ type: 'simplest', p: '7' }, { type: 'choice', c: 'no' }],
      success: L('Mengambil 2 merah menyisakan lebih banyak kuning: 7, bukan 3.', 'Taking away 2 red tiles leaves more yellow: 7, not 3.'),
    }),
  ],
};

const l16: Lesson = {
  id: 's1.l6',
  num: '1.6',
  title: L('Perkalian', 'Rows'),
  desc: L('Mengali berarti membuat baris.', 'Multiplying means making rows.'),
  puzzles: [
    mul('s1.l6.d1', 'discover', 2, 3, {
      text: L('2 × 3 berarti 2 baris berisi 3.', '2 × 3 means 2 rows of 3.'),
      tray: TR.pos1,
      steps: [{ text: L('Isi setiap sel bingkai dengan ubin kuning.', 'Fill every cell of the frame with a yellow tile.'), done: frameValidC }],
      success: L('2 baris berisi 3 = 6.', '2 rows of 3 make 6.'),
    }),
    mul('s1.l6.t1', 'try', 3, 2, { tray: TR.pos1, success: L('Banyaknya sama dengan 2 × 3, tetapi bentuknya berbeda.', 'Same number of tiles as 2 × 3, but a different shape.') }),
    mul('s1.l6.t2', 'try', 2, -3, { text: L('2 baris berisi −3.', '2 rows of −3.') }),
    mul('s1.l6.d2', 'discover', -2, 3, {
      ghosts: 'size',
      text: L('Pengali merah berarti: buat barisnya, lalu balik semuanya.', 'A red counter means: make the rows, then flip them all.'),
      steps: [
        { text: L('Isi baris-barisnya dengan ubin kuning.', 'Fill the rows with yellow tiles.'), done: frameFull },
        { text: L('Sekarang tekan Balik semua tanda.', 'Now press Flip all signs.'), done: frameValidC },
      ],
    }),
    mul('s1.l6.t3', 'try', -2, -3, {
      ghosts: 'size',
      text: L('2 baris berisi −3, lalu balik semua.', '2 rows of −3, then flip them all.'),
      success: L('Merah kali merah menjadi kuning: (−2) × (−3) = 6.', 'Red times red comes out yellow: (−2) × (−3) = 6.'),
    }),
    mul('s1.l6.m1', 'master', 4, -2, {
      ghosts: 'size',
      text: L('Isi langsung dengan warna yang tepat.', 'Fill the cells directly with the right colour.'),
      insight: 'signs',
      success: L('Tanda sama → positif, tanda beda → negatif.', 'Same signs → positive, different signs → negative.'),
    }),
    mul('s1.l6.m2', 'master', -3, -3, { ghosts: 'size', readout: 'L2' }),
    mul('s1.l6.b1', 'bonus', -2, -5, {
      ghosts: 'none',
      choice: { q: L('Mana yang lebih besar?', 'Which is bigger?'), options: [{ id: 'a', label: L('(−2) × (−5)', '(−2) × (−5)') }, { id: 'b', label: L('(−2) × 5', '(−2) × 5') }] },
      validators: [{ type: 'frameValid' }, { type: 'choice', c: 'a' }],
      success: L('(−2) × (−5) = 10, sedangkan (−2) × 5 = −10.', '(−2) × (−5) = 10, while (−2) × 5 = −10.'),
    }),
  ],
};

const l17: Lesson = {
  id: 's1.l7',
  num: '1.7',
  title: L('Pembagian', 'Sharing'),
  desc: L('Membagi berarti berbagi ke dalam baris.', 'Dividing means sharing into rows.'),
  puzzles: [
    div('s1.l7.d1', 'discover', 8, 2, {
      tray: TR.pos1,
      text: L('Bagi 8 ubin ke dalam 2 baris. Pembagi adalah pengali.', 'Share 8 tiles into 2 rows. The divisor is the counter.'),
      steps: [
        { text: L('Letakkan 8 ubin dari baki ke dalam bingkai sebagai 2 baris sama panjang.', 'Place the 8 tiles inside the frame as 2 equal rows.'), done: and(stockEmpty, frameFull) },
        { text: L('Sekarang bangun sisi atas: seret ubin kuning ke bayangan di atas.', 'Now build the top edge: drag yellow tiles onto the shadows on top.'), done: frameValidC },
      ],
      success: L('8 : 2 = 4. Periksa: 2 × 4 = 8 ✓', '8 : 2 = 4. Check: 2 × 4 = 8 ✓'),
    }),
    div('s1.l7.t1', 'try', 12, 3, { tray: TR.pos1 }),
    div('s1.l7.t2', 'try', -8, 2, { success: L('Bagian dalam merah, sisi kiri kuning, jadi sisi atas harus merah.', 'Red inside, yellow on the left, so the top edge must be red.') }),
    div('s1.l7.m1', 'master', 6, -2),
    div('s1.l7.m2', 'master', -12, -3, { readout: 'L2' }),
    pz('s1.l7.b1', 'bonus', 'frameDivide', {
      goal: '7 : 2',
      text: L('Bagi 7 ubin ke dalam 2 baris sama panjang. Apa yang terjadi?', 'Share 7 tiles into 2 equal rows. What goes wrong?'),
      ws: frameDiv(u(2), u(7)),
      tray: TR.pos1,
      tools: ['impossible'],
      impossible: true,
      validators: [{ type: 'impossible' }],
      success: L('Selalu tersisa satu ubin. Permainan ini memakai bagian sama tanpa sisa.', 'One tile is always left over. This game uses equal shares with nothing left over.'),
    }),
  ],
};

const base10 = (n: number) => {
  const h = Math.floor(Math.abs(n) / 100);
  const t = Math.floor((Math.abs(n) % 100) / 10);
  const o = Math.abs(n) % 10;
  const s = n < 0 ? '-' : '';
  return T([h ? `${s}${h}h` : '', t ? `${s}${t}t` : '', o ? `${s}${o}` : ''].filter(Boolean).join(' '));
};
const tensEdge = (n: number) => base10(n);

function bigMul(id: string, phase: Phase, a: number, b: number, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? 'L1';
  return pz(id, phase, 'frameMultiply', {
    goal: `${a} \\times ${b}`,
    text: L('Isi bingkai dengan ratusan, puluhan, dan satuan.', 'Fill the frame with hundreds, tens and units.'),
    ws: frameMul(tensEdge(a), tensEdge(b)),
    tray: TR.ten.slice(0, 3),
    tools: [],
    ghosts: 'full',
    readout: r,
    validators: [{ type: 'frameValid' }, ...typedIf(r, String(a * b))],
    answer: ansIf(r),
    jadi: `${a} \\times ${b} = ${a * b}`,
    ...opts,
  });
}

const l18: Lesson = {
  id: 's1.l8',
  num: '1.8',
  title: L('Bilangan besar', 'Big numbers'),
  desc: L('Puluhan, ratusan, dan perkalian sebagai luas.', 'Tens, hundreds, and multiplying as area.'),
  puzzles: [
    pz('s1.l8.d1', 'discover', 'build', {
      goal: '132',
      text: L('Sepuluh satuan menjadi satu puluhan.', 'Ten units make a ten-strip.'),
      ws: mat('', 26, 12),
      extent: { w: 26, h: 12 },
      tray: TR.ten.slice(0, 3),
      tools: ['remove', 'trade', 'bulk'],
      steps: [
        { text: L('Letakkan 10 ubin satuan di papan (pakai Tambah banyak kalau mau).', 'Put 10 unit tiles on the mat (use Add many if you like).'), done: countKind('unit', 1, 10) },
        { text: L('Pilih kesepuluhnya (seret kotak di sekelilingnya), lalu tekan Jadikan puluhan.', 'Select all ten (drag a box around them), then press Make a ten.'), done: countKind('ten', 1, 1) },
        { text: L('Sekarang bangun 132 dengan ratusan, puluhan, dan satuan.', 'Now build 132 with hundreds, tens and units.'), done: val('132') },
      ],
      success: L('132 = 1 ratusan + 3 puluhan + 2 satuan.', '132 = 1 hundred + 3 tens + 2 units.'),
    }),
    pz('s1.l8.t1', 'try', 'operate', {
      goal: '23 + (-15)',
      text: L('Pasangkan puluhan dengan puluhan. Satuan kurang? Pecah satu puluhan.', 'Pair a ten with a −10. Not enough units? Break a ten.'),
      ws: mat('2t 3 -1t -5', 26, 8),
      extent: { w: 26, h: 8 },
      tray: TR.none,
      tools: ['pair', 'trade', 'remove'],
      validators: [{ type: 'simplest', p: '8' }],
      jadi: '23 + (-15) = 8',
    }),
    bigMul('s1.l8.d2', 'discover', 11, 12, {
      readout: 'L0',
      steps: [{ text: L('Isi setiap sel: puluhan kali puluhan menjadi ratusan.', 'Fill every cell: ten by ten makes a hundred.'), done: frameValidC }],
      insight: 'rectangle',
      success: L('(10 + 1)(10 + 2) = 100 + 20 + 10 + 2 = 132. Mengali membangun persegi panjang.', '(10 + 1)(10 + 2) = 100 + 20 + 10 + 2 = 132. Multiplying builds a rectangle.'),
    }),
    bigMul('s1.l8.m1', 'master', 13, 12),
    pz('s1.l8.m2', 'master', 'frameDivide', {
      goal: '132 : 11',
      text: L('Susun 132 menjadi persegi panjang dengan sisi kiri 11. Baca sisi atasnya.', 'Arrange 132 into a rectangle with 11 on the left. Read the top edge.'),
      ws: frameDiv(tensEdge(11), base10(132)),
      tray: TR.ten.slice(1, 3),
      tools: [],
      ghosts: 'size',
      readout: 'L1',
      validators: [{ type: 'frameValid' }, { type: 'usesAll', p: '132' }, { type: 'frameEdges', a: '11', b: '12' }],
      jadi: '132 : 11 = 12',
    }),
    pz('s1.l8.b1', 'bonus', 'operate', {
      goal: '100 + (-37)',
      text: L('Pecah ratusan dan puluhan seperlunya.', 'Break the hundred and a ten as needed.'),
      ws: mat('1h -3t -7', 28, 12),
      extent: { w: 28, h: 12 },
      tray: TR.none,
      tools: ['pair', 'trade', 'remove', 'clearZeroPairs'],
      readout: 'L1',
      validators: [{ type: 'simplest', p: '63' }],
      jadi: '100 + (-37) = 63',
      success: L('Bagaimana kalau kita tidak tahu panjang ubin puluhan ini? Itulah x di Tahap 2.', 'What if we didn’t know how long this strip was? That’s x, in Stage 2.'),
    }),
  ],
};

// ---------- challenge & test-out ----------
const ch = (p: Puzzle): Puzzle => ({ ...p, phase: 'challenge' });
const challenge: Puzzle[] = [
  ch(add('s1.c1', 'master', '-7', '3', -4, { readout: 'L2' })),
  ch(sub('s1.c2', 'master', '5 - 9', '5', -4, { readout: 'L2' })),
  ch(sub('s1.c3', 'master', '-2 - (-6)', '-2', 4, { readout: 'L2' })),
  ch(mul('s1.c4', 'master', -4, 3, { readout: 'L2', ghosts: 'none' })),
  ch(mul('s1.c5', 'master', -3, -2, { readout: 'L2', ghosts: 'none' })),
  ch(div('s1.c6', 'master', -15, 3, { readout: 'L2', ghosts: 'none' })),
  ch(bigMul('s1.c7', 'master', 12, 13, { readout: 'L2', ghosts: 'size' })),
  ch(
    sub('s1.c8', 'master', '-4 - (-4)', '-4', 0, {
      type: 'fixit',
      text: L('Dewi bilang −4 − (−4) = −8. Bangun dan periksa.', 'Dewi says −4 − (−4) = −8. Build it and check.'),
      choice: { q: L('Apakah Dewi benar?', 'Is Dewi right?'), options: [{ id: 'yes', label: L('Ya', 'Yes') }, { id: 'no', label: L('Tidak', 'No') }] },
      validators: [{ type: 'simplest', p: '0' }, { type: 'choice', c: 'no' }],
    }),
  ),
];
const extra: Puzzle[] = [
  ch(add('s1.x1', 'master', '6', '-9', -3, { readout: 'L2' })),
  ch(sub('s1.x2', 'master', '1 - (-4)', '1', 5, { readout: 'L2' })),
  ch(sub('s1.x3', 'master', '-5 - 2', '-5', -7, { readout: 'L2' })),
  ch(mul('s1.x4', 'master', 3, -3, { readout: 'L2', ghosts: 'none' })),
  ch(mul('s1.x5', 'master', -2, -4, { readout: 'L2', ghosts: 'none' })),
  ch(div('s1.x6', 'master', 10, -2, { readout: 'L2', ghosts: 'none' })),
  ch(read('s1.x7', 'master', '3 -7', '-4')),
];

export const unit1: Unit = {
  id: 's1',
  title: L('Bilangan Bulat', 'Integers'),
  lessons: [l11, l12, l13, l14, l15, l16, l17, l18],
  challenge,
  testOutPool: [...challenge, ...extra],
  requires: [],
};

export const _edge = edgeOf;
export const _frameDiv = frameDiv;
