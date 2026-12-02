import { ICondition } from './Conditions';

/**
 * An application for PI status, and what's attached to it: its route of stages, requirements, documents and the
 * events that record every change. A first cut, written for the mockups; the rules that act on it are in Workflow.ts.
 */

export type ApplicationStatus = 'Draft' | 'InReview' | 'Returned' | 'Declined' | 'Approved' | 'Denied' | 'Withdrawn';

/** The policy's class (c) categories, i to viii */
export type Category =
  | 'faculty-under-50' | 'emeriti' | 'future-faculty' | 'associate-professor-practice'
  | 'lecturer' | 'research-scholar' | 'admin-staff' | 'postdoc';

export const CATEGORY_LABELS: Record<Category, string> = {
  'faculty-under-50': '(i) Faculty under 50% time',
  'emeriti': '(ii) Retired or emeriti faculty',
  'future-faculty': '(iii) Faculty with a future start date',
  'associate-professor-practice': '(iv) Associate Professor of the Practice',
  'lecturer': '(v) Lecturer',
  'research-scholar': '(vi) Research Scholar or Staff Scientist',
  'admin-staff': '(vii) Non-research administrative staff',
  'postdoc': '(viii) Postdoctoral scholar'
};

export type ApprovalType = 'blanket' | 'one-time';

/** What the eligibility pre-check made of the applicant's positions */
export type PrecheckClass = 'automatic' | 'not-eligible' | 'with-approval' | 'not-found';

export type Precheck = {
  class: PrecheckClass;
  /** The likely category, for class (c) */
  category?: Category;
  /** Why, in a sentence (e.g. "Professor, 100% time") */
  basis: string;
  /**
   * A disputed "not eligible", or a person not found: the explanation, and the OR staffer who confirmed the applicant
   * may apply, or who found they may not (with why)
   */
  dispute?: { explanation: string; by: string; confirmedBy?: string; confirmedAt?: string; rejectedBy?: string; rejectedAt?: string; rejection?: string };
};

export type Person = {
  buid: string;
  /** Their BU login, when they have one (a future faculty member may not yet) */
  buPrincipal?: string;
  name: string;
  email: string;
  title?: string;
  /** The unit (department or center) code */
  unit?: string;
  /** Whether the person has a Huron person record yet */
  inHuron: boolean;
};

/**
 * Who fills a step: one person, anyone holding a role (the Office of Research, the final approver), or no one yet (the
 * directory had no one for the role; an OR staffer assigns someone by changing the route)
 */
export type Assignee =
  | { kind: 'person'; buPrincipal: string; name: string }
  | { kind: 'role'; role: 'ORStaffer' | 'FinalApprover'; name: string }
  | { kind: 'unassigned'; name: string };

export type StepKind = 'review' | 'or-review' | 'decision';

export type RouteStep = {
  id: string;
  /** The plate role, e.g. "Chair", "Dean", "OR staffer review", "Final approver" */
  role: string;
  kind: StepKind;
  assignee: Assignee;
  /** The reviewer's current action, if any (changes are recorded as events) */
  action?: 'endorsed' | 'declined';
  /** Who acted (for a role-assigned step) and when */
  actedBy?: string;
  actedAt?: string;
  /** A decline's reason */
  reason?: string;
  /** The OR staffer review step, when the application doesn't need it */
  skipped?: boolean;
};

export type Stage = { steps: RouteStep[] };

export type Requirement = {
  id: string;
  text: string;
  /** Its wording was taken from the condition picklist (as it was then) rather than typed */
  fromPicklist?: boolean;
  addedBy: string;
  status: 'unmet' | 'met' | 'waived';
  waiverReason?: string;
};

export type Attachment = {
  id: string;
  kind: 'letter' | 'cv' | 'other';
  name: string;
  uploadedBy: string;
  uploadedAt: string;
  version: number;
};

export type ApplicationEvent = {
  at: string;
  /** The buPrincipal of whoever did it */
  actor: string;
  /** What happened, as a short phrase ("submitted", "endorsed as Chair", ...) */
  what: string;
  detail?: string;
};

export type Decision = {
  outcome: 'Approved' | 'Denied';
  at: string;
  by: string;
  reason?: string;
  effectiveDate?: string;
  expirationDate?: string;
  /** Conditions of approval: informational, recorded with the decision and shown with the PI status */
  conditions?: ICondition[];
};

export type Application = {
  id: string;
  status: ApplicationStatus;
  applicant: Person;
  /** The buPrincipal of the person who prepared it */
  preparer: string;
  /** Whether the preparer has sent the draft to the unit's submitters */
  sentToSubmitters: boolean;
  submitter?: string;
  /** The applicant's unit, which submits for them */
  unit: string;
  category?: Category;
  approvalType?: ApprovalType;
  /** The form version it was prepared under, and its answers by field id */
  formVersion: number;
  answers: Record<string, string>;
  precheck: Precheck;
  /** The anticipated Proposal Summary Form date, and whether it was under a month away at submission */
  deadline?: string;
  deadlineWarning?: boolean;
  notifyApplicant?: boolean;
  /** The route, copied from a plate on submission; the open stage is the first one not complete */
  route: Stage[];
  requirements: Requirement[];
  attachments: Attachment[];
  events: ApplicationEvent[];
  /** The note left when it was returned for revision */
  returnNote?: string;
  decision?: Decision;
  /** A renewal: the grant (PI status) it renews */
  renews?: string;
  /** Withdrawn or denied: the status reopening returns it to */
  reopensTo?: ApplicationStatus;
  createdAt: string;
  submittedAt?: string;
};
