/**
 * The workflow rules: what a viewer may do with an application, and what each action does to it. A first cut, written
 * so the mockups behave as designed (stages, declines that block, requirements, the final decision); it is to be
 * hardened and fully tested before any persistence.
 *
 * The server decides what a viewer may do with each application and sends it with the application, so the page shows
 * only those controls; every action is checked again here when it arrives.
 */
import { Action } from '../platform/authorization/Actions';
import { Application, ApplicationStatus, Assignee, Requirement, RouteStep, Stage } from './Application';

/** Who is looking at, or acting on, an application */
export type Viewer = {
  buPrincipal: string;
  /** The actions the viewer's roles grant */
  actions: readonly Action[];
  /** The units the approver directory lists them as a submitter for */
  submitterFor: readonly string[];
  /** The people they're a delegate for (buPrincipals) */
  delegateFor: readonly string[];
  /** Impersonating is viewing only: no action is allowed */
  impersonating: boolean;
};

export const APPLICATION_ACTIONS = [
  'edit', 'delete', 'send', 'attach-letter', 'submit', 'withdraw', 'reopen',
  'endorse', 'decline', 'retract', 'return',
  'add-requirement', 'mark-requirement', 'waive-requirement',
  'approve', 'deny', 'confirm-dispute', 'change-route'
] as const;

export type ApplicationAction = typeof APPLICATION_ACTIONS[number];

/** What an action may carry */
export type ActionInput = {
  reason?: string;
  note?: string;
  text?: string;
  requirementId?: string;
  requirementStatus?: Requirement['status'];
  effectiveDate?: string;
  conditions?: string[];
  notifyApplicant?: boolean;
  /** A route change: the whole new route, steps already on it named by id (the final approver's stage included) */
  route?: { steps: { id?: string; role: string; assignee: Assignee }[] }[];
};

/** What applying an action needs from outside the rules */
export type WorkflowContext = {
  now: () => Date;
  /** The route for an application being submitted (from the plates, pairings and approver directory) */
  routeFor: (application: Application) => Stage[];
  /** The default durations, in years */
  durations: { blanketYears: number; emeritiYears: number };
  /** The roles every route keeps (their labels): a route change can't remove them */
  lockedRoles: string[];
};

export class WorkflowError extends Error {
  constructor(message: string, readonly code: 'NOT_ALLOWED' | 'INVALID') {
    super(message);
    this.name = 'WorkflowError';
  }
}

const has = (viewer: Viewer, action: Action) => viewer.actions.includes(action);
const isOR = (viewer: Viewer) => has(viewer, 'application:administer');
const isFinalApprover = (viewer: Viewer) => has(viewer, 'application:decide');
const isSubmitterFor = (viewer: Viewer, application: Application) =>
  has(viewer, 'application:submit') && viewer.submitterFor.includes(application.unit);
const isApplicant = (viewer: Viewer, application: Application) =>
  !!application.applicant.buPrincipal && application.applicant.buPrincipal === viewer.buPrincipal;

/** Whether the viewer fills this step: as its person, their delegate, or by holding its role */
export const fills = (viewer: Viewer, assignee: Assignee): boolean => {
  if (assignee.kind === 'person') {
    return assignee.buPrincipal === viewer.buPrincipal || viewer.delegateFor.includes(assignee.buPrincipal);
  }
  if (assignee.kind === 'unassigned') {
    return false;
  }
  return assignee.role === 'ORStaffer' ? isOR(viewer) : isFinalApprover(viewer);
};

const stageComplete = (stage: Stage) => stage.steps.every(step => step.skipped || step.action === 'endorsed');

/** The first stage not complete (route.length when every stage is) */
export const openStageIndex = (application: Application): number => {
  const index = application.route.findIndex(stage => !stageComplete(stage));
  return index < 0 ? application.route.length : index;
};

/** The steps the viewer fills in the open stage and the stages before it */
const viewerSteps = (viewer: Viewer, application: Application): RouteStep[] =>
  application.route.slice(0, openStageIndex(application) + 1).flatMap(stage => stage.steps).filter(step => fills(viewer, step.assignee));

/** Whether a pre-check outcome lets the application be submitted */
const precheckAllows = (application: Application): boolean => {
  const { precheck } = application;
  if (precheck.class === 'not-eligible' || precheck.class === 'not-found') {
    return !!precheck.dispute?.confirmedBy;
  }
  return true;
};

const IN_REVIEW: ApplicationStatus[] = ['InReview', 'Declined'];

/** Everything the viewer may do with the application now */
export const allowedActions = (application: Application, viewer: Viewer): ApplicationAction[] => {
  if (viewer.impersonating) {
    return [];
  }
  const allowed = new Set<ApplicationAction>();
  const submitter = isSubmitterFor(viewer, application);
  const self = isApplicant(viewer, application);
  const preparer = application.preparer === viewer.buPrincipal;
  const { status } = application;

  if (status === 'Draft' || status === 'Returned') {
    if (preparer || submitter) allowed.add('edit');
    if (submitter && !self) {
      allowed.add('attach-letter');
      if (precheckAllows(application)) allowed.add('submit');
    }
  }
  if (status === 'Draft') {
    if (preparer) allowed.add('delete');
    if (preparer && !submitter && !application.sentToSubmitters) allowed.add('send');
  }
  if (application.precheck.dispute && !application.precheck.dispute.confirmedBy && isOR(viewer) && status === 'Draft') {
    allowed.add('confirm-dispute');
  }

  if (IN_REVIEW.includes(status)) {
    const open = application.route[openStageIndex(application)];
    for (const step of open?.steps ?? []) {
      if (!step.skipped && !step.action && fills(viewer, step.assignee) && step.kind !== 'decision') {
        allowed.add('endorse');
        allowed.add('decline');
      }
    }
    const mine = viewerSteps(viewer, application);
    if (mine.some(step => step.action === 'declined')) allowed.add('retract');
    const reviewer = mine.length > 0 || isOR(viewer) || isFinalApprover(viewer);
    if (reviewer) {
      allowed.add('return');
      allowed.add('add-requirement');
      allowed.add('mark-requirement');
    }
    if (isOR(viewer) || isFinalApprover(viewer)) allowed.add('waive-requirement');
    if (submitter) allowed.add('withdraw');
    if (isFinalApprover(viewer) && status === 'InReview' && finalStageOpen(application) && requirementsSettled(application)) {
      allowed.add('approve');
    }
  }
  if (isFinalApprover(viewer) && (IN_REVIEW.includes(status) || status === 'Returned')) allowed.add('deny');
  // A route in progress (paused while returned): its steps not yet acted on
  if (isOR(viewer) && (IN_REVIEW.includes(status) || status === 'Returned') && application.route.length) allowed.add('change-route');
  if (status === 'Returned' && submitter) allowed.add('withdraw');
  if (status === 'Denied' && isFinalApprover(viewer)) allowed.add('reopen');
  if (status === 'Withdrawn' && submitter) allowed.add('reopen');
  return APPLICATION_ACTIONS.filter(action => allowed.has(action));
};

const finalStageOpen = (application: Application) =>
  application.route.length > 0 && openStageIndex(application) === application.route.length - 1;

const requirementsSettled = (application: Application) =>
  application.requirements.every(requirement => requirement.status !== 'unmet');

const requireText = (value: string | undefined, what: string): string => {
  if (!value || !value.trim()) {
    throw new WorkflowError(`${what} is required`, 'INVALID');
  }
  return value.trim();
};

const addYears = (isoDate: string, years: number): string => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

/** In review, or Declined while any decline stands */
const reviewStatus = (application: Application): ApplicationStatus =>
  application.route.some(stage => stage.steps.some(step => step.action === 'declined')) ? 'Declined' : 'InReview';

const sameAssignee = (a: Assignee, b: Assignee) =>
  a.kind === b.kind && (a.kind === 'person' ? a.buPrincipal === (b as typeof a).buPrincipal : a.kind === 'role' ? a.role === (b as typeof a).role : true);

const checkedAssignee = (assignee: Assignee | undefined, where: string): Assignee => {
  if (assignee?.kind === 'person' && assignee.buPrincipal?.trim() && assignee.name?.trim()) {
    return { kind: 'person', buPrincipal: assignee.buPrincipal.trim(), name: assignee.name.trim() };
  }
  if (assignee?.kind === 'role' && (assignee.role === 'ORStaffer' || assignee.role === 'FinalApprover')) {
    return { kind: 'role', role: assignee.role, name: assignee.role === 'ORStaffer' ? 'Office of Research' : 'Vice President and Associate Provost for Research' };
  }
  throw new WorkflowError(`${where}: choose who fills it`, 'INVALID');
};

/**
 * A route change, checked: only the steps whose reviewers haven't acted can be removed, reassigned or moved, so a
 * decline can't be bypassed by changing the route; completed stages stay as they are; the roles every route keeps stay
 * on it; the final approver stays alone in the last stage.
 */
export const changedRoute = (
  application: Application, proposed: ActionInput['route'], lockedRoles: string[]
): { route: Stage[]; summary: string } => {
  if (!Array.isArray(proposed)) throw new WorkflowError('The new route is required', 'INVALID');
  const old = application.route;
  const open = openStageIndex(application);
  const oldSteps = new Map(old.flatMap((stage, index) => stage.steps.map(step => [step.id, { step, index }] as const)));
  const acted = (step: RouteStep) => !!step.action || !!step.skipped;
  let next = Math.max(0, ...[...oldSteps.keys()].map(id => Number(id.replace(/\D/g, '')) || 0));
  const counts = { added: 0, removed: 0, reassigned: 0, moved: 0 };
  const seen = new Set<string>();

  const route: Stage[] = proposed
    .map(stage => ({
      steps: (Array.isArray(stage?.steps) ? stage.steps : []).map((proposedStep): RouteStep => {
        const existing = proposedStep.id ? oldSteps.get(proposedStep.id) : undefined;
        if (proposedStep.id && !existing) throw new WorkflowError(`No step ${proposedStep.id} on this route`, 'INVALID');
        if (existing) {
          if (seen.has(existing.step.id)) throw new WorkflowError(`The ${existing.step.role} step appears twice`, 'INVALID');
          seen.add(existing.step.id);
          if (acted(existing.step)) {
            if (!sameAssignee(existing.step.assignee, proposedStep.assignee)) {
              throw new WorkflowError(`The ${existing.step.role} has acted: that step can't be reassigned`, 'INVALID');
            }
            return existing.step;
          }
          const keepUnassigned = existing.step.assignee.kind === 'unassigned' && proposedStep.assignee?.kind === 'unassigned';
          const assignee = keepUnassigned ? existing.step.assignee : checkedAssignee(proposedStep.assignee, `The ${existing.step.role} step`);
          if (!sameAssignee(existing.step.assignee, assignee)) counts.reassigned++;
          return { ...existing.step, assignee };
        }
        const role = requireText(proposedStep.role, 'A new step\'s role');
        const assignee = checkedAssignee(proposedStep.assignee, `The new ${role} step`);
        counts.added++;
        return { id: `S${++next}`, role, kind: assignee.kind === 'role' && assignee.role === 'ORStaffer' ? 'or-review' : 'review', assignee };
      })
    }))
    .filter(stage => stage.steps.length > 0);

  const indexOf = (id: string) => route.findIndex(stage => stage.steps.some(step => step.id === id));
  for (const [id, { step, index }] of oldSteps) {
    const now = indexOf(id);
    if (now < 0) {
      if (acted(step)) throw new WorkflowError(`The ${step.role} has acted: that step can't be removed`, 'INVALID');
      counts.removed++;
    } else if (now !== index) {
      if (acted(step)) throw new WorkflowError(`The ${step.role} has acted: that step can't be moved`, 'INVALID');
      counts.moved++;
    }
  }
  for (let i = 0; i < open && i < old.length; i++) {
    const ids = (stage?: Stage) => (stage?.steps ?? []).map(step => step.id).sort().join(',');
    if (ids(old[i]) !== ids(route[i])) throw new WorkflowError(`Stage ${i + 1} is complete: it can't change`, 'INVALID');
  }
  const finalStep = old[old.length - 1]?.steps.find(step => step.kind === 'decision');
  const last = route[route.length - 1];
  if (!finalStep || !last || last.steps.length !== 1 || last.steps[0].id !== finalStep.id
      || route.slice(0, -1).some(stage => stage.steps.some(step => step.kind === 'decision'))) {
    throw new WorkflowError('The final approver stays alone in the last stage', 'INVALID');
  }
  for (const role of lockedRoles) {
    const had = old.some(stage => stage.steps.some(step => step.role === role));
    if (had && !route.some(stage => stage.steps.some(step => step.role === role))) {
      throw new WorkflowError(`Every route keeps the ${role}`, 'INVALID');
    }
  }
  const stagesAdded = Math.max(0, route.length - old.length);
  const summary = [
    counts.added && `${counts.added} step${counts.added > 1 ? 's' : ''} added`,
    counts.removed && `${counts.removed} removed`,
    counts.reassigned && `${counts.reassigned} reassigned`,
    counts.moved && `${counts.moved} moved`,
    stagesAdded && `${stagesAdded} stage${stagesAdded > 1 ? 's' : ''} added`
  ].filter(Boolean).join(', ') || 'no change to the steps';
  return { route, summary };
};

/**
 * Apply an action, returning the changed application (the given one is not modified). Refuses an action the viewer
 * may not take now, and an action missing what it needs (a decline's reason, ...). Every change is recorded as an
 * event.
 */
export const applyAction = (
  original: Application, action: ApplicationAction, viewer: Viewer, input: ActionInput, context: WorkflowContext
): Application => {
  if (!allowedActions(original, viewer).includes(action)) {
    throw new WorkflowError(`You can't ${action.replace('-', ' ')} this application now.`, 'NOT_ALLOWED');
  }
  const application: Application = structuredClone(original);
  const now = context.now().toISOString();
  const record = (what: string, detail?: string) =>
    application.events.push({ at: now, actor: viewer.buPrincipal, what, ...(detail && { detail }) });
  const myOpenStep = (): RouteStep => {
    const open = application.route[openStageIndex(application)];
    const step = open?.steps.find(s => !s.skipped && !s.action && fills(viewer, s.assignee) && s.kind !== 'decision');
    if (!step) throw new WorkflowError('You have no step to act on in the open stage.', 'NOT_ALLOWED');
    return step;
  };

  switch (action) {
    case 'send':
      application.sentToSubmitters = true;
      record('sent the draft to the unit\'s submitters');
      break;
    case 'submit': {
      const resubmission = application.status === 'Returned';
      application.status = 'InReview';
      application.submitter = viewer.buPrincipal;
      application.notifyApplicant = !!input.notifyApplicant;
      if (resubmission) {
        application.returnNote = undefined;
        application.status = reviewStatus(application);
        record('resubmitted');
      } else {
        application.submittedAt = now;
        application.route = context.routeFor(application);
        if (application.deadline) {
          const monthAhead = new Date(context.now());
          monthAhead.setUTCMonth(monthAhead.getUTCMonth() + 1);
          application.deadlineWarning = new Date(`${application.deadline}T00:00:00Z`) < monthAhead;
        }
        record('submitted', application.notifyApplicant ? 'the applicant was notified' : undefined);
      }
      break;
    }
    case 'endorse': {
      const step = myOpenStep();
      step.action = 'endorsed';
      step.actedBy = viewer.buPrincipal;
      step.actedAt = now;
      record(`endorsed as ${step.role}`);
      break;
    }
    case 'decline': {
      const reason = requireText(input.reason, 'A reason for declining');
      const step = myOpenStep();
      step.action = 'declined';
      step.reason = reason;
      step.actedBy = viewer.buPrincipal;
      step.actedAt = now;
      application.status = 'Declined';
      record(`declined as ${step.role}`, reason);
      break;
    }
    case 'retract': {
      const step = viewerSteps(viewer, application).find(s => s.action === 'declined')!;
      step.action = undefined;
      step.reason = undefined;
      step.actedBy = undefined;
      step.actedAt = undefined;
      application.status = reviewStatus(application);
      record(`retracted their decline as ${step.role}`);
      break;
    }
    case 'return': {
      application.returnNote = requireText(input.note, 'A note saying what needs changing');
      application.status = 'Returned';
      record('returned it for revision', application.returnNote);
      break;
    }
    case 'add-requirement': {
      const text = requireText(input.text, 'The requirement');
      const id = `R${application.requirements.length + 1}`;
      application.requirements.push({ id, text, addedBy: viewer.buPrincipal, status: 'unmet' });
      record('added a requirement', text);
      break;
    }
    case 'mark-requirement':
    case 'waive-requirement': {
      const requirement = application.requirements.find(r => r.id === input.requirementId);
      if (!requirement) throw new WorkflowError('No such requirement', 'INVALID');
      const status = action === 'waive-requirement' ? 'waived' : input.requirementStatus;
      if (status !== 'met' && status !== 'unmet' && status !== 'waived') throw new WorkflowError('Choose met, unmet or waived', 'INVALID');
      if (status === 'waived' && action !== 'waive-requirement') throw new WorkflowError('Only an OR staffer or the final approver can waive', 'NOT_ALLOWED');
      const from = requirement.status;
      requirement.status = status;
      requirement.waiverReason = status === 'waived' ? requireText(input.reason, 'A reason for the waiver') : undefined;
      record(`marked a requirement ${status}`, `${requirement.text} (was ${from})${requirement.waiverReason ? `: ${requirement.waiverReason}` : ''}`);
      break;
    }
    case 'approve': {
      const effectiveDate = input.effectiveDate || now.slice(0, 10);
      const expirationDate = application.approvalType === 'one-time'
        ? application.answers.projectEndDate || undefined
        : addYears(effectiveDate, application.category === 'emeriti' ? context.durations.emeritiYears : context.durations.blanketYears);
      const finalStep = application.route[application.route.length - 1].steps[0];
      finalStep.action = 'endorsed';
      finalStep.actedBy = viewer.buPrincipal;
      finalStep.actedAt = now;
      application.status = 'Approved';
      application.decision = {
        outcome: 'Approved', at: now, by: viewer.buPrincipal, effectiveDate, expirationDate,
        conditions: (input.conditions ?? []).map(c => c.trim()).filter(Boolean)
      };
      record('approved it', `effective ${effectiveDate}${expirationDate ? `, expires ${expirationDate}` : ''}`);
      break;
    }
    case 'deny': {
      const reason = requireText(input.reason, 'A reason for denying');
      application.status = 'Denied';
      application.decision = { outcome: 'Denied', at: now, by: viewer.buPrincipal, reason };
      record('denied it', reason);
      break;
    }
    case 'reopen': {
      const reason = application.status === 'Denied' ? requireText(input.reason, 'A reason for reopening') : input.reason;
      application.decision = undefined;
      application.status = reviewStatus(application);
      record('reopened it', reason);
      break;
    }
    case 'withdraw':
      application.status = 'Withdrawn';
      record('withdrew it', input.reason);
      break;
    case 'confirm-dispute':
      application.precheck.dispute!.confirmedBy = viewer.buPrincipal;
      application.precheck.dispute!.confirmedAt = now;
      record('confirmed the applicant may apply', application.precheck.dispute!.explanation);
      break;
    case 'change-route': {
      const reason = requireText(input.reason, 'A reason for the change');
      const { route, summary } = changedRoute(application, input.route, context.lockedRoles);
      application.route = route;
      application.status = application.status === 'Returned' ? 'Returned' : reviewStatus(application);
      record('changed the route', `${reason} (${summary})`);
      break;
    }
    case 'edit':
    case 'delete':
    case 'attach-letter':
      throw new WorkflowError(`${action} is done through the application's own routes`, 'INVALID');
  }
  return application;
};
