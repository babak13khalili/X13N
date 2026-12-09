import { readdir, readFile, watch, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const postsDir = path.join(rootDir, 'posts');
const contentDir = path.join(rootDir, 'content');
const outputFile = path.join(rootDir, 'js', 'posts.js');
const pagesOutputFile = path.join(rootDir, 'js', 'pages.js');
const rssOutputFile = path.join(rootDir, 'feed.xml');
const jsonFeedOutputFile = path.join(rootDir, 'feed.json');
const watchMode = process.argv.includes('--watch');
const PERSIAN_SUFFIX = '.fa.md';

const site = {
  title: 'X13N',
  description: 'New writings published on X13N.',
  url: 'https://x13n.netlify.app',
};

// Feed item IDs were made from the first (GitHub Pages) address. They must
// never change, or feed readers show every post as new again.
const LEGACY_ID_BASE = 'https://babak13khalili.github.io/X13N';

const FRONTMATTER_RE = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/;
const WRITTEN_DATE_RE = /^(\d{2})-(\d{2})-(\d{4})$/;
const INLINE_BOLD_ITALIC_RE = /(\*\*\*|___)([\s\S]+?)\1/g;
const INLINE_BOLD_RE = /(\*\*|__)([\s\S]+?)\1/g;
const INLINE_ITALIC_RE = /(\*|_)([^\n]+?)\1/g;

function splitParagraphs(text) {
  return text
    .trim()
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.replace(/\r/g, '').trim())
    .filter(Boolean);
}

function parseFrontmatter(markdown) {
  const match = markdown.match(FRONTMATTER_RE);
  if (!match) {
    return { metadata: {}, bodyText: markdown.trim() };
  }

  const [, frontmatterText, bodyText] = match;
  const metadata = {};

  for (const rawLine of frontmatterText.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;

    const separatorIndex = line.indexOf(':');
    if (separatorIndex === -1) continue;

    metadata[line.slice(0, separatorIndex).trim()] = line.slice(separatorIndex + 1).trim();
  }

  return { metadata, bodyText: bodyText.trim() };
}

function titleFromFilename(filename) {
  return path
    .basename(filename, '.md')
    .replace(/^\d{4}-\d{2}-\d{2}-/, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())
    .trim();
}

function slugFromFilename(filename) {
  return path.basename(filename, '.md').toLowerCase();
}

function parseWrittenDate(value) {
  const match = String(value).match(WRITTEN_DATE_RE);
  if (!match) {
    return null;
  }

  const [, day, month, year] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  return Number.isNaN(date.getTime()) ? null : date;
}

function escapeXml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function stripInlineMarkdown(value) {
  return String(value ?? '')
    .replace(INLINE_BOLD_ITALIC_RE, '$2')
    .replace(INLINE_BOLD_RE, '$2')
    .replace(INLINE_ITALIC_RE, '$2');
}

function buildPostUrl(slug) {
  return `${site.url}/writings/#${encodeURIComponent(slug)}`;
}

// Posts used to live on the home page. Feed item ids keep that old form so
// readers don't see every post as new; the home page redirects old links.
function legacyPostId(slug) {
  return `${LEGACY_ID_BASE}/#${encodeURIComponent(slug)}`;
}

function buildPostSummary(body) {
  if (!Array.isArray(body) || body.length === 0) {
    return '';
  }

  const paragraphs = body.map((paragraph) => stripInlineMarkdown(paragraph).trim()).filter(Boolean);
  const summary = paragraphs.find((paragraph) => paragraph.replace(/\s+/g, ' ').length > 40) ?? paragraphs[0] ?? '';
  return summary.replace(/\n+/g, ' ');
}

function feedItems(sortedPosts) {
  return sortedPosts.map((post) => ({
    ...post,
    url: buildPostUrl(post.slug),
    id: legacyPostId(post.slug),
    summary: buildPostSummary(post.body),
  }));
}

function buildRssFeed(items) {
  const lastBuildDate = new Date().toUTCString();
  const renderedItems = items
    .map((item) => {
      const pubDate = item.publishedAt
        ? `\n      <pubDate>${new Date(item.publishedAt).toUTCString()}</pubDate>`
        : '';

      return `    <item>
      <title>${escapeXml(item.title)}</title>
      <link>${escapeXml(item.url)}</link>
      <guid isPermaLink="false">${escapeXml(item.id)}</guid>${pubDate}
      <description>${escapeXml(item.summary)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>${escapeXml(site.title)}</title>
    <link>${escapeXml(site.url)}</link>
    <description>${escapeXml(site.description)}</description>
    <lastBuildDate>${lastBuildDate}</lastBuildDate>
${renderedItems}
  </channel>
</rss>
`;
}

function buildJsonFeed(items) {
  const feed = {
    version: 'https://jsonfeed.org/version/1.1',
    title: site.title,
    home_page_url: site.url,
    feed_url: `${site.url}/feed.json`,
    description: site.description,
    items: items.map((item) => ({
      id: item.id,
      url: item.url,
      title: item.title,
      content_text: item.body.join('\n\n'),
      summary: item.summary,
      date_published: item.publishedAt || undefined,
    })),
  };

  return `${JSON.stringify(feed, null, 2)}\n`;
}

async function readMarkdownFile(dir, file) {
  const markdown = await readFile(path.join(dir, file), 'utf8');
  const { metadata, bodyText } = parseFrontmatter(markdown);
  return { metadata, body: splitParagraphs(bodyText) };
}

// Texts come in language pairs that share a base name:
//   2026-05-03-Breaking-Again.md     -> English
//   2026-05-03-Breaking-Again.fa.md  -> Persian (optional)
// Either file alone is enough. Files starting with "_" are templates.
async function loadBilingual(dir) {
  const files = (await readdir(dir)).filter((file) => file.endsWith('.md') && !file.startsWith('_'));

  const groups = new Map();
  for (const file of files) {
    const isPersian = file.endsWith(PERSIAN_SUFFIX);
    const baseName = isPersian ? `${file.slice(0, -PERSIAN_SUFFIX.length)}.md` : file;
    const group = groups.get(baseName) ?? {};
    group[isPersian ? 'fa' : 'en'] = file;
    groups.set(baseName, group);
  }

  return Promise.all(
    [...groups.entries()].map(async ([baseName, group]) => ({
      baseName,
      en: group.en ? await readMarkdownFile(dir, group.en) : null,
      fa: group.fa ? await readMarkdownFile(dir, group.fa) : null,
    })),
  );
}

// The English file's `written` date wins over the Persian one.
async function loadPosts() {
  const pairs = await loadBilingual(postsDir);

  return pairs.map(({ baseName, en, fa }) => {
    const primary = en ?? fa;

    const written = en?.metadata.written || fa?.metadata.written || '';
    const writtenDate = parseWrittenDate(written);
    const title = primary.metadata.title || titleFromFilename(baseName);

    return {
      slug: slugFromFilename(baseName),
      title,
      written,
      body: primary.body,
      // Set only for Persian-only posts, so the English view knows the text is Persian.
      lang: en ? undefined : 'fa',
      fa: fa ? { title: fa.metadata.title || title, body: fa.body } : undefined,
      publishedAt: writtenDate ? writtenDate.toISOString() : null,
      sortValue: writtenDate ? writtenDate.getTime() : 0,
    };
  });
}

// Page texts (content/about.md, content/thoughts.md, ...) keyed by base name.
async function loadPages() {
  const pairs = await loadBilingual(contentDir);
  const pages = {};

  for (const { baseName, en, fa } of pairs) {
    const primary = en ?? fa;
    const title = primary.metadata.title || titleFromFilename(baseName);
    pages[path.basename(baseName, '.md')] = {
      title,
      body: primary.body,
      lang: en ? undefined : 'fa',
      fa: fa ? { title: fa.metadata.title || title, body: fa.body } : undefined,
    };
  }

  return pages;
}

function compareDescByDate(a, b) {
  return b.sortValue - a.sortValue || a.title.localeCompare(b.title);
}

function logBuild(count) {
  const time = new Date().toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  console.log(
    `[${time}] Built ${count.total} posts (${count.persian} with Persian) and ${count.pages} pages ` +
      'into js/posts.js, js/pages.js, feed.xml, and feed.json',
  );
}

async function build() {
  const [posts, pages] = await Promise.all([loadPosts(), loadPages()]);

  const ascending = [...posts].sort((a, b) => a.sortValue - b.sortValue || a.title.localeCompare(b.title));
  const descending = [...posts].sort(compareDescByDate);

  const browserPosts = ascending.map(({ sortValue, publishedAt, ...post }) => post);
  const items = feedItems(descending);

  const output = `// Generated by scripts/build-posts.mjs\nwindow.X13N_POSTS = ${JSON.stringify(browserPosts, null, 2)};\n`;
  const pagesOutput = `// Generated by scripts/build-posts.mjs\nwindow.X13N_PAGES = ${JSON.stringify(pages, null, 2)};\n`;

  await Promise.all([
    writeFile(outputFile, output, 'utf8'),
    writeFile(pagesOutputFile, pagesOutput, 'utf8'),
    writeFile(rssOutputFile, buildRssFeed(items), 'utf8'),
    writeFile(jsonFeedOutputFile, buildJsonFeed(items), 'utf8'),
  ]);

  logBuild({
    total: browserPosts.length,
    persian: browserPosts.filter((post) => post.fa).length,
    pages: Object.keys(pages).length,
  });
}

let rebuildTimer;

async function watchDir(dir) {
  for await (const event of watch(dir)) {
    if (!event.filename || !String(event.filename).endsWith('.md')) {
      continue;
    }

    clearTimeout(rebuildTimer);
    rebuildTimer = setTimeout(() => {
      build().catch((error) => {
        console.error('Build failed:', error.message);
      });
    }, 120);
  }
}

async function run() {
  await build();

  if (!watchMode) {
    return;
  }

  console.log('Watching posts/ and content/ for changes...');
  await Promise.all([watchDir(postsDir), watchDir(contentDir)]);
}

run().catch((error) => {
  console.error(error);
  process.exit(1);
});
