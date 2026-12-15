/**
 * Sanity-check the generated WXR and its local media references.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const WXR = path.join(ROOT, 'wordpress', 'import', 'tacloban-content.xml');
const UPLOADS = path.join(ROOT, 'wordpress', 'uploads');

const xml = fs.readFileSync(WXR, 'utf8');
const items = [...xml.matchAll(/<item>[\s\S]*?<\/item>/g)].map(m => m[0]);
const countType = (t) => items.filter(i => i.includes(`<wp:post_type><![CDATA[${t}]]></wp:post_type>`)).length;

const titles = items.map(i => (i.match(/<title><!\[CDATA\[([\s\S]*?)\]\]><\/title>/) || [])[1] || '');
const emptyContent = items.filter(i => {
  const m = i.match(/<content:encoded><!\[CDATA\[([\s\S]*?)\]\]><\/content:encoded>/);
  return !m || !m[1].replace(/\s+/g, '').length;
}).length;

const refs = [...xml.matchAll(/\/wp-content\/uploads\/[^"'<>\\\s)]+/g)]
  .map(m => m[0].replace(/&amp;/g, '&').replace(/[\]\[]+$/, ''));
const unique = [...new Set(refs)];
const missing = unique.filter(r => !fs.existsSync(path.join(UPLOADS, r.replace(/^\/wp-content\/uploads\//, ''))));

console.log('WXR items:', items.length);
console.log('  posts:', countType('post'), 'pages:', countType('page'));
console.log('  empty content items:', emptyContent);
console.log('  duplicate titles:', titles.length - new Set(titles).size);
console.log('upload refs:', unique.length, 'missing files:', missing.length);
for (const m of missing.slice(0, 20)) console.log('  MISSING', m);
