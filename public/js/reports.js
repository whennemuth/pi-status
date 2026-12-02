/**
 * Reports (#reports): PI status active, approaching expiration (by reminder window), expired and revoked; applications
 * pending, by where they wait; counts by school and department; time to decision. Each table exports as CSV, built
 * in the browser from what the page shows.
 */
class ReportsPage {
    constructor(root) {
        this.root = root;
        this.content = root.querySelector('[data-reports-content]');
        this.tables = {};
        root.querySelector('[data-action="refresh-reports"]').addEventListener('click', () => this.load());
        this.content.addEventListener('click', event => {
            const button = event.target.closest('[data-csv]');
            if (button) this.download(button.dataset.csv);
        });
        this.content.addEventListener('change', event => {
            if (event.target.matches('[data-window]')) this.renderApproaching(event.target.value);
        });
    }

    async load() {
        PageState.loading(this.content, 'Loading the reports');
        try {
            this.data = await fetchSectionData('/api/reports');
            RefreshStamp.set(this.root.querySelector('[data-refresh-stamp="reports"]'));
            this.render();
        } catch (error) {
            PageState.failed(this.content, 'The reports could not be loaded', error);
        }
    }

    /** Whether the viewer may open an application from here (status viewers see PI status, not applications) */
    get opensApplications() {
        return App.can('application:administer') || App.can('application:decide');
    }

    render() {
        const d = this.data;
        const pending = d.pendingByStage.reduce((n, group) => n + group.applications.length, 0);
        const t = d.timeToDecision;
        this.content.innerHTML = `
            <section class="page-section">
                <div class="report-tiles">
                    ${this.tile(d.active.length, 'Active', 'including approaching expiration')}
                    ${this.tile(d.approaching.length, 'Approaching expiration', `within ${Math.max(...d.reminderDays)} days`)}
                    ${this.tile(d.expired.length, 'Expired', 'and not renewed')}
                    ${this.tile(pending, 'Applications pending', 'in review, declined or returned')}
                    ${this.tile(t.medianDays === undefined ? '–' : t.medianDays, 'Median days to decision', `${t.decided} decided`)}
                </div>
            </section>
            <section class="page-section">
                ${this.heading('Approaching expiration', 'approaching', `
                    <select class="form-select form-select-sm report-window" data-window aria-label="Reminder window">
                        <option value="">Every window</option>
                        ${[...d.reminderDays].sort((a, b) => a - b).map(days => `<option value="${days}">Within ${days} days</option>`).join('')}
                    </select>`)}
                <div class="surface surface-flush" data-report-approaching></div>
            </section>
            ${this.grantSection('Active', 'active', d.active, 'No one holds PI status.')}
            ${this.grantSection('Expired', 'expired', d.expired, 'No PI status has expired without renewal.')}
            ${this.grantSection('Revoked', 'revoked', d.revoked, 'None revoked.')}
            ${this.pendingSection(d.pendingByStage)}
            ${this.unitSection(d.byUnit)}
            ${this.decisionSection(t)}`;
        this.renderApproaching('');
    }

    tile(value, label, note) {
        return `<div class="report-tile surface"><div class="report-tile-value">${Html.escape(value)}</div>
            <div class="report-tile-label">${Html.escape(label)}</div><div class="secondary">${Html.escape(note)}</div></div>`;
    }

    heading(title, csv, extra = '') {
        return `<div class="report-heading"><h2 class="section-title">${Html.escape(title)}</h2>${extra}
            <button type="button" class="btn btn-sm btn-outline-secondary" data-csv="${csv}"><i class="fas fa-file-csv me-1"></i>CSV</button></div>`;
    }

    /** A table, kept so its CSV is what the page shows */
    table(key, headers, rows, empty) {
        this.tables[key] = { headers, rows: rows.map(row => row.map(cell => cell.text)) };
        if (!rows.length) return `<p class="secondary p-3 mb-0">${Html.escape(empty)}</p>`;
        return `<div class="table-responsive"><table class="table data-table">
            <thead><tr>${headers.map(h => `<th scope="col">${Html.escape(h)}</th>`).join('')}</tr></thead>
            <tbody>${rows.map(row => `<tr>${row.map(cell => `<td>${cell.html ?? Html.escape(cell.text)}</td>`).join('')}</tr>`).join('')}</tbody>
        </table></div>`;
    }

    personCell(g) {
        return { text: g.name, html: `<a href="#status/${encodeURIComponent(g.buid)}">${Html.escape(g.name)}</a>` };
    }

    grantRows(grants, extra = () => []) {
        return grants.map(g => [
            this.personCell(g), { text: g.unitName }, { text: g.schoolName || '' }, { text: GrantText.type(g) },
            { text: g.effectiveDate }, { text: g.expirationDate || '' }, ...extra(g)
        ]);
    }

    renderApproaching(window) {
        const rows = this.data.approaching.filter(g => !window || g.bucket <= Number(window));
        this.content.querySelector('[data-report-approaching]').innerHTML = this.table('approaching',
            ['Person', 'Unit', 'School', 'Approval', 'Effective', 'Expires', 'Days left', 'Reminder window'],
            this.grantRows(rows, g => [{ text: String(g.daysLeft) }, { text: `${g.bucket} days` }]),
            'Nothing expires within this window.');
    }

    grantSection(title, key, grants, empty) {
        const extra = key === 'revoked' ? (g) => [{ text: g.revoked ? g.revoked.reason : '' }] : () => [];
        const headers = ['Person', 'Unit', 'School', 'Approval', 'Effective', 'Expires', ...(key === 'revoked' ? ['Reason'] : [])];
        return `<section class="page-section">${this.heading(title, key)}
            <div class="surface surface-flush">${this.table(key, headers, this.grantRows(grants, extra), empty)}</div></section>`;
    }

    pendingSection(groups) {
        const rows = groups.flatMap(group => group.applications.map(a => [
            { text: group.stage },
            this.opensApplications ? { text: a.id, html: `<a href="#application/${encodeURIComponent(a.id)}">${Html.escape(a.id)}</a>` } : { text: a.id },
            { text: a.applicant }, { text: a.unitName }, { text: a.submittedAt ? a.submittedAt.slice(0, 10) : '' }, { text: a.days === undefined ? '' : String(a.days) }
        ]));
        return `<section class="page-section">${this.heading('Pending, by stage', 'pending')}
            <div class="surface surface-flush">${this.table('pending', ['Where it waits', 'Application', 'Applicant', 'Unit', 'Submitted', 'Days since'], rows, 'Nothing is pending.')}</div></section>`;
    }

    unitSection(units) {
        const rows = units.map(u => [{ text: u.school }, { text: u.unit }, { text: String(u.active) }, { text: String(u.approaching) },
            { text: String(u.pending) }, { text: String(u.approved) }, { text: String(u.denied) }]);
        return `<section class="page-section">${this.heading('By school and department', 'units')}
            <div class="surface surface-flush">${this.table('units', ['School', 'Department or center', 'Active', 'Approaching', 'Pending', 'Approved (12 months)', 'Denied (12 months)'], rows, 'No units.')}</div></section>`;
    }

    decisionSection(t) {
        const rows = t.rows.map(r => [{ text: r.id }, { text: r.applicant }, { text: r.outcome }, { text: r.submittedAt.slice(0, 10) }, { text: r.decidedAt.slice(0, 10) }, { text: String(r.days) }]);
        return `<section class="page-section">${this.heading('Time to decision', 'decisions')}
            <p class="section-description">${t.decided ? `Median ${t.medianDays} days, average ${t.averageDays} days, from submission to decision.` : 'Nothing decided yet.'}</p>
            <div class="surface surface-flush">${this.table('decisions', ['Application', 'Applicant', 'Decision', 'Submitted', 'Decided', 'Days'], rows, 'Nothing decided yet.')}</div></section>`;
    }

    download(key) {
        const table = this.tables[key];
        if (!table) return;
        const cell = (value) => /[",\n]/.test(value) ? `"${String(value).replace(/"/g, '""')}"` : value;
        const csv = [table.headers, ...table.rows].map(row => row.map(cell).join(',')).join('\r\n');
        const link = document.createElement('a');
        link.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
        link.download = `pi-status-${key}-${this.data.today}.csv`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('reports');
    if (root) {
        const page = new ReportsPage(root);
        App.registerPage('reports', { load: () => page.load() });
    }
});
