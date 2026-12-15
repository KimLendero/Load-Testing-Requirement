/**
 * Turn the raw crawl into a deployable static mirror:
 * - rewrites tacloban.gov.ph URLs to root-relative paths
 * - localizes captured third-party assets
 * - strips trackers and WordPress admin/AJAX scripts
 * - adds local clone helpers, 404 page and Cloudflare headers
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const ROOT = path.join(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');

const assets = JSON.parse(fs.readFileSync(path.join(DATA, 'assets.json'), 'utf8'));
const assetMap = new Map();
for (const [url, local] of Object.entries(assets)) {
  assetMap.set(url, local);
  try {
    const u = new URL(url);
    assetMap.set('//' + u.host + u.pathname, local);
    assetMap.set('https://' + u.host + u.pathname, local);
    assetMap.set('http://' + u.host + u.pathname, local);
  } catch { /* ignore */ }
}

function localFor(url) {
  const clean = url.replace(/[?#].*$/, '');
  return assetMap.get(clean) || assetMap.get(clean.replace(/^https?:/, '')) || null;
}

function rewriteUrls(str) {
  let out = str;
  // Same-origin absolute URLs become root-relative.
  out = out.replace(/https?:\/\/(www\.)?tacloban\.gov\.ph/gi, '');
  out = out.replace(/\/\/(www\.)?tacloban\.gov\.ph/gi, '');
  // Escaped variants inside inline JSON/JS.
  out = out.replace(/https?:\\\/\\\/(www\.)?tacloban\.gov\.ph/gi, '');
  // Localize captured external assets.
  out = out.replace(/(?:https?:)?\/\/[^\s"'<>()]+/g, (match) => {
    const local = localFor(match);
    if (local) return '/' + local.replace(/\\/g, '/');
    return match;
  });
  return out;
}

const stripSelectors = [
  'script[src*="connect.facebook.net"]',
  'script[src*="visitors-traffic-real-time-statistics"]',
  'script[src*="wp-emoji-release"]',
  'script[src*="heartbeat.min.js"]',
  'script[src*="embedpress"]',
  'script[src*="google-analytics"]',
  'script[src*="googletagmanager"]',
  'script[src*="doubleclick"]',
  'script[src*="gwhs.i.gov.ph/pst"]',
  'script[src*="gwhs.i.gov.ph/gwt-footer"]',
  'script#gwt-footer-jsdk',
  'script#gwt-pst-jsdk',
  'script#gwt-pst-jsonp-time',
  'script#wp-emoji',
  'script#ahc_front_js-js',
  'script#heartbeat-js',
  'script#embedpress-front-js',
  'link[rel="EditURI"]',
  'link[rel="wlwmanifest"]',
  'link[rel="shortlink"]',
  'link[rel="alternate"][type="application/json"]',
  'link[href*="xmlrpc.php"]',
  'link[href*="wp-json"]',
  'link#admin-bar-css',
  'script#admin-bar-js',
  'link[type="application/rss+xml"]',
  'a[href$="/feed/"]',
  'a[href*="/comments/feed/"]',
];

function processHtml(file) {
  const rel = path.relative(MIRROR, file).replace(/\\/g, '/');
  let html = fs.readFileSync(file, 'utf8');
  const $ = cheerio.load(html);

  for (const sel of stripSelectors) {
    $(sel).remove();
  }

  $('script').each((_, el) => {
    const text = ($(el).html() || '') + ' ' + ($(el).attr('src') || '');
    if (/gwt-footer\/footer\.js|gwhs\.i\.gov\.ph\/pst|google-analytics|googletagmanager|fbq\(|visitors-traffic|heartbeatSettings|eplocalize|ahc_ajax_front|admin-ajax\.php/i.test(text)) {
      $(el).remove();
    }
  });

  // Remove Facebook SDK leftovers injected into the rendered DOM.
  $('#fb-root').remove();
  $('style').each((_, el) => {
    const css = $(el).html() || '';
    if (/fb_dialog|connect\.facebook\.net/i.test(css)) $(el).remove();
  });

  // EmbedPress PDFs are served via admin-ajax on the live site; point the
  // iframe straight at the captured PDF instead.
  $('iframe[src*="admin-ajax.php"]').each((_, el) => {
    try {
      const src = $(el).attr('src');
      const u = new URL(src, 'https://tacloban.gov.ph');
      const file = u.searchParams.get('file');
      if (file) {
        const f = new URL(file);
        $(el).attr('src', f.pathname + f.search);
      }
    } catch { /* ignore */ }
  });

  // Point the standard government footer at the local snapshot.
  $('iframe#footer-gwt-frame').attr('src', '/_gov/gwhs.i.gov.ph/gwt-footer/footer-source.html');
  $('iframe[src*="gwhs.i.gov.ph/gwt-footer"]').attr('src', '/_gov/gwhs.i.gov.ph/gwt-footer/footer-source.html');

  // Original site declares the admin bar styles even for anonymous users.
  $('html').removeClass('wp-toolbar');

  if ($('head link[href="/_clone/clone.css"]').length === 0) {
    $('head').append('<link rel="stylesheet" href="/_clone/clone.css" />');
  }
  if ($('body script[src="/_clone/clone.js"]').length === 0) {
    $('body').append('<script src="/_clone/clone.js" defer></script>');
  }

  let out = $.html();
  out = rewriteUrls(out);
  // A bare "https://tacloban.gov.ph" becomes an empty href after rewriting.
  out = out.replace(/href=(["'])["']/g, 'href="/"');
  fs.writeFileSync(file, out);
  return rel;
}

function processCss(file) {
  let css = fs.readFileSync(file, 'utf8');
  css = rewriteUrls(css);
  fs.writeFileSync(file, css);
}

function walk(dir, ext, fn) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '_ext' || entry.name === '_gov' || entry.name === '_clone') continue;
      walk(full, ext, fn);
    } else if (entry.name.toLowerCase().endsWith(ext)) {
      fn(full);
    }
  }
}

function find404() {
  try {
    const pages = JSON.parse(fs.readFileSync(path.join(DATA, 'pages.json'), 'utf8'));
    const notFound = pages.find(p => p.is404);
    if (notFound) {
      const u = new URL(notFound.url);
      let rel = decodeURIComponent(u.pathname);
      if (rel.endsWith('/')) rel += 'index.html';
      const src = path.join(MIRROR, rel);
      if (fs.existsSync(src)) {
        fs.copyFileSync(src, path.join(MIRROR, '404.html'));
        return true;
      }
    }
  } catch { /* ignore */ }
  return false;
}

function main() {
  let count = 0;
  walk(MIRROR, '.html', (f) => { processHtml(f); count++; });
  walk(MIRROR, '.css', processCss);

  fs.mkdirSync(path.join(MIRROR, '_clone'), { recursive: true });

  fs.writeFileSync(path.join(MIRROR, '_clone', 'clone.js'), `(function () {
  'use strict';
  // Philippine Standard Time clock (the original loads this from gwhs.i.gov.ph).
  function startClock() {
    var el = document.getElementById('pst-time');
    if (!el || typeof Intl === 'undefined') return;
    var fmt = new Intl.DateTimeFormat('en-PH', {
      timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: '2-digit',
      year: 'numeric', hour: 'numeric', minute: '2-digit', second: '2-digit', hour12: true
    });
    var tick = function () { el.textContent = fmt.format(new Date()); };
    tick();
    setInterval(tick, 1000);
  }
  // Some snapshots kept a stale iframe URL; normalize it.
  function fixFooter() {
    var frame = document.getElementById('footer-gwt-frame');
    if (frame && frame.src.indexOf('gwhs.i.gov.ph') !== -1) frame.src = '/_gov/gwhs.i.gov.ph/gwt-footer/footer-source.html';
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', function () { startClock(); fixFooter(); });
  } else { startClock(); fixFooter(); }
})();
`, 'utf8');

  fs.writeFileSync(path.join(MIRROR, '_clone', 'clone.css'), `/* Clone helper styles */
#wpadminbar { display: none !important; }
html { margin-top: 0 !important; }
body { overflow-x: hidden; }
img { max-width: 100%; }
`, 'utf8');

  fs.writeFileSync(path.join(MIRROR, '_headers'), `/*
  X-Frame-Options: SAMEORIGIN
  Referrer-Policy: strict-origin-when-cross-origin
  X-Content-Type-Options: nosniff

/wp-content/*
  Cache-Control: public, max-age=31536000, immutable

/wp-includes/*
  Cache-Control: public, max-age=31536000, immutable

/_ext/*
  Cache-Control: public, max-age=31536000, immutable

/_clone/*
  Cache-Control: public, max-age=86400
`, 'utf8');

  fs.writeFileSync(path.join(MIRROR, '_redirects'), `# Keep old WordPress-style paths working in the static mirror.
/wp-login.php            /404.html  302
/wp-admin/*              /404.html  302
/xmlrpc.php              /404.html  302
`, 'utf8');

  if (!find404()) {
    fs.writeFileSync(path.join(MIRROR, '404.html'), `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found | City of Tacloban</title><style>body{font-family:Arial,sans-serif;background:#021d49;color:#fff;text-align:center;padding:80px 20px}a{color:#b3cde0}</style></head><body><h1>Page not found</h1><p>The page you are looking for does not exist in this clone.</p><p><a href="/">Return to the homepage</a></p></body></html>`);
  }

  console.log(`Processed ${count} HTML pages and rewrote CSS/assets.`);
}

main();


