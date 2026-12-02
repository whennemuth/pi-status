/**
 * Adapted from integration-huron-person-fargate/dashboard/src/services/TemplateService.ts: the asset lists come from
 * AssetManifest instead of being written out per page, and partials are every file in templates/partials.
 *
 * Provides the templates and the inlined CSS and JavaScript: read from the files when running locally (so a change
 * shows on the next page load), from the constants scripts/BuildTemplates.ts generates when running in Lambda.
 */
import { readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { isRunningInLambda } from '../Utils';
import { InlineAsset, SCRIPTS, STYLESHEETS, TemplateName } from './AssetManifest';

const ROOT = join(__dirname, '../../..');

/** What BuildTemplates writes into src/handlers/TemplateConstants.ts */
type TemplateConstants = {
  TEMPLATES: Record<TemplateName, string>;
  TEMPLATE_PARTIALS: Record<string, string>;
  CSS_ASSETS: Record<string, string>;
  JS_ASSETS: Record<string, string>;
};

const constants = (): TemplateConstants => require('../../handlers/TemplateConstants') as TemplateConstants;

const read = (...path: string[]): string => readFileSync(join(ROOT, ...path), 'utf-8');

export class TemplateService {

  /** A page template: `app` (the frame every page is shown in) or `login` */
  static getTemplate(name: TemplateName): string {
    return isRunningInLambda() ? constants().TEMPLATES[name] : read('templates', `${name}.mustache`);
  }

  /** Every partial in templates/partials, by file name without its extension */
  static getPartials(): Record<string, string> {
    if (isRunningInLambda()) {
      return constants().TEMPLATE_PARTIALS;
    }
    const directory = join(ROOT, 'templates', 'partials');
    return Object.fromEntries(readdirSync(directory)
      .filter(file => file.endsWith('.mustache'))
      .map(file => [file.replace(/\.mustache$/, ''), readFileSync(join(directory, file), 'utf-8')]));
  }

  /** The stylesheets, in AssetManifest's order */
  static getStyles(): InlineAsset[] {
    const css = isRunningInLambda() ? constants().CSS_ASSETS : undefined;
    return STYLESHEETS.map(name => ({ name, code: css ? css[name] ?? '' : read('public', 'css', `${name}.css`) }));
  }

  /** The page scripts, in AssetManifest's (dependency) order */
  static getScripts(): InlineAsset[] {
    const js = isRunningInLambda() ? constants().JS_ASSETS : undefined;
    return SCRIPTS.map(name => ({ name, code: js ? js[name] ?? '' : read('public', 'js', `${name}.js`) }));
  }
}
