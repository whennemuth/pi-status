# Your role: Status viewer

You're in **Sponsored Programs**. You look up whether a person holds PI status, and since when and until when, so you
can tell whether they may serve as PI on a proposal. You also see the reports.

## What you're expected to do

```mermaid
flowchart TD
  q(["Can this person be PI on this proposal?"]) --> look["Look up the person"]
  look --> s{"Their PI status"}
  s -->|"Active, blanket"| yes["Yes, for any eligible project<br/>until it expires"]
  s -->|"Active, one-time"| one["Only for the project it names"]
  s -->|"Approaching expiration"| soon["Yes, but a renewal is due"]
  s -->|"Expired, revoked, or none"| no["Not on this basis: the department<br/>may need to apply"]
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class q,look you
  class yes good
  class one,soon wait
  class no stop
```

Green is a yes, amber a yes with a limit or a deadline, red a no on this basis.

Remember that many faculty are PIs **automatically** through their appointment, so they have no record here. "No PI
status in this app" doesn't by itself mean "not a PI".

## What a person's PI status shows

```mermaid
stateDiagram-v2
  [*] --> Active: Approved
  Active --> Approaching: Expiration is near
  Approaching --> Expired: Expiration date passes
  Approaching --> Renewed: Renewal approved
  Expired --> Renewed: Renewal approved
  Active --> Revoked: Office of Research revokes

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

For each grant: the status, the approval type (blanket or one-time, and the project), the effective and expiration
dates, the request number and any conditions of approval, plus the history of earlier grants and applications.

## The reports

| Report | Shows |
|---|---|
| Active | Everyone whose PI status is in effect |
| Approaching expiration | Expiring in 30, 60 or 90 days |
| Expired | PI status that has lapsed |
| Pending by stage | Applications in review, and where they wait |
| By school and department | Applications and grants per unit |
| Time to decision | How long applications take |

Each can be exported as CSV.

## What you can do

| You can | Where |
|---|---|
| Look up a person's PI status and its history | Person PI status |
| See the reports, and export them | Reports |

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Open an application's documents | The status may be seen widely; the documents may not | The people on the application's route, and the Office of Research |
| Change anything about a PI status | It's set by the decision, or by the Office of Research | The **final approver** decides; an **OR staffer** revokes |

Like everyone who signs in, you can also prepare a draft application for someone else (see the Preparer guide).
