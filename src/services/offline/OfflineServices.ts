/**
 * The offline services: the application, people, directory and grant services over the sample data, in memory. A
 * local run starts with the sample applications and PI status; changes last until the server restarts.
 */
import { Application, Assignee, Person, Precheck, RouteStep, Stage } from '../../domain/Application';
import { choosePlate, classify, fillPlate, lockedLabels } from '../../domain/Configuration';
import { NewApplicationFor, checkNewApplication, newDraft, notFoundPrecheck, renewalDraft } from '../../domain/Drafts';
import { FORMS, answersOfConcern } from '../../domain/FormDefinition';
import { Grant } from '../../domain/Grant';
import { ProposedRoute, routeFromPlate } from '../../domain/Routes';
import { pendingSteps } from '../../domain/Stages';
import { asSeenBy, isApplicant } from '../../domain/Access';
import {
  ActionInput, ApplicationAction, ApplicationChanges, Viewer, WorkflowContext, WorkflowError, allowedActions, applyAction,
  applyChanges, disputePending, openStageIndex, relations
} from '../../domain/Workflow';
import {
  ApplicationService, ApplicationSummary, ApplicationView, DirectoryService, NewApplication, PeopleService, PersonMatch,
  ServiceError, Unit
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

  async chairUnits(buPrincipal: string): Promise<string[]> {
    const actsFor = [buPrincipal, ...await this.delegateFor(buPrincipal)];
    return this.directory.entries.filter(e => e.role === 'chair' && actsFor.includes(e.buPrincipal)).map(e => e.org);
  }

  /** A plate's route filled for an application, as submission would fill it (for swapping it in during a route change) */
  routeForPlate(application: Application, plateId: string): Stage[] | undefined {
    const config = this.configuration.current();
    const plate = config.plates.plates.find(p => p.id === plateId);
    if (!plate) return undefined;
    const names = sampleNames();
    return fillPlate(plate, config, application.unit, ORGANIZATIONS, buPrincipal => names[buPrincipal] ?? buPrincipal, application.applicant?.buPrincipal);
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
    return fillPlate(plate, config, application.unit, ORGANIZATIONS, buPrincipal => names[buPrincipal] ?? buPrincipal, application.applicant?.buPrincipal);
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


export class OfflineApplications implements ApplicationService {
  private readonly applications = new Map<string, Application>();
  readonly grants: OfflineGrants;
  private nextId = 108;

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
      lockedRoles: lockedLabels(config),
      conditions: config.conditions
    };
  }

  /** How the viewer relates to an application, which is also whether they may see it (the rules are in the domain) */
  relation(application: Application, viewer: Viewer): string[] {
    return relations(application, viewer);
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
        if (disputePending(application)) return 'an OR staffer, to confirm the pre-check';
        return application.sentToSubmitters ? 'the unit\'s submitters' : 'its preparer';
      case 'Returned': return 'the submitters (returned for revision)';
      case 'Declined': {
        const decline = application.route.flatMap(s => s.steps).find(s => s.action === 'declined');
        return decline ? `${decline.role} (declined)` : 'a reviewer';
      }
      case 'InReview': {
        const open = application.route[openStageIndex(application)];
        return pendingSteps(open?.steps ?? []).map(s => s.assignee.kind === 'person' ? `${s.role} (${s.assignee.name})` : s.role).join(', ') || 'no one';
      }
      default: return 'no one: decided';
    }
  }

  private summary(application: Application, viewer: Viewer): ApplicationSummary {
    const allowed = allowedActions(application, viewer);
    const actionable: ApplicationAction[] = ['submit', 'endorse', 'decline', 'approve', 'confirm-dispute'];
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
      ...(application.status === 'Draft' && disputePending(application) && { disputePending: true }),
      createdAt: application.createdAt,
      submittedAt: application.submittedAt,
      updatedAt: application.events[application.events.length - 1]?.at ?? application.createdAt
    };
  }

  private async view(application: Application, viewer: Viewer): Promise<ApplicationView> {
    return {
      application: asSeenBy(application, viewer),
      allowed: allowedActions(application, viewer),
      unit: (await this.directory.unit(application.unit))!,
      names: await this.directory.names(),
      openStage: openStageIndex(application),
      concerns: answersOfConcern(FORMS[application.formVersion], application.category, application.answers),
      viewerIsApplicant: isApplicant(viewer, application)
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

  /** A domain refusal as the service's error */
  private refused(error: unknown): never {
    if (error instanceof WorkflowError) throw new ServiceError(error.message, error.code === 'NOT_ALLOWED' ? 'FORBIDDEN' : 'INVALID');
    throw error;
  }

  async create(input: NewApplication, viewer: Viewer): Promise<ApplicationView> {
    let start: NewApplicationFor;
    if (input.forMyself) {
      const applicant = await this.people.byPrincipal(viewer.buPrincipal);
      if (!applicant) throw new ServiceError('Your own record was not found', 'INVALID');
      start = { kind: 'myself', applicant };
    } else if (input.applicantBuid) {
      const applicant = await this.people.get(input.applicantBuid);
      if (!applicant) throw new ServiceError('No such person', 'INVALID');
      start = { kind: 'found', applicant };
    } else if (input.notFound) {
      start = { kind: 'not-found', ...input.notFound };
    } else {
      throw new ServiceError('Choose the applicant', 'INVALID');
    }
    try {
      checkNewApplication(start, viewer);
    } catch (error) {
      this.refused(error);
    }
    let applicant: Person;
    let precheck: Precheck;
    if (start.kind === 'not-found') {
      applicant = { buid: `NEW-${this.nextId}`, name: start.name.trim(), email: start.email.trim(), unit: start.unit, inHuron: false };
      precheck = notFoundPrecheck(start.explanation, viewer.buPrincipal);
    } else {
      applicant = start.applicant;
      precheck = await this.people.precheck(applicant.buid);
    }
    return this.view(this.store(this.draftFor(applicant, precheck, viewer)), viewer);
  }

  private draftFor(applicant: Person, precheck: Precheck, viewer: Viewer): Application {
    const unit = UNITS.find(u => u.code === applicant.unit);
    if (!unit) throw new ServiceError(`${applicant.name} isn't in a department or center that submits applications`, 'INVALID');
    return newDraft({
      id: `PIR${String(this.nextId++).padStart(8, '0')}`, applicant, precheck, unit, preparer: viewer.buPrincipal, now: this.now().toISOString()
    });
  }

  private store(application: Application): Application {
    this.applications.set(application.id, application);
    return application;
  }

  /**
   * A renewal: a new draft for the grant's holder, filled in from the application that granted it. The earlier
   * application and grant stay as they are.
   */
  async renewal(grant: Grant, viewer: Viewer): Promise<ApplicationView> {
    const last = this.applications.get(grant.applicationId);
    const applicant = await this.people.get(grant.buid) ?? last?.applicant;
    if (!applicant) throw new ServiceError('The person was not found', 'NOT_FOUND');
    const draft = this.draftFor({ ...applicant, unit: last?.unit ?? applicant.unit }, await this.people.precheck(applicant.buid), viewer);
    return this.view(this.store(renewalDraft(draft, last, grant.id)), viewer);
  }

  async update(id: string, changes: ApplicationChanges, viewer: Viewer): Promise<ApplicationView> {
    try {
      return this.view(this.store(applyChanges(this.find(id, viewer), changes, viewer, this.now())), viewer);
    } catch (error) {
      return this.refused(error);
    }
  }

  async remove(id: string, viewer: Viewer): Promise<void> {
    const application = this.find(id, viewer);
    if (!allowedActions(application, viewer).includes('delete')) throw new ServiceError('Only a draft\'s preparer can delete it, before it\'s submitted', 'FORBIDDEN');
    this.applications.delete(id);
  }

  async act(id: string, action: ApplicationAction, input: ActionInput, viewer: Viewer): Promise<ApplicationView> {
    const application = this.find(id, viewer);
    try {
      const changed = this.store(applyAction(application, action, viewer, input, this.context()));
      if (action === 'approve') {
        this.grants.add(grantFrom(changed, changed.applicant.inHuron, changed.decision!.at));
      }
      this.notify(application, changed, action, viewer, input);
      return this.view(changed, viewer);
    } catch (error) {
      return this.refused(error);
    }
  }

  async routeFromPlate(id: string, plate: string, viewer: Viewer): Promise<ProposedRoute> {
    const application = this.find(id, viewer);
    if (!allowedActions(application, viewer).includes('change-route')) throw new ServiceError('You can\'t change this route now', 'FORBIDDEN');
    const route = this.directory.routeForPlate(application, plate);
    if (!route) throw new ServiceError(`No plate ${plate}`, 'NOT_FOUND');
    return routeFromPlate(application, route);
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
          send('resubmitted', [...acted, ...pendingSteps(openSteps(after)).map(s => recipient(s.assignee))]);
        } else {
          if (after.notifyApplicant) send('submitted', [after.applicant.email]);
          awaiting(pendingSteps(openSteps(after)));
        }
        break;
      case 'endorse':
        if (openStageIndex(after) > openStageIndex(before)) awaiting(pendingSteps(openSteps(after)));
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
        // Those the change puts in the open stage, new or reassigned, are told it's waiting on them; those it takes off
        // (a step removed, or reassigned to someone else) are told it no longer needs them
        const was = new Map(before.route.flatMap(s => s.steps).map(s => [s.id, s]));
        const now = new Map(after.route.flatMap(s => s.steps).map(s => [s.id, s]));
        for (const old of pendingSteps(before.route.flatMap(s => s.steps))) {
          const kept = now.get(old.id);
          if (!kept || JSON.stringify(kept.assignee) !== JSON.stringify(old.assignee)) send('removed-from-route', [recipient(old.assignee)], { role: old.role });
        }
        awaiting(pendingSteps(openSteps(after)).filter(s => {
          const old = was.get(s.id);
          return !old || JSON.stringify(old.assignee) !== JSON.stringify(s.assignee) || openStageIndex(before) !== openStageIndex(after);
        }));
        break;
      }
    }
  }
}
