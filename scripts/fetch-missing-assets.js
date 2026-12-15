/**
 * Find assets referenced in the captured HTML/CSS that were not downloaded by
 * the crawler, and fetch them with retries.
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const HOSTS = new Set(['tacloban.gov.ph', 'www.tacloban.gov.ph', 'gwhs.i.gov.ph']);
const sleep = ms => new Promise(r => setTimeout(r, ms));

function decodePath(p) {
  try { return decodeURIComponent(p); } catch { return p; }
}

function localFor(url) {
  const u = new URL(url);
  let p = decodePath(u.pathname).replace(/^\/+/, '');
  if (!p) return null;
  if (HOSTS.has(u.hostname) && !u.hostname.startsWith('gwhs')) return p;
  if (u.hostname === 'gwhs.i.gov.ph') return path.posix.join('_gov', u.hostname, p);
  return path.posix.join('_ext', u.hostname, p);
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (e.name === '_ext' || e.name === '_gov') continue;
      walk(f, out);
    } else if (/\.(html|css)$/i.test(e.name)) out.push(f);
  }
  return out;
}

(async () => {
  const refs = new Map(); // url -> local path
  const add = (url) => {
    try {
      const u = new URL(url.replace(/&amp;/g, '&'));
      if (!/^https?:$/.test(u.protocol)) return;
      if (!HOSTS.has(u.hostname)) return;
      // EmbedPress PDF viewer URLs carry the real file in ?file=...
      if (u.pathname.includes('admin-ajax.php')) {
        const file = u.searchParams.get('file');
        if (file) add(file);
        return;
      }
      u.hash = '';
      u.search = '';
      const p = u.pathname;
      if (/\.html?$/i.test(p) || /\/$/.test(p)) return;
      if (!/\.(jpe?g|png|gif|webp|svg|ico|bmp|css|js|woff2?|ttf|eot|otf|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i.test(p)) return;
      const local = localFor(u.href);
      if (local) refs.set(u.href, local);
    } catch { /* ignore */ }
  };

  const urlRe = /(?:https?:)?\/\/(?:www\.)?(?:tacloban\.gov\.ph|gwhs\.i\.gov\.ph)\/[^\s"'<>()\\]+/gi;
  for (const file of walk(MIRROR)) {
    const text = fs.readFileSync(file, 'utf8');
    let m;
    while ((m = urlRe.exec(text))) add(m[0].replace(/^\/\//, 'https://'));
  }

  const assetsFile = path.join(DATA, 'assets.json');
  const assets = fs.existsSync(assetsFile) ? JSON.parse(fs.readFileSync(assetsFile, 'utf8')) : {};
  const existing = new Set(Object.keys(assets).map(u => u.replace(/[?#].*$/, '')));

  const missing = [];
  for (const [url, local] of refs) {
    const dest = path.join(MIRROR, local);
    if (existing.has(url.replace(/[?#].*$/, '')) || fs.existsSync(dest)) continue;
    missing.push([url, local]);
  }

  console.log('Referenced:', refs.size, 'Missing:', missing.length);
  if (!missing.length) return;

  const browser = await chromium.launch({
    headless: true,
    executablePath: process.env.LOCALAPPDATA + '\\ms-playwright\\chromium-1255\\chrome-win64\\chrome.exe',
  });
  const req = (await browser.newContext({ userAgent: UA })).request;
  let ok = 0, fail = 0, cursor = 0;

  async function worker() {
    while (cursor < missing.length) {
      const [url, local] = missing[cursor++];
      let saved = false;
      for (let attempt = 1; attempt <= 3 && !saved; attempt++) {
        try {
          const res = await req.get(url, { timeout: 60000, headers: { 'user-agent': UA, referer: 'https://tacloban.gov.ph/' } });
          if (!res.ok()) continue;
          const dest = path.join(MIRROR, local);
          fs.mkdirSync(path.dirname(dest), { recursive: true });
          fs.writeFileSync(dest, await res.body());
          assets[url] = local;
          saved = true;
          ok++;
        } catch {
          await sleep(700 * attempt);
        }
      }
      if (!saved) { fail++; console.log('FAILED', url); }
      if ((ok + fail) % 100 === 0) console.log('progress', ok + fail, '/', missing.length);
    }
  }

  await Promise.all(Array.from({ length: 5 }, worker));

  fs.writeFileSync(path.join(DATA, 'assets.json'), JSON.stringify(assets, null, 2));
  console.log('Downloaded:', ok, 'Failed:', fail);
  await browser.close();
})();
