# src/platform: memory

Copied from `integration-huron-person-fargate/dashboard` and adapted. Each copied file's first comment names its
source and what changed: keep it accurate when editing.

- **Preparer is implicit:** `StaticRoleCatalog.implicitRoles()` gives it to every signed-in user and `Authorizer` adds
  it. The page scripts count "only Preparer" as no role.
- **Submitter and Reviewer are assignable roles only until the workflow rules are built,** when they come from the
  approver directory.
- **A new `/api` route must be in `RoutePermissions`**, or the gate refuses it (403). A new page needs `requires` in
  `PageNavigation`.
- **Impersonation is viewing only:** endorsements and decisions are signatures, so acting as someone would record
  approvals they never gave. Delegates in the approver directory act for others. Don't make it act-as.
- **`AssetManifest.SCRIPTS` order matters** (a script may use those before it; `app` last). A new page script must be
  listed there.
- **`marked` is pinned to 15** (`services/Markdown.ts`): 16 and later are ES-module-only, which Jest can't load.
- **Express is pinned to 4** (`local/LocalServer.ts` is written for it). Request bodies reach the handler as strings,
  as the Function URL sends them.
