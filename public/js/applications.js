/**
 * The application pages' shared pieces (ApplicationsApi, AppText) and the Home and Queue pages.
 *
 * Every list and application comes from the server with what the viewer may do, so the pages offer only those
 * controls; the server checks every request again.
 */

/** The application routes */
const ApplicationsApi = {
    list: () => fetchSectionData('/api/applications'),
    get: (id) => fetchSectionData(`/api/applications/${encodeURIComponent(id)}`),
    create: (body) => postSectionData('/api/applications', body),
    update: (id, body) => sendSectionData('PUT', `/api/applications/${encodeURIComponent(id)}`, body),
    remove: (id) => sendSectionData('DELETE', `/api/applications/${encodeURIComponent(id)}`),
    act: (id, action, input = {}) => postSectionData(`/api/applications/${encodeURIComponent(id)}/actions/${action}`, input),
    search: (q) => fetchSectionData(`/api/people/search?q=${encodeURIComponent(q)}`),
    formDefinition() {
        if (!this.formRequest) {
            this.formRequest = fetchSectionData('/api/form-definition').catch(error => {
                this.formRequest = undefined;
                throw error;
            });
        }
        return this.formRequest;
    }
};

/** How the application pages put things into words */
const AppText = {
    STATUS: {
        Draft: ['Draft', undefined],
        InReview: ['In review', 'warning'],
        Returned: ['Returned for revision', 'warning'],
        Declined: ['Declined', 'danger'],
        Approved: ['Approved', 'success'],
        Denied: ['Denied', 'danger'],
        Withdrawn: ['Withdrawn', undefined]
    },

    status(status) {
        const [label, tone] = AppText.STATUS[status] || [status, undefined];
        return Html.badge(label, tone);
    },

    date(iso) {
        if (!iso) return '';
        const date = new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso);
        return date.toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    },

    dateTime(iso) {
        return iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '';
    },

    /** Whole days since a date */
    age(iso) {
        return iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : undefined;
    },

    approvalType(type) {
        return type === 'blanket' ? 'Blanket (five years)' : type === 'one-time' ? 'One-time (one project)' : 'Not chosen';
    },

    /** Where an application opens: its form while the viewer may still edit it, else its page */
    link(summary) {
        return `#application/${encodeURIComponent(summary.id)}`;
    }
};

/** A table of application summaries, each row opening the application */
function applicationTable(summaries, categories, options = {}) {
    const columns = options.columns || ['id', 'applicant', 'unit', 'status', 'waitingOn', 'updated'];
    const header = {
        id: 'Application', applicant: 'Applicant', unit: 'Unit', category: 'Category', status: 'Status',
        waitingOn: 'Waiting on', submitted: 'Submitted', age: 'Days in review', updated: 'Last change'
    };
    const cell = (s, column) => {
        switch (column) {
            case 'id': return `<a href="${AppText.link(s)}">${Html.escape(s.id)}</a>`;
            case 'applicant': return Html.escape(s.applicantName);
            case 'unit': return Html.escape(s.unitName);
            case 'category': return Html.escape(categories[s.category] || '');
            case 'status': return `${AppText.status(s.status)}${s.deadlineWarning ? ` ${Html.tag('Under a month to deadline')}` : ''}`;
            case 'waitingOn': return Html.escape(s.waitingOn);
            case 'submitted': return Html.escape(AppText.date(s.submittedAt));
            case 'age': return s.submittedAt && ['InReview', 'Declined'].includes(s.status) ? Html.escape(AppText.age(s.submittedAt)) : '';
            case 'updated': return Html.escape(AppText.date(s.updatedAt));
        }
        return '';
    };
    return `
        <div class="table-responsive">
            <table class="table data-table data-table-links">
                <thead><tr>${columns.map(c => `<th scope="col">${header[c]}</th>`).join('')}</tr></thead>
                <tbody>
                    ${summaries.map(s => `<tr data-href="${AppText.link(s)}">${columns.map(c => `<td>${cell(s, c)}</td>`).join('')}</tr>`).join('')}
                </tbody>
            </table>
        </div>`;
}

/** A click anywhere on a row opens its application */
function followRowLinks(container) {
    container.addEventListener('click', event => {
        const row = event.target.closest('tr[data-href]');
        if (row && !event.target.closest('a')) {
            window.location.hash = row.dataset.href;
        }
    });
}

/** Home: what's waiting on the user, and the applications they prepared or submit */
class HomePage {
    constructor(root) {
        this.waiting = root.querySelector('[data-home-waiting]');
        this.mine = root.querySelector('[data-home-mine]');
        followRowLinks(root);
    }

    async load() {
        PageState.loading(this.waiting, 'Loading');
        this.mine.replaceChildren();
        try {
            const [{ applications }, { categories }] = await Promise.all([ApplicationsApi.list(), ApplicationsApi.formDefinition()]);
            const waiting = applications.filter(a => a.waitingOnViewer);
            const mine = applications.filter(a => !a.waitingOnViewer && (['preparer', 'submitter', 'chair'].some(r => a.relation.includes(r))));
            if (waiting.length) {
                this.waiting.innerHTML = applicationTable(waiting, categories);
            } else {
                PageState.empty(this.waiting, 'Nothing is waiting on you', 'Applications that need your action appear here.');
            }
            if (mine.length) {
                this.mine.innerHTML = applicationTable(mine, categories);
            } else {
                PageState.empty(this.mine, 'No applications yet', App.can('application:prepare')
                    ? 'Applications you prepare, or submit for your unit, appear here.' : '');
            }
        } catch (error) {
            PageState.failed(this.waiting, 'Your applications could not be loaded', error);
        }
    }
}

/** Queue: applications in review that the user reviews, decides or oversees, filtered */
class QueuePage {
    constructor(root) {
        this.root = root;
        this.list = root.querySelector('[data-queue-list]');
        this.filters = root.querySelector('[data-queue-filters]');
        this.summaries = [];
        this.filters.addEventListener('change', () => this.render());
        root.querySelector('[data-action="refresh-queue"]').addEventListener('click', () => this.load());
        followRowLinks(root);
    }

    async load() {
        PageState.loading(this.list, 'Loading the queue');
        try {
            const [{ applications }, form] = await Promise.all([ApplicationsApi.list(), ApplicationsApi.formDefinition()]);
            this.categories = form.categories;
            this.summaries = applications.filter(a => a.status !== 'Draft');
            const units = [...new Set(this.summaries.map(a => a.unitName))].sort();
            const unitSelect = this.filters.querySelector('[name="unit"]');
            const chosen = unitSelect.value;
            unitSelect.innerHTML = `<option value="">Any unit</option>${units.map(u => `<option ${u === chosen ? 'selected' : ''}>${Html.escape(u)}</option>`).join('')}`;
            RefreshStamp.set(this.root.querySelector('[data-refresh-stamp="queue"]'));
            this.render();
        } catch (error) {
            PageState.failed(this.list, 'The queue could not be loaded', error);
        }
    }

    render() {
        const data = new FormData(this.filters);
        const show = data.get('show');
        const unit = data.get('unit');
        const status = data.get('status');
        const rows = this.summaries
            .filter(a => show !== 'mine' || a.waitingOnViewer)
            .filter(a => !unit || a.unitName === unit)
            .filter(a => !status || a.status === status);
        if (!rows.length) {
            PageState.empty(this.list, 'Nothing matches', show === 'mine' ? 'Nothing is waiting on you with these filters.' : 'No applications match these filters.');
            return;
        }
        this.list.innerHTML = applicationTable(rows, this.categories, { columns: ['id', 'applicant', 'unit', 'category', 'status', 'waitingOn', 'submitted', 'age'] });
    }
}

window.addEventListener('load', function () {
    const home = document.getElementById('home');
    if (home && home.querySelector('[data-home-waiting]')) {
        const homePage = new HomePage(home);
        App.registerPage('home', { load: () => homePage.load() });
    }
    const queue = document.getElementById('queue');
    if (queue) {
        const queuePage = new QueuePage(queue);
        App.registerPage('queue', { load: () => queuePage.load() });
    }
});
