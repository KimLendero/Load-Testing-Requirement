/**
 * Build a WordPress WXR (eXtended RSS) import file from the crawl data.
 * Also copies all uploads into wordpress/uploads/.
 */
const fs = require('fs');
const path = require('path');
const cheerio = require('cheerio');

const ROOT = path.join(__dirname, '..');
const MIRROR = path.join(ROOT, 'mirror');
const DATA = path.join(ROOT, 'data');
const WP = path.join(ROOT, 'wordpress');
const IMPORT = path.join(WP, 'import');

const ORIGIN = /https?:\/\/(www\.)?tacloban\.gov\.ph/gi;

function decodeEntities(s) {
  return s
    .replace(/&#8217;|&#8216;|&rsquo;|&lsquo;/g, "'")
    .replace(/&#8220;|&#8221;|&ldquo;|&rdquo;/g, '"')
    .replace(/&#8211;|&ndash;/g, '-')
    .replace(/&#8212;|&mdash;/g, '-')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&nbsp;/g, ' ');
}

function cdata(s) {
  return '<![CDATA[' + String(s).replace(/]]>/g, ']]]]><![CDATA[>') + ']]>';
}

function escAttr(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function slugFromUrl(url) {
  const u = new URL(url);
  let p = decodeURIComponent(u.pathname).replace(/\/+$/, '');
  p = p.split('/').pop() || 'home';
  p = p
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .toLowerCase();
  return p || 'post';
}

function cleanContent(html, url) {
  if (!html) return '';
  const $ = cheerio.load('<div id="tacloban-root">' + html + '</div>', null, false);
  const $root = $('#tacloban-root');

  $root.find('script, style, noscript, link, meta').remove();
  $root.find('form').remove();
  $root.find('.entry-meta, .entry-header, .entry-footer').remove();

  // EmbedPress serves PDFs through admin-ajax. Point straight at the PDF so
  // the file works without the plugin.
  $root.find('iframe[src*="admin-ajax.php"]').each((_, el) => {
    try {
      const src = $(el).attr('src');
      const u = new URL(src, 'https://tacloban.gov.ph');
      const file = u.searchParams.get('file');
      if (file) {
        const f = new URL(file);
        $(el).attr('src', f.pathname + f.search);
      }
    } catch { /* leave as-is */ }
  });

  // Rewrite absolute internal URLs to root-relative paths.
  $root.find('[href],[src],[poster],[data-src],[data-bg]').each((_, el) => {
    const $el = $(el);
    for (const attr of ['href', 'src', 'poster', 'data-src', 'data-bg']) {
      let v = $el.attr(attr);
      if (!v) continue;
      v = v.replace(ORIGIN, '').replace(/^\/\/(www\.)?tacloban\.gov\.ph/i, '');
      $el.attr(attr, v);
    }
  });

  // srcset contains a list of URLs with descriptors.
  $root.find('[srcset]').each((_, el) => {
    let v = $(el).attr('srcset') || '';
    v = v.replace(ORIGIN, '').replace(/\/\/(www\.)?tacloban\.gov\.ph/gi, '');
    $(el).attr('srcset', v);
  });

  // Inline styles and JSON-ish attributes.
  $root.find('*').each((_, el) => {
    for (const [name, value] of Object.entries(el.attribs || {})) {
      if (typeof value === 'string' && /tacloban\.gov\.ph/i.test(value)) {
        $(el).attr(name, value.replace(ORIGIN, '').replace(/\/\/(www\.)?tacloban\.gov\.ph/gi, ''));
      }
    }
  });

  // Remove "continue reading" links if an excerpt slipped through.
  $root.find('a.moretag').each((_, a) => {
    const $a = $(a);
    $a.replaceWith($a.text());
  });

  return $root.html().trim();
}

function textSummary(html, words = 40) {
  const $ = cheerio.load('<div>' + html + '</div>', null, false);
  const text = $('div').first().text().replace(/\s+/g, ' ').trim();
  return text.split(' ').slice(0, words).join(' ') + (text.split(' ').length > words ? '…' : '');
}

function toWpDate(value, fallback) {
  const d = value ? new Date(value) : (fallback ? new Date(fallback) : new Date());
  if (isNaN(d.getTime())) return toWpDate('', fallback);
  return d;
}

function fmtLocal(d) {
  const pad = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function fmtGmt(d) {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

function rfcDate(d) {
  return d.toUTCString();
}

function main() {
  const pages = JSON.parse(fs.readFileSync(path.join(DATA, 'pages.json'), 'utf8'));
  const postSitemap = fs.readFileSync(path.join(MIRROR, 'wp-sitemap-posts-post-1.xml'), 'utf8');
  const pageSitemap = fs.readFileSync(path.join(MIRROR, 'wp-sitemap-posts-page-1.xml'), 'utf8');
  const key = (u) => u.toLowerCase().replace(/\/$/, '') + '/';
  const postUrls = new Set([...postSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => key(m[1])));
  const pageUrls = new Set([...pageSitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => key(m[1])));

  fs.mkdirSync(IMPORT, { recursive: true });

  const items = [];
  let skipped = 0;
  const seenUrls = new Set();

  for (const p of pages) {
    if (seenUrls.has(p.url)) { skipped++; continue; }
    seenUrls.add(p.url);
    const u = new URL(p.url);
    const pathname = u.pathname.replace(/\/$/, '') + '/';
    if (p.is404) { skipped++; continue; }
    if (u.search) { skipped++; continue; }
    if (['/feed/', '/'].includes(u.pathname)) { skipped++; continue; }
    if (/\/(category|tag|author|page)\//.test(u.pathname)) { skipped++; continue; }

    const isPost = postUrls.has(key(p.url));
    const isPage = pageUrls.has(key(p.url));
    if (!isPost && !isPage) { skipped++; continue; }

    const content = cleanContent(p.content || '', p.url);
    const date = toWpDate(p.published, p.modified || null);
    const bodyClass = p.bodyClass || '';
    const catSlugs = [...bodyClass.matchAll(/\bcategory-([a-z0-9-]+)\b/g)].map(m => m[1]);
    const tagSlugs = [...bodyClass.matchAll(/\btag-([a-z0-9-]+)\b/g)].map(m => m[1]);

    items.push({
      url: p.url,
      pathname,
      type: isPost ? 'post' : 'page',
      title: decodeEntities(p.title || p.documentTitle || 'Untitled'),
      slug: slugFromUrl(p.url),
      content,
      excerpt: textSummary(content),
      date,
      author: (p.author || 'admin').toLowerCase().replace(/\s+/g, ''),
      categories: [...new Set([...catSlugs, ...(p.categories || []).map(c => c.toLowerCase().replace(/\s+/g, '-'))])],
      tags: [...new Set([...tagSlugs, ...(p.tags || []).map(t => t.toLowerCase().replace(/\s+/g, '-'))])],
      description: p.description || '',
      ogImage: p.ogImage || '',
    });
  }

  // Map post slugs to a local featured image so the homepage cards look like
  // the live site.
  const featured = {};
  for (const item of items) {
    let img = item.ogImage;
    if (!img) {
      const m = item.content.match(/<img[^>]+src="([^"]+)"/i);
      if (m) img = m[1];
    }
    if (!img || !/\/wp-content\/uploads\//.test(img)) continue;
    const pathname = img.replace(/^https?:\/\/(www\.)?tacloban\.gov\.ph/i, '').replace(/[?#].*$/, '');
    if (!fs.existsSync(path.join(MIRROR, pathname.replace(/^\/+/, '')))) continue;
    featured[item.slug] = pathname;
  }
  fs.mkdirSync(path.join(WP, 'mu-plugins', 'tacloban-clone'), { recursive: true });
  fs.writeFileSync(path.join(WP, 'mu-plugins', 'tacloban-clone', 'featured-images.json'), JSON.stringify(featured, null, 2));

  const catNames = {
    news: 'News',
    'mayors-corner': "Mayor's Corner",
    tourism: 'Tourism',
    awards: 'Awards',
    cio: 'CIO',
    peso: 'PESO',
  };

  const categories = [...new Set(items.flatMap(i => i.categories))].filter(Boolean);
  const tags = [...new Set(items.flatMap(i => i.tags))].filter(Boolean);

  const out = [];
  out.push('<?xml version="1.0" encoding="UTF-8" ?>');
  out.push('<rss version="2.0"');
  out.push('  xmlns:excerpt="http://wordpress.org/export/1.2/excerpt/"');
  out.push('  xmlns:content="http://purl.org/rss/1.0/modules/content/"');
  out.push('  xmlns:wfw="http://wellformedweb.org/CommentAPI/"');
  out.push('  xmlns:dc="http://purl.org/dc/elements/1.1/"');
  out.push('  xmlns:wp="http://wordpress.org/export/1.2/">');
  out.push('<channel>');
  out.push('  <title>City of Tacloban</title>');
  out.push('  <link>http://localhost</link>');
  out.push('  <description>City Government of Tacloban clone</description>');
  out.push('  <pubDate>' + rfcDate(new Date()) + '</pubDate>');
  out.push('  <language>en-PH</language>');
  out.push('  <wp:wxr_version>1.2</wp:wxr_version>');
  out.push('  <wp:base_site_url>http://localhost</wp:base_site_url>');
  out.push('  <wp:base_blog_url>http://localhost</wp:base_blog_url>');
  out.push('  <wp:author><wp:author_id>1</wp:author_id><wp:author_login>' + cdata('admin') + '</wp:author_login><wp:author_email>' + cdata('admin@example.com') + '</wp:author_email><wp:author_display_name>' + cdata('admin') + '</wp:author_display_name><wp:author_first_name>' + cdata('') + '</wp:author_first_name><wp:author_last_name>' + cdata('') + '</wp:author_last_name></wp:author>');

  categories.forEach((slug, i) => {
    out.push(`  <wp:category><wp:term_id>${100 + i}</wp:term_id><wp:category_nicename>${cdata(slug)}</wp:category_nicename><wp:category_parent>${cdata('')}</wp:category_parent><wp:cat_name>${cdata(catNames[slug] || slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()))}</wp:cat_name></wp:category>`);
  });
  tags.forEach((slug, i) => {
    out.push(`  <wp:tag><wp:term_id>${500 + i}</wp:term_id><wp:tag_slug>${cdata(slug)}</wp:tag_slug><wp:tag_name>${cdata(slug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()))}</wp:tag_name></wp:tag>`);
  });

  let id = 1000;
  for (const item of items) {
    id++;
    out.push('  <item>');
    out.push('    <title>' + cdata(item.title) + '</title>');
    out.push('    <link>http://localhost' + item.pathname + '</link>');
    out.push('    <pubDate>' + rfcDate(item.date) + '</pubDate>');
    out.push('    <dc:creator>' + cdata(item.author || 'admin') + '</dc:creator>');
    out.push('    <guid isPermaLink="false">http://localhost/?p=' + id + '</guid>');
    out.push('    <description></description>');
    out.push('    <content:encoded>' + cdata(item.content) + '</content:encoded>');
    out.push('    <excerpt:encoded>' + cdata(item.excerpt) + '</excerpt:encoded>');
    out.push('    <wp:post_id>' + id + '</wp:post_id>');
    out.push('    <wp:post_date>' + cdata(fmtLocal(item.date)) + '</wp:post_date>');
    out.push('    <wp:post_date_gmt>' + cdata(fmtGmt(item.date)) + '</wp:post_date_gmt>');
    out.push('    <wp:comment_status>' + cdata('closed') + '</wp:comment_status>');
    out.push('    <wp:ping_status>' + cdata('closed') + '</wp:ping_status>');
    out.push('    <wp:post_name>' + cdata(item.slug) + '</wp:post_name>');
    out.push('    <wp:status>' + cdata('publish') + '</wp:status>');
    out.push('    <wp:post_parent>0</wp:post_parent>');
    out.push('    <wp:menu_order>0</wp:menu_order>');
    out.push('    <wp:post_type>' + cdata(item.type) + '</wp:post_type>');
    out.push('    <wp:post_password>' + cdata('') + '</wp:post_password>');
    out.push('    <wp:is_sticky>0</wp:is_sticky>');
    for (const c of item.categories) {
      out.push(`    <category domain="category" nicename="${escAttr(c)}">${cdata(catNames[c] || c)}</category>`);
    }
    for (const t of item.tags) {
      out.push(`    <category domain="post_tag" nicename="${escAttr(t)}">${cdata(t)}</category>`);
    }
    out.push('  </item>');
  }

  out.push('</channel>');
  out.push('</rss>');
  fs.writeFileSync(path.join(IMPORT, 'tacloban-content.xml'), out.join('\n'), 'utf8');

  // Copy uploads (images, PDFs) into the WordPress tree.
  const srcUploads = path.join(MIRROR, 'wp-content', 'uploads');
  const dstUploads = path.join(WP, 'uploads');
  if (fs.existsSync(srcUploads)) {
    fs.cpSync(srcUploads, dstUploads, { recursive: true });
  }

  // Copy the assets the setup plugin references into uploads/clone/.
  const cloneDir = path.join(dstUploads, 'clone');
  fs.mkdirSync(path.join(cloneDir, 'hero'), { recursive: true });
  fs.mkdirSync(path.join(cloneDir, 'awards'), { recursive: true });

  const copy = (src, dst) => {
    const from = path.join(MIRROR, src);
    const to = path.join(cloneDir, dst);
    if (fs.existsSync(from)) {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.copyFileSync(from, to);
      return true;
    }
    console.warn('missing clone asset:', src);
    return false;
  };

  copy('wp-content/uploads/2026/05/tac-logo.png', 'tac-logo.png');
  copy('wp-content/uploads/2025/10/npc.png', 'npc.png');
  copy('wp-content/uploads/2025/10/RegistrationCert-1.pdf', 'npc-registration.pdf');
  copy('wp-content/uploads/2025/05/httpstacloban.gov_.ph_-7.png', 'poster.png');

  const heroes = [
    '2024/11/photo_2024-11-14_14-31-00-3.jpg',
    '2025/03/photo_6075861226451223868_y.jpg',
    '2025/03/313974281_563658665765938_8259986900927131278_n.jpg',
    '2025/03/dji_fly_20230501_180120_360_1682935474954_photo-2-scaled.jpg',
    '2025/03/dji_fly_20231022_053604_173_1697924339132_photo-1-scaled.jpg',
    '2025/03/dji_fly_20240629_191320_0_1719662094555_photo-scaled.jpeg',
  ];
  heroes.forEach((file, i) => copy('wp-content/uploads/' + file, `hero/hero-${i + 1}.jpg`));

  const awards = [
    ['2026/12/Bida-Solusyon-Covid_nb-180x160.png', 'bida-solusyon.png'],
    ['2026/12/Lupong-Tagapamayapa-Incentive-Awards_nb-180x160.png', 'lupong-tagapamayapa.png'],
    ['2026/12/Healthy-Pilipinas-Awards_nb-180x160.png', 'healthy-pilipinas.png'],
    ['2026/12/Seal-of-Good-Housekeeping_nb-180x160.png', 'seal-good-housekeeping.png'],
    ['2026/12/Seal-of-Child-Friendly-Local-Governance_nb-180x160.png', 'seal-child-friendly.png'],
    ['2026/12/Seal-of-Good-Local-Governance-Incentive-Fund_nb-180x160.png', 'seal-good-local-governance-fund.png'],
    ['2026/12/Seal-of-Good-Local-Governance_nb-180x160.png', 'seal-good-local-governance.png'],
    ['2026/12/Anti-Drug-Abuse-Council_nb-1-180x160.png', 'anti-drug-abuse-council.png'],
    ['2026/12/Cities-and-Municipalities-Competitiveness-Index_nb-180x160.png', 'cmci.png'],
  ];
  awards.forEach(([src, dst]) => copy('wp-content/uploads/' + src, 'awards/' + dst));

  console.log(`WXR items: ${items.length} (posts: ${items.filter(i => i.type === 'post').length}, pages: ${items.filter(i => i.type === 'page').length})`);
  console.log(`Skipped: ${skipped}`);
  console.log(`Categories: ${categories.join(', ')}`);
  console.log(`Tags: ${tags.join(', ')}`);
  console.log('Wrote', path.join(IMPORT, 'tacloban-content.xml'));
}

main();


