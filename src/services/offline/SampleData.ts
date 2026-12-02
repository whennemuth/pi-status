/**
 * Sample data for local runs: people (Looney Tunes characters, never real people), organizations, the approver
 * directory, the plates and pairings, applications in every status, and PI status in every state. Used only by the
 * offline services.
 */
import { Application, Person, Precheck, Stage } from '../../domain/Application';
import { DirectoryConfig, Organization, Pairing, PlatesConfig, classify } from '../../domain/Configuration';
import { toConditions } from '../../domain/Conditions';
import { DEFAULT_CONDITIONS, DEFAULT_ELIGIBILITY, DEFAULT_PLATES } from '../../domain/DefaultConfiguration';
import { Grant } from '../../domain/Grant';
import { Unit } from '../ServiceTypes';

/** A person with their roles and position, as the offline services know them */
export type SamplePerson = Person & {
  /** Catalog roles assigned on the Access page (every signed-in user also holds Preparer) */
  roles: string[];
  /** Their position's percent time, which the eligibility rules read with the title */
  percentTime: number;
  /** A short note for the local user switcher */
  about: string;
};

/** The organization tree (stubbed: the real one is Huron's, cached daily) */
export const ORGANIZATIONS: Organization[] = [
  { code: 'UNIV', name: 'The University', kind: 'university' },
  { code: 'ARTS', name: 'College of Cartoon Arts', kind: 'school', parent: 'UNIV' },
  { code: 'ENG', name: 'College of Engineering Mischief', kind: 'school', parent: 'UNIV' },
  { code: 'ANIM', name: 'Department of Animation', kind: 'department', parent: 'ARTS' },
  { code: 'GADG', name: 'Department of Gadgetry', kind: 'department', parent: 'ENG' }
];

const org = (code: string) => ORGANIZATIONS.find(o => o.code === code)!;

export const UNITS: Unit[] = ORGANIZATIONS.filter(o => o.kind === 'department' || o.kind === 'center').map(o => ({
  code: o.code,
  name: o.name,
  type: o.kind === 'center' ? 'center' : 'department',
  campus: 'Charles River',
  ...(o.parent && org(o.parent).kind === 'school' && { school: { code: o.parent, name: org(o.parent).name } })
}));

/** Who fills each role, at which organization; the directory is walked up from the applicant's unit */
export const SAMPLE_DIRECTORY: DirectoryConfig = {
  entries: [
    { id: 'D1', role: 'chair', org: 'ANIM', buPrincipal: 'daffy' },
    { id: 'D2', role: 'chair', org: 'GADG', buPrincipal: 'hector' },
    { id: 'D3', role: 'dean', org: 'ARTS', buPrincipal: 'tweety' },
    { id: 'D4', role: 'dean', org: 'ENG', buPrincipal: 'henery' },
    { id: 'D5', role: 'provost', org: 'UNIV', buPrincipal: 'taz' },
    { id: 'D6', role: 'vpr', org: 'UNIV', buPrincipal: 'yosemite' },
    { id: 'D7', role: 'final', org: 'UNIV', buPrincipal: 'yosemite' },
    { id: 'D8', role: 'submitter', org: 'ANIM', buPrincipal: 'porky' },
    { id: 'D9', role: 'submitter', org: 'GADG', buPrincipal: 'petunia' }
  ],
  delegations: [{ delegate: 'sylvester', for: 'tweety' }]
};

/** The default plate, and one adding the Provost for administrative staff (the policy requires that approval) */
export const SAMPLE_PLATES: PlatesConfig = {
  ...DEFAULT_PLATES,
  plates: [
    ...DEFAULT_PLATES.plates,
    { id: 'with-provost', name: 'With the Provost', stages: [['chair', 'dean', 'or-review'], ['provost']] },
    { id: 'one-at-a-time', name: 'One at a time', stages: [['chair'], ['dean'], ['or-review']] }
  ]
};

export const SAMPLE_PAIRINGS: Pairing[] = [{ id: 'P1', when: { category: 'admin-staff' }, plate: 'with-provost' }];

/** The submitters the directory lists for a unit */
const submittersOf = (unit: string) => SAMPLE_DIRECTORY.entries.filter(e => e.role === 'submitter' && e.org === unit).map(e => e.buPrincipal);

const staff = (buPrincipal: string, name: string, title: string, unit: string, roles: string[], about: string, percentTime = 100): SamplePerson => ({
  buid: `U${(Math.abs([...buPrincipal].reduce((h, c) => h * 31 + c.charCodeAt(0), 7)) % 90000000 + 10000000)}`,
  buPrincipal, name, email: `${buPrincipal}@example.edu`, title, unit, inHuron: true, roles, percentTime, about
});

const applicant = (buPrincipal: string, name: string, title: string, unit: string, percentTime = 100) =>
  staff(buPrincipal, name, title, unit, [], 'Applicant', percentTime);

export const PEOPLE: SamplePerson[] = [
  staff('bugs', 'Bugs Bunny', 'Systems Administrator', 'ANIM', ['Admin'], 'Admin'),
  staff('porky', 'Porky Pig', 'Department Administrator', 'ANIM', ['Submitter'], 'Submitter for Animation'),
  staff('petunia', 'Petunia Pig', 'Department Administrator', 'GADG', ['Submitter'], 'Submitter for Gadgetry'),
  staff('daffy', 'Daffy Duck', 'Professor and Chair', 'ANIM', ['Reviewer'], 'Chair of Animation'),
  staff('hector', 'Hector the Bulldog', 'Professor and Chair', 'GADG', ['Reviewer'], 'Chair of Gadgetry'),
  staff('tweety', 'Tweety Bird', 'Dean', 'ANIM', ['Reviewer'], 'Dean of Cartoon Arts'),
  staff('sylvester', 'Sylvester the Cat', 'Associate Dean', 'ANIM', ['Reviewer'], "Tweety's delegate"),
  staff('henery', 'Henery Hawk', 'Dean', 'GADG', ['Reviewer'], 'Dean of Engineering Mischief'),
  staff('taz', 'Tasmanian Devil', 'Provost', 'UNIV', ['Reviewer'], 'Provost'),
  staff('elmer', 'Elmer Fudd', 'Research Compliance Officer', 'ANIM', ['ORStaffer'], 'Office of Research'),
  staff('yosemite', 'Yosemite Sam', 'Vice President and Associate Provost for Research', 'UNIV', ['FinalApprover'], 'Final approver'),
  staff('foghorn', 'Foghorn Leghorn', 'Sponsored Programs Manager', 'GADG', ['StatusViewer'], 'Sponsored Programs'),
  staff('marvin', 'Marvin the Martian', 'Research Administrator', 'GADG', [], 'Preparer only'),
  // Applicants, who don't use the app
  applicant('wile', 'Wile E. Coyote', 'Senior Research Scholar', 'GADG'),
  applicant('roadrunner', 'Road Runner', 'Postdoctoral Associate', 'ANIM'),
  { ...applicant('speedy', 'Speedy Gonzales', 'Facilities Manager', 'GADG'), inHuron: false },
  applicant('lola', 'Lola Bunny', 'Lecturer', 'ANIM'),
  applicant('gossamer', 'Gossamer', 'Research Assistant Professor', 'GADG', 40),
  applicant('pepe', 'Pepe Le Pew', 'Visiting Scholar', 'ANIM'),
  applicant('granny', 'Granny', 'Professor', 'ANIM'),
  // People holding PI status, in each of its states
  applicant('cecil', 'Cecil Turtle', 'Research Scholar', 'ANIM'),
  applicant('ralph', 'Ralph Wolf', 'Staff Scientist', 'GADG'),
  { ...applicant('sam', 'Sam Sheepdog', 'Senior Lecturer', 'GADG'), inHuron: false },
  applicant('hazel', 'Witch Hazel', 'Professor Emerita', 'ANIM'),
  applicant('beaky', 'Beaky Buzzard', 'Research Assistant Professor', 'ANIM', 30),
  applicant('michigan', 'Michigan J. Frog', 'Associate Professor of the Practice', 'ANIM')
];

/** The users the local user switcher offers: everyone with a BU login who isn't only an applicant */
export const SWITCHABLE_USERS = PEOPLE.filter(person => person.about !== 'Applicant');

export const personByPrincipal = (buPrincipal: string) => PEOPLE.find(person => person.buPrincipal === buPrincipal);

/** The pre-check the default eligibility rules give a sample person */
export const samplePrecheck = (person: SamplePerson): Precheck => classify(DEFAULT_ELIGIBILITY, person.title, person.percentTime);

const at = (day: string, time = '14:00') => `${day}T${time}:00.000Z`;

/** A date some days from today (yyyy-mm-dd), for PI status that should stay "approaching expiration" */
const fromToday = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** A sample application, with its route from the directory and the actions taken so far */
const sample = (params: {
  id: string; applicant: string; preparer: string; status: Application['status']; approvalType: Application['approvalType'];
  created: string; submitted?: string; answers?: Record<string, string>; routeFor: (a: Application) => Stage[];
  acted?: { stage: number; step: number; action: 'endorsed' | 'declined'; by: string; on: string; reason?: string }[];
  extra?: Partial<Application>;
}): Application => {
  const person = personByPrincipal(params.applicant)!;
  const unit = UNITS.find(u => u.code === person.unit)!;
  const precheck = samplePrecheck(person);
  const application: Application = {
    id: params.id,
    status: params.status,
    applicant: { buid: person.buid, buPrincipal: person.buPrincipal, name: person.name, email: person.email, title: person.title, unit: person.unit, inHuron: person.inHuron },
    preparer: params.preparer,
    sentToSubmitters: params.status !== 'Draft',
    unit: unit.code,
    category: precheck.category,
    approvalType: params.approvalType,
    formVersion: 1,
    answers: {
      applicantName: person.name, applicantEmail: person.email, title: person.title ?? '', school: unit.school?.name ?? '',
      department: unit.name, supervisorName: 'Daffy Duck', supervisorEmail: 'daffy@example.edu',
      approvalType: params.approvalType ?? '', c1: 'yes', c2: 'yes', c3: 'yes', c4: 'na',
      ...params.answers
    },
    precheck,
    route: [],
    requirements: [],
    attachments: [],
    events: [{ at: at(params.created, '09:00'), actor: params.preparer, what: 'started the draft' }],
    createdAt: at(params.created, '09:00'),
    ...params.extra
  };
  if (params.submitted) {
    application.submittedAt = at(params.submitted);
    application.submitter = submittersOf(unit.code)[0];
    application.route = params.routeFor(application);
    application.events.push({ at: at(params.submitted), actor: application.submitter, what: 'submitted' });
    application.attachments = [
      { id: 'A1', kind: 'cv', name: `${person.name} CV.pdf`, uploadedBy: params.preparer, uploadedAt: at(params.created, '10:00'), version: 1 },
      { id: 'A2', kind: 'letter', name: 'Letter of recommendation.pdf', uploadedBy: application.submitter, uploadedAt: at(params.submitted, '11:00'), version: 1 }
    ];
  }
  for (const act of params.acted ?? []) {
    const step = application.route[act.stage].steps[act.step];
    Object.assign(step, { action: act.action, actedBy: act.by, actedAt: at(act.on), ...(act.reason && { reason: act.reason }) });
    application.events.push({ at: at(act.on), actor: act.by, what: `${act.action} as ${step.role}`, ...(act.reason && { detail: act.reason }) });
  }
  return application;
};

/** An approved sample application: every step endorsed, a day per stage, and the decision */
const approved = (params: {
  id: string; applicant: string; preparer: string; approvalType: Application['approvalType']; submitted: string; effective: string;
  expires: string; routeFor: (a: Application) => Stage[]; conditions?: string[]; answers?: Record<string, string>; extra?: Partial<Application>;
}): Application => {
  const application = sample({
    id: params.id, applicant: params.applicant, preparer: params.preparer, status: 'Approved', approvalType: params.approvalType,
    created: addDays(params.submitted, -3), submitted: params.submitted, routeFor: params.routeFor, answers: params.answers, extra: params.extra
  });
  application.route.forEach((stage, i) => stage.steps.forEach(step => {
    const by = step.assignee.kind === 'person' ? step.assignee.buPrincipal : step.kind === 'decision' ? 'yosemite' : 'elmer';
    const on = step.kind === 'decision' ? params.effective : addDays(params.submitted, i + 2);
    Object.assign(step, { action: 'endorsed', actedBy: by, actedAt: at(on) });
    application.events.push({ at: at(on), actor: by, what: step.kind === 'decision' ? 'approved it' : `endorsed as ${step.role}` });
  }));
  application.decision = {
    outcome: 'Approved', at: at(params.effective), by: 'yosemite', effectiveDate: params.effective, expirationDate: params.expires,
    conditions: toConditions(params.conditions ?? [], DEFAULT_CONDITIONS)
  };
  return application;
};

/** The sample applications in progress, one or more in every status */
export const sampleApplications = (routeFor: (a: Application) => Stage[]): Application[] => [
  sample({
    id: 'PIR00000101', applicant: 'wile', preparer: 'marvin', status: 'Draft', approvalType: 'blanket', created: '2026-11-28', routeFor,
    extra: { sentToSubmitters: true }
  }),
  sample({
    id: 'PIR00000102', applicant: 'roadrunner', preparer: 'porky', status: 'InReview', approvalType: 'one-time',
    created: '2026-11-10', submitted: '2026-11-12', routeFor,
    answers: { projectTitle: 'High-speed desert locomotion', sponsor: 'NSF', projectEndDate: '2028-06-30', deadline: '2027-01-15',
      hireDate: '2025-09-01', endDate: '2027-08-31', reappointmentPlan: 'Reappointment funded by the award.', p1: 'yes', p2: 'yes', p3: 'yes' },
    acted: [{ stage: 0, step: 0, action: 'endorsed', by: 'daffy', on: '2026-11-14' }],
    extra: { requirements: [{ id: 'R1', text: 'Confirm funding for the reappointment period', addedBy: 'daffy', status: 'unmet' }] }
  }),
  // Administrative staff: the pairing adds the Provost, who has endorsed too, so it waits on the final approver
  sample({
    id: 'PIR00000103', applicant: 'speedy', preparer: 'petunia', status: 'InReview', approvalType: 'blanket',
    created: '2026-11-01', submitted: '2026-11-03', routeFor, answers: { a1: 'yes' },
    acted: [
      { stage: 0, step: 0, action: 'endorsed', by: 'hector', on: '2026-11-05' },
      { stage: 0, step: 1, action: 'endorsed', by: 'henery', on: '2026-11-06' },
      { stage: 0, step: 2, action: 'endorsed', by: 'elmer', on: '2026-11-07' },
      { stage: 1, step: 0, action: 'endorsed', by: 'taz', on: '2026-11-09' }
    ],
    extra: { requirements: [{ id: 'R1', text: 'Attach the facilities grant description', addedBy: 'elmer', status: 'met' }] }
  }),
  sample({
    id: 'PIR00000104', applicant: 'lola', preparer: 'porky', status: 'Returned', approvalType: 'one-time',
    created: '2026-10-20', submitted: '2026-10-22', routeFor,
    answers: { projectTitle: 'Basketball as choreography', sponsor: 'NEA', projectEndDate: '2027-12-31' },
    extra: { returnNote: 'The letter of recommendation needs to address the applicant\'s qualifications for external funding.' }
  }),
  sample({
    id: 'PIR00000105', applicant: 'gossamer', preparer: 'petunia', status: 'Declined', approvalType: 'blanket',
    created: '2026-10-15', submitted: '2026-10-16', routeFor, answers: { percentTime: '40', fullRightsElsewhere: 'yes' },
    acted: [
      { stage: 0, step: 0, action: 'endorsed', by: 'hector', on: '2026-10-18' },
      { stage: 0, step: 1, action: 'declined', by: 'henery', on: '2026-10-20', reason: 'Holds full PI rights at another institution, which the policy excludes.' }
    ]
  }),
  // A pre-check disputed by its preparer, waiting for an OR staffer to confirm
  sample({
    id: 'PIR00000106', applicant: 'pepe', preparer: 'marvin', status: 'Draft', approvalType: 'blanket', created: '2026-11-25', routeFor,
    extra: {
      sentToSubmitters: true,
      precheck: { ...samplePrecheck(personByPrincipal('pepe')!), dispute: { explanation: 'His visiting appointment ended in June; he is now a Research Scholar. HR hasn\'t updated his record.', by: 'marvin' } }
    }
  }),
  // A submitter's own application ("Prepare for Myself"), sent to her department: as Gadgetry's only submitter she
  // can't submit it, so the chair (Hector) attaches the letter and submits; she takes no part in deciding it
  sample({
    id: 'PIR00000107', applicant: 'petunia', preparer: 'petunia', status: 'Draft', approvalType: 'blanket', created: '2026-11-30', routeFor,
    answers: { a1: 'yes', supervisorName: 'Hector the Bulldog', supervisorEmail: 'hector@example.edu' },
    extra: {
      sentToSubmitters: true,
      attachments: [{ id: 'A1', kind: 'cv', name: 'Petunia Pig CV.pdf', uploadedBy: 'petunia', uploadedAt: at('2026-11-30', '10:00'), version: 1 }]
    }
  })
];

/** Earlier, decided applications (for the history views), including those that granted the sample PI status */
export const sampleDecided = (routeFor: (a: Application) => Stage[]): Application[] => {
  const wileApproved = approved({
    id: 'PIR00000090', applicant: 'wile', preparer: 'petunia', approvalType: 'one-time', submitted: '2025-08-04',
    effective: '2025-08-12', expires: '2026-06-30', routeFor, conditions: ['Valid only for the named project'],
    answers: { projectTitle: 'Rocket-powered roller skates', sponsor: 'DARPA', projectEndDate: '2026-06-30' }
  });
  const denied = sample({
    id: 'PIR00000091', applicant: 'pepe', preparer: 'porky', status: 'Denied', approvalType: 'blanket',
    created: '2025-09-01', submitted: '2025-09-02', routeFor,
    extra: {
      precheck: { class: 'not-eligible', basis: 'Visiting Scholar', dispute: { explanation: 'HR record out of date', by: 'porky', confirmedBy: 'elmer', confirmedAt: at('2025-09-02', '08:00') } },
      decision: { outcome: 'Denied', at: at('2025-09-20'), by: 'yosemite', reason: 'A visiting appointment carries no PI privileges.' }
    }
  });
  const withdrawn = sample({
    id: 'PIR00000092', applicant: 'roadrunner', preparer: 'porky', status: 'Withdrawn', approvalType: 'one-time',
    created: '2025-10-01', submitted: '2025-10-02', routeFor, answers: { projectTitle: 'Desert ecology survey', projectEndDate: '2026-09-30' }
  });
  const ralphExpires = fromToday(45);
  const samExpires = fromToday(20);
  const hazelExpires = fromToday(80);
  return [
    wileApproved, denied, withdrawn,
    approved({ id: 'PIR00000080', applicant: 'cecil', preparer: 'porky', approvalType: 'blanket', submitted: '2026-09-10', effective: '2026-10-01', expires: '2031-09-30', routeFor }),
    approved({ id: 'PIR00000081', applicant: 'ralph', preparer: 'petunia', approvalType: 'blanket', submitted: addDays(ralphExpires, -1850), effective: addDays(ralphExpires, -1825), expires: ralphExpires, routeFor }),
    approved({
      id: 'PIR00000082', applicant: 'sam', preparer: 'petunia', approvalType: 'one-time', submitted: addDays(samExpires, -420), effective: addDays(samExpires, -400),
      expires: samExpires, routeFor, conditions: ['Valid only for the named project'],
      answers: { projectTitle: 'Sheep herding logistics', sponsor: 'USDA', projectEndDate: samExpires }
    }),
    approved({ id: 'PIR00000083', applicant: 'hazel', preparer: 'porky', approvalType: 'blanket', submitted: addDays(hazelExpires, -380), effective: addDays(hazelExpires, -364), expires: hazelExpires, routeFor }),
    approved({ id: 'PIR00000084', applicant: 'beaky', preparer: 'porky', approvalType: 'blanket', submitted: '2024-02-10', effective: '2024-03-01', expires: '2029-02-28', routeFor,
      conditions: ['A faculty mentor co-signs each proposal'] }),
    approved({ id: 'PIR00000085', applicant: 'michigan', preparer: 'porky', approvalType: 'blanket', submitted: '2021-06-07', effective: '2021-07-01', expires: '2026-06-30', routeFor }),
    approved({ id: 'PIR00000086', applicant: 'michigan', preparer: 'porky', approvalType: 'blanket', submitted: '2026-05-20', effective: '2026-06-15', expires: '2031-06-14', routeFor,
      extra: { renews: 'G00000085' } })
  ];
};

/** The grant an approved application creates */
export const grantFrom = (application: Application, inHuron: boolean, now: string): Grant => ({
  id: `G${application.id.replace(/^\D+/, '')}`,
  buid: application.applicant.buid,
  applicationId: application.id,
  approvalType: application.approvalType ?? 'blanket',
  category: application.category,
  ...(application.answers.projectTitle && application.approvalType === 'one-time' && { project: application.answers.projectTitle }),
  effectiveDate: application.decision!.effectiveDate!,
  expirationDate: application.decision!.expirationDate,
  conditions: (application.decision!.conditions ?? []).map(condition => condition.text),
  state: 'Active',
  ...(application.renews && { renews: application.renews }),
  huron: inHuron
    ? { state: 'written', lastWrite: now }
    : { state: 'waiting', firstFailure: now, message: 'The person isn\'t in Huron yet' }
});

/** The sample PI status: a grant for each approved sample application, with one revoked and one renewed */
export const sampleGrants = (decided: Application[]): Grant[] => {
  const grants = decided.filter(a => a.status === 'Approved').map(a =>
    grantFrom(a, personByPrincipal(a.applicant.buPrincipal!)?.inHuron ?? true, a.decision!.at));
  const beaky = grants.find(g => g.applicationId === 'PIR00000084')!;
  beaky.state = 'Revoked';
  beaky.revoked = { by: 'elmer', at: at('2026-05-01'), reason: 'The appointment ended; the department asked for revocation.' };
  const renewed = grants.find(g => g.id === 'G00000085')!;
  renewed.state = 'Renewed';
  renewed.renewedBy = 'G00000086';
  return grants;
};
