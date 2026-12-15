# WordPress clone

This folder contains everything needed to rebuild tacloban.gov.ph in WordPress using the official **GWT WordPress** theme.

```
themes/gwt-wordpress/           official theme (v25.5.2)
gwt-wordpress-25.5.2.zip        original theme package
mu-plugins/tacloban-clone-setup.php
mu-plugins/tacloban-clone/      setup assets (CSS, featured image map)
uploads/                        media for wp-content/uploads
import/tacloban-content.xml     WXR import (pages + posts)
```

## Steps

1. Install WordPress 6.x on PHP 8.x + MySQL (LocalWP, XAMPP, Laragon, or a host).
2. Copy `themes/gwt-wordpress` to `wp-content/themes/`.
3. Copy the **contents** of `uploads/` into `wp-content/uploads/`.
4. Copy `mu-plugins/tacloban-clone-setup.php` and the `mu-plugins/tacloban-clone/` folder into `wp-content/mu-plugins/`.
5. Activate **GWT-Wordpress 25.5.2** under Appearance → Themes.
6. Install the WordPress Importer (Tools → Import → WordPress) and import `import/tacloban-content.xml`.
   - Tick “Download and import file attachments” only if you want WordPress to fetch remote images; the bundled uploads already cover the site, so it is not required.
7. Visit **Dashboard** once. The mu-plugin configures the theme options, menus, widgets, homepage slider and featured images.
8. Open **Settings → Permalinks** and save once if any page returns 404.

## What the setup plugin does

- Sets the site title/tagline, Asia/Manila timezone and `/%postname%/` permalinks.
- Writes the GWT theme options: logo, agency name, tagline, navy header (`#021d49`), white links, hover color.
- Creates the **Topbar Left** menu with the same tree as the live site and assigns it.
- Adds:
  - the Philippine Standard Time widget to the masthead,
  - the poster widget to the banner,
  - the award marquee to `panel-top-1`,
  - the NPC registration badge to the footer.
- Creates six `slider-image` posts from the captured hero photos.
- Attaches featured images to imported posts from `featured-images.json`.
- Prints the site's captured custom CSS (dark blue gradient, white content text, etc.).

## Limitations

- The live site uses **Smart Slider 3**, **MetaSlider**, **EmbedPress** and **Easy Fancybox**. These plugins are not bundled.
  - The homepage uses the theme's built-in Orbit slider.
  - The award carousel is a small CSS marquee.
  - PDF embeds point directly at the PDF files.
- The supplied theme is **25.5.2**; the live site uses **26.0.0**. Templates are compatible.
- Import uses root-relative URLs (`/wp-content/uploads/...`). Install WordPress at the domain root, or run a search-replace if it lives in a subfolder.
- Set `blog_public` to `0` (the setup plugin does this) so the clone is not indexed.

## Rebuilding the import

From the repository root:

```powershell
npm run build:wordpress
```

This regenerates `import/tacloban-content.xml`, copies media, and refreshes the featured-image map.
