/**
 * Check the static mirror for broken internal links/assets.
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const MIRROR = path.join(__dirname, '..', 'mirror');
const broken = new Map();

function exists(urlPath) {
  let p = urlPath.split('#')[0].split('?')[0];
  if (!p || p === '/') p = '/index.html';
  try { p = decodeURIComponent(p); } catch { /* keep */ }
  let file = path.join(MIRROR, p.replace(/^\/+/, ''));
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
  if (!fs.existsSync(file) && !path.extname(file)) file = path.join(file, 'index.html');
  return fs.existsSync(file);
}

function add(ref, page) {
  if (!ref || ref.startsWith('#') || /^(mailto:|tel:|javascript:|data:|https?:|\/\/)/i.test(ref)) return;
  if (!ref.startsWith('/')) return;
  if (!exists(ref)) {
    if (!broken.has(ref)) broken.set(ref, new Set());
    broken.get(ref).add(page);
  }
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['_ext', '_gov', '_clone'].includes(e.name)) continue;
      walk(f);
    } else if (e.name.endsWith('.html')) {
      const rel = '/' + path.relative(MIRROR, f).replace(/\\/g, '/');
      const $ = cheerio.load(fs.readFileSync(f, 'utf8'));
      $('[href]').each((_, el) => add($(el).attr('href'), rel));
      $('[src]').each((_, el) => add($(el).attr('src'), rel));
      $('[poster]').each((_, el) => add($(el).attr('poster'), rel));
      $('[srcset]').each((_, el) => {
        const set = ($(el).attr('srcset') || '').split(',');
        for (const part of set) add(part.trim().split(/\s+/)[0], rel);
      });
      $('style').each((_, el) => {
        const css = $(el).html() || '';
        for (const m of css.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) add(m[2], rel);
      });
    } else if (e.name.endsWith('.css')) {
      const css = fs.readFileSync(f, 'utf8');
      const rel = '/' + path.relative(MIRROR, f).replace(/\\/g, '/');
      for (const m of css.matchAll(/url\((['"]?)([^)'"]+)\1\)/g)) add(m[2], rel);
    }
  }
}

walk(MIRROR);
console.log('Broken references:', broken.size);
for (const [ref, pages] of [...broken].sort((a, b) => b[1].size - a[1].size).slice(0, 50)) {
  console.log(`${pages.size.toString().padStart(4)}  ${ref}   (e.g. ${[...pages][0]})`);
}
