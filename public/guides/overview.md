# How PI status works

Principal Investigator (PI) status is BU's permission for a person to serve as PI on sponsored projects and internal
protocols. Many faculty hold it automatically through their appointment. Others can hold it only after it's approved,
and this app is where those applications are prepared, reviewed, decided and tracked.

PI status belongs to the **person**, not to a proposal. Once approved, it covers every eligible project until it
expires, unless it was approved for one project only.

## Who can hold PI status

The *Policy on Principal Investigator (PI) Status* puts everyone in one of three classes.

```mermaid
flowchart TD
  person(["A person's position, title,<br/>rank and percent time"]) --> cls{"Policy class"}
  cls -->|"(a) Automatic"| auto["Already a PI<br/>No application needed"]
  cls -->|"(b) No PI privileges"| none["Can't serve as PI<br/>and can't apply"]
  cls -->|"(c) With approval"| apply["May apply<br/>through this app"]
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class person other
  class auto good
  class apply wait
  class none stop
```

| Class | Who, in brief |
|---|---|
| **(a) Automatic** | Faculty at 50% time or more in standard, clinical, research and practice professorships, University Professors, and Medical Campus instructors; trainees for trainee-only fellowships |
| **(b) No PI privileges** | Visitors, adjunct faculty, Charles River and Fenway Campus instructors, employees for less than two years, students on research grants, industry partners |
| **(c) With approval** | Faculty under 50% time, retired or emeriti faculty, faculty with a future start date, Associate Professors of the Practice, Lecturers, Research Scholars and Staff Scientists, non-research administrative staff, and postdocs |

## The application, from start to decision

```mermaid
flowchart TD
  prep["A preparer fills in the application<br/>and attaches the documents"] --> sub["A submitter for the applicant's<br/>department or center submits it"]
  sub --> stages["Reviewers weigh in, stage by stage<br/>(chair or director, dean, and others)"]
  stages --> ready{"Everyone endorsed and<br/>every requirement met or waived?"}
  ready -->|"Not yet"| stages
  ready -->|"Yes"| final{"The final approver decides"}
  final -->|"Approve"| approved(["Approved: PI status granted"])
  final -->|"Deny"| denied(["Denied"])
  stages -.->|"Return for revision"| prep
  classDef dept fill:#dff3f1,stroke:#1b7c74,color:#1f2328
  classDef signer fill:#ece6f6,stroke:#6f42c1,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class prep,sub dept
  class stages signer
  class approved good
  class denied stop
```

Reviewers are grouped in **stages**. Everyone in a stage can act at once, in any order, and the next stage opens when
everyone in the current one has endorsed. The final approver, the Vice President and Associate Provost for Research
or a designee, always comes last.

## Who takes part

```mermaid
flowchart TD
  preparer["Preparer<br/>(any BU user)"] -->|"sends the draft to"| submitter["Submitter<br/>(the applicant's department)"]
  submitter -->|"submits to"| reviewers["Reviewers<br/>(chair or director, dean, ...)"]
  reviewers -->|"endorse, then"| approver["Final approver"]
  or["OR staffer<br/>(Office of Research)"] -.->|"configures routes,<br/>may review, resolves exceptions"| reviewers
  approver -->|"decision email"| applicant["Applicant<br/>(email only)"]
  viewer["Status viewer<br/>(Sponsored Programs)"] -.->|"looks up"| status[("People's<br/>PI status")]
  approver -->|"grants"| status
  classDef dept fill:#dff3f1,stroke:#1b7c74,color:#1f2328
  classDef signer fill:#ece6f6,stroke:#6f42c1,color:#1f2328
  classDef office fill:#e7ebf0,stroke:#4a5a6d,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  class preparer,submitter dept
  class reviewers,approver signer
  class or,viewer office
  class applicant other
  class status good
```

The colors group the roles: green-blue for the applicant's department, purple for the officials who sign, slate for
the Office of Research and Sponsored Programs.

| Role | In one line |
|---|---|
| **Preparer** | Anyone signed in: prepares a draft application for someone else |
| **Submitter** | Acts for a department or center: finishes, submits and follows its applications |
| **Reviewer** | A chair or director, dean, or other official on an application's route: endorses or declines |
| **Final approver** | The Vice President and Associate Provost for Research, or a designee: approves or denies |
| **OR staffer** | The Office of Research: configures the app, may review, and handles exceptions |
| **Status viewer** | Sponsored Programs: looks up people's PI status and the reports |
| **Admin** | Runs the app: who holds which roles, and the audit trail |
| **Applicant** | The person applying: doesn't use the app, and is told the outcome by email |

You see only the pages and buttons your roles allow. Everything you do is recorded.

**No one decides their own case.** If you apply for PI status yourself, you take no part in deciding your application,
whatever roles you hold: you may prepare it, but someone else from your department attaches the letter and submits it,
and others review and decide it. If its route would name you (say, you chair the department), an OR staffer assigns
someone else.

## What happens to an application

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InReview: Submitted
  InReview --> Returned: Returned for revision
  Returned --> InReview: Resubmitted
  InReview --> Declined: A reviewer declines
  Declined --> InReview: The reviewer retracts
  InReview --> Approved: Final approver approves
  InReview --> Denied: Final approver denies
  Declined --> Denied: Final approver denies
  Denied --> InReview: Final approver reopens
  InReview --> Withdrawn: Submitter withdraws
  Withdrawn --> InReview: Submitter reopens

  InReview: In review
  Returned: Returned for revision

  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class Draft other
  class Withdrawn other
  class InReview wait
  class Returned wait
  class Approved good
  class Declined stop
  class Denied stop
```

Nothing is ever deleted, except a draft that was never submitted. Every change is recorded with who made it, when and
why.

- **Declined** means a reviewer won't endorse it. Only that reviewer can take it back, and the application can't be
  approved until they do.
- **Denied** is the final approver's decision.

## PI status after approval

```mermaid
stateDiagram-v2
  [*] --> Active: Approved
  Active --> Approaching: Expiration is near
  Approaching --> Expired: Expiration date passes
  Approaching --> Renewed: Renewal approved
  Expired --> Renewed: Renewal approved
  Active --> Revoked: Office of Research revokes
  Renewed --> [*]

  Approaching: Approaching expiration

  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class Active good
  class Renewed good
  class Approaching wait
  class Expired stop
  class Revoked stop
```

| Approval type | How long it lasts |
|---|---|
| **Blanket** | Five years by default, for any eligible project. Not available to postdocs or lecturers |
| **One-time** | One named project, until the end date set for it |
| **Emeriti** | One year by default, following the annual review of their extension of service |

Reminders go out 90, 60 and 30 days before PI status expires. A renewal is a new application, linked to the earlier
one, which stays on record. The current status is also written to the person's record in Huron.
