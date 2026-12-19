// ═══════════════════════════════════════════════
//  MASKAN E SAIFEE — CONTENT PROTECTION
//  Deters casual screenshots / image downloads
// ═══════════════════════════════════════════════

(function () {
  'use strict';

  // 1. Disable right-click (context menu)
  document.addEventListener('contextmenu', function (e) {
    e.preventDefault();
    return false;
  }, false);

  // 2. Disable common save / print / view-source shortcuts
  document.addEventListener('keydown', function (e) {
    const k = e.key.toLowerCase();

    // Ctrl/Cmd + S — Save page
    if ((e.ctrlKey || e.metaKey) && k === 's') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + P — Print
    if ((e.ctrlKey || e.metaKey) && k === 'p') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + U — View source
    if ((e.ctrlKey || e.metaKey) && k === 'u') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + Shift + I — DevTools
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'i') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + Shift + S — Save as (Firefox/Chrome)
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 's') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + Shift + J — DevTools console
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'j') {
      e.preventDefault();
      return false;
    }
    // Ctrl/Cmd + Shift + C — Inspect element
    if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'c') {
      e.preventDefault();
      return false;
    }
    // F12 — DevTools
    if (k === 'f12') {
      e.preventDefault();
      return false;
    }
    // Print Screen — copy screen to clipboard
    if (e.key === 'PrintScreen') {
      e.preventDefault();
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText('');
        }
      } catch (_) {}
      return false;
    }
  }, false);

  // 3. Disable drag-and-drop on images
  document.addEventListener('dragstart', function (e) {
    const target = e.target;
    if (target && (target.tagName === 'IMG' || (target.closest && target.closest('img')))) {
      e.preventDefault();
      return false;
    }
  }, false);

  // 4. Disable text selection across the page (admin-controlled)
  // We add a class to <body> — see globals.css for selection rules
  const style = document.createElement('style');
  style.textContent = `
    /* Block selection on photos & student cards */
    img { -webkit-user-drag: none; user-select: none; -webkit-user-select: none; -moz-user-select: none; pointer-events: auto; }
    .no-select { user-select: none !important; -webkit-user-select: none !important; -moz-user-select: none !important; -ms-user-select: none !important; }
  `;
  document.head.appendChild(style);

  // 5. Detect developer tools (best-effort — not foolproof)
  // Optional: notify silently by logging — no user-facing alert
  // (We intentionally don't show any popup — silent deterrence is stronger)

  // 6. Block long-press on mobile (often triggers "Save Image")
  document.addEventListener('touchstart', function (e) {
    const target = e.target;
    if (target && (target.tagName === 'IMG' || (target.closest && target.closest('img')))) {
      // Long-press timer reset trick
      target.dataset.touchStart = Date.now().toString();
    }
  }, { passive: true });

  document.addEventListener('touchend', function (e) {
    const target = e.target;
    if (target && (target.tagName === 'IMG' || (target.closest && target.closest('img')))) {
      const start = parseInt(target.dataset.touchStart || '0', 10);
      if (start && Date.now() - start > 500) {
        // Long press detected — prevent context menu
        e.preventDefault();
      }
    }
  }, false);
})();