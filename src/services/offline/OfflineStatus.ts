/**
 * The offline PI status and report services, over the offline applications and grants.
 */
import { Application, Person } from '../../domain/Application';
import { Grant, currentGrant, daysBetween, huronRecord, reminderBucket, shownState } from '../../domain/Grant';
import { Viewer, openStageIndex } from '../../domain/Workflow';
import {
  ApplicationView, GrantRow, PersonMatch, PersonStatus, ReportData, ReportService, ServiceError, StatusAction, StatusService
} from '../ServiceTypes';
import { OfflineConfiguration } from './OfflineConfiguration';
import { OfflineApplications, OfflineDirectory, OfflinePeople } from './OfflineServices';
import { ORGANIZATIONS, PEOPLE } from './SampleData';

const can = (viewer: Viewer, action: string) => viewer.actions.includes(action as any);

/** The person's unit and the school above it, by name */
const placeOf = (unit?: string): { unitName: string; schoolName?: string } => {
  const org = ORGANIZATIONS.find(o => o.code === unit);
  const parent = ORGANIZATIONS.find(o => o.code === org?.parent && o.kind === 'school');
  return { unitName: org?.name ?? unit ?? 'Unknown', ...(parent && { schoolName: parent.name }) };
};

const formatDate = (iso?: string) => {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${m}/${d}/${y}`;
};

const decidedAt = (a: Application) => a.decision?.at ?? a.events.find(e => e.what.startsWith('withdrew'))?.at;

export class OfflineStatus implements StatusService {
  constructor(
    private readonly applications: OfflineApplications,
    private readonly people: OfflinePeople,
    private readonly directory: OfflineDirectory,
    private readonly configuration: OfflineConfiguration,
    private readonly now: () => Date = () => new Date()
  ) {}

  private today(): string {
    return this.now().toISOString().slice(0, 10);
  }

  private approachingDays(): number {
    return Math.max(...this.configuration.current().durations.reminderDays, 0);
  }

  row(grant: Grant): GrantRow {
    const person = PEOPLE.find(p => p.buid === grant.buid);
    const today = this.today();
    return {
      ...grant,
      shown: shownState(grant, today, this.approachingDays()),
      ...(grant.expirationDate && { daysLeft: daysBetween(today, grant.expirationDate) }),
      name: person?.name ?? grant.buid,
      ...placeOf(person?.unit)
    };
  }

  /**
   * Whether the viewer may look the person up: status viewers, the final approver and the Office of Research may look
   * anyone up; a submitter, the people of the units they submit for (renewal is the department's application)
   */
  private maySee(person: Person, viewer: Viewer): boolean {
    if (can(viewer, 'status:read') || can(viewer, 'application:administer')) return true;
    return can(viewer, 'application:submit') && !!person.unit && viewer.submitterFor.includes(person.unit);
  }

  private async find(buid: string, viewer: Viewer): Promise<Person> {
    const person = await this.people.get(buid);
    if (!person || !this.maySee(person, viewer)) throw new ServiceError(`No one with BUID ${buid} whose status you may see`, 'NOT_FOUND');
    return person;
  }

  /** The status in a phrase: "Approved", expiring on a date, or what the pre-check makes of them */
  private headline(current: GrantRow | undefined, automatic: boolean, basis: string): PersonStatus['headline'] {
    if (current) {
      const expires = current.expirationDate ? `Expires ${formatDate(current.expirationDate)}` : 'No expiration';
      switch (current.shown) {
        case 'Active': return { label: 'Approved', tone: 'success', detail: expires };
        case 'Approaching': return { label: 'Approved', tone: 'warning', detail: `${expires} (in ${current.daysLeft} days)` };
        case 'Expired': return { label: 'Expired', tone: 'danger', detail: `Expired ${formatDate(current.expirationDate)}` };
        case 'Revoked': return { label: 'Revoked', tone: 'danger', detail: `Revoked ${formatDate(current.revoked?.at)}` };
        case 'Renewed': return { label: 'Renewed', tone: 'success' };
      }
    }
    return automatic ? { label: 'Automatic', tone: 'success', detail: basis } : { label: 'None', detail: 'No PI status has been approved' };
  }

  async search(query: string, viewer: Viewer): Promise<(PersonMatch & { status: string })[]> {
    const matches = await this.people.search(query);
    const visible = [];
    for (const match of matches) {
      if (!this.maySee(match, viewer)) continue;
      const current = currentGrant(this.applications.grants.forPerson(match.buid));
      const precheck = await this.people.precheck(match.buid);
      const { label, detail } = this.headline(current && this.row(current), precheck.class === 'automatic', '');
      visible.push({ ...match, status: [label, detail].filter(Boolean).join(': ') });
    }
    return visible;
  }

  async person(buid: string, viewer: Viewer): Promise<PersonStatus> {
    const person = await this.find(buid, viewer);
    const precheck = await this.people.precheck(buid);
    const grants = this.applications.grants.forPerson(buid).map(g => this.row(g))
      .sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate));
    const current = grants[0];
    const applications = this.applications.all()
      .filter(a => a.applicant.buid === buid)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(a => ({
        id: a.id, status: a.status, approvalType: a.approvalType, createdAt: a.createdAt, submittedAt: a.submittedAt,
        decidedAt: decidedAt(a), ...(a.renews && { renews: a.renews }),
        canOpen: this.applications.relation(a, viewer).length > 0
      }));
    return {
      person,
      ...placeOf(person.unit),
      precheck,
      headline: this.headline(current, precheck.class === 'automatic', precheck.basis),
      current,
      grants,
      applications,
      ...(current && { huron: huronRecord(current, this.today()) }),
      allowed: this.allowed(person, current, viewer)
    };
  }

  private allowed(person: Person, current: GrantRow | undefined, viewer: Viewer): StatusAction[] {
    if (viewer.impersonating || !current) return [];
    const allowed: StatusAction[] = [];
    const or = can(viewer, 'application:administer');
    const submitter = can(viewer, 'application:submit') && !!person.unit && viewer.submitterFor.includes(person.unit);
    const renewing = this.applications.all().some(a => a.renews === current.id && !['Denied', 'Withdrawn'].includes(a.status));
    if ((or || submitter) && (current.shown === 'Approaching' || current.shown === 'Expired') && !renewing) allowed.push('renew');
    if (or && (current.shown === 'Active' || current.shown === 'Approaching')) allowed.push('revoke');
    if (or) allowed.push('resync');
    return allowed;
  }

  private async currentFor(buid: string, viewer: Viewer, action: StatusAction): Promise<{ person: Person; grant: Grant }> {
    const person = await this.find(buid, viewer);
    const grant = currentGrant(this.applications.grants.forPerson(buid));
    if (!grant || !this.allowed(person, this.row(grant), viewer).includes(action)) {
      throw new ServiceError(`You can't ${action} this person's PI status now`, 'FORBIDDEN');
    }
    return { person, grant };
  }

  async revoke(buid: string, reason: string, viewer: Viewer): Promise<PersonStatus> {
    if (!reason?.trim()) throw new ServiceError('A reason for revoking is required', 'INVALID');
    const { grant } = await this.currentFor(buid, viewer, 'revoke');
    grant.state = 'Revoked';
    grant.revoked = { by: viewer.buPrincipal, at: this.now().toISOString(), reason: reason.trim() };
    this.writeToHuron(grant);
    return this.person(buid, viewer);
  }

  async resync(buid: string, viewer: Viewer): Promise<PersonStatus> {
    const { grant } = await this.currentFor(buid, viewer, 'resync');
    this.writeToHuron(grant);
    return this.person(buid, viewer);
  }

  /** Offline stand-in for the Huron write: it succeeds when the person is in Huron, and waits otherwise */
  private writeToHuron(grant: Grant): void {
    const person = PEOPLE.find(p => p.buid === grant.buid);
    const now = this.now().toISOString();
    grant.huron = person?.inHuron
      ? { state: 'written', lastWrite: now }
      : { state: 'waiting', firstFailure: grant.huron.firstFailure ?? now, message: 'The person isn\'t in Huron yet; the daily job tries again' };
  }

  async renew(buid: string, viewer: Viewer): Promise<ApplicationView> {
    const { grant } = await this.currentFor(buid, viewer, 'renew');
    return this.applications.renewal(grant, viewer);
  }

  async huronWaiting(viewer: Viewer): Promise<GrantRow[]> {
    if (!can(viewer, 'application:administer')) throw new ServiceError('Only the Office of Research sees this', 'FORBIDDEN');
    return this.applications.grants.all().filter(g => g.huron.state === 'waiting').map(g => this.row(g));
  }
}

export class OfflineReports implements ReportService {
  constructor(
    private readonly applications: OfflineApplications,
    private readonly status: OfflineStatus,
    private readonly configuration: OfflineConfiguration,
    private readonly now: () => Date = () => new Date()
  ) {}

  async report(viewer: Viewer): Promise<ReportData> {
    if (!can(viewer, 'reports:read')) throw new ServiceError('Your roles don\'t include the reports', 'FORBIDDEN');
    const today = this.now().toISOString().slice(0, 10);
    const { reminderDays } = this.configuration.current().durations;
    // Each person's latest grant is their PI status; earlier ones are history
    const latest = new Map<string, Grant>();
    for (const grant of this.applications.grants.all()) {
      const held = latest.get(grant.buid);
      if (!held || grant.effectiveDate > held.effectiveDate) latest.set(grant.buid, grant);
    }
    const rows = [...latest.values()].map(g => this.status.row(g)).sort((a, b) => (a.expirationDate ?? '9').localeCompare(b.expirationDate ?? '9'));
    const active = rows.filter(r => r.shown === 'Active' || r.shown === 'Approaching');
    const approaching = rows.filter(r => r.shown === 'Approaching')
      .map(r => ({ ...r, bucket: reminderBucket(r.daysLeft ?? -1, reminderDays) ?? Math.max(...reminderDays) }));

    const all = this.applications.all();
    const pendingApps = all.filter(a => ['InReview', 'Declined', 'Returned'].includes(a.status));
    const stageOf = (a: Application): string => {
      if (a.status === 'Returned') return 'Returned for revision';
      if (a.status === 'Declined') return 'Declined: held until the reviewer retracts';
      const index = openStageIndex(a);
      const stage = a.route[index];
      const waiting = stage?.steps.filter(s => !s.action && !s.skipped).map(s => s.role) ?? [];
      return index === a.route.length - 1 ? 'Final approver' : `Stage ${index + 1}: ${waiting.join(', ')}`;
    };
    const unitName = (code: string) => ORGANIZATIONS.find(o => o.code === code)?.name ?? code;
    const groups = new Map<string, ReportData['pendingByStage'][number]['applications']>();
    for (const a of pendingApps) {
      const list = groups.get(stageOf(a)) ?? [];
      list.push({ id: a.id, applicant: a.applicant.name, unitName: unitName(a.unit), submittedAt: a.submittedAt, ...(a.submittedAt && { days: daysBetween(a.submittedAt, today) }) });
      groups.set(stageOf(a), list);
    }

    const yearAgo = new Date(Date.parse(`${today}T00:00:00Z`) - 365 * 86_400_000).toISOString();
    const units = ORGANIZATIONS.filter(o => o.kind === 'department' || o.kind === 'center');
    const byUnit = units.map(u => {
      const mine = rows.filter(r => r.unitName === u.name);
      const decidedRecently = all.filter(a => a.unit === u.code && a.decision && a.decision.at >= yearAgo);
      return {
        school: ORGANIZATIONS.find(o => o.code === u.parent && o.kind === 'school')?.name ?? 'University-wide',
        unit: u.name,
        active: mine.filter(r => r.shown === 'Active' || r.shown === 'Approaching').length,
        approaching: mine.filter(r => r.shown === 'Approaching').length,
        pending: pendingApps.filter(a => a.unit === u.code).length,
        approved: decidedRecently.filter(a => a.decision!.outcome === 'Approved').length,
        denied: decidedRecently.filter(a => a.decision!.outcome === 'Denied').length
      };
    });

    const decided = all.filter(a => a.decision && a.submittedAt)
      .map(a => ({ id: a.id, applicant: a.applicant.name, outcome: a.decision!.outcome, submittedAt: a.submittedAt!, decidedAt: a.decision!.at, days: daysBetween(a.submittedAt!, a.decision!.at) }))
      .sort((a, b) => b.decidedAt.localeCompare(a.decidedAt));
    const days = decided.map(d => d.days).sort((a, b) => a - b);
    const median = days.length ? (days.length % 2 ? days[(days.length - 1) / 2] : (days[days.length / 2 - 1] + days[days.length / 2]) / 2) : undefined;

    return {
      today,
      reminderDays,
      active,
      approaching,
      expired: rows.filter(r => r.shown === 'Expired'),
      revoked: rows.filter(r => r.shown === 'Revoked'),
      pendingByStage: [...groups.entries()].map(([stage, applications]) => ({ stage, applications })).sort((a, b) => a.stage.localeCompare(b.stage)),
      byUnit,
      timeToDecision: {
        decided: decided.length,
        ...(median !== undefined && { medianDays: median, averageDays: Math.round(days.reduce((s, d) => s + d, 0) / days.length) }),
        rows: decided
      }
    };
  }
}
