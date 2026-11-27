'use strict';

(() => {
  const preference = matchMedia('(prefers-color-scheme: dark)');
  const root = document.documentElement;
  let manualTheme;
  try { manualTheme = localStorage.getItem('madrasati-theme'); } catch {}

  function updateTheme() {
    const theme = manualTheme || (preference.matches ? 'dark' : 'light');
    root.dataset.theme = theme;
    const button = document.getElementById('theme');
    if (button) button.textContent = theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الداكن';
  }

  updateTheme();
  document.addEventListener('DOMContentLoaded', () => {
    updateTheme();
    document.getElementById('theme').addEventListener('click', () => {
      manualTheme = root.dataset.theme === 'dark' ? 'light' : 'dark';
      try { localStorage.setItem('madrasati-theme', manualTheme); } catch {}
      updateTheme();
    });
  });
  preference.addEventListener('change', updateTheme);
})();
