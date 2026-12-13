/* Live Clipboard focus mode (see clipfocus.css).
   Watches #clipboard-active-state: when a session opens it expands to full screen,
   when the session ends it goes back to its normal place. No other code is touched. */
(() => {
  'use strict';
  const el = document.getElementById('clipboard-active-state');
  const toggle = document.getElementById('theme-toggle');
  if (!el || !toggle) return;

  const reduce = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const EASE = 'cubic-bezier(.22,1,.36,1)';
  const root = document.documentElement, body = document.body;
  let active = false, slot = null, dx = 0, closing = false, bypass = false;

  const vv = window.visualViewport;
  function fitViewport() {
    // follow the visible area so the on-screen keyboard never hides the buttons
    const h = vv ? vv.height : window.innerHeight;
    const t = vv ? vv.offsetTop : 0;
    el.style.setProperty('--cb-h', h + 'px');
    el.style.setProperty('--cb-top', t + 'px');
  }
  function placeToggle() {
    // Where would the button sit with no translate? = its current box minus the translate it currently has.
    // (Reading it this way stays correct even while a glide is still running, e.g. when the keyboard opens.)
    const t = getComputedStyle(toggle).translate;
    const cur = (!t || t === 'none') ? 0 : (parseFloat(t) || 0);
    const natRight = toggle.getBoundingClientRect().right - cur;
    dx = Math.round(root.clientWidth - 16 - natRight);
    toggle.style.translate = dx + 'px 0';
  }
  function insetFrom(r) {
    const w = root.clientWidth, h = (vv ? vv.height : window.innerHeight);
    return `inset(${Math.max(0, r.top)}px ${Math.max(0, w - r.right)}px ${Math.max(0, h - r.bottom)}px ${Math.max(0, r.left)}px round 24px)`;
  }

  function enter() {
    if (active) return;
    active = true;
    const rect = el.getBoundingClientRect();
    el.getAnimations().forEach((a) => a.cancel());
    // keep the card's space in the page so nothing jumps behind the overlay
    slot = document.createElement('div');
    slot.style.cssText = `height:${rect.height}px;width:100%;pointer-events:none`;
    el.parentNode.insertBefore(slot, el);
    body.appendChild(el);
    el.classList.add('cb-full');
    body.classList.add('cb-focus');
    root.classList.add('cb-focus-lock');
    fitViewport();
    placeToggle();
    if (!reduce() && el.animate) {
      el.animate(
        [{ clipPath: insetFrom(rect), opacity: 0.4 }, { clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }],
        { duration: 480, easing: EASE }
      );
      Array.from(el.children).forEach((c, i) => c.animate(
        [{ opacity: 0, transform: 'translateY(14px)' }, { opacity: 1, transform: 'none' }],
        { duration: 380, delay: 140 + i * 50, easing: EASE, fill: 'backwards' }
      ));
    }
  }

  function leave() {
    if (!active) return;
    active = false; closing = false;
    el.classList.remove('cb-full');
    el.style.removeProperty('--cb-h');
    el.style.removeProperty('--cb-top');
    if (slot && slot.parentNode) { slot.parentNode.insertBefore(el, slot); slot.remove(); }
    slot = null;
    body.classList.remove('cb-focus');
    root.classList.remove('cb-focus-lock');
    toggle.style.translate = '0 0';
    dx = 0;
  }

  new MutationObserver(() => {
    const open = !el.classList.contains('hidden');
    if (open) enter(); else leave();
  }).observe(el, { attributes: true, attributeFilter: ['class'] });

  // Disconnect: shrink the pad back into its card first, then let the app do its normal reset
  document.addEventListener('click', (e) => {
    const btn = e.target.closest && e.target.closest('#clipboard-disconnect-btn');
    if (!btn || bypass || !active) return;
    if (reduce() || !el.animate || !slot) return;
    e.stopImmediatePropagation(); e.preventDefault();
    if (closing) return;
    closing = true;
    const r = slot.getBoundingClientRect();
    const anim = el.animate(
      [{ clipPath: 'inset(0px 0px 0px 0px round 0px)', opacity: 1 }, { clipPath: insetFrom(r), opacity: 0.5 }],
      { duration: 320, easing: 'cubic-bezier(.4,0,.2,1)', fill: 'forwards' }
    );
    const done = () => { bypass = true; try { btn.click(); } finally { bypass = false; } };
    anim.onfinish = done; anim.oncancel = done;
  }, true);

  // Keep the line being typed visible (above the keyboard, clear of the + button) on every edit, local or remote
  const pad = document.getElementById('shared-textpad');
  let caretRaf = 0;
  function keepCaretVisible() {
    if (!pad || !active) return;
    cancelAnimationFrame(caretRaf);
    caretRaf = requestAnimationFrame(() => {
      const sel = window.getSelection();
      if (!sel || !sel.rangeCount) return;
      const range = sel.getRangeAt(0);
      if (!pad.contains(range.endContainer)) return;
      let rect = range.getClientRects()[0];
      if (!rect || (!rect.width && !rect.height)) {
        const n = range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement;
        rect = n && n.getBoundingClientRect();
      }
      if (!rect) return;
      const pr = pad.getBoundingClientRect();
      const vvBottom = vv ? vv.offsetTop + vv.height : window.innerHeight;
      const bottom = Math.min(pr.bottom - 72, vvBottom - 12);   // 72px = room for the + button
      const top = pr.top + 16;
      if (rect.bottom > bottom) pad.scrollTop += rect.bottom - bottom + 8;
      else if (rect.top < top) pad.scrollTop -= top - rect.top + 8;
    });
  }
  if (pad) {
    ['input', 'keyup', 'click'].forEach((ev) => pad.addEventListener(ev, keepCaretVisible));
    new MutationObserver(() => { if (document.activeElement === pad) keepCaretVisible(); })
      .observe(pad, { childList: true, subtree: true, characterData: true });
  }

  function onResize() { if (!active) return; fitViewport(); placeToggle(); keepCaretVisible(); }
  if (vv) { vv.addEventListener('resize', onResize); vv.addEventListener('scroll', fitViewport); }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 200));
})();
