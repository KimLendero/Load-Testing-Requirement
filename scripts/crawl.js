/**
 * Tacloban.gov.ph mirror crawler
 * - Crawls all URLs from wp-sitemap.xml + discovered internal links
 * - Captures rendered HTML + all network assets (css/js/img/fonts)
 * - Extracts page metadata/content for the WordPress import
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'https://tacloban.gov.ph';
const HOSTS = new Set(['tacloban.gov.ph', 'www.tacloban.gov.ph']);
const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const MAX_PAGES = 400;
const FILE_EXT = /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z|mp4|mp3|avi|mov|wmv|apk|exe|dmg|txt|csv)$/i;
const ASSET_EXT = /\.(jpe?g|png|gif|webp|svg|ico|bmp|tiff?|css|js|json|xml|woff2?|ttf|eot|otf|map)$/i;
const PAGE_DELAY = 700;

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function decodePath(pathname) {
  try { return decodeURIComponent(pathname); } catch { return pathname; }
}

function pagePath(url) {
  const u = new URL(url);
  let p = decodePath(u.pathname);
  if (p.endsWith('/')) p += 'index.html';
  else if (!path.extname(p)) p += '/index.html';
  // Windows: strip trailing dots/spaces per segment
  p = p.split('/').map(s => s.replace(/[. ]+$/g, '')).join('/');
  return p.replace(/^\/+/, '');
}

function assetPath(url) {
  const u = new URL(url);
  let p = decodePath(u.pathname);
  p = p.split('/').map(s => s.replace(/[. ]+$/g, '')).join('/').replace(/^\/+/, '');
  if (!p) p = 'index';
  if (HOSTS.has(u.hostname)) return p;
  return path.posix.join('_ext', u.hostname, p);
}

function shouldSkip(url) {
  const u = new URL(url);
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return true;
  if (!HOSTS.has(u.hostname)) return true;
  const p = u.pathname;
  // Query-string URLs are downloads, search results or archive pagination that
  // would overwrite the same local index.html. Skip them.
  if (u.search) return true;
  if (p.startsWith('/wp-admin') || p.startsWith('/wp-login') || p.startsWith('/xmlrpc')) return true;
  if (/\/(feed|comments\/feed)\/?$/.test(p)) return true;
  if (p.includes('/wp-json/')) return true;
  if (FILE_EXT.test(p) || ASSET_EXT.test(p)) return true;
  return false;
}

function normalizeUrl(href, base) {
  try {
    const u = new URL(href, base);
    u.hash = '';
    // keep query only if it is pagination-ish; drop tracking
    for (const k of [...u.searchParams.keys()]) {
      if (/^(utm_|fbclid|gclid|_ga)/i.test(k)) u.searchParams.delete(k);
    }
    return u.href;
  } catch { return null; }
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  fs.mkdirSync(DATA, { recursive: true });

  const seen = new Set();
  const queue = [];
  const enqueue = (url) => {
    if (!url) return;
    if (seen.has(url)) return;
    seen.add(url);
    queue.push(url);
  };

  // Seed from sitemaps + home
  const sitemapFiles = fs.readdirSync(OUT).filter(f => /^wp-sitemap.*\.xml$/.test(f));
  for (const f of sitemapFiles) {
    const xml = fs.readFileSync(path.join(OUT, f), 'utf8');
    for (const m of xml.matchAll(/<loc>([^<]+)<\/loc>/g)) enqueue(m[1]);
  }
  // Fallback for a fresh checkout: URLs collected by collect-urls.js.
  const urlList = path.join(__dirname, 'urls.json');
  if (!sitemapFiles.length && fs.existsSync(urlList)) {
    for (const url of JSON.parse(fs.readFileSync(urlList, 'utf8'))) enqueue(url);
  }
  enqueue(BASE + '/');

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();

  const assets = new Map(); // original url (no query) -> local path
  const assetQueue = [];
  const assetSeen = new Set();
  const fileLinks = new Set();
  const failed = [];
  const pages = [];
  const htmlSeen = new Set();

  function queueAsset(url, type) {
    try {
      const u = new URL(url);
      if (!/^https?:$/.test(u.protocol)) return;
      u.hash = '';
      u.search = '';
      const key = u.href;
      if (assetSeen.has(key)) return;
      // don't re-download HTML pages as assets
      if ((type || '').includes('text/html')) return;
      assetSeen.add(key);
      assetQueue.push(key);
    } catch { /* ignore */ }
  }

  page.on('response', async (res) => {
    try {
      const req = res.request();
      const type = req.resourceType();
      const url = res.url();
      if (!/^https?:/.test(url)) return;
      if (type === 'document') return;
      const ct = res.headers()['content-type'] || '';
      if (ct.includes('text/html')) return;
      queueAsset(url, ct || type);
    } catch { /* ignore */ }
  });

  let idx = 0;
  while (queue.length && idx < MAX_PAGES) {
    const url = queue.shift();
    idx++;
    log(`[${idx}/${Math.min(queue.length + idx, MAX_PAGES)}] ${url}`);
    let html = '';
    let ok = false;
    for (let attempt = 1; attempt <= 3 && !ok; attempt++) {
      try {
        const resp = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        if (resp && resp.status() >= 400) {
          log(`   HTTP ${resp.status()}`);
          if (resp.status() === 404) { ok = true; html = await page.content(); break; }
        }
        await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(500);
        // trigger lazy content
        await page.evaluate(async () => {
          const h = document.body.scrollHeight;
          for (let y = 0; y < h; y += 1200) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 25)); }
          window.scrollTo(0, 0);
        }).catch(() => {});
        await page.waitForTimeout(400);
        html = await page.content();
        ok = true;
      } catch (e) {
        log(`   attempt ${attempt} failed: ${e.message.split('\n')[0]}`);
        await sleep(1500 * attempt);
      }
    }
    if (!ok) { failed.push(url); continue; }

    const finalUrl = page.url();
    const dest = path.join(OUT, pagePath(finalUrl));
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, html);

    // Extract data for WordPress import
    const info = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const attr = (s, a) => { const el = q(s); return el ? el.getAttribute(a) : null; };
      const meta = (n) => attr(`meta[name="${n}"]`, 'content') || attr(`meta[property="${n}"]`, 'content');
      const clean = (el) => el ? el.innerHTML : '';
      const contentEl = q('.entry-content') || q('#main-content .content') || q('article .content');
      const titleEl = q('h1.entry-title') || q('.entry-title') || q('title');
      const bodyClass = document.body.className || '';
      const cats = [...document.querySelectorAll('a[rel="category tag"], .cat-links a')].map(a => a.textContent.trim()).filter(Boolean);
      const tags = [...document.querySelectorAll('a[rel="tag"], .tags-links a')].map(a => a.textContent.trim()).filter(Boolean);
      const og = meta('og:image') || attr('meta[property="og:image"]', 'content');
      return {
        title: (titleEl ? titleEl.textContent : document.title).trim().replace(/\s+/g, ' '),
        documentTitle: document.title.trim(),
        description: meta('description') || meta('og:description') || '',
        canonical: attr('link[rel="canonical"]', 'href'),
        ogImage: og,
        published: meta('article:published_time') || attr('time[datetime]', 'datetime') || '',
        modified: meta('article:modified_time') || '',
        author: meta('author') || (q('.author.vcard a') ? q('.author.vcard a').textContent : ''),
        categories: cats,
        tags,
        bodyClass,
        content: clean(contentEl),
        hasEntryContent: !!contentEl,
        mainHtml: clean(q('#main-content')),
        breadcrumbs: clean(q('#breadcrumbs')),
        is404: /404|not found/i.test(document.title) || bodyClass.includes('error404'),
      };
    });

    pages.push({ url: finalUrl, sourceUrl: url, ...info });

    // discover links
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')));
    for (const href of links) {
      if (!href) continue;
      const abs = normalizeUrl(href, finalUrl);
      if (!abs) continue;
      const u = new URL(abs);
      if (!HOSTS.has(u.hostname)) continue;
      if (FILE_EXT.test(u.pathname)) { fileLinks.add(abs.split('#')[0]); continue; }
      if (ASSET_EXT.test(u.pathname)) continue;
      if (shouldSkip(abs)) continue;
      if (htmlSeen.has(abs)) continue;
      htmlSeen.add(abs);
      if (queue.length + idx < MAX_PAGES) enqueue(abs);
    }

    await sleep(PAGE_DELAY);
  }

  log(`Pages crawled: ${pages.length}; queued left: ${queue.length}; assets queued: ${assetQueue.length}`);
  fs.writeFileSync(path.join(DATA, 'pages.json'), JSON.stringify(pages, null, 2));
  fs.writeFileSync(path.join(DATA, 'file-links.json'), JSON.stringify([...fileLinks], null, 2));
  fs.writeFileSync(path.join(DATA, 'failed.json'), JSON.stringify(failed, null, 2));

  // Download assets through the browser context (keeps cookies + TLS fingerprint)
  const req = ctx.request;
  let done = 0;
  const failedAssets = [];
  for (const url of assetQueue) {
    done++;
    const local = assetPath(url);
    const dest = path.join(OUT, local);
    let saved = false;
    for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
      try {
        if (fs.existsSync(dest)) { assets.set(url, local); saved = true; break; }
        const res = await req.get(url, { timeout: 60000, headers: { 'user-agent': UA, referer: BASE + '/' } });
        if (!res.ok()) { if (attempt === 3) failedAssets.push([url, res.status()]); continue; }
        const body = await res.body();
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        fs.writeFileSync(dest, body);
        assets.set(url, local);
        saved = true;
      } catch (e) {
        if (attempt === 3) failedAssets.push([url, e.message.split('\n')[0]]);
        await sleep(800 * attempt);
      }
    }
    if (done % 50 === 0) log(`assets ${done}/${assetQueue.length}`);
  }

  // Download directly linked files (pdf, docs)
  const files = [...fileLinks];
  for (const url of files) {
    const local = assetPath(url);
    const dest = path.join(OUT, local);
    if (fs.existsSync(dest)) { assets.set(url, local); continue; }
    try {
      const res = await req.get(url, { timeout: 90000, headers: { 'user-agent': UA, referer: BASE + '/' } });
      if (!res.ok()) { failedAssets.push([url, res.status()]); continue; }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, await res.body());
      assets.set(url, local);
    } catch (e) { failedAssets.push([url, e.message.split('\n')[0]]); }
  }

  fs.writeFileSync(path.join(DATA, 'assets.json'), JSON.stringify(Object.fromEntries(assets), null, 2));
  fs.writeFileSync(path.join(DATA, 'failed-assets.json'), JSON.stringify(failedAssets, null, 2));
  fs.writeFileSync(path.join(DATA, 'pages-final.json'), JSON.stringify(pages, null, 2));
  log(`Assets saved: ${assets.size}; failed: ${failedAssets.length}`);
  await browser.close();
}

main().catch(e => { console.error(e); process.exit(1); });
