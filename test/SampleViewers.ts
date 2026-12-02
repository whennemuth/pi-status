/**
 * Viewers as the handler builds them (ApplicationRoutes.viewerOf), for the sample people: their roles' actions (with the
 * implicit Preparer), and from the sample approver directory the units they submit for or chair and whom they're a
 * delegate for. Not a test file: the tests import it.
 */
import { Viewer } from '../src/domain/Access';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';
import { SAMPLE_DIRECTORY } from '../src/services/offline/SampleData';

const catalog = new StaticRoleCatalog();

export const viewer = (buPrincipal: string, roles: string[], impersonating = false): Viewer => {
  const delegateFor = SAMPLE_DIRECTORY.delegations.filter(d => d.delegate === buPrincipal).map(d => d.for);
  return {
    buPrincipal,
    actions: [...new Set(['Preparer', ...roles].flatMap(name => catalog.getRole(name)!.actions()))],
    submitterFor: SAMPLE_DIRECTORY.entries.filter(e => e.role === 'submitter' && e.buPrincipal === buPrincipal).map(e => e.org),
    delegateFor,
    chairFor: SAMPLE_DIRECTORY.entries.filter(e => e.role === 'chair' && [buPrincipal, ...delegateFor].includes(e.buPrincipal)).map(e => e.org),
    impersonating
  };
};

/** The sample people the tests act as, with their sample roles */
export const VIEWERS = {
  marvin: viewer('marvin', []),
  porky: viewer('porky', ['Submitter']),
  petunia: viewer('petunia', ['Submitter']),
  daffy: viewer('daffy', ['Reviewer']),
  hector: viewer('hector', ['Reviewer']),
  tweety: viewer('tweety', ['Reviewer']),
  sylvester: viewer('sylvester', ['Reviewer']),
  henery: viewer('henery', ['Reviewer']),
  taz: viewer('taz', ['Reviewer']),
  elmer: viewer('elmer', ['ORStaffer']),
  yosemite: viewer('yosemite', ['FinalApprover']),
  foghorn: viewer('foghorn', ['StatusViewer'])
};
