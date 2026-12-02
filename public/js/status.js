/**
 * People's PI status (#status, and #status/<buid> for one person): their current status, every grant, their
 * applications and what their Huron record holds, with renew, revoke and resync when the server allows them.
 *
 * Also the shared StatusApi and GrantText, which the workspace and reports pages use.
 */

const StatusApi = {
    search: (q) => fetchSectionData(`/api/status/search?q=${encodeURIComponent(q)}`),
    person: (buid) => fetchSectionData(`/api/status/${encodeURIComponent(buid)}`),
    renew: (buid) => postSectionData(`/api/status/${encodeURIComponent(buid)}/renew`, {}),
    revoke: (buid, reason) => postSectionData(`/api/status/${encodeURIComponent(buid)}/revoke`, { reason }),
    resync: (buid) => postSectionData(`/api/status/${encodeURIComponent(buid)}/resync`, {})
};

/** How the PI status pages put a grant into words */
const GrantText = {
    SHOWN: {
        Active: ['Active', 'success'],
        Approaching: ['Approaching expiration', 'warning'],
        Expired: ['Expired', 'danger'],
        Renewed: ['Renewed', undefined],
        Revoked: ['Revoked', 'danger']
    },

    state(shown) {
        const [label, tone] = GrantText.SHOWN[shown] || [shown, undefined];
        return Html.badge(label, tone);
    },

    type(grant) {
        return grant.approvalType === 'one-time' ? `One-time${grant.project ? `: ${grant.project}` : ''}` : 'Blanket';
    },

    expires(grant) {
        if (!grant.expirationDate) return 'No expiration';
        const days = grant.daysLeft;
        const when = AppText.date(grant.expirationDate);
        return days === undefined || grant.shown === 'Renewed' || grant.shown === 'Revoked' ? when
            : days < 0 ? `${when} (${-days} days ago)` : `${when} (in ${days} days)`;
    },

    huron(grant) {
        const h = grant.huron;
        return h.state === 'written'
            ? `Written ${Html.escape(AppText.dateTime(h.lastWrite))}`
            : `${Html.badge('Waiting', 'warning')} since ${Html.escape(AppText.date(h.firstFailure))}${h.message ? `: ${Html.escape(h.message)}` : ''}`;
    }
};

class StatusPage {
    constructor(root) {
        this.content = root.querySelector('[data-status-content]');
        this.content.addEventListener('input', event => {
            if (event.target.matches('[data-status-search]')) this.search(event.target.value).catch(error => this.searchFailed(error));
        });
        this.content.addEventListener('click', event => this.onClick(event));
        this.content.addEventListener('submit', event => this.onSubmit(event));
    }

    async show(buid) {
        if (buid === this.shownId && Date.now() - (this.shownAt || 0) < 1500) return;
        this.shownId = buid;
        this.shownAt = Date.now();
        if (!buid) {
            this.renderSearch();
            return;
        }
        PageState.loading(this.content, 'Loading');
        try {
            this.render(await StatusApi.person(buid));
        } catch (error) {
            PageState.failed(this.content, 'This person\'s PI status could not be loaded', error);
        }
    }

    renderSearch() {
        this.status = undefined;
        this.content.innerHTML = `
            <header class="page-header">
                <div>
                    <h1 class="page-title">People</h1>
                    <p class="page-description">${App.can('status:read') || App.can('application:administer')
                        ? 'Look up anyone\'s PI status and its history.'
                        : 'Look up the PI status of the people in the units you submit for, to renew it.'}</p>
                </div>
            </header>
            <section class="page-section">
                <div class="surface">
                    <label class="form-label" for="statusSearch">Person</label>
                    <input id="statusSearch" class="form-control" data-status-search placeholder="Name or BUID" autocomplete="off">
                    <ul class="prepare-matches" data-status-matches></ul>
                </div>
            </section>`;
        this.content.querySelector('[data-status-search]').focus();
    }

    async search(q) {
        const list = this.content.querySelector('[data-status-matches]');
        if (q.trim().length < 2) {
            list.replaceChildren();
            return;
        }
        const { people } = await StatusApi.search(q);
        if (q !== this.content.querySelector('[data-status-search]').value) return;
        list.innerHTML = people.length
            ? people.map(p => `<li><a href="#status/${encodeURIComponent(p.buid)}">${Html.escape(p.name)}</a>
                <span class="secondary">${Html.escape(p.title || '')}${p.unitName ? `, ${Html.escape(p.unitName)}` : ''} · ${Html.escape(p.status)}</span></li>`).join('')
            : '<li class="secondary">No one you may look up matches.</li>';
    }

    searchFailed(error) {
        const list = this.content.querySelector('[data-status-matches]');
        if (list) list.innerHTML = `<li class="text-danger">${Html.escape(error.message)}</li>`;
    }

    render(status) {
        this.status = status;
        const p = status.person;
        const h = status.headline;
        const can = (action) => status.allowed.includes(action) && App.mayChange;
        this.content.innerHTML = `
            <header class="page-header">
                <div>
                    <h1 class="page-title">${Html.escape(p.name)} <span class="secondary">${Html.escape(p.buid)}</span></h1>
                    <p class="page-description">${Html.escape(p.title || '')} · ${Html.escape(status.unitName || '')}${status.schoolName ? `, ${Html.escape(status.schoolName)}` : ''}</p>
                </div>
                <div class="page-actions"><a class="btn btn-sm btn-outline-secondary" href="#status">Look up someone else</a></div>
            </header>
            <section class="page-section">
                <div class="surface status-headline">
                    <span class="status-headline-label">PI status:</span>
                    ${Html.badge(h.label, h.tone)}
                    ${h.detail ? `<span class="status-headline-detail">${Html.escape(h.detail)}</span>` : ''}
                </div>
            </section>
            ${p.inHuron ? '' : '<div class="alert alert-info app-notice"><i class="fas fa-circle-info me-2"></i>Not in Huron yet: PI status is written to their Huron record once they are.</div>'}
            ${this.actionsHtml(can)}
            ${status.current ? this.currentHtml(status.current) : ''}
            <section class="page-section">
                <h2 class="section-title">Pre-check today</h2>
                <div class="surface"><p class="mb-0">${Html.escape(status.precheck.basis)}</p></div>
            </section>
            ${this.grantsHtml(status.grants)}
            ${this.applicationsHtml(status.applications)}
            ${status.huron ? `
            <section class="page-section">
                <h2 class="section-title">What their Huron record ${p.inHuron ? 'holds' : 'will hold'}</h2>
                <div class="surface"><pre class="status-huron">${Html.escape(JSON.stringify(status.huron, null, 2))}</pre>
                <p class="form-text mb-0">Only the authorization: no pending applications and no denial reasons, since anyone who can see the person in Huron could read them.</p></div>
            </section>` : ''}`;
    }

    actionsHtml(can) {
        const buttons = [
            can('renew') && '<button type="button" class="btn btn-sm btn-primary" data-status-act="renew"><i class="fas fa-rotate me-1"></i>Renew</button>',
            can('resync') && '<button type="button" class="btn btn-sm btn-outline-secondary" data-status-act="resync"><i class="fas fa-cloud-arrow-up me-1"></i>Resync to Huron</button>',
            can('revoke') && '<button type="button" class="btn btn-sm btn-outline-danger" data-status-act="revoke"><i class="fas fa-ban me-1"></i>Revoke</button>'
        ].filter(Boolean);
        return buttons.length
            ? `<section class="page-section"><div class="app-actions">${buttons.join('')}</div><div data-status-form></div></section>`
            : '';
    }

    currentHtml(g) {
        return `
            <section class="page-section">
                <h2 class="section-title">Current grant</h2>
                <div class="surface">
                    <dl class="app-answers">
                        <dt>State</dt><dd>${GrantText.state(g.shown)}</dd>
                        <dt>Approval</dt><dd>${Html.escape(GrantText.type(g))}</dd>
                        <dt>Effective</dt><dd>${Html.escape(AppText.date(g.effectiveDate))}</dd>
                        <dt>Expires</dt><dd>${Html.escape(GrantText.expires(g))}</dd>
                        <dt>Conditions of approval</dt><dd>${g.conditions.length ? g.conditions.map(c => Html.escape(c)).join('<br>') : '<span class="secondary">None</span>'}</dd>
                        ${g.revoked ? `<dt>Revoked</dt><dd>${Html.escape(AppText.date(g.revoked.at))}: ${Html.escape(g.revoked.reason)}</dd>` : ''}
                        <dt>Application</dt><dd>${Html.escape(g.applicationId)}</dd>
                        <dt>Huron</dt><dd>${GrantText.huron(g)}</dd>
                    </dl>
                </div>
            </section>`;
    }

    grantsHtml(grants) {
        if (!grants.length) return '';
        const note = (g) => g.revoked ? `Revoked: ${Html.escape(g.revoked.reason)}`
            : g.renewedBy ? `Renewed by ${Html.escape(g.renewedBy)}`
            : g.renews ? `Renews ${Html.escape(g.renews)}` : '';
        return `
            <section class="page-section">
                <h2 class="section-title">PI status history</h2>
                <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table">
                    <thead><tr><th>State</th><th>Approval</th><th>Effective</th><th>Expires</th><th>Application</th><th>Notes</th></tr></thead>
                    <tbody>${grants.map(g => `<tr><td>${GrantText.state(g.shown)}</td><td>${Html.escape(GrantText.type(g))}</td>
                        <td>${Html.escape(AppText.date(g.effectiveDate))}</td><td>${Html.escape(AppText.date(g.expirationDate))}</td>
                        <td>${Html.escape(g.applicationId)}</td><td>${note(g)}</td></tr>`).join('')}</tbody>
                </table></div></div>
            </section>`;
    }

    applicationsHtml(applications) {
        if (!applications.length) return '';
        return `
            <section class="page-section">
                <h2 class="section-title">Applications</h2>
                <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table">
                    <thead><tr><th>Application</th><th>Status</th><th>Approval</th><th>Started</th><th>Submitted</th><th>Decided</th></tr></thead>
                    <tbody>${applications.map(a => `<tr>
                        <td>${a.canOpen ? `<a href="#application/${encodeURIComponent(a.id)}">${Html.escape(a.id)}</a>` : Html.escape(a.id)}${a.renews ? ` ${Html.tag('Renewal')}` : ''}</td>
                        <td>${AppText.status(a.status)}</td><td>${Html.escape(AppText.approvalType(a.approvalType))}</td>
                        <td>${Html.escape(AppText.date(a.createdAt))}</td><td>${Html.escape(AppText.date(a.submittedAt))}</td><td>${Html.escape(AppText.date(a.decidedAt))}</td>
                    </tr>`).join('')}</tbody>
                </table></div></div>
            </section>`;
    }

    onClick(event) {
        const act = event.target.closest('[data-status-act]');
        if (act) {
            const action = act.dataset.statusAct;
            if (action === 'revoke') {
                this.content.querySelector('[data-status-form]').innerHTML = `
                    <form class="app-action-form surface" data-status-form-kind="revoke">
                        <textarea class="form-control" name="reason" rows="2" required placeholder="Why is it revoked?"></textarea>
                        <div class="app-actions mt-2">
                            <button class="btn btn-sm btn-danger" type="submit">Revoke</button>
                            <button class="btn btn-sm btn-link" type="button" data-cancel>Cancel</button>
                        </div>
                    </form>`;
                this.content.querySelector('[data-status-form] textarea').focus();
            } else if (action === 'renew') {
                this.renew();
            } else {
                this.run(() => StatusApi.resync(this.status.person.buid));
            }
            return;
        }
        if (event.target.closest('[data-cancel]')) event.target.closest('form').remove();
    }

    onSubmit(event) {
        const form = event.target.closest('form[data-status-form-kind]');
        if (!form) return;
        event.preventDefault();
        this.run(() => StatusApi.revoke(this.status.person.buid, new FormData(form).get('reason')));
    }

    async renew() {
        try {
            const view = await StatusApi.renew(this.status.person.buid);
            window.location.hash = `#prepare/${encodeURIComponent(view.application.id)}`;
        } catch (error) {
            this.showError(error);
        }
    }

    async run(request) {
        try {
            this.render(await request());
        } catch (error) {
            this.showError(error);
        }
    }

    showError(error) {
        const holder = this.content.querySelector('[data-status-form]') || this.content;
        holder.insertAdjacentHTML('afterbegin', `<div class="alert alert-danger app-notice" role="alert">${Html.escape(error.message)}</div>`);
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('status');
    if (root) {
        const page = new StatusPage(root);
        App.registerPage('status', { show: (buid) => page.show(buid), hasDetails: true });
    }
});
