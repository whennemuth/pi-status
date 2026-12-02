/**
 * The offline configuration, organization tree and notifications, in memory. The configuration starts from the
 * defaults and the sample directory, plates and pairings; changes last until the server restarts. Emails are recorded,
 * never sent, so the Office of Research workspace can show what would have gone out.
 */
import { CATEGORY_LABELS } from '../../domain/Application';
import {
  CONFIGURATION_KINDS, Configuration, ConfigurationError, ConfigurationKind, SELF_ASSIGNMENT_REFUSED, ancestry, validateConfiguration
} from '../../domain/Configuration';
import { DEFAULT_CONDITIONS, DEFAULT_DURATIONS, DEFAULT_ELIGIBILITY, DEFAULT_EMAILS } from '../../domain/DefaultConfiguration';
import { APP_ACTOR, Viewer } from '../../domain/Workflow';
import {
  ConfigurationService, ConfigurationView, Notification, NotificationService, OrganizationService, ServiceError
} from '../ServiceTypes';
import { ORGANIZATIONS, PEOPLE, SAMPLE_DIRECTORY, SAMPLE_PAIRINGS, SAMPLE_PLATES } from './SampleData';

/** Display names by buPrincipal, and the app itself (the actor of what it does on its own, like skipping a step) */
export const sampleNames = (): Record<string, string> => ({
  ...Object.fromEntries(PEOPLE.filter(p => p.buPrincipal).map(p => [p.buPrincipal!, p.name])),
  [APP_ACTOR]: 'The app'
});

/** Fill a template's {{placeholders}}; an unknown one is left empty */
const fill = (template: string, values: Record<string, string>) => template.replace(/\{\{(\w+)\}\}/g, (_, key) => values[key] ?? '');

export class OfflineNotifications implements NotificationService {
  private readonly sent: Notification[] = [];

  constructor(private readonly templates: () => Configuration['emails'], private readonly now: () => Date = () => new Date()) {}

  /** Record an email from its template: offline, nothing is sent */
  send(template: string, to: string[], values: Record<string, string>, applicationId?: string): void {
    const found = this.templates().find(t => t.id === template);
    const recipients = [...new Set(to.filter(Boolean))];
    if (!found || !recipients.length) return;
    this.sent.push({
      id: `N${this.sent.length + 1}`, at: this.now().toISOString(), template, label: found.label, to: recipients,
      subject: fill(found.subject, values), body: fill(found.body, values), ...(applicationId && { applicationId })
    });
  }

  async list(): Promise<Notification[]> {
    return [...this.sent].reverse();
  }
}

export class OfflineConfiguration implements ConfigurationService {
  private readonly config: Configuration;
  private readonly versions = {} as Record<ConfigurationKind, { version: number; updatedBy?: string; updatedAt?: string }>;
  readonly notifications: OfflineNotifications;

  constructor(private readonly now: () => Date = () => new Date()) {
    this.config = structuredClone({
      plates: SAMPLE_PLATES,
      pairings: SAMPLE_PAIRINGS,
      directory: SAMPLE_DIRECTORY,
      conditions: DEFAULT_CONDITIONS,
      durations: DEFAULT_DURATIONS,
      eligibility: DEFAULT_ELIGIBILITY,
      emails: DEFAULT_EMAILS
    });
    CONFIGURATION_KINDS.forEach(kind => this.versions[kind] = { version: 1 });
    this.notifications = new OfflineNotifications(() => this.config.emails, now);
  }

  current(): Configuration {
    return this.config;
  }

  async get(): Promise<ConfigurationView> {
    const kinds = Object.fromEntries(CONFIGURATION_KINDS.map(kind => [kind, { value: this.config[kind], ...this.versions[kind] }]));
    return { ...kinds, organizations: ORGANIZATIONS, categories: CATEGORY_LABELS, names: sampleNames() } as ConfigurationView;
  }

  async save<K extends ConfigurationKind>(kind: K, value: Configuration[K], viewer: Viewer): Promise<ConfigurationView> {
    if (viewer.impersonating) throw new ServiceError('Viewing only while impersonating', 'FORBIDDEN');
    if (!viewer.actions.includes('configuration:edit')) throw new ServiceError('Your roles don\'t include configuring the app', 'FORBIDDEN');
    if (!CONFIGURATION_KINDS.includes(kind)) throw new ServiceError(`No configuration kind ${kind}`, 'NOT_FOUND');
    let checked: Configuration[K];
    try {
      checked = validateConfiguration(kind, value, this.config, ORGANIZATIONS, viewer.buPrincipal);
    } catch (error) {
      if (error instanceof ConfigurationError) throw new ServiceError(error.message, 'INVALID');
      throw error;
    }
    if (kind === 'directory') this.tellAdminOfAssignments(checked as Configuration['directory'], viewer);
    this.config[kind] = checked;
    const { version } = this.versions[kind];
    this.versions[kind] = { version: version + 1, updatedBy: viewer.buPrincipal, updatedAt: this.now().toISOString() };
    return this.get();
  }

  /** Admin is told of every final approver or VPR assignment */
  private tellAdminOfAssignments(directory: Configuration['directory'], viewer: Viewer) {
    const names = sampleNames();
    const before = new Set(this.config.directory.entries.map(e => `${e.role}|${e.org}|${e.buPrincipal}`));
    const admins = PEOPLE.filter(p => p.roles.includes('Admin')).map(p => p.name);
    for (const entry of directory.entries.filter(e => SELF_ASSIGNMENT_REFUSED.includes(e.role) && !before.has(`${e.role}|${e.org}|${e.buPrincipal}`))) {
      const role = this.config.plates.buffet.find(r => r.id === entry.role)?.label ?? entry.role;
      this.notifications.send('role-assigned', admins, { person: names[entry.buPrincipal] ?? entry.buPrincipal, role, editor: names[viewer.buPrincipal] ?? viewer.buPrincipal });
    }
  }
}

export class OfflineOrganizations implements OrganizationService {
  async search(query: string): Promise<typeof ORGANIZATIONS> {
    const q = query.trim().toLowerCase();
    return ORGANIZATIONS.filter(o => !q || o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q));
  }

  async ancestors(code: string): Promise<typeof ORGANIZATIONS> {
    const chain = ancestry(code, ORGANIZATIONS);
    if (!chain.length) throw new ServiceError(`No organization ${code}`, 'NOT_FOUND');
    return chain;
  }
}
