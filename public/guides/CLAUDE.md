# public/guides: memory

The Your role page's content. Conventions and the diagram palette are in the README ("Role guides", "Diagram colors").

- **Every `.md` file here becomes a guide** except those in `TemplateService.NOT_GUIDES` (this file, a README).
- **A role guide's title is `# Your role: <Role>`;** the tab label drops "Your role: ".
- **Update a role's guide in the same change as its work.** The pages the guides name are the sidebar's (Prepare, Queue, OR
  workspace, People, Reports, Configuration; "Application detail" is one application's page): rename them together.
- **There's no repo script to check diagrams.** Check them with Mermaid 11.4.1's `parse()` under jsdom in a scratch
  folder (globals: `window`, `document`, `DOMParser`, `Element`, `Option`), then draw them in the browser for each role
  (impersonate users who hold each role).
