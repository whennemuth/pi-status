/**
 * The Office of Research's workspace (#workspace): pre-checks waiting to be confirmed, Huron writes still waiting,
 * every application with filters, and the emails the app has sent (local runs only record them).
 */
class WorkspacePage {
    constructor(root) {
        this.root = root;
        this.disputes = root.querySelector('[data-workspace-disputes]');
        this.huron = root.querySelector('[data-workspace-huron]');
        this.list = root.querySelector('[data-workspace-list]');
        this.emails = root.querySelector('[data-workspace-emails]');
        this.filters = root.querySelector('[data-workspace-filters]');
        this.summaries = [];
        this.filters.addEventListener('input', () => this.renderList());
        this.filters.addEventListener('submit', event => event.preventDefault());
        root.querySelector('[data-action="refresh-workspace"]').addEventListener('click', () => this.load());
        followRowLinks(root);
    }

    async load() {
        [this.disputes, this.huron, this.list, this.emails].forEach(element => PageState.loading(element, 'Loading'));
        try {
            const [{ applications }, form, workspace] = await Promise.all([
                ApplicationsApi.list(), ApplicationsApi.formDefinition(), fetchSectionData('/api/workspace')
            ]);
            this.categories = form.categories;
            this.summaries = applications;
            this.fillFilter('unit', [...new Set(applications.map(a => a.unitName))].sort().map(u => [u, u]), 'Any unit');
            this.fillFilter('category', Object.entries(form.categories), 'Any category');
            RefreshStamp.set(this.root.querySelector('[data-refresh-stamp="workspace"]'));
            this.renderDisputes();
            this.renderHuron(workspace.huronWaiting, workspace.huronAlertDays);
            this.renderList();
            this.renderEmails(workspace.notifications);
        } catch (error) {
            PageState.failed(this.list, 'The workspace could not be loaded', error);
            [this.disputes, this.huron, this.emails].forEach(element => element.replaceChildren());
        }
    }

    fillFilter(name, options, any) {
        const select = this.filters.querySelector(`[name="${name}"]`);
        const chosen = select.value;
        select.innerHTML = `<option value="">${any}</option>${options.map(([value, label]) =>
            `<option value="${Html.escape(value)}" ${value === chosen ? 'selected' : ''}>${Html.escape(label)}</option>`).join('')}`;
    }

    renderDisputes() {
        const waiting = this.summaries.filter(a => a.disputePending);
        if (waiting.length) {
            this.disputes.innerHTML = applicationTable(waiting, this.categories, { columns: ['id', 'applicant', 'unit', 'category', 'waitingOn', 'updated'] });
        } else {
            PageState.empty(this.disputes, 'Nothing to confirm', 'Disputed pre-checks and applicants not found in the records appear here.');
        }
    }

    renderHuron(grants, alertDays) {
        if (!grants.length) {
            PageState.empty(this.huron, 'Every PI status is in Huron', '');
            return;
        }
        this.huron.innerHTML = `
            <div class="table-responsive"><table class="table data-table">
                <thead><tr><th>Person</th><th>Unit</th><th>State</th><th>Waiting since</th><th>Why</th></tr></thead>
                <tbody>${grants.map(g => {
                    const days = AppText.age(g.huron.firstFailure);
                    return `<tr>
                        <td><a href="#status/${encodeURIComponent(g.buid)}">${Html.escape(g.name)}</a></td>
                        <td>${Html.escape(g.unitName)}</td><td>${GrantText.state(g.shown)}</td>
                        <td>${Html.escape(AppText.date(g.huron.firstFailure))}${days > alertDays ? ` ${Html.badge(`Over ${alertDays} days`, 'danger')}` : ''}</td>
                        <td>${Html.escape(g.huron.message || '')}</td>
                    </tr>`;
                }).join('')}</tbody>
            </table></div>`;
    }

    renderList() {
        const data = new FormData(this.filters);
        const q = String(data.get('q') || '').trim().toLowerCase();
        const status = data.get('status');
        const unit = data.get('unit');
        const category = data.get('category');
        const rows = this.summaries
            .filter(a => !q || a.applicantName.toLowerCase().includes(q) || a.id.toLowerCase().includes(q))
            .filter(a => !status || a.status === status)
            .filter(a => !unit || a.unitName === unit)
            .filter(a => !category || a.category === category);
        if (!rows.length) {
            PageState.empty(this.list, 'Nothing matches', 'No applications match these filters.');
            return;
        }
        this.list.innerHTML = applicationTable(rows, this.categories, { columns: ['id', 'applicant', 'unit', 'category', 'status', 'waitingOn', 'submitted', 'age'] });
    }

    renderEmails(notifications) {
        if (!notifications.length) {
            PageState.empty(this.emails, 'No emails yet', 'Submit, endorse or decide an application to see the emails it sends.');
            return;
        }
        this.emails.innerHTML = `
            <ul class="workspace-emails">${notifications.map(n => `
                <li>
                    <div><span class="secondary">${Html.escape(AppText.dateTime(n.at))}</span> ${Html.tag(n.label)}
                        ${n.applicationId ? `<a href="#application/${encodeURIComponent(n.applicationId)}">${Html.escape(n.applicationId)}</a>` : ''}</div>
                    <div><strong>To:</strong> ${Html.escape(n.to.join(', '))}</div>
                    <div><strong>${Html.escape(n.subject)}</strong></div>
                    <div class="secondary">${Html.escape(n.body)}</div>
                </li>`).join('')}
            </ul>`;
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('workspace');
    if (root) {
        const page = new WorkspacePage(root);
        App.registerPage('workspace', { load: () => page.load() });
    }
});
