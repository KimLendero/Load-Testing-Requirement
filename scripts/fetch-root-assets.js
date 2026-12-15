/**
 * Fetch missing root-relative /wp-content or /wp-includes assets referenced in
 * the mirror HTML/CSS (after URL rewriting).
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['_gov', '_clone'].includes(e.name)) continue;
      walk(f, out);
    } else if (/\.(html|css|xml)$/i.test(e.name)) out.push(f);
  }
  return out;
}

(async () => {
  const refs = new Set();
  const re = /\/(?:wp-content|wp-includes)\/[^\s"'<>()\\]+/g;
  for (const file of walk(MIRROR)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(re)) {
      const clean = m[0].replace(/[?#].*$/, '').replace(/[\]\[]+$/, '');
      if (!/\.(jpe?g|png|gif|webp|svg|ico|bmp|css|js|woff2?|ttf|eot|otf|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i.test(clean)) continue;
      refs.add(clean);
    }
  }

  const missing = [...refs].filter(r => {
    try { return !fs.existsSync(path.join(MIRROR, decodeURIComponent(r).replace(/^\/+/, ''))); }
    catch { return true; }
  });
  console.log('root refs', refs.size, 'missing', missing.length);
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
      let saved = false;
      for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
        try {
          const res = await req.get('https://tacloban.gov.ph' + rel, { timeout: 60000, headers: { 'user-agent': UA, referer: 'https://tacloban.gov.ph/' } });
          if (!res.ok()) continue;
          const dest = path.join(MIRROR, decodeURIComponent(rel).replace(/^\/+/, ''));
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, await res.body());
          saved = true; ok++;
        } catch {
          await sleep(600 * attempt);
        }
      }
      if (!saved) { fail++; console.log('FAILED', rel); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  console.log('Downloaded:', ok, 'Failed:', fail);
  await browser.close();
})();
