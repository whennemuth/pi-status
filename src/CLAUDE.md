# src: memory

The app's own code; the copied code is in `platform/` (its own CLAUDE.md).

- **`handlers/TemplateConstants.ts` is generated** by `npm run build:templates` and git-ignored. Never edit it.
  Locally, templates, CSS, scripts and guides are read from their files on each page load instead.
- **Each page is a partial, `templates/partials/<id>-page.mustache`,** rendered by `AppHandler.renderApp()` (Mustache
  can't choose a partial from data), and only for pages the user may see.
- **`services/ServiceProvider.ts`:** offline (`LOCAL_OFFLINE=true`, never in Lambda) every store is in memory, seeded
  from `USER_PRINCIPAL` / `USER_ROLES`; otherwise DynamoDB via `ACCESS_TABLE_NAME` / `AUDIT_TABLE_NAME`. Each new
  service needs an offline implementation too.
- **`services/Guides.ts`:** `ROLE_GUIDES` must name a guide for every catalog role; a test fails otherwise.
