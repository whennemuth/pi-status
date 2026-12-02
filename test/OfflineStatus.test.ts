import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineApplications, OfflineDirectory, OfflinePeople } from '../src/services/offline/OfflineServices';
import { OfflineReports, OfflineStatus } from '../src/services/offline/OfflineStatus';
import { PEOPLE } from '../src/services/offline/SampleData';
import { viewer } from './SampleViewers';

const buid = (buPrincipal: string) => PEOPLE.find(p => p.buPrincipal === buPrincipal)!.buid;

const services = () => {
  const configuration = new OfflineConfiguration();
  const directory = new OfflineDirectory(configuration);
  const people = new OfflinePeople(configuration);
  const applications = new OfflineApplications(directory, people, configuration);
  const status = new OfflineStatus(applications, people, directory, configuration);
  return { configuration, applications, status, reports: new OfflineReports(applications, status, configuration) };
};

describe('PI status', () => {
  it('lets a submitter look up only the people of the units they submit for', async () => {
    const { status } = services();
    const petunia = viewer('petunia', ['Submitter']);
    expect((await status.search('wolf', petunia)).map(p => p.name)).toEqual(['Ralph Wolf']);
    expect(await status.search('cecil', petunia)).toEqual([]);
    await expect(status.person(buid('cecil'), petunia)).rejects.toThrow(/whose status you may see/);
    expect((await status.search('cecil', viewer('foghorn', ['StatusViewer']))).length).toBe(1);
  });

  it('offers renewal when expiration approaches, to the unit\'s submitters, and fills the new draft from the last one', async () => {
    const { status } = services();
    const petunia = viewer('petunia', ['Submitter']);
    const ralph = await status.person(buid('ralph'), petunia);
    expect(ralph.current?.shown).toBe('Approaching');
    expect(ralph.allowed).toEqual(['renew']);
    const draft = await status.renew(buid('ralph'), petunia);
    expect(draft.application).toMatchObject({ status: 'Draft', renews: ralph.current!.id, category: 'research-scholar', approvalType: 'blanket' });
    // One renewal at a time
    expect((await status.person(buid('ralph'), petunia)).allowed).toEqual([]);
  });

  it('lets only the Office of Research revoke, with a reason, and nothing while impersonating', async () => {
    const { status } = services();
    const elmer = viewer('elmer', ['ORStaffer']);
    expect((await status.person(buid('cecil'), viewer('foghorn', ['StatusViewer']))).allowed).toEqual([]);
    expect((await status.person(buid('cecil'), viewer('elmer', ['ORStaffer'], true))).allowed).toEqual([]);
    await expect(status.revoke(buid('cecil'), ' ', elmer)).rejects.toThrow(/reason/);
    const revoked = await status.revoke(buid('cecil'), 'Appointment ended', elmer);
    expect(revoked.headline.label).toBe('Revoked');
    expect(revoked.huron?.status).toBe('revoked');
  });

  it('creates PI status when an application is approved, and sends the decision', async () => {
    const { applications, status, configuration } = services();
    const yosemite = viewer('yosemite', ['FinalApprover']);
    await applications.act('PIR00000103', 'approve', {}, yosemite);
    const speedy = await status.person(buid('speedy'), yosemite);
    expect(speedy.headline.label).toBe('Approved');
    // Speedy isn't in Huron yet: the write waits
    expect(speedy.current?.huron.state).toBe('waiting');
    const sent = await configuration.notifications.list();
    expect(sent[0]).toMatchObject({ template: 'decision', to: ['speedy@example.edu', 'Petunia Pig'] });
  });
});

describe('the reports', () => {
  it('sort PI status into active, approaching (by reminder window), expired and revoked', async () => {
    const { reports } = services();
    const report = await reports.report(viewer('foghorn', ['StatusViewer']));
    const names = (rows: { name: string }[]) => rows.map(r => r.name).sort();
    expect(names(report.approaching)).toEqual(['Ralph Wolf', 'Sam Sheepdog', 'Witch Hazel']);
    expect(report.approaching.map(r => [r.name, r.bucket]).sort()).toEqual([['Ralph Wolf', 60], ['Sam Sheepdog', 30], ['Witch Hazel', 90]]);
    expect(names(report.expired)).toEqual(['Wile E. Coyote']);
    expect(names(report.revoked)).toEqual(['Beaky Buzzard']);
    // Michigan J. Frog's renewal is current; the renewed grant is history
    expect(names(report.active)).toContain('Michigan J. Frog');
    expect(report.active.filter(r => r.name === 'Michigan J. Frog')).toHaveLength(1);
  });

  it('are refused without reports:read', async () => {
    const { reports } = services();
    await expect(reports.report(viewer('petunia', ['Submitter']))).rejects.toThrow(/reports/);
  });
});

describe('the emails a route change sends', () => {
  it('tell those it puts in the open stage it waits on them, and those it takes off that it no longer does', async () => {
    const { applications, configuration } = services();
    const elmer = viewer('elmer', ['ORStaffer']);
    const view = await applications.get('PIR00000102', elmer);
    const route = view.application.route.map(stage => ({ steps: stage.steps.map(({ id, role, assignee }) => ({ id, role, assignee })) }));
    route[0].steps[1].assignee = { kind: 'person', buPrincipal: 'sylvester', name: 'Sylvester the Cat' };
    await applications.act('PIR00000102', 'change-route', { route, reason: 'The dean is away' }, elmer);
    const sent = (await configuration.notifications.list()).map(n => [n.template, n.to]);
    expect(sent).toEqual(expect.arrayContaining([['removed-from-route', ['Tweety Bird']], ['awaiting', ['Sylvester the Cat']]]));
  });
});
