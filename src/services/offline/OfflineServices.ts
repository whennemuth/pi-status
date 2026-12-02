/**
 * The offline services: the application, people, directory and grant services over the sample data, in memory. A
 * local run starts with the sample applications and PI status; changes last until the server restarts.
 */
import { Application, Assignee, CATEGORY_LABELS, Person, Precheck, RouteStep, Stage } from '../../domain/Application';
import { choosePlate, classify, fillPlate, lockedLabels } from '../../domain/Configuration';
import { CURRENT_FORM, FORMS, blanketAllowed, missingFields } from '../../domain/FormDefinition';
import { Grant } from '../../domain/Grant';
import { ActionInput, ApplicationAction, Viewer, WorkflowContext, WorkflowError, allowedActions, applyAction, fills, openStageIndex } from '../../domain/Workflow';
import {
  ApplicationChanges, ApplicationService, ApplicationSummary, ApplicationView, DirectoryService, NewApplication,
  PeopleService, PersonMatch, ServiceError, Unit
} from '../ServiceTypes';
import { OfflineConfiguration, OfflineNotifications, sampleNames } from './OfflineConfiguration';
import { ORGANIZATIONS, PEOPLE, UNITS, grantFrom, personByPrincipal, sampleApplications, sampleDecided, sampleGrants } from './SampleData';

export class OfflineDirectory implements DirectoryService {
  constructor(private readonly configuration: OfflineConfiguration) {}

  private get directory() {
    return this.configuration.current().directory;
  }

  async units(): Promise<Unit[]> {
    return UNITS;
  }

  async unit(code: string): Promise<Unit | undefined> {
    return UNITS.find(unit => unit.code === code);
  }

  async submitterUnits(buPrincipal: string): Promise<string[]> {
    return this.directory.entries.filter(e => e.role === 'submitter' && e.buPrincipal === buPrincipal).map(e => e.org);
  }

  async delegateFor(buPrincipal: string): Promise<string[]> {
    return this.directory.delegations.filter(d => d.delegate === buPrincipal).map(d => d.for);
  }

  submittersOf(unit: string): string[] {
    return this.directory.entries.filter(e => e.role === 'submitter' && e.org === unit).map(e => e.buPrincipal);
  }

  /** The plate the pairings choose for the application, filled from the directory walking up from its unit */
  routeFor(application: Application): Stage[] {
    const config = this.configuration.current();
    const unit = UNITS.find(u => u.code === application.unit);
    const plate = choosePlate(config, { category: application.category, approvalType: application.approvalType, unitType: unit?.type, campus: unit?.campus });
    const names = sampleNames();
    return fillPlate(plate, config, application.unit, ORGANIZATIONS, buPrincipal => names[buPrincipal] ?? buPrincipal);
  }

  async names(): Promise<Record<string, string>> {
    return sampleNames();
  }
}

export class OfflinePeople implements PeopleService {
  constructor(private readonly configuration: OfflineConfiguration) {}

  async search(query: string): Promise<PersonMatch[]> {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return PEOPLE
      .filter(p => p.name.toLowerCase().includes(q) || p.buid.toLowerCase().includes(q) || p.buPrincipal?.includes(q))
      .slice(0, 10)
      .map(({ roles, percentTime, about, ...person }) => ({ ...person, unitName: ORGANIZATIONS.find(o => o.code === person.unit)?.name }));
  }

  async get(buid: string): Promise<Person | undefined> {
    const found = PEOPLE.find(p => p.buid === buid);
    if (!found) return undefined;
    const { roles, percentTime, about, ...person } = found;
    return person;
  }

  async byPrincipal(buPrincipal: string): Promise<Person | undefined> {
    const found = personByPrincipal(buPrincipal);
    return found ? this.get(found.buid) : undefined;
  }

  /** The eligibility rules in force, applied to the person's position */
  async precheck(buid: string): Promise<Precheck> {
    const found = PEOPLE.find(p => p.buid === buid);
    return classify(this.configuration.current().eligibility, found?.title, found?.percentTime);
  }
}

/** Every grant (PI status), in memory */
export class OfflineGrants {
  private readonly grants: Grant[];

  constructor(decided: Application[]) {
    this.grants = sampleGrants(decided);
  }

  all(): Grant[] {
    return this.grants;
  }

  forPerson(buid: string): Grant[] {
    return this.grants.filter(g => g.buid === buid);
  }

  get(id: string): Grant | undefined {
    return this.grants.find(g => g.id === id);
  }

  add(grant: Grant): void {
    if (grant.renews) {
      const renewed = this.get(grant.renews);
      if (renewed && renewed.state === 'Active') {
        renewed.state = 'Renewed';
        renewed.renewedBy = grant.id;
      }
    }
    this.grants.push(grant);
  }
}

/** Who an email to a step's assignee goes to */
const recipient = (assignee: Assignee): string | undefined => {
  switch (assignee.kind) {
    case 'person': return assignee.name;
    case 'role': return assignee.role === 'ORStaffer' ? 'OR staffers' : 'The final approver';
    default: return undefined;
  }
};

const pending = (steps: RouteStep[]) => steps.filter(s => !s.action && !s.skipped);

export class OfflineApplications implements ApplicationService {
  private readonly applications = new Map<string, Application>();
  readonly grants: OfflineGrants;
  private nextId = 107;

  constructor(
    private readonly directory: OfflineDirectory,
    private readonly people: OfflinePeople,
    private readonly configuration: OfflineConfiguration,
    private readonly notifications: OfflineNotifications = configuration.notifications,
    private readonly now: () => Date = () => new Date()
  ) {
    const routeFor = (a: Application) => directory.routeFor(a);
    const decided = sampleDecided(routeFor);
    [...decided, ...sampleApplications(routeFor)].forEach(a => this.applications.set(a.id, a));
    this.grants = new OfflineGrants(decided);
  }

  private context(): WorkflowContext {
    const config = this.configuration.current();
    return {
      now: this.now,
      routeFor: a => this.directory.routeFor(a),
      durations: { blanketYears: config.durations.blanketYears, emeritiYears: config.durations.emeritiYears },
      lockedRoles: lockedLabels(config)
    };
  }

  /** Who may see an application: its preparer, its unit's submitters, anyone on its route, the Office of Research, the final approver */
  relation(application: Application, viewer: Viewer): string[] {
    const relation: string[] = [];
    if (application.preparer === viewer.buPrincipal) relation.push('preparer');
    if (viewer.actions.includes('application:submit') && viewer.submitterFor.includes(application.unit)) relation.push('submitter');
    if (application.route.some(stage => stage.steps.some(step => step.assignee.kind === 'person' && fills(viewer, step.assignee)))) relation.push('reviewer');
    if (viewer.actions.includes('application:administer')) relation.push('office of research');
    if (viewer.actions.includes('application:decide') && application.status !== 'Draft') relation.push('final approver');
    // A draft is the preparer's until it reaches the submitters
    if (application.status === 'Draft' && !application.sentToSubmitters) {
      return relation.filter(r => r === 'preparer' || r === 'office of research');
    }
    return relation;
  }

  /** Every application, for the status and report services */
  all(): Application[] {
    return [...this.applications.values()];
  }

  private find(id: string, viewer: Viewer): Application {
    const application = this.applications.get(id);
    if (!application || !this.relation(application, viewer).length) {
      throw new ServiceError(`No application ${id} that you may see`, 'NOT_FOUND');
    }
    return application;
  }

  private waitingOn(application: Application): string {
    switch (application.status) {
      case 'Draft':
        if (application.precheck.dispute && !application.precheck.dispute.confirmedBy) return 'an OR staffer, to confirm the pre-check';
        return application.sentToSubmitters ? 'the unit\'s submitters' : 'its preparer';
      case 'Returned': return 'the submitters (returned for revision)';
      case 'Declined': {
        const decline = application.route.flatMap(s => s.steps).find(s => s.action === 'declined');
        return decline ? `${decline.role} (declined)` : 'a reviewer';
      }
      case 'InReview': {
        const open = application.route[openStageIndex(application)];
        return pending(open?.steps ?? []).map(s => s.assignee.kind === 'person' ? `${s.role} (${s.assignee.name})` : s.role).join(', ') || 'no one';
      }
      default: return 'no one: decided';
    }
  }

  private summary(application: Application, viewer: Viewer): ApplicationSummary {
    const allowed = allowedActions(application, viewer);
    const actionable: ApplicationAction[] = ['submit', 'endorse', 'decline', 'approve', 'confirm-dispute'];
    const { precheck } = application;
    return {
      id: application.id,
      status: application.status,
      applicantName: application.applicant.name,
      unitName: UNITS.find(u => u.code === application.unit)?.name ?? application.unit,
      category: application.category,
      approvalType: application.approvalType,
      waitingOn: this.waitingOn(application),
      waitingOnViewer: allowed.some(a => actionable.includes(a)) || (application.status === 'Returned' && allowed.includes('submit')),
      relation: this.relation(application, viewer),
      deadlineWarning: application.deadlineWarning,
      ...(application.status === 'Draft' && !!precheck.dispute && !precheck.dispute.confirmedBy && { disputePending: true }),
      createdAt: application.createdAt,
      submittedAt: application.submittedAt,
      updatedAt: application.events[application.events.length - 1]?.at ?? application.createdAt
    };
  }

  private async view(application: Application, viewer: Viewer): Promise<ApplicationView> {
    return {
      application,
      allowed: allowedActions(application, viewer),
      unit: (await this.directory.unit(application.unit))!,
      names: await this.directory.names(),
      openStage: openStageIndex(application)
    };
  }

  async list(viewer: Viewer): Promise<ApplicationSummary[]> {
    return [...this.applications.values()]
      .filter(a => this.relation(a, viewer).length > 0)
      .map(a => this.summary(a, viewer))
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }

  async get(id: string, viewer: Viewer): Promise<ApplicationView> {
    return this.view(this.find(id, viewer), viewer);
  }

  async create(input: NewApplication, viewer: Viewer): Promise<ApplicationView> {
    if (viewer.impersonating) throw new ServiceError('Viewing only while impersonating', 'FORBIDDEN');
    let applicant: Person | undefined;
    let precheck: Precheck;
    let unitCode: string;
    if (input.forMyself) {
      if (!viewer.actions.includes('application:submit')) throw new ServiceError('Only a submitter may prepare their own application', 'FORBIDDEN');
      applicant = await this.people.byPrincipal(viewer.buPrincipal);
      if (!applicant) throw new ServiceError('Your own record was not found', 'INVALID');
      precheck = await this.people.precheck(applicant.buid);
      unitCode = applicant.unit!;
    } else if (input.applicantBuid) {
      applicant = await this.people.get(input.applicantBuid);
      if (!applicant) throw new ServiceError('No such person', 'INVALID');
      if (applicant.buPrincipal === viewer.buPrincipal) throw new ServiceError('Use "Prepare for Myself" (submitters only) to apply for yourself', 'FORBIDDEN');
      precheck = await this.people.precheck(applicant.buid);
      unitCode = applicant.unit!;
    } else if (input.notFound) {
      const { name, email, unit, explanation } = input.notFound;
      if (!name?.trim() || !email?.trim() || !UNITS.some(u => u.code === unit) || !explanation?.trim()) {
        throw new ServiceError('Name, email, unit and an explanation are required', 'INVALID');
      }
      applicant = { buid: `NEW-${this.nextId}`, name: name.trim(), email: email.trim(), unit, inHuron: false };
      precheck = { class: 'not-found', category: 'future-faculty', basis: 'Not in BU\'s HR records or Huron: allowed only for faculty with a future start date',
        dispute: { explanation: explanation.trim(), by: viewer.buPrincipal } };
      unitCode = unit;
    } else {
      throw new ServiceError('Choose the applicant', 'INVALID');
    }
    if (!UNITS.some(u => u.code === unitCode)) {
      throw new ServiceError(`${applicant.name} isn't in a department or center that submits applications`, 'INVALID');
    }
    return this.view(this.newDraft(applicant, precheck, unitCode, viewer), viewer);
  }

  private newDraft(applicant: Person, precheck: Precheck, unitCode: string, viewer: Viewer, extra: Partial<Application> = {}, detail?: string): Application {
    const unit = UNITS.find(u => u.code === unitCode)!;
    const now = this.now().toISOString();
    const application: Application = {
      id: `PIR${String(this.nextId++).padStart(8, '0')}`,
      status: 'Draft',
      applicant,
      preparer: viewer.buPrincipal,
      sentToSubmitters: false,
      unit: unit.code,
      category: precheck.category,
      approvalType: blanketAllowed(precheck.category) ? undefined : 'one-time',
      formVersion: CURRENT_FORM.version,
      answers: {
        applicantName: applicant.name, applicantEmail: applicant.email, title: applicant.title ?? '',
        school: unit.school?.name ?? '', department: unit.name,
        ...(blanketAllowed(precheck.category) ? {} : { approvalType: 'one-time' })
      },
      precheck,
      route: [],
      requirements: [],
      attachments: [],
      events: [{ at: now, actor: viewer.buPrincipal, what: 'started the draft', detail: detail ?? `pre-check: ${precheck.basis}` }],
      createdAt: now,
      ...extra
    };
    this.applications.set(application.id, application);
    return application;
  }

  /**
   * A renewal: a new draft for the grant's holder, filled in from the application that granted it (the documents are
   * attached again, since the letter must be current). The earlier application and grant stay as they are.
   */
  async renewal(grant: Grant, viewer: Viewer): Promise<ApplicationView> {
    const last = this.applications.get(grant.applicationId);
    const applicant = await this.people.get(grant.buid) ?? last?.applicant;
    if (!applicant) throw new ServiceError('The person was not found', 'NOT_FOUND');
    const precheck = await this.people.precheck(applicant.buid);
    const draft = this.newDraft(applicant, precheck, last?.unit ?? applicant.unit!, viewer, {}, `renewing ${grant.applicationId}`);
    draft.renews = grant.id;
    draft.category = last?.category ?? precheck.category;
    // The answers carry over, except the applicant's current details and a one-time project's dates
    const { projectEndDate, deadline, ...carried } = last?.answers ?? {};
    draft.answers = { ...carried, ...draft.answers, approvalType: last?.approvalType ?? draft.answers.approvalType ?? '' };
    draft.approvalType = (draft.answers.approvalType || undefined) as Application['approvalType'];
    return this.view(draft, viewer);
  }

  async update(id: string, changes: ApplicationChanges, viewer: Viewer): Promise<ApplicationView> {
    const application = structuredClone(this.find(id, viewer));
    const allowed = allowedActions(application, viewer);
    if (!allowed.includes('edit')) throw new ServiceError('You can\'t edit this application now', 'FORBIDDEN');
    const now = this.now().toISOString();
    const changed: string[] = [];
    if (changes.category && changes.category !== application.category) {
      if (!CATEGORY_LABELS[changes.category]) throw new ServiceError('No such category', 'INVALID');
      application.category = changes.category;
      changed.push('category');
    }
    const answersChanged = !!changes.answers && Object.entries(changes.answers).some(([field, value]) => (application.answers[field] ?? '') !== (value ?? ''));
    if (changes.answers) {
      Object.assign(application.answers, changes.answers);
      if (!blanketAllowed(application.category) && application.answers.approvalType === 'blanket') {
        throw new ServiceError('Postdocs and lecturers can only have one-time PI status', 'INVALID');
      }
      application.approvalType = (application.answers.approvalType || undefined) as Application['approvalType'];
      application.deadline = application.answers.deadline || undefined;
      if (answersChanged) changed.push('answers');
    }
    for (const file of changes.attach ?? []) {
      if (file.kind === 'letter' && !allowed.includes('attach-letter')) {
        throw new ServiceError('The letter of recommendation is attached by the department', 'FORBIDDEN');
      }
      const version = application.attachments.filter(a => a.kind === file.kind && file.kind !== 'other').length + 1;
      application.attachments.push({ id: `A${application.attachments.length + 1}`, kind: file.kind, name: file.name, uploadedBy: viewer.buPrincipal, uploadedAt: now, version });
      changed.push(`${file.kind} attached`);
    }
    if (changes.dispute) {
      if (application.precheck.class !== 'not-eligible') throw new ServiceError('Only a "not eligible" result can be disputed', 'INVALID');
      application.precheck.dispute = { explanation: changes.dispute.trim(), by: viewer.buPrincipal };
      changed.push('pre-check disputed');
    }
    if (changed.length) {
      application.events.push({ at: now, actor: viewer.buPrincipal, what: 'edited it', detail: changed.join(', ') });
    }
    this.applications.set(id, application);
    return this.view(application, viewer);
  }

  async remove(id: string, viewer: Viewer): Promise<void> {
    const application = this.find(id, viewer);
    if (!allowedActions(application, viewer).includes('delete')) throw new ServiceError('Only a draft\'s preparer can delete it, before it\'s submitted', 'FORBIDDEN');
    this.applications.delete(id);
  }

  async act(id: string, action: ApplicationAction, input: ActionInput, viewer: Viewer): Promise<ApplicationView> {
    const application = this.find(id, viewer);
    if (action === 'submit') {
      const missing = missingFields(FORMS[application.formVersion], application.category, application.answers);
      if (!application.category) missing.unshift('Category');
      if (!application.attachments.some(a => a.kind === 'cv')) missing.push('Updated CV');
      if (!application.attachments.some(a => a.kind === 'letter')) missing.push('Letter of recommendation');
      if (missing.length) {
        throw new ServiceError(`Not ready to submit. Still needed: ${missing.join('; ')}`, 'INVALID');
      }
    }
    try {
      const changed = applyAction(application, action, viewer, input, this.context());
      this.applications.set(id, changed);
      if (action === 'approve') {
        const inHuron = changed.applicant.inHuron;
        this.grants.add(grantFrom(changed, inHuron, changed.decision!.at));
      }
      this.notify(application, changed, action, viewer, input);
      return this.view(changed, viewer);
    } catch (error) {
      if (error instanceof WorkflowError) {
        throw new ServiceError(error.message, error.code === 'NOT_ALLOWED' ? 'FORBIDDEN' : 'INVALID');
      }
      throw error;
    }
  }

  /** The emails an action sends (offline: recorded for the Office of Research workspace) */
  private notify(before: Application, after: Application, action: ApplicationAction, viewer: Viewer, input: ActionInput): void {
    const names = sampleNames();
    const name = (buPrincipal?: string) => buPrincipal ? names[buPrincipal] ?? buPrincipal : '';
    const values = { id: after.id, applicant: after.applicant.name, link: `#application/${after.id}` };
    const send = (template: string, to: (string | undefined)[], more: Record<string, string> = {}) =>
      this.notifications.send(template, to.filter((t): t is string => !!t), { ...values, ...more }, after.id);
    const openSteps = (a: Application) => a.route[openStageIndex(a)]?.steps ?? [];
    const awaiting = (steps: RouteStep[]) => steps.forEach(step => send('awaiting', [recipient(step.assignee)], { role: step.role }));
    const submitters = this.directory.submittersOf(after.unit).map(name);

    switch (action) {
      case 'submit':
        if (before.status === 'Returned') {
          const acted = after.route.flatMap(s => s.steps).filter(s => s.actedBy).map(s => s.assignee.kind === 'person' ? s.assignee.name : name(s.actedBy));
          send('resubmitted', [...acted, ...pending(openSteps(after)).map(s => recipient(s.assignee))]);
        } else {
          if (after.notifyApplicant) send('submitted', [after.applicant.email]);
          awaiting(pending(openSteps(after)));
        }
        break;
      case 'endorse':
        if (openStageIndex(after) > openStageIndex(before)) awaiting(pending(openSteps(after)));
        break;
      case 'return':
        send('returned', [name(after.preparer), ...submitters], { reason: after.returnNote ?? '' });
        break;
      case 'mark-requirement':
      case 'waive-requirement': {
        const requirement = after.requirements.find(r => r.id === input.requirementId);
        if (requirement && requirement.addedBy !== viewer.buPrincipal) {
          send('requirement-changed', [name(requirement.addedBy)], { requirement: requirement.text, status: requirement.status });
        }
        break;
      }
      case 'approve':
      case 'deny':
        send('decision', [after.applicant.email, name(after.submitter)], {
          status: after.status === 'Approved' ? 'approved' : 'denied',
          reason: after.decision?.reason ? ` Reason: ${after.decision.reason}` : ''
        });
        break;
      case 'change-route': {
        // Those the change puts in the open stage, new or reassigned, are told it's waiting on them
        const was = new Map(before.route.flatMap(s => s.steps).map(s => [s.id, s]));
        awaiting(pending(openSteps(after)).filter(s => {
          const old = was.get(s.id);
          return !old || JSON.stringify(old.assignee) !== JSON.stringify(s.assignee) || openStageIndex(before) !== openStageIndex(after);
        }));
        break;
      }
    }
  }
}
