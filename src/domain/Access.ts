/**
 * Who is looking at an application, and how they relate to it (A3, A4.2): the viewer as the handler builds them from
 * their roles and the approver directory, and who may see which applications.
 */
import { Action } from '../platform/authorization/Actions';
import { Application, Assignee } from './Application';

/** Who is looking at, or acting on, an application */
export type Viewer = {
  buPrincipal: string;
  /** The actions the viewer's roles grant */
  actions: readonly Action[];
  /** The units the approver directory lists them as a submitter for */
  submitterFor: readonly string[];
  /** The people they're a delegate for (buPrincipals) */
  delegateFor: readonly string[];
  /** The units they're the chair or center director of (themselves, or as a delegate) */
  chairFor: readonly string[];
  /** Impersonating is viewing only: no action is allowed */
  impersonating: boolean;
};

export const has = (viewer: Viewer, action: Action): boolean => viewer.actions.includes(action);
export const isOR = (viewer: Viewer): boolean => has(viewer, 'application:administer');
export const isFinalApprover = (viewer: Viewer): boolean => has(viewer, 'application:decide');

/** A submitter the directory lists for the applicant's unit */
export const isSubmitterFor = (viewer: Viewer, application: Application): boolean =>
  has(viewer, 'application:submit') && viewer.submitterFor.includes(application.unit);

/** The chair or director of the applicant's unit, who may attach the letter of recommendation (A4.1) */
export const isChairFor = (viewer: Viewer, application: Application): boolean => viewer.chairFor.includes(application.unit);

/**
 * The applicant themselves: a submitter who prepared for themselves, or anyone with a BU login the application is
 * about. Conflict of interest: whatever their roles, they take no part in deciding it (see allowedActions). The
 * specifications state this only for the letter (A3); the app extends it to every signature and decision.
 */
export const isApplicant = (viewer: Viewer, application: Application): boolean =>
  !!application.applicant.buPrincipal && application.applicant.buPrincipal === viewer.buPrincipal;

/**
 * The application as this viewer may see it: the applicant never sees their letter of recommendation (A3), even as a
 * submitter who prepared their own application
 */
export const asSeenBy = (application: Application, viewer: Viewer): Application =>
  isApplicant(viewer, application)
    ? { ...application, attachments: application.attachments.filter(file => file.kind !== 'letter') }
    : application;

/** Whether the viewer fills this step: as its person, as their delegate, or by holding its role. No one fills an unassigned step */
export const fills = (viewer: Viewer, assignee: Assignee): boolean => {
  switch (assignee.kind) {
    case 'person': return assignee.buPrincipal === viewer.buPrincipal || viewer.delegateFor.includes(assignee.buPrincipal);
    case 'role': return assignee.role === 'ORStaffer' ? isOR(viewer) : isFinalApprover(viewer);
    default: return false;
  }
};

/**
 * How the viewer relates to the application, which is also whether they may see it (none: they may not). A draft is
 * its preparer's (and the Office of Research's) until it's sent to the unit's submitters.
 */
export const relations = (application: Application, viewer: Viewer): string[] => {
  const relation: string[] = [];
  if (application.preparer === viewer.buPrincipal) relation.push('preparer');
  if (isSubmitterFor(viewer, application)) relation.push('submitter');
  if (isChairFor(viewer, application)) relation.push('chair');
  if (application.route.some(stage => stage.steps.some(step => step.assignee.kind === 'person' && fills(viewer, step.assignee)))) relation.push('reviewer');
  if (isOR(viewer)) relation.push('office of research');
  if (isFinalApprover(viewer) && application.status !== 'Draft') relation.push('final approver');
  if (application.status === 'Draft' && !application.sentToSubmitters) {
    return relation.filter(r => r === 'preparer' || r === 'office of research');
  }
  return relation;
};
