# Your role: Final approver

You decide applications. The policy gives the decision to the **Vice President and Associate Provost for Research**,
and the form allows a **designee**. You're always the last stage of every application's route.

## What you're expected to do

```mermaid
flowchart TD
  wait(["Every earlier stage is complete:<br/>you're emailed"]) --> read["Read the application, its endorsements,<br/>requirements and documents"]
  read --> req{"Every requirement<br/>met or waived?"}
  req -->|"No"| settle["Settle them: mark met, or waive<br/>with a reason, or return for revision"]
  settle --> req
  req -->|"Yes"| decide{"Your decision"}
  decide -->|"Approve"| approve["Set the effective date (default: today)<br/>and any conditions of approval"]
  approve --> granted(["PI status granted"])
  decide -->|"Deny, with a reason"| denied(["Denied"])
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class read,settle,approve you
  class wait wait
  class granted good
  class denied stop
```

1. **Read** the application, the reviewers' endorsements, the requirements and the documents.
2. **Settle the requirements.** You can mark them met, or waive one with a written reason.
3. **Approve** when your stage is open and every requirement is met or waived. Set the **effective date**, which
   defaults to the approval date, and add any **conditions of approval** (terms attached to the granted status, from
   the Office of Research's list or in your own words).
4. **Or deny**, with a reason. You can deny at any time, even before your stage opens.

The applicant is emailed the decision, with the reason if it's denied. An approval is written to the person's record
in Huron.

## When you can approve, and when you can deny

```mermaid
flowchart LR
  subgraph approve["Approve"]
    direction TB
    a1["Your stage is open<br/>(every earlier stage complete)"] --> a2["No decline standing"] --> a3["Every requirement<br/>met or waived"]
  end
  subgraph deny["Deny"]
    direction TB
    d1["At any time, with a reason"]
  end
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class a1,a2,a3 good
  class d1 stop
```

A reviewer's **decline** blocks approval, and you can't override it: the policy and the form require the reviewers'
signatures. If you disagree with a decline, ask the reviewer to reconsider, or return the application for revision.

## How long PI status lasts

| Approval type | Duration |
|---|---|
| **Blanket** | Five years from the effective date by default |
| **One-time** | Until the project's end date, entered by the submitter |
| **Emeriti** | One year by default, following the annual extension-of-service review |

## What you can do

| You can | Where |
|---|---|
| See the applications waiting on you | Queue |
| Read any application on your route, with its documents | Application detail |
| Approve, with the effective date and conditions of approval | Application detail |
| Deny at any time, with a reason | Application detail |
| Waive a requirement, with a reason, or mark one met | Application detail |
| Return an application for revision | Application detail |
| Reopen a denied application, with a reason | Application detail |
| See people's PI status and the reports | People, Reports |

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Approve while a reviewer's decline stands | A decline is that reviewer's refusal to sign | Only that **reviewer** can retract it |
| Approve before every earlier stage is complete | Every signature on the route is required | The **reviewers** in those stages |
| Change an application's route | Routes are the Office of Research's to set | An **OR staffer** |
| Revoke a PI status already granted | Revocation is an administrative action | An **OR staffer** |
| Decide an application about yourself | No one decides their own case | Another **final approver** (a designee) |
