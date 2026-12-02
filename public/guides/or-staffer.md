# Your role: OR staffer

You're the **Office of Research** in the app. You set up who reviews what, may review applications yourself, handle the
exceptions the rules can't, and keep PI status accurate in Huron. You can see every application and use the reports.

## Your work at a glance

```mermaid
flowchart TD
  you(["OR staffer"]) --> config["Configure the app"]
  you --> review["Review applications<br/>(the optional OR review step)"]
  you --> exceptions["Handle exceptions"]
  you --> status["Look after PI status"]
  config --> c1["Plates and stages"]
  config --> c2["Pairings"]
  config --> c3["Approver directory"]
  config --> c4["Durations, eligibility rules,<br/>conditions list, email templates"]
  exceptions --> e1["Disputed 'not eligible' results"]
  exceptions --> e2["Applicants not in BU's records"]
  exceptions --> e3["Route changes in progress"]
  exceptions --> e4["Waiving requirements"]
  status --> s1["Revoke"]
  status --> s2["Resync to Huron"]
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  class you,config,review,exceptions,status you
```

## Routes: plates, stages and pairings

A **plate** is a route template: roles, grouped into **stages**. Roles in a stage review at once; stages go in order;
the final approver is always alone in the last stage.

```mermaid
flowchart LR
  subgraph buffet["Every role (the buffet)"]
    direction TB
    r1["Chair or Center Director"]
    r2["Dean"]
    r3["OR staffer review"]
    r4["Provost"]
    r5["VPR"]
    r6["Final approver"]
  end
  buffet -->|"remove what isn't needed,<br/>drag the rest into stages"| plate
  subgraph plate["A plate"]
    direction TB
    p1["Stage 1: Chair or Director, Dean, OR staffer review"]
    p2["Stage 2: Final approver"]
    p1 --> p2
  end
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef signer fill:#ece6f6,stroke:#6f42c1,stroke-width:2px,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class r1,r2,r6 signer
  class r3,r4,r5 other
  class p1,p2 you
```

Purple marks the locked roles; gray, the roles you add when a plate needs them; blue, the plate you build.

- **Locked roles.** Every plate keeps the **Chair or Center Director** (the policy requires their signature), the
  **Dean** (the form requires theirs) and the **final approver**. You can arrange them into stages but not remove them.
- **Default plate.** Stage 1: Chair or Director, Dean and OR staffer review together. Stage 2: the final approver.
- **The OR staffer review** is a plate step. When its stage opens, the app decides whether this application needs
  it. For now it always does, until the criteria are settled.

**Pairings** choose a plate when an application is submitted: a short ordered list, each matching a few facts
(category, approval type, department or university-wide center, campus). The first match wins; with none, the default
plate applies.

```mermaid
flowchart TD
  submitted(["Application submitted"]) --> p1{"Pairing 1 matches?"}
  p1 -->|"Yes"| use1["Use its plate"]
  p1 -->|"No"| p2{"Pairing 2 matches?"}
  p2 -->|"Yes"| use2["Use its plate"]
  p2 -->|"No"| more{"... the rest of the list"}
  more -->|"No match"| def["Use the default plate"]
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class use1,use2 good
  class def other
```

Each application keeps its own copy of its route, so editing a plate never changes applications already in progress.

## Changing an application's route in progress

You can adjust any application's route for an unusual case, always with a reason:

```mermaid
flowchart TD
  step{"Has the step's reviewer acted?"} -->|"No"| change["You may remove it, reassign it,<br/>or move it to another stage"]
  step -->|"Yes: endorsed or declined"| keep["It stays: its action is the record.<br/>A decline can't be bypassed this way"]
  final["The final approver's step"] --> stays["Always stays, and always last"]
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class change good
  class keep,stays stop
```

Green is what you may change; red, what stays as it is.

You can also swap in another plate for the steps nobody has acted on, or add stages after the open one. Reviewers
added or removed are told.

## The approver directory

The directory says who fills each role for each unit: chairs, directors, deans, other roles, their **delegates**, and
the unit's **submitters**. An application's reviewers are found by starting at the applicant's department and going up
to the nearest unit with someone in each role.

In the buffet's terms, the directory **stocks** each dish: the Plates tab shows on each role how many people it lists.
To add a role the buffet doesn't have, set it out on the Plates tab, then stock it here; a plate that serves an
unstocked role gets an unassigned step for you to fill.

You may make someone the final approver or VPR, but never yourself, and Admin is told of every such assignment.

## Exceptions only you can handle

| Exception | What you do |
|---|---|
| A preparer disputes a "not eligible" pre-check | Decide whether the person really is outside class (b): confirm, and it can be submitted; or find they may not apply, saying why (the preparer sees it and may dispute again) |
| An applicant isn't in BU's HR records or Huron | Allowed only for faculty whose appointment starts in the future; confirm the person, or find they may not apply, before it can be submitted |
| A requirement no longer applies | Waive it, with a reason (the final approver can too) |
| An unusual case needs a different route | Change the route in progress |
| A PI status must end early | Revoke it, with a reason |
| PI status didn't reach Huron | You're alerted after a set time (seven days by default); resync from the person's page |
| A route names the applicant (a chair or dean applies) | Their step comes up unassigned, since no one reviews their own application: assign someone else by changing the route |

## PI status in Huron

```mermaid
sequenceDiagram
  participant App
  participant Huron
  box rgb(219,232,246) You
    actor OR as You (OR staffer)
  end
  App->>Huron: PI status changes (approved, renewed, expired, revoked)
  alt The person is in Huron
    Huron-->>App: Saved
  else Not there yet
    App->>App: Retry daily
    App-->>OR: Alert if it still fails after the set time
    OR->>App: Resync, once the person is there
  end
```

## What you can do

| You can | Where |
|---|---|
| Configure plates, pairings, the approver directory, durations, eligibility rules, the conditions list and email templates | Configuration |
| See every application, the disputes and confirmations waiting on you, and PI status not yet in Huron | OR workspace |
| Review applications at the OR staffer review step, and add, mark and waive requirements | Application detail |
| Change a route in progress, and return applications for revision | Application detail |
| Revoke PI status, and resync it to Huron | People |
| Prepare drafts, see people's PI status and the reports | Prepare, People, Reports |

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Approve or deny | That's the final decision | The **final approver** |
| Remove a reviewer's decline, or a step someone has acted on | Their action is the record | Only the **reviewer** can retract their decline |
| Remove the Chair or Director, Dean or final approver from a plate | The policy and the form require their signatures | No one |
| Make yourself the final approver or VPR | No one should approve their own access to decide | Another **OR staffer**, or an **Admin** |
| Handle an application about yourself (confirm its pre-check, review it, waive its requirements, change its route) | No one decides their own case | Another **OR staffer** |
| Give the applicant a step on their own route | No one reviews their own application | Assign someone else |
| Submit for a department | Submission is the department's | The unit's **submitters** |
