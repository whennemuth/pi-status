/** The small rule modules: stages, conditions, durations, the form, and who sees which applications */
import { Application } from '../src/domain/Application';
import { asSeenBy, relations } from '../src/domain/Access';
import { toCondition, toConditions } from '../src/domain/Conditions';
import { addYears, approvalDates, isIsoDate } from '../src/domain/Durations';
import { FORM_V1, answerProblem, answersOfConcern, fieldsOf, invalidAnswers, missingFields } from '../src/domain/FormDefinition';
import { finalStageOpen, openStageIndex, openStages, stageComplete } from '../src/domain/Stages';
import { OfflineConfiguration } from '../src/services/offline/OfflineConfiguration';
import { OfflineDirectory } from '../src/services/offline/OfflineServices';
import { sampleApplications } from '../src/services/offline/SampleData';
import { VIEWERS } from './SampleViewers';

const directory = new OfflineDirectory(new OfflineConfiguration());
const sample = (id: string): Application => structuredClone(sampleApplications(a => directory.routeFor(a)).find(a => a.id === id)!);

describe('stages', () => {
  it('are complete when every step is endorsed or skipped; the open stage is the first that isn\'t', () => {
    const a = sample('PIR00000102'); // the chair has endorsed; the dean and OR review wait
    expect(stageComplete(a.route[0])).toBe(false);
    expect(openStageIndex(a)).toBe(0);
    a.route[0].steps[1].action = 'endorsed';
    a.route[0].steps[2].skipped = true;
    expect(openStageIndex(a)).toBe(1);
    expect(finalStageOpen(a)).toBe(true);
    a.route[1].steps[0].action = 'endorsed';
    expect(openStageIndex(a)).toBe(a.route.length);
  });

  it('skip the OR staffer review only when it isn\'t needed', () => {
    const a = sample('PIR00000102');
    const recorded: string[] = [];
    openStages(a, () => true, what => recorded.push(what));
    expect(recorded).toEqual([]);
    openStages(a, () => false, what => recorded.push(what));
    expect(recorded).toEqual(['skipped the OR staffer review']);
    expect(a.route[0].steps[2].skipped).toBe(true);
  });
});

describe('conditions', () => {
  it('are trimmed, marked when from the picklist, and kept once', () => {
    expect(toCondition('  Named   project ', ['Named project'])).toEqual({ text: 'Named project', fromPicklist: true });
    expect(toCondition(' ', [])).toBeUndefined();
    expect(toConditions(['a', 'b', 'a', ''], ['b'])).toEqual([{ text: 'a', fromPicklist: false }, { text: 'b', fromPicklist: true }]);
    expect(() => toCondition('x'.repeat(501), [])).toThrow(/at most 500/);
  });
});

describe('durations', () => {
  it('count whole years to the day before the anniversary', () => {
    expect(addYears('2027-01-01', 5)).toBe('2031-12-31');
    expect(addYears('2028-02-29', 1)).toBe('2029-02-28');
    expect(isIsoDate('2027-02-29')).toBe(false);
    expect(isIsoDate('2028-02-29')).toBe(true);
  });

  it('give blanket and emeriti approvals their years, and one-time approvals the project end date', () => {
    const a = sample('PIR00000101');
    const years = { blanketYears: 5, emeritiYears: 1 };
    expect(approvalDates(a, undefined, '2026-12-01', years)).toEqual({ effectiveDate: '2026-12-01', expirationDate: '2031-11-30' });
    expect(approvalDates({ ...a, category: 'emeriti' }, '2027-03-01', '2026-12-01', years).expirationDate).toBe('2028-02-29');
    const oneTime = { ...a, approvalType: 'one-time' as const, answers: { ...a.answers, projectEndDate: '2027-06-30' } };
    expect(approvalDates(oneTime, undefined, '2026-12-01', years).expirationDate).toBe('2027-06-30');
    expect(() => approvalDates({ ...oneTime, answers: {} }, undefined, '2026-12-01', years)).toThrow(/project's end date/);
  });
});

describe('the form', () => {
  it('checks each answer against its field', () => {
    const field = (id: string) => fieldsOf(FORM_V1).get(id)!;
    expect(answerProblem(field('supervisorEmail'), 'daffy@example.edu')).toBeUndefined();
    expect(answerProblem(field('supervisorEmail'), 'daffy')).toMatch(/email/);
    expect(answerProblem(field('percentTime'), '40')).toBeUndefined();
    expect(answerProblem(field('percentTime'), '140')).toMatch(/0 to 100/);
    expect(answerProblem(field('c4'), 'na')).toBeUndefined();
    expect(answerProblem(field('approvalType'), 'forever')).toMatch(/choices/);
    expect(answerProblem(field('supervisorName'), '')).toBeUndefined();
    expect(invalidAnswers(FORM_V1, { nope: 'x' })).toEqual(['The form has no field "nope"']);
  });

  it('requires only the fields that apply to the category and approval type', () => {
    expect(missingFields(FORM_V1, 'postdoc', { approvalType: 'one-time' })).toEqual(expect.arrayContaining(['Applicant hire date', 'Project title']));
    expect(missingFields(FORM_V1, 'research-scholar', { approvalType: 'blanket' })).not.toContain('Applicant hire date');
  });

  it('shows reviewers the criteria whose answers say they aren\'t met', () => {
    const answers = { approvalType: 'blanket', c1: 'no', c2: 'yes', fullRightsElsewhere: 'yes', percentTime: '40' };
    expect(answersOfConcern(FORM_V1, 'faculty-under-50', answers)).toEqual([
      expect.stringMatching(/^The applicant is a paid, full-time employee.*\(answered no\)$/),
      expect.stringMatching(/^Permanent \(50% or more\).*\(answered yes\)$/)
    ]);
    expect(answersOfConcern(FORM_V1, 'research-scholar', answers)).toHaveLength(1);
  });
});

describe('who sees an application', () => {
  it('is its preparer, its unit\'s submitters and chair, its reviewers, the Office of Research and, once submitted, the final approver', () => {
    const draft = sample('PIR00000101'); // Gadgetry, prepared by Marvin, sent to the submitters
    expect(relations(draft, VIEWERS.marvin)).toEqual(['preparer']);
    expect(relations(draft, VIEWERS.petunia)).toEqual(['submitter']);
    expect(relations(draft, VIEWERS.hector)).toEqual(['chair']);
    expect(relations(draft, VIEWERS.elmer)).toEqual(['office of research']);
    expect(relations(draft, VIEWERS.yosemite)).toEqual([]);
    expect(relations(draft, VIEWERS.porky)).toEqual([]);
    expect(relations(draft, VIEWERS.foghorn)).toEqual([]);
    const submitted = sample('PIR00000102'); // Animation, in review
    expect(relations(submitted, VIEWERS.sylvester)).toEqual(['reviewer']);
    expect(relations(submitted, VIEWERS.yosemite)).toEqual(['final approver']);
  });

  it('is only the preparer and the Office of Research for a draft not yet sent', () => {
    const draft = sample('PIR00000101');
    draft.sentToSubmitters = false;
    expect(relations(draft, VIEWERS.petunia)).toEqual([]);
    expect(relations(draft, VIEWERS.hector)).toEqual([]);
    expect(relations(draft, VIEWERS.marvin)).toEqual(['preparer']);
  });
});

describe('what the applicant sees', () => {
  it('is never their letter of recommendation, even when they prepared their own application', () => {
    const own = sample('PIR00000102'); // Road Runner's, with a CV and a letter
    expect(own.attachments.map(f => f.kind)).toEqual(['cv', 'letter']);
    own.applicant = { ...own.applicant, buPrincipal: 'porky' };
    expect(asSeenBy(own, VIEWERS.porky).attachments.map(f => f.kind)).toEqual(['cv']);
    expect(asSeenBy(own, VIEWERS.daffy).attachments.map(f => f.kind)).toEqual(['cv', 'letter']);
  });
});
