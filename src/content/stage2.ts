import type { WS } from '../engine/commands';
import type { Validator } from '../engine/validators';
import { P } from '../engine/parse';
import { coef } from '../engine/poly';
import { rnum } from '../engine/rational';
import { L, T, TR, rectDone, frameDiv, frameFactor, frameMul, frameValidC, fromP, mat, noZones, pz, val, zoned } from './dsl';
import type { L10n, Level, Lesson, Phase, Puzzle, Unit } from './types';

/**
 * Hints for an x² rectangle with sides (x + qa)(x + qb), worked out from the tiles so no level can leave
 * the learner stuck: when the given strips can't make the sides, the hints say to add zero pairs of strips.
 */
function rectHints(area: string, a: string, b: string): L10n[] {
  const n = (s: string, i: number) => rnum(coef(P(s), i));
  const qa = n(a, 0);
  const qb = n(b, 0);
  const sx = n(area, 1);
  const needPos = Math.max(qa, 0) + Math.max(qb, 0);
  const needNeg = Math.max(-qa, 0) + Math.max(-qb, 0);
  const z = Math.min(needPos - Math.max(sx, 0), needNeg - Math.max(-sx, 0));
  const strip = (q: number, id: boolean) => `${Math.abs(q)} ${q > 0 ? (id ? 'biru' : 'blue') : id ? 'merah' : 'red'}`;
  const units = Math.abs(qa * qb);
  const uCol = (id: boolean) => (qa * qb > 0 ? (id ? 'kuning' : 'yellow') : id ? 'merah' : 'red');
  const where = (id: boolean) =>
    id
      ? `Kanan x²: ${qb ? `${Math.abs(qb)} ubin x ${qb > 0 ? 'biru' : 'merah'}` : 'kosong'}. Bawah x²: ${qa ? `${Math.abs(qa)} ubin x ${qa > 0 ? 'biru' : 'merah'}` : 'kosong'}.`
      : `Right of x²: ${qb ? strip(qb, false) + ' strips' : 'nothing'}. Below x²: ${qa ? strip(qa, false) + ' strips' : 'nothing'}.`;
  const last = L(
    `${where(true)}${units ? ` Sudut: ${units} satuan ${uCol(true)}.` : ''} Sisi-sisinya ${a} dan ${b}.`,
    `${where(false)}${units ? ` Corner: ${units} ${uCol(false)} units.` : ''} The sides are ${a} and ${b}.`,
  );
  if (z > 0)
    return [
      L('Ubin x yang ada tidak cukup untuk menutup persegi panjang. Apa yang bernilai nol tapi memberi ubin x lagi?', 'The strips you have can’t close the rectangle. What is worth zero but gives you more strips?'),
      L(`Tekan Tambah pasangan nol, pilih ubin x, tambah ${z}. Kamu dapat ${z} biru dan ${z} merah, dan nilainya tetap sama.`, `Press Add zero pair, choose the x strip and add ${z}. You get ${z} blue and ${z} red (a zero pair), and the value stays the same.`),
      last,
    ];
  return [
    L('x² di sudut, ubin x di kanan dan di bawahnya, satuan mengisi sudut seberang.', 'x² in the corner, strips to its right and below it, units fill the far corner.'),
    units
      ? L(`Sudutnya memuat (ubin x di kanan) × (ubin x di bawah) satuan. Kamu punya ${units} satuan.`, `The corner holds (strips on the right) × (strips below) units. You have ${units} units.`)
      : L('Tidak ada satuan, jadi semua ubin x berada di satu sisi.', 'There are no units, so all the strips go on one side.'),
    last,
  ];
}

const W = 22;
const H = 9;
const typed = (r: Level | undefined, p: string, form?: 'expanded' | 'factored'): Validator[] => (r === 'L2' || r === 'L3' ? [{ type: 'typed', p, form }] : []);
const ans = (r: Level | undefined, form?: 'expanded' | 'factored') => (r === 'L2' || r === 'L3' ? { form } : undefined);
const t = (s: string) => s.replace(/\^2/g, '^2');

function buildE(id: string, phase: Phase, expr: string, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'build', {
    goal: t(expr),
    text: L('Bangun bentuk aljabar ini dengan ubin.', 'Build this expression with tiles.'),
    ws: mat('', W, H),
    extent: { w: W, h: H },
    tray: expr.includes('x^2') ? TR.alg : TR.x,
    tools: ['remove', 'rotate'],
    readout: r,
    validators: [{ type: 'value', p: expr }, ...typed(r, expr)],
    answer: ans(r),
    ...opts,
  });
}

function readE(id: string, phase: Phase, start: string, expr: string, opts: Partial<Puzzle> = {}) {
  return pz(id, phase, 'read', {
    text: L('Bentuk aljabar apa yang digambarkan oleh model?', 'What expression does the model show?'),
    ws: mat(start, W, H),
    extent: { w: W, h: H },
    tray: TR.none,
    tools: [],
    readout: 'L2',
    answer: {},
    validators: [{ type: 'typed', p: expr }],
    ...opts,
  });
}

function simp(id: string, phase: Phase, goal: string, start: string, res: string, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'simplify', {
    goal,
    text: L('Sederhanakan: pasangkan ubin sejenis yang berlawanan.', 'Simplify: pair off like tiles that are opposites.'),
    ws: mat(start, W, H),
    extent: { w: W, h: H },
    tray: TR.x,
    tools: ['remove', 'pair', 'addZeroPair'],
    readout: r,
    validators: [{ type: 'simplest', p: res }, ...typed(r, res)],
    answer: ans(r),
    jadi: `${goal} = ${t(res)}`,
    ...opts,
  });
}

function addSub(id: string, phase: Phase, goal: string, a: string, b: string, res: string, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'operate', {
    goal,
    text: goal.includes(') - (')
      ? L('Mengurangi = menambah lawannya: balik kelompok kedua, gabungkan, pasangkan.', 'Subtracting = adding the opposite: flip the second group, combine, pair off.')
      : L('Gabungkan, lalu pasangkan yang berlawanan.', 'Combine, then pair off opposites.'),
    ws: zoned([fromP(a), fromP(b)], 26, H),
    extent: { w: 26, h: H },
    zoneLabels: [L('kelompok pertama', 'first group'), L('kelompok kedua', 'second group')],
    tray: TR.alg,
    tools: ['combine', 'pair', 'flip', 'remove', 'clearZeroPairs'],
    readout: r,
    validators: [{ type: 'simplest', p: res }, ...typed(r, res)],
    answer: ans(r),
    jadi: `${goal} = ${t(res)}`,
    ...opts,
  });
}

function mulE(id: string, phase: Phase, a: string, b: string, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  const goal = `${a.length > 2 || a.includes('x') ? `(${a})` : a}(${b})`;
  return pz(id, phase, 'frameMultiply', {
    goal,
    text: L('Setiap bagian sisi kiri bertemu setiap bagian sisi atas. Isi bingkainya: luasnya adalah hasil kalinya.', 'Every part of the left edge meets every part of the top. Fill the frame: its area is the product.'),
    ws: frameMul(fromP(a), fromP(b)),
    tray: TR.alg,
    tools: ['flipAll'],
    ghosts: 'full',
    readout: r,
    validators: [{ type: 'frameValid' }, ...typed(r, `(${a})(${b})`, 'expanded')],
    answer: ans(r, 'expanded'),
    ...opts,
  });
}

function divE(id: string, phase: Phase, area: string, side: string, other: string, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  return pz(id, phase, 'frameDivide', {
    goal: `(${t(area)}) \\div (${side})`,
    text: L('Sisi kiri sudah ada. Susun semua ubin menjadi persegi panjang di sampingnya. Sisi atas yang muncul adalah jawabannya.', 'The left edge is given. Arrange all the tiles into a rectangle beside it. The top edge that appears is the answer.'),
    ws: frameDiv(fromP(side), fromP(area)),
    tray: TR.none,
    tools: ['stockZeroPair'],
    ghosts: 'size',
    readout: r,
    validators: [{ type: 'frameValid' }, { type: 'usesAll', p: area }, { type: 'frameEdges', a: side, b: other }, ...typed(r, other)],
    answer: ans(r),
    jadi: `(${t(area)}) \\div (${side}) = ${other}`,
    hints: side.includes('x') ? rectHints(area, side, other) : undefined,
    ...opts,
  });
}

function factorE(id: string, phase: Phase, area: string, a: string | null, b: string | null, opts: Partial<Puzzle> = {}) {
  const r = opts.readout ?? (phase === 'try' ? 'L0' : 'L1');
  const v: Validator[] = a && b ? [{ type: 'frameValid' }, { type: 'usesAll', p: area }, { type: 'frameEdges', a, b }, ...typed(r, area, 'factored')] : [{ type: 'impossible' }];
  return pz(id, phase, 'factor', {
    goal: t(area),
    text: L('Susun semua ubin menjadi satu persegi panjang tanpa celah. Sisi-sisinya adalah faktornya.', 'Arrange all the tiles into one rectangle with no gaps. Its sides are the factors.'),
    ws: frameFactor(fromP(area)),
    tray: TR.none,
    tools: a ? ['stockZeroPair'] : ['stockZeroPair', 'impossible'],
    ghosts: 'none',
    readout: r,
    validators: v,
    impossible: !a,
    answer: ans(r, 'factored'),
    jadi: a && b ? `${t(area)} = (${a})(${b})` : undefined,
    hints: a && b && a.includes('x') ? rectHints(area, a, b) : undefined,
    ...opts,
  });
}

const negX = (ws: WS) => ws.t === 'mat' && ws.tiles.some((x) => x.kind === 'x' && x.sign < 0);

const l21: Lesson = {
  id: 's2.l1',
  num: '2.1',
  title: L('Ubin misteri', 'The unknown strip'),
  desc: L('x adalah panjang yang tidak kita ketahui.', 'x is a length we don’t know.'),
  puzzles: [
    pz('s2.l1.d1', 'discover', 'build', {
      goal: 'x',
      text: L('Berapa panjang ubin biru ini? Ukur dengan ubin satuan.', 'How long is this blue strip? Measure it with unit tiles.'),
      ws: mat('x', W, H),
      extent: { w: W, h: H },
      tray: [{ kind: 'unit', sign: 1 }],
      tools: ['remove', 'flip'],
      steps: [
        { text: L('Letakkan 3 ubin satuan di bawah ubin biru. Kependekan!', 'Put 3 unit tiles under the strip. Too short!'), done: (ws) => ws.t === 'mat' && ws.tiles.filter((x) => x.kind === 'unit').length >= 3 },
        { text: L('Tambah satu lagi. Sekarang kepanjangan! Panjangnya bukan bilangan bulat satuan. Kita sebut x.', 'Add one more. Now it sticks out! Its length isn’t any number of units. We call it x.'), done: (ws) => ws.t === 'mat' && ws.tiles.filter((x) => x.kind === 'unit').length >= 4 },
        { text: L('Ketuk dua kali ubin biru untuk membaliknya: lawan dari x.', 'Double-tap the strip to flip it: the opposite of x.'), done: negX },
      ],
      insight: 'xLength',
      success: L('x adalah panjang yang tidak kita ketahui. Ubin merah adalah lawan x.', 'x is a length you don’t know. The red strip is the opposite of x.'),
    }),
    buildE('s2.l1.t1', 'try', '5 + 4x'),
    buildE('s2.l1.t2', 'try', '5 - 4x', { goal: '5 + (-4x)' }),
    buildE('s2.l1.t3', 'try', '-5 + 4x'),
    readE('s2.l1.m1', 'master', '2x -3', '2x-3'),
    buildE('s2.l1.m2', 'master', '-x + 6'),
    pz('s2.l1.m3', 'master', 'compare', {
      goal: '3x \\;\\text{vs}\\; x + x + x',
      text: L('Bangun keduanya. Sama atau beda?', 'Build both. Same or different?'),
      ws: zoned(['', ''], 26, H),
      extent: { w: 26, h: H },
      zoneLabels: [L('3x', '3x'), L('x + x + x', 'x + x + x')],
      tray: TR.x,
      tools: ['remove'],
      choice: { q: L('Keduanya…', 'They are…'), options: [{ id: 'same', label: L('sama', 'the same') }, { id: 'diff', label: L('berbeda', 'different') }] },
      validators: [{ type: 'value', p: '3x', zone: 0 }, { type: 'value', p: '3x', zone: 1 }, { type: 'choice', c: 'same' }],
    }),
    pz('s2.l1.b1', 'bonus', 'many', {
      goal: 'x + 2',
      text: L('Bangun x + 2 dengan tepat 5 ubin, dengan dua cara berbeda.', 'Build x + 2 using exactly 5 tiles, in two different ways.'),
      ws: mat('', W, H),
      extent: { w: W, h: H },
      tray: TR.x,
      tools: ['remove', 'flip'],
      distinct: 2,
      validators: [{ type: 'distinct', k: 2, p: 'x+2' }, { type: 'tileCount', n: 5 }],
      success: L('Misalnya x + 3 kuning + 1 merah, atau 2x + (−x) + 2.', 'For example x + 3 yellow + 1 red, or 2x + (−x) + 2.'),
    }),
  ],
};

const l22: Lesson = {
  id: 's2.l2',
  num: '2.2',
  title: L('Ubin sejenis', 'Like tiles'),
  desc: L('Hanya bentuk yang sama yang bisa digabung.', 'Only same shapes combine or cancel.'),
  puzzles: [
    pz('s2.l2.d1', 'discover', 'simplify', {
      goal: 'x + (-x) + (-1)',
      text: L('Coba seret −1 ke atas x. Lalu seret −x ke atas x.', 'Try dragging −1 onto x. Then drag −x onto x.'),
      ws: mat('x -x -1', W, H),
      extent: { w: W, h: H },
      tray: TR.none,
      tools: ['pair'],
      steps: [{ text: L('−1 memantul dari x. Sekarang seret −x ke atas x.', '−1 bounces off x. Now drag −x onto x.'), done: (ws) => ws.t === 'mat' && !ws.tiles.some((x) => x.kind === 'x') }],
      insight: 'likeTiles',
      success: L('Hanya ubin sejenis (bentuk sama) yang bisa digabung atau saling meniadakan.', 'Only like tiles, the same shape, combine or cancel.'),
    }),
    simp('s2.l2.t1', 'try', '3x + 2 - 2x - 1', '3x 2', 'x+1', { text: L('Ambil 2x dan 1.', 'Take away 2x and 1.') }),
    simp('s2.l2.t2', 'try', '3x + 2 - 2x - 4', '3x 2', 'x-2', {
      text: L('Ambil 2x dan 4. Satuannya hanya 2: tambah pasangan nol dulu.', 'Take away 2x and 4. Only 2 units: add zero pairs first.'),
    }),
    simp('s2.l2.m1', 'master', '3x + 2 + (-2x) + (-4)', '3x 2 -2x -4', 'x-2', { success: L('Jawaban sama, cara lain: menambah lawannya.', 'Same answer by another route: adding the opposite.') }),
    simp('s2.l2.m2', 'master', '2x + 3 + x - 5', '2x 3 x -5', '3x-2'),
    simp('s2.l2.m3', 'master', '-x + 4 + 3x - 6', '-x 4 3x -6', '2x-2', { readout: 'L2' }),
    pz('s2.l2.b1', 'bonus', 'fixit', {
      goal: '3 + 2x \\overset{?}{=} 5x',
      text: L('Sari bilang 3 + 2x = 5x. Pakai Lensa Ulur untuk menguji.', 'Sari says 3 + 2x = 5x. Use the Stretch lens to test it.'),
      ws: zoned(['3 2x', '5x'], 30, H),
      extent: { w: 30, h: H },
      zoneLabels: [L('3 + 2x', '3 + 2x'), L('5x', '5x')],
      tray: TR.none,
      tools: ['lens'],
      lensAt: 2,
      choice: { q: L('Apakah Sari benar?', 'Is Sari right?'), options: [{ id: 'yes', label: L('Ya', 'Yes') }, { id: 'no', label: L('Tidak', 'No') }] },
      validators: [{ type: 'choice', c: 'no' }],
      success: L('Satuan dan ubin x tidak bisa digabung. Sama di x = 1 (5 = 5), tetapi di x = 2: 7 lawan 10.', 'Units and strips won’t combine. Equal at x = 1 (5 = 5), but at x = 2: 7 vs 10.'),
    }),
  ],
};

const l23: Lesson = {
  id: 's2.l3',
  num: '2.3',
  title: L('Persegi besar', 'The big square'),
  desc: L('x² adalah x kali x, bukan 2x.', 'x² is x by x, not 2x.'),
  puzzles: [
    mulE('s2.l3.d1', 'discover', 'x', 'x', {
      goal: 'x \\cdot x',
      text: L('Panjang x dan lebar x.', 'x long and x wide.'),
      steps: [{ text: L('Isi bingkai: ubin apa yang panjangnya x dan lebarnya x?', 'Fill the frame: which tile is x long and x wide?'), done: frameValidC }],
      insight: 'xSquared',
      success: L('x panjang dan x lebar adalah x². Satu ubin x pas di setiap sisinya.', 'x long and x wide is x². An x-strip fits each side exactly.'),
    }),
    buildE('s2.l3.t1', 'try', 'x^2 + 2x + 1'),
    buildE('s2.l3.t2', 'try', 'x^2 - 2x + 1'),
    readE('s2.l3.t3', 'try', '2x2 -x 3', '2x^2-x+3'),
    pz('s2.l3.m1', 'master', 'compare', {
      goal: 'x^2 \\;\\text{vs}\\; 2x',
      text: L('Geser Lensa Ulur. Kapan keduanya sama?', 'Slide the Stretch lens. When are they equal?'),
      ws: zoned(['x2', '2x'], 30, 12),
      extent: { w: 30, h: 12 },
      zoneLabels: [L('x²', 'x²'), L('2x', '2x')],
      tray: TR.none,
      tools: ['lens'],
      lensAt: 3,
      choice: { q: L('x² = 2x ketika…', 'x² = 2x when…'), options: [{ id: '1', label: L('x = 1', 'x = 1') }, { id: '2', label: L('x = 2', 'x = 2') }, { id: '3', label: L('x = 3', 'x = 3') }] },
      validators: [{ type: 'choice', c: '2' }],
      success: L('Sama di x = 2 (4 = 4), beda di x = 3 (9 lawan 6). Bentuk berbeda bisa bernilai sama untuk satu x tertentu.', 'Equal at x = 2 (4 = 4), different at 3 (9 vs 6). Different expressions can share a value for one particular x.'),
    }),
    buildE('s2.l3.m2', 'master', '-x^2 + 3x', { readout: 'L2' }),
    pz('s2.l3.b1', 'bonus', 'fixit', {
      goal: 'x^2 + x^2 \\overset{?}{=} x^4',
      text: L('Dimas bilang x² + x² = x⁴. Lihat ubinnya.', 'Dimas says x² + x² = x⁴. Look at the tiles.'),
      ws: mat('x2 x2', W, H),
      extent: { w: W, h: H },
      tray: TR.none,
      tools: [],
      choice: { q: L('x² + x² sama dengan…', 'x² + x² equals…'), options: [{ id: '2x2', label: L('2x²', '2x²') }, { id: 'x4', label: L('x⁴', 'x⁴') }] },
      validators: [{ type: 'choice', c: '2x2' }],
      success: L('Dua persegi besar adalah 2x².', 'Two big squares make 2x².'),
    }),
  ],
};

const l24: Lesson = {
  id: 's2.l4',
  num: '2.4',
  title: L('Penjumlahan dan pengurangan', 'Adding and subtracting'),
  desc: L('Gabungkan dan pasangkan; kurang = balik lalu tambah.', 'Combine and pair off; subtract = flip, then add.'),
  puzzles: [
    addSub('s2.l4.d1', 'discover', '(x^2 + 2x - 3) + (x^2 - x + 4)', 'x^2+2x-3', 'x^2-x+4', '2x^2+x+1', {
      tools: ['combine', 'pair', 'remove'],
      steps: [
        { text: L('Tekan Gabungkan.', 'Press Combine.'), done: noZones },
        { text: L('Pasangkan ubin sejenis yang berlawanan.', 'Pair off like tiles that are opposites.'), done: (ws) => ws.t === 'mat' && val('2x^2+x+1')(ws) && !ws.tiles.some((a) => ws.tiles.some((b) => a.kind === b.kind && a.sign !== b.sign)) },
      ],
    }),
    addSub('s2.l4.d2', 'discover', '(2x^2 + 3x - 1) - (x^2 - x + 2)', '2x^2+3x-1', 'x^2-x+2', 'x^2+4x-3', {
      tools: ['combine', 'pair', 'flip', 'remove'],
      steps: [
        { text: L('Pilih semua ubin di kelompok kedua (seret kotak), lalu tekan Balik tanda.', 'Select every tile in the second group (drag a box), then press Flip sign.'), done: val('-x^2+x-2', 1) },
        { text: L('Sekarang gabungkan dan pasangkan.', 'Now combine and pair off.'), done: (ws) => ws.t === 'mat' && val('x^2+4x-3')(ws) && !ws.tiles.some((a) => ws.tiles.some((b) => a.kind === b.kind && a.sign !== b.sign)) },
      ],
    }),
    addSub('s2.l4.t1', 'try', '(x + 5) - (3x - 2)', 'x+5', '3x-2', '-2x+7'),
    pz('s2.l4.t2', 'try', 'operate', {
      goal: '-(x^2 - 3x + 2)',
      text: L('Lawan dari seluruh bentuk: balik semua.', 'The opposite of the whole thing: flip them all.'),
      ws: mat(fromP('x^2-3x+2'), W, H),
      extent: { w: W, h: H },
      tray: TR.none,
      tools: ['flipAll', 'flip'],
      validators: [{ type: 'value', p: '-x^2+3x-2' }],
      jadi: '-(x^2 - 3x + 2) = -x^2 + 3x - 2',
    }),
    addSub('s2.l4.m1', 'master', '(x^2 + x) + (2x^2 - 3x + 1)', 'x^2+x', '2x^2-3x+1', '3x^2-2x+1'),
    addSub('s2.l4.m2', 'master', '(x^2 + 2) - (2x^2 - x + 5)', 'x^2+2', '2x^2-x+5', '-x^2+x-3', { readout: 'L2' }),
    pz('s2.l4.b1', 'bonus', 'operate', {
      goal: '(x^2 - 3x + 1) + \\;?\\; = 2x + 5',
      text: L('Apa yang harus ditambahkan ke x² − 3x + 1 supaya menjadi 2x + 5? Bangun di kelompok kedua.', 'What must you add to x² − 3x + 1 to get 2x + 5? Build it in the second group.'),
      ws: zoned([fromP('x^2-3x+1'), ''], 28, 10),
      extent: { w: 28, h: 10 },
      zoneLabels: [L('x² − 3x + 1', 'x² − 3x + 1'), L('?', '?')],
      tray: TR.alg,
      tools: ['remove', 'flip'],
      validators: [{ type: 'value', p: '-x^2+5x+4', zone: 1 }],
      success: L('−x² + 5x + 4. Periksa: gabungkan dan kamu mendapat 2x + 5.', '−x² + 5x + 4. Check: combine and you get 2x + 5.'),
    }),
  ],
};

const l25: Lesson = {
  id: 's2.l5',
  num: '2.5',
  title: L('Baris bentuk aljabar', 'Rows of expressions'),
  desc: L('2(x + 3) adalah 2 baris berisi (x + 3).', '2(x + 3) is 2 rows of (x + 3).'),
  puzzles: [
    mulE('s2.l5.d1', 'discover', '2', 'x+3', {
      steps: [{ text: L('Isi kedua baris. Setiap baris salinan dari (x + 3).', 'Fill both rows. Each row is a copy of (x + 3).'), done: frameValidC }],
      insight: 'everyPart',
      jadi: '2(x + 3) = 2x + 6',
      success: L('Setiap baris salinan dari (x + 3). Kalikan setiap bagian: 2x + 6.', 'Each row is a copy of (x + 3). Multiply every part: 2x + 6.'),
    }),
    mulE('s2.l5.t1', 'try', '3', 'x-1'),
    mulE('s2.l5.t2', 'try', '-2', 'x+1', { ghosts: 'size', text: L('Pengali merah membalik baris-barisnya.', 'A red counter flips the rows.') }),
    factorE('s2.l5.m1', 'master', '3x+3', '3', 'x+1', { text: L('Susun 3x + 3 menjadi baris-baris sama. Berapa baris, berisi apa?', 'Arrange 3x + 3 into equal rows. How many rows, of what?') }),
    pz('s2.l5.m2', 'master', 'factor', {
      goal: '4x + 8',
      text: L('Susun 4x + 8 menjadi baris-baris yang sama. Buat sebanyak mungkin baris.', 'Arrange 4x + 8 into identical rows. Make as many rows as you can.'),
      ws: frameFactor(fromP('4x+8')),
      tray: TR.none,
      tools: [],
      ghosts: 'none',
      readout: 'L1',
      validators: [{ type: 'frameValid' }, { type: 'usesAll', p: '4x+8' }],
      success: L('Bisakah dibuat lebih banyak baris? 4 baris berisi (x + 2) adalah yang paling banyak.', 'Can you make more rows? 4 rows of (x + 2) is the most.'),
    }),
    factorE('s2.l5.b1', 'bonus', '6x+12', '6', 'x+2', { text: L('Susun 6x + 12 menjadi 6 baris sama.', 'Arrange 6x + 12 into 6 equal rows.') }),
  ],
};

const l26: Lesson = {
  id: 's2.l6',
  num: '2.6',
  title: L('Membangun persegi panjang', 'Building rectangles'),
  desc: L('(x + 1)(x + 2) adalah luas persegi panjang.', '(x + 1)(x + 2) is a rectangle’s area.'),
  puzzles: [
    mulE('s2.l6.d1', 'discover', 'x+1', 'x+2', {
      tools: ['lens'],
      steps: [
        { text: L('Isi setiap sel: setiap bagian bertemu setiap bagian.', 'Fill every cell: every part meets every part.'), done: frameValidC },
      ],
      insight: 'partMeetsPart',
      jadi: '(x + 1)(x + 2) = x^2 + 3x + 2',
      success: L('Dengan x = 10 ini menjadi 11 × 12 = 100 + 30 + 2 = 132. Gambar yang sama! Aljabar adalah aritmetika yang belum selesai.', 'At x = 10 this is 11 × 12 = 100 + 30 + 2 = 132. Same picture! Algebra is arithmetic you haven’t finished yet.'),
    }),
    mulE('s2.l6.t1', 'try', 'x', 'x+2'),
    mulE('s2.l6.t2', 'try', 'x+2', 'x+3'),
    mulE('s2.l6.m1', 'master', 'x-1', 'x+4', { ghosts: 'size' }),
    mulE('s2.l6.m2', 'master', 'x-2', 'x-3', { ghosts: 'size', readout: 'L2' }),
    mulE('s2.l6.b1', 'bonus', 'x+3', 'x-3', {
      ghosts: 'size',
      readout: 'L2',
      success: L('3 ubin biru dan 3 merah saling meniadakan: x² − 9. Bagian tengahnya hilang!', '3 blue and 3 red strips pair off: x² − 9. The middle vanished!'),
    }),
  ],
};

const l27: Lesson = {
  id: 's2.l7',
  num: '2.7',
  title: L('Mencari sisi yang hilang', 'Finding a missing side'),
  desc: L('Luas + satu sisi → sisi lainnya.', 'Area + one side → the other side.'),
  puzzles: [
    divE('s2.l7.d1', 'discover', 'x^2+3x+2', 'x+1', 'x+2', {
      steps: [
        { text: L('Letakkan x² di samping baris x pada sisi kiri.', 'Put x² beside the x row of the left edge.'), done: (ws) => ws.t === 'frame' && Object.values(ws.b.cells).some((c) => c.kind === 'x2') },
        { text: L('Pakai semua ubin lainnya sampai persegi panjangnya penuh. Sisi atasnya akan muncul sendiri.', 'Use all the other tiles until the rectangle is full. The top edge will appear by itself.'), done: rectDone },
      ],
      success: L('Sisi atasnya x + 2, jadi (x² + 3x + 2) : (x + 1) = x + 2. Periksa: (x + 1)(x + 2) = x² + 3x + 2 ✓', 'The top edge is x + 2, so (x² + 3x + 2) ÷ (x + 1) = x + 2. Check: (x + 1)(x + 2) = x² + 3x + 2 ✓'),
    }),
    divE('s2.l7.t1', 'try', 'x^2+5x+6', 'x+2', 'x+3'),
    divE('s2.l7.m1', 'master', 'x^2+3x-4', 'x-1', 'x+4'),
    divE('s2.l7.m2', 'master', '2x+6', '2', 'x+3'),
    divE('s2.l7.b1', 'bonus', 'x^2-9', 'x-3', 'x+3'),
  ],
};

const l28: Lesson = {
  id: 's2.l8',
  num: '2.8',
  title: L('Mencari kedua sisi', 'Finding both sides'),
  desc: L('Memfaktorkan = mencari sisi-sisinya.', 'Factoring = finding the sides.'),
  puzzles: [
    factorE('s2.l8.d1', 'discover', 'x^2+6x+8', 'x+2', 'x+4', {
      steps: [
        { text: L('Letakkan x² di sudut.', 'Put x² in the corner.'), done: (ws) => ws.t === 'frame' && Object.values(ws.b.cells).some((c) => c.kind === 'x2') },
        { text: L('Taruh ubin x di kanan dan di bawah x².', 'Put strips to the right of x² and below it.'), done: (ws) => ws.t === 'frame' && ws.b.rows.length > 1 && ws.b.cols.length > 1 },
        {
          text: L('Isi sudutnya dengan 8 satuan. Ada celah atau sisa? Pindahkan ubin x dari kanan ke bawah, atau sebaliknya, sampai pas.', 'Fill the corner with the 8 units. A gap or a leftover? Move strips from the right to below, or back, until it fits.'),
          done: rectDone,
        },
      ],
      hints: [
        L('Sudutnya punya (ubin x di kanan) × (ubin x di bawah) tempat. Kamu punya 8 satuan.', 'The corner has (strips on the right) × (strips below) spaces. You have 8 units.'),
        L('3 dan 3 memberi 3 × 3 = 9 tempat, satu terlalu banyak. Coba 4 di kanan dan 2 di bawah.', '3 and 3 give 3 × 3 = 9 spaces, one too many. Try 4 on the right and 2 below.'),
        L('4 × 2 = 8: pas. Sisi-sisinya x + 2 dan x + 4.', '4 × 2 = 8: it fits. The sides are x + 2 and x + 4.'),
      ],
      insight: 'factorSides',
      success: L('Sisi-sisinya muncul: x + 2 dan x + 4. Jadi x² + 6x + 8 = (x + 2)(x + 4). Memfaktorkan berarti mencari sisi-sisi persegi panjang.', 'The sides appeared: x + 2 and x + 4. So x² + 6x + 8 = (x + 2)(x + 4). Factoring means finding a rectangle’s sides.'),
    }),
    factorE('s2.l8.t1', 'try', 'x^2+5x+4', 'x+1', 'x+4'),
    factorE('s2.l8.t2', 'try', 'x^2+3x', 'x', 'x+3'),
    factorE('s2.l8.m1', 'master', 'x^2+2x-8', 'x-2', 'x+4'),
    factorE('s2.l8.m2', 'master', 'x^2-5x+6', 'x-2', 'x-3'),
    factorE('s2.l8.m3', 'master', 'x^2-4', 'x+2', 'x-2', { readout: 'L2' }),
    factorE('s2.l8.b1', 'bonus', 'x^2+x+1', null, null, {
      success: L('Beberapa luas tidak bisa menjadi persegi panjang dengan sisi bilangan bulat.', 'Some areas can’t make a rectangle with whole-number sides.'),
    }),
  ],
};

const ch = (p: Puzzle): Puzzle => ({ ...p, phase: 'challenge' });
const chA = [
  ch(simp('s2.c1', 'master', '4x - 3 - 6x + 5', '4x -3 -6x 5', '-2x+2', { readout: 'L2' })),
  ch(addSub('s2.c2', 'master', '(x^2 - 2x + 1) - (2x^2 + x - 3)', 'x^2-2x+1', '2x^2+x-3', '-x^2-3x+4', { readout: 'L2' })),
  ch(mulE('s2.c3', 'master', '3', 'x-2', { readout: 'L2', ghosts: 'size' })),
  ch(simp('s2.c4', 'master', 'x + 4 - 3x - 1', 'x 4 -3x -1', '-2x+3', { readout: 'L2' })),
];
const chB = [
  ch(mulE('s2.c5', 'master', 'x+4', 'x-2', { readout: 'L2', ghosts: 'none' })),
  ch(divE('s2.c6', 'master', 'x^2+7x+12', 'x+3', 'x+4', { readout: 'L2', ghosts: 'none' })),
  ch(factorE('s2.c7', 'master', 'x^2+x-6', 'x+3', 'x-2', { readout: 'L2' })),
  ch(
    mulE('s2.c8', 'master', 'x+2', 'x+3', {
      type: 'fixit',
      text: L('Rina bilang (x + 2)(x + 3) = x² + 6. Bangun dan periksa.', 'Rina says (x + 2)(x + 3) = x² + 6. Build it and check.'),
      readout: 'L1',
      ghosts: 'size',
      choice: { q: L('Apakah Rina benar?', 'Is Rina right?'), options: [{ id: 'yes', label: L('Ya', 'Yes') }, { id: 'no', label: L('Tidak', 'No') }] },
      validators: [{ type: 'frameValid' }, { type: 'choice', c: 'no' }],
    }),
  ),
];

export const unit2a: Unit = {
  id: 's2a',
  title: L('Suku Banyak · Bagian A', 'Polynomials · Part A'),
  lessons: [l21, l22, l23, l24, l25],
  challenge: chA,
  testOutPool: [...chA, ch(buildE('s2.x1', 'master', '2x^2 - x + 4', { readout: 'L1' })), ch(mulE('s2.x2', 'master', '2', 'x+4', { readout: 'L2', ghosts: 'none' }))],
  requires: ['s1'],
};
export const unit2b: Unit = {
  id: 's2b',
  title: L('Suku Banyak · Bagian B', 'Polynomials · Part B'),
  lessons: [l26, l27, l28],
  challenge: chB,
  testOutPool: [...chB, ch(factorE('s2.x3', 'master', 'x^2+4x+3', 'x+1', 'x+3', { readout: 'L1' })), ch(mulE('s2.x4', 'master', 'x-1', 'x-4', { readout: 'L2', ghosts: 'none' }))],
  requires: ['s2a'],
};
export const _T = T;
