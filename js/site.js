// Shared by every page: the فا/En switch, translated UI labels, and helpers
// that turn post/page text into HTML. Page scripts (writings.js, page.js) use
// it through window.X13N and re-render when the language changes.
(function () {
  const LANG_STORAGE_KEY = 'x13n-lang';
  const LANGS = ['en', 'fa'];
  const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

  const UI_TEXT = {
    en: {
      readMore: 'read',
      close: 'close',
      contact: 'Contact:',
      toggle: 'Switch to Persian',
      sections: 'Sections',
      nav: { thoughts: 'Thoughts', writings: 'Writings', about: 'About', prev: 'Previous section', next: 'Next section' },
      title: { thoughts: 'X13N', writings: 'Writings · X13N', about: 'About · X13N' },
      status: { writings: 'writings · {n} entries', about: 'about · a quiet log' },
    },
    fa: {
      readMore: 'خواندن',
      close: 'بستن',
      contact: 'تماس:',
      toggle: 'Switch to English',
      sections: 'بخش‌ها',
      nav: { thoughts: 'افکار', writings: 'نوشته‌ها', about: 'درباره', prev: 'بخش قبلی', next: 'بخش بعدی' },
      title: { thoughts: 'X13N', writings: 'نوشته‌ها · X13N', about: 'درباره · X13N' },
    },
  };

  const langToggle = document.getElementById('lang-toggle');
  const listeners = [];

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

  // Looks up a UI label by dotted key, e.g. "nav.about".
  function ui(key) {
    return key.split('.').reduce((value, part) => value?.[part], UI_TEXT[currentLang]) ?? '';
  }

  function applyLangToDocument() {
    const root = document.documentElement;
    root.lang = currentLang;
    root.dir = currentLang === 'fa' ? 'rtl' : 'ltr';

    for (const element of document.querySelectorAll('[data-i18n]')) {
      element.textContent = ui(element.dataset.i18n);
    }

    for (const element of document.querySelectorAll('[data-i18n-label]')) {
      const label = ui(element.dataset.i18nLabel);
      element.setAttribute('aria-label', label);
      if (element.tagName === 'A') element.title = label; // hover name for the nav squares and arrows
    }

    // Header status line, e.g. "writings · 12 entries". Like the rest of
    // the header bar it stays in English in both languages.
    for (const element of document.querySelectorAll('[data-status]')) {
      const count = Array.isArray(window.X13N_POSTS) ? window.X13N_POSTS.length : 0;
      element.textContent = UI_TEXT.en.status[element.dataset.status].replace('{n}', count);
    }

    if (langToggle) {
      langToggle.setAttribute('aria-label', ui('toggle'));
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
    for (const listener of listeners) listener(currentLang);
  }

  // ---- Text helpers --------------------------------------------------------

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

  function toPersianDigits(value) {
    return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[digit]);
  }

  // The title/body to show for a post or page entry in the current language.
  // If the entry has no text in that language, it shows the language it has:
  // English for posts without a .fa.md file, Persian for Persian-only posts.
  function localized(entry) {
    if (currentLang === 'fa' && entry.fa) {
      return { lang: 'fa', title: entry.fa.title, body: entry.fa.body, isFallback: false };
    }
    const lang = entry.lang ?? 'en';
    return { lang, title: entry.title, body: entry.body, isFallback: lang !== currentLang };
  }

  // Attributes that keep fallback text in its own direction inside the other layout.
  function fallbackAttrs(text) {
    if (!text.isFallback) return '';
    return ` lang="${text.lang}" dir="${text.lang === 'fa' ? 'rtl' : 'ltr'}"`;
  }

  applyLangToDocument();
  langToggle?.addEventListener('click', () => setLang(currentLang === 'fa' ? 'en' : 'fa'));

  window.X13N = {
    get lang() {
      return currentLang;
    },
    ui,
    onLangChange: (listener) => listeners.push(listener),
    localized,
    fallbackAttrs,
    escapeHtml,
    renderBody,
    toPersianDigits,
  };
})();
