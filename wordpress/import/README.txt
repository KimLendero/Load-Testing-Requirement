Tacloban.gov.ph — WordPress import
==================================

File: tacloban-content.xml  (WXR 1.2)

Import with:
  Tools → Import → WordPress
  (install the "WordPress Importer" plugin first)

The XML contains all public pages and posts captured from tacloban.gov.ph.
Images and PDFs are already in ../uploads/ and are referenced with
root-relative URLs (/wp-content/uploads/...).

After import, open the WordPress dashboard once. The mu-plugin
"Tacloban Clone Setup" will create the menus, widgets, theme options,
homepage slider and featured images.

Notes
-----
- The import intentionally skips category/tag/author archive pages; WordPress
  regenerates those automatically from the imported posts.
- Pages that are empty on the live site (e.g. Full Disclosure Board) are also
  empty here.
- The live REST API is locked down, so the content was extracted from the
  rendered HTML.
