import { Configuration, DEFAULT_BUFFET, choosePlate, classify, fillPlate, validateConfiguration, validatePlate } from '../src/domain/Configuration';
import { OfflineConfiguration, sampleNames } from '../src/services/offline/OfflineConfiguration';
import { ORGANIZATIONS, PEOPLE, samplePrecheck } from '../src/services/offline/SampleData';

const config = (): Configuration => structuredClone(new OfflineConfiguration().current());
const names = sampleNames();
const nameOf = (buPrincipal: string) => names[buPrincipal] ?? buPrincipal;

describe('plates', () => {
  it('keep the locked roles and leave the final approver out of the stages', () => {
    expect(() => validatePlate({ id: 'p', name: 'No dean', stages: [['chair']] }, DEFAULT_BUFFET)).toThrow(/includes the Dean/);
    expect(() => validatePlate({ id: 'p', name: 'Final', stages: [['chair', 'dean'], ['final']] }, DEFAULT_BUFFET)).toThrow(/alone in the last stage/);
    expect(() => validatePlate({ id: 'p', name: 'Twice', stages: [['chair', 'dean'], ['dean']] }, DEFAULT_BUFFET)).toThrow(/twice/);
  });

  it('drop empty stages when saved', () => {
    expect(validatePlate({ id: 'p', name: 'Gaps', stages: [[], ['chair'], [], ['dean']] }, DEFAULT_BUFFET).stages).toEqual([['chair'], ['dean']]);
  });

  it('are filled walking up from the unit: the chair at the department, the dean at the school, the provost at the university', () => {
    const c = config();
    const plate = c.plates.plates.find(p => p.id === 'with-provost')!;
    const route = fillPlate(plate, c, 'ANIM', ORGANIZATIONS, nameOf);
    expect(route.map(stage => stage.steps.map(step => step.assignee.name))).toEqual([
      ['Daffy Duck', 'Tweety Bird', 'Office of Research'], ['Tasmanian Devil'], ['Vice President and Associate Provost for Research']
    ]);
  });

  it('leave a step unassigned when the directory has no one for its role', () => {
    const c = config();
    c.directory.entries = c.directory.entries.filter(e => e.role !== 'chair');
    const route = fillPlate(c.plates.plates[0], c, 'GADG', ORGANIZATIONS, nameOf);
    expect(route[0].steps[0].assignee.kind).toBe('unassigned');
  });
});

describe('pairings', () => {
  it('choose the first matching plate, else the default', () => {
    const c = config();
    expect(choosePlate(c, { category: 'admin-staff', approvalType: 'blanket' }).id).toBe('with-provost');
    expect(choosePlate(c, { category: 'postdoc', approvalType: 'one-time' }).id).toBe('standard');
  });

  it('must match on something', () => {
    const c = config();
    expect(() => validateConfiguration('pairings', [{ id: 'P1', when: {}, plate: 'standard' }], c, ORGANIZATIONS, 'elmer')).toThrow(/matches everything/);
  });
});

describe('the approver directory', () => {
  it('refuses an OR staffer assigning themselves the final approver or VPR role', () => {
    const c = config();
    const directory = { ...c.directory, entries: [...c.directory.entries, { id: 'X', role: 'vpr', org: 'UNIV', buPrincipal: 'elmer' }] };
    expect(() => validateConfiguration('directory', directory, c, ORGANIZATIONS, 'elmer')).toThrow(/yourself/);
    expect(() => validateConfiguration('directory', directory, c, ORGANIZATIONS, 'bugs')).not.toThrow();
  });
});

describe('eligibility rules', () => {
  it('classify the sample people as the policy would', () => {
    const outcome = (buPrincipal: string) => {
      const precheck = samplePrecheck(PEOPLE.find(p => p.buPrincipal === buPrincipal)!);
      return [precheck.class, precheck.category];
    };
    expect(outcome('granny')).toEqual(['automatic', undefined]);
    expect(outcome('pepe')).toEqual(['not-eligible', undefined]);
    expect(outcome('gossamer')).toEqual(['with-approval', 'faculty-under-50']);
    expect(outcome('hazel')).toEqual(['with-approval', 'emeriti']);
    expect(outcome('michigan')).toEqual(['with-approval', 'associate-professor-practice']);
    expect(outcome('roadrunner')).toEqual(['with-approval', 'postdoc']);
  });

  it('leave an unmatched title for the preparer to categorize', () => {
    expect(classify(config().eligibility, 'Juggler', 100)).toMatchObject({ class: 'with-approval', basis: expect.stringMatching(/no eligibility rule/) });
  });

  it('refuse a pattern that is not a regular expression', () => {
    const c = config();
    expect(() => validateConfiguration('eligibility', [{ id: 'E1', pattern: '(', class: 'automatic', explanation: 'x' }], c, ORGANIZATIONS, 'elmer')).toThrow(/valid pattern/);
  });
});

describe('conflict of interest in a filled plate', () => {
  it('leaves a role the applicant fills unassigned, for an OR staffer to assign someone else', () => {
    const c = config();
    const route = fillPlate(c.plates.plates[0], c, 'GADG', ORGANIZATIONS, nameOf, 'hector');
    expect(route[0].steps[0]).toMatchObject({
      role: 'Chair or Center Director',
      assignee: { kind: 'unassigned', name: 'Hector the Bulldog is the applicant: an OR staffer assigns someone else' }
    });
    expect(route[0].steps[1].assignee).toMatchObject({ kind: 'person', buPrincipal: 'henery' });
  });
});
