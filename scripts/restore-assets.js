const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';
const ORIGIN = 'https://tacloban.gov.ph';
const CONCURRENCY = 8;
const EXTENSIONS = /\.(jpe?g|png|gif|webp|svg|ico|bmp|css|js|woff2?|ttf|eot|otf|pdf|docx?|xlsx?|pptx?|zip|mp4|mp3)$/i;
const REF_RE = /\/(?:wp-content|wp-includes)\/[^\s"'<>()\\]+/g;

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, out);
    else if (/\.(html|css|xml)$/i.test(entry.name)) out.push(file);
  }
  return out;
}

function decodePath(ref) {
  try { return decodeURIComponent(ref); } catch { return ref; }
}

function safeLocalPath(decoded) {
  const rel = decoded.replace(/^\/+/, '');
  const dest = path.resolve(MIRROR, rel);
  if (!dest.startsWith(MIRROR + path.sep)) return null;
  return dest;
}

function remoteUrl(decoded) {
  const rel = decoded.replace(/^\/+/, '');
  return ORIGIN + '/' + rel.split('/').map(segment => encodeURIComponent(segment)).join('/');
}

async function download(url, dest) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, {
        redirect: 'follow',
        headers: { 'user-agent': UA, referer: ORIGIN + '/' },
        signal: AbortSignal.timeout(90000),
      });
      if (!res.ok) continue;
      const body = Buffer.from(await res.arrayBuffer());
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.writeFileSync(dest, body);
      return true;
    } catch {
      await new Promise(resolve => setTimeout(resolve, 700 * attempt));
    }
  }
  return false;
}

(async () => {
  const refs = new Map();
  for (const file of walk(MIRROR)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(REF_RE)) {
      const clean = match[0].split('#')[0].split('?')[0].replace(/[\]\[]+$/, '');
      if (!EXTENSIONS.test(clean)) continue;
      const decoded = decodePath(clean);
      const dest = safeLocalPath(decoded);
      if (!dest) continue;
      refs.set(dest, decoded);
    }
  }

  const missing = [...refs].filter(([dest]) => !fs.existsSync(dest));
  console.log('References:', refs.size, 'Missing:', missing.length);
  if (!missing.length) return;

  const failed = [];
  let ok = 0;
  let cursor = 0;

  async function worker() {
    while (cursor < missing.length) {
      const [dest, decoded] = missing[cursor++];
      const url = remoteUrl(decoded);
      const saved = await download(url, dest);
      if (saved) {
        ok++;
      } else {
        failed.push(url);
        console.log('FAILED', url);
      }
      if ((ok + failed.length) % 100 === 0) {
        console.log('Progress:', ok + failed.length, '/', missing.length);
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  console.log('Downloaded:', ok, 'Failed:', failed.length);
  if (failed.length) {
    console.log('Failed URLs:');
    for (const url of failed) console.log(url);
    process.exitCode = 1;
  }
})();
