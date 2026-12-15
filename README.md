# Tacloban.gov.ph Clone (Load Testing Project)

A school-project clone of **https://tacloban.gov.ph/** in two forms:

1. **Static mirror** (`mirror/`) - captured pages and assets, ready for **Cloudflare Workers** and load testing.
2. **WordPress clone** (`wordpress/`) - the official **GWT WordPress theme** (v25.5.2), a WXR content import, media, and a one-time setup plugin that recreates the site's menus, widgets, logo and homepage slider.

> This is an educational clone. All content belongs to the City Government of Tacloban. Do not present it as the official website.

## Status

| Check | Result |
|---|---|
| HTML pages/archives captured | 183 |
| Internal links/assets verified | 0 broken references |
| WordPress import | 56 posts + 77 pages, valid WXR 1.2 |
| Media references in WXR | 3,450, 0 missing locally |
| Visual QA | live vs mirror screenshots in `qa/` |
| Workers dry-run | Wrangler reads the asset directory successfully |
| Git repository | 394 files, about 27.5 MB |

## What was captured

- **56 posts** and **77 pages** (plus the blog home) - everything public in `wp-sitemap.xml`.
- Category, tag and author archives, including pagination (183 HTML documents in total).
- Rendered HTML (JavaScript executed via Playwright/Chromium), so widget and slider markup is included.
- **3,700+ assets**: CSS, JavaScript, images, fonts and linked PDFs/documents.
- The standard Philippine government footer from `gwhs.i.gov.ph`, snapshotted locally.
- Live-site visual QA screenshots in `qa/`.

Raw data lives in `data/` (`pages.json`, `assets.json`, sitemaps). The crawl is a snapshot, not a live sync.

> The mirror keeps the full PDF library (about 690 MB) for fidelity, but `mirror/.assetsignore` excludes PDFs from the Cloudflare Workers upload. They remain in `wordpress/uploads/` for the WordPress clone.

## Git repository note

The media library is **not committed** to keep the repo small:

- `mirror/wp-content/uploads/` - about 880 MB of images and PDFs
- `wordpress/uploads/` - the same media for WordPress

The repo still contains all HTML, CSS, JS, the theme, the WXR import, and the build scripts (about 27.5 MB).

To restore the media after cloning:

1. Copy `mirror/wp-content/uploads/` from the original working folder, or zip it and attach it to the repository's **Releases** page.
2. Extract it so the files land in `mirror/wp-content/uploads/`.
3. Run `npm run build:wordpress` to copy the media into `wordpress/uploads/` and regenerate the WXR.

If you have the original working folder, simply keep it - the media is already there.

## Quick start

```powershell
cd C:\Users\music\Documents\load-testing-clone
npm install
npm run serve
```

Open **http://localhost:8080**.

If port 8080 is busy:

```powershell
$env:PORT=8081
npm run serve
```

The mirror uses root-relative URLs, so it works at a domain root. Directory-style URLs (`/departments/`) resolve to `/departments/index.html`.

## 1. Static mirror (recommended load-testing target)

### Deploy to Cloudflare Workers

```powershell
cd cloudflare
npm install
npx wrangler login
npm run deploy
```

`cloudflare/wrangler.jsonc` publishes `../mirror` as Workers static assets:

- `html_handling: auto-trailing-slash`
- `not_found_handling: 404-page`
- caching rules from `mirror/_headers`
- legacy WordPress paths redirected to 404 by `mirror/_redirects`
- `mirror/.assetsignore` keeps the PDF library out of the upload

After deploy, Wrangler prints a `*.workers.dev` URL. Use that as your load-test target.

### Rebuilding the snapshot

```powershell
npm run urls             # fetch the sitemap URL list (only needed on a fresh checkout)
npm run crawl            # Playwright crawl (about 10-20 minutes)
npm run footer           # snapshot gwhs.i.gov.ph footer
npm run build:mirror     # rewrite URLs, strip trackers, add 404/headers
```

Crawl politely: the script waits about 0.7 s between pages and retries on DNS/network errors.

## 2. WordPress clone

### Requirements

- WordPress 6.x
- PHP 8.0+ (PHP 8.2 recommended), MySQL/MariaDB
- LocalWP, XAMPP, Laragon, or a PHP host

### Install

1. Create a fresh WordPress install.
2. Copy the theme:
   `wordpress/themes/gwt-wordpress/` to `wp-content/themes/gwt-wordpress/`
3. Copy the media:
   `wordpress/uploads/*` to `wp-content/uploads/`
4. Copy the setup plugin:
   `wordpress/mu-plugins/tacloban-clone-setup.php` and
   `wordpress/mu-plugins/tacloban-clone/` to `wp-content/mu-plugins/`
5. In **Appearance > Themes**, activate **GWT-Wordpress 25.5.2**.
6. Install the **WordPress Importer** plugin (**Tools > Import > WordPress**), then import
   `wordpress/import/tacloban-content.xml`.
7. Open **WP Admin > Dashboard** once. The mu-plugin runs automatically and configures:
   - site title/tagline, timezone, permalinks (`/%postname%/`)
   - GWT theme options (logo, agency name/tagline, navy header, link colors)
   - the **Topbar Left** menu (City Government, Business, Tourism, BAC, Downloadable)
   - the Philippine Standard Time widget, award carousel, NPC footer badge
   - six homepage slider posts from the captured hero images
8. Visit **Settings > Permalinks** and click **Save** once if any page 404s.

### Notes

- Content is imported with **root-relative** image URLs (`/wp-content/uploads/...`). Keep WordPress at the domain root, or run a search-replace if you install it in a subfolder.
- The live site uses **Smart Slider 3** and **MetaSlider**; those plugins are not bundled. The theme's built-in **Orbit** slider and a lightweight CSS award marquee are used instead, so the clone is visually close but not pixel-identical in those two areas.
- The theme package supplied is **25.5.2**; the live site currently runs **26.0.0**. The layout and template structure are the same.
- `blog_public` is set to `0` so search engines ignore the clone.

`dist/wordpress-core.zip` contains the theme, mu-plugin and WXR import for easy upload. It is excluded from Git; run `npm run build:wordpress` and zip the `wordpress/` folder if you need a fresh copy.

## Important: WordPress on Cloudflare Workers

Cloudflare Workers run JavaScript/WASM and **cannot execute PHP**, so a normal WordPress install cannot be hosted directly on Workers static assets.

Use one of these:

| Goal | Recommended setup |
|---|---|
| Load-test the cloned pages | Deploy `mirror/` to Workers (this repo) |
| Run the WordPress clone | LocalWP/XAMPP or any PHP+MySQL host; put Cloudflare (CDN/proxy) in front if needed |
| WordPress fully on Cloudflare | Cloudflare **Containers** running a PHP + MySQL/MariaDB image (advanced, not free-tier friendly) |
| Headless WordPress | WordPress REST API on a PHP host + a separate Workers front end |

For the school deliverable, the static mirror on Workers is the load-test target, while WordPress demonstrates the CMS/content workflow.

## Folder layout

```text
mirror/                     static clone (deploy this to Workers)
  _clone/                   local PST clock + helper CSS
  _gov/                     local snapshot of the government footer
  _headers, _redirects      Cloudflare assets config
  .assetsignore             excludes PDFs from the Workers upload
  wp-content/               captured theme, plugin and upload assets
  <page>/index.html         every captured page

wordpress/
  themes/gwt-wordpress/     official GWT theme (25.5.2)
  mu-plugins/               one-time setup plugin + site CSS
  uploads/                  all media, ready to copy into wp-content/uploads
  import/tacloban-content.xml   WXR import (pages + posts)

cloudflare/                 Wrangler config for Workers static assets
loadtest/k6.js              k6 load-test script
data/                       crawl metadata (pages.json, assets.json, sitemaps)
scripts/                    crawler, builders, preview server, QA tools
qa/                         live-vs-mirror screenshots (not committed)
```

## Load-testing tips

- Warm the Worker/CDN cache before measuring; first requests populate Cloudflare's edge cache.
- Test a mix of heavy pages (`/`, `/departments/`, `/full-disclosure-board/`, a news post) and static assets.
- Exclude `/wp-admin`, `/wp-login.php` and form submissions from load tests.
- Add a small `User-Agent` identifying your test; avoid hammering the real `tacloban.gov.ph`.
- If you use k6/Artillery/JMeter, point it at the Workers URL, not the live government site.

```powershell
npm run serve
k6 run loadtest/k6.js

# or against the deployed Worker
k6 run -e BASE_URL=https://your-worker.workers.dev loadtest/k6.js
```

## Attribution

Source: **City Government of Tacloban** - https://tacloban.gov.ph/
Theme: **GWT-Wordpress** by iGovPhil (MIT License).
This repository is a non-commercial academic exercise.

