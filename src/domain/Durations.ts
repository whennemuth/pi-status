/**
 * How long approved PI status lasts, and the effective-date rules (A6.6):
 * - blanket: a configurable number of years (five by default) from the effective date;
 * - emeriti: a configurable number of years (one by default), following the annual extension-of-service review;
 * - one-time: until the project end date the submitter entered.
 *
 * The effective date defaults to the approval date; the final approver may change it. PI status must end after it
 * starts.
 */
import { Application } from './Application';

export type DurationYears = { blanketYears: number; emeritiYears: number };

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Whether a string is a real calendar date, yyyy-mm-dd */
export const isIsoDate = (value: string | undefined): value is string => {
  if (!value || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

/** The last day of a period of whole years starting on a date: 2027-01-01 plus five years is 2031-12-31 */
export const addYears = (isoDate: string, years: number): string => {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
};

export class DurationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DurationError';
  }
}

/**
 * The effective and expiration dates an approval gives. The effective date is the one chosen, else today; a one-time
 * approval needs a project end date after it.
 */
export const approvalDates = (
  application: Application, chosen: string | undefined, today: string, durations: DurationYears
): { effectiveDate: string; expirationDate: string } => {
  const effectiveDate = chosen?.trim() || today;
  if (!isIsoDate(effectiveDate)) throw new DurationError('The effective date must be a date (yyyy-mm-dd)');
  let expirationDate: string;
  if (application.approvalType === 'one-time') {
    const end = application.answers.projectEndDate;
    if (!isIsoDate(end)) throw new DurationError('A one-time approval needs the project\'s end date');
    expirationDate = end;
  } else {
    expirationDate = addYears(effectiveDate, application.category === 'emeriti' ? durations.emeritiYears : durations.blanketYears);
  }
  if (expirationDate <= effectiveDate) {
    throw new DurationError(`PI status would end (${expirationDate}) before it starts (${effectiveDate}): choose an earlier effective date`);
  }
  return { effectiveDate, expirationDate };
};
