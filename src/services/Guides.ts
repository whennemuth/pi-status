/**
 * Which guides the "Your role" page shows (PLAN.md, Phase 0.5): one per role the user holds (the impersonated person's
 * while impersonating), most capable role first, then the overview of how PI status works.
 */
import type { ConvertedGuide } from '../platform/services/Markdown';

/** The overview everyone sees: public/guides/overview.md */
export const OVERVIEW_GUIDE = 'overview';

/** Each role's guide: public/guides/<name>.md */
export const ROLE_GUIDES: Record<string, string> = {
  Preparer: 'preparer',
  StatusViewer: 'status-viewer',
  Submitter: 'submitter',
  Reviewer: 'reviewer',
  FinalApprover: 'final-approver',
  ORStaffer: 'or-staffer',
  Admin: 'admin'
};

/** A guide as the page shows it: a tab and its content */
export type GuideTab = { id: string; label: string; html: string; first: boolean };

/**
 * The guides for these roles, given in the catalog's order (least to most capable): shown most capable first, then the
 * overview. A role without a guide, or a guide missing from the build, is skipped rather than failing the page.
 */
export const guidesFor = (roleNames: string[], guides: Record<string, ConvertedGuide>): GuideTab[] => {
  const names = [...roleNames].reverse().map(role => ROLE_GUIDES[role]).filter(Boolean);
  return [...new Set([...names, OVERVIEW_GUIDE])]
    .filter(name => guides[name])
    .map((name, i) => ({
      id: name,
      // "Your role: Reviewer" is shown as "Reviewer"; the overview keeps its own title
      label: guides[name].title.replace(/^Your role:\s*/, ''),
      html: guides[name].html,
      first: i === 0
    }));
};
