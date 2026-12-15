/**
 * Normalize generated text files: remove BOMs and common mojibake.
 *
 * The search patterns are written as Unicode escapes so this script itself
 * stays free of the corrupted characters it repairs.
 */
const fs = require('fs');
const { execSync } = require('child_process');

const files = execSync('git ls-files -z', { encoding: 'buffer' })
  .toString('utf8')
  .split('\0')
  .filter(Boolean)
  .filter(f => /\.(html|css|js|json|xml|php|md|txt|jsonc|py|yml|yaml)$/i.test(f));

const fixes = [
  ['\u00e2\u20ac\u00a6', '\u2026'], // a-euro-ellipsis -> ellipsis
  ['\u00e2\u20ac\u2122', '\u2019'], // right single quote
  ['\u00e2\u20ac\u02dc', '\u2018'], // left single quote
  ['\u00e2\u20ac\u0153', '\u201c'], // left double quote
  ['\u00e2\u20ac\u201c', '\u2013'], // en dash
  ['\u00e2\u20ac\u201d', '\u2014'], // em dash
  ['\u00e2\u20ac\u00a2', '\u2022'], // bullet
  ['NI\uFFFDO', 'NI\u00d1O'],       // Nino
];

let changed = 0;
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8');
  const before = s;
  if (s.charCodeAt(0) === 0xFEFF) s = s.slice(1);
  for (const [from, to] of fixes) s = s.split(from).join(to);
  if (s !== before) {
    fs.writeFileSync(f, s, 'utf8');
    changed++;
    console.log('fixed', f);
  }
}
console.log('files changed:', changed);
