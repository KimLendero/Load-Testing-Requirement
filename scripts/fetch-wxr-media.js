/**
 * Download any /wp-content/uploads/... file referenced by the WXR that is not
 * present in wordpress/uploads (e.g. PDFs linked from document pages).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WXR = path.join(ROOT, 'wordpress', 'import', 'tacloban-content.xml');
const UP = path.join(ROOT, 'wordpress', 'uploads');
const MIRROR = path.join(ROOT, 'mirror');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const xml = fs.readFileSync(WXR, 'utf8');
  const refs = [...xml.matchAll(/\/wp-content\/uploads\/[^"'<>\\\s)]+/g)]
    .map(m => m[0].replace(/[\]\[]+$/, ''))
    .filter(r => /\.(jpe?g|png|gif|webp|svg|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i.test(r));
  const unique = [...new Set(refs)];
  const missing = unique.filter(r => !fs.existsSync(path.join(UP, r.replace(/^\/wp-content\/uploads\//, ''))));

  console.log('refs', unique.length, 'missing', missing.length);
  if (!missing.length) return;

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const req = (await browser.newContext({ userAgent: UA })).request;
  let ok = 0, fail = 0, cursor = 0;

  async function worker() {
    while (cursor < missing.length) {
      const rel = missing[cursor++];
      const url = 'https://tacloban.gov.ph' + rel;
      let saved = false;
      for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
        try {
          const res = await req.get(url, { timeout: 90000, headers: { 'user-agent': UA, referer: 'https://tacloban.gov.ph/' } });
          if (!res.ok()) continue;
          const body = await res.body();
          for (const base of [UP, path.join(MIRROR, 'wp-content', 'uploads')]) {
            const dest = path.join(base, rel.replace(/^\/wp-content\/uploads\//, ''));
            fs.mkdirSync(path.dirname(dest), { recursive: true });
            fs.writeFileSync(dest, body);
          }
          saved = true; ok++;
        } catch {
          await sleep(800 * attempt);
        }
      }
      if (!saved) { fail++; console.log('FAILED', rel); }
    }
  }

  await Promise.all(Array.from({ length: 5 }, worker));
  console.log('Downloaded:', ok, 'Failed:', fail);
  await browser.close();
})();
