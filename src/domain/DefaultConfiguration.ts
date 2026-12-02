/**
 * The configuration a new landscape starts with, before the Office of Research changes it: the buffet and default
 * plate (A5), the durations, eligibility rules drawn from the policy's classes, the condition picklist and the email
 * templates. The approver directory has no default: it's seeded from the context file (or, offline, the sample data).
 */
import { DEFAULT_BUFFET, Durations, EligibilityRule, EmailTemplate, PlatesConfig } from './Configuration';

/** The default plate: Chair or Center Director, Dean and OR staffer review together; then the final approver */
export const DEFAULT_PLATES: PlatesConfig = {
  buffet: DEFAULT_BUFFET,
  plates: [{ id: 'standard', name: 'Standard', stages: [['chair', 'dean', 'or-review']] }],
  defaultPlate: 'standard'
};

export const DEFAULT_DURATIONS: Durations = { blanketYears: 5, emeritiYears: 1, reminderDays: [90, 60, 30], huronAlertDays: 7 };

/**
 * Title patterns for the policy's classes, most specific first: (b) no PI privileges, then the (c) categories, then
 * (a) automatic. A title no rule matches is left for the preparer to categorize.
 */
export const DEFAULT_ELIGIBILITY: EligibilityRule[] = [
  { id: 'E1', pattern: 'visiting|visitor', class: 'not-eligible', explanation: 'visitors have no PI privileges under the policy' },
  { id: 'E2', pattern: 'adjunct', class: 'not-eligible', explanation: 'adjunct faculty have no PI privileges under the policy' },
  { id: 'E3', pattern: 'student', class: 'not-eligible', explanation: 'students have no PI privileges under the policy' },
  { id: 'E4', pattern: 'postdoc', class: 'with-approval', category: 'postdoc', explanation: 'postdocs may apply' },
  { id: 'E5', pattern: 'emerit|retired', class: 'with-approval', category: 'emeriti', explanation: 'retired and emeriti faculty may apply' },
  { id: 'E6', pattern: 'associate professor of the practice', class: 'with-approval', category: 'associate-professor-practice', explanation: 'Associate Professors of the Practice may apply' },
  { id: 'E7', pattern: 'lecturer', class: 'with-approval', category: 'lecturer', explanation: 'lecturers may apply' },
  { id: 'E8', pattern: 'research scholar|staff scientist', class: 'with-approval', category: 'research-scholar', explanation: 'Research Scholars and Staff Scientists may apply' },
  { id: 'E9', pattern: 'professor', maxPercent: 49, class: 'with-approval', category: 'faculty-under-50', explanation: 'faculty under 50% time may apply' },
  { id: 'E10', pattern: 'professor', minPercent: 50, class: 'automatic', explanation: 'PI status comes with the appointment' },
  { id: 'E11', pattern: 'manager|administrator|coordinator|director', class: 'with-approval', category: 'admin-staff', explanation: 'non-research administrative staff may apply' }
];

export const DEFAULT_CONDITIONS: string[] = [
  'Valid only for the named project',
  'A faculty mentor co-signs each proposal',
  'Renewal requires a new letter from the chair',
  'Limited to internal funding programs'
];

/** Every email is a notice with a link: everything happens in the app after sign-in */
export const DEFAULT_EMAILS: EmailTemplate[] = [
  { id: 'submitted', label: 'Application submitted', to: 'The applicant, only if the submitter ticked "notify the applicant"',
    subject: 'An application for PI status was submitted for you',
    body: 'Your department submitted application {{id}} for Principal Investigator status. You\'ll be told the decision by email.' },
  { id: 'awaiting', label: 'Awaiting your action', to: 'Reviewers, OR staffers and the final approver, when their stage opens or a route change includes them',
    subject: 'PI status application {{id}} is waiting on you',
    body: 'The application for {{applicant}} is waiting on you as {{role}}. Open it: {{link}}' },
  { id: 'removed-from-route', label: 'Taken off a route', to: 'Reviewers a route change removes, or whose step it reassigns to someone else',
    subject: 'PI status application {{id}} no longer needs you',
    body: 'The route of the application for {{applicant}} was changed, and it no longer waits on you as {{role}}.' },
  { id: 'returned', label: 'Returned for revision', to: 'The preparer and the unit\'s submitters',
    subject: 'PI status application {{id}} was returned for revision',
    body: 'The application for {{applicant}} was returned: {{reason}}. Open it: {{link}}' },
  { id: 'resubmitted', label: 'Resubmitted', to: 'Reviewers who have acted or whose stage is open',
    subject: 'PI status application {{id}} was resubmitted',
    body: 'The application for {{applicant}} was revised and resubmitted. Open it: {{link}}' },
  { id: 'requirement-changed', label: 'A requirement you added was changed', to: 'The reviewer who added it',
    subject: 'A requirement on PI status application {{id}} changed',
    body: '"{{requirement}}" is now {{status}}. Open it: {{link}}' },
  { id: 'decision', label: 'Decision', to: 'The applicant, always; also the submitter. No reviewers\' comments',
    subject: 'Decision on your application for PI status',
    body: 'Application {{id}} was {{status}}.{{reason}}' },
  { id: 'expiring', label: 'Approaching expiration', to: 'The unit\'s submitters and OR staffers',
    subject: 'PI status for {{applicant}} expires in {{days}} days',
    body: 'PI status for {{applicant}} expires on {{expires}}. A renewal is a new application: {{link}}' },
  { id: 'role-assigned', label: 'Final approver or VPR role assigned', to: 'Admin',
    subject: '{{person}} was given the {{role}} role',
    body: '{{editor}} gave {{person}} the {{role}} role in the approver directory.' },
  { id: 'huron-failing', label: 'Huron write still failing', to: 'OR staffers',
    subject: 'PI status for {{applicant}} isn\'t in Huron yet',
    body: 'Writing PI status to the Huron record of {{applicant}} has failed since {{since}}. The person sync may be failing for them.' }
];
