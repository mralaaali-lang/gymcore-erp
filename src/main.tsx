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
  // Hiding the glyph is only half the job: most icons sit inside a coloured
  // shell (a 40px rounded circle, a pill), and an empty green circle reads as
  // a bug to the user. So walk up from each icon and hide the shells that hold
  // nothing else. Stop at anything interactive — an icon-only close button must
  // stay clickable even if its glyph is missing.
  const INTERACTIVE = 'button, a, [role="button"], input, label, select, textarea';
  // A shell is small: a 24-56px circle or pill around one glyph. Anything
  // bigger is a layout container, and hiding it would take the page with it —
  // that is exactly the bug this guard exists to avoid.
  const MAX_SHELL_PX = 80;
  const paints = (el: Element) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return false;
    const box = el.getBoundingClientRect();
    return box.width > 0 || box.height > 0;
  };
  const hideEmptyShells = () => {
    // Start clean: a shell that filled in after the first pass must come back.
    document.querySelectorAll('.icon-shell-empty').forEach((el) => el.classList.remove('icon-shell-empty'));
    if (!document.documentElement.classList.contains('no-icon-font')) return;
    document.querySelectorAll('.material-symbols-outlined').forEach((icon) => {
      let child: Node = icon;
      let node = icon.parentElement;
      for (let depth = 0; node && depth < 3; depth += 1) {
        if (node.matches(INTERACTIVE)) break;
        const box = node.getBoundingClientRect();
        if (box.width > MAX_SHELL_PX || box.height > MAX_SHELL_PX) break;
        if (node.querySelector('input, textarea, select, button, a, img, svg, form')) break;
        const hasOther = Array.from(node.childNodes).some((n) => {
          if (n === child) return false;
          if (n.nodeType === Node.TEXT_NODE) return (n.textContent || '').trim().length > 0;
          if (n.nodeType !== Node.ELEMENT_NODE) return false;
          return paints(n as Element);
        });
        if (hasOther) break;
        // Only hide something that actually paints: a transparent wrapper
        // around the icon is already invisible, so keep walking up.
        const cs = getComputedStyle(node);
        const paintsChrome =
          cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ||
          cs.backgroundImage !== 'none' ||
          parseFloat(cs.borderTopWidth || '0') > 0 ||
          parseFloat(cs.borderRadius || '0') > 0;
        if (paintsChrome) node.classList.add('icon-shell-empty');
        child = node;
        node = node.parentElement;
      }
    });
  };

  const sync = () => {
    if (!document.body) return;
    probe();
    hideEmptyShells();
  };
  document.fonts?.ready.then(sync).catch(() => {});
  document.fonts?.addEventListener('loadingdone', sync);
  // Late stylesheets and slow CDN responses clear (or set) the flag here too.
  window.addEventListener('load', sync);
  setTimeout(sync, 1500);
  setTimeout(sync, 4000);

  // React re-renders a screen after the first pass; re-run cheaply (debounced)
  // so a page that mounted late never shows a shell whose glyph is missing.
  let queued = 0;
  const observer = new MutationObserver(() => {
    window.clearTimeout(queued);
    queued = window.setTimeout(() => {
      if (document.documentElement.classList.contains('no-icon-font')) hideEmptyShells();
    }, 250);
  });
  window.addEventListener('load', () => {
    observer.observe(document.body, { childList: true, subtree: true });
  });
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
