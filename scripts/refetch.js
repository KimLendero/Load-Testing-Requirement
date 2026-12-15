/**
 * Re-fetch specific pages and overwrite their mirror HTML.
 * Usage: node scripts/refetch.js /ordinance/ /another-page/
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const MIRROR = path.join(__dirname, '..', 'mirror');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function pagePath(pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  else if (!path.extname(p)) p += '/index.html';
  return p.replace(/^\/+/, '');
}

(async () => {
  const paths = process.argv.slice(2);
  if (!paths.length) { console.log('Usage: node scripts/refetch.js /path/'); return; }

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const ctx = await browser.newContext({ userAgent: UA, viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();

  for (const p of paths) {
    const url = p.startsWith('http') ? p : 'https://tacloban.gov.ph' + p;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(800);
        const html = await page.content();
        const file = path.join(MIRROR, pagePath(new URL(page.url()).pathname));
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, html);
        console.log('saved', p, '->', path.relative(MIRROR, file));
        break;
      } catch (e) {
        console.log('retry', p, attempt, e.message.split('\n')[0]);
      }
    }
  }
  await browser.close();
})();
