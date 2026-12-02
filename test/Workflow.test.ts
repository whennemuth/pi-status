import { Application } from '../src/domain/Application';
import { Viewer, WorkflowContext, allowedActions, applyAction, openStageIndex } from '../src/domain/Workflow';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';
import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineDirectory } from '../src/services/offline/OfflineServices';
import { SAMPLE_DIRECTORY, sampleApplications } from '../src/services/offline/SampleData';

const directory = new OfflineDirectory(new OfflineConfiguration());
const catalog = new StaticRoleCatalog();
const context: WorkflowContext = {
  now: () => new Date('2026-12-01T12:00:00Z'),
  routeFor: a => directory.routeFor(a),
  durations: { blanketYears: 5, emeritiYears: 1 },
  lockedRoles: ['Chair or Center Director', 'Dean', 'Final approver']
};

/** A viewer as the handler builds one: their roles' actions, the units they submit for, whom they're a delegate for */
const viewer = (buPrincipal: string, roles: string[], impersonating = false): Viewer => ({
  buPrincipal,
  actions: [...new Set(['Preparer', ...roles].flatMap(name => catalog.getRole(name)!.actions()))],
  submitterFor: SAMPLE_DIRECTORY.entries.filter(e => e.role === 'submitter' && e.buPrincipal === buPrincipal).map(e => e.org),
  delegateFor: SAMPLE_DIRECTORY.delegations.filter(d => d.delegate === buPrincipal).map(d => d.for),
  impersonating
});

const VIEWERS = {
  marvin: viewer('marvin', []),
  petunia: viewer('petunia', ['Submitter']),
  hector: viewer('hector', ['Reviewer']),
  henery: viewer('henery', ['Reviewer']),
  elmer: viewer('elmer', ['ORStaffer']),
  yosemite: viewer('yosemite', ['FinalApprover'])
};

const sample = (id: string): Application => structuredClone(sampleApplications(a => directory.routeFor(a)).find(a => a.id === id)!);

/** Wile E. Coyote's draft, sent to the Gadgetry submitters, with its documents attached */
const readyDraft = (): Application => {
  const draft = sample('PIR00000101');
  draft.attachments = [
    { id: 'A1', kind: 'cv', name: 'cv.pdf', uploadedBy: 'marvin', uploadedAt: '', version: 1 },
    { id: 'A2', kind: 'letter', name: 'letter.pdf', uploadedBy: 'petunia', uploadedAt: '', version: 1 }
  ];
  return draft;
};

const act = (a: Application, who: keyof typeof VIEWERS, action: Parameters<typeof applyAction>[1], input = {}) =>
  applyAction(a, action, VIEWERS[who], input, context);

describe('a draft', () => {
  it('can be sent by its preparer, and submitted only by a submitter for the applicant\'s unit', () => {
    const draft = sample('PIR00000101');
    expect(allowedActions(draft, VIEWERS.marvin)).toEqual(expect.arrayContaining(['edit', 'delete']));
    expect(allowedActions(draft, VIEWERS.marvin)).not.toContain('submit');
    expect(allowedActions(draft, VIEWERS.petunia)).toEqual(expect.arrayContaining(['edit', 'attach-letter', 'submit']));
    expect(allowedActions(draft, viewer('porky', ['Submitter']))).toEqual([]);
  });

  it('gets its route when submitted: Chair, Dean and OR review together, then the final approver', () => {
    const submitted = act(readyDraft(), 'petunia', 'submit');
    expect(submitted.status).toBe('InReview');
    expect(submitted.route.map(stage => stage.steps.map(step => step.role))).toEqual([['Chair or Center Director', 'Dean', 'OR staffer review'], ['Final approver']]);
    expect(openStageIndex(submitted)).toBe(0);
  });

  it('can\'t be submitted while a "not eligible" pre-check stands unconfirmed', () => {
    const draft = readyDraft();
    draft.precheck = { class: 'not-eligible', basis: 'Visiting Scholar', dispute: { explanation: 'HR is wrong', by: 'marvin' } };
    expect(allowedActions(draft, VIEWERS.petunia)).not.toContain('submit');
    expect(allowedActions(draft, VIEWERS.elmer)).toContain('confirm-dispute');
    const confirmed = act(draft, 'elmer', 'confirm-dispute');
    expect(allowedActions(confirmed, VIEWERS.petunia)).toContain('submit');
  });
});

describe('review', () => {
  const submitted = () => act(readyDraft(), 'petunia', 'submit');

  it('lets reviewers in the open stage act in any order, and opens the next stage when all have endorsed', () => {
    let a = act(submitted(), 'henery', 'endorse');
    a = act(a, 'hector', 'endorse');
    expect(openStageIndex(a)).toBe(0);
    a = act(a, 'elmer', 'endorse');
    expect(openStageIndex(a)).toBe(1);
  });

  it('lets a decline hold the application until its reviewer retracts it', () => {
    let a = act(submitted(), 'hector', 'decline', { reason: 'Space not confirmed' });
    expect(a.status).toBe('Declined');
    expect(allowedActions(a, VIEWERS.hector)).toContain('retract');
    expect(allowedActions(a, VIEWERS.henery)).not.toContain('retract');
    a = act(a, 'hector', 'retract');
    expect(a.status).toBe('InReview');
  });

  it('needs a reason to decline or deny', () => {
    expect(() => act(submitted(), 'hector', 'decline')).toThrow(/reason/);
    expect(() => act(submitted(), 'yosemite', 'deny')).toThrow(/reason/);
  });

  it('lets only an OR staffer or the final approver waive a requirement', () => {
    const a = act(submitted(), 'hector', 'add-requirement', { text: 'Confirm space' });
    expect(allowedActions(a, VIEWERS.hector)).not.toContain('waive-requirement');
    expect(allowedActions(a, VIEWERS.elmer)).toContain('waive-requirement');
    expect(allowedActions(a, VIEWERS.yosemite)).toContain('waive-requirement');
  });

  it('allows nothing while impersonating', () => {
    expect(allowedActions(submitted(), viewer('hector', ['Reviewer'], true))).toEqual([]);
  });
});

describe('the decision', () => {
  const throughStageOne = () => {
    let a = act(readyDraft(), 'petunia', 'submit');
    a = act(a, 'hector', 'add-requirement', { text: 'Confirm space' });
    for (const who of ['hector', 'henery', 'elmer'] as const) a = act(a, who, 'endorse');
    return a;
  };

  it('can\'t approve before the final stage opens, but can deny at any time', () => {
    const early = act(readyDraft(), 'petunia', 'submit');
    expect(allowedActions(early, VIEWERS.yosemite)).not.toContain('approve');
    expect(allowedActions(early, VIEWERS.yosemite)).toContain('deny');
  });

  it('can\'t approve while a requirement is unmet', () => {
    const a = throughStageOne();
    expect(allowedActions(a, VIEWERS.yosemite)).not.toContain('approve');
    const met = act(a, 'elmer', 'mark-requirement', { requirementId: 'R1', requirementStatus: 'met' });
    expect(allowedActions(met, VIEWERS.yosemite)).toContain('approve');
  });

  it('approves blanket status for five years from the effective date, with its conditions', () => {
    let a = throughStageOne();
    a = act(a, 'yosemite', 'waive-requirement', { requirementId: 'R1', reason: 'No longer needed' });
    a = act(a, 'yosemite', 'approve', { effectiveDate: '2027-01-01', conditions: ['Named co-investigator', ' '] });
    expect(a.status).toBe('Approved');
    expect(a.decision).toMatchObject({ effectiveDate: '2027-01-01', expirationDate: '2031-12-31', conditions: ['Named co-investigator'] });
  });
});

describe('changing a route in progress', () => {
  const submitted = () => act(readyDraft(), 'petunia', 'submit');
  /** The route as the editor sends it: each step by id, with its assignee */
  const asSent = (a: Application) => a.route.map(stage => ({ steps: stage.steps.map(({ id, role, assignee }) => ({ id, role, assignee })) }));
  const taz = { kind: 'person' as const, buPrincipal: 'taz', name: 'Tasmanian Devil' };

  it('is for OR staffers only, with a reason', () => {
    const a = submitted();
    expect(allowedActions(a, VIEWERS.elmer)).toContain('change-route');
    expect(allowedActions(a, VIEWERS.hector)).not.toContain('change-route');
    expect(() => act(a, 'elmer', 'change-route', { route: asSent(a) })).toThrow(/reason/);
  });

  it('can add a stage before the final approver, and reassign a step no one has acted on', () => {
    const a = submitted();
    const route = asSent(a);
    route[0].steps[1].assignee = taz;
    route.splice(1, 0, { steps: [{ role: 'Provost', assignee: taz } as any] });
    const changed = act(a, 'elmer', 'change-route', { route, reason: 'Infrastructure grant' });
    expect(changed.route.map(stage => stage.steps.map(step => step.role))).toEqual([['Chair or Center Director', 'Dean', 'OR staffer review'], ['Provost'], ['Final approver']]);
    expect(changed.route[0].steps[1].assignee).toMatchObject({ buPrincipal: 'taz' });
    expect(changed.events[changed.events.length - 1]).toMatchObject({ what: 'changed the route', detail: expect.stringMatching(/1 step added, 1 reassigned/) });
  });

  it('can\'t remove, reassign or move a step whose reviewer has acted, so a decline can\'t be bypassed', () => {
    const a = act(submitted(), 'hector', 'decline', { reason: 'No space' });
    const removed = asSent(a);
    removed[0].steps.splice(0, 1);
    expect(() => act(a, 'elmer', 'change-route', { route: removed, reason: 'x' })).toThrow(/has acted/);
    const reassigned = asSent(a);
    reassigned[0].steps[0].assignee = taz;
    expect(() => act(a, 'elmer', 'change-route', { route: reassigned, reason: 'x' })).toThrow(/has acted/);
  });

  it('keeps the locked roles, and the final approver alone and last', () => {
    const a = submitted();
    const noDean = asSent(a);
    noDean[0].steps.splice(1, 1);
    expect(() => act(a, 'elmer', 'change-route', { route: noDean, reason: 'x' })).toThrow(/keeps the Dean/);
    const finalFirst = asSent(a).reverse();
    expect(() => act(a, 'elmer', 'change-route', { route: finalFirst, reason: 'x' })).toThrow(/final approver/);
  });

  it('leaves a completed stage as it is', () => {
    let a = submitted();
    for (const who of ['hector', 'henery', 'elmer'] as const) a = act(a, who, 'endorse');
    const route = asSent(a);
    route[0].steps.push({ role: 'Provost', assignee: taz } as any);
    expect(() => act(a, 'elmer', 'change-route', { route, reason: 'x' })).toThrow(/complete/);
  });
});
