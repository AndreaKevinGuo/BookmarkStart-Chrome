// Synchronous pre-paint theme & background initializer to eliminate any white flash on new tab open
(() => {
  try {
    const html = document.documentElement;
    const isSystemDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const raw = localStorage.getItem('safariStartPageFastPaint');

    if (raw) {
      const snap = JSON.parse(raw);
      if (snap.theme === 'dark' || snap.theme === 'light') {
        html.setAttribute('data-theme', snap.theme);
      } else {
        html.setAttribute('data-theme', isSystemDark ? 'dark' : 'light');
      }
      if (snap.bgType === 'wallpaper' || snap.bgType === 'solid') {
        html.setAttribute('data-bg', snap.bgType);
      }
      if (snap.bgColor) {
        html.style.setProperty('--init-bg', snap.bgColor);
      }
      return;
    }

    html.setAttribute('data-theme', isSystemDark ? 'dark' : 'light');
    html.style.setProperty('--init-bg', isSystemDark ? '#1E1E1E' : '#F5F5F7');
  } catch {
    // fallback handled by CSS @media (prefers-color-scheme: dark)
  }
})();
