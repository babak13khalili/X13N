// Loaded in <head> (not deferred) so it runs before first paint:
//  - applies the saved language, so Persian pages don't flash left-to-right;
//  - forwards old post links (/#2026-05-03-...) from the home page to /writings/.
(function () {
  var root = document.documentElement;

  try {
    var lang = new URLSearchParams(location.search).get('lang') || localStorage.getItem('x13n-lang');
    if (lang === 'fa') {
      root.lang = 'fa';
      root.dir = 'rtl';
    }
  } catch (e) {
    // Storage unavailable: stay in English.
  }

  if (root.dataset.page === 'thoughts' && /^#\d{4}-\d{2}-\d{2}-/.test(location.hash)) {
    location.replace('writings/' + location.search + location.hash);
  }
})();
