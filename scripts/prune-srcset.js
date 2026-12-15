/**
 * Remove srcset candidates that point to missing local files (usually
 * WordPress thumbnail sizes that were never generated on the live site).
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const MIRROR = path.join(__dirname, '..', 'mirror');

function exists(ref) {
  try {
    const p = decodeURIComponent(ref.split(/[?#]/)[0]).replace(/^\/+/, '');
    return fs.existsSync(path.join(MIRROR, p));
  } catch { return false; }
}

function walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (['_ext', '_gov', '_clone'].includes(e.name)) continue;
      walk(f);
    } else if (e.name.endsWith('.html')) {
      const html = fs.readFileSync(f, 'utf8');
      if (!html.includes('srcset=')) continue;
      const $ = cheerio.load(html);
      let changed = false;
      $('[srcset]').each((_, el) => {
        const original = $(el).attr('srcset') || '';
        const kept = original.split(',').map(s => s.trim()).filter(Boolean).filter(part => {
          const url = part.split(/\s+/)[0];
          return !url.startsWith('/') || exists(url);
        });
        if (kept.length !== original.split(',').map(s => s.trim()).filter(Boolean).length) {
          changed = true;
          if (kept.length) $(el).attr('srcset', kept.join(', '));
          else $(el).removeAttr('srcset');
        }
      });
      if (changed) fs.writeFileSync(f, $.html());
    }
  }
}

walk(MIRROR);
console.log('srcset cleanup done');
