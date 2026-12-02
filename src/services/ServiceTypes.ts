/**
 * The services behind the application pages. Each has an offline implementation over sample data (offline/), used for
 * local runs; the real ones (DynamoDB, CDM, Huron) replace them behind these interfaces.
 */
import { Application, Category, Person, Precheck, Stage } from '../domain/Application';
import { ActionInput, ApplicationAction, Viewer } from '../domain/Workflow';

/** A unit in the approver directory: a department or a university-wide center, and who fills its roles */
export type Unit = {
  code: string;
  name: string;
  type: 'department' | 'center';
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
};

export type NewApplication = {
  /** The applicant, found by search */
  applicantBuid?: string;
  /** Prepare for oneself (submitters only) */
  forMyself?: boolean;
  /** Someone in neither BU's HR records nor Huron: allowed only for faculty with a future start date */
  notFound?: { name: string; email: string; unit: string; explanation: string };
};

export type ApplicationChanges = {
  category?: Category;
  answers?: Record<string, string>;
  /** Mock uploads: only the file names are kept */
  attach?: { kind: 'letter' | 'cv' | 'other'; name: string }[];
  /** Dispute a "not eligible" pre-check */
  dispute?: string;
};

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
  /** A route for an application being submitted: from the plate its pairings choose, filled from the directory */
  routeFor(application: Application): Stage[];
  /** Display names, by buPrincipal */
  names(): Promise<Record<string, string>>;
}
