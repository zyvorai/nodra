// Copyright 2026 Zyvor AI Labs · https://zyvor.dev
// SPDX-License-Identifier: LicenseRef-Zyvor-Production-2.0

// Runs synchronously from <head> so the saved theme is applied before first paint.
(function () {
  try {
    var t = localStorage.getItem('nodra_theme');
    if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  } catch (e) { /* storage blocked: follow the system setting */ }
  // Reserve the demo banner's space before first paint so the page does not jump.
  try {
    if (/[?&]demo=1\b/.test(location.search) || sessionStorage.getItem('nodra_demo') === '1') {
      document.documentElement.classList.add('demo-pending');
    }
  } catch (e) { /* ignore */ }
})();
