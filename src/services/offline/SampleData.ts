/**
 * Sample data for local runs: people (Looney Tunes characters, never real people), units, the approver directory, and
 * applications in every status. Used only by the offline services.
 */
import { Application, Person, Precheck, Stage } from '../../domain/Application';
import { Unit } from '../ServiceTypes';

/** A person with their roles and pre-check result, as the offline services know them */
export type SamplePerson = Person & {
  /** Catalog roles assigned on the Access page (every signed-in user also holds Preparer) */
  roles: string[];
  precheck?: Precheck;
  /** A short note for the local user switcher */
  about: string;
};

export const SCHOOLS = {
  ARTS: { code: 'ARTS', name: 'College of Cartoon Arts' },
  ENG: { code: 'ENG', name: 'College of Engineering Mischief' }
};

export const UNITS: Unit[] = [
  { code: 'ANIM', name: 'Department of Animation', type: 'department', school: SCHOOLS.ARTS },
  { code: 'GADG', name: 'Department of Gadgetry', type: 'department', school: SCHOOLS.ENG }
];

/** Who fills each role for each unit or school */
export const DIRECTORY = {
  chairs: { ANIM: 'daffy', GADG: 'hector' } as Record<string, string>,
  deans: { ARTS: 'tweety', ENG: 'henery' } as Record<string, string>,
  submitters: { ANIM: ['porky'], GADG: ['petunia'] } as Record<string, string[]>,
  /** delegate → the person they act for */
  delegates: { sylvester: 'tweety' } as Record<string, string>
};

const staff = (buPrincipal: string, name: string, title: string, unit: string, roles: string[], about: string): SamplePerson => ({
  buid: `U${(Math.abs([...buPrincipal].reduce((h, c) => h * 31 + c.charCodeAt(0), 7)) % 90000000 + 10000000)}`,
  buPrincipal, name, email: `${buPrincipal}@example.edu`, title, unit, inHuron: true, roles, about
});

export const PEOPLE: SamplePerson[] = [
  staff('bugs', 'Bugs Bunny', 'Systems Administrator', 'ANIM', ['Admin'], 'Admin'),
  staff('porky', 'Porky Pig', 'Department Administrator', 'ANIM', ['Submitter'], 'Submitter for Animation'),
  staff('petunia', 'Petunia Pig', 'Department Administrator', 'GADG', ['Submitter'], 'Submitter for Gadgetry'),
  staff('daffy', 'Daffy Duck', 'Professor and Chair', 'ANIM', ['Reviewer'], 'Chair of Animation'),
  staff('hector', 'Hector the Bulldog', 'Professor and Chair', 'GADG', ['Reviewer'], 'Chair of Gadgetry'),
  staff('tweety', 'Tweety Bird', 'Dean', 'ANIM', ['Reviewer'], 'Dean of Cartoon Arts'),
  staff('sylvester', 'Sylvester the Cat', 'Associate Dean', 'ANIM', ['Reviewer'], "Tweety's delegate"),
  staff('henery', 'Henery Hawk', 'Dean', 'GADG', ['Reviewer'], 'Dean of Engineering Mischief'),
  staff('elmer', 'Elmer Fudd', 'Research Compliance Officer', 'ANIM', ['ORStaffer'], 'Office of Research'),
  staff('yosemite', 'Yosemite Sam', 'Vice President and Associate Provost for Research', 'ANIM', ['FinalApprover'], 'Final approver'),
  staff('foghorn', 'Foghorn Leghorn', 'Sponsored Programs Manager', 'GADG', ['StatusViewer'], 'Sponsored Programs'),
  staff('marvin', 'Marvin the Martian', 'Research Administrator', 'GADG', [], 'Preparer only'),
  // Applicants, who don't use the app
  {
    ...staff('wile', 'Wile E. Coyote', 'Senior Research Scholar', 'GADG', [], 'Applicant'),
    precheck: { class: 'with-approval', category: 'research-scholar', basis: 'Senior Research Scholar, 100% time' }
  },
  {
    ...staff('roadrunner', 'Road Runner', 'Postdoctoral Associate', 'ANIM', [], 'Applicant'),
    precheck: { class: 'with-approval', category: 'postdoc', basis: 'Postdoctoral Associate, 100% time' }
  },
  {
    ...staff('speedy', 'Speedy Gonzales', 'Facilities Manager', 'GADG', [], 'Applicant'), inHuron: false,
    precheck: { class: 'with-approval', category: 'admin-staff', basis: 'Facilities Manager (non-research staff), 100% time' }
  },
  {
    ...staff('lola', 'Lola Bunny', 'Lecturer', 'ANIM', [], 'Applicant'),
    precheck: { class: 'with-approval', category: 'lecturer', basis: 'Lecturer, 100% time' }
  },
  {
    ...staff('gossamer', 'Gossamer', 'Research Assistant Professor', 'GADG', [], 'Applicant'),
    precheck: { class: 'with-approval', category: 'faculty-under-50', basis: 'Research Assistant Professor, 40% time' }
  },
  {
    ...staff('pepe', 'Pepe Le Pew', 'Visiting Scholar', 'ANIM', [], 'Applicant'),
    precheck: { class: 'not-eligible', basis: 'Visiting Scholar: visitors have no PI privileges under the policy' }
  },
  {
    ...staff('granny', 'Granny', 'Professor', 'ANIM', [], 'Applicant'),
    precheck: { class: 'automatic', basis: 'Professor, 100% time: PI status comes with the appointment' }
  }
];

/** The users the local user switcher offers: everyone with a BU login who isn't only an applicant */
export const SWITCHABLE_USERS = PEOPLE.filter(person => person.about !== 'Applicant');

export const personByPrincipal = (buPrincipal: string) => PEOPLE.find(person => person.buPrincipal === buPrincipal);

const at = (day: string, time = '14:00') => `${day}T${time}:00.000Z`;

/** A sample application, with its route from the directory and the actions taken so far */
const sample = (params: {
  id: string; applicant: string; preparer: string; status: Application['status']; approvalType: Application['approvalType'];
  created: string; submitted?: string; answers?: Record<string, string>; routeFor: (a: Application) => Stage[];
  acted?: { stage: number; step: number; action: 'endorsed' | 'declined'; by: string; on: string; reason?: string }[];
  extra?: Partial<Application>;
}): Application => {
  const person = personByPrincipal(params.applicant)!;
  const unit = UNITS.find(u => u.code === person.unit)!;
  const application: Application = {
    id: params.id,
    status: params.status,
    applicant: { buid: person.buid, buPrincipal: person.buPrincipal, name: person.name, email: person.email, title: person.title, unit: person.unit, inHuron: person.inHuron },
    preparer: params.preparer,
    sentToSubmitters: params.status !== 'Draft',
    unit: unit.code,
    category: person.precheck?.category,
    approvalType: params.approvalType,
    formVersion: 1,
    answers: {
      applicantName: person.name, applicantEmail: person.email, title: person.title ?? '', school: unit.school?.name ?? '',
      department: unit.name, supervisorName: 'Daffy Duck', supervisorEmail: 'daffy@example.edu',
      approvalType: params.approvalType ?? '', c1: 'yes', c2: 'yes', c3: 'yes', c4: 'na',
      ...params.answers
    },
    precheck: person.precheck!,
    route: [],
    requirements: [],
    attachments: [],
    events: [{ at: at(params.created, '09:00'), actor: params.preparer, what: 'started the draft' }],
    createdAt: at(params.created, '09:00'),
    ...params.extra
  };
  if (params.submitted) {
    application.submittedAt = at(params.submitted);
    application.submitter = DIRECTORY.submitters[unit.code][0];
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

/** The sample applications, one or more in every status */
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
  sample({
    id: 'PIR00000103', applicant: 'speedy', preparer: 'petunia', status: 'InReview', approvalType: 'blanket',
    created: '2026-11-01', submitted: '2026-11-03', routeFor, answers: { a1: 'yes' },
    acted: [
      { stage: 0, step: 0, action: 'endorsed', by: 'hector', on: '2026-11-05' },
      { stage: 0, step: 1, action: 'endorsed', by: 'henery', on: '2026-11-06' },
      { stage: 0, step: 2, action: 'endorsed', by: 'elmer', on: '2026-11-07' }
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
  })
];

/** Earlier, decided applications and the PI status they granted (for the history views) */
export const sampleDecided = (routeFor: (a: Application) => Stage[]): Application[] => {
  const approved = sample({
    id: 'PIR00000090', applicant: 'wile', preparer: 'petunia', status: 'Approved', approvalType: 'one-time',
    created: '2025-08-01', submitted: '2025-08-04', routeFor,
    answers: { projectTitle: 'Rocket-powered roller skates', sponsor: 'DARPA', projectEndDate: '2026-06-30' },
    acted: [
      { stage: 0, step: 0, action: 'endorsed', by: 'hector', on: '2025-08-06' },
      { stage: 0, step: 1, action: 'endorsed', by: 'henery', on: '2025-08-07' },
      { stage: 0, step: 2, action: 'endorsed', by: 'elmer', on: '2025-08-08' },
      { stage: 1, step: 0, action: 'endorsed', by: 'yosemite', on: '2025-08-12' }
    ],
    extra: { decision: { outcome: 'Approved', at: at('2025-08-12'), by: 'yosemite', effectiveDate: '2025-08-12', expirationDate: '2026-06-30', conditions: ['Valid only for the named project'] } }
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
  return [approved, denied, withdrawn];
};
