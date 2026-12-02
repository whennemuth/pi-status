# Your role: Preparer

Everyone who signs in is a preparer. You can **prepare a draft application for someone else**: fill in the form,
attach the supporting documents, and hand the draft to the applicant's department, whose submitters finish and submit
it.

## What you're expected to do

```mermaid
flowchart TD
  start(["Prepare a new application"]) --> who["Find the applicant<br/>(search by name or BUID)"]
  who --> check{"Eligibility pre-check"}
  check -->|"Appears to be a PI already"| auto["Usually no application is needed.<br/>You may continue if the data is wrong"]
  check -->|"Not eligible: class (b)"| blocked["The application can't be submitted.<br/>You may dispute the classification"]
  check -->|"May apply: class (c)"| cat["The likely category is preselected"]
  auto --> form
  cat --> form["Fill in the form: the sections<br/>for the applicant's category"]
  blocked -.->|"dispute, with an explanation"| or["An OR staffer confirms the person<br/>isn't in class (b)"]
  or -.-> form
  form --> docs["Attach the CV and any other documents"]
  docs --> send(["Send the draft to the department's submitters"])
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  classDef stop fill:#fbe4e3,stroke:#c4302b,stroke-dasharray:5 3,color:#1f2328
  class start,who,form,docs,send you
  class or other
  class cat good
  class auto wait
  class blocked stop
```

Blue is what you do; gray is someone else's step. Green, amber and red mark a result that lets you go on, one to
look at, and one that stops the application.

1. **Find the applicant.** The app looks up their appointments and runs the eligibility pre-check.
2. **Read the pre-check result.** It's guidance from HR data and can be wrong:
   - **Appears to be a PI already**: their appointment probably carries PI status, so no application is needed.
   - **Not eligible**: the policy gives people in class (b) no PI privileges, so the application can't be submitted.
     If the data is wrong, dispute it with an explanation; an OR staffer then decides. If they find the person may
     not apply, you see why, and can dispute again with more to show.
   - **May apply**: the app preselects the likely category, so the form shows the right sections.
3. **Fill in the form.** Section 1 (the applicant), Section 2 (the criteria), and Section 3 (postdocs only) or
   Section 4 (administrative staff only) when they apply. Choose **blanket** (five years) or **one-time** (one project)
   status. Postdocs and lecturers can only have one-time status.
4. **Watch the deadline.** Applications are due a month before the project's Proposal Summary Form. The app warns you
   when the date is closer, and the warning stays on the application.
5. **Attach the documents.** The applicant's updated CV and any other supporting documents. The letter of
   recommendation is attached by the department (below).
6. **Send the draft** to the department's submitters.

## What you can do

| You can | Where |
|---|---|
| Start a draft for someone else | Home → Prepare |
| Run the pre-check and dispute a "not eligible" result | Prepare |
| Fill in the form and attach documents (not the letter) | Prepare |
| Send a finished draft to the department's submitters | Prepare |
| Edit an application that was returned for revision, if you prepared it | Application detail |
| Delete a draft that was never submitted | Home |

```mermaid
sequenceDiagram
  box rgb(219,232,246) You
    actor You as You (preparer)
  end
  participant App
  box rgb(241,242,244) Someone else
    actor Sub as Department submitter
  end
  You->>App: Start a draft and choose the applicant
  App-->>You: Pre-check result
  You->>App: Fill in the form, attach documents
  You->>App: Send to the department's submitters
  App-->>Sub: "A draft is waiting for you"
  Sub->>App: Attach the letter, then submit
  Note over App: If it's returned for revision,<br/>you and the submitters can edit it again
```

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Submit an application | The policy lets only the applicant's home department, or a university-wide center's director, submit | The department's **submitters** |
| Prepare an application for yourself | Applicants don't take part in their own application | A **submitter** may prepare their own, with safeguards |
| Attach or read the letter of recommendation | The letter comes from the department, and applicants never see it | A **submitter**, or the chair or director |
| Enter someone found in neither BU's HR records nor Huron | The policy requires a paid, full-time employee | Only for a faculty member whose appointment starts in the future, confirmed by an **OR staffer** |
| See applications you didn't prepare | They hold personal and sensitive documents | The people on the application's route, and the Office of Research |
