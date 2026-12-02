/**
 * The Your role page (PLAN.md, Phase 0.5): the guides' text arrives as HTML, converted at build time, and their
 * diagrams as Mermaid source in <pre class="mermaid">, which the official Mermaid.js draws here.
 *
 * Mermaid is loaded only when the page is first shown (it's large, and most page loads don't need it), and a guide's
 * diagrams are drawn when its tab is shown: Mermaid measures text and shapes, which it can't do in a hidden element.
 */
class GuidesPage {

    /** The pinned Mermaid release (the version the guides are checked against) */
    static MERMAID_URL = 'https://cdn.jsdelivr.net/npm/mermaid@11.4.1/dist/mermaid.min.js';

    constructor(options) {
        this.root = options.root;
        this.mermaidLoading = undefined;
        this.root.querySelectorAll('[data-guide]').forEach(tab => {
            tab.addEventListener('shown.bs.tab', () => this.draw(this.paneFor(tab)));
        });
    }

    /** Called each time the page is shown: draw the diagrams of the guide on show */
    load() {
        const active = this.root.querySelector('.guide-content.active');
        if (active) {
            this.draw(active);
        }
    }

    paneFor(tab) {
        return this.root.querySelector(tab.dataset.bsTarget);
    }

    /** Draw a guide's diagrams that haven't been drawn yet; a diagram that fails shows its source and a note */
    async draw(pane) {
        const pending = Array.from(pane.querySelectorAll('pre.mermaid:not([data-processed])'));
        if (!pending.length) {
            return;
        }
        try {
            const mermaid = await this.loadMermaid();
            await mermaid.run({ nodes: pending, suppressErrors: true });
        } catch (error) {
            console.error('The diagrams could not be drawn:', error);
            pending.forEach(pre => pre.classList.add('mermaid-unavailable'));
        }
    }

    /** Load Mermaid once, configured for the page */
    loadMermaid() {
        if (!this.mermaidLoading) {
            this.mermaidLoading = new Promise((resolve, reject) => {
                if (window.mermaid) {
                    resolve(window.mermaid);
                    return;
                }
                const script = document.createElement('script');
                script.src = GuidesPage.MERMAID_URL;
                script.onload = () => {
                    window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'neutral' });
                    resolve(window.mermaid);
                };
                script.onerror = () => {
                    this.mermaidLoading = undefined;
                    reject(new Error(`Mermaid could not be loaded from ${GuidesPage.MERMAID_URL}`));
                };
                document.head.appendChild(script);
            });
        }
        return this.mermaidLoading;
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('role');
    if (root) {
        const guidesPage = new GuidesPage({ root });
        App.registerPage('role', { load: () => guidesPage.load() });
    }
});
