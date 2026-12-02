# PI Status: Simple Workflow

The PI status process reduced to its essentials, from a person needing PI status through to the decision. The
detailed rules from the specifications are in [SPECIFIED_WORKFLOW.md](SPECIFIED_WORKFLOW.md); the decisions behind
this diagram are in [PLAN.md](PLAN.md), sections A5 and A6.

```mermaid
flowchart TD
  start(["Person needs PI status"]) --> auto{"Already a PI<br/>automatically?"}
  auto -->|"Yes"| noapp(["No application needed"])
  auto -->|"No"| meets{"Meets criteria?"}
  meets -->|"No"| notelig(["Not eligible"])
  meets -->|"Yes"| prep["Anyone prepares the application<br/>and attaches the forms and artifacts"]

  prep -->|"Submitter submits"| stage["The next stage opens. Its reviewers<br/>weigh in, in any order: each endorses<br/>or declines, and may add requirements"]
  stage --> done{"Everyone in the<br/>stage endorsed?"}
  done -->|"Not yet"| stage
  done -->|"A decline stands"| declined(["Declined, until the<br/>reviewer retracts"])
  declined -.->|"Reviewer retracts"| stage
  done -->|"Yes"| more{"More reviewer<br/>stages?"}
  more -->|"Yes"| stage
  more -->|"No"| ready{"Every requirement<br/>met or waived?"}
  ready -->|"Not yet"| resolve["Reviewers or an OR staffer<br/>settle the requirements"]
  resolve --> ready
  ready -->|"Yes"| decide{"Final approver decides"}

  decide -->|"Approve"| granted(["Approved: PI status granted,<br/>with effective and expiration dates"])
  decide -->|"Deny, with a reason"| denied(["Denied"])
  stage -.->|"Final approver denies at any time,<br/>with a reason"| denied

  stage -.->|"Return for revision"| prep
  prep -.->|"Submitter withdraws<br/>before the decision"| withdrawn(["Withdrawn"])
```

Declined, Approved, Denied and Withdrawn are statuses, not endings: the application stays on the dashboard, and a
later action (retracting a decline, reopening, revoking, renewing) records a new status.

| Term | Meaning |
|---|---|
| **Submitter** | Someone acting for the applicant's home department, or the director of a university-wide center (as the policy requires). Anyone may prepare an application, but only a submitter can submit it |
| **Reviewer** | An approver before the final decision, such as a department chair or center director, or a dean |
| **Stage** | A group of reviewers who act at the same time, in any order. Stages act one after another; the final approver is always last. The Office of Research sets up the stages for each kind of application |
| **OR staffer** | Office of Research staff. Their review is optional, set by configuration |
| **Final approver** | The Vice President and Associate Provost for Research, or a designee |
| **Meets criteria** | The person's category and the policy's conditions allow them to apply |
| **Forms and artifacts** | The request form, letter of recommendation, CV, and any other supporting documents |
| **Requirements** | Things a reviewer says must be satisfied before approval. Each is met, unmet or waived |
| **Declined** | A reviewer has refused to endorse. It holds the application until the reviewer retracts it |
| **Denied** | The final approver's decision not to grant PI status |
