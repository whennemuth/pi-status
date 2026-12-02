import { Application } from '../src/domain/Application';
import { checkNewApplication, newDraft, notFoundPrecheck, renewalDraft, submissionProblems } from '../src/domain/Drafts';
import { applyChanges } from '../src/domain/Workflow';
import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineDirectory } from '../src/services/offline/OfflineServices';
import { PEOPLE, UNITS, sampleApplications, sampleDecided } from '../src/services/offline/SampleData';
import { VIEWERS, viewer } from './SampleViewers';

const directory = new OfflineDirectory(new OfflineConfiguration());
const NOW = new Date('2026-12-01T12:00:00Z');
const person = (buPrincipal: string) => {
  const { roles, percentTime, about, ...p } = PEOPLE.find(x => x.buPrincipal === buPrincipal)!;
  return p;
};
/** Wile E. Coyote's draft, prepared by Marvin and sent to the Gadgetry submitters */
const draft = (): Application => structuredClone(sampleApplications(a => directory.routeFor(a)).find(a => a.id === 'PIR00000101')!);
const edit = (a: Application, who: keyof typeof VIEWERS, changes: Parameters<typeof applyChanges>[1]) => applyChanges(a, changes, VIEWERS[who], NOW);

describe('starting an application', () => {
  it('is for anyone signed in, for someone else; for oneself only as a submitter', () => {
    expect(() => checkNewApplication({ kind: 'found', applicant: person('wile') }, VIEWERS.marvin)).not.toThrow();
    expect(() => checkNewApplication({ kind: 'found', applicant: person('marvin') }, VIEWERS.marvin)).toThrow(/Prepare for Myself/);
    expect(() => checkNewApplication({ kind: 'myself', applicant: person('marvin') }, VIEWERS.marvin)).toThrow(/Only a submitter/);
    expect(() => checkNewApplication({ kind: 'myself', applicant: person('petunia') }, VIEWERS.petunia)).not.toThrow();
    expect(() => checkNewApplication({ kind: 'myself', applicant: person('porky') }, VIEWERS.petunia)).toThrow(/your own record/);
    expect(() => checkNewApplication({ kind: 'found', applicant: person('wile') }, viewer('marvin', [], true))).toThrow(/impersonating/);
  });

  it('for someone not in the records needs their details and why, and is a future faculty member to be confirmed', () => {
    const missing = { kind: 'not-found' as const, name: 'Marc Antony', email: 'marc@example.edu', unit: 'ANIM', explanation: ' ' };
    expect(() => checkNewApplication(missing, VIEWERS.marvin)).toThrow(/explanation/);
    expect(() => checkNewApplication({ ...missing, explanation: 'Starts July 1', email: 'marc' }, VIEWERS.marvin)).toThrow(/email/);
    expect(notFoundPrecheck(' Starts July 1 ', 'marvin')).toMatchObject({ class: 'not-found', category: 'future-faculty', dispute: { explanation: 'Starts July 1', by: 'marvin' } });
  });

  it('fills Section 1 from the person\'s records, and makes postdocs and lecturers one-time', () => {
    const unit = UNITS.find(u => u.code === 'ANIM')!;
    const a = newDraft({ id: 'PIR1', applicant: person('roadrunner'), precheck: { class: 'with-approval', category: 'postdoc', basis: 'x' }, unit, preparer: 'porky', now: NOW.toISOString() });
    expect(a).toMatchObject({ status: 'Draft', category: 'postdoc', approvalType: 'one-time', sentToSubmitters: false, formVersion: 1 });
    expect(a.answers).toMatchObject({ applicantName: 'Road Runner', department: 'Department of Animation', school: 'College of Cartoon Arts', approvalType: 'one-time' });
    expect(a.events).toEqual([{ at: NOW.toISOString(), actor: 'porky', what: 'started the draft', detail: 'pre-check: x' }]);
  });
});

describe('a renewal', () => {
  it('carries the last application\'s answers, but not its project end date or the applicant\'s old details', () => {
    const last = sampleDecided(a => directory.routeFor(a)).find(a => a.id === 'PIR00000090')!; // Wile E. Coyote, one-time
    const unit = UNITS.find(u => u.code === 'GADG')!;
    const fresh = newDraft({ id: 'PIR2', applicant: { ...person('wile'), title: 'Principal Research Scholar' }, precheck: last.precheck, unit, preparer: 'petunia', now: NOW.toISOString() });
    const renewal = renewalDraft(fresh, last, 'G00000090');
    expect(renewal).toMatchObject({ renews: 'G00000090', approvalType: 'one-time', category: 'research-scholar' });
    expect(renewal.answers).toMatchObject({ projectTitle: 'Rocket-powered roller skates', supervisorName: 'Daffy Duck', title: 'Principal Research Scholar' });
    expect(renewal.answers.projectEndDate).toBeUndefined();
    expect(renewal.events[0].detail).toBe('renewing G00000090, from PIR00000090');
  });
});

describe('what stops submission', () => {
  it('is a missing category, missing or invalid answers, the CV and the letter', () => {
    const a = draft();
    a.category = undefined;
    a.answers.supervisorEmail = 'not an email';
    expect(submissionProblems(a)).toEqual(['Category', 'Supervisor/Mentor email: not an email address', 'Updated CV', 'Letter of recommendation']);
  });
});

describe('editing', () => {
  it('is for the preparer and the unit\'s submitters, and records what changed', () => {
    const a = edit(draft(), 'marvin', { answers: { supervisorName: 'Bugs Bunny' } });
    expect(a.answers.supervisorName).toBe('Bugs Bunny');
    expect(a.events[a.events.length - 1]).toMatchObject({ actor: 'marvin', what: 'edited it', detail: 'answers' });
    expect(() => edit(draft(), 'hector', { answers: { supervisorName: 'x' } })).toThrow(/can't edit/);
    expect(() => edit(draft(), 'porky', { answers: { supervisorName: 'x' } })).toThrow(/can't edit/);
  });

  it('records nothing when nothing changed', () => {
    const before = draft();
    expect(edit(before, 'marvin', { answers: { supervisorName: before.answers.supervisorName } }).events).toEqual(before.events);
  });

  it('keeps the fields filled from the person\'s records, and refuses answers the form doesn\'t accept', () => {
    expect(() => edit(draft(), 'marvin', { answers: { applicantName: 'Someone Else' } })).toThrow(/comes from the person's records/);
    expect(() => edit(draft(), 'marvin', { answers: { applicantName: 'Wile E. Coyote' } })).not.toThrow();
    expect(() => edit(draft(), 'marvin', { answers: { c1: 'maybe' } })).toThrow(/yes or no/);
    expect(() => edit(draft(), 'marvin', { answers: { deadline: '2027-13-01' } })).toThrow(/not a date/);
    expect(() => edit(draft(), 'marvin', { answers: { favouriteColor: 'blue' } })).toThrow(/no field "favouriteColor"/);
  });

  it('keeps postdocs and lecturers one-time', () => {
    expect(() => edit(draft(), 'marvin', { category: 'lecturer' })).toThrow(/one-time/);
    const a = edit(draft(), 'marvin', { category: 'lecturer', answers: { approvalType: 'one-time' } });
    expect(a).toMatchObject({ category: 'lecturer', approvalType: 'one-time' });
  });

  it('keeps someone not in the records a future faculty member', () => {
    const a = draft();
    a.precheck = notFoundPrecheck('Starts July 1', 'marvin');
    expect(() => edit(a, 'marvin', { category: 'lecturer' })).toThrow(/future start date/);
  });

  it('leaves the letter to the department: a unit submitter, or the chair or director', () => {
    expect(() => edit(draft(), 'marvin', { attach: [{ kind: 'letter', name: 'letter.pdf' }] })).toThrow(/attached by the department/);
    const byChair = edit(draft(), 'hector', { attach: [{ kind: 'letter', name: 'letter.pdf' }] });
    expect(byChair.attachments).toEqual([expect.objectContaining({ kind: 'letter', uploadedBy: 'hector', version: 1 })]);
    // The chair may attach the letter, but not edit the rest
    expect(() => edit(draft(), 'hector', { attach: [{ kind: 'cv', name: 'cv.pdf' }] })).toThrow(/can't edit/);
    const replaced = edit(byChair, 'petunia', { attach: [{ kind: 'letter', name: 'letter v2.pdf' }] });
    expect(replaced.attachments.map(f => [f.name, f.version])).toEqual([['letter.pdf', 1], ['letter v2.pdf', 2]]);
    expect(() => edit(draft(), 'marvin', { attach: [{ kind: 'cv', name: ' ' }] })).toThrow(/needs a name/);
  });

  it('lets a "not eligible" result be disputed, and disputed again after an OR staffer rejects the dispute', () => {
    const a = draft();
    a.precheck = { class: 'not-eligible', basis: 'Visiting Scholar' };
    const disputed = edit(a, 'marvin', { dispute: 'His appointment changed in June' });
    expect(disputed.precheck.dispute).toEqual({ explanation: 'His appointment changed in June', by: 'marvin' });
    expect(() => edit(disputed, 'marvin', { dispute: 'Again' })).toThrow(/waiting for an OR staffer/);
    disputed.precheck.dispute = { ...disputed.precheck.dispute!, rejectedBy: 'elmer', rejection: 'Still visiting' };
    expect(edit(disputed, 'marvin', { dispute: 'Here is his new contract' }).precheck.dispute).toEqual({ explanation: 'Here is his new contract', by: 'marvin' });
    expect(() => edit(draft(), 'marvin', { dispute: 'x' })).toThrow(/Only a "not eligible" result/);
  });
});
