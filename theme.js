'use strict';

(() => {
  const key = 'lottery.theme';
  const root = document.documentElement;
  const colors = { dark: '#15131c', light: '#f7f3e8' };
  const chromeColor = document.querySelector('meta[name="theme-color"]');

  function applyTheme(theme) {
    root.dataset.theme = theme;
    chromeColor.content = colors[theme];
  }

  let theme = 'dark';
  try {
    if (localStorage.getItem(key) === 'light') theme = 'light';
  } catch {
    // Il cambio di tema funziona anche se il browser blocca l’archivio locale.
  }
  applyTheme(theme);

  document.addEventListener('DOMContentLoaded', () => {
    const buttons = {
      dark: document.getElementById('theme-dark'),
      light: document.getElementById('theme-light')
    };

    function syncButtons() {
      for (const [name, button] of Object.entries(buttons)) {
        button.setAttribute('aria-pressed', String(name === root.dataset.theme));
      }
    }

    for (const [name, button] of Object.entries(buttons)) {
      button.addEventListener('click', () => {
        applyTheme(name);
        syncButtons();
        try { localStorage.setItem(key, name); } catch {}
      });
    }

    syncButtons();
  });
})();
