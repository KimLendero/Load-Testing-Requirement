const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = 'https://tacloban.gov.ph';
const OUT = path.join(__dirname, '..', 'mirror');
const MAPS = [
  'wp-sitemap-posts-post-1.xml',
  'wp-sitemap-posts-page-1.xml',
  'wp-sitemap-taxonomies-category-1.xml',
  'wp-sitemap-taxonomies-post_tag-1.xml',
  'wp-sitemap-users-1.xml',
];

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function fetchText(ctx, url, tries = 8) {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await ctx.get(url, { timeout: 60000, headers: { 'user-agent': UA } });
      if (res.ok()) return await res.text();
      console.error(`  HTTP ${res.status()} ${url} (try ${i})`);
    } catch (e) {
      console.error(`  ${e.message.split('\n')[0]} ${url} (try ${i})`);
    }
    await sleep(1500 * i);
  }
  throw new Error('failed: ' + url);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
  const req = ctx.request;

  const urls = new Set();
  const meta = {};
  for (const map of MAPS) {
    const xml = await fetchText(req, `${BASE}/${map}`);
    fs.writeFileSync(path.join(OUT, map), xml);
    const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1]);
    console.log(`${map}: ${locs.length}`);
    for (const loc of locs) {
      if (loc.includes('/category/') || loc.includes('/tag/') || loc.includes('/author/')) {
        meta[loc] = { type: 'archive' };
      }
      urls.add(loc);
    }
  }

  // Home + known utility pages
  for (const extra of [BASE + '/', BASE + '/feed/']) urls.add(extra);

  console.log(`Total URLs: ${urls.size}`);
  fs.writeFileSync(path.join(__dirname, 'urls.json'), JSON.stringify([...urls], null, 2));

  await browser.close();
})();
