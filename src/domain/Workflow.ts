/**
 * The application state machine (A6, A7): what a viewer may do with an application, and what each action does to it.
 *
 * The server decides what a viewer may do with each application and sends it with the application, so the page shows
 * only those controls; every action and edit is checked again here when it arrives. Every change is recorded as an
 * event: who, when, what and why.
 *
 *   Draft ──submit──▶ InReview ◀──retract── Declined (a reviewer's decline holds it)
 *                       │  ▲                   │
 *              return   │  │ resubmit          │ deny
 *                       ▼  │                   ▼
 *                    Returned ──deny──▶ Denied ──reopen (final approver)──▶ back where it was
 *   InReview ──approve (final stage open, requirements settled)──▶ Approved
 *   InReview, Declined, Returned ──withdraw (submitter)──▶ Withdrawn ──reopen (submitter)──▶ back where it was
 *
 * The rules around the state machine live beside it: who relates to an application (Access), the stages (Stages),
 * route changes (Routes), conditions (Conditions), durations (Durations), drafts (Drafts) and the form (FormDefinition).
 */
import { Application, ApplicationStatus, CATEGORY_LABELS, Category, RouteStep, Stage } from './Application';
import { Viewer, fills, isApplicant, isChairFor, isFinalApprover, isOR, isSubmitterFor, relations } from './Access';
import { toCondition, toConditions } from './Conditions';
import { approvalDates, DurationError, DurationYears } from './Durations';
import { submissionProblems } from './Drafts';
import { WorkflowError } from './Errors';
import { FORMS, blanketAllowed, fieldsOf, invalidAnswers } from './FormDefinition';
import { ProposedRoute, RouteError, changedRoute } from './Routes';
import { declineStands, finalStageOpen, openStageIndex, openStages, pendingSteps, requiresOrReview } from './Stages';

export type { Viewer } from './Access';
export { fills, relations } from './Access';
export { WorkflowError } from './Errors';
export { openStageIndex } from './Stages';

export const APPLICATION_ACTIONS = [
  'edit', 'delete', 'send', 'attach-letter', 'submit', 'withdraw', 'reopen',
  'endorse', 'decline', 'retract', 'return',
  'add-requirement', 'mark-requirement', 'waive-requirement',
  'approve', 'deny', 'confirm-dispute', 'reject-dispute', 'change-route'
] as const;

export type ApplicationAction = typeof APPLICATION_ACTIONS[number];

/** What an action may carry */
export type ActionInput = {
  reason?: string;
  note?: string;
  text?: string;
  requirementId?: string;
  requirementStatus?: 'unmet' | 'met' | 'waived';
  effectiveDate?: string;
  conditions?: string[];
  notifyApplicant?: boolean;
  /** A route change: the whole new route, steps already on it named by id (the final approver's stage included) */
  route?: ProposedRoute;
};

/** An edit to a draft or a returned application */
export type ApplicationChanges = {
  category?: Category;
  answers?: Record<string, string>;
  /** Mock uploads: only the file names are kept */
  attach?: { kind: 'letter' | 'cv' | 'other'; name: string }[];
  /** Dispute a "not eligible" pre-check */
  dispute?: string;
};

/** What applying an action needs from outside the rules */
export type WorkflowContext = {
  now: () => Date;
  /** The route for an application being submitted (from the plates, pairings and approver directory) */
  routeFor: (application: Application) => Stage[];
  /** The durations, in years */
  durations: DurationYears;
  /** The roles every route keeps (their labels): a route change can't remove them */
  lockedRoles: string[];
  /** The condition picklist, so a requirement or condition taken from it is marked so */
  conditions?: readonly string[];
  /** Whether an application needs the OR staffer review step; the placeholder (always yes) when absent */
  requiresOrReview?: (application: Application) => boolean;
};

/** The actor recorded for what the app does by itself (skipping a step it doesn't need) */
export const APP_ACTOR = 'app';

const IN_REVIEW: ApplicationStatus[] = ['InReview', 'Declined'];

/** A dispute or a person not found, waiting for an OR staffer */
export const disputePending = (application: Application): boolean => {
  const dispute = application.precheck.dispute;
  return !!dispute && !dispute.confirmedBy && !dispute.rejectedBy;
};

/** Whether the pre-check lets the application be submitted: class (b) and people not found only once an OR staffer confirms */
export const precheckAllows = (application: Application): boolean => {
  const { precheck } = application;
  return precheck.class === 'not-eligible' || precheck.class === 'not-found' ? !!precheck.dispute?.confirmedBy : true;
};

/** Every requirement met or waived */
export const requirementsSettled = (application: Application): boolean =>
  application.requirements.every(requirement => requirement.status !== 'unmet');

/** The steps the viewer fills in the open stage and the stages before it */
const viewerSteps = (viewer: Viewer, application: Application): RouteStep[] =>
  application.route.slice(0, openStageIndex(application) + 1).flatMap(stage => stage.steps).filter(step => fills(viewer, step.assignee));

/** The open-stage steps the viewer may endorse or decline (the final approver approves or denies instead) */
const actionableSteps = (viewer: Viewer, application: Application): RouteStep[] =>
  pendingSteps(application.route[openStageIndex(application)]?.steps ?? [])
    .filter(step => step.kind !== 'decision' && fills(viewer, step.assignee));

/**
 * Everything the viewer may do with the application now. Nothing while impersonating (viewing only).
 *
 * Conflict of interest: the applicant takes no part in deciding their own application, whatever roles they hold. They
 * may prepare and edit it (a submitter's "Prepare for Myself"), but can't attach the letter, submit, withdraw or reopen
 * it, endorse, decline, return it, add, mark or waive its requirements, approve or deny it, change its route, or
 * confirm their own disputed pre-check. The specifications state this only for the letter (A3); the app extends it to
 * every signature and decision, since each counts only from someone other than the person it's about.
 */
export const allowedActions = (application: Application, viewer: Viewer): ApplicationAction[] => {
  // Nothing on an application the viewer may not see, and nothing while impersonating
  if (viewer.impersonating || !relations(application, viewer).length) return [];
  const allowed = new Set<ApplicationAction>();
  const self = isApplicant(viewer, application);
  const submitter = isSubmitterFor(viewer, application);
  const preparer = application.preparer === viewer.buPrincipal;
  const or = isOR(viewer) && !self;
  const finalApprover = isFinalApprover(viewer) && !self;
  const { status } = application;
  const inProgress = IN_REVIEW.includes(status) || status === 'Returned';

  if (status === 'Draft' || status === 'Returned') {
    if (preparer || submitter) allowed.add('edit');
    // The letter slot is the department's: a unit submitter, or the chair or director
    const chair = isChairFor(viewer, application);
    if ((submitter || chair) && !self) allowed.add('attach-letter');
    // A unit submitter submits. When a submitter prepared their own application (and may be the unit's only
    // submitter), the chair or director may submit it instead (A3)
    const preparedForThemselves = application.preparer === application.applicant.buPrincipal;
    if ((submitter || (chair && preparedForThemselves)) && !self && precheckAllows(application)) allowed.add('submit');
  }
  if (status === 'Draft') {
    if (preparer) allowed.add('delete');
    // A preparer who can't submit sends the draft to the department; so does a submitter whose own application it is
    if (preparer && (!submitter || self) && !application.sentToSubmitters) allowed.add('send');
    if (or && disputePending(application)) {
      allowed.add('confirm-dispute');
      allowed.add('reject-dispute');
    }
  }
  if (IN_REVIEW.includes(status) && !self) {
    if (actionableSteps(viewer, application).length) {
      allowed.add('endorse');
      allowed.add('decline');
    }
    const mine = viewerSteps(viewer, application);
    if (mine.some(step => step.action === 'declined')) allowed.add('retract');
    // Any reviewer whose stage is open or complete, or an OR staffer (A6.2)
    if (mine.length || or) {
      allowed.add('add-requirement');
      allowed.add('mark-requirement');
    }
    // Any reviewer, an OR staffer or the final approver (A6.4)
    if (mine.length || or || finalApprover) allowed.add('return');
    if (or || finalApprover) allowed.add('waive-requirement');
    if (finalApprover && status === 'InReview' && finalStageOpen(application) && requirementsSettled(application)) allowed.add('approve');
  }
  if (inProgress && submitter && !self) allowed.add('withdraw');
  // The final approver can deny at any time (A6.3)
  if (inProgress && finalApprover) allowed.add('deny');
  if (inProgress && or && application.route.length) allowed.add('change-route');
  if (status === 'Denied' && finalApprover) allowed.add('reopen');
  if (status === 'Withdrawn' && submitter && !self) allowed.add('reopen');
  return APPLICATION_ACTIONS.filter(action => allowed.has(action));
};

const requireText = (value: string | undefined, what: string): string => {
  if (!value || !value.trim()) throw new WorkflowError(`${what} is required`, 'INVALID');
  return value.trim();
};

/** In review, or Declined while any decline stands */
const reviewStatus = (application: Application): ApplicationStatus => declineStands(application) ? 'Declined' : 'InReview';

/** Where reopening a withdrawn or denied application returns it: where it was, its declines counted again */
const reopenedStatus = (application: Application): ApplicationStatus =>
  application.reopensTo === 'Returned' ? 'Returned' : reviewStatus(application);

/** The rules' own errors from the modules beside this one, as workflow errors */
const asWorkflowError = (error: unknown): never => {
  if (error instanceof RouteError || error instanceof DurationError || error instanceof RangeError) {
    throw new WorkflowError(error.message, 'INVALID');
  }
  throw error;
};

/**
 * Apply an action, returning the changed application (the given one is not modified). Refuses an action the viewer
 * may not take now, and an action missing what it needs (a decline's reason, ...).
 */
export const applyAction = (
  original: Application, action: ApplicationAction, viewer: Viewer, input: ActionInput, context: WorkflowContext
): Application => {
  if (!allowedActions(original, viewer).includes(action)) {
    throw new WorkflowError(`You can't ${action.replace(/-/g, ' ')} this application now.`, 'NOT_ALLOWED');
  }
  const application: Application = structuredClone(original);
  const now = context.now().toISOString();
  const record = (what: string, detail?: string) =>
    application.events.push({ at: now, actor: viewer.buPrincipal, what, ...(detail && { detail }) });
  const recordApp = (what: string, detail?: string) =>
    application.events.push({ at: now, actor: APP_ACTOR, what, ...(detail && { detail }) });
  const stagesOpen = () => openStages(application, context.requiresOrReview ?? requiresOrReview, recordApp);
  /** A delegate acts under their own name, for the person whose step it is */
  const onBehalf = (step: RouteStep) =>
    step.assignee.kind === 'person' && step.assignee.buPrincipal !== viewer.buPrincipal ? `for ${step.assignee.name}` : undefined;
  const act = (step: RouteStep, what: 'endorsed' | 'declined') => {
    step.action = what;
    step.actedBy = viewer.buPrincipal;
    step.actedAt = now;
  };

  try {
    switch (action) {
      case 'send':
        application.sentToSubmitters = true;
        record('sent the draft to the unit\'s submitters');
        break;
      case 'submit': {
        const problems = submissionProblems(application);
        if (problems.length) throw new WorkflowError(`Not ready to submit. Still needed: ${problems.join('; ')}`, 'INVALID');
        application.submitter = viewer.buPrincipal;
        application.notifyApplicant = !!input.notifyApplicant;
        if (original.status === 'Returned') {
          // It picks up at the stage it was in; earlier endorsements and declines stand (A6.4)
          application.returnNote = undefined;
          application.status = reviewStatus(application);
          record('resubmitted');
        } else {
          application.status = 'InReview';
          application.submittedAt = now;
          application.route = context.routeFor(application);
          if (application.deadline) {
            // The policy asks for a month; the app warns rather than blocks (A4.4)
            const monthAhead = new Date(context.now());
            monthAhead.setUTCMonth(monthAhead.getUTCMonth() + 1);
            application.deadlineWarning = new Date(`${application.deadline}T00:00:00Z`) < monthAhead;
          }
          record('submitted', application.notifyApplicant ? 'the applicant was notified' : undefined);
          stagesOpen();
        }
        break;
      }
      case 'endorse': {
        const step = actionableSteps(viewer, application)[0];
        act(step, 'endorsed');
        record(`endorsed as ${step.role}`, onBehalf(step));
        stagesOpen();
        break;
      }
      case 'decline': {
        const reason = requireText(input.reason, 'A reason for declining');
        const step = actionableSteps(viewer, application)[0];
        act(step, 'declined');
        step.reason = reason;
        application.status = 'Declined';
        record(`declined as ${step.role}`, [onBehalf(step), reason].filter(Boolean).join(': '));
        break;
      }
      case 'retract': {
        const step = viewerSteps(viewer, application).find(s => s.action === 'declined')!;
        step.action = undefined;
        step.reason = undefined;
        step.actedBy = undefined;
        step.actedAt = undefined;
        application.status = reviewStatus(application);
        record(`retracted their decline as ${step.role}`, onBehalf(step));
        break;
      }
      case 'return':
        application.returnNote = requireText(input.note, 'A note saying what needs changing');
        application.status = 'Returned';
        record('returned it for revision', application.returnNote);
        break;
      case 'add-requirement': {
        const condition = toCondition(input.text, context.conditions ?? []);
        if (!condition) throw new WorkflowError('The requirement is required', 'INVALID');
        application.requirements.push({
          id: `R${application.requirements.length + 1}`, text: condition.text, ...(condition.fromPicklist && { fromPicklist: true }),
          addedBy: viewer.buPrincipal, status: 'unmet'
        });
        record('added a requirement', condition.text);
        break;
      }
      case 'mark-requirement':
      case 'waive-requirement': {
        const requirement = application.requirements.find(r => r.id === input.requirementId);
        if (!requirement) throw new WorkflowError('No such requirement', 'INVALID');
        const status = action === 'waive-requirement' ? 'waived' : input.requirementStatus;
        if (status !== 'met' && status !== 'unmet' && status !== 'waived') throw new WorkflowError('Choose met, unmet or waived', 'INVALID');
        if (status === 'waived' && action !== 'waive-requirement') throw new WorkflowError('Only an OR staffer or the final approver can waive', 'NOT_ALLOWED');
        if (status === requirement.status) throw new WorkflowError(`The requirement is already ${status}`, 'INVALID');
        const from = requirement.status;
        requirement.waiverReason = status === 'waived' ? requireText(input.reason, 'A reason for the waiver') : undefined;
        requirement.status = status;
        record(`marked a requirement ${status}`, `${requirement.text} (was ${from})${requirement.waiverReason ? `: ${requirement.waiverReason}` : ''}`);
        break;
      }
      case 'approve': {
        const { effectiveDate, expirationDate } = approvalDates(application, input.effectiveDate, now.slice(0, 10), context.durations);
        act(application.route[application.route.length - 1].steps[0], 'endorsed');
        application.status = 'Approved';
        application.decision = {
          outcome: 'Approved', at: now, by: viewer.buPrincipal, effectiveDate, expirationDate,
          conditions: toConditions(input.conditions ?? [], context.conditions ?? [])
        };
        record('approved it', `effective ${effectiveDate}, expires ${expirationDate}`);
        break;
      }
      case 'deny': {
        const reason = requireText(input.reason, 'A reason for denying');
        application.reopensTo = original.status;
        application.status = 'Denied';
        application.decision = { outcome: 'Denied', at: now, by: viewer.buPrincipal, reason };
        record('denied it', reason);
        break;
      }
      case 'reopen': {
        const reason = original.status === 'Denied' ? requireText(input.reason, 'A reason for reopening') : input.reason?.trim();
        application.decision = undefined;
        application.status = reopenedStatus(application);
        application.reopensTo = undefined;
        record('reopened it', reason || undefined);
        break;
      }
      case 'withdraw':
        application.reopensTo = original.status;
        application.status = 'Withdrawn';
        record('withdrew it', input.reason?.trim() || undefined);
        break;
      case 'confirm-dispute': {
        const dispute = application.precheck.dispute!;
        dispute.confirmedBy = viewer.buPrincipal;
        dispute.confirmedAt = now;
        record('confirmed the applicant may apply', dispute.explanation);
        break;
      }
      case 'reject-dispute': {
        const dispute = application.precheck.dispute!;
        dispute.rejection = requireText(input.reason, 'A reason');
        dispute.rejectedBy = viewer.buPrincipal;
        dispute.rejectedAt = now;
        record('found the applicant may not apply', dispute.rejection);
        break;
      }
      case 'change-route': {
        const reason = requireText(input.reason, 'A reason for the change');
        const { route, summary } = changedRoute(application, input.route, context.lockedRoles);
        application.route = route;
        if (application.status !== 'Returned') application.status = reviewStatus(application);
        record('changed the route', `${reason} (${summary})`);
        stagesOpen();
        break;
      }
      case 'edit':
      case 'delete':
      case 'attach-letter':
        throw new WorkflowError(`${action} is done through the application's own routes`, 'INVALID');
    }
  } catch (error) {
    asWorkflowError(error);
  }
  return application;
};

/**
 * Apply an edit to a draft or a returned application (category, answers, documents, a dispute), returning the changed
 * application with an event naming what changed; nothing changed records nothing. The preparer and the unit's
 * submitters edit; the department (a submitter, or the chair or director) attaches the letter; the fields filled from
 * the person's records stay as they were.
 */
export const applyChanges = (original: Application, changes: ApplicationChanges, viewer: Viewer, now: Date): Application => {
  const allowed = allowedActions(original, viewer);
  const attachments = changes.attach ?? [];
  const editing = changes.category !== undefined || !!changes.answers || !!changes.dispute || attachments.some(file => file.kind !== 'letter');
  if (editing && !allowed.includes('edit')) throw new WorkflowError('You can\'t edit this application now', 'NOT_ALLOWED');
  if (attachments.some(file => file.kind === 'letter') && !allowed.includes('attach-letter')) {
    throw new WorkflowError('The letter of recommendation is attached by the department: a unit submitter, or the chair or director', 'NOT_ALLOWED');
  }
  const application = structuredClone(original);
  const at = now.toISOString();
  const changed: string[] = [];

  if (changes.category !== undefined && changes.category !== application.category) {
    if (!CATEGORY_LABELS[changes.category]) throw new WorkflowError('No such category', 'INVALID');
    if (application.precheck.class === 'not-found' && changes.category !== 'future-faculty') {
      throw new WorkflowError('Someone not in BU\'s records can apply only as a faculty member with a future start date', 'INVALID');
    }
    application.category = changes.category;
    changed.push('category');
  }
  if (changes.answers) {
    const form = FORMS[application.formVersion];
    const fields = fieldsOf(form);
    for (const [id, value] of Object.entries(changes.answers)) {
      if (fields.get(id)?.prefilled && (value ?? '') !== (application.answers[id] ?? '')) {
        throw new WorkflowError(`${fields.get(id)!.label} comes from the person's records and can't be changed here`, 'INVALID');
      }
    }
    const problems = invalidAnswers(form, changes.answers);
    if (problems.length) throw new WorkflowError(problems.join('; '), 'INVALID');
    if (Object.entries(changes.answers).some(([id, value]) => (application.answers[id] ?? '') !== value)) changed.push('answers');
    Object.assign(application.answers, changes.answers);
  }
  if (!blanketAllowed(application.category) && application.answers.approvalType === 'blanket') {
    throw new WorkflowError('Postdocs and lecturers can only have one-time PI status', 'INVALID');
  }
  application.approvalType = (application.answers.approvalType || undefined) as Application['approvalType'];
  application.deadline = application.answers.deadline || undefined;

  for (const file of attachments) {
    const name = (file.name ?? '').trim();
    if (!['letter', 'cv', 'other'].includes(file.kind)) throw new WorkflowError('A document is a letter, a CV or other', 'INVALID');
    if (!name || name.length > 200) throw new WorkflowError('A document needs a name of at most 200 characters', 'INVALID');
    // A replaced letter or CV becomes a new version; earlier versions are kept
    const version = application.attachments.filter(a => a.kind === file.kind && file.kind !== 'other').length + 1;
    application.attachments.push({ id: `A${application.attachments.length + 1}`, kind: file.kind, name, uploadedBy: viewer.buPrincipal, uploadedAt: at, version });
    changed.push(`${file.kind} attached`);
  }
  if (changes.dispute !== undefined) {
    const { precheck } = application;
    if (precheck.class !== 'not-eligible') throw new WorkflowError('Only a "not eligible" result can be disputed', 'INVALID');
    if (precheck.dispute?.confirmedBy) throw new WorkflowError('An OR staffer has already confirmed the applicant may apply', 'INVALID');
    if (precheck.dispute && !precheck.dispute.rejectedBy) throw new WorkflowError('The dispute is waiting for an OR staffer', 'INVALID');
    precheck.dispute = { explanation: requireText(changes.dispute, 'Why the records are wrong'), by: viewer.buPrincipal };
    changed.push('pre-check disputed');
  }
  if (changed.length) application.events.push({ at, actor: viewer.buPrincipal, what: 'edited it', detail: changed.join(', ') });
  return application;
};
