/**
 * The services behind the application pages. Each has an offline implementation over sample data (offline/), used for
 * local runs; the real ones (DynamoDB, CDM, Huron) replace them behind these interfaces.
 */
import { Application, Category, Person, Precheck, Stage } from '../domain/Application';
import { Configuration, ConfigurationKind, Organization } from '../domain/Configuration';
import { Grant, HuronPiStatus, ShownState } from '../domain/Grant';
import { ProposedRoute } from '../domain/Routes';
import { ActionInput, ApplicationAction, ApplicationChanges, Viewer } from '../domain/Workflow';

/** A unit in the approver directory: a department or a university-wide center, and who fills its roles */
export type Unit = {
  code: string;
  name: string;
  type: 'department' | 'center';
  /** For pairings: plates can differ by campus */
  campus?: string;
  /** The school or college it belongs to (none for a university-wide center) */
  school?: { code: string; name: string };
};

/** An application as a list shows it */
export type ApplicationSummary = {
  id: string;
  status: Application['status'];
  applicantName: string;
  unitName: string;
  category?: Category;
  approvalType?: Application['approvalType'];
  /** Who it waits on, in words ("Dean (Tweety Bird)", "the submitters", ...) */
  waitingOn: string;
  /** Whether the viewer has something to do on it now */
  waitingOnViewer: boolean;
  /** How the viewer relates to it: preparer, submitter, reviewer, ... */
  relation: string[];
  deadlineWarning?: boolean;
  /** A pre-check outcome waiting for an OR staffer to confirm the applicant may apply */
  disputePending?: boolean;
  createdAt: string;
  submittedAt?: string;
  updatedAt: string;
};

/** An application as its page shows it: the record, what the viewer may do with it, and names for display */
export type ApplicationView = {
  application: Application;
  allowed: ApplicationAction[];
  unit: Unit;
  /** buPrincipal → display name, for everyone the record mentions */
  names: Record<string, string>;
  openStage: number;
  /** The criteria whose answers say they aren't met, shown to reviewers (not a reason it can't be submitted) */
  concerns: string[];
  /** The viewer is the applicant: they take no part in deciding it (conflict of interest) */
  viewerIsApplicant: boolean;
};

export type NewApplication = {
  /** The applicant, found by search */
  applicantBuid?: string;
  /** Prepare for oneself (submitters only) */
  forMyself?: boolean;
  /** Someone in neither BU's HR records nor Huron: allowed only for faculty with a future start date */
  notFound?: { name: string; email: string; unit: string; explanation: string };
};

export type { ApplicationChanges } from '../domain/Workflow';

export class ServiceError extends Error {
  constructor(message: string, readonly code: 'NOT_FOUND' | 'FORBIDDEN' | 'INVALID') {
    super(message);
    this.name = 'ServiceError';
  }
}

export interface ApplicationService {
  /** The applications the viewer may see */
  list(viewer: Viewer): Promise<ApplicationSummary[]>;
  get(id: string, viewer: Viewer): Promise<ApplicationView>;
  create(input: NewApplication, viewer: Viewer): Promise<ApplicationView>;
  update(id: string, changes: ApplicationChanges, viewer: Viewer): Promise<ApplicationView>;
  /** Delete a draft that was never submitted */
  remove(id: string, viewer: Viewer): Promise<void>;
  act(id: string, action: ApplicationAction, input: ActionInput, viewer: Viewer): Promise<ApplicationView>;
  /** A route change proposal: the application's route with another plate swapped in for the steps no one has acted on */
  routeFromPlate(id: string, plate: string, viewer: Viewer): Promise<ProposedRoute>;
}

/** A person found by search */
export type PersonMatch = Person & { unitName?: string };

export interface PeopleService {
  /** People matching a name or BUID: a list that refreshes as one types */
  search(query: string): Promise<PersonMatch[]>;
  get(buid: string): Promise<Person | undefined>;
  /** The person whose BU login this is */
  byPrincipal(buPrincipal: string): Promise<Person | undefined>;
  /** The eligibility pre-check from the person's positions */
  precheck(buid: string): Promise<Precheck>;
}

export interface DirectoryService {
  units(): Promise<Unit[]>;
  unit(code: string): Promise<Unit | undefined>;
  /** The units the person may submit for */
  submitterUnits(buPrincipal: string): Promise<string[]>;
  /** The people the person is a delegate for */
  delegateFor(buPrincipal: string): Promise<string[]>;
  /** The units the person is the chair or center director of, themselves or as a delegate */
  chairUnits(buPrincipal: string): Promise<string[]>;
  /** The submitters the directory lists for a unit */
  submittersOf(unit: string): string[];
  /** A route for an application being submitted: from the plate its pairings choose, filled from the directory */
  routeFor(application: Application): Stage[];
  /** Display names, by buPrincipal */
  names(): Promise<Record<string, string>>;
}

// --- PI status ---------------------------------------------------------------------------------------------------

/** A grant as the pages show it: how it shows today, and whose it is */
export type GrantRow = Grant & {
  shown: ShownState;
  /** Days until it expires (negative once it has) */
  daysLeft?: number;
  name: string;
  unitName: string;
  schoolName?: string;
};

/** What the viewer may do from a person's PI status page */
export type StatusAction = 'renew' | 'revoke' | 'resync';

/** One person's PI status: their current status, every grant, and their applications */
export type PersonStatus = {
  person: Person;
  unitName?: string;
  schoolName?: string;
  /** What the eligibility rules make of their position today */
  precheck: Precheck;
  /** The status in a phrase ("Approved", "Expired", "Automatic", "None") with its tone and a detail ("Expires 09/30/2031") */
  headline: { label: string; tone?: 'success' | 'warning' | 'danger'; detail?: string };
  current?: GrantRow;
  /** Newest first */
  grants: GrantRow[];
  applications: {
    id: string; status: Application['status']; approvalType?: Application['approvalType']; createdAt: string;
    submittedAt?: string; decidedAt?: string; renews?: string;
    /** Whether the viewer may open it (a status viewer sees the history, not the application) */
    canOpen: boolean;
  }[];
  /** What the person's Huron record holds (or will, once they're in Huron) */
  huron?: HuronPiStatus;
  allowed: StatusAction[];
};

export interface StatusService {
  /** People the viewer may look up, with their status in a phrase */
  search(query: string, viewer: Viewer): Promise<(PersonMatch & { status: string })[]>;
  person(buid: string, viewer: Viewer): Promise<PersonStatus>;
  /** Revoke the current grant (OR staffers, with a reason) */
  revoke(buid: string, reason: string, viewer: Viewer): Promise<PersonStatus>;
  /** Write the current status to Huron again */
  resync(buid: string, viewer: Viewer): Promise<PersonStatus>;
  /** Start a renewal: a new draft application, filled in from the last one */
  renew(buid: string, viewer: Viewer): Promise<ApplicationView>;
  /** The Office of Research's list of Huron writes still waiting */
  huronWaiting(viewer: Viewer): Promise<GrantRow[]>;
}

// --- Reports -----------------------------------------------------------------------------------------------------

export type ReportData = {
  today: string;
  reminderDays: number[];
  /** Active grants, approaching expiration included */
  active: GrantRow[];
  /** Active grants inside a reminder window, with the window (30, 60, 90) */
  approaching: (GrantRow & { bucket: number })[];
  expired: GrantRow[];
  revoked: GrantRow[];
  /** Applications not yet decided, by where they wait */
  pendingByStage: { stage: string; applications: { id: string; applicant: string; unitName: string; submittedAt?: string; days?: number }[] }[];
  byUnit: { school: string; unit: string; active: number; approaching: number; pending: number; approved: number; denied: number }[];
  timeToDecision: {
    decided: number; medianDays?: number; averageDays?: number;
    rows: { id: string; applicant: string; outcome: string; submittedAt: string; decidedAt: string; days: number }[];
  };
};

export interface ReportService {
  report(viewer: Viewer): Promise<ReportData>;
}

// --- Configuration, organizations, notifications -----------------------------------------------------------------

/** Each configuration kind with its version and who saved it last */
export type ConfigurationView = {
  [K in ConfigurationKind]: { value: Configuration[K]; version: number; updatedBy?: string; updatedAt?: string }
} & {
  organizations: Organization[];
  categories: Record<string, string>;
  /** Display names, by buPrincipal */
  names: Record<string, string>;
};

export interface ConfigurationService {
  get(): Promise<ConfigurationView>;
  /** Save one kind as a whole, as a new version */
  save<K extends ConfigurationKind>(kind: K, value: Configuration[K], viewer: Viewer): Promise<ConfigurationView>;
  /** The configuration in force */
  current(): Configuration;
}

/** The organization tree (stubbed now: the real one is Huron's) */
export interface OrganizationService {
  search(query: string): Promise<Organization[]>;
  /** An organization and those above it, nearest first */
  ancestors(code: string): Promise<Organization[]>;
}

/** An email the app sent (offline: recorded, never sent) */
export type Notification = {
  id: string; at: string; template: string; label: string; to: string[]; subject: string; body: string; applicationId?: string;
};

export interface NotificationService {
  /** Newest first */
  list(): Promise<Notification[]>;
}
