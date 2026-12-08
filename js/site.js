const postList = document.getElementById('post-list');
const posts = Array.isArray(window.X13N_POSTS) ? window.X13N_POSTS : [];

const langToggle = document.getElementById('lang-toggle');

const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
const SCROLL_OPTIONS = { block: 'start', behavior: prefersReducedMotion ? 'auto' : 'smooth' };

// ---- Language -------------------------------------------------------------

const LANG_STORAGE_KEY = 'x13n-lang';
const LANGS = ['en', 'fa'];
const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

const UI_TEXT = {
  en: { readMore: 'Read More', close: 'Close', contact: 'Contact:', toggle: 'Switch to Persian' },
  fa: { readMore: 'بیشتر بخوانید', close: 'بستن', contact: 'تماس:', toggle: 'Switch to English' },
};

function readStoredLang() {
  try {
    return localStorage.getItem(LANG_STORAGE_KEY);
  } catch {
    return null;
  }
}

function initialLang() {
  const fromUrl = new URLSearchParams(window.location.search).get('lang');
  if (LANGS.includes(fromUrl)) return fromUrl;
  const stored = readStoredLang();
  return LANGS.includes(stored) ? stored : 'en';
}

let currentLang = initialLang();

function toPersianDigits(value) {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[digit]);
}

// The text a post shows in the current language. In Persian view, a post
// without a .fa.md file falls back to its English text (marked lang="en").
function localizedPost(post) {
  if (currentLang === 'fa' && post.fa) {
    return { lang: 'fa', title: post.fa.title, body: post.fa.body, written: toPersianDigits(post.written) };
  }
  const written = currentLang === 'fa' ? toPersianDigits(post.written) : post.written;
  return { lang: 'en', title: post.title, body: post.body, written };
}

function applyLangToDocument() {
  const root = document.documentElement;
  root.lang = currentLang;
  root.dir = currentLang === 'fa' ? 'rtl' : 'ltr';

  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = UI_TEXT[currentLang][element.dataset.i18n];
  }

  if (langToggle) {
    langToggle.setAttribute('aria-label', UI_TEXT[currentLang].toggle);
    for (const option of langToggle.querySelectorAll('[data-lang-option]')) {
      option.classList.toggle('is-active', option.dataset.langOption === currentLang);
    }
  }
}

function syncLangInUrl() {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('lang')) return;
  url.searchParams.set('lang', currentLang);
  history.replaceState(null, '', url);
}

function setLang(lang) {
  currentLang = lang;
  try {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Storage unavailable (private mode etc.): the choice lasts for this page only.
  }
  syncLangInUrl();
  applyLangToDocument();
  renderPosts();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function formatInlineMarkdown(value) {
  return escapeHtml(value)
    .replace(/(\*\*\*|___)([\s\S]+?)\1/g, '<strong><em>$2</em></strong>')
    .replace(/(\*\*|__)([\s\S]+?)\1/g, '<strong>$2</strong>')
    .replace(/(\*|_)([^\n]+?)\1/g, '<em>$2</em>');
}

function renderBody(paragraphs = []) {
  return paragraphs
    .map((paragraph) => `<p>${formatInlineMarkdown(String(paragraph)).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function renderPost(post) {
  const slug = escapeHtml(post.slug);
  const text = localizedPost(post);
  const ui = UI_TEXT[currentLang];
  // Mark English fallback text so it keeps left-to-right flow inside the Persian layout.
  const isFallback = text.lang !== currentLang;
  const textLangAttrs = isFallback ? ` lang="${text.lang}" dir="ltr"` : '';

  return `
    <details class="post" id="${slug}" data-post-slug="${slug}">
      <summary class="post-summary">
        <h2 class="post-title"${textLangAttrs}>${escapeHtml(text.title)}</h2>
        <p class="post-date">${escapeHtml(text.written)}</p>
        <span class="post-link">${ui.readMore}</span>
      </summary>

      <div class="post-content">
        <div class="post-body${isFallback ? ' is-fallback' : ''}"><div${textLangAttrs}>${renderBody(text.body)}</div></div>
        <button class="post-close" type="button" data-close-post>${ui.close}</button>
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

if (postList) {
  applyLangToDocument();
  renderPosts();

  postList.addEventListener('toggle', handleToggle, true);
  postList.addEventListener('click', handleClick);
  document.addEventListener('keydown', handleKeydown);
  window.addEventListener('hashchange', syncPostFromHash);
  langToggle?.addEventListener('click', () => setLang(currentLang === 'fa' ? 'en' : 'fa'));
}
