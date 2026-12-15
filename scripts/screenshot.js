/**
 * Capture side-by-side QA screenshots of the live site and local mirror.
 * Usage: node scripts/screenshot.js [url-path]
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const pages = process.argv.slice(2);
const targets = pages.length ? pages : ['/', '/departments/', '/news-info/', '/tacloban-citys-proposed-schedule-of-market-values/'];
const OUT = path.join(__dirname, '..', 'qa');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await ctx.newPage();

  for (const target of targets) {
    const name = target === '/' ? 'home' : target.replace(/^\/|\/$/g, '').replace(/\//g, '-');
    for (const [kind, base] of [['live', 'https://tacloban.gov.ph'], ['mirror', 'http://localhost:8080']]) {
      try {
        await page.goto(base + target, { waitUntil: 'networkidle', timeout: 60000 });
        await page.waitForTimeout(1500);
        const file = path.join(OUT, `${name}-${kind}.png`);
        await page.screenshot({ path: file, fullPage: false });
        console.log('saved', file);
      } catch (e) {
        console.log('failed', kind, target, e.message.split('\n')[0]);
      }
    }
  }
  await browser.close();
})();
