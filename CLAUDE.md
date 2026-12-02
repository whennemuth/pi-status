@AGENTS.md

# PI Status Request App: project memory

An adjunct to BU's research-administration platform (HRS, "Huron") for applying for, reviewing and tracking Principal
Investigator status. The design, the phases and their status are in [PLAN.md](PLAN.md); how to run and the code
conventions are in [README.md](README.md); the specifications are in [docs/](docs/). Read the section you need.

## Rules

- **Keep every Markdown file current.** When the code or the requirements change, update in the same change whatever
  describes them: PLAN.md (decisions, phase status), README.md files, the role guides in `public/guides/`, the workflow
  documents, and the CLAUDE.md files of the directories touched.
- **Stay within the specification documents.** When a decision, including one the user states, goes beyond or against
  `docs/`, say so and why before acting. Deliberate departures are marked in PLAN.md (A1).
- **Authorization is enforced twice** (PLAN.md A3, README "Authorization: twice"): the UI omits, the API gate refuses.
- **Never run `cdk deploy` without the user's go-ahead.** Ask before deleting a file git doesn't track.

## Gotchas

- `context/*.json` files are git-ignored (real names, emails, ARNs); only `example.context.json` is committed. Without a
  context file, synth falls back to the example with a warning; its placeholder account makes a deploy fail.
- The CDK stack is empty until Phase 4. Before writing a construct, read its service README as AGENTS.md says.
- Directory-specific gotchas are in the `CLAUDE.md` of `src/`, `src/platform/`, `public/`, `public/guides/` and
  `scripts/`.

## Related projects (outside this repository)

- `../integration/integration-huron-person`: CDM and Huron person data, installed from the S3 package registry.
- `../integration/integration-huron-person-fargate/dashboard`: where `src/platform/` came from.
- `../shibboleth-sp-at-edge`: the sign-in construct.
- `../../other/ett/lib/lambda/_lib/invitation/Invitation.ts`: the invitation design to emulate (stubbed for now).
- `../../other/email-forwarder`: for test-landscape email (Phase 5).
