import { unit1 } from './stage1';
import { unit2a, unit2b } from './stage2';
import { unit3 } from './stage3';
import { unit4 } from './stage4';
import { InsightId, L, L10n, Lesson, Puzzle, Stage, Unit, UnitId } from './types';
import type { SaveV1 } from '../state/store';

export const STAGES: Stage[] = [
  { n: 1, id: 's1', title: L('Bilangan Bulat', 'Integers'), question: L('Apa yang terjadi saat bilangan bertanda digabung, diambil, dikali, dan dibagi?', 'What happens when signed numbers are combined, taken away, multiplied and shared?'), units: [unit1], art: 'pair' },
  { n: 2, id: 's2', title: L('Suku Banyak', 'Polynomials'), question: L('Apa itu x dan x², dan bagaimana bentuk aljabar digabung dan dikali?', 'What are x and x², and how do expressions combine and multiply?'), units: [unit2a, unit2b], art: 'poly' },
  { n: 3, id: 's3', title: L('Persamaan Linear', 'Linear Equations'), question: L('Bagaimana mencari yang tak diketahui sambil menjaga kedua sisi tetap sama?', 'How do you find an unknown while keeping both sides equal?'), units: [unit3], art: 'eq' },
  { n: 4, id: 's4', title: L('Kuadrat Sempurna', 'Perfect Squares'), question: L('Apa yang membuat persegi, dan bagaimana membangunnya menyelesaikan persamaan?', 'What makes a square, and how does building one solve equations?'), units: [unit4], art: 'square' },
];

export const UNITS: Record<UnitId, Unit> = { s1: unit1, s2a: unit2a, s2b: unit2b, s3: unit3, s4: unit4 };
export const ALL_LESSONS: Lesson[] = Object.values(UNITS).flatMap((u) => u.lessons);

export function findLesson(id: string): { lesson: Lesson; unit: Unit } | null {
  for (const u of Object.values(UNITS)) {
    const l = u.lessons.find((x) => x.id === id);
    if (l) return { lesson: l, unit: u };
  }
  return null;
}
export function stageOfUnit(u: UnitId): Stage {
  return STAGES.find((s) => s.units.some((x) => x.id === u))!;
}

export const INSIGHTS: { id: InsightId; lesson: string; title: L10n; text: L10n; tex: string }[] = [
  { id: 'opposite', lesson: 's1.l2', title: L('Setiap bilangan punya lawan', 'Every number has an opposite'), text: L('Balik ubin untuk mendapat lawannya.', 'Flip a tile to get its opposite.'), tex: '-(-a) = a' },
  { id: 'zeroPair', lesson: 's1.l3', title: L('Pasangan nol', 'Zero pair'), text: L('Ubin dan lawannya bernilai nol.', 'A tile and its opposite make zero.'), tex: 'a + (-a) = 0' },
  { id: 'subtractAdd', lesson: 's1.l5', title: L('Mengurangi = menambah lawannya', 'Subtracting = adding the opposite'), text: L('Mengambil b sama dengan menambah −b.', 'Taking away b is the same as adding −b.'), tex: 'a - b = a + (-b)' },
  { id: 'signs', lesson: 's1.l6', title: L('Tanda sama → positif', 'Same signs → positive'), text: L('Tanda sama memberi positif, tanda beda memberi negatif.', 'Same signs give a positive, different signs a negative.'), tex: '(-a)(-b) = ab' },
  { id: 'rectangle', lesson: 's1.l8', title: L('Mengali membangun persegi panjang', 'Multiplying builds a rectangle'), text: L('Dua faktor adalah sisi, hasil kali adalah luasnya.', 'The factors are the sides; the product is the area.'), tex: '11 \\times 12 = 132' },
  { id: 'xLength', lesson: 's2.l1', title: L('x adalah panjang yang tidak diketahui', 'x is a length you don’t know'), text: L('Ubin x tidak pas dengan satuan mana pun.', 'The x-strip doesn’t match any number of units.'), tex: 'x' },
  { id: 'likeTiles', lesson: 's2.l2', title: L('Hanya ubin sejenis yang bergabung', 'Only like tiles combine'), text: L('Bentuk yang sama saja yang bisa digabung atau saling meniadakan.', 'Only the same shape can combine or cancel.'), tex: '3 + 2x \\neq 5x' },
  { id: 'xSquared', lesson: 's2.l3', title: L('x² adalah x kali x', 'x² is x by x'), text: L('Persegi besar dengan sisi x.', 'A big square with side x.'), tex: 'x \\cdot x = x^2' },
  { id: 'everyPart', lesson: 's2.l5', title: L('Kalikan setiap bagian', 'Multiply every part'), text: L('Setiap baris salinan dari seluruh bentuk.', 'Every row is a copy of the whole expression.'), tex: '2(x + 3) = 2x + 6' },
  { id: 'partMeetsPart', lesson: 's2.l6', title: L('Setiap bagian bertemu setiap bagian', 'Every part meets every part'), text: L('Di dalam persegi panjang, setiap bagian sisi bertemu setiap bagian sisi lainnya.', 'Inside the rectangle, every part of one side meets every part of the other.'), tex: '(x+1)(x+2) = x^2 + 3x + 2' },
  { id: 'factorSides', lesson: 's2.l8', title: L('Memfaktorkan = mencari sisi', 'Factoring = finding the sides'), text: L('Diberi luasnya, cari sisi-sisinya.', 'Given the area, find the sides.'), tex: 'x^2 + 6x + 8 = (x+2)(x+4)' },
  { id: 'keepEqual', lesson: 's3.l1', title: L('Jaga tetap sama', 'Keep it equal'), text: L('Apa pun yang dilakukan di satu sisi, lakukan di sisi lain.', 'Whatever you do to one side, do to the other.'), tex: 'a = b \\Rightarrow a + c = b + c' },
  { id: 'addOpposite', lesson: 's3.l2', title: L('Tambah lawannya ke kedua sisi', 'Add the opposite to both sides'), text: L('Inilah arti "pindah ruas, ganti tanda".', 'This is what "move it across, change the sign" means.'), tex: 'x - 6 + 6 = 2 + 6' },
  { id: 'shareEvery', lesson: 's3.l3', title: L('Bagi setiap bagian', 'Share every part'), text: L('Setiap ubin di kedua sisi dibagi rata.', 'Every tile on both sides is shared equally.'), tex: '2x = 6 \\Rightarrow x = 3' },
  { id: 'strangeEq', lesson: 's3.l7', title: L('Ada persamaan yang tak pernah atau selalu benar', 'Some equations are never or always true'), text: L('1 = 3: tidak ada x. 0 = 0: semua x.', '1 = 3: no x. 0 = 0: every x.'), tex: '0 = 0' },
  { id: 'middleHalf', lesson: 's4.l1', title: L('Bagian tengah dibagi dua', 'The middle is split in half'), text: L('Setengah ubin x di setiap sisi persegi.', 'Half the strips go on each side of the square.'), tex: '(x+a)^2 = x^2 + 2ax + a^2' },
  { id: 'completeSquare', lesson: 's4.l3', title: L('Lengkapi kuadratnya', 'Complete the square'), text: L('Sudut = (setengah banyak ubin x)².', 'Corner = (half the strips)².'), tex: 'x^2 + bx + (\\tfrac{b}{2})^2 = (x + \\tfrac{b}{2})^2' },
  { id: 'noNegSquare', lesson: 's4.l6', title: L('Persegi tidak pernah negatif', 'No square is negative'), text: L('Bilangan apa pun dikali dirinya sendiri tidak pernah negatif: (−3) × (−3) = +9.', 'Any number times itself is never negative: (−3) × (−3) = +9.'), tex: '(x + h)^2 \\geq 0' },
];

// ---------- progress helpers (§8.6, §4.3) ----------

export type UnitStatus = 'new' | 'partial' | 'complete' | 'testedOut';
export type LessonState = 'done' | 'partial' | 'new';
type Prog = Pick<SaveV1, 'units' | 'lessons' | 'attempts' | 'resume'>;

export function requiredLessons(u: Unit) {
  return u.lessons.filter((l) => !l.optional);
}

/** Nothing is locked. Status only describes progress. */
export function lessonState(l: Lesson, save: Prog): LessonState {
  if (save.lessons[l.id]?.complete) return 'done';
  if (save.resume?.lessonId === l.id) return 'partial';
  if (Object.keys(save.attempts).some((k) => k.startsWith(l.id + '.'))) return 'partial';
  return 'new';
}

export function unitStatus(id: UnitId, save: Prog): UnitStatus {
  const u = UNITS[id];
  const p = save.units[id];
  if (p?.testedOut) return 'testedOut';
  const req = requiredLessons(u);
  const done = req.filter((l) => save.lessons[l.id]?.complete).length;
  if (done === req.length && p?.challengePassed) return 'complete';
  const started = p?.challengePassed || u.lessons.some((l) => lessonState(l, save) !== 'new') || Object.keys(save.attempts).some((k) => k.startsWith(id + '.'));
  return started ? 'partial' : 'new';
}

/** Units recommended before this one that are not finished yet (advice only). */
export function pendingPrereqs(u: Unit, save: Prog): Unit[] {
  return u.requires.map((r) => UNITS[r]).filter((r) => {
    const s = unitStatus(r.id, save);
    return s !== 'complete' && s !== 'testedOut';
  });
}

/** The next thing to do: first incomplete required lesson, in the suggested order. */
export function nextLesson(save: Prog): Lesson | null {
  for (const id of ['s1', 's2a', 's3', 's2b', 's4'] as UnitId[]) {
    const u = UNITS[id];
    if (unitStatus(id, save) === 'testedOut') continue;
    const l = u.lessons.find((x) => !x.optional && !save.lessons[x.id]?.complete);
    if (l) return l;
  }
  return null;
}

export function pickTestOut(u: Unit): Puzzle[] {
  const pool = [...u.testOutPool];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 5).map((p) => ({ ...p, readout: p.readout === 'L0' || p.readout === 'L1' ? 'L2' : p.readout }));
}
