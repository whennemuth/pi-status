/**
 * The offline services: the application, people and directory services over the sample data, in memory. A local run
 * starts with the sample applications; changes last until the server restarts.
 */
import { Application, CATEGORY_LABELS, Person, Precheck, Stage } from '../../domain/Application';
import { CURRENT_FORM, FORMS, blanketAllowed, missingFields } from '../../domain/FormDefinition';
import { ActionInput, ApplicationAction, Viewer, WorkflowContext, WorkflowError, allowedActions, applyAction, fills, openStageIndex } from '../../domain/Workflow';
import {
  ApplicationChanges, ApplicationService, ApplicationSummary, ApplicationView, DirectoryService, NewApplication,
  PeopleService, PersonMatch, ServiceError, Unit
} from '../ServiceTypes';
import { DIRECTORY, PEOPLE, UNITS, personByPrincipal, sampleApplications, sampleDecided } from './SampleData';

export class OfflineDirectory implements DirectoryService {
  async units(): Promise<Unit[]> {
    return UNITS;
  }

  async unit(code: string): Promise<Unit | undefined> {
    return UNITS.find(unit => unit.code === code);
  }

  async submitterUnits(buPrincipal: string): Promise<string[]> {
    return Object.entries(DIRECTORY.submitters).filter(([, people]) => people.includes(buPrincipal)).map(([unit]) => unit);
  }

  async delegateFor(buPrincipal: string): Promise<string[]> {
    const principal = DIRECTORY.delegates[buPrincipal];
    return principal ? [principal] : [];
  }

  /** The default plate: Chair, Dean and OR staffer review together, then the final approver */
  routeFor(application: Application): Stage[] {
    const unit = UNITS.find(u => u.code === application.unit)!;
    const person = (role: string, buPrincipal: string) =>
      ({ id: `${role}`, role, kind: 'review' as const, assignee: { kind: 'person' as const, buPrincipal, name: personByPrincipal(buPrincipal)?.name ?? buPrincipal } });
    return [
      {
        steps: [
          { ...person('Chair', DIRECTORY.chairs[unit.code]), id: 'S1' },
          { ...person('Dean', DIRECTORY.deans[unit.school!.code]), id: 'S2' },
          { id: 'S3', role: 'OR staffer review', kind: 'or-review', assignee: { kind: 'role', role: 'ORStaffer', name: 'Office of Research' } }
        ]
      },
      { steps: [{ id: 'S4', role: 'Final approver', kind: 'decision', assignee: { kind: 'role', role: 'FinalApprover', name: 'Vice President and Associate Provost for Research' } }] }
    ];
  }

  async names(): Promise<Record<string, string>> {
    return Object.fromEntries(PEOPLE.filter(p => p.buPrincipal).map(p => [p.buPrincipal!, p.name]));
  }
}

export class OfflinePeople implements PeopleService {
  async search(query: string): Promise<PersonMatch[]> {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return PEOPLE
      .filter(p => p.name.toLowerCase().includes(q) || p.buid.toLowerCase().includes(q) || p.buPrincipal?.includes(q))
      .slice(0, 10)
      .map(({ roles, precheck, about, ...person }) => ({ ...person, unitName: UNITS.find(u => u.code === person.unit)?.name }));
  }

  async get(buid: string): Promise<Person | undefined> {
    const found = PEOPLE.find(p => p.buid === buid);
    if (!found) return undefined;
    const { roles, precheck, about, ...person } = found;
    return person;
  }

  async byPrincipal(buPrincipal: string): Promise<Person | undefined> {
    const found = personByPrincipal(buPrincipal);
    return found ? this.get(found.buid) : undefined;
  }

  async precheck(buid: string): Promise<Precheck> {
    const found = PEOPLE.find(p => p.buid === buid);
    return found?.precheck ?? { class: 'automatic', basis: `${found?.title ?? 'Their appointment'}: no approval is needed` };
  }
}

export class OfflineApplications implements ApplicationService {
  private readonly applications = new Map<string, Application>();
  private nextId = 106;

  constructor(private readonly directory: OfflineDirectory, private readonly people: OfflinePeople, private readonly now: () => Date = () => new Date()) {
    const routeFor = (a: Application) => directory.routeFor(a);
    [...sampleDecided(routeFor), ...sampleApplications(routeFor)].forEach(a => this.applications.set(a.id, a));
  }

  private context(): WorkflowContext {
    return { now: this.now, routeFor: a => this.directory.routeFor(a), durations: { blanketYears: 5, emeritiYears: 1 } };
  }

  /** Who may see an application: its preparer, its unit's submitters, anyone on its route, the Office of Research, the final approver */
  private relation(application: Application, viewer: Viewer): string[] {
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

  private find(id: string, viewer: Viewer): Application {
    const application = this.applications.get(id);
    if (!application || !this.relation(application, viewer).length) {
      throw new ServiceError(`No application ${id} that you may see`, 'NOT_FOUND');
    }
    return application;
  }

  private waitingOn(application: Application): string {
    switch (application.status) {
      case 'Draft': return application.sentToSubmitters ? 'the unit\'s submitters' : 'its preparer';
      case 'Returned': return 'the submitters (returned for revision)';
      case 'Declined': {
        const decline = application.route.flatMap(s => s.steps).find(s => s.action === 'declined');
        return decline ? `${decline.role} (declined)` : 'a reviewer';
      }
      case 'InReview': {
        const open = application.route[openStageIndex(application)];
        const pending = open?.steps.filter(s => !s.action && !s.skipped) ?? [];
        return pending.map(s => s.assignee.kind === 'person' ? `${s.role} (${s.assignee.name})` : s.role).join(', ') || 'no one';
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
      events: [{ at: now, actor: viewer.buPrincipal, what: 'started the draft', detail: `pre-check: ${precheck.basis}` }],
      createdAt: now
    };
    this.applications.set(application.id, application);
    return this.view(application, viewer);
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
      return this.view(changed, viewer);
    } catch (error) {
      if (error instanceof WorkflowError) {
        throw new ServiceError(error.message, error.code === 'NOT_ALLOWED' ? 'FORBIDDEN' : 'INVALID');
      }
      throw error;
    }
  }
}
