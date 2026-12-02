/**
 * What the Office of Research configures: plates (routes) and the buffet of roles they're built from, pairings, the
 * approver directory, the condition picklist, durations, eligibility rules and email templates. Each kind is saved as
 * a whole, versioned. A first cut, written for the mockups.
 */
import { ApprovalType, Assignee, Category, Precheck, RouteStep, Stage } from './Application';

// --- Plates ----------------------------------------------------------------------------------------------------------

/**
 * A role a plate can include. Who fills it:
 * - `directory`: a person from the approver directory, the nearest one walking up from the applicant's unit;
 * - `office`: any OR staffer (the OR staffer review step);
 * - `final`: the final approver, always alone in the last stage.
 */
export type PlateRole = {
  id: string;
  label: string;
  fill: 'directory' | 'office' | 'final';
  /** Every plate includes it: the policy or the form requires its signature */
  locked?: boolean;
};

export const FINAL_ROLE = 'final';

export const DEFAULT_BUFFET: PlateRole[] = [
  { id: 'chair', label: 'Chair or Center Director', fill: 'directory', locked: true },
  { id: 'dean', label: 'Dean', fill: 'directory', locked: true },
  { id: 'or-review', label: 'OR staffer review', fill: 'office' },
  { id: 'provost', label: 'Provost', fill: 'directory' },
  { id: 'vpr', label: 'Vice President for Research', fill: 'directory' },
  { id: FINAL_ROLE, label: 'Final approver', fill: 'final', locked: true }
];

/** A route as configured: stages of role ids, in order. The final approver's stage is always added last */
export type Plate = { id: string; name: string; stages: string[][] };

export type PlatesConfig = { buffet: PlateRole[]; plates: Plate[]; defaultPlate: string };

// --- Pairings --------------------------------------------------------------------------------------------------------

/** The few fixed facts a pairing can match on */
export type PairingFacts = { category?: Category; approvalType?: ApprovalType; unitType?: 'department' | 'center'; campus?: string };

/** A plate for applications matching every fact given; the first matching pairing wins */
export type Pairing = { id: string; when: PairingFacts; plate: string };

// --- Approver directory ----------------------------------------------------------------------------------------------

/** An organization in the tree the directory is keyed on (stubbed: the real one comes from Huron) */
export type Organization = { code: string; name: string; kind: 'university' | 'school' | 'department' | 'center'; parent?: string };

/** Someone filling a role (a plate role id, or `submitter`) at an organization */
export type DirectoryEntry = { id: string; role: string; org: string; buPrincipal: string };

/** A delegate acts, under their own name, for the person they're a delegate of */
export type Delegation = { delegate: string; for: string };

export type DirectoryConfig = { entries: DirectoryEntry[]; delegations: Delegation[] };

/** The roles an OR staffer may assign, but never to themselves; Admin is told of each assignment */
export const SELF_ASSIGNMENT_REFUSED = ['vpr', FINAL_ROLE];

// --- Durations, eligibility, emails ----------------------------------------------------------------------------------

export type Durations = {
  blanketYears: number;
  emeritiYears: number;
  /** Days before expiration when reminders go out */
  reminderDays: number[];
  /** Days a Huron write may keep failing before OR staffers are alerted */
  huronAlertDays: number;
};

/** A title pattern (case-insensitive regular expression), optionally with a percent-time range, and its class */
export type EligibilityRule = {
  id: string;
  pattern: string;
  minPercent?: number;
  maxPercent?: number;
  class: 'automatic' | 'not-eligible' | 'with-approval';
  category?: Category;
  /** Why, in words, shown with the pre-check */
  explanation: string;
};

export type EmailTemplate = { id: string; label: string; to: string; subject: string; body: string };

export type Configuration = {
  plates: PlatesConfig;
  pairings: Pairing[];
  directory: DirectoryConfig;
  conditions: string[];
  durations: Durations;
  eligibility: EligibilityRule[];
  emails: EmailTemplate[];
};

export type ConfigurationKind = keyof Configuration;

export const CONFIGURATION_KINDS: ConfigurationKind[] = ['plates', 'pairings', 'directory', 'conditions', 'durations', 'eligibility', 'emails'];

export class ConfigurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigurationError';
  }
}

const fail = (message: string): never => {
  throw new ConfigurationError(message);
};

const text = (value: unknown, what: string): string =>
  typeof value === 'string' && value.trim() ? value.trim() : fail(`${what} is required`);

const unique = (values: string[], what: string) => {
  const seen = new Set<string>();
  for (const value of values) {
    if (seen.has(value)) fail(`${what} "${value}" appears twice`);
    seen.add(value);
  }
};

const slug = (label: string) => label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** A plate as saved: known roles, each once, every locked role but the final approver placed, no empty stage */
export const validatePlate = (plate: Plate, buffet: PlateRole[]): Plate => {
  const name = text(plate?.name, 'A plate\'s name');
  const stages = (Array.isArray(plate.stages) ? plate.stages : [])
    .map(stage => (Array.isArray(stage) ? stage : []).map(String))
    .filter(stage => stage.length > 0);
  const roles = stages.flat();
  for (const role of roles) {
    if (!buffet.some(r => r.id === role)) fail(`"${role}" isn't a role in the buffet`);
    if (role === FINAL_ROLE) fail('The final approver is always alone in the last stage: leave it out of the stages');
  }
  unique(roles, `In plate "${name}", the role`);
  for (const locked of buffet.filter(r => r.locked && r.id !== FINAL_ROLE)) {
    if (!roles.includes(locked.id)) fail(`Every plate includes the ${locked.label}: plate "${name}" doesn't`);
  }
  return { id: plate.id ? String(plate.id) : slug(name), name, stages };
};

const validatePlates = (value: PlatesConfig, current: Configuration): PlatesConfig => {
  const buffet = (Array.isArray(value?.buffet) ? value.buffet : current.plates.buffet).map(role => ({
    id: role.id ? String(role.id) : slug(text(role.label, 'A role\'s name')),
    label: text(role.label, 'A role\'s name'),
    fill: (['directory', 'office', 'final'] as const).includes(role.fill) ? role.fill : 'directory',
    ...(role.locked && { locked: true })
  }));
  // The roles the policy or form requires can't leave the buffet
  for (const locked of DEFAULT_BUFFET.filter(r => r.locked)) {
    if (!buffet.some(r => r.id === locked.id)) fail(`The ${locked.label} can't be removed from the buffet`);
  }
  unique(buffet.map(r => r.id), 'The role');
  const plates = (Array.isArray(value?.plates) ? value.plates : []).map(plate => validatePlate(plate, buffet));
  if (!plates.length) fail('Keep at least one plate');
  unique(plates.map(p => p.id), 'The plate');
  const defaultPlate = plates.some(p => p.id === value.defaultPlate) ? value.defaultPlate : fail('Choose the default plate');
  return { buffet, plates, defaultPlate };
};

const validatePairings = (value: Pairing[], current: Configuration): Pairing[] =>
  (Array.isArray(value) ? value : fail('Pairings are a list')).map((pairing, i) => {
    if (!current.plates.plates.some(p => p.id === pairing.plate)) fail(`Pairing ${i + 1}: choose one of the plates`);
    const when: PairingFacts = {};
    for (const key of ['category', 'approvalType', 'unitType', 'campus'] as const) {
      if (pairing.when?.[key]) (when as any)[key] = String(pairing.when[key]);
    }
    if (!Object.keys(when).length) fail(`Pairing ${i + 1} matches everything: the default plate does that`);
    return { id: pairing.id ? String(pairing.id) : `P${i + 1}`, when, plate: pairing.plate };
  });

const validateDirectory = (value: DirectoryConfig, current: Configuration, organizations: Organization[], editor: string): DirectoryConfig => {
  const roles = ['submitter', ...current.plates.buffet.filter(r => r.fill === 'directory' || r.id === FINAL_ROLE).map(r => r.id)];
  const entries = (Array.isArray(value?.entries) ? value.entries : []).map((entry, i) => {
    if (!roles.includes(entry.role)) fail(`Directory row ${i + 1}: choose a role`);
    if (!organizations.some(o => o.code === entry.org)) fail(`Directory row ${i + 1}: choose an organization`);
    const buPrincipal = text(entry.buPrincipal, `Directory row ${i + 1}: the person`);
    return { id: entry.id ? String(entry.id) : `D${i + 1}`, role: entry.role, org: entry.org, buPrincipal };
  });
  unique(entries.map(e => `${e.role} at ${e.org}: ${e.buPrincipal}`), 'The directory row');
  // An OR staffer may assign the final approver and VPR roles, but not to themselves
  const before = new Set(current.directory.entries.map(e => `${e.role}|${e.org}|${e.buPrincipal}`));
  for (const entry of entries) {
    if (SELF_ASSIGNMENT_REFUSED.includes(entry.role) && entry.buPrincipal === editor && !before.has(`${entry.role}|${entry.org}|${entry.buPrincipal}`)) {
      fail('You can\'t assign yourself the final approver or VPR role: ask another OR staffer or an Admin');
    }
  }
  const delegations = (Array.isArray(value?.delegations) ? value.delegations : []).map((d, i) => {
    const delegate = text(d.delegate, `Delegate row ${i + 1}: the delegate`);
    const of = text(d.for, `Delegate row ${i + 1}: the person they act for`);
    if (delegate === of) fail(`Delegate row ${i + 1}: someone can't be their own delegate`);
    return { delegate, for: of };
  });
  return { entries, delegations };
};

const positive = (value: unknown, what: string, max: number): number => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n <= max ? n : fail(`${what} must be a whole number from 1 to ${max}`);
};

const validateDurations = (value: Durations): Durations => ({
  blanketYears: positive(value?.blanketYears, 'Blanket years', 10),
  emeritiYears: positive(value?.emeritiYears, 'Emeriti years', 5),
  reminderDays: [...new Set((Array.isArray(value?.reminderDays) ? value.reminderDays : []).map(d => positive(d, 'Each reminder', 365)))].sort((a, b) => b - a),
  huronAlertDays: positive(value?.huronAlertDays, 'Days before a Huron alert', 60)
});

const validateEligibility = (value: EligibilityRule[]): EligibilityRule[] =>
  (Array.isArray(value) ? value : fail('Rules are a list')).map((rule, i) => {
    const pattern = text(rule.pattern, `Rule ${i + 1}: the title pattern`);
    try { new RegExp(pattern, 'i'); } catch { fail(`Rule ${i + 1}: "${pattern}" isn't a valid pattern`); }
    if (!['automatic', 'not-eligible', 'with-approval'].includes(rule.class)) fail(`Rule ${i + 1}: choose a class`);
    if (rule.class === 'with-approval' && !rule.category) fail(`Rule ${i + 1}: choose the category it suggests`);
    const range = (v: unknown) => v === undefined || v === null || v === '' ? undefined : Number(v);
    return {
      id: rule.id ? String(rule.id) : `E${i + 1}`, pattern,
      ...(range(rule.minPercent) !== undefined && { minPercent: range(rule.minPercent) }),
      ...(range(rule.maxPercent) !== undefined && { maxPercent: range(rule.maxPercent) }),
      class: rule.class, ...(rule.class === 'with-approval' && { category: rule.category }),
      explanation: text(rule.explanation, `Rule ${i + 1}: the explanation`)
    };
  });

const validateEmails = (value: EmailTemplate[], current: Configuration): EmailTemplate[] =>
  current.emails.map(template => {
    const changed = (Array.isArray(value) ? value : []).find(t => t.id === template.id);
    return changed ? { ...template, subject: text(changed.subject, `${template.label}: the subject`), body: text(changed.body, `${template.label}: the body`) } : template;
  });

/** Check a configuration kind before saving it, returning it cleaned up; throws ConfigurationError */
export const validateConfiguration = <K extends ConfigurationKind>(
  kind: K, value: Configuration[K], current: Configuration, organizations: Organization[], editor: string
): Configuration[K] => {
  switch (kind) {
    case 'plates': return validatePlates(value as PlatesConfig, current) as Configuration[K];
    case 'pairings': return validatePairings(value as Pairing[], current) as Configuration[K];
    case 'directory': return validateDirectory(value as DirectoryConfig, current, organizations, editor) as Configuration[K];
    case 'conditions': {
      const list = (Array.isArray(value) ? value as unknown[] : []).map(c => String(c).trim()).filter(Boolean);
      unique(list, 'The condition');
      return list as Configuration[K];
    }
    case 'durations': return validateDurations(value as Durations) as Configuration[K];
    case 'eligibility': return validateEligibility(value as EligibilityRule[]) as Configuration[K];
    case 'emails': return validateEmails(value as EmailTemplate[], current) as Configuration[K];
  }
  return fail(`No configuration kind ${kind}`);
};

// --- Using the configuration -----------------------------------------------------------------------------------------

/** The plate for an application: the first pairing whose facts all match, else the default plate */
export const choosePlate = (config: Configuration, facts: PairingFacts): Plate => {
  const matches = (when: PairingFacts) =>
    (Object.keys(when) as (keyof PairingFacts)[]).every(key => when[key] === facts[key]);
  const pairing = config.pairings.find(p => matches(p.when));
  const id = pairing?.plate ?? config.plates.defaultPlate;
  return config.plates.plates.find(p => p.id === id) ?? config.plates.plates[0];
};

/** An organization and those above it, nearest first */
export const ancestry = (code: string, organizations: Organization[]): Organization[] => {
  const chain: Organization[] = [];
  let org = organizations.find(o => o.code === code);
  while (org && !chain.includes(org)) {
    chain.push(org);
    org = organizations.find(o => o.code === org!.parent);
  }
  return chain;
};

/**
 * Fill a plate for an applicant's unit. A directory role goes to the person nearest the unit walking up the tree
 * (so the walk never needs to know which organizations are schools); with no one found, the step is unassigned and an
 * OR staffer assigns someone by changing the route. A role the applicant fills (a chair or dean applying) is left
 * unassigned too: no one reviews their own application.
 */
export const fillPlate = (
  plate: Plate, config: Configuration, unit: string, organizations: Organization[], nameOf: (buPrincipal: string) => string,
  applicant?: string
): Stage[] => {
  const chain = ancestry(unit, organizations);
  let n = 0;
  const step = (roleId: string): RouteStep => {
    const role = config.plates.buffet.find(r => r.id === roleId) ?? { id: roleId, label: roleId, fill: 'directory' as const };
    const id = `S${++n}`;
    if (role.fill === 'office') {
      return { id, role: role.label, kind: 'or-review', assignee: { kind: 'role', role: 'ORStaffer', name: 'Office of Research' } };
    }
    if (role.fill === 'final') {
      return { id, role: role.label, kind: 'decision', assignee: { kind: 'role', role: 'FinalApprover', name: 'Vice President and Associate Provost for Research' } };
    }
    const entry = chain.map(org => config.directory.entries.find(e => e.role === role.id && e.org === org.code)).find(Boolean);
    // No one reviews an application about themselves (a chair or dean applying): their step waits for an OR staffer
    // to assign someone else, rather than naming someone who could never act on it
    const assignee: Assignee = !entry
      ? { kind: 'unassigned', name: 'No one in the directory: an OR staffer assigns someone' }
      : entry.buPrincipal === applicant
        ? { kind: 'unassigned', name: `${nameOf(entry.buPrincipal)} is the applicant: an OR staffer assigns someone else` }
        : { kind: 'person', buPrincipal: entry.buPrincipal, name: nameOf(entry.buPrincipal) };
    return { id, role: role.label, kind: 'review', assignee };
  };
  return [...plate.stages.map(stage => ({ steps: stage.map(step) })), { steps: [step(FINAL_ROLE)] }];
};

/** The eligibility pre-check from a position: the first rule whose pattern and percent-time range match */
export const classify = (rules: EligibilityRule[], title: string | undefined, percentTime: number | undefined): Precheck => {
  const position = `${title ?? 'Unknown title'}${percentTime !== undefined ? `, ${percentTime}% time` : ''}`;
  const rule = rules.find(r =>
    new RegExp(r.pattern, 'i').test(title ?? '')
    && (r.minPercent === undefined || (percentTime ?? 100) >= r.minPercent)
    && (r.maxPercent === undefined || (percentTime ?? 100) <= r.maxPercent));
  if (!rule) {
    return { class: 'with-approval', basis: `${position}: no eligibility rule matches this title, so choose the category` };
  }
  return { class: rule.class, ...(rule.category && { category: rule.category }), basis: `${position}: ${rule.explanation}` };
};

/** The locked roles' labels, which a route change can't remove */
export const lockedLabels = (config: Configuration): string[] =>
  config.plates.buffet.filter(r => r.locked).map(r => r.label);
