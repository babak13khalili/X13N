// Home page terminal: a pretend mind that keeps "thinking" by quoting
// fragments of the writings. Nothing is generated. Sentences are taken from
// window.X13N_POSTS (in the current language), picked at random, typed out
// with fake timestamps and status lines, and the screen is "printed" and
// cleared when it fills up.
(function () {
  const screen = document.getElementById('terminal');
  const posts = Array.isArray(window.X13N_POSTS) ? window.X13N_POSTS : [];
  if (!screen || !posts.length || !window.X13N) return;
  // mem and page counters live in the shared header bar.

  const linesEl = screen.querySelector('.term-lines');
  const memEl = document.querySelector('[data-term="mem"]');
  const pageEl = document.querySelector('[data-term="page"]');
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

  const BELIEF_LABELS = ['belief', 'belief', 'doubt', 'held', 'noted', 'unresolved'];
  const STATUS_LINES = [
    () => `rereading ${pickPost().date}`,
    () => `memory +${1 + rand(4)}`,
    () => `belief ${10 + rand(90)} rewritten`,
    () => `doubt +1`,
    () => `silence held 00:0${2 + rand(7)}`,
    () => `cross-referencing ${pickPost().date} / ${pickPost().date}`,
    () => `forgetting ${1 + rand(3)} fragment${Math.random() < 0.5 ? '' : 's'}`,
    () => `returning to ${pickPost().title.toLowerCase()}`,
  ];
  // Lines that only make sense next to the sentence before them.
  const DANGLING = /^(but|and|so|yet|or|because|which|this|that|these|those|then|now|no|yes|again)\b/i;

  let pool = [];
  let mem = 0;
  let page = 1;
  let clock = 0;
  let timer = 0;
  let run = 0; // bumped on restart so stale timeouts stop

  const rand = (n) => Math.floor(Math.random() * n);
  const pick = (list) => list[rand(list.length)];
  const pad = (n, width = 2) => String(n).padStart(width, '0');

  function postDate(post) {
    // slug starts with YYYY-MM-DD
    return post.slug.slice(0, 10);
  }

  function pickPost() {
    const post = pick(posts);
    return { date: postDate(post), title: post.title };
  }

  // Splits every post (in the current language) into stand-alone sentences.
  function buildPool(lang) {
    const out = [];
    for (const post of posts) {
      const fa = lang === 'fa';
      if (fa && !post.fa) continue;
      const body = fa ? post.fa.body : post.body;
      for (const paragraph of body) {
        if (/^\s*\*\*/.test(paragraph)) continue; // bold date / place lines
        const text = paragraph.replace(/[*_]/g, '');
        for (const raw of text.split(/\n|(?<=[.!?؟…])\s+/)) {
          const s = raw.trim().replace(/^[–—-]\s*/, '');
          if (s.length < 24 || s.length > 170) continue;
          if (!fa && DANGLING.test(s)) continue;
          if (/\d{1,2}:\d{2}/.test(s)) continue;
          if (/[,،;:]$/.test(s)) continue; // cut mid-sentence by a line break
          out.push({ text: s, date: postDate(post), lang: fa ? 'fa' : 'en' });
        }
      }
    }
    return out;
  }

  function stamp() {
    clock += 1 + rand(4);
    const t = new Date(clock * 1000);
    return `${pad(t.getHours())}:${pad(t.getMinutes())}:${pad(t.getSeconds())}`;
  }

  function nextEntry() {
    const roll = Math.random();
    if (roll < 0.15) {
      return [{ kind: 'status', text: `~ ${pick(STATUS_LINES)()}` }];
    }
    const fragment = pick(pool);
    const isBelief = roll < 0.4;
    const meta = isBelief
      ? `${stamp()}  ${pick(BELIEF_LABELS)}`
      : `${stamp()}  ← ${fragment.date}`;
    return [
      { kind: 'meta', text: meta },
      { kind: 'text', text: fragment.text, lang: fragment.lang },
    ];
  }

  function addLine(line) {
    const el = document.createElement('p');
    el.className = `term-line term-${line.kind}`;
    if (line.lang) {
      el.lang = line.lang;
      el.dir = line.lang === 'fa' ? 'rtl' : 'ltr';
    }
    linesEl.append(el);
    return el;
  }

  function wait(ms, id) {
    return new Promise((resolve) => {
      timer = setTimeout(() => {
        if (document.hidden) {
          // Paused while the tab is hidden; carry on when it is visible again.
          document.addEventListener('visibilitychange', () => resolve(), { once: true });
        } else {
          resolve();
        }
      }, ms);
    }).then(() => {
      if (id !== run) throw new Error('stopped');
    });
  }

  async function typeLine(line, id) {
    const el = addLine(line);
    if (reducedMotion || line.kind === 'meta') {
      el.textContent = line.text;
      return;
    }
    const cursor = document.createElement('span');
    cursor.className = 'term-cursor';
    cursor.setAttribute('aria-hidden', 'true');
    const textNode = document.createTextNode('');
    el.append(textNode, cursor);
    const chars = Array.from(line.text);
    const speed = line.kind === 'status' ? 22 : line.lang === 'fa' ? 48 : 38;
    for (let i = 0; i < chars.length; i++) {
      textNode.data += chars[i];
      await wait(speed + rand(speed), id);
    }
    await wait(500, id);
    cursor.remove();
  }

  function isFull() {
    // Room left for a few more lines (an entry can wrap to 3-4 lines)?
    const last = linesEl.lastElementChild;
    if (!last) return false;
    const lineHeight = parseFloat(getComputedStyle(linesEl).lineHeight) || 22;
    const used = last.getBoundingClientRect().bottom - linesEl.getBoundingClientRect().top;
    return used + lineHeight * 6 > linesEl.clientHeight;
  }

  async function printPage(id) {
    const el = addLine({ kind: 'print', text: '' });
    for (let i = 1; i <= 20; i++) {
      el.textContent = `> printing p.${pad(page, 4)} · ${pad(i * 5, 3)}%`;
      await wait(80, id);
    }
    await wait(400, id);
    linesEl.replaceChildren();
    page += 1;
    pageEl.textContent = `p.${pad(page, 4)}`;
  }

  async function loop(id) {
    await wait(600, id);
    for (;;) {
      if (isFull()) await printPage(id);
      for (const line of nextEntry()) await typeLine(line, id);
      if (Math.random() < 0.3) {
        mem += 1;
        memEl.textContent = mem;
      }
      await wait((reducedMotion ? 2600 : 900) + rand(1400), id);
    }
  }

  function start() {
    run += 1;
    clearTimeout(timer);
    pool = buildPool(window.X13N.lang);
    if (!pool.length) pool = buildPool('en');
    mem = pool.length * 7 + rand(40);
    memEl.textContent = mem;
    pageEl.textContent = `p.${pad(page, 4)}`;
    clock = Math.floor(Date.now() / 1000);
    linesEl.replaceChildren();
    loop(run).catch(() => {});
  }

  start();
  window.X13N.onLangChange(start);
})();
