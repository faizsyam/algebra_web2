import { useLayoutEffect, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { useLocale } from './i18n';
import { useStore } from './state/store';
import { FreeMat } from './ui/screens/FreeMat';
import { Player } from './ui/screens/Player';
import { Home, Insights, SettingsScreen, StageScreen } from './ui/screens/Screens';
import { play, setSoundEnabled } from './ui/sound';

/** Controls whose own action already makes a sound (tiles, tools, Check) stay out of the generic tap. */
const QUIET = '.ws-host, .tray-strip, .stock, .rail, .check-btn, .answer-btns, [data-sfx="off"]';

/** Every page opens at the top, also on Back/Forward (the browser would otherwise restore the old offset). */
function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    window.scrollTo(0, 0);
    document.querySelectorAll('.play, .task-col').forEach((el) => el.scrollTo(0, 0));
  }, [pathname]);
  return null;
}

function Keyed({ mode }: { mode: 'lesson' | 'challenge' | 'testout' }) {
  const { id } = useParams();
  return <Player key={mode + id} mode={mode} />;
}

export function App() {
  const settings = useStore((s) => s.settings);
  const loc = useLocale();
  useEffect(() => {
    const el = document.documentElement;
    el.lang = loc;
    const reduce = settings.motion === 'reduced' || (settings.motion === 'system' && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    el.classList.toggle('reduce-motion', reduce);
    el.classList.toggle('high-contrast', settings.highContrast);
    el.classList.toggle('large-tiles', settings.tileSize === 'large');
    setSoundEnabled(settings.sound);
  }, [settings, loc]);
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const el = (e.target as Element | null)?.closest?.('button, a, [role="button"], input[type="checkbox"], summary');
      if (!el || el.closest(QUIET) || (el as HTMLButtonElement).disabled) return;
      play('tap');
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/welcome" element={<Navigate to="/" replace />} />
        <Route path="/stage/:id" element={<StageScreen />} />
        <Route path="/lesson/:id" element={<Keyed mode="lesson" />} />
        <Route path="/challenge/:id" element={<Keyed mode="challenge" />} />
        <Route path="/testout/:id" element={<Keyed mode="testout" />} />
        <Route path="/free" element={<FreeMat />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="/settings" element={<SettingsScreen />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
