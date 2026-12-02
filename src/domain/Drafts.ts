/**
 * Starting and completing a draft (A4): who may start one and for whom, what a new or renewal draft holds, and what
 * stops one from being submitted.
 */
import { Application, Person, Precheck } from './Application';
import { Viewer, has } from './Access';
import { WorkflowError } from './Errors';
import { CURRENT_FORM, FORMS, blanketAllowed, invalidAnswers, missingFields } from './FormDefinition';

/** Who an application is for: someone found, the viewer themselves, or someone in neither BU's HR records nor Huron */
export type NewApplicationFor =
  | { kind: 'found'; applicant: Person }
  | { kind: 'myself'; applicant: Person }
  | { kind: 'not-found'; name: string; email: string; unit: string; explanation: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Whether the viewer may start this application. Any BU user may prepare one for someone else; preparing for oneself
 * is for submitters ("Prepare for Myself"), and from there on the department vouches for it: another submitter or the
 * chair attaches the letter and submits, and the applicant takes no part in deciding it (allowedActions). Someone not
 * in the records must be described, with why.
 */
export const checkNewApplication = (input: NewApplicationFor, viewer: Viewer): void => {
  if (viewer.impersonating) throw new WorkflowError('Viewing only while impersonating', 'NOT_ALLOWED');
  if (!has(viewer, 'application:prepare')) throw new WorkflowError('Your roles don\'t include preparing applications', 'NOT_ALLOWED');
  switch (input.kind) {
    case 'myself':
      if (!has(viewer, 'application:submit')) throw new WorkflowError('Only a submitter may prepare their own application', 'NOT_ALLOWED');
      if (input.applicant.buPrincipal !== viewer.buPrincipal) throw new WorkflowError('That isn\'t your own record', 'INVALID');
      return;
    case 'found':
      if (input.applicant.buPrincipal && input.applicant.buPrincipal === viewer.buPrincipal) {
        throw new WorkflowError('Use "Prepare for Myself" (submitters only) to apply for yourself', 'NOT_ALLOWED');
      }
      return;
    case 'not-found':
      if (!input.name?.trim() || !input.unit?.trim() || !input.explanation?.trim()) {
        throw new WorkflowError('Name, email, unit and an explanation are required', 'INVALID');
      }
      if (!EMAIL.test(input.email?.trim() ?? '')) throw new WorkflowError('The email address isn\'t valid', 'INVALID');
  }
};

/** The pre-check for someone in neither BU's HR records nor Huron: only a future faculty member, once confirmed (A4.3) */
export const notFoundPrecheck = (explanation: string, by: string): Precheck => ({
  class: 'not-found', category: 'future-faculty',
  basis: 'Not in BU\'s HR records or Huron: allowed only for faculty with a future start date',
  dispute: { explanation: explanation.trim(), by }
});

/** A new draft, with Section 1 filled in from the applicant's records and the category the pre-check suggests */
export const newDraft = (params: {
  id: string; applicant: Person; precheck: Precheck; unit: { code: string; name: string; school?: { name: string } };
  preparer: string; now: string; detail?: string;
}): Application => {
  const { applicant, precheck, unit } = params;
  const oneTimeOnly = !blanketAllowed(precheck.category);
  return {
    id: params.id,
    status: 'Draft',
    applicant,
    preparer: params.preparer,
    sentToSubmitters: false,
    unit: unit.code,
    category: precheck.category,
    ...(oneTimeOnly && { approvalType: 'one-time' as const }),
    formVersion: CURRENT_FORM.version,
    answers: {
      applicantName: applicant.name, applicantEmail: applicant.email, title: applicant.title ?? '',
      school: unit.school?.name ?? '', department: unit.name,
      ...(oneTimeOnly && { approvalType: 'one-time' })
    },
    precheck,
    route: [],
    requirements: [],
    attachments: [],
    events: [{ at: params.now, actor: params.preparer, what: 'started the draft', detail: params.detail ?? `pre-check: ${precheck.basis}` }],
    createdAt: params.now
  };
};

/**
 * A renewal: a new draft for the same person, filled in from the application that granted the PI status it renews.
 * The applicant's details come fresh from their records; a one-time project's end date and the Proposal Summary Form
 * date don't carry over; the documents are attached again, since the letter must be current.
 */
export const renewalDraft = (draft: Application, last: Application | undefined, grantId: string): Application => {
  const renewal = structuredClone(draft);
  renewal.renews = grantId;
  if (last) {
    const { projectEndDate, deadline, applicantName, applicantEmail, title, school, department, ...carried } = last.answers;
    renewal.category = last.category ?? renewal.category;
    renewal.answers = { ...carried, ...renewal.answers, approvalType: blanketAllowed(renewal.category) ? last.answers.approvalType ?? '' : 'one-time' };
    renewal.approvalType = (renewal.answers.approvalType || undefined) as Application['approvalType'];
  }
  renewal.events[0].detail = `renewing ${grantId}${last ? `, from ${last.id}` : ''}`;
  return renewal;
};

/** What stops the application from being submitted: missing or invalid answers, a category, the CV, the letter */
export const submissionProblems = (application: Application): string[] => {
  const form = FORMS[application.formVersion];
  const problems = [
    ...(application.category ? [] : ['Category']),
    ...missingFields(form, application.category, application.answers),
    ...invalidAnswers(form, application.answers)
  ];
  if (!blanketAllowed(application.category) && application.approvalType === 'blanket') {
    problems.push('Blanket status isn\'t available to postdocs or lecturers: choose one-time');
  }
  if (!application.attachments.some(a => a.kind === 'cv')) problems.push('Updated CV');
  if (!application.attachments.some(a => a.kind === 'letter')) problems.push('Letter of recommendation');
  return problems;
};
