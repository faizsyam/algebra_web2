import { useCallback } from 'react';
import { Key, en, id } from './content/locales';
import type { L10n } from './content/types';
import type { Note } from './engine/commands';
import { useStore } from './state/store';

export function detectLocale(): 'id' | 'en' {
  return navigator.language?.toLowerCase().startsWith('id') ? 'id' : 'en';
}

export function useLocale() {
  return useStore((s) => s.locale) ?? detectLocale();
}

export function format(s: string, params?: Record<string, string | number>) {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (_, k) => String(params[k] ?? ''));
}

export function useT() {
  const loc = useLocale();
  const t = useCallback(
    (key: Key | string, params?: Record<string, string | number>) => {
      const dict = (loc === 'id' ? id : en) as Record<string, string>;
      return format(dict[key] ?? (en as Record<string, string>)[key] ?? key, params);
    },
    [loc],
  );
  const tr = useCallback((l?: L10n) => (l ? l[loc] : ''), [loc]);
  const note = useCallback(
    (n: Note) => {
      const dict = (loc === 'id' ? id : en) as Record<string, string>;
      return format(dict[n.key] ?? n.key, { n: n.n ?? 1, p: n.p ?? String(n.n ?? '') });
    },
    [loc],
  );
  return { t, tr, note, loc };
}
