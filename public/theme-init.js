(function () {
  var mode = 'system';
  try {
    var saved = localStorage.getItem('ira_theme_mode');
    if (saved === 'light' || saved === 'dark') mode = saved;
  } catch (e) {}
  var systemDark = window.matchMedia
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : false;
  var theme = mode === 'system' ? (systemDark ? 'dark' : 'light') : mode;
  document.documentElement.setAttribute('data-theme', theme);
  document.documentElement.setAttribute('data-theme-mode', mode);
})();
