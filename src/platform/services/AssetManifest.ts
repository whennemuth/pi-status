/**
 * The page's inlined assets, shared by TemplateService (which serves them) and scripts/BuildTemplates.ts (which
 * embeds them for the Lambda). Adding a page script means adding it here, in dependency order: a script may use
 * anything defined by those before it, and `app` (which starts everything) comes last.
 */

/** public/js/<name>.js, inlined in this order */
export const SCRIPTS = ['page-state', 'paged-table', 'administration', 'guides', 'applications', 'application', 'prepare', 'status', 'workspace', 'reports', 'configuration', 'app'] as const;

/** public/css/<name>.css, inlined in this order */
export const STYLESHEETS = ['app'] as const;

/** templates/<name>.mustache: the page frame and the sign-in page */
export const TEMPLATES = ['app', 'login'] as const;

export type TemplateName = typeof TEMPLATES[number];

/** An inlined asset, as the page template renders it */
export type InlineAsset = { name: string; code: string };
