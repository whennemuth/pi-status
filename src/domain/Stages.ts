/**
 * The stages engine: which stage is open, when a stage is complete, and what happens as a stage opens.
 *
 * Reviewers in the open stage act in any order; a stage is complete when every step in it is endorsed (or skipped), and
 * the next stage opens. A decline holds the application in its stage until the declining reviewer retracts it. The
 * final approver is alone in the last stage, which is open only when every earlier stage is complete.
 */
import { Application, RouteStep, Stage } from './Application';

/** Every step endorsed, or skipped */
export const stageComplete = (stage: Stage): boolean => stage.steps.every(step => step.skipped || step.action === 'endorsed');

/** The steps still waiting: not acted on, not skipped */
export const pendingSteps = (steps: RouteStep[]): RouteStep[] => steps.filter(step => !step.action && !step.skipped);

/** The first stage not complete (route.length when every stage is) */
export const openStageIndex = (application: Application): number => {
  const index = application.route.findIndex(stage => !stageComplete(stage));
  return index < 0 ? application.route.length : index;
};

/** The final approver's stage is open: every earlier stage complete, so no decline stands */
export const finalStageOpen = (application: Application): boolean =>
  application.route.length > 0 && openStageIndex(application) === application.route.length - 1;

/** Whether any reviewer's decline stands */
export const declineStands = (application: Application): boolean =>
  application.route.some(stage => stage.steps.some(step => step.action === 'declined'));

/**
 * Whether this application needs the OR staffer review step. A placeholder until the Office of Research supplies the
 * criteria: it always answers yes (A5.7).
 */
export const requiresOrReview = (_application: Application): boolean => true;

/**
 * As stages open, skip the OR staffer review steps the application doesn't need, recording each, and keep going while
 * a skip completes a stage. Called after anything that can open a stage (submission, an endorsement, a route change).
 */
export const openStages = (
  application: Application,
  needsOrReview: (application: Application) => boolean,
  record: (what: string, detail?: string) => void
): void => {
  for (;;) {
    const open = application.route[openStageIndex(application)];
    const skippable = pendingSteps(open?.steps ?? []).filter(step => step.kind === 'or-review');
    if (!skippable.length || needsOrReview(application)) return;
    for (const step of skippable) {
      step.skipped = true;
      record(`skipped the ${step.role}`, 'this application doesn\'t need it');
    }
  }
};
