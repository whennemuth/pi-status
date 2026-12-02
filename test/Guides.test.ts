import { readdirSync } from 'fs';
import { StaticRoleCatalog } from '../src/platform/authorization/RoleCatalog';
import { convertGuide } from '../src/platform/services/Markdown';
import { GUIDES_DIRECTORY, NOT_GUIDES, TemplateService } from '../src/platform/services/TemplateService';
import { guidesFor, OVERVIEW_GUIDE, ROLE_GUIDES } from '../src/services/Guides';

describe('converting a guide', () => {
  const { title, html } = convertGuide([
    '# Your role: Example',
    '',
    'Some **text**.',
    '',
    '```mermaid',
    'flowchart TD',
    '  a["A <b>"] --> b',
    '```',
    '',
    '| A | B |',
    '|---|---|',
    '| 1 | 2 |'
  ].join('\n'));

  it('takes the first heading as the title, and leaves it out of the HTML', () => {
    expect(title).toBe('Your role: Example');
    expect(html).not.toContain('<h1');
    expect(html).toContain('<strong>text</strong>');
  });

  it('leaves a Mermaid block as its source, escaped, for the browser to draw', () => {
    expect(html).toContain('<pre class="mermaid">flowchart TD\n  a["A &lt;b&gt;"] --&gt; b</pre>');
  });

  it('gives tables the app\'s table style', () => {
    expect(html).toContain('<div class="table-responsive"><table class="table table-sm data-table guide-table">');
  });
});

describe('the role guides', () => {
  const files = readdirSync(GUIDES_DIRECTORY)
    .filter(file => file.endsWith('.md') && !NOT_GUIDES.includes(file))
    .map(file => file.replace(/\.md$/, ''));

  it('has a guide for every role in the catalog, and no guide no role uses', () => {
    const roles = new StaticRoleCatalog().listRoles().map(role => role.name);
    expect(Object.keys(ROLE_GUIDES).sort()).toEqual([...roles].sort());
    expect([...Object.values(ROLE_GUIDES), OVERVIEW_GUIDE].sort()).toEqual([...files].sort());
  });

  it('converts every guide, each with a title and its diagrams left for the browser', () => {
    const guides = TemplateService.convertGuides();
    Object.values(guides).forEach(({ title, html }) => {
      expect(title).toBeTruthy();
      expect(html).not.toContain('```');
    });
    expect(Object.values(guides).some(({ html }) => html.includes('<pre class="mermaid">'))).toBe(true);
  });

  it('shows the most capable role first, then the overview', () => {
    const guides = TemplateService.convertGuides();
    const tabs = guidesFor(['Preparer', 'Submitter', 'Admin'], guides);
    expect(tabs.map(tab => tab.id)).toEqual(['admin', 'submitter', 'preparer', 'overview']);
    expect(tabs.map(tab => tab.label)).toEqual(['Admin', 'Submitter', 'Preparer', 'How PI status works']);
    expect(tabs.filter(tab => tab.first).map(tab => tab.id)).toEqual(['admin']);
  });

  it('shows only the overview to someone with no role (public mode)', () => {
    expect(guidesFor([], TemplateService.convertGuides()).map(tab => tab.id)).toEqual(['overview']);
  });
});
