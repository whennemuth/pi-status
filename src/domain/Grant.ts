/**
 * PI status itself: the grant an approval creates. A person's PI status is their latest grant; earlier ones stay on
 * record. A first cut, written for the mockups.
 *
 *   Active → Approaching expiration → Expired
 *      ↘ Renewed (a new application and grant, linked to the earlier one, which stays intact)
 *      ↘ Revoked (OR staffer, with a reason)
 */
import { ApprovalType, Category } from './Application';

/** What is stored. Approaching expiration and Expired follow from the dates, so they aren't stored */
export type GrantState = 'Active' | 'Renewed' | 'Revoked';

/** What a person's PI status shows as */
export type ShownState = 'Active' | 'Approaching' | 'Expired' | 'Renewed' | 'Revoked';

export type Grant = {
  id: string;
  buid: string;
  /** The application whose approval created it */
  applicationId: string;
  approvalType: ApprovalType;
  category?: Category;
  /** A one-time grant's project */
  project?: string;
  effectiveDate: string;
  /** None only for a grant with no end, which no approval type gives today */
  expirationDate?: string;
  /** Conditions of approval: informational, shown with the status, not tracked */
  conditions: string[];
  state: GrantState;
  revoked?: { by: string; at: string; reason: string };
  /** The grant that renewed this one, and the one this renews */
  renewedBy?: string;
  renews?: string;
  /** Writing it to the person's Huron record */
  huron: HuronSync;
};

export type HuronSync = {
  /** Written, or waiting (the person isn't in Huron yet, or the write failed) */
  state: 'written' | 'waiting';
  lastWrite?: string;
  /** When the write first failed or was first put off: an OR staffer is alerted after a configurable time */
  firstFailure?: string;
  message?: string;
};

/**
 * What goes into the person's Huron record (one customProperties entry): only the authorization. No pending
 * applications and no denial reasons, since anyone who can see the person record in Huron could read them.
 */
export interface HuronPiStatus {
  status: 'approved' | 'expired' | 'renewed' | 'revoked';
  effectiveDate: string;
  expirationDate?: string;
  requestNumber: string;
  approvalType: ApprovalType;
  conditions: string[];
}

const DAY = 86_400_000;

/** Whole days from one date (yyyy-mm-dd) to another; negative when the second is earlier */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to.slice(0, 10)}T00:00:00Z`) - Date.parse(`${from.slice(0, 10)}T00:00:00Z`)) / DAY);

/** How a grant shows today: Approaching within the first reminder (90 days by default), Expired after its last day */
export const shownState = (grant: Grant, today: string, approachingDays = 90): ShownState => {
  if (grant.state !== 'Active') return grant.state;
  if (!grant.expirationDate) return 'Active';
  const left = daysBetween(today, grant.expirationDate);
  if (left < 0) return 'Expired';
  return left <= approachingDays ? 'Approaching' : 'Active';
};

/** The latest grant, which is the person's PI status; undefined when they have none */
export const currentGrant = (grants: Grant[]): Grant | undefined =>
  [...grants].sort((a, b) => b.effectiveDate.localeCompare(a.effectiveDate))[0];

/** The reminder a grant is due for: the smallest reminder window it's inside (30, 60 or 90 days by default) */
export const reminderBucket = (daysLeft: number, reminderDays: number[] = [90, 60, 30]): number | undefined =>
  [...reminderDays].sort((a, b) => a - b).find(days => daysLeft >= 0 && daysLeft <= days);

/** The record written to Huron for a grant */
export const huronRecord = (grant: Grant, today: string): HuronPiStatus => {
  const shown = shownState(grant, today);
  const status = shown === 'Revoked' ? 'revoked' : shown === 'Renewed' ? 'renewed' : shown === 'Expired' ? 'expired' : 'approved';
  return {
    status,
    effectiveDate: grant.effectiveDate,
    ...(grant.expirationDate && { expirationDate: grant.expirationDate }),
    requestNumber: grant.applicationId,
    approvalType: grant.approvalType,
    conditions: grant.conditions
  };
};
