// Runs before first paint (a plain, blocking script in <head>): applies the saved theme and density so the page
// never flashes the wrong colours. Kept out of index.html so the Content-Security-Policy can forbid inline scripts.
try {
  const u = JSON.parse(localStorage.getItem('compass-ui-v1') || '{}');
  document.documentElement.dataset.theme = u.theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.density = u.density === 'comfortable' ? 'comfortable' : 'compact';
} catch { /* storage blocked: defaults apply */ }
