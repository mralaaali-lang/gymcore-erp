import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';
import './i18n';

// Unregister stale service workers, then register fresh
if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    const registrations = await navigator.serviceWorker.getRegistrations();
    await Promise.all(registrations.map((reg) => reg.unregister()));
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Material Symbols comes from the Google Fonts CDN (index.html). When that
// request fails — offline, blocked network, an extension — the browser paints
// each icon's NAME as text, so a button reads "EN language" and a stat card
// reads "آخر نسخةhistory". We cannot re-draw the glyphs, but we can stop the
// name leaking into the label: mark the document and let CSS hide those spans.
// The shell's own icons are Phosphor SVGs and are unaffected either way.
//
// `document.fonts.check()` is not usable here: with no @font-face rule at all
// (stylesheet blocked) it answers "available" by falling back to a system font.
// The face list is the honest source — no face, or every face in error, means
// the glyphs will never arrive.
if (typeof document !== 'undefined' && document.fonts) {
  const sync = () => {
    const faces = Array.from(document.fonts).filter(
      (face) => face.family.replace(/["']/g, '') === 'Material Symbols Outlined'
    );
    const loaded = faces.some((face) => face.status === 'loaded');
    const dead = faces.length === 0 || faces.every((face) => face.status === 'error');
    document.documentElement.classList.toggle('no-icon-font', !loaded && dead);
  };
  document.fonts.ready.then(sync).catch(() => {});
  // A stylesheet that lands after `fonts.ready` (slow network) clears the flag.
  window.addEventListener('load', sync);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
