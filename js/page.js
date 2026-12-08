// Fills a text page (Thoughts, About) from window.X13N_PAGES, which the build
// script makes from content/<name>.md and content/<name>.fa.md.
(function () {
  const container = document.getElementById('page-content');
  const page = window.X13N_PAGES?.[container?.dataset.pageKey];
  if (!container || !page || !window.X13N) return;

  const { escapeHtml, renderBody, localized, fallbackAttrs } = window.X13N;

  function render() {
    const text = localized(page);
    const attrs = fallbackAttrs(text);

    container.innerHTML = `
      <h2 class="page-title"${attrs}>${escapeHtml(text.title)}</h2>
      <div class="post-body page-body${text.isFallback ? ' is-fallback' : ''}"><div${attrs}>${renderBody(text.body)}</div></div>
    `;
  }

  render();
  window.X13N.onLangChange(render);
})();
