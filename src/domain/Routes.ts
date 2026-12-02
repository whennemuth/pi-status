/**
 * Changing a route in progress (A5.8). Each application keeps its own copy of its route from submission, so editing a
 * plate later changes nothing in progress. An OR staffer can replace or adjust the steps whose reviewers haven't acted:
 * swap in another plate; add, remove, reassign or move steps between stages; add stages after the open one. A step
 * whose reviewer has acted can't be removed, reassigned or moved, so a decline can't be bypassed by changing the route.
 * The final approver's step stays alone and last. No step goes to the applicant: no one reviews their own application
 * (a conflict-of-interest rule the app adds; the specifications don't state it).
 */
import { Application, Assignee, RouteStep, Stage } from './Application';
import { openStageIndex } from './Stages';

/** A route as an OR staffer proposes it: steps already on it named by id, new ones by role and assignee */
export type ProposedRoute = { steps: { id?: string; role: string; assignee: Assignee }[] }[];

export class RouteError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RouteError';
  }
}

const requireText = (value: string | undefined, what: string): string => {
  if (!value || !value.trim()) throw new RouteError(`${what} is required`);
  return value.trim();
};

/** A step whose reviewer has acted (endorsed or declined), or that was skipped: it stays as it is */
export const hasActed = (step: RouteStep): boolean => !!step.action || !!step.skipped;

const sameAssignee = (a: Assignee, b: Assignee) =>
  a.kind === b.kind && (a.kind === 'person' ? a.buPrincipal === (b as typeof a).buPrincipal : a.kind === 'role' ? a.role === (b as typeof a).role : true);

const checkedAssignee = (assignee: Assignee | undefined, where: string, applicant?: string): Assignee => {
  if (assignee?.kind === 'person' && applicant && assignee.buPrincipal?.trim() === applicant) {
    // Conflict of interest: no one reviews an application about themselves
    throw new RouteError(`${where}: the applicant can't review their own application`);
  }
  if (assignee?.kind === 'person' && assignee.buPrincipal?.trim() && assignee.name?.trim()) {
    return { kind: 'person', buPrincipal: assignee.buPrincipal.trim(), name: assignee.name.trim() };
  }
  if (assignee?.kind === 'role' && (assignee.role === 'ORStaffer' || assignee.role === 'FinalApprover')) {
    return { kind: 'role', role: assignee.role, name: assignee.role === 'ORStaffer' ? 'Office of Research' : 'Vice President and Associate Provost for Research' };
  }
  throw new RouteError(`${where}: choose who fills it`);
};

/**
 * A route change, checked: only the steps whose reviewers haven't acted can be removed, reassigned or moved, so a
 * decline can't be bypassed by changing the route; no step goes to the applicant (no one reviews their own case);
 * completed stages stay as they are; the roles every route keeps stay on it; the final approver stays alone in the last
 * stage.
 */
export const changedRoute = (
  application: Application, proposed: ProposedRoute | undefined, lockedRoles: string[]
): { route: Stage[]; summary: string } => {
  if (!Array.isArray(proposed)) throw new RouteError('The new route is required');
  const old = application.route;
  const open = openStageIndex(application);
  const oldSteps = new Map(old.flatMap((stage, index) => stage.steps.map(step => [step.id, { step, index }] as const)));
  const acted = hasActed;
  let next = Math.max(0, ...[...oldSteps.keys()].map(id => Number(id.replace(/\D/g, '')) || 0));
  const counts = { added: 0, removed: 0, reassigned: 0, moved: 0 };
  const seen = new Set<string>();

  const route: Stage[] = proposed
    .map(stage => ({
      steps: (Array.isArray(stage?.steps) ? stage.steps : []).map((proposedStep): RouteStep => {
        const existing = proposedStep.id ? oldSteps.get(proposedStep.id) : undefined;
        if (proposedStep.id && !existing) throw new RouteError(`No step ${proposedStep.id} on this route`);
        if (existing) {
          if (seen.has(existing.step.id)) throw new RouteError(`The ${existing.step.role} step appears twice`);
          seen.add(existing.step.id);
          if (acted(existing.step)) {
            if (!sameAssignee(existing.step.assignee, proposedStep.assignee)) {
              throw new RouteError(`The ${existing.step.role} has acted: that step can't be reassigned`);
            }
            return existing.step;
          }
          const keepUnassigned = existing.step.assignee.kind === 'unassigned' && proposedStep.assignee?.kind === 'unassigned';
          const assignee = keepUnassigned ? existing.step.assignee : checkedAssignee(proposedStep.assignee, `The ${existing.step.role} step`, application.applicant.buPrincipal);
          if (!sameAssignee(existing.step.assignee, assignee)) counts.reassigned++;
          return { ...existing.step, assignee };
        }
        const role = requireText(proposedStep.role, 'A new step\'s role');
        const assignee = checkedAssignee(proposedStep.assignee, `The new ${role} step`, application.applicant.buPrincipal);
        counts.added++;
        return { id: `S${++next}`, role, kind: assignee.kind === 'role' && assignee.role === 'ORStaffer' ? 'or-review' : 'review', assignee };
      })
    }))
    .filter(stage => stage.steps.length > 0);

  const indexOf = (id: string) => route.findIndex(stage => stage.steps.some(step => step.id === id));
  for (const [id, { step, index }] of oldSteps) {
    const now = indexOf(id);
    if (now < 0) {
      if (acted(step)) throw new RouteError(`The ${step.role} has acted: that step can't be removed`);
      counts.removed++;
    } else if (now !== index) {
      if (acted(step)) throw new RouteError(`The ${step.role} has acted: that step can't be moved`);
      // The final approver's step follows the stages added before it: always last, never moved
      if (step.kind !== 'decision') counts.moved++;
    }
  }
  for (let i = 0; i < open && i < old.length; i++) {
    const ids = (stage?: Stage) => (stage?.steps ?? []).map(step => step.id).sort().join(',');
    if (ids(old[i]) !== ids(route[i])) throw new RouteError(`Stage ${i + 1} is complete: it can't change`);
  }
  const finalStep = old[old.length - 1]?.steps.find(step => step.kind === 'decision');
  const last = route[route.length - 1];
  if (!finalStep || !last || last.steps.length !== 1 || last.steps[0].id !== finalStep.id
      || route.slice(0, -1).some(stage => stage.steps.some(step => step.kind === 'decision'))) {
    throw new RouteError('The final approver stays alone in the last stage');
  }
  for (const role of lockedRoles) {
    const had = old.some(stage => stage.steps.some(step => step.role === role));
    if (had && !route.some(stage => stage.steps.some(step => step.role === role))) {
      throw new RouteError(`Every route keeps the ${role}`);
    }
  }
  const stagesAdded = Math.max(0, route.length - old.length);
  const summary = [
    counts.added && `${counts.added} step${counts.added > 1 ? 's' : ''} added`,
    counts.removed && `${counts.removed} removed`,
    counts.reassigned && `${counts.reassigned} reassigned`,
    counts.moved && `${counts.moved} moved`,
    stagesAdded && `${stagesAdded} stage${stagesAdded > 1 ? 's' : ''} added`
  ].filter(Boolean).join(', ') || 'no change to the steps';
  return { route, summary };
};

/**
 * The route a plate would give, merged into the application's route as a proposal the OR staffer can still adjust:
 * completed stages stay; steps already acted on in the open stage stay in it; the plate's other steps follow, without
 * the roles already kept; the final approver's step stays last. The plate's route is filled for this application as
 * submission would fill it.
 */
export const routeFromPlate = (application: Application, plateRoute: Stage[]): ProposedRoute => {
  const old = application.route;
  const open = openStageIndex(application);
  const asProposed = (step: RouteStep) => ({ id: step.id, role: step.role, assignee: step.assignee });
  const kept: ProposedRoute = old.slice(0, Math.min(open, old.length - 1)).map(stage => ({ steps: stage.steps.map(asProposed) }));
  const actedInOpen = open < old.length - 1 ? old[open].steps.filter(hasActed).map(asProposed) : [];
  if (actedInOpen.length) kept.push({ steps: actedInOpen });
  const keptRoles = new Set(kept.flatMap(stage => stage.steps.map(step => step.role)));
  const fresh: ProposedRoute = plateRoute
    .filter(stage => !stage.steps.some(step => step.kind === 'decision'))
    .map(stage => ({ steps: stage.steps.filter(step => !keptRoles.has(step.role)).map(({ role, assignee }) => ({ role, assignee })) }))
    .filter(stage => stage.steps.length > 0);
  const finalStep = old[old.length - 1].steps.find(step => step.kind === 'decision')!;
  return [...kept, ...fresh, { steps: [asProposed(finalStep)] }];
};
