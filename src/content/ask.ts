import { L, type L10n, type Puzzle } from './types';

/**
 * The explicit question a puzzle asks before it can be checked: what to type, or which answer button to press.
 * Derived from what the puzzle actually validates, so the task panel never shows a keypad without a question.
 * A puzzle can override it with `ask`, or set `ask: null` when its text already is the question.
 */
export function askFor(pz: Puzzle): L10n | null {
  if (pz.ask !== undefined) return pz.ask;
  const a = pz.answer;
  if (a) {
    if (pz.type === 'read') return null; // the text is the question ("Which number does the model show?")
    if (a.roots) {
      const none = pz.tools.includes('noReal');
      return none
        ? L('Ketik semua penyelesaian x (mis. x = … atau x = …). Kalau tidak ada, tekan Tidak ada solusi real.', 'Type every solution for x (e.g. x = … or x = …). If there is none, press No real solution.')
        : L('Ketik semua penyelesaian x, mis. x = … atau x = …', 'Type every solution for x, e.g. x = … or x = …');
    }
    switch (a.form) {
      case 'solved':
        return L('Ketik penyelesaiannya dalam bentuk x = …', 'Type the solution as x = …');
      case 'factored':
        return pz.type === 'square'
          ? L('Tulis bentuk itu sebagai kuadrat: (x + …)² atau (x − …)²', 'Write it as a square: (x + …)² or (x − …)²')
          : L('Tulis sebagai perkalian kedua sisinya: (…)(…)', 'Write it as the product of the two sides: (…)(…)');
      case 'expanded':
        return pz.type === 'square'
          ? L('Ketik hasilnya tanpa tanda kurung: x² + … + …', 'Type the result without brackets: x² + … + …')
          : L('Ketik hasil kalinya tanpa tanda kurung.', 'Type the product without brackets.');
      case 'number':
        if (pz.type === 'frameMultiply') return L('Ketik hasil kalinya.', 'Type the product.');
        if (pz.type === 'frameDivide') return L('Ketik hasil baginya: panjang sisi atas.', 'Type the quotient: the length of the top edge.');
        if (pz.type === 'build') return L('Ketik bilangan yang kamu bangun.', 'Type the number you built.');
        return L('Ketik hasilnya.', 'Type the result.');
      default:
        if (pz.type === 'build') return L('Ketik bentuk aljabar yang kamu bangun.', 'Type the expression you built.');
        if (pz.type === 'frameDivide') return L('Ketik hasil baginya: sisi atas.', 'Type the quotient: the top edge.');
        return L('Ketik hasil sederhananya.', 'Type the simplified result.');
    }
  }
  if (pz.choice) return null; // the choice question is shown with its options
  if (pz.tools.includes('noX') || pz.tools.includes('everyX'))
    return L('Kalau x hilang dari kedua sisi, pilih jawabannya: Tidak ada x atau Semua x bisa.', 'If x disappears from both sides, choose the answer: No x works or Every x works.');
  if (pz.tools.includes('noReal') && pz.validators.some((v) => v.type === 'roots'))
    return L('Selesaikan, atau tekan Tidak ada solusi real kalau persegi tidak bisa dibuat.', 'Solve it, or press No real solution if the square cannot be made.');
  if (pz.tools.includes('impossible')) return L('Kalau tidak bisa, tekan Tidak bisa.', "If it can't be done, press It can’t be done.");
  return null;
}
