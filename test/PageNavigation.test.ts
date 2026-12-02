import { capabilities, camelCaseAction } from '../src/handlers/AppHandler';
import { ACTIONS } from '../src/platform/authorization/Actions';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';
import { DEFAULT_PAGE_GROUPS, PageNavigation } from '../src/platform/handlers/PageNavigation';

const actionsOf = (...roles: string[]) => {
  const catalog = new StaticRoleCatalog();
  return [...new Set(roles.flatMap(name => catalog.getRole(name)!.actions()))];
};

describe('the pages a user sees (PLAN.md A3: the UI omits what the roles do not allow)', () => {
  it('shows a Preparer only Home and Your role, with no empty Administration group', () => {
    const navigation = PageNavigation.forActions(actionsOf('Preparer'));
    expect(navigation.pageIds).toEqual(['home', 'role']);
    expect(navigation.navigationGroups().map(group => group.label)).toEqual([undefined]);
  });

  it('shows an Admin every page', () => {
    const navigation = PageNavigation.forActions(actionsOf('Preparer', 'Admin'));
    expect(navigation.pageIds).toEqual(DEFAULT_PAGE_GROUPS.flatMap(group => group.pages.map(page => page.id)));
  });

  it('falls back to Home when a page the user may not see is requested', () => {
    const navigation = PageNavigation.forActions(actionsOf('Preparer', 'Submitter'));
    expect(navigation.activePage('access')).toBe('home');
    expect(navigation.templateData('access').accessActive).toBeUndefined();
  });

  it('gives every page that needs actions only actions the catalog grants', () => {
    const granted = new Set(new StaticRoleCatalog().listRoles().flatMap(role => role.actions()));
    DEFAULT_PAGE_GROUPS.flatMap(group => group.pages).flatMap(page => page.requires ?? [])
      .forEach(action => expect(granted).toContain(action));
  });
});

describe('what the templates and page scripts may offer', () => {
  it('names each action in camelCase for Mustache', () => {
    expect(camelCaseAction('access:admin')).toBe('accessAdmin');
    expect(camelCaseAction('application:decide')).toBe('applicationDecide');
  });

  it('sets a flag for every action, true only for those held', () => {
    const { can } = capabilities(['access:admin'], false);
    expect(Object.keys(can)).toHaveLength(ACTIONS.length);
    expect(can.accessAdmin).toBe(true);
    expect(can.auditRead).toBe(false);
  });

  it('allows no change while impersonating', () => {
    expect(capabilities(ACTIONS, true).mayChange).toBe(false);
    expect(capabilities(ACTIONS, false).mayChange).toBe(true);
  });
});
