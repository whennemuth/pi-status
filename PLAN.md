# Plan: PI Status Request App

An adjunct application, outside the research-administration platform (HRS, "Huron"), through which a person's home
department applies for Principal Investigator (PI) status on their behalf, reviewers endorse it, the Vice President and
Associate Provost for Research decides, and the resulting status is tracked through expiration and renewal.

This plan consolidates everything decided so far. Part A is the settled design, Part B the phases and steps to build
it, and Part C what has to come from outside the project.

| Companion document | What it holds |
|---|---|
| [`docs/`](docs/) | The specifications: the PI status policy, the request form, and the HRS enhancement request |
| [SPECIFIED_WORKFLOW.md](SPECIFIED_WORKFLOW.md) | Diagrams of only what the specifications settle |
| [SIMPLE_WORKFLOW.md](SIMPLE_WORKFLOW.md) | The whole process in one diagram |

Terms: **PI** is Principal Investigator. **HRS** and **Huron** are the same research-administration platform. **CDM**
is BU's person data API. **OR** is the Office of Research. The **final approver** is the Vice President and Associate
Provost for Research, or a designee.

---

# Part A: Settled design

## A1. Principles

1. **Stay within the specifications.** Where they're silent, decisions add to them; nothing contradicts them. Two
   deliberate choices are marked where they occur: the stricter reading of the policy's "exceptions" sentence (A4.3)
   and a softened one-month deadline (A4.4).
2. **This app is the system of record for PI status.** The status belongs to the person, not to a proposal. Huron
   receives a summary of it (A9).
3. **Nothing is ever deleted** except drafts that were never submitted. Every change of status is a new recorded event,
   so the full history stays available (the enhancement request requires this).
4. **Electronic approvals replace the form's signatures**: Shibboleth identity, timestamp and audit trail. Built so
   that changing this later is additive.
5. **Design for "authorization types"**: requests and grants carry `authorizationType = "PI_STATUS"`, and the form
   schema, plates and duration rules are kept per type, so other person-level authorizations can reuse the pattern.
   Only PI status is built.
6. **Stub what isn't ready.** Features that depend on information or changes not yet available get their screen
   controls, services and routes now, returning sample data or "Not implemented yet" (listed in Phase 7).

## A2. Architecture

| Piece | Decision |
|---|---|
| **Sign-in** | The app deploys its own `shibboleth-sp-at-edge` construct: its own CloudFront distribution and edge functions, issuing a sign-in JWT for this app's subdomains only (not shared with the dashboard). Run with `appAuthorization` on (the default), so the app decides which requests need sign-in. |
| **Shibboleth registration** | Test: borrow the dashboard's existing registration (`entityId` `https://*.kualitest.research.bu.edu/shibboleth` against `shib-test.bu.edu`) and its keys secret. Production: a dedicated registration later, which changes the metadata and keys. |
| **Origin** | One Lambda behind a **Function URL**, reachable only through CloudFront (`X-Origin-Verify` header, as the dashboard does). No API Gateway. |
| **Pages** | Server-rendered Mustache templates with inlined, minified CSS and plain JavaScript (the dashboard's approach). |
| **Data** | DynamoDB, on demand (A11). Point-in-time recovery on. |
| **Attachments** | A private, encrypted, versioned S3 bucket. The browser uploads directly with a short-lived presigned POST (type and size limits); downloads by presigned GET after an authorization check, audited. The app role can't delete objects. |
| **Scheduled jobs** | EventBridge Scheduler invoking a small Lambda daily (A9, A10). |
| **Email** | SES, from `noreply@pi-status.huron.cssnprd.warhen.work`; the CDK verifies the domain with DKIM records. |
| **Network** | No VPC and no network stack. The Lambdas reach CDM and Huron over the internet with credentials from Secrets Manager. |
| **Domain** | `<landscape>.pi-status.huron.cssnprd.warhen.work` in the `cssnprd.warhen.work` hosted zone; `pi-status.huron.cssnprd.warhen.work` redirects to the default landscape, as the dashboard's domain does. |
| **Certificate** | Created by hand in us-east-1 before deployment (as in fargate's README, "Dashboard DNS and Certificates"), naming `pi-status.huron.cssnprd.warhen.work` and `*.pi-status.huron.cssnprd.warhen.work`; its ARN goes in the context. |
| **Landscapes** | One stack per landscape from a context file, typed by `IContext.ts`, as fargate does. |
| **Reused code** | The dashboard's generic pieces are **copied and adapted** into `src/platform/` (origin verification, request gate, authorizer, roles, audit, template build, page frame, local launcher with offline services), each file noting its source. No shared package. |
| **Workflow engine** | A state machine in application code with state in DynamoDB; each transition is a conditional write (optimistic locking on a `version` attribute). Not Step Functions. |
| **Cost** | A few dollars a month at the expected volume (hundreds of applications a year): mostly Secrets Manager secrets (about $0.40 each). Lambda, on-demand DynamoDB, S3, SES and CloudFront are close to free at this traffic, and with no VPC there's no NAT gateway charge. |

## A3. Roles and what each may do

| Role | Who | May |
|---|---|---|
| **Admin** | App administrators | Access management, audit trail, view-only impersonation; set up the OR staffers |
| **OR staffer** | Office of Research staff, set up by Admin | Configure plates, pairings, approver directory, delegates, durations, eligibility rules, condition picklist, email templates; change an application's route; optional review; resolve requirements and disputes; waive requirements; revoke PI status; resync to Huron; see everything. May assign the final approver and VPR roles, **but not to themselves**; Admin is notified of every such assignment |
| **Preparer** | Any signed-in BU user | Prepare a draft for someone else; send it to the unit's submitters; delete it if never submitted |
| **Submitter** | A unit submitter listed in the approver directory, or the director of a university-wide center (the policy limits submission to the home department or center director) | Everything a preparer may; submit, withdraw and reopen withdrawn applications for their unit; resubmit after revision; prepare their own application ("Prepare for Myself") |
| **Reviewer** | A role on the application's plate: Chair or Center Director, Dean, and optional roles such as Provost or VPR; plus **delegates**, set up by OR staffers or Admin | Endorse or decline (and retract), add requirements, mark them met or unmet, return for revision |
| **Final approver** | Vice President and Associate Provost for Research, or designee | Approve (when allowed, A6), deny at any time, attach conditions of approval, set the effective date, waive requirements, reopen a denied application, return for revision |
| **Status viewer** | Sponsored Programs | See current PI status and history, but not attachments |
| **Applicant** | The person seeking PI status | **No access to the app.** Learns by email only (A10): the decision with its status and any denial reason, and, if the submitter chose, that an application was submitted. Never sees the letter of recommendation, decision documents or reviewers' comments |

**When the applicant is also a submitter** ("Prepare for Myself"), the applicant rules win: they can't see or attach
the letter, and another submitter for the unit, or the chair or director, attaches the letter and submits. The
department still vouches for the application, as the policy intends.

**Impersonation is viewing only.** An Admin impersonating someone sees exactly what that person sees, to support them,
but can't act as them. Endorsements and decisions are electronic signatures, which count because the signed-in identity
behind them is that person; acting as someone else would record an approval they never gave, which the policy's and the
form's required signatures don't allow. Acting on someone's behalf is done the way the form provides ("or Designee"):
by a **delegate** set up in the approver directory, who acts under their own name.

Rules that apply to every role: the gate denies by default; identity comes only from the verified sign-in token; every
denial, every change and every read of an application's details or attachments is audited, append-only.

**Authorization is enforced twice** (unlike the fargate dashboard, which shows every page and control and refuses the
attempt):
1. **The UI omits what the user's roles don't allow.** A page appears in the sidebar only if the user holds an action it
   needs, and a control (a button, a form, an action on an application) is rendered only if the user holds the action
   behind it. No attempt can be made that the roles don't support. While impersonating, which is viewing only, the
   controls that would change something are omitted too.
2. **The API refuses what the roles don't allow**, as a second line of defense: every `/api` route needs an action
   (`RoutePermissions`), checked against the roles of the person in the verified sign-in token, and an unmapped route is
   refused. A refusal is still audited.

Where a control's availability also depends on the application (for example, a reviewer may act only on applications
whose route names them), the server decides and sends what the user may do with each item, so the page shows only those
controls; the API checks it again.

## A4. Preparing and submitting an application

### A4.1 The form

The online form follows the request form, defined as a versioned schema (`FormDefinition v1`). Each application keeps
the version it was prepared under, so old applications stay readable when the form changes. Visibility rules show only
what applies:

| Part | Content |
|---|---|
| Applicant | Person search, or "Prepare for Myself" (submitters only). Pre-check result (A4.3) |
| Section 1 | Applicant name, email, title or role, college/school, department/center (pre-filled from CDM and the organization tree); supervisor/mentor name and email (typed in); approval type: blanket (hidden for postdocs and lecturers) or one-time, with project details and end date (A6.6) |
| Section 2 | The four criteria (yes/no). These are largely the department's statements |
| Section 3 | Postdocs only: hire date, end date, reappointment and funding plan, three yes/no |
| Section 4 | Administrative staff only: programmatic need (yes/no) |
| Section 5 | Letter of recommendation (the four required topics shown as a checklist), updated CV, other documents. The letter slot can be filled only by a unit submitter or the chair or director; an applicant-preparer sees "to be attached by your department" |

### A4.2 Who prepares and who submits

1. Any BU user may prepare a draft for **someone else**. Preparing for oneself is limited to submitters (A3).
2. A preparer who isn't a submitter sends the finished draft to the unit's submitters, who review it and submit it.
3. When submitting, the submitter can tick **"notify the applicant"**, which emails the applicant that an application
   was submitted.
4. A draft that was never submitted can be deleted by its preparer. Nothing else is ever deleted.

### A4.3 Eligibility pre-check

When the applicant is chosen, the app fetches their positions from CDM (title, `percentTime`, `appointmentStatus`,
`assignmentDuration`, `employeeGroup`) and classifies them against configurable rules (title patterns → policy class
and category), which OR staffers maintain:

- **Automatic**: "This person appears to have PI status already." An application can still be filed, in case the data
  is wrong.
- **Not eligible (class (b))**: the application **can't be submitted**. This is the stricter reading of the policy's
  sentence that exceptions are made "only under very special circumstances": it refers to class (c), so class (b)
  can't apply. Because HR data can be wrong, the preparer can dispute the classification with an explanation; the
  application can then be submitted only after an OR staffer confirms the person isn't in class (b). The confirmation
  is recorded.
- **With approval (class (c))**: the likely category is preselected, so the form shows the right sections.

**Applicants not found in CDM or Huron**: free-form entry of their details is allowed **only for category (iii),
future-dated faculty**, who may not be in either system yet; the application can be submitted only after an OR staffer
confirms the person. Everyone else must be found, since the policy requires a paid, full-time employee.

The applicant doesn't need to be in Huron at any point before approval (A9).

### A4.4 Lead time

The policy says applications "must" be submitted one month before the Proposal Summary Form. The app **warns** rather
than blocks when the anticipated deadline is closer than a month, and records the warning on the application so
reviewers see it. This deliberate softening is defensible because the policy gives the reason as "to ensure due
consideration," and the app can't reliably know the Proposal Summary Form date.

## A5. Routing: plates, stages and pairings

1. **Plates.** A route is built as a "plate" on a configuration screen. The screen lists every role that can take part
   (the "buffet"); an OR staffer removes the roles a plate doesn't need and drags the rest into **stages**. Roles are
   positions; the people filling them come from the approver directory (A8). Admin or OR staffers can add roles to the
   buffet.
2. **Stages.** Roles in the same stage act concurrently; stages act in order. A plate can be fully concurrent, fully
   sequential, or a mix. The specifications don't require a sequence beyond the final decision coming last.
3. **Locked roles.** Every plate includes the **Chair or Center Director** (the policy requires their signature), the
   **Dean** (the form requires theirs) and the **final approver** (policy and form). They can be arranged into stages
   but not removed. Other roles (OR staffer review, Provost, VPR) are optional.
4. **The final approver** is always alone in the last stage.
5. **The default plate** has two stages: Chair or Center Director, Dean and OR staffer review together; then the final
   approver.
6. **Pairings, not a rule engine.** OR staffers keep a short, ordered list of pairings, each linking a plate to a
   combination of a few fixed facts: category, approval type, unit type (department or university-wide center) and
   campus. On submission the first match wins; with no match the default plate applies. Example: "category =
   administrative staff → a plate adding a Provost or VPR step" (the policy requires that approval for their
   infrastructure grants; an OR staffer removes it for a research grant).
7. **OR staffer review.** It's a plate step. When its stage opens, the app calls `requiresOrReview(application)`, a
   placeholder that always answers yes until the client supplies the criteria. A "no" skips the step and records it as
   skipped.
8. **Changing a route in progress.** Each application keeps its own copy of its route from submission; editing a plate
   later doesn't affect it. An OR staffer can replace or adjust the steps whose reviewers haven't acted (swap in
   another plate; add, remove, reassign or move steps between stages; add stages after the open one). A step whose
   reviewer has acted can't be removed or reassigned, so **a decline can't be bypassed by changing the route**. The
   final approver step stays last. Affected reviewers are notified, and every change is audited with a required reason.

## A6. Review and decision

### A6.1 Reviewing

1. When an application is submitted, its first stage opens. Every reviewer in an open stage can act, in any order.
2. A reviewer **endorses** or **declines**. A decline needs a written reason. A reviewer can later change their own
   action, for example retract a decline; the change is recorded, not overwritten.
3. A stage is complete when everyone in it has endorsed, and the next stage opens. A decline holds the application in
   its stage until the declining reviewer retracts it.

### A6.2 Requirements (what must be satisfied before approval)

1. Any reviewer whose stage is open or complete, or an OR staffer, can add a requirement, as free text or from the
   condition picklist.
2. Each requirement's status is set with radio buttons: **unmet** (the starting state), **met**, or **waived**
   (which opens a text area for the required reason).
3. Any reviewer whose stage is open or complete, or an OR staffer, can mark met or unmet. Only an OR staffer or the
   final approver can waive.
4. Every change is recorded (who, when, from, to), and the reviewer who added the requirement is notified when someone
   else changes it. Disagreements must be settled before approval.

### A6.3 The decision

- The final approver can **approve** only when their stage is open (every earlier stage complete, so no decline
  standing) and every requirement is met or waived. The specifications give the final approver no power to override a
  reviewer's decline.
- The final approver can **deny at any time**, even before their stage opens, with a required reason.
- When approving, the final approver may attach **conditions of approval** (picklist or free text). These are
  informational: recorded with the decision and shown with the person's PI status and history, not tracked.
- The **effective date** is shown read-only beside the Approve button, defaulting to the approval date, with a button
  to change it using a date picker.

### A6.4 Return for revision

1. Any reviewer, an OR staffer or the final approver can return an application, with a note saying what needs
   changing.
2. Returning pauses everyone. The preparer and the unit's submitters can edit it, with the note shown at the top;
   replaced documents become new versions and earlier versions are kept.
3. A submitter resubmits. The application returns to the stage it was in; every reviewer who has acted, or whose stage
   is open, is notified; earlier endorsements and declines stand unless their reviewers revisit them.

### A6.5 Conditions picklist

OR staffers and Admin maintain the picklist. Both requirements and conditions of approval use an `ICondition` type,
either a picklist entry or free text; a picklist entry's wording is copied onto the application when used, so editing
the picklist never changes past decisions.

### A6.6 Durations

| Approval | Duration |
|---|---|
| Blanket | Default five years from the effective date; configurable |
| One-time | Ends on a date entered by the submitter, unless an OR staffer chooses instead to fill the dates by an HRS proposal/award lookup (search, select, dates filled in). The lookup is stubbed: it returns "Not implemented yet" |
| Emeriti | Default one year (the policy's annual extension-of-service review); configurable |

OR staffers and Admin adjust the defaults.

## A7. Statuses and lifecycle

**Application statuses** (always shown on the dashboard; never deleted): Draft, In review, Returned for revision,
Declined, Approved, Denied, Withdrawn.

- **Declined** means a reviewer has declined to endorse. It names who and why, and returns to In review when the
  decline is retracted.
- **Denied** is the final approver's decision. Only the final approver can reopen it, with a reason.

**Who changes a status:** the declining reviewer retracts; the submitter withdraws or reopens a withdrawn application;
the final approver reopens a denied one; every change is a new recorded event with who, when and why.

**PI status (the grant), created on approval:**

```
Active → Approaching expiration → Expired
   ↘ Renewed (a new application and grant, linked to the earlier one, which stays intact)
   ↘ Revoked (OR staffer, with a reason)
```

Approaching-expiration reminders go out at 90, 60 and 30 days (configurable). Renewal starts a new application
pre-filled from the last one.

## A8. Organizations, approvers and people

### A8.1 Approver directory

Maintained in the app by OR staffers and Admin: for each unit, its Chair or Director, Dean, other plate roles, their
delegates, and its unit submitters. Seeded once at deployment by a CDK custom resource reading an array in the context
file, **only when the directory is empty**, so redeploys never overwrite changes made in the app.

### A8.2 Finding the applicant's approvers (real implementation later; stubbed now)

1. **Cache the organization tree.** Download every Huron organization (`ReadOrganizations.readAllOrganizations()`:
   `hrn`, `parent.hrn`, `category.hrn`, `sourceIdentifier`), refresh daily, and build a parent map.
2. **Start from CDM.** The applicant's department code (`Department.organizationalUnit` on their positions) is matched
   to the tree by `sourceIdentifier`, the way the person sync sets a person's Huron `organization`. The position-choosing
   rules in `DataMapperOrg.ts` (main personnel number, active positions) are reused.
3. **Walk up.** For each role on the plate, go up from the department to the nearest organization with someone assigned
   to that role in the directory. This avoids having to recognize which nodes are schools.
4. **Fallback.** If the walk finds no one, or the department code matches nothing, an OR staffer picks the
   organization or person by hand.

### A8.3 Person search

All person searches go through one `PersonSearch` service interface, so the backend can change without touching the
screens.

- **Type-ahead** (a list that refreshes as one types) needs a fast backend. The preferred one is fargate's person
  current state table in DynamoDB, extended with name and organization fields and a GSI for prefix search (for example
  partition key: the first letters of the normalized last name; sort key `lastName#firstName#buid`, queried with
  `begins_with`). Read by its deterministic name with read-only access. Extending it is a change to other projects
  (Part C).
- **Single lookups** (one person by BUID) can use the Huron person API (`ReadPerson`), which is too slow for type-ahead.

### A8.4 Stubbed now

| Screen control | Stubbed route |
|---|---|
| Section 1's Department/Center and College/School, and a "who this application goes to" panel | `GET /api/approvers/resolve?applicant=<buid>` |
| An organization picker (approver directory, manual correction) | `GET /api/orgs/search?q=`, `GET /api/orgs/{hrn}/ancestors` |
| Type-ahead person search | `GET /api/people/search?q=` |
| HRS proposal/award lookup for one-time end dates (A6.6) | `GET /api/hrs/awards/search?q=` and similar, returning "Not implemented yet" |

## A9. Writing PI status to Huron

1. **Where.** One `customProperties` entry on the person's Huron record, holding a JSON object governed by a TypeScript
   interface. Written with PATCH to `/api/v2/persons/{hrn}`. (The person sync also updates with PATCH and never sends
   `customProperties`, so it won't wipe the object. Tags were ruled out: they can only reference predefined tag
   entries and can't hold dates.)
2. **What.** Only the authorization: status, effective and expiration dates, request number, approval type, conditions
   of approval. No pending applications and no denial reasons, since anyone who can see the person record in Huron
   could read them. The interface covers every PI status state: approved, revoked, renewed, expired.
3. **When.** Automatically on every change in PI status, plus a **resync** button for writes that failed. The daily
   job marks expirations that occurred in the last 24 hours and writes them.
4. **Applicant not in Huron yet.** Nothing before approval needs their Huron record, so preparation and submission are
   never blocked. The application shows an informational notice while they're missing; at each write the app writes if
   they're there, the daily job retries otherwise, and an OR staffer is alerted if the write still hasn't succeeded
   after a configurable time (default seven days), which usually means the person sync is failing for that person.
5. **Assumption.** Huron accepts this use of `customProperties`; if Huron or BU objects, the approach is revisited.

## A10. Notifications and invitations

**Emails are notices with a link**; everything happens in the app after sign-in. Sent:

| Email | To |
|---|---|
| Application submitted | The applicant, only if the submitter ticked "notify the applicant" |
| Awaiting your action (stage opened; route changed to include you) | Reviewers, OR staffer, final approver |
| Returned for revision | Preparer and the unit's submitters |
| Resubmitted | Reviewers who have acted or whose stage is open |
| A requirement you added was changed | The reviewer who added it |
| Decision (status and any denial reason; no reviewers' comments) | The applicant, **always**; also the submitter |
| Approaching expiration (90/60/30 days) | The unit's submitters and OR staffers, since renewal is the department's application (whether the applicant is also told isn't decided; Part C) |
| Final approver or VPR role assigned | Admin |
| Huron write still failing | OR staffers |

**Invitations (stubbed).** Invitation links for people without BU credentials, who under the policy are probably only
future-dated faculty, are stubbed for now. The design, emulating ett's `Invitation.ts`: a UUID code in the link,
stored in DynamoDB, tied to one email address and one application, expiring, revocable, with a one-time code sent to
that email before access. Deviations from ett: no scheduled purge (the expiry is checked when the link is used, and the
invitation is kept as a record), and the app gives the invited user its own short-lived session cookie, separate from
the Shibboleth one. Handled entirely in the app Lambda (`appAuthorization` mode), with no edge-function changes. BU
users never need an invitation: their access comes from their roles.

## A11. Data model (one table plus GSIs; access and audit tables as in the dashboard)

| Entity | PK | SK | Main attributes |
|---|---|---|---|
| Person | `PERSON#<buid>` | `#PROFILE` | hrn (if in Huron), name, email, department, school, last CDM refresh |
| Grant (PI status) | `PERSON#<buid>` | `GRANT#<effectiveDate>#<grantId>` | approval type, project, effective, expiration, state, requestId, conditions of approval, renewedBy; Huron sync state (last write, first failure) |
| Application | `APP#<appId>` | `#META` | applicant buid, preparer, submitter, unit, category, approval type, form version, answers, route copy (stages and steps), open stage, status, notify-applicant flag, deadline warning, version |
| Event | `APP#<appId>` | `EVT#<ts>#<id>` | every status change, endorsement, decline, retraction, route change, return, resubmission: actor, reason |
| Requirement | `APP#<appId>` | `RQT#<id>` | `ICondition`, added by, status, waiver reason (changes recorded as events) |
| Attachment | `APP#<appId>` | `ATT#<id>#v<n>` | kind (letter / CV / other), s3Key, size, sha256, uploaded by |
| Invitation (stub) | `INV#<code>` | `#META` | email, appId, expires, revoked, used |
| Directory | `UNIT#<unit>` | `ROLE#<role>#<buPrincipal>` | delegate of, active dates (roles include unit submitter) |
| Configuration | `CONFIG#<kind>` | `<id>#v<n>` | plates, pairings, form definitions, durations, eligibility rules, condition picklist, email templates |

| GSI | Partition / sort | Answers |
|---|---|---|
| `queue` | `PENDING#<role>#<unit>` / submittedAt | "applications waiting on me" (steps in open stages only) |
| `byApplicant` | `APPLICANT#<buid>` / createdAt | a person's application history; `SUBMITTER#<principal>` for "applications I submitted" |
| `byUnit` | `UNIT#<unit>` / createdAt | a unit's drafts and applications (submitters' view) |
| `byExpiration` | `EXP#<yyyy-mm>` / expiration | approaching expiration, expired (daily job, reports) |

## A12. Configuration and secrets

- Context files (`context.json`, `<landscape>.context.json`) are **git-ignored**. An `example.context.json` with
  placeholder values only (Looney Tunes characters) is committed for documentation and tests.
- `IContext.ts` types the context, including the array of seeded directory entries (A8.1).
- Secrets (CDM and Huron credentials, the Shibboleth keys) stay in Secrets Manager, read through the
  `ConfigManager` chain from `integration-huron-person`.

---

# Part B: Phases and steps

Each phase lists its steps and what "done" means. `npm run build`, `npm run test` and `npx cdk synth` must pass at the
end of every phase that touches code. Nothing is deployed without your go-ahead.

## Phase 0: Project foundation

**Goal:** a repository ready for the mockups, with the reused dashboard pieces in place and running locally.

1. Install dependencies, including `integration-huron-person` (and `integration-core` through it) from the S3 package
   registry, `mustache`, `express` (local only) and `shibboleth-sp-at-edge`.
2. Check that the integration packages' type definitions compile under this project's TypeScript 7; pin TypeScript 5.9
   if they don't.
3. Create the repository layout:
   ```
   bin/        CDK app: one stack per landscape
   lib/        CDK constructs
   context/    example.context.json, IContext.ts (context files git-ignored)
   src/
     platform/     copied from the dashboard (source noted in each file)
     domain/       state machine, stages, requirements, routing, form schema, rules
     services/     ServiceTypes.ts, real and offline (sample-data) implementations
     handlers/     Lambda handler, routes, daily job
     integration/  CDM, Huron and organization lookups
   templates/, public/   Mustache pages, CSS, JavaScript
   scripts/    BuildTemplates, LocalLaunch
   test/
   ```
4. Copy and adapt from the dashboard: origin verification, request gate and route permissions, authorizer and role
   catalog, role assignment store, audit store and trail, impersonation, template service and build script, page frame
   and theme CSS, `PageState` / `PagedTable` / `fetchSectionData()`, the local launcher with offline mode, local
   sign-in and `--roles`.
5. Add the `.gitignore` entries for context files, `example.context.json`, and `IContext.ts`.
6. Enforce authorization in the UI as well as the API (A3): each page declares the actions it needs and the sidebar
   lists only the pages the user may see; templates and page scripts know the user's actions (and whether they're
   impersonating), so controls the user can't use are omitted.

**Done when:** `npm run dev -- --offline` serves an empty page frame locally with a simulated signed-in user and role
switching, a user sees only the pages and controls their roles allow, and build and tests pass.

**Status: done (2026-12-01).** `npm run dev` serves the frame with Home, Access and Audit trail; `--user` and `--roles`
switch the signed-in user and roles; build, 17 tests and `cdk synth` pass. Differences from the steps above:
- The local launcher is offline only; running against a deployed landscape comes with Phase 4.
- Express is pinned to 4 (the copied local server is written for it); JavaScript is minified with terser instead of
  the dashboard's regular expressions.
- Every signed-in user holds an implicit `Preparer` role. `Submitter` and `Reviewer` are assignable roles for now, so
  the mockups can switch between them; Phase 2 derives them from the approver directory.
- `PagedTable` and `CursorPager` were extracted from the dashboard's `run-history.js` into `public/js/paged-table.js`.

**Second pass (2026-12-01), step 6:** pages declare `requires` (the actions that make them useful) and the sidebar and
rendered pages are only those the user's roles allow (`PageNavigation.forActions()`); templates get `can.<action>` and
`mayChange` flags, page scripts `App.can(action)` and `App.mayChange`. While impersonating, the Access page shows roles
read-only (no Save, no "Give roles to several people"). The implicit Preparer role is no longer offered as an assignable
role. 24 tests pass.

## Phase 0.5: Role guides

**Goal:** a "Your role" page, below Home and shown to everyone, explaining what the signed-in person is expected to do
and allowed to do, rich in diagrams.

1. **Write the guides as Markdown** in `public/guides/`: an overview of how PI status works (for everyone) and one guide
   per role (Preparer, Submitter, Reviewer, Final approver, OR staffer, Status viewer, Admin). Each covers what the
   person is expected to do, what they may do and where, and what is out of their reach and who handles it. Diagrams
   are Mermaid code blocks, which VS Code and GitHub also draw, so the files can be reviewed as they are.
2. **Review the guides** before building the page.
3. **Build the page.** At build time (`scripts/BuildTemplates.ts`), the `marked` library converts each guide's
   Markdown to HTML, leaving each Mermaid block as its source in `<pre class="mermaid">`; the guides are embedded with
   the templates. Locally they're converted on each page load. In the browser, the official Mermaid.js (a pinned
   version, from the same CDN as Bootstrap) draws the diagrams. The page shows the overview and the guide for each role
   the user holds (the impersonated person's while impersonating).
4. **Keep the guides current:** any later change to what a role does updates its guide in the same change.

**Done when:** the guides are reviewed, and "Your role" shows each role its own guides with their diagrams drawn.

**Status: step 1 done (2026-12-01).** `public/guides/`: `overview.md` and one guide per role (`preparer`, `submitter`,
`reviewer`, `final-approver`, `or-staffer`, `status-viewer`, `admin`), 25 diagrams, all checked with Mermaid 11.4.1's
parser (the version the page pins). Review (step 2) is still open: the files can be changed at any time.

**Step 3 done (2026-12-01).** "Your role" sits below Home for everyone. `src/platform/services/Markdown.ts` converts the
guides with `marked` (pinned to 15, the last release that also ships CommonJS, which Jest needs); `BuildTemplates`
embeds them as `GUIDES`, and locally they're converted on each page load. `public/js/guides.js` loads Mermaid 11.4.1
when the page is first shown and draws each guide's diagrams when its tab is shown. The tabs are the user's role
guides, most capable first (the impersonated person's while impersonating), then the overview. 31 tests pass.
The diagrams use a fixed color palette, each color with one meaning (README, "Diagram colors").

## Phase 1: Mockups on sample data

**Goal:** every screen, clickable, on in-memory sample services, reviewed with the Office of Research, a department
administrator and an approver before any persistence exists.

1. Define the service interfaces in `ServiceTypes.ts` (applications, people, `PersonSearch`, organizations, directory,
   plates and pairings, configuration, notifications, Huron sync, invitations) and offline implementations with sample
   data: Looney Tunes people, units, plates, and applications in every status.
2. Draft `FormDefinition v1` from the request form.
3. Build the screens:
   1. **Home**: what's waiting on me; my drafts and applications with status chips.
   2. **Prepare**: applicant search or "Prepare for Myself"; pre-check result and dispute; free-form entry for
      category (iii); form sections by category; attachments with the letter slot rule; lead-time warning; send to
      submitters; delete draft.
   3. **Submit**: submitter's review, "notify the applicant" box, submit.
   4. **Application detail**: header, a stage timeline (who acted, when, why), answers, attachments, requirements with
      met/unmet/waived, events, the "not in Huron yet" notice, and the actions the viewer's role allows (endorse,
      decline, retract, return, approve with effective date and conditions, deny with reason, withdraw, reopen, change
      route).
   5. **Queue**: applications waiting on me, with filters (stage, unit, age, deadline).
   6. **Person PI status**: current status ("PI Status: Approved — Expires 09/30/2031"), grant history, application
      history, renew, revoke, resync to Huron.
   7. **OR workspace**: all applications with filters; pending disputes and confirmations.
   8. **Configuration**: plate builder (buffet, stages, locked roles), pairings list, approver directory (with
      delegates and unit submitters), condition picklist, durations, eligibility rules, email templates.
   9. **Reports**: active, approaching expiration (30/60/90 days), expired, pending by stage, by school and department,
      time to decision, CSV export.
   10. **Administration**: access, audit, impersonation.
4. Wire the stubbed controls and routes (A8.4), the "Not implemented yet" HRS lookup, and an invitation stub.
5. Hold review sessions; record changes in this plan.

**Done when:** reviewers have walked the whole workflow from each role's view and their changes are recorded here.

## Phase 2: Domain core

**Goal:** the rules as plain, fully tested code with no AWS.

1. Application state machine: statuses, events, who may make each change (A7).
2. Stages engine: opening, completion, declines and retraction, the final approver's approve and deny rules (A6.1,
   A6.3).
3. Requirements and `ICondition` (A6.2, A6.5).
4. Plates, locked roles, pairings selection, route copy and in-progress changes (A5).
5. `requiresOrReview` placeholder (A5.7).
6. Permissions per role, including the self-applicant and letter rules (A3, A4).
7. Durations and effective-date rules (A6.6).
8. Eligibility rules and the class (b) and category (iii) confirmations (A4.3).
9. Form schema validation (A4.1).

**Done when:** Jest covers every transition and rule.

## Phase 3: Persistence and real services

**Goal:** DynamoDB- and S3-backed services behind the Phase 1 interfaces.

1. Table and GSIs (A11); conditional writes with the `version` attribute.
2. Application, event, requirement, directory and configuration services.
3. Attachments: presigned POST and GET, versions kept.
4. CDM lookup and the pre-check (`BuCdmPersonDataSource`); Huron single-person lookup (`ReadPerson`).
5. Huron write service for `customProperties` (A9), with the TypeScript interface for the object.
6. Harnesses following the workspace's `TestEnvironment` convention.

**Done when:** the local launcher runs against real AWS resources in a personal or test account.

## Phase 4: CDK stack and the first deployment (staging)

**Goal:** one landscape deployed.

1. Before writing each construct, read its service README in `node_modules/aws-cdk-lib` (per `AGENTS.md`).
2. Constructs: `shibboleth-sp-at-edge` distribution (test registration borrowed, A2), Function URL with origin
   verification, DynamoDB table (point-in-time recovery), access and audit tables, S3 bucket (no deletes for the app
   role), EventBridge Scheduler, SES domain identity with DKIM, Route 53 records and the default-landscape redirect,
   the directory seeding custom resource (only when empty).
3. CDK assertion tests and `cdk synth`.
4. Manual prerequisites done (Part C).
5. Deploy staging, **with your go-ahead**. Seed the first Admin.

**Done when:** staging is reachable at `staging.pi-status.huron.cssnprd.warhen.work` with Shibboleth sign-in.

## Phase 5: Notifications, daily job and Huron sync

1. Email templates and sending for every notice in A10.
2. The daily job: approaching-expiration reminders, marking and writing expirations, retrying Huron writes, the
   seven-day alert.
3. Automatic Huron writes on every PI status change, and the resync button.
4. Test landscape email: deploy email-forwarder on a subdomain of its own (for example
   `mail.pi-status.huron.cssnprd.warhen.work`) in a region where SES can receive mail, so sample people's addresses
   reach one inbox.

**Done when:** a full application in staging sends every expected email and its outcome appears in Huron.

## Phase 6: Reports and read API

1. The reports from Phase 1 against real data, with CSV export.
2. `GET /api/pi-status/{buid}` for other systems, behind a machine credential (an IAM-signed Function URL or an API
   key in Secrets Manager).

## Phase 7: Real implementations of the stubs

Each waits on something from outside, listed in Part C.

1. Organization tree lookup and walk-up (A8.2).
2. Type-ahead person search on the extended person current state table (A8.3).
3. HRS proposal/award lookup for one-time end dates (A6.6).
4. Invitations (A10).
5. Real `requiresOrReview` criteria (A5.7).

## Phase 8: Production

1. A dedicated Shibboleth registration on BU's production sign-in service; new metadata and keys in the context.
2. The production landscape deployed, with your go-ahead.
3. Any earlier approval records loaded as grants with history, if some turn up (none are known; an import harness can
   write them).

---

# Part C: Needed from outside the project

## Manual prerequisites (before Phase 4)

| Item | Who |
|---|---|
| us-east-1 certificate for `pi-status.huron.cssnprd.warhen.work` and `*.pi-status.huron.cssnprd.warhen.work`, DNS-validated; ARN into the context | Account owner |
| Ask AWS to take SES out of its sandbox (account-wide, per region) | Account owner |
| Confirm the dashboard's test Shibboleth keys secret is readable by this stack | Account owner |

## Changes in other projects (for Phase 7)

| Project | Change |
|---|---|
| `integration-huron-person` | Export `ReadOrganizations` and the position-choosing rules from `DataMapperOrg.ts` (or use `DataMapper` to map the CDM record); republish the package |
| `integration-huron-person-fargate` and `integration-core` | Extend the person current state table with name and organization fields, and a GSI for prefix search |

## Waiting on the client or on BU

| Item | Affects |
|---|---|
| Criteria for when OR staffer review is needed | `requiresOrReview` (A5.7) |
| Whether Huron or BU accepts `customProperties` for PI status | A9 |
| Whether Huron's organization tree places departments under their schools | A8.2 |
| A dedicated Shibboleth registration for production | Phase 8 |

## Still to decide (small, can wait until Phase 1 review)

| Item | Current default |
|---|---|
| Whether approaching-expiration reminders also go to the applicant | Submitters and OR staffers only (A10) |
