// Runs before the page draws, so a dark screen never flashes white. Kept as a file because inline scripts are blocked.
(function () {
  var system = window.matchMedia('(prefers-color-scheme: dark)');
  function get() { try { var v = localStorage.getItem('av_theme') || window.__theme; return v === 'dark' || v === 'auto' ? v : 'light'; } catch (e) { return window.__theme || 'light'; } }
  function apply() {
    var dark = get() === 'dark' || (get() === 'auto' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    var m = document.querySelector('meta[name="theme-color"]'); if (m) m.content = dark ? '#141518' : '#212121';
    window.dispatchEvent(new Event('themechange'));
  }
  window.theme = { get: get, set: function (v) { window.__theme = v; try { localStorage.setItem('av_theme', v); } catch (e) { /* private mode: lasts until the tab closes */ } apply(); } };
  if (system.addEventListener) system.addEventListener('change', apply);
  window.addEventListener('storage', function (e) { if (e.key === 'av_theme') apply(); });
  // paper is white, so always print in light
  window.addEventListener('beforeprint', function () { document.documentElement.dataset.theme = 'light'; }); window.addEventListener('afterprint', apply);
  apply();
})();
