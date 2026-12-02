# src: memory

The app's own code; the copied code is in `platform/` (its own CLAUDE.md).

- **`handlers/TemplateConstants.ts` is generated** by `npm run build:templates` and git-ignored. Never edit it.
  Locally, templates, CSS, scripts and guides are read from their files on each page load instead.
- **Each page is a partial, `templates/partials/<id>-page.mustache`,** rendered by `AppHandler.renderApp()` (Mustache
  can't choose a partial from data), and only for pages the user may see. A page with `hidden: true` isn't in the
  sidebar and is reached by links (`#application/<id>`).
- **The rules are the domain core (`domain/`): plain code, no AWS, every rule tested.** `Workflow.ts` is the state
  machine (`allowedActions`, `applyAction`, `applyChanges` for edits); beside it `Access` (the viewer, who sees what),
  `Stages` (the open stage, `requiresOrReview`, a placeholder that always says yes), `Routes` (changes, plate swap),
  `Drafts` (starting, renewal, what stops submission), `Conditions`, `Durations` and `FormDefinition`. Services decide
  no rule: they load, call the domain, store and send. The server sends `allowed` with every application.
- **Conflict of interest: the applicant takes no part in deciding their own application**, whatever their roles, a
  rule beyond the specifications. It's enforced in four places: `allowedActions` (no letter, submit, withdraw, review,
  decision, route change or dispute confirmation), `fillPlate` (a role the applicant fills comes up `unassigned`),
  `changedRoute` (no step goes to them) and `asSeenBy` (they never see their letter). Keep all four when changing one.
- **The chair or director may attach the letter** (`Viewer.chairFor`) without being able to edit.
- **`test/SampleViewers.ts` isn't a test:** it builds viewers for the sample people, as `viewerOf` does.
- **The form is `domain/FormDefinition.ts`,** versioned: add a version rather than editing one in use. The pages
  render the form and the read-only answers from it (`FormRules` in `public/js/application.js` mirrors `applies()`).
- **`services/ServiceProvider.ts`:** offline (`LOCAL_OFFLINE=true`, never in Lambda) every store is in memory. Every
  application service (applications, people, directory, PI status, reports, configuration, organizations) exists only
  offline so far and refuses to start elsewhere, so sample data
  can never be served by a deployed app. Offline, every sample person has their sample roles; `USER_ROLES` overrides
  the local user's.
- **Routes come from the configuration:** `OfflineDirectory.routeFor()` takes the plate the pairings choose
  (`choosePlate`) and fills it walking up the organization tree from the applicant's unit (`fillPlate`); a role with no
  one in the directory becomes an `unassigned` step. The pre-check is `classify()` over the eligibility rules.
- **PI status is the grants:** approving creates one (`OfflineApplications.act`); Approaching and Expired follow from
  the dates (`shownState`) and are never stored. A person's latest grant is their status.
- **`/api/form-definition` also carries the condition picklist and the plate roles,** and the browser caches it:
  saving the configuration clears that cache (`ApplicationsApi.formRequest`).
- **`services/offline/SampleData.ts`** holds the sample people (Looney Tunes, never real people), organizations, the
  approver directory, plates, pairings, applications and grants. The grants meant to be approaching expiration are dated
  from today, so they stay that way. The local user switcher lists the people who aren't only applicants.
- **`services/Guides.ts`:** `ROLE_GUIDES` must name a guide for every catalog role; a test fails otherwise.
