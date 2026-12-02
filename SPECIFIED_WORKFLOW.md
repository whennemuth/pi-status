# PI Status: What the Specifications Settle

These diagrams show only the sequencing and rules that the three documents in `docs/` state plainly. What the
specifications leave open is not drawn here; how each such point was decided is in [PLAN.md](PLAN.md), listed at the
[end](#not-shown-decided-in-planmd).

Sources, abbreviated in each diagram's caption:

- **Policy**: *Policy on Principal Investigator (PI) Status*, Office of Research
- **Form**: *Principal Investigator Status Request* form
- **ER**: *BU PI Eligibility Enhancement Request* (HRS v12), used here as the requirements for this app

---

## 1. Which eligibility class a person is in

*Source: Policy, "PI Status At-a-Glance" and sections (a), (b), (c).*

```mermaid
flowchart TD
  start(["Person's position, title, rank and percent time"]) --> cls{"Which policy class?"}
  cls -->|"(a) Automatic"| auto["Automatic PI status<br/>No request needed"]
  cls -->|"(b) No PI privileges"| none["Cannot serve as PI on grants<br/>submitted through BU, or on internal protocols"]
  cls -->|"(c) PI privileges with approval"| appr["May apply for PI status<br/>(diagram 2)"]
```

| Class | Who |
|---|---|
| **(a) Automatic** | Faculty at **50% time or more** in: standard unmodified positions (Assistant, Associate, Professor); University Professor; Clinical Assistant, Associate, Professor; Professor of the Practice; Research Assistant, Associate, Professor; Medical Campus Instructor (unmodified). **Also** undergraduates, graduate students and postdocs, but only for career-advancement fellowships or grants open only to trainees. |
| **(b) No PI privileges** | Visitors (all designations); adjunct faculty; Instructors on the Charles River and Fenway Campuses; short-term employees (less than two years); undergraduate and graduate students applying for research grants; industry partners. |
| **(c) With approval** | The eight categories (i) to (viii) in diagram 2. |

Automatic status is built into the appointment and needs no further approval "as long as there is no change in
status" (Policy, footnote 2). Every proposal still goes through Sponsored Programs, whatever the investigator's class.

---

## 2. Applying: criteria, category rules and approval type

*Source: Policy, section (c); Form, Sections 1 to 4.*

```mermaid
flowchart TD
  c(["Class (c): PI privileges with approval"]) --> gen{"Meets every general criterion?<br/>(Form Section 2)"}
  gen -->|"No"| noq["Does not qualify"]
  gen -->|"Yes"| cat{"Category"}

  cat --> c1["(i) Faculty under 50% time<br/>in an automatic position"]
  cat --> c2["(ii) Retired or emeriti faculty"]
  cat --> c3["(iii) Faculty with a future<br/>appointment start date"]
  cat --> c4["(iv) Associate Professor of the<br/>Practice, 50% time or more"]
  cat --> c5["(v) Lecturer"]
  cat --> c6["(vi) Research Scholar, Senior Research Scholar,<br/>Staff Scientist (Medical Campus)"]
  cat --> c7["(vii) Non-research administrative staff"]
  cat --> c8["(viii) Postdoctoral scholar"]

  c1 --> r1["Not a permanent employee (50% or more)<br/>of, and no full PI rights at,<br/>another institution, company or organization"]
  c2 --> r2["Approved for an extension of service,<br/>reviewed annually by the Provost or designee"]
  c3 --> r3["Appointment approved by the Provost.<br/>Project start not before appointment start.<br/>Award not accepted until appointment begins."]
  c5 --> r5["Project-specific PI status only"]
  c7 --> r7a["Facilities, construction, administrative or<br/>infrastructure grants: approval of the relevant<br/>Provost (campus) or the VPR (university-wide)"]
  c7 --> r7b["Research grants: meets a programmatic need<br/>of the University and fits the person's job<br/>(Form Section 4)"]
  c8 --> r8["Award under $250k total direct costs.<br/>No direct supervision of research personnel<br/>or student progress. Mentoring from the<br/>sponsoring faculty member. (Form Section 3)"]

  c4 --> type
  c6 --> type
  r1 --> type
  r2 --> type
  r3 --> type
  r7a --> type
  r7b --> type
  r5 --> onetime
  r8 --> onetime

  type{"Approval requested<br/>(Form Section 1)"}
  type -->|"Blanket"| blanket["Blanket PI status: five years"]
  type -->|"One-time"| onetime["One-time PI status: this project only"]
```

**General criteria** (Policy, section (c); Form Section 2), all of which must hold:

1. The applicant is a paid, full-time employee, and the employment is expected to continue for the life of the
   project.
2. The applicant will be involved in the project in a significant manner. Primary responsibility may not be delegated
   to anyone who doesn't qualify for, and hasn't been approved for, PI status.
3. There will be enough resources for the project (equipment, space, personnel) from the grant or the department.
4. For each graduate student on the project, a qualified faculty member is identified to oversee the student's
   research and education. (The form says to leave this blank if it doesn't apply.)

**Approval type limits:** postdocs can't request blanket status (Form Section 1), and lecturers get project-specific
status only (Policy, (c)(v)). Every other category may request either.

---

## 3. What a request must contain, who files it, and when

*Source: Policy, "Application for PI Status"; Form, Sections 1 to 5.*

```mermaid
flowchart LR
  who{"Who files"} -->|"Usual case"| dept["Applicant's home department"]
  who -->|"University-wide center or institute"| ctr["Center or institute director"]

  dept --> pkg
  ctr --> pkg

  subgraph pkg["The request package"]
    direction TB
    f["Completed request form<br/>Sections 1 and 2 always<br/>Section 3 for postdocs only<br/>Section 4 for administrative staff only"]
    l["Letter of recommendation<br/>(Form Section 5; topics below)"]
    cv["Updated CV"]
  end

  pkg --> due["Sent to the Office of Research<br/>at least one month before the<br/>Proposal Summary Form for the project"]
```

**Form Section 1** captures: applicant name, email, title or role, college/school, department/center,
supervisor/mentor name and email, and the approval type requested.

**Form Section 3 (postdocs)** adds: hire date, end date, and, if the appointment ends before the proposed award ends,
the reappointment plans and funding sources (or a statement that the award fully covers the postdoc's salary).

**Letter of recommendation** topics (Policy; Form Section 5):

1. How the proposed research or project fits the interests of the department, center or institute.
2. The applicant's qualifications for competing for external funding with a reasonable chance of success.
3. The applicant's demonstrated ability to carry out a PI's responsibilities: meeting a project's programmatic
   objectives and managing its finances and personnel.
4. For postdocs: the mentoring plan that prepares the postdoc for a PI's obligations, and a reappointment plan
   (including funding) if their appointment ends before the project does.

---

## 4. The approval sequence

*Source: Form, "Approvals" block; Policy, "Application for PI Status"; ER, "Decision Management".*

The form has three signatures, in this order. The policy says applications are sent to the Office of Research for
approval by the Vice President and Associate Provost for Research.

```mermaid
flowchart LR
  sub(["Request filed"]) --> s1["Department Chair or<br/>Institute/Center Director"]
  s1 --> s2["Dean"]
  s2 --> orx["Office of Research<br/>receives it"]
  orx --> s3{"Vice President and Associate<br/>Provost for Research<br/>(or designee) decides"}
  s3 --> ap["Approved"]
  s3 --> dn["Denied"]
  sub -.-> wd["Withdrawn"]

  subgraph pre["Approvals some categories need (diagram 2); their place in the sequence isn't specified"]
    direction TB
    p2["(ii) Extension of service:<br/>Provost or designee, annually"]
    p3["(iii) Future appointment:<br/>approved by the Provost"]
    p7["(vii) Infrastructure grants:<br/>relevant Provost or VPR"]
  end
  pre -.-> s3
```

For each decision, the app records (ER, "Decision Management" and "Acceptance Criteria"):

- the outcome: Approved, Denied or Withdrawn ("or other supported outcomes");
- the decision date and the approvers;
- each approval or denial action, who took it, when, and their comments;
- any conditions attached to the approval.

---

## 5. PI status after approval

*Source: ER, "Contact-Level PI Status", "Expiration Management", "Renewal", "Centralized History" and "Acceptance
Criteria"; Form Section 1 and Policy (c) for the durations.*

```mermaid
stateDiagram-v2
  [*] --> Active: Request approved
  Active --> ApproachingExpiration: Expiration date is near
  ApproachingExpiration --> Expired: Expiration date passes
  ApproachingExpiration --> Renewed: Renewal approved
  Expired --> Renewed: Renewal approved
  Renewed --> Active: New authorization takes effect

  note right of Active
    Held on the person, not on a proposal.
    Has an effective date and an expiration date.
    Blanket status lasts five years.
    One-time status covers one project.
  end note

  note right of ApproachingExpiration
    The app identifies these approvals
    and notifies the appropriate users.
  end note
```

What the specifications fix about the status record:

- PI status belongs to the **person**. One authorization can cover several proposals while it's in effect (ER).
- It has an **effective date** and an **expiration date** (ER). Blanket status lasts **five years** (Form, Policy),
  but the app's standard duration must be **configurable**, not hard-coded (ER).
- Renewal keeps the earlier authorization's history (ER).
- Pending and completed requests, approvals, denials, documents, comments, effective periods and renewals all stay
  available after expiration or renewal (ER).
- Separate rights control who can submit, approve, administer, and view PI status details and history. The
  high-level status may be visible more widely than the request documents and approval history (ER, "Security /
  Permission Considerations").

---

## Not shown (decided in PLAN.md)

The specifications leave these open, so the diagrams don't draw them. Each has since been decided:

- Whether the Office of Research reviews a request before the decision, and what triggers that review: an optional
  plate step, with the criteria still to come from the client (PLAN.md, A5.7).
- How a route is chosen, the routing exceptions, and changes to a request's route in progress: plates, stages and
  pairings (A5).
- Where the category-specific approvals in diagram 4 fit in the sequence: optional plate roles, placed by the Office
  of Research (A5).
- Delegates and designees: set up by OR staffers or Admin (A3).
- When one-time and emeriti status end, and who sets a blanket approval's effective date (A6.3, A6.6).
- What conditions look like and whether any are tracked: requirements versus conditions of approval (A6.2, A6.3).
- Notifications and invitation links (A10).
- Writing the status back to Huron (A9).
- The policy's sentence that "exceptions to the policy will only be made under very special circumstances" via the
  request form could refer to class (c) itself, or allow requests from people in class (b). Decided: the stricter
  reading, so class (b) people can't apply (A4.3).
