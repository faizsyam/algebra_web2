import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/plus-jakarta-sans/500.css';
import '@fontsource/plus-jakarta-sans/600.css';
import '@fontsource/plus-jakarta-sans/700.css';
import 'katex/dist/katex.min.css';
import './styles.css';
import { App } from './App';

// tile labels use the KaTeX math italic for x; load it up front so tiles never flash a fallback x
void document.fonts?.load('italic 16px KaTeX_Math');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
