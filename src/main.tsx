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
// Neither `document.fonts.check()` nor the face status list is reliable here: a
// blocked stylesheet reports "available" (system fallback), and a face whose
// request is still pending — the common case on a slow or blocked CDN — reports
// `unloaded`, not `error`, so a status check never fires the flag.
//
// So measure the glyph instead. With the icon font, the ligature "buildings"
// collapses to ONE glyph ≈24px wide; without it, the same markup is nine
// letters ≈110px wide. Width is the honest signal, whatever the network did.
if (typeof document !== 'undefined') {
  const probe = () => {
    const el = document.createElement('span');
    el.setAttribute('aria-hidden', 'true');
    el.style.cssText =
      'position:fixed;left:-9999px;top:0;visibility:hidden;white-space:nowrap;' +
      'font-size:24px;line-height:1;font-family:"Material Symbols Outlined"';
    el.textContent = 'buildings';
    document.body.appendChild(el);
    const width = el.getBoundingClientRect().width;
    el.remove();
    // A loaded font is one square glyph; anything wider means letters painted.
    document.documentElement.classList.toggle('no-icon-font', width > 40);
  };
  const sync = () => {
    if (document.body) probe();
  };
  document.fonts?.ready.then(sync).catch(() => {});
  document.fonts?.addEventListener('loadingdone', sync);
  // Late stylesheets and slow CDN responses clear (or set) the flag here too.
  window.addEventListener('load', sync);
  setTimeout(sync, 1500);
  setTimeout(sync, 4000);
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
