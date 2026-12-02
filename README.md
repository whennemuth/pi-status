# PI Status Request App

An adjunct to the research-administration platform (HRS/Huron) for applying for, reviewing and tracking Principal
Investigator status. This file covers working on the code.

## How it works

At Boston University, some people can serve as Principal Investigator (PI) on sponsored projects only once PI status
is approved for them. In this app, the applicant's department prepares and submits the application, officials review
it in stages, and the Vice President and Associate Provost for Research decides. Approved PI status is tracked until it
expires or is renewed, and is written to the person's record in Huron.

```mermaid
flowchart TD
  prep["The applicant's department<br/>prepares and submits<br/>the application"] --> review["Reviewers endorse it,<br/>stage by stage<br/>(chair, dean, ...)"]
  review --> decide{"The final approver<br/>decides"}
  decide -->|"Approved"| active["PI status granted:<br/>active until it expires<br/>or is renewed"]
  decide -->|"Denied"| denied["Denied, with a reason"]
  review -.->|"Returned for revision"| prep
  active --> huron[("The person's<br/>record in Huron")]
  active -.->|"Reminders before expiry;<br/>renewal is a new application"| prep
  decide -.->|"Decision email"| applicant["The applicant"]
  classDef dept fill:#dff3f1,stroke:#1b7c74,color:#1f2328
  classDef signer fill:#ece6f6,stroke:#6f42c1,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class prep dept
  class review signer
  class active good
  class denied stop
  class huron,applicant other
```

Each person sees only what their roles allow; the app's "Your role" page explains each role, starting with
[how PI status works](public/guides/overview.md).

## Run it locally

```bash
npm install
npm run dev                                   # http://localhost:3000/, signed in as bugs, an Admin
npm run dev -- --user porky                   # start as another sample person, with their sample roles
npm run dev -- --user porky --roles Submitter # ... or with the roles given
npm run dev -- --roles none                   # only the implicit Preparer role
npm run dev -- --auth none                    # public mode, no sign-in
npm run dev:watch                             # restart when a TypeScript file changes
```

The local server runs offline, on in-memory services over sample data (`src/services/offline/`), with a local sign-in
standing in for Shibboleth. Its settings can also go in `scripts/LocalLaunch.env` (copy
`scripts/LocalLaunch.env.example`). Templates, CSS and page scripts are read from their files on each page load, so a
reload shows a change; changes to the sample applications last until the server restarts.

**Walking the workflow:** the top bar's "Signed in as" list (local runs only) switches between the sample people, so
one browser can prepare, submit, review and decide an application as each of them:

| Person | Role |
|---|---|
| Bugs Bunny | Admin |
| Porky Pig, Petunia Pig | Submitters for Animation and Gadgetry |
| Daffy Duck, Hector the Bulldog | Chairs of Animation and Gadgetry |
| Tweety Bird (delegate: Sylvester the Cat), Henery Hawk | Deans of Cartoon Arts and Engineering Mischief |
| Tasmanian Devil | Provost (on the plate that administrative staff applications get) |
| Elmer Fudd | OR staffer |
| Yosemite Sam | Final approver |
| Foghorn Leghorn | Status viewer |
| Marvin the Martian | Preparer only |

Applicants such as Wile E. Coyote and Road Runner don't use the app, but Petunia Pig's own application (PIR00000107)
shows a submitter applying for herself: she takes no part in deciding it, and the chair submits it. The sample
applications cover every status, and the
sample PI status every state: Cecil Turtle active, Ralph Wolf, Sam Sheepdog and Witch Hazel approaching expiration (always
20 to 80 days from today), Wile E. Coyote expired, Beaky Buzzard revoked, Michigan J. Frog renewed. Emails are recorded,
never sent: the OR workspace lists them. Configuration changes, like everything else, last until the server restarts.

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
| `src/handlers/` | The Lambda handler, the application routes (`ApplicationRoutes.ts`), and the routes for PI status, reports, configuration and the stubs (`OfficeRoutes.ts`) |
| `src/services/` | `ServiceProvider`, the service interfaces (`ServiceTypes.ts`), and their offline implementations over sample data (`offline/`): applications, people, the directory, PI status, reports, configuration, organizations, notifications |
| `src/domain/` | The rules, as plain tested code: the application model and its state machine (`Workflow.ts`: what each viewer may do, and what each action and edit does), who sees what (`Access.ts`), stages (`Stages.ts`), route changes (`Routes.ts`), drafts and renewals (`Drafts.ts`), conditions, durations, the form (`FormDefinition.ts`), PI status (`Grant.ts`), and the configuration with its checks and defaults (`Configuration.ts`, `DefaultConfiguration.ts`) |
| `templates/`, `public/` | The page frame, one partial per page (`templates/partials/<id>-page.mustache`), CSS and page scripts. Scripts load in `src/platform/services/AssetManifest.ts` order |
| `scripts/` | `BuildTemplates.ts`, the local launcher and local sign-in |

## Authorization: twice

The UI omits what the user's roles don't allow, and the API refuses it as well:
- a page is listed and rendered only if the user holds one of the actions in its `requires`;
- a template wraps a control in `{{#can.applicationDecide}}…{{/can.applicationDecide}}` (each action in camelCase),
  and a change control also in `{{#mayChange}}…{{/mayChange}}` (false while impersonating);
- a page script builds a control only when `App.can('application:decide')` (and `App.mayChange` for changes) is true;
- every `/api` route needs an action in `RoutePermissions`, checked by the gate.

Within what the roles allow, the workflow rules (`src/domain/`) decide per application: the server sends what the viewer
may do with it (`allowed`), and checks every action again. One of those rules goes beyond the specifications, which
state it only for the letter: **no one decides their own case.** The applicant takes no part in deciding their own
application, whatever roles they hold; a route that would name them leaves that step for an OR staffer to assign, and
they never see their letter.

## Role guides

`public/guides/*.md` are the "Your role" page: `overview.md` for everyone and one guide per role (`ROLE_GUIDES` in
`src/services/Guides.ts`). Diagrams are ```` ```mermaid ```` blocks. The Markdown is converted to HTML at build time
(and locally on each page load); Mermaid.js draws the diagrams in the browser. When a role's work changes, update its
guide in the same change.

### Diagram colors

Each color has one meaning in every guide. Color is never the only cue: labels keep their words, and stopped states
also have a dashed border. Copy the `classDef` lines a diagram needs into it (so the colors also show in VS Code and
GitHub previews), then assign them with `class <node ids> <name>`.

| Class | Meaning | Definition |
|---|---|---|
| `you` | The steps the guide's reader takes | `classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328` |
| `other` | Someone else, or a step outside the reader's role | `classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328` |
| `good` | A good outcome or settled state (approved, endorsed, active, met) | `classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328` |
| `wait` | Waiting or needs attention (in review, returned, approaching expiration, unmet) | `classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328` |
| `stop` | Stopped or ended (denied, declined, not eligible, expired, revoked) | `classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328` |
| `dept` | Group: the applicant's department (preparer, submitter) | `classDef dept fill:#dff3f1,stroke:#1b7c74,color:#1f2328` |
| `signer` | Group: the officials who sign (reviewers, final approver; the locked plate roles) | `classDef signer fill:#ece6f6,stroke:#6f42c1,color:#1f2328` |
| `office` | Group: the Office of Research, Sponsored Programs, administration | `classDef office fill:#e7ebf0,stroke:#4a5a6d,color:#1f2328` |

Sequence diagrams don't take classes: put the reader's participant in `box rgb(219,232,246) You … end`, and other
people in `box rgb(241,242,244) Someone else … end`. Decision diamonds and start and end points keep Mermaid's
default look.

## Adding a page

1. Add it to `DEFAULT_PAGE_GROUPS` in `src/platform/handlers/PageNavigation.ts` (and to `PageId`), with `requires`
   unless every signed-in user should see it.
2. Add `templates/partials/<id>-page.mustache`.
3. If it has a script, add `public/js/<name>.js`, list it in `AssetManifest.SCRIPTS` before `app`, and register the
   page's loader with `App.registerPage('<id>', { load })`.
4. Map any new `/api` route in `RoutePermissions.ROUTES`, or the gate refuses it.
