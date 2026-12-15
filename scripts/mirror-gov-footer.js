/**
 * Snapshot the standard Philippine government footer (gwhs.i.gov.ph) so the
 * static mirror does not depend on an external iframe.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const MIRROR = path.join(__dirname, '..', 'mirror');
const OUT = path.join(MIRROR, '_gov');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const PAGE_URL = 'https://gwhs.i.gov.ph/gwt-footer/footer-source.html';
const PAGE_PATH = 'gwhs.i.gov.ph/gwt-footer/footer-source.html';

function localFor(url) {
  const u = new URL(url);
  let p = decodeURIComponent(u.pathname).replace(/^\/+/, '');
  if (!p || p.endsWith('/')) p += 'index.html';
  return path.posix.join(u.hostname, p);
}

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const ctx = await browser.newContext({ userAgent: UA });
  const page = await ctx.newPage();
  const map = new Map();

  page.on('response', async (res) => {
    try {
      const url = res.url();
      if (!/^https?:/.test(url)) return;
      if (/cloudflareinsights|googletagmanager|google-analytics|cdn-cgi\/challenge/i.test(url)) return;
      const ct = res.headers()['content-type'] || '';
      if (ct.includes('text/html')) return;
      if (map.has(url)) return;
      const local = localFor(url);
      const dest = path.join(OUT, local);
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, await res.body());
      map.set(url, local);
    } catch { /* ignore */ }
  });

  let res;
  for (let i = 0; i < 4; i++) {
    try { res = await page.goto(PAGE_URL, { waitUntil: 'networkidle', timeout: 60000 }); break; }
    catch (e) { console.log('retry', i + 1, e.message.split('\n')[0]); await new Promise(r => setTimeout(r, 2000)); }
  }
  if (!res) { console.log('Could not reach gwhs.i.gov.ph; leaving remote footer.'); await browser.close(); return; }

  let html = await page.content();
  html = html.replace(/<script[^>]*src="[^"]*(cloudflareinsights|googletagmanager|google-analytics)[^"]*"[^>]*><\/script>/gi, '');
  html = html.replace(/<script[^>]*>[\s\S]*?(__CF\$cv\$params|cdn-cgi\/challenge)[\s\S]*?<\/script>/gi, '');

  // Exact asset replacements first.
  for (const [url, local] of map) {
    html = html.split(url).join('/_gov/' + local);
    html = html.split(url.replace('https:', 'http:')).join('/_gov/' + local);
  }
  html = html.replace(/https?:\/\/gwhs\.i\.gov\.ph/gi, '/_gov/gwhs.i.gov.ph');
  html = html.replace(/\/\/gwhs\.i\.gov\.ph/gi, '/_gov/gwhs.i.gov.ph');
  // Remove the Google Fonts import (offline mirror).
  html = html.replace(/@import\s+url\((?:https?:)?\/\/fonts\.googleapis\.com[^)]*\);?/gi, '');

  const dest = path.join(OUT, PAGE_PATH);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.writeFileSync(dest, html);

  // Rewrite saved CSS files.
  function walk(dir) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) walk(f);
      else if (e.name.endsWith('.css')) {
        let css = fs.readFileSync(f, 'utf8');
        for (const [url, local] of map) css = css.split(url).join('/_gov/' + local);
        css = css.replace(/https?:\/\/gwhs\.i\.gov\.ph/gi, '/_gov/gwhs.i.gov.ph');
        css = css.replace(/@import\s+url\((?:https?:)?\/\/fonts\.googleapis\.com[^)]*\);?/gi, '');
        fs.writeFileSync(f, css);
      }
    }
  }
  walk(OUT);

  console.log('Saved gov footer. Assets:', map.size);
  await browser.close();
})();
