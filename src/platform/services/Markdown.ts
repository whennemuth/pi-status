/**
 * Converts a guide's Markdown to HTML (PLAN.md, Phase 0.5), at build time (scripts/BuildTemplates.ts) and, locally, on
 * each page load (TemplateService). Only the text is converted: a ```mermaid block is passed through as its source in
 * `<pre class="mermaid">`, which the official Mermaid.js draws in the browser (public/js/guides.js). The guides are the
 * project's own files, so their HTML is trusted.
 */
import { Marked } from 'marked';

/** A converted guide: its title (the Markdown's first `# ` heading) and its HTML without that heading */
export type ConvertedGuide = { title: string; html: string };

const escapeHtml = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const marked = new Marked({
  gfm: true,
  renderer: {
    code({ text, lang }) {
      // Mermaid reads the element's text, so the source is escaped as text, not interpreted as HTML
      if (lang === 'mermaid') {
        return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
      }
      // Anything else: marked's own rendering
      return false;
    }
  }
});

export const convertGuide = (markdown: string): ConvertedGuide => {
  const normalized = markdown.replace(/\r\n/g, '\n');
  const heading = normalized.match(/^#\s+(.+)$/m);
  const title = heading ? heading[1].trim() : '';
  const body = heading ? normalized.replace(heading[0], '') : normalized;
  const html = (marked.parse(body) as string)
    // Tables in the app's table style, scrolling sideways on a narrow screen
    .replace(/<table>/g, '<div class="table-responsive"><table class="table table-sm data-table guide-table">')
    .replace(/<\/table>/g, '</table></div>');
  return { title, html };
};
