/**
 * Download assets referenced by relative url(...) or @import in CSS files.
 * (The main asset scanner only handled absolute URLs.)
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
      if (['_gov', '_clone', '_ext'].includes(e.name)) continue;
      walk(f, out);
    } else if (e.name.endsWith('.css')) out.push(f);
  }
  return out;
}

(async () => {
  const missing = new Map();

  for (const file of walk(MIRROR)) {
    const css = fs.readFileSync(file, 'utf8');
    for (const m of css.matchAll(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/g)) {
      const ref = m[2].trim();
      if (/^(data:|https?:|\/\/|#)/i.test(ref)) continue;
      const clean = ref.split(/[?#]/)[0];
      const dest = path.resolve(path.dirname(file), clean);
      if (!dest.startsWith(MIRROR)) continue;
      if (!fs.existsSync(dest) && !missing.has(dest)) {
        const rel = path.relative(MIRROR, dest).replace(/\\/g, '/');
        missing.set(dest, 'https://tacloban.gov.ph/' + rel.split('/').map(encodeURIComponent).join('/'));
      }
    }
    for (const m of css.matchAll(/@import\s+(?:url\()?\s*(['"])([^'"]+)\1/g)) {
      const ref = m[2];
      if (/^(data:|https?:|\/\/)/i.test(ref)) continue;
      const dest = path.resolve(path.dirname(file), ref.split(/[?#]/)[0]);
      if (dest.startsWith(MIRROR) && !fs.existsSync(dest) && !missing.has(dest)) {
        const rel = path.relative(MIRROR, dest).replace(/\\/g, '/');
        missing.set(dest, 'https://tacloban.gov.ph/' + rel.split('/').map(encodeURIComponent).join('/'));
      }
    }
  }

  console.log('Missing CSS-relative assets:', missing.size);
  if (!missing.size) return;

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const req = (await browser.newContext({ userAgent: UA })).request;

  let ok = 0, fail = 0, cursor = 0;
  const entries = [...missing.entries()];
  async function worker() {
    while (cursor < entries.length) {
      const [dest, url] = entries[cursor++];
      let saved = false;
      for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
        try {
          const res = await req.get(url, { timeout: 60000, headers: { 'user-agent': UA, referer: 'https://tacloban.gov.ph/' } });
          if (!res.ok()) continue;
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, await res.body());
          saved = true; ok++;
        } catch {
          await sleep(600 * attempt);
        }
      }
      if (!saved) { fail++; console.log('FAILED', url); }
    }
  }
  await Promise.all(Array.from({ length: 5 }, worker));
  console.log('Downloaded:', ok, 'Failed:', fail);
  await browser.close();
})();
