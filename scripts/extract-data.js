/**
 * Rebuild data/pages.json from the saved mirror HTML (no network needed).
 * Used when a crawl is interrupted before it writes its metadata.
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const MIRROR = path.join(__dirname, '..', 'mirror');
const DATA = path.join(__dirname, '..', 'data');

function urlFor(file) {
  let rel = path.relative(MIRROR, file).replace(/\\/g, '/');
  if (rel === 'index.html') return 'https://tacloban.gov.ph/';
  if (!rel.endsWith('/index.html')) return null;
  rel = rel.slice(0, -'index.html'.length);
  const encoded = rel.split('/').map(s => encodeURIComponent(s)).join('/');
  return 'https://tacloban.gov.ph/' + encoded;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['_ext', '_gov', '_clone'].includes(e.name)) continue;
      walk(f, out);
    } else if (e.name === 'index.html') out.push(f);
  }
  return out;
}

const pages = [];
const seen = new Set();

for (const file of walk(MIRROR)) {
  const url = urlFor(file);
  if (!url || seen.has(url)) continue;
  seen.add(url);

  const html = fs.readFileSync(file, 'utf8');
  const $ = cheerio.load(html);
  const contentEl = $('.entry-content').first();
  const titleEl = $('h1.entry-title').first().length ? $('h1.entry-title').first() : $('.entry-title').first();
  const title = (titleEl.text() || $('title').text() || '').replace(/\s+/g, ' ').trim();
  const bodyClass = $('body').attr('class') || '';
  const articleClass = $('article').first().attr('class') || '';
  const allClasses = bodyClass + ' ' + articleClass;
  const meta = (n) => $(`meta[name="${n}"]`).attr('content') || $(`meta[property="${n}"]`).attr('content') || '';
  const time = $('time.entry-date').first().attr('datetime') || $('time[datetime]').first().attr('datetime') || '';
  const author = $('.author a').first().text().trim() || meta('author');
  const categories = [...new Set([
    ...$('a[rel="category tag"], .cat-links a').map((_, a) => $(a).text().trim()).get().filter(Boolean),
    ...[...allClasses.matchAll(/\bcategory-([a-z0-9-]+)\b/g)].map(m => m[1]),
  ])];
  const tags = [...new Set([
    ...$('a[rel="tag"], .tags-links a').map((_, a) => $(a).text().trim()).get().filter(Boolean),
    ...[...allClasses.matchAll(/\btag-([a-z0-9-]+)\b/g)].map(m => m[1]),
  ])];
  const ogImage = meta('og:image');
  const is404 = /404|not found/i.test($('title').text()) || bodyClass.includes('error404');

  pages.push({
    url,
    sourceUrl: url,
    title,
    documentTitle: $('title').text().trim(),
    description: meta('description') || meta('og:description'),
    canonical: $('link[rel="canonical"]').attr('href') || '',
    ogImage,
    published: time,
    modified: meta('article:modified_time'),
    author,
    categories,
    tags,
    bodyClass,
    content: contentEl.length ? contentEl.html() : '',
    hasEntryContent: contentEl.length > 0,
    breadcrumbs: '',
    is404,
  });
}

pages.sort((a, b) => a.url.localeCompare(b.url));
fs.mkdirSync(DATA, { recursive: true });
fs.writeFileSync(path.join(DATA, 'pages.json'), JSON.stringify(pages, null, 2));
fs.writeFileSync(path.join(DATA, 'pages-final.json'), JSON.stringify(pages, null, 2));

const posts = pages.filter(p => p.bodyClass.includes('post')).length;
const empty = pages.filter(p => !String(p.content).replace(/\s+/g, '').length).length;
console.log('Pages rebuilt:', pages.length, '| post-like:', posts, '| empty content:', empty);
console.log('404 pages:', pages.filter(p => p.is404).length);
