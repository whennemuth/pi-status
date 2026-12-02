import { Application } from '../src/domain/Application';
import { ProposedRoute, changedRoute, routeFromPlate } from '../src/domain/Routes';
import { WorkflowContext, applyAction } from '../src/domain/Workflow';
import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineDirectory } from '../src/services/offline/OfflineServices';
import { sampleApplications } from '../src/services/offline/SampleData';
import { VIEWERS } from './SampleViewers';

const directory = new OfflineDirectory(new OfflineConfiguration());
const LOCKED = ['Chair or Center Director', 'Dean', 'Final approver'];
const context: WorkflowContext = { now: () => new Date('2026-12-01T12:00:00Z'), routeFor: a => directory.routeFor(a), durations: { blanketYears: 5, emeritiYears: 1 }, lockedRoles: LOCKED };

/** Road Runner's application: stage 1 open, the chair (Daffy) has endorsed; the dean and OR staffer review wait */
const inReview = (): Application => structuredClone(sampleApplications(a => directory.routeFor(a)).find(a => a.id === 'PIR00000102')!);
const asSent = (a: Application): ProposedRoute => a.route.map(stage => ({ steps: stage.steps.map(({ id, role, assignee }) => ({ id, role, assignee })) }));
const taz = { kind: 'person' as const, buPrincipal: 'taz', name: 'Tasmanian Devil' };
const roles = (route: { steps: { role: string }[] }[]) => route.map(stage => stage.steps.map(step => step.role));

describe('a route change', () => {
  it('can reassign, move and remove the steps no one has acted on, and add stages before the final approver', () => {
    const route = asSent(inReview());
    route[0].steps[1].assignee = taz; // reassign the dean's step
    const orReview = route[0].steps.splice(2, 1)[0]; // move the OR staffer review to a stage of its own
    route.splice(1, 0, { steps: [orReview] }, { steps: [{ role: 'Provost', assignee: taz }] });
    const { route: changed, summary } = changedRoute(inReview(), route, LOCKED);
    expect(roles(changed)).toEqual([['Chair or Center Director', 'Dean'], ['OR staffer review'], ['Provost'], ['Final approver']]);
    expect(changed[2].steps[0]).toMatchObject({ id: 'S5', kind: 'review', assignee: taz });
    expect(summary).toBe('1 step added, 1 reassigned, 1 moved, 2 stages added');
  });

  it('gives a new step filled by the Office of Research the OR review kind', () => {
    const route = asSent(inReview());
    route.splice(1, 0, { steps: [{ role: 'Second OR review', assignee: { kind: 'role', role: 'ORStaffer', name: '' } }] });
    expect(changedRoute(inReview(), route, LOCKED).route[1].steps[0]).toMatchObject({ kind: 'or-review', assignee: { name: 'Office of Research' } });
  });

  it('refuses to remove, reassign or move a step whose reviewer has acted', () => {
    const removed = asSent(inReview());
    removed[0].steps.splice(0, 1);
    expect(() => changedRoute(inReview(), removed, LOCKED)).toThrow(/Chair or Center Director has acted: that step can't be removed/);
    const reassigned = asSent(inReview());
    reassigned[0].steps[0].assignee = taz;
    expect(() => changedRoute(inReview(), reassigned, LOCKED)).toThrow(/can't be reassigned/);
    const moved = asSent(inReview());
    const chair = moved[0].steps.splice(0, 1)[0];
    moved.splice(1, 0, { steps: [chair] });
    expect(() => changedRoute(inReview(), moved, LOCKED)).toThrow(/can't be moved/);
  });

  it('keeps completed stages as they are', () => {
    let a = inReview();
    a = applyAction(a, 'endorse', VIEWERS.tweety, {}, context);
    a = applyAction(a, 'endorse', VIEWERS.elmer, {}, context);
    const route = asSent(a);
    route[0].steps.push({ role: 'Provost', assignee: taz });
    expect(() => changedRoute(a, route, LOCKED)).toThrow(/Stage 1 is complete/);
  });

  it('keeps the locked roles, and the final approver alone and last', () => {
    const noDean = asSent(inReview());
    noDean[0].steps.splice(1, 1);
    expect(() => changedRoute(inReview(), noDean, LOCKED)).toThrow(/keeps the Dean/);
    const crowded = asSent(inReview());
    crowded[1].steps.push({ role: 'Provost', assignee: taz });
    expect(() => changedRoute(inReview(), crowded, LOCKED)).toThrow(/alone in the last stage/);
    const untouched = inReview();
    untouched.route[0].steps[0] = { ...untouched.route[0].steps[0], action: undefined, actedBy: undefined, actedAt: undefined };
    expect(() => changedRoute(untouched, [...asSent(untouched)].reverse(), LOCKED)).toThrow(/final approver stays alone/);
  });

  it('refuses steps that are named twice, unknown, or have no one to fill them', () => {
    const twice = asSent(inReview());
    twice[0].steps.push(twice[0].steps[1]);
    expect(() => changedRoute(inReview(), twice, LOCKED)).toThrow(/appears twice/);
    const unknown = asSent(inReview());
    unknown[0].steps[1].id = 'S99';
    expect(() => changedRoute(inReview(), unknown, LOCKED)).toThrow(/No step S99/);
    const nobody = asSent(inReview());
    nobody[0].steps.push({ role: 'Provost', assignee: { kind: 'unassigned', name: '' } });
    expect(() => changedRoute(inReview(), nobody, LOCKED)).toThrow(/choose who fills it/);
    expect(() => changedRoute(inReview(), undefined, LOCKED)).toThrow(/new route is required/);
  });

  it('can leave a step unassigned that already was, or assign someone to it', () => {
    const a = inReview();
    a.route[0].steps[1].assignee = { kind: 'unassigned', name: 'No one in the directory' };
    expect(changedRoute(a, asSent(a), LOCKED).summary).toBe('no change to the steps');
    const assigned = asSent(a);
    assigned[0].steps[1].assignee = taz;
    expect(changedRoute(a, assigned, LOCKED).summary).toBe('1 reassigned');
  });
});

describe('swapping in another plate', () => {
  it('keeps the steps already acted on in the open stage, and follows them with the plate\'s other steps', () => {
    const a = inReview();
    const proposal = routeFromPlate(a, directory.routeForPlate(a, 'one-at-a-time')!);
    // The chair (endorsed) stays in stage 1; the plate's dean and OR review follow, one stage each; the final approver stays last
    expect(roles(proposal)).toEqual([['Chair or Center Director'], ['Dean'], ['OR staffer review'], ['Final approver']]);
    expect(proposal[0].steps[0].id).toBe(a.route[0].steps[0].id);
    expect(proposal[1].steps[0].id).toBeUndefined();
    expect(proposal[3].steps[0].id).toBe(a.route[1].steps[0].id);
    // And the proposal is a valid route change
    const { summary } = changedRoute(a, proposal, LOCKED);
    expect(summary).toBe('2 steps added, 2 removed, 2 stages added');
  });

  it('adds the plate\'s extra roles', () => {
    const a = inReview();
    const proposal = routeFromPlate(a, directory.routeForPlate(a, 'with-provost')!);
    expect(roles(proposal)).toEqual([['Chair or Center Director'], ['Dean', 'OR staffer review'], ['Provost'], ['Final approver']]);
    expect(proposal[2].steps[0].assignee).toMatchObject({ name: 'Tasmanian Devil' });
  });
});

describe('conflict of interest in a route change', () => {
  it('refuses to give the applicant a step on their own application', () => {
    const a = inReview();
    const roadrunner = { kind: 'person' as const, buPrincipal: 'roadrunner', name: 'Road Runner' };
    const reassigned = asSent(a);
    reassigned[0].steps[1].assignee = roadrunner;
    expect(() => changedRoute(a, reassigned, LOCKED)).toThrow(/applicant can't review their own application/);
    const added = asSent(a);
    added.splice(1, 0, { steps: [{ role: 'Provost', assignee: roadrunner }] });
    expect(() => changedRoute(a, added, LOCKED)).toThrow(/applicant can't review/);
  });
});
