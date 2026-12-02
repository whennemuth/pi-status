# PI Status Request App

An adjunct to the research-administration platform (HRS/Huron) for applying for, reviewing and tracking Principal
Investigator status. The plan is in [PLAN.md](PLAN.md); this file covers working on the code.

## Run it locally

```bash
npm install
npm run dev                                   # http://localhost:3000/, signed in as bugs, an Admin
npm run dev -- --user porky --roles Submitter # another user and roles
npm run dev -- --roles none                   # only the implicit Preparer role
npm run dev -- --auth none                    # public mode, no sign-in
npm run dev:watch                             # restart when a TypeScript file changes
```

The local server runs offline, on in-memory stand-in services, with a local sign-in standing in for Shibboleth. Its
settings can also go in `scripts/LocalLaunch.env` (copy `scripts/LocalLaunch.env.example`). Templates, CSS and page
scripts are read from their files on each page load, so a reload shows a change.

Roles: `StatusViewer`, `Submitter`, `Reviewer`, `FinalApprover`, `ORStaffer`, `Admin`; every signed-in user also holds
`Preparer`.

## Check your work

```bash
npm run build      # embeds the templates and assets (src/handlers/TemplateConstants.ts), then type-checks
npm run test       # jest
npx cdk synth      # -c landscape=<name> reads context/<name>.context.json
```

`npx cdk deploy` changes a real AWS account: only with the go-ahead.

## Layout

| Path | Holds |
|---|---|
| `bin/`, `lib/` | The CDK app and stack (one stack per landscape) |
| `context/` | `IContext.ts`, the loader, and `example.context.json`. Real context files are git-ignored |
| `src/platform/` | Pieces copied from `integration-huron-person-fargate/dashboard` and adapted (each file names its source): authorization, audit, origin verification, templates, local server |
| `src/handlers/` | The Lambda handler |
| `src/services/` | `ServiceProvider` and, from Phase 1, the application services |
| `src/domain/` | The workflow rules (Phase 2) |
| `templates/`, `public/` | The page frame, one partial per page (`templates/partials/<id>-page.mustache`), CSS and page scripts. Scripts load in `src/platform/services/AssetManifest.ts` order |
| `scripts/` | `BuildTemplates.ts`, the local launcher and local sign-in |

## Authorization: twice

The UI omits what the user's roles don't allow, and the API refuses it as well (PLAN.md, A3):
- a page is listed and rendered only if the user holds one of the actions in its `requires`;
- a template wraps a control in `{{#can.applicationDecide}}…{{/can.applicationDecide}}` (each action in camelCase),
  and a change control also in `{{#mayChange}}…{{/mayChange}}` (false while impersonating);
- a page script builds a control only when `App.can('application:decide')` (and `App.mayChange` for changes) is true;
- every `/api` route needs an action in `RoutePermissions`, checked by the gate.

## Adding a page

1. Add it to `DEFAULT_PAGE_GROUPS` in `src/platform/handlers/PageNavigation.ts` (and to `PageId`), with `requires`
   unless every signed-in user should see it.
2. Add `templates/partials/<id>-page.mustache`.
3. If it has a script, add `public/js/<name>.js`, list it in `AssetManifest.SCRIPTS` before `app`, and register the
   page's loader with `App.registerPage('<id>', { load })`.
4. Map any new `/api` route in `RoutePermissions.ROUTES`, or the gate refuses it.
