/**
 * CursorPager and PagedTable, copied from integration-huron-person-fargate/dashboard/public/js/run-history.js (where
 * they sat among the run history's classes), with RunFormat's two number helpers replaced by NumberFormat below.
 * Used by the Audit trail page (administration.js) and any page listing a cursor-paged route.
 */

/** The number formatting PagedTable needs */
class NumberFormat {
    static isNumber(value) {
        return typeof value === 'number' && Number.isFinite(value);
    }

    static number(value) {
        return NumberFormat.isNumber(value) ? value.toLocaleString() : '-';
    }
}

/**
 * Pages through a cursor-paged route a page at a time. loadPage(cursor) resolves to { items, cursor }, whose
 * cursor is absent on the last page. A page that arrives after reset() is discarded: next() resolves to null.
 */
class CursorPager {

    constructor(loadPage) {
        this.loadPage = loadPage;
        this.generation = 0;
        this.reset();
    }

    reset() {
        this.generation += 1;
        this.items = [];
        this.cursor = undefined;
        this.started = false;
    }

    get hasMore() {
        return ! this.started || this.cursor !== undefined;
    }

    /** The next page's items ([] when there are no more, null if reset while it loaded) */
    async next() {
        if ( ! this.hasMore) {
            return [];
        }
        const generation = this.generation;
        const page = await this.loadPage(this.cursor);
        if (generation !== this.generation) {
            return null;
        }
        const items = (page && page.items) || [];
        this.started = true;
        this.items.push(...items);
        this.cursor = (page && page.cursor) || undefined;
        return items;
    }
}

/**
 * A table filled a page at a time: the first page replaces the container's content, and a footer offers the
 * next ("Load older runs") until there are no more, or explains a page that failed and offers to try again.
 *
 * options: container, loadPage(cursor), headHtml (the header row's cells), rowHtml(item), and text:
 *   { loading, loadingMore, error, errorMore, empty, emptyMessage, more, noun: [one, many] }
 * plus total (how many items there are, when known) and rowLinks (rows carry data-href and open it on click).
 */
class PagedTable {

    constructor(options) {
        this.options = options;
        this.pager = new CursorPager(options.loadPage);
        this.body = undefined;
        this.footer = undefined;
    }

    /** Load the first page. Resolves true once it is shown */
    async load() {
        const { container, text } = this.options;
        this.pager.reset();
        PageState.loading(container, text.loading);
        let items;
        try {
            items = await this.pager.next();
        } catch (error) {
            PageState.failed(container, text.error, error);
            return false;
        }
        if (items === null) {
            return false;
        }
        if (items.length === 0) {
            PageState.empty(container, text.empty, text.emptyMessage);
            return true;
        }
        container.innerHTML = `
            <div class="table-responsive">
                <table class="table data-table${this.options.rowLinks ? ' data-table-links' : ''}">
                    <thead><tr>${this.options.headHtml}</tr></thead>
                    <tbody>${this.rowsHtml(items)}</tbody>
                </table>
            </div>
            <div class="table-footer"></div>
        `;
        this.body = container.querySelector('tbody');
        this.footer = container.querySelector('.table-footer');
        if (this.options.rowLinks) {
            this.body.addEventListener('click', PagedTable.followRowLink);
        }
        this.renderFooter();
        return true;
    }

    async loadMore() {
        const { text } = this.options;
        PageState.loading(this.footer, text.loadingMore, { compact: true });
        let items;
        try {
            items = await this.pager.next();
        } catch (error) {
            this.renderFooter(error);
            return;
        }
        if (items === null) {
            return;
        }
        this.body.insertAdjacentHTML('beforeend', this.rowsHtml(items));
        this.renderFooter();
    }

    rowsHtml(items) {
        return items.map(item => this.options.rowHtml(item)).join('');
    }

    /** How many items are shown, of how many when that's known */
    countText() {
        const { text, total } = this.options;
        const shown = this.pager.items.length;
        const noun = (count) => (count === 1 ? text.noun[0] : text.noun[1]);
        if (this.pager.hasMore && NumberFormat.isNumber(total) && total >= shown) {
            return `Showing ${NumberFormat.number(shown)} of ${NumberFormat.number(total)} ${noun(total)}`;
        }
        return this.pager.hasMore
            ? `Showing ${NumberFormat.number(shown)} ${noun(shown)}`
            : `All ${NumberFormat.number(shown)} ${noun(shown)} shown`;
    }

    renderFooter(error) {
        const { text } = this.options;
        this.footer.replaceChildren();
        if (error) {
            this.footer.appendChild(PageState.failedElement(text.errorMore, error, { compact: true }));
        }
        const count = document.createElement('span');
        count.className = 'table-footer-count';
        count.textContent = this.countText();
        this.footer.appendChild(count);
        if (this.pager.hasMore) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'btn btn-sm btn-outline-secondary';
            button.textContent = error ? 'Try again' : text.more;
            button.addEventListener('click', () => this.loadMore());
            this.footer.appendChild(button);
        }
    }

    /** A click anywhere on a linked row opens its link (the link itself stays the keyboard's way in) */
    static followRowLink(event) {
        if (event.target.closest('a, button')) {
            return;
        }
        const row = event.target.closest('tr[data-href]');
        if (row) {
            window.location.hash = row.dataset.href;
        }
    }
}
