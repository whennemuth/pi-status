import { Application } from '../src/domain/Application';
import { DEFAULT_CONDITIONS } from '../src/domain/DefaultConfiguration';
import { ApplicationAction, WorkflowContext, allowedActions, applyAction, openStageIndex } from '../src/domain/Workflow';
import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineDirectory } from '../src/services/offline/OfflineServices';
import { sampleApplications } from '../src/services/offline/SampleData';
import { VIEWERS, viewer } from './SampleViewers';

const directory = new OfflineDirectory(new OfflineConfiguration());
const context = (overrides: Partial<WorkflowContext> = {}): WorkflowContext => ({
  now: () => new Date('2026-12-01T12:00:00Z'),
  routeFor: a => directory.routeFor(a),
  durations: { blanketYears: 5, emeritiYears: 1 },
  lockedRoles: ['Chair or Center Director', 'Dean', 'Final approver'],
  conditions: DEFAULT_CONDITIONS,
  ...overrides
});

type Who = keyof typeof VIEWERS;

const sample = (id: string): Application => structuredClone(sampleApplications(a => directory.routeFor(a)).find(a => a.id === id)!);

/** Wile E. Coyote's draft (Gadgetry, prepared by Marvin), sent to the submitters, with its documents attached */
const readyDraft = (): Application => {
  const draft = sample('PIR00000101');
  draft.attachments = [
    { id: 'A1', kind: 'cv', name: 'cv.pdf', uploadedBy: 'marvin', uploadedAt: '', version: 1 },
    { id: 'A2', kind: 'letter', name: 'letter.pdf', uploadedBy: 'petunia', uploadedAt: '', version: 1 }
  ];
  return draft;
};

const act = (a: Application, who: Who, action: ApplicationAction, input = {}, ctx = context()) => applyAction(a, action, VIEWERS[who], input, ctx);
const allowed = (a: Application, who: Who) => allowedActions(a, VIEWERS[who]);

const submitted = () => act(readyDraft(), 'petunia', 'submit');
const declined = () => act(submitted(), 'hector', 'decline', { reason: 'No space' });
const returned = () => act(submitted(), 'hector', 'return', { note: 'Fix the letter' });
const finalOpen = () => ['hector', 'henery', 'elmer'].reduce((a, who) => act(a, who as Who, 'endorse'), submitted());

describe('what each person may do in each status', () => {
  const WHO: Who[] = ['marvin', 'petunia', 'hector', 'henery', 'elmer', 'yosemite', 'foghorn'];
  const REVIEW: ApplicationAction[] = ['endorse', 'decline', 'return', 'add-requirement', 'mark-requirement'];
  const MATRIX: [string, () => Application, Partial<Record<Who, ApplicationAction[]>>][] = [
    ['a draft sent to the submitters', readyDraft, {
      marvin: ['edit', 'delete'], petunia: ['edit', 'attach-letter', 'submit'], hector: ['attach-letter']
    }],
    ['in review, stage 1 open', submitted, {
      petunia: ['withdraw'], hector: REVIEW, henery: REVIEW,
      elmer: [...REVIEW, 'waive-requirement', 'change-route'], yosemite: ['return', 'waive-requirement', 'deny']
    }],
    ['declined by the chair', declined, {
      petunia: ['withdraw'], hector: ['retract', 'return', 'add-requirement', 'mark-requirement'], henery: REVIEW,
      elmer: [...REVIEW, 'waive-requirement', 'change-route'], yosemite: ['return', 'waive-requirement', 'deny']
    }],
    ['returned for revision', returned, {
      marvin: ['edit'], petunia: ['edit', 'attach-letter', 'submit', 'withdraw'], hector: ['attach-letter'],
      elmer: ['change-route'], yosemite: ['deny']
    }],
    ['with the final approver', finalOpen, {
      petunia: ['withdraw'], hector: ['return', 'add-requirement', 'mark-requirement'], henery: ['return', 'add-requirement', 'mark-requirement'],
      elmer: ['return', 'add-requirement', 'mark-requirement', 'waive-requirement', 'change-route'],
      yosemite: ['return', 'add-requirement', 'mark-requirement', 'waive-requirement', 'approve', 'deny']
    }],
    ['approved', () => act(finalOpen(), 'yosemite', 'approve'), {}],
    ['denied', () => act(submitted(), 'yosemite', 'deny', { reason: 'No' }), { yosemite: ['reopen'] }],
    ['withdrawn', () => act(submitted(), 'petunia', 'withdraw'), { petunia: ['reopen'] }]
  ];

  it.each(MATRIX)('%s', (_, fixture, expected) => {
    const application = fixture();
    for (const who of WHO) {
      expect([who, allowed(application, who)]).toEqual([who, expected[who] ?? []]);
    }
  });

  it('allows nothing while impersonating, whoever is impersonated', () => {
    for (const fixture of [readyDraft, submitted, finalOpen]) {
      for (const who of ['petunia', 'hector', 'elmer', 'yosemite'] as Who[]) {
        expect(allowedActions(fixture(), { ...VIEWERS[who], impersonating: true })).toEqual([]);
      }
    }
  });

  it('refuses an action not allowed now, whatever the input', () => {
    expect(() => act(readyDraft(), 'hector', 'endorse')).toThrow(/can't endorse/);
    expect(() => act(submitted(), 'yosemite', 'approve')).toThrow(/can't approve/);
  });
});

describe('a draft', () => {
  it('can be sent to the submitters once, by a preparer who isn\'t one', () => {
    const draft = readyDraft();
    draft.sentToSubmitters = false;
    expect(allowed(draft, 'marvin')).toContain('send');
    const sent = act(draft, 'marvin', 'send');
    expect(sent.sentToSubmitters).toBe(true);
    expect(allowed(sent, 'marvin')).not.toContain('send');
  });

  it('is submitted only when complete', () => {
    const draft = sample('PIR00000101');
    expect(() => act(draft, 'petunia', 'submit')).toThrow(/Still needed: .*Updated CV; Letter of recommendation/);
    const incomplete = readyDraft();
    delete incomplete.answers.supervisorEmail;
    expect(() => act(incomplete, 'petunia', 'submit')).toThrow(/Supervisor\/Mentor email/);
  });

  it('gets its route from the plate when submitted, and warns when the Proposal Summary Form date is under a month away', () => {
    const draft = readyDraft();
    draft.deadline = '2026-12-20';
    const a = act(draft, 'petunia', 'submit', { notifyApplicant: true });
    expect(a).toMatchObject({ status: 'InReview', submitter: 'petunia', notifyApplicant: true, deadlineWarning: true });
    expect(a.route.map(stage => stage.steps.map(step => step.role))).toEqual([['Chair or Center Director', 'Dean', 'OR staffer review'], ['Final approver']]);
    expect(openStageIndex(a)).toBe(0);
    expect(a.events[a.events.length - 1]).toMatchObject({ actor: 'petunia', what: 'submitted', detail: 'the applicant was notified' });
  });

  it('keeps the applicant out of their own application: a submitter preparing for themselves can\'t attach the letter or submit', () => {
    const own = readyDraft();
    own.applicant = { ...own.applicant, buPrincipal: 'petunia', name: 'Petunia Pig' };
    own.preparer = 'petunia';
    expect(allowed(own, 'petunia')).toEqual(['edit', 'delete']);
    // The chair attaches the letter and, since Petunia is Gadgetry's only submitter, may submit it (A3)
    expect(allowed(own, 'hector')).toEqual(['attach-letter', 'submit']);
    const submitted = act(own, 'hector', 'submit');
    expect(submitted.submitter).toBe('hector');
    // Withdrawing stays with the unit's submitters, and the applicant isn't one for this application
    expect(allowed(submitted, 'petunia')).toEqual([]);
  });

  it('lets a submitter send their own draft to the department, so the chair can see it', () => {
    const own = readyDraft();
    own.applicant = { ...own.applicant, buPrincipal: 'petunia', name: 'Petunia Pig' };
    own.preparer = 'petunia';
    own.sentToSubmitters = false;
    expect(allowed(own, 'petunia')).toEqual(['edit', 'delete', 'send']);
    expect(allowed(own, 'hector')).toEqual([]);
    const sent = act(own, 'petunia', 'send');
    expect(allowed(sent, 'hector')).toEqual(['attach-letter', 'submit']);
  });

  it('can\'t be submitted while a "not eligible" pre-check stands, until an OR staffer confirms the applicant may apply', () => {
    const draft = readyDraft();
    draft.precheck = { class: 'not-eligible', basis: 'Visiting Scholar', dispute: { explanation: 'HR is wrong', by: 'marvin' } };
    expect(allowed(draft, 'petunia')).not.toContain('submit');
    expect(allowed(draft, 'elmer')).toEqual(['confirm-dispute', 'reject-dispute']);
    const confirmed = act(draft, 'elmer', 'confirm-dispute');
    expect(confirmed.precheck.dispute).toMatchObject({ confirmedBy: 'elmer', confirmedAt: '2026-12-01T12:00:00.000Z' });
    expect(allowed(confirmed, 'petunia')).toContain('submit');
  });

  it('stays unsubmittable when an OR staffer finds the applicant may not apply, with why', () => {
    const draft = readyDraft();
    draft.precheck = { class: 'not-found', category: 'future-faculty', basis: 'Not found', dispute: { explanation: 'Starts in July', by: 'marvin' } };
    expect(() => act(draft, 'elmer', 'reject-dispute')).toThrow(/reason/);
    const rejected = act(draft, 'elmer', 'reject-dispute', { reason: 'No Provost approval on file' });
    expect(rejected.precheck.dispute).toMatchObject({ rejectedBy: 'elmer', rejection: 'No Provost approval on file' });
    expect(allowed(rejected, 'petunia')).not.toContain('submit');
    expect(allowed(rejected, 'elmer')).toEqual([]);
  });
});

describe('review', () => {
  it('lets reviewers in the open stage act in any order, and opens the next stage when all have endorsed', () => {
    let a = act(submitted(), 'henery', 'endorse');
    a = act(a, 'hector', 'endorse');
    expect(openStageIndex(a)).toBe(0);
    a = act(a, 'elmer', 'endorse');
    expect(openStageIndex(a)).toBe(1);
    expect(a.route[0].steps[2]).toMatchObject({ action: 'endorsed', actedBy: 'elmer' });
  });

  it('lets a delegate act for the person whose step it is, under their own name', () => {
    // Road Runner's application waits on the Dean of Cartoon Arts, Tweety Bird, whose delegate is Sylvester
    const a = act(sample('PIR00000102'), 'sylvester', 'endorse');
    expect(a.route[0].steps[1]).toMatchObject({ action: 'endorsed', actedBy: 'sylvester' });
    expect(a.events[a.events.length - 1]).toMatchObject({ actor: 'sylvester', what: 'endorsed as Dean', detail: 'for Tweety Bird' });
    expect(allowed(a, 'tweety')).not.toContain('endorse');
  });

  it('lets a decline hold the application until its reviewer retracts it', () => {
    let a = declined();
    expect(a.status).toBe('Declined');
    a = act(a, 'henery', 'endorse');
    a = act(a, 'elmer', 'endorse');
    expect(openStageIndex(a)).toBe(0);
    expect(allowed(a, 'yosemite')).not.toContain('approve');
    a = act(a, 'hector', 'retract');
    expect(a.status).toBe('InReview');
    expect(a.route[0].steps[0].action).toBeUndefined();
  });

  it('needs a reason to decline, deny or reopen a denied application, and a note to return', () => {
    expect(() => act(submitted(), 'hector', 'decline', { reason: '  ' })).toThrow(/reason/);
    expect(() => act(submitted(), 'yosemite', 'deny')).toThrow(/reason/);
    expect(() => act(submitted(), 'hector', 'return')).toThrow(/note/);
    expect(() => act(act(submitted(), 'yosemite', 'deny', { reason: 'No' }), 'yosemite', 'reopen')).toThrow(/reason/);
  });

  it('keeps the applicant from reviewing their own application, even when the route names them', () => {
    const a = submitted();
    a.applicant = { ...a.applicant, buPrincipal: 'henery' };
    expect(allowed(a, 'henery')).toEqual([]);
  });

  it('pauses everyone while returned, and picks up at the stage it was in when resubmitted', () => {
    let a = act(submitted(), 'hector', 'endorse');
    a = act(a, 'henery', 'return', { note: 'Fix the letter' });
    expect(a).toMatchObject({ status: 'Returned', returnNote: 'Fix the letter' });
    expect(allowed(a, 'henery')).toEqual([]);
    a = act(a, 'petunia', 'submit');
    expect(a.status).toBe('InReview');
    expect(a.returnNote).toBeUndefined();
    expect(a.route[0].steps[0].action).toBe('endorsed');
    expect(a.events[a.events.length - 1].what).toBe('resubmitted');
  });

  it('resubmits a returned application that a decline holds as Declined', () => {
    let a = act(declined(), 'henery', 'return', { note: 'Fix it' });
    a = act(a, 'petunia', 'submit');
    expect(a.status).toBe('Declined');
  });
});

describe('requirements', () => {
  it('can be added by a reviewer whose stage is open or complete, or an OR staffer, but by the final approver only once their stage opens', () => {
    expect(allowed(submitted(), 'yosemite')).not.toContain('add-requirement');
    expect(allowed(finalOpen(), 'yosemite')).toContain('add-requirement');
    expect(allowed(finalOpen(), 'hector')).toContain('add-requirement');
  });

  it('are marked as from the picklist when their wording is a picklist entry\'s', () => {
    let a = act(submitted(), 'hector', 'add-requirement', { text: 'Valid only for the named project' });
    a = act(a, 'hector', 'add-requirement', { text: '  Confirm   lab space ' });
    expect(a.requirements).toEqual([
      { id: 'R1', text: 'Valid only for the named project', fromPicklist: true, addedBy: 'hector', status: 'unmet' },
      { id: 'R2', text: 'Confirm lab space', addedBy: 'hector', status: 'unmet' }
    ]);
    expect(() => act(a, 'hector', 'add-requirement', { text: ' ' })).toThrow(/requirement is required/);
  });

  it('are marked met or unmet by reviewers, and waived, with a reason, only by an OR staffer or the final approver', () => {
    let a = act(submitted(), 'hector', 'add-requirement', { text: 'Confirm space' });
    expect(allowed(a, 'hector')).not.toContain('waive-requirement');
    expect(() => act(a, 'hector', 'mark-requirement', { requirementId: 'R1', requirementStatus: 'waived' })).toThrow(/Only an OR staffer/);
    a = act(a, 'henery', 'mark-requirement', { requirementId: 'R1', requirementStatus: 'met' });
    expect(() => act(a, 'henery', 'mark-requirement', { requirementId: 'R1', requirementStatus: 'met' })).toThrow(/already met/);
    expect(() => act(a, 'elmer', 'waive-requirement', { requirementId: 'R1' })).toThrow(/reason/);
    a = act(a, 'yosemite', 'waive-requirement', { requirementId: 'R1', reason: 'Not needed' });
    expect(a.requirements[0]).toMatchObject({ status: 'waived', waiverReason: 'Not needed' });
    expect(a.events[a.events.length - 1]).toMatchObject({ what: 'marked a requirement waived', detail: 'Confirm space (was met): Not needed' });
    expect(() => act(a, 'hector', 'mark-requirement', { requirementId: 'R9', requirementStatus: 'met' })).toThrow(/No such requirement/);
  });
});

describe('the decision', () => {
  it('can\'t approve while a requirement is unmet', () => {
    const a = act(finalOpen(), 'hector', 'add-requirement', { text: 'Confirm space' });
    expect(allowed(a, 'yosemite')).not.toContain('approve');
    expect(allowed(act(a, 'elmer', 'mark-requirement', { requirementId: 'R1', requirementStatus: 'met' }), 'yosemite')).toContain('approve');
  });

  it('approves blanket status for five years from the effective date, today by default, with its conditions', () => {
    const a = act(finalOpen(), 'yosemite', 'approve', { conditions: ['Named co-investigator', ' ', 'Valid only for the named project'] });
    expect(a.status).toBe('Approved');
    expect(a.decision).toMatchObject({
      by: 'yosemite', effectiveDate: '2026-12-01', expirationDate: '2031-11-30',
      conditions: [{ text: 'Named co-investigator', fromPicklist: false }, { text: 'Valid only for the named project', fromPicklist: true }]
    });
    expect(a.route[1].steps[0]).toMatchObject({ action: 'endorsed', actedBy: 'yosemite' });
  });

  it('approves emeriti for a year, and one-time status until the project ends', () => {
    const emeritus = finalOpen();
    emeritus.category = 'emeriti';
    expect(act(emeritus, 'yosemite', 'approve', { effectiveDate: '2027-01-01' }).decision?.expirationDate).toBe('2027-12-31');
    const oneTime = finalOpen();
    oneTime.approvalType = 'one-time';
    oneTime.answers.projectEndDate = '2028-06-30';
    expect(act(oneTime, 'yosemite', 'approve').decision?.expirationDate).toBe('2028-06-30');
    oneTime.answers.projectEndDate = '2026-06-30';
    expect(() => act(oneTime, 'yosemite', 'approve')).toThrow(/before it starts/);
    expect(() => act(finalOpen(), 'yosemite', 'approve', { effectiveDate: '2027-02-30' })).toThrow(/must be a date/);
  });

  it('can deny at any time, and reopening returns the application where it was', () => {
    for (const [fixture, was] of [[submitted, 'InReview'], [declined, 'Declined'], [returned, 'Returned']] as const) {
      const denied = act(fixture(), 'yosemite', 'deny', { reason: 'Not eligible' });
      expect(denied).toMatchObject({ status: 'Denied', reopensTo: was, decision: { outcome: 'Denied', reason: 'Not eligible' } });
      const reopened = act(denied, 'yosemite', 'reopen', { reason: 'New information' });
      expect(reopened.status).toBe(was);
      expect(reopened.decision).toBeUndefined();
      expect(reopened.reopensTo).toBeUndefined();
    }
  });
});

describe('withdrawing', () => {
  it('is the submitter\'s, and reopening returns the application where it was', () => {
    for (const [fixture, was] of [[submitted, 'InReview'], [returned, 'Returned']] as const) {
      const withdrawn = act(fixture(), 'petunia', 'withdraw', { reason: 'Project cancelled' });
      expect(withdrawn.status).toBe('Withdrawn');
      expect(act(withdrawn, 'petunia', 'reopen').status).toBe(was);
    }
    expect(() => act(submitted(), 'marvin', 'withdraw')).toThrow(/can't withdraw/);
  });
});

describe('the OR staffer review step', () => {
  it('is skipped, by the app, when the application doesn\'t need it, and a skip that completes a stage opens the next', () => {
    const plateRoute = (a: Application) => directory.routeForPlate(a, 'one-at-a-time')!;
    const notNeeded = context({ routeFor: plateRoute, requiresOrReview: () => false });
    let a = act(readyDraft(), 'petunia', 'submit', {}, notNeeded);
    a = act(a, 'hector', 'endorse', {}, notNeeded);
    expect(openStageIndex(a)).toBe(1);
    a = act(a, 'henery', 'endorse', {}, notNeeded);
    // Stage 3 holds only the OR staffer review: skipped, so the final approver's stage opens
    expect(a.route[2].steps[0]).toMatchObject({ role: 'OR staffer review', skipped: true });
    expect(openStageIndex(a)).toBe(3);
    expect(a.events[a.events.length - 1]).toMatchObject({ actor: 'app', what: 'skipped the OR staffer review' });
    expect(allowed(a, 'yosemite')).toContain('approve');
  });

  it('is kept while the placeholder says every application needs it', () => {
    expect(submitted().route[0].steps[2].skipped).toBeUndefined();
  });
});

describe('changing a route in progress', () => {
  /** The route as the editor sends it: each step by id, with its assignee */
  const asSent = (a: Application) => a.route.map(stage => ({ steps: stage.steps.map(({ id, role, assignee }) => ({ id, role, assignee })) }));
  const taz = { kind: 'person' as const, buPrincipal: 'taz', name: 'Tasmanian Devil' };

  it('is for OR staffers only, with a reason', () => {
    const a = submitted();
    expect(allowed(a, 'hector')).not.toContain('change-route');
    expect(() => act(a, 'elmer', 'change-route', { route: asSent(a) })).toThrow(/reason/);
  });

  it('records what changed, and keeps a returned application returned', () => {
    const a = returned();
    const route = asSent(a);
    route.splice(1, 0, { steps: [{ role: 'Provost', assignee: taz } as any] });
    const changed = act(a, 'elmer', 'change-route', { route, reason: 'Infrastructure grant' });
    expect(changed.status).toBe('Returned');
    expect(changed.events[changed.events.length - 1]).toMatchObject({ what: 'changed the route', detail: 'Infrastructure grant (1 step added, 1 stage added)' });
  });

  it('refuses a change that breaks a route rule, as invalid', () => {
    const a = declined();
    const removed = asSent(a);
    removed[0].steps.splice(0, 1);
    expect(() => act(a, 'elmer', 'change-route', { route: removed, reason: 'x' })).toThrow(/has acted/);
  });

  it('opens the next stage when the last step waiting in the open stage is removed', () => {
    let a = act(submitted(), 'hector', 'endorse');
    a = act(a, 'henery', 'endorse');
    const route = asSent(a);
    route[0].steps.splice(2, 1); // the OR staffer review, still waiting
    a = act(a, 'elmer', 'change-route', { route, reason: 'Not needed here' });
    expect(openStageIndex(a)).toBe(1);
    expect(allowed(a, 'yosemite')).toContain('approve');
  });
});

describe('viewers from the directory', () => {
  it('are the chair of the units they chair, themselves or as a delegate of the chair', () => {
    expect(viewer('hector', ['Reviewer']).chairFor).toEqual(['GADG']);
    expect(viewer('daffy', ['Reviewer']).chairFor).toEqual(['ANIM']);
    expect(viewer('sylvester', ['Reviewer']).chairFor).toEqual([]);
  });
});
