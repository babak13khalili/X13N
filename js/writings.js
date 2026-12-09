// The Writings page: renders window.X13N_POSTS as expandable posts.
// Opening a post puts its slug in the URL hash (#2026-05-03-breaking-again),
// so posts can be linked directly; only one post is open at a time.
(function () {
  const postList = document.getElementById('post-list');
  const posts = Array.isArray(window.X13N_POSTS) ? window.X13N_POSTS : [];
  if (!postList || !window.X13N) return;

  const { escapeHtml, renderBody, localized, fallbackAttrs, toPersianDigits, ui } = window.X13N;

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  const SCROLL_OPTIONS = { block: 'start', behavior: prefersReducedMotion ? 'auto' : 'smooth' };

  function renderPost(post) {
    const slug = escapeHtml(post.slug);
    const text = localized(post);
    const attrs = fallbackAttrs(text);
    const written = window.X13N.lang === 'fa' ? toPersianDigits(post.written) : post.written;

    return `
      <details class="post" id="${slug}" data-post-slug="${slug}">
        <summary class="post-summary">
          <p class="post-date">${escapeHtml(written)}</p>
          <h2 class="post-title"${attrs}>${escapeHtml(text.title)}</h2>
          <span class="post-link prompt">${ui('readMore')}</span>
        </summary>

        <div class="post-content">
          <div class="post-body${text.isFallback ? ' is-fallback' : ''}"><div${attrs}>${renderBody(text.body)}</div></div>
          <button class="post-close prompt" type="button" data-close-post>${ui('close')}</button>
        </div>
      </details>
    `;
  }

  function renderPosts() {
    postList.innerHTML = posts.map(renderPost).join('');
    syncPostFromHash();
  }

  function getCurrentSlug() {
    return decodeURIComponent(window.location.hash.slice(1));
  }

  function clearHashIfMatches(slug) {
    if (slug && getCurrentSlug() === slug) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
  }

  function findPostBySlug(slug) {
    return postList.querySelector(`.post[data-post-slug="${CSS.escape(slug)}"]`);
  }

  function closeOtherPosts(exceptPost) {
    for (const post of postList.querySelectorAll('.post[open]')) {
      if (post !== exceptPost) {
        post.open = false;
      }
    }
  }

  function syncPostFromHash() {
    const slug = getCurrentSlug();
    if (!slug) {
      closeOtherPosts(null);
      return;
    }

    const matchedPost = findPostBySlug(slug);
    if (!matchedPost) {
      return;
    }

    closeOtherPosts(matchedPost);
    matchedPost.open = true;
    matchedPost.scrollIntoView(SCROLL_OPTIONS);
  }

  function handleToggle(event) {
    const post = event.target;
    if (!(post instanceof HTMLDetailsElement)) {
      return;
    }

    const { postSlug } = post.dataset;

    if (!post.open) {
      clearHashIfMatches(postSlug);
      return;
    }

    closeOtherPosts(post);
    post.scrollIntoView(SCROLL_OPTIONS);

    if (postSlug && getCurrentSlug() !== postSlug) {
      window.location.hash = encodeURIComponent(postSlug);
    }
  }

  function handleClick(event) {
    const closeButton = event.target.closest('[data-close-post]');
    const post = closeButton?.closest('.post');
    if (!post) {
      return;
    }

    post.open = false;
    clearHashIfMatches(post.dataset.postSlug);
  }

  function handleKeydown(event) {
    if (event.key !== 'Escape') {
      return;
    }

    const openPost = postList.querySelector('.post[open]');
    if (!openPost) {
      return;
    }

    openPost.open = false;
    clearHashIfMatches(openPost.dataset.postSlug);
  }

  renderPosts();

  postList.addEventListener('toggle', handleToggle, true);
  postList.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('hashchange', syncPostFromHash);
  window.X13N.onLangChange(renderPosts);
})();
