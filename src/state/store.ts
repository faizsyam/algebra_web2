import { create } from 'zustand';
import type { InsightId, UnitId } from '../content/types';

export type Locale = 'id' | 'en';
export interface Settings {
  motion: 'system' | 'full' | 'reduced';
  tileSize: 'normal' | 'large';
  highContrast: boolean;
  sound: boolean;
}
export interface Attempt {
  solved: boolean;
  checks: number;
  maxHint: 0 | 1 | 2 | 3;
  peeks: number;
  ms: number;
}
export interface LessonProg {
  complete: boolean;
  mastered: boolean;
  bonus: boolean;
  lastPuzzle: number;
}
export interface UnitProg {
  challengePassed: boolean;
  testedOut: boolean;
}

export interface SaveV1 {
  version: 1;
  locale: Locale | null;
  settings: Settings;
  placement?: 'beginning' | 'integers-known' | 'algebra-known';
  basicsSeen?: boolean;
  units: Partial<Record<UnitId, UnitProg>>;
  lessons: Record<string, LessonProg>;
  attempts: Record<string, Attempt>;
  insights: InsightId[];
  resume?: { lessonId: string; puzzleIndex: number };
}

const KEY = 'ubin.save';

function defaults(): SaveV1 {
  return {
    version: 1,
    locale: null,
    settings: { motion: 'system', tileSize: 'normal', highContrast: false, sound: true },
    units: {},
    lessons: {},
    attempts: {},
    insights: [],
  };
}

function migrate(raw: unknown): SaveV1 {
  const d = defaults();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Partial<SaveV1>;
  if (r.version !== 1) return d;
  return { ...d, ...r, settings: { ...d.settings, ...(r.settings ?? {}) } };
}

function load(): SaveV1 {
  try {
    return migrate(JSON.parse(localStorage.getItem(KEY) ?? 'null'));
  } catch {
    return defaults();
  }
}

interface Store extends SaveV1 {
  setLocale(l: Locale): void;
  setSettings(s: Partial<Settings>): void;
  setPlacement(p: SaveV1['placement']): void;
  setBasicsSeen(): void;
  recordAttempt(id: string, a: Attempt): void;
  setLesson(id: string, p: Partial<LessonProg>): void;
  setUnit(id: UnitId, p: Partial<UnitProg>): void;
  addInsight(i: InsightId): void;
  setResume(r: SaveV1['resume']): void;
  resetAll(): void;
  importSave(s: string): boolean;
  exportSave(): string;
}

export const useStore = create<Store>((set, get) => ({
  ...load(),
  setLocale: (locale) => set({ locale }),
  setSettings: (s) => set({ settings: { ...get().settings, ...s } }),
  setPlacement: (placement) => set({ placement }),
  setBasicsSeen: () => set({ basicsSeen: true }),
  recordAttempt: (id, a) => set({ attempts: { ...get().attempts, [id]: a } }),
  setLesson: (id, p) => {
    const cur = get().lessons[id] ?? { complete: false, mastered: false, bonus: false, lastPuzzle: 0 };
    // marks never go backwards
    const next = {
      ...cur,
      ...p,
      complete: cur.complete || !!p.complete,
      mastered: cur.mastered || !!p.mastered,
      bonus: cur.bonus || !!p.bonus,
    };
    set({ lessons: { ...get().lessons, [id]: next } });
  },
  setUnit: (id, p) => {
    const cur = get().units[id] ?? { challengePassed: false, testedOut: false };
    set({ units: { ...get().units, [id]: { challengePassed: cur.challengePassed || !!p.challengePassed, testedOut: cur.testedOut || !!p.testedOut } } });
  },
  addInsight: (i) => {
    if (!get().insights.includes(i)) set({ insights: [...get().insights, i] });
  },
  setResume: (resume) => set({ resume }),
  // optional fields (resume, placement, basicsSeen) are not in defaults(), so clear them explicitly or they survive the merge
  resetAll: () => set({ ...defaults(), resume: undefined, placement: undefined, basicsSeen: undefined, locale: get().locale, settings: get().settings }),
  exportSave: () => btoa(unescape(encodeURIComponent(JSON.stringify(snapshot(get()))))),
  importSave: (s) => {
    try {
      const data = migrate(JSON.parse(decodeURIComponent(escape(atob(s.trim())))));
      set({ resume: undefined, placement: undefined, basicsSeen: undefined, ...data });
      return true;
    } catch {
      return false;
    }
  },
}));

function snapshot(s: Store): SaveV1 {
  const { version, locale, settings, placement, basicsSeen, units, lessons, attempts, insights, resume } = s;
  return { version, locale, settings, placement, basicsSeen, units, lessons, attempts, insights, resume };
}

let timer: number | undefined;
const write = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(snapshot(useStore.getState())));
  } catch {
    /* storage full or blocked */
  }
};
useStore.subscribe(() => {
  window.clearTimeout(timer);
  timer = window.setTimeout(write, 500);
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') write();
});
