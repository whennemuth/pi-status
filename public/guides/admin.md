# Your role: Admin

You run the app itself: who holds which roles, the audit trail, and seeing the app as someone else sees it when you
support them. You can also do everything the other roles can, but your actions are recorded under your own name like
anyone's.

## Getting a landscape started

```mermaid
flowchart LR
  deploy(["Deployment"]) --> seed["The first Admin and the approver<br/>directory are loaded from the<br/>landscape's settings, once"]
  seed --> or["You give the Office of Research<br/>staff the OR staffer role"]
  or --> dir["They keep the approver directory,<br/>routing templates and settings current"]
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class or you
  class deploy,seed,dir other
```

The seed loads only into an empty directory, so later deployments never overwrite changes made in the app.

## Roles, policies and actions

A **role** is a set of **policies**, and a policy a set of **actions**. Every page and button needs an action: you see
a page only if one of your roles grants an action it needs, and the server refuses any request your roles don't allow.

```mermaid
flowchart LR
  subgraph roles["Roles"]
    direction TB
    pr["Preparer (everyone)"]
    sv["Status viewer"]
    sb["Submitter"]
    rv["Reviewer"]
    fa["Final approver"]
    os["OR staffer"]
  end
  subgraph policies["Policies"]
    direction TB
    P1["Preparing"]
    P2["Submitting"]
    P3["Reviewing"]
    P4["Deciding"]
    P5["Status reading"]
    P6["Administering"]
    P7["Access administration"]
    P8["Audit review"]
  end
  pr --> P1
  sv --> P5
  sb --> P1
  sb --> P2
  rv --> P3
  fa --> P3
  fa --> P4
  fa --> P5
  os --> P1
  os --> P3
  os --> P5
  os --> P6
  classDef dept fill:#dff3f1,stroke:#1b7c74,color:#1f2328
  classDef signer fill:#ece6f6,stroke:#6f42c1,color:#1f2328
  classDef office fill:#e7ebf0,stroke:#4a5a6d,color:#1f2328
  class pr,sb dept
  class rv,fa signer
  class os,sv office
```

**Admin** holds every policy, including the two no other role has: access administration and audit review.

| Policy | Actions |
|---|---|
| Preparing | Prepare drafts for others |
| Submitting | Submit, withdraw and resubmit a unit's applications |
| Reviewing | Endorse or decline, add requirements, return for revision |
| Deciding | Approve or deny |
| Status reading | See people's PI status and the reports |
| Administering | The Office of Research's work on applications, and the app's configuration |
| Access administration | Manage who holds which roles; impersonate |
| Audit review | Read the audit trail |

Everyone who signs in holds **Preparer** without being given it. On the Access page, a role another of a person's roles
already covers is dropped when you save, and no change may leave the app without an Admin.

## Impersonating someone

```mermaid
sequenceDiagram
  box rgb(219,232,246) You
    actor You as You (Admin)
  end
  participant App
  You->>App: Impersonate a person
  App-->>You: Every page as their roles show it
  Note over You,App: Viewing only: buttons that would change<br/>something are left out, and the server refuses changes
  You->>App: Stop impersonating
  App-->>You: Your own roles again
```

Impersonation is for support: seeing exactly what someone sees. You can't act as them. Endorsements and decisions are
electronic signatures, so acting as someone would record an approval they never gave. To let someone act on another's
behalf, the Office of Research sets up a **delegate** in the approver directory, who acts under their own name.

## The audit trail

Every refusal, every change, and every read of an application's details or documents is recorded: who, when, what, and
the outcome. Records are never deleted. While you impersonate, records name both you and the person you're viewing as.

## What you can do

| You can | Where |
|---|---|
| Give and take away roles, for one person or several at once | Access |
| See exactly what someone else sees | Impersonate (top bar) |
| Read the audit trail, filtered by person or action | Audit trail |
| Everything the other roles can | Their pages |

## What you can't do

| You can't | Because |
|---|---|
| Act as someone you impersonate | Their endorsements and decisions are their signatures; use a delegate instead |
| Leave the app without an Admin | Someone must always be able to manage roles |
| Delete audit records | The trail is the app's record of what happened |
