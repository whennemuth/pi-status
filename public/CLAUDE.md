# public: memory

Inlined into the page, not served as files; the order is `AssetManifest`'s. The guides have their own CLAUDE.md.

- **Scripts are minified with terser,** so ordinary JavaScript is fine (the dashboard's `//` restriction doesn't apply).
  A script that doesn't parse fails the build.
- **`js/administration.js` is copied but changed:** the implicit Preparer counts as no role and isn't assignable, and
  the Access page is read-only while impersonating.
- **`js/guides.js` loads Mermaid only when the Your role page is first shown,** and draws a guide's diagrams when its
  tab is shown: Mermaid can't lay out hidden elements.
- **Style through `css/app.css`'s `--hp-*` tokens** and its page patterns (`.page`, `.surface`, `.data-table`), not
  page-specific styles.
