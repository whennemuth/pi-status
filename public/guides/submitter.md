# Your role: Submitter

You act for a **department or center**. The policy lets only the applicant's home department, or the director of a
university-wide center or institute, submit a PI status application, so you finish, submit and follow your unit's
applications. You can do everything a preparer can, too.

## What you're expected to do

```mermaid
flowchart TD
  draft["A draft arrives from a preparer,<br/>or you start one yourself"] --> review["Check the form and documents"]
  review --> letter["Attach the letter of recommendation"]
  letter --> notify{"Tell the applicant it was submitted?"}
  notify -->|"Tick the box"| submit
  notify -->|"Leave it unticked"| submit["Submit"]
  submit --> follow["Follow it through review"]
  follow -->|"Returned for revision"| fix["Make the changes and resubmit"]
  fix --> follow
  follow -->|"Decided"| done(["You and the applicant get the decision by email"])
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef good fill:#e3f4e6,stroke:#1a7f37,color:#1f2328
  class draft,review,letter,submit,follow,fix you
  class done good
```

Blue is what you do.

1. **Check drafts** that preparers send you: the applicant, the category, the criteria, the dates and the documents.
2. **Attach the letter of recommendation.** It must cover:
   - how the project fits the department's, center's or institute's interests;
   - the applicant's qualifications for competing for external funding;
   - their proven ability to carry out a PI's responsibilities, including managing a project's finances and staff;
   - for postdocs, the mentoring plan and the reappointment plan.
3. **Check Section 2.** Its statements are largely the department's to make: the applicant's continued full-time
   employment, the resources for the project, and faculty oversight for graduate students.
4. **Submit**, deciding whether to **notify the applicant** that an application about them was submitted. They're
   always told the decision, whatever you choose.
5. **Follow it.** If it's returned for revision, make the changes (you and the preparer can edit) and resubmit. It
   picks up at the stage it was in, and earlier endorsements stand unless their reviewers revisit them.
6. **Renew in time.** You're reminded 90, 60 and 30 days before a PI status expires. A renewal starts a new
   application, pre-filled from the last one.

## What you can do

| You can | Where |
|---|---|
| Everything a preparer can | Prepare |
| Prepare an application for yourself ("Prepare for Myself") | Prepare |
| Review drafts sent to your unit, and attach the letter | Application detail |
| Submit, choosing whether to notify the applicant | Application detail |
| Withdraw an application, and reopen one you withdrew | Application detail |
| Edit and resubmit an application returned for revision | Application detail |
| Look up the PI status of your unit's people, and start a renewal | People |

```mermaid
stateDiagram-v2
  [*] --> Draft
  Draft --> InReview: You submit
  InReview --> Returned: A reviewer returns it
  Returned --> InReview: You resubmit
  InReview --> Withdrawn: You withdraw
  Withdrawn --> InReview: You reopen
  InReview --> Decided: The final approver decides

  InReview: In review
  Returned: Returned for revision
  Decided: Approved or denied

  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  classDef wait fill:#fff3d6,stroke:#9a6700,color:#1f2328
  class Draft other
  class Withdrawn other
  class Decided other
  class InReview wait
  class Returned wait
```

Amber marks the states where an application waits: on reviewers while in review, on you while returned.

## When you're the applicant

If you need PI status yourself, you can prepare your own application, but the rules for applicants still apply:

```mermaid
flowchart LR
  you["You prepare your own application:<br/>your details, CV, the form"] --> other["Another submitter for your unit,<br/>or the chair or director"]
  other --> letter["attaches the letter<br/>(you never see it)"]
  letter --> sub["and submits it"]
  sub --> decide["Others review and decide it:<br/>you take no part"]
  classDef you fill:#dbe8f6,stroke:#2c5a8c,stroke-width:2px,color:#1f2328
  classDef other fill:#f1f2f4,stroke:#8c959f,color:#1f2328
  class you you
  class other,letter,sub,decide other
```

When it's ready, send it to your department. The department still vouches for you, as the policy intends: if you're
your unit's only submitter, the chair or director submits it. And since no one decides their own case, you take no part
in deciding it, whatever your roles: you can't submit, withdraw or reopen it, and if you also review or decide
applications, you don't review or decide this one.

## What you can't do, and who can

| You can't | Because | Who can |
|---|---|---|
| Submit for another department | You act only for the units the approver directory lists you for | That unit's **submitters** |
| Endorse, decline or decide an application | Those are the reviewers' and final approver's signatures | **Reviewers** and the **final approver** |
| Submit an application whose pre-check says "not eligible" | The policy gives class (b) no PI privileges | An **OR staffer** can confirm a disputed classification |
| See or attach the letter on your own application | Applicants never see their letter | Another **submitter**, or the chair or director |
| Submit, withdraw or reopen your own application | No one decides their own case | Another **submitter** for your unit |
| Change who reviews an application | Routes are set by the Office of Research | An **OR staffer** |
