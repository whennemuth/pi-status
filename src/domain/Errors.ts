/**
 * The error the workflow rules throw: NOT_ALLOWED when the viewer may not do this now, INVALID when what they sent
 * can't be accepted (a reason missing, a date that isn't one, a route change that breaks a rule).
 */
export class WorkflowError extends Error {
  constructor(message: string, readonly code: 'NOT_ALLOWED' | 'INVALID') {
    super(message);
    this.name = 'WorkflowError';
  }
}
