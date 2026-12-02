import { Grant, currentGrant, huronRecord, reminderBucket, shownState } from '../src/domain/Grant';

const grant = (overrides: Partial<Grant> = {}): Grant => ({
  id: 'G1', buid: 'U1', applicationId: 'PIR1', approvalType: 'blanket', effectiveDate: '2026-01-01', expirationDate: '2030-12-31',
  conditions: [], state: 'Active', huron: { state: 'written' }, ...overrides
});

describe('PI status as it shows', () => {
  it('is active, approaching within the first reminder, then expired after its last day', () => {
    expect(shownState(grant(), '2030-01-01')).toBe('Active');
    expect(shownState(grant(), '2030-10-15')).toBe('Approaching');
    expect(shownState(grant(), '2030-12-31')).toBe('Approaching');
    expect(shownState(grant(), '2031-01-01')).toBe('Expired');
  });

  it('shows revoked and renewed as they were stored', () => {
    expect(shownState(grant({ state: 'Revoked' }), '2027-01-01')).toBe('Revoked');
    expect(shownState(grant({ state: 'Renewed' }), '2031-06-01')).toBe('Renewed');
  });

  it('falls in the smallest reminder window', () => {
    expect(reminderBucket(20)).toBe(30);
    expect(reminderBucket(45)).toBe(60);
    expect(reminderBucket(80)).toBe(90);
    expect(reminderBucket(120)).toBeUndefined();
    expect(reminderBucket(-1)).toBeUndefined();
  });

  it('is the latest grant', () => {
    expect(currentGrant([grant({ id: 'old', effectiveDate: '2021-01-01' }), grant({ id: 'new' })])?.id).toBe('new');
  });

  it('writes only the authorization to Huron', () => {
    expect(huronRecord(grant({ conditions: ['Named project'] }), '2031-02-01')).toEqual({
      status: 'expired', effectiveDate: '2026-01-01', expirationDate: '2030-12-31', requestNumber: 'PIR1', approvalType: 'blanket', conditions: ['Named project']
    });
  });
});
