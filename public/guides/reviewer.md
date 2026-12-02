# Your role: Reviewer

You review applications whose **route** names you: as a department chair or center director, a dean, or another
official the Office of Research has added (a Provost or the Vice President for Research, for example). Your
endorsement takes the place of your signature on the paper form. If you're a **delegate**, you act for someone, under
your own name.

## Where you come in

An application's route is a series of **stages**. Everyone in a stage reviews at once, in any order; the next stage
opens when everyone in the current one has endorsed. The final approver is always last.

```mermaid
flowchart LR
  sub(["Submitted"]) --> s1
  subgraph s1["Stage 1 (for example)"]
    direction TB
    chair["Chair or<br/>center director"]
    dean["Dean"]
    orr["OR staffer review<br/>(optional)"]
  end
  s1 -->|"everyone endorsed"| s2
  subgraph s2["Last stage"]
    fa["Final approver"]
  end
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class chair,dean,orr you
  class sub,fa other
```

You're one of the reviewers in blue; who else shares your stage depends on the application's route.

When your stage opens, you get an email with a link, and the application appears on your **Queue**.

## What you're expected to do

```mermaid
flowchart TD
  open(["Your stage opens: you're emailed"]) --> read["Read the application and its documents"]
  read --> q{"Is anything missing or wrong?"}
  q -->|"Something must be satisfied first"| req["Add a requirement"]
  q -->|"The submitter needs to change it"| ret["Return it for revision, with a note"]
  q -->|"No"| decide{"Your decision"}
  req --> decide
  decide -->|"Endorse"| end1(["Endorsed"])
  decide -->|"Decline, with a reason"| end2(["Declined: it can't be approved<br/>until you retract"])
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class read,req,ret you
  class open wait
  class end1 good
  class end2 stop
```

1. **Read** the application, its answers and its documents.
2. **Add requirements** for anything that must be satisfied before it can be approved, as free text or from the
   Office of Research's list. Mark them met when they are.
3. **Return it for revision** if the submitter needs to change something. Everyone pauses until it's resubmitted;
   your endorsement or decline stands unless you revisit it.
4. **Endorse or decline.** A decline needs a reason. It holds the application, and no one can override it: the final
   approver can't approve until you retract your decline. You can change your own action later; the change is
   recorded, not overwritten.

## Requirements

```mermaid
stateDiagram-v2
  [*] --> Unmet: Added
  Unmet --> Met: Marked met
  Met --> Unmet: Marked unmet
  Unmet --> Waived: Waived, with a reason
  Waived --> Unmet: Marked unmet

  note right of Waived
    Only an OR staffer or the
    final approver can waive
  end note

  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  class Unmet wait
  class Met good
  class Waived good
```

Amber holds the application back; green lets it go on.

Any reviewer whose stage is open or complete, and any OR staffer, can mark a requirement met or unmet. If someone
changes one you added, you're told. Disagreements have to be settled: the application can't be approved while any
requirement is unmet.

## What you can do

| You can | Where |
|---|---|
| See the applications waiting on you | Queue |
| Read an application on your route, with its documents | Application detail |
| Endorse or decline (with a reason), and change your own action | Application detail |
| Add requirements, and mark them met or unmet | Application detail |
| Return an application for revision | Application detail |
| As the chair or director, attach the letter of recommendation to a draft from your unit | Application detail (your unit's applications are on Home) |

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Act before your stage opens | Stages run in the order the route sets | Reviewers in the open stage |
| Act on an application whose route doesn't name you | Your endorsement counts only where you're a signer | The reviewers on its route |
| Waive a requirement | A waiver overrides the requirement rather than confirming it | An **OR staffer** or the **final approver** |
| Approve or deny | That's the final decision | The **final approver** |
| Change the route, or remove someone's decline | A decline can only be retracted by the reviewer who made it | An **OR staffer** changes routes; no one removes a decline |
| Act for someone else | Your endorsement is your signature | A **delegate** set up in the approver directory acts under their own name |
| Review an application about yourself, even when its route names you (say, as chair) | No one decides their own case | The other reviewers; your step comes up unassigned, and an **OR staffer** assigns someone else |
