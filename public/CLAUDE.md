# public: memory

Inlined into the page, not served as files; the order is `AssetManifest`'s. The guides have their own CLAUDE.md.

- **Scripts are minified with terser,** so ordinary JavaScript is fine (the dashboard's `//` restriction doesn't apply).
  A script that doesn't parse fails the build.
- **`js/administration.js` is copied but changed:** the implicit Preparer counts as no role and isn't assignable, and
  the Access page is read-only while impersonating.
- **`js/guides.js` loads Mermaid only when the Your role page is first shown,** and draws a guide's diagrams when its
  tab is shown: Mermaid can't lay out hidden elements.
- **The application pages** are `js/applications.js` (the shared `ApplicationsApi` and `AppText`, Home, Queue),
  `js/application.js` (one application, and `FormRules`) and `js/prepare.js`. They offer only the actions in the
  server's `allowed` list, and only while `App.mayChange`.
- **Pages with details** (`#application/<id>`, `#prepare/<id>`) are shown twice per fragment change (popstate and
  hashchange both fire): their `show()` ignores a repeat of the same id within 1.5 seconds.
- **Style through `css/app.css`'s `--hp-*` tokens** and its page patterns (`.page`, `.surface`, `.data-table`), not
  page-specific styles.
