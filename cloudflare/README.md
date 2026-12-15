# Cloudflare Workers deployment

This folder publishes the static mirror (`../mirror`) as Cloudflare Workers static assets.

## First deploy

```powershell
cd cloudflare
npm install
npx wrangler login
npm run deploy
```

Wrangler prints the deployed URL (usually `https://tacloban-clone.<account>.workers.dev`).

## Local preview

```powershell
npm run dev
```

## Configuration

- `wrangler.jsonc` — project name, compatibility date, assets directory.
- `../mirror/_headers` — cache and security headers.
- `../mirror/_redirects` — WordPress admin paths redirect to 404.
- `../mirror/.assetsignore` — excludes the ~690 MB PDF library from the upload.
  The PDFs remain on disk and in `wordpress/uploads/`; links to them return 404
  on the Workers deployment. Remove the ignore rule if you need them (and are
  within Cloudflare's per-file limits).

## Notes

- Everything is served from the domain root, because the mirror uses root-relative URLs.
- First requests warm the edge cache. Run a warm-up pass before collecting load-test numbers.
- To use a custom domain, add a route or custom domain in the Cloudflare dashboard or `wrangler.jsonc`.
- Workers static assets **do not run PHP**. For the WordPress clone, see `../wordpress/README.md`.
