/* Copied from integration-huron-person-fargate/dashboard/src/handlers/PageNavigation.ts; changed: this app's pages. */
/**
 * The app's pages and how the sidebar groups them.
 *
 * Each page is a tab pane in the page frame (templates/app.mustache) (its partial's element id is the page id), shown
 * by the sidebar item of the same id. The server renders one page active: the one the request asks
 * for (`?page=<id>`), else the default. In the browser, a URL fragment (`#<id>`) then takes precedence
 * (`public/js/app.js`), since the server never sees it.
 */
import { Action } from '../authorization/Actions';

export type PageId = 'home' | 'role' | 'prepare' | 'queue' | 'workspace' | 'application' | 'status' | 'reports' | 'configuration' | 'access' | 'audit';

/** A page as the sidebar shows it */
export type PageDefinition = {
  id: PageId;
  label: string;
  /** Font Awesome icon class, e.g. 'fa-search' */
  icon: string;
  /**
   * The actions that make the page useful: it is listed (and rendered) only for a user holding at least one of them
   * (the UI omits what the roles don't allow). Absent: every signed-in user sees it.
   */
  requires?: Action[];
  /** Not listed in the sidebar: reached by links (e.g. one application's page, #application/<id>) */
  hidden?: boolean;
};

/** A sidebar group. A group without a label is listed with no heading (the Overview, at the top) */
export type PageGroupDefinition = {
  label?: string;
  pages: PageDefinition[];
};

/** A sidebar item, as the dashboard template renders it */
export type NavigationItem = PageDefinition & { active: boolean };

/** A sidebar group, as the dashboard template renders it */
export type NavigationGroup = { label?: string; items: NavigationItem[] };

/** One flag per page (`individualActive`, ...), which the page partials use to render themselves shown */
export type PageActiveFlags = Partial<{ [Id in PageId as `${Id}Active`]: boolean }>;

/** The data the dashboard template needs for its sidebar and pages */
export type PageNavigationData = PageActiveFlags & {
  navigation: NavigationGroup[];
  activePage: PageId;
};

/** Each page's partial is templates/partials/<id>-page.mustache (TemplateService) */
export const DEFAULT_PAGE_GROUPS: PageGroupDefinition[] = [
  {
    pages: [
      { id: 'home', label: 'Home', icon: 'fa-house' },
      // The role guides: everyone has at least the implicit Preparer role
      { id: 'role', label: 'Your role', icon: 'fa-circle-info' },
    ]
  },
  {
    label: 'Applications',
    pages: [
      { id: 'prepare', label: 'Prepare', icon: 'fa-file-pen', requires: ['application:prepare'] },
      { id: 'queue', label: 'Queue', icon: 'fa-inbox', requires: ['application:review', 'application:decide', 'application:administer'] },
      { id: 'workspace', label: 'OR workspace', icon: 'fa-briefcase', requires: ['application:administer'] },
      { id: 'application', label: 'Application', icon: 'fa-file-lines', requires: ['application:prepare'], hidden: true },
    ]
  },
  {
    label: 'PI status',
    pages: [
      // Submitters look up the people of their units, to renew their PI status
      { id: 'status', label: 'People', icon: 'fa-id-badge', requires: ['status:read', 'application:administer', 'application:submit'] },
      { id: 'reports', label: 'Reports', icon: 'fa-chart-column', requires: ['reports:read'] },
    ]
  },
  {
    label: 'Administration',
    pages: [
      { id: 'configuration', label: 'Configuration', icon: 'fa-sliders', requires: ['configuration:edit'] },
      { id: 'access', label: 'Access', icon: 'fa-user-shield', requires: ['access:admin'] },
      { id: 'audit', label: 'Audit trail', icon: 'fa-list-check', requires: ['audit:read'] },
    ]
  }
];

export const DEFAULT_PAGE: PageId = 'home';

/** Whether a user holding these actions sees the page */
export const isPageVisible = (page: PageDefinition, actions: readonly Action[]): boolean =>
  !page.requires || page.requires.some(action => actions.includes(action));

export class PageNavigation {

  constructor(
    private readonly groups: PageGroupDefinition[] = DEFAULT_PAGE_GROUPS,
    private readonly defaultPage: PageId = DEFAULT_PAGE
  ) {
    if ( ! this.pageIds.includes(defaultPage)) {
      throw new Error(`The default page "${defaultPage}" is not one of the navigation's pages`);
    }
  }

  /**
   * The navigation of a user holding these actions: only the pages they may see, and no group left empty. The default
   * page is the usual one if they see it, else their first page.
   */
  static forActions(actions: readonly Action[], groups: PageGroupDefinition[] = DEFAULT_PAGE_GROUPS): PageNavigation {
    const visible = groups
      .map(({ label, pages }) => ({ label, pages: pages.filter(page => isPageVisible(page, actions)) }))
      .filter(({ pages }) => pages.length > 0);
    const ids = visible.flatMap(({ pages }) => pages.map(({ id }) => id));
    if (!ids.length) {
      throw new Error('No page is visible to these actions: at least one page must need no action');
    }
    return new PageNavigation(visible, ids.includes(DEFAULT_PAGE) ? DEFAULT_PAGE : ids[0]);
  }

  /** Every page id, in sidebar order */
  public get pageIds(): PageId[] {
    return this.groups.flatMap(({ pages }) => pages.map(({ id }) => id));
  }

  public isPage = (id?: string): id is PageId => {
    return !!id && (this.pageIds as string[]).includes(id);
  }

  /** The requested page if it is one, else the default: an unknown id never leaves every page hidden */
  public activePage = (requested?: string): PageId => {
    return this.isPage(requested) ? requested : this.defaultPage;
  }

  /** The sidebar's groups, with the active page's item marked */
  public navigationGroups = (requested?: string): NavigationGroup[] => {
    const active = this.activePage(requested);
    return this.groups.map(({ label, pages }) => ({
      label,
      items: pages.map(page => ({ ...page, active: page.id === active }))
    }));
  }

  /** The `<page>Active` flags the page partials use */
  public activeFlags = (requested?: string): PageActiveFlags => {
    const active = this.activePage(requested);
    const flags = {} as PageActiveFlags;
    for (const id of this.pageIds) {
      flags[`${id}Active`] = id === active;
    }
    return flags;
  }

  /** Everything the dashboard template needs for the sidebar and the pages */
  public templateData = (requested?: string): PageNavigationData => {
    return {
      ...this.activeFlags(requested),
      navigation: this.navigationGroups(requested),
      activePage: this.activePage(requested)
    };
  }
}
