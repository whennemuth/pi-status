/**
 * One application's page (#application/<id>): its header and notices, the route's stages, the requirements, the
 * answers, the documents and the history, and the actions the server says the viewer may take now. An action that
 * needs words (a reason, a note) opens a small form; nothing is offered that the viewer may not do.
 */
class ApplicationPage {

    /** The actions offered as buttons, in order, with what each asks for */
    static ACTIONS = {
        edit: { label: 'Edit', icon: 'fa-pen', style: 'outline-secondary', link: true },
        send: { label: 'Send to the submitters', icon: 'fa-paper-plane', style: 'primary' },
        submit: { label: 'Submit', icon: 'fa-paper-plane', style: 'primary', asks: 'notify' },
        endorse: { label: 'Endorse', icon: 'fa-check', style: 'success' },
        decline: { label: 'Decline', icon: 'fa-xmark', style: 'outline-danger', asks: 'reason', prompt: 'Why are you declining?' },
        retract: { label: 'Retract my decline', icon: 'fa-rotate-left', style: 'outline-secondary' },
        return: { label: 'Return for revision', icon: 'fa-reply', style: 'outline-secondary', asks: 'note', prompt: 'What needs changing?' },
        approve: { label: 'Approve', icon: 'fa-stamp', style: 'success', asks: 'approve' },
        deny: { label: 'Deny', icon: 'fa-ban', style: 'outline-danger', asks: 'reason', prompt: 'Why is it denied? The applicant is told.' },
        withdraw: { label: 'Withdraw', icon: 'fa-box-archive', style: 'outline-secondary', asks: 'optional-reason', prompt: 'Why is it withdrawn? (optional)' },
        reopen: { label: 'Reopen', icon: 'fa-folder-open', style: 'outline-secondary', asks: 'optional-reason', prompt: 'Why is it reopened?' },
        'confirm-dispute': { label: 'Confirm the applicant may apply', icon: 'fa-user-check', style: 'outline-primary' },
        'change-route': { label: 'Change route', icon: 'fa-route', style: 'outline-secondary', asks: 'route' },
        delete: { label: 'Delete draft', icon: 'fa-trash', style: 'outline-danger' }
    };

    constructor(root) {
        this.root = root;
        this.content = root.querySelector('[data-application-content]');
        this.shownId = undefined;
        this.content.addEventListener('click', event => this.onClick(event));
        this.content.addEventListener('submit', event => this.onSubmit(event));
    }

    async show(id) {
        if (!id) {
            PageState.empty(this.content, 'No application chosen', 'Open one from Home or the Queue.');
            return;
        }
        // A fragment change fires popstate and hashchange both: ignore the repeat, but reload when shown again later
        if (id === this.shownId && Date.now() - (this.shownAt || 0) < 1500) {
            return;
        }
        this.shownId = id;
        this.shownAt = Date.now();
        PageState.loading(this.content, `Loading ${id}`);
        try {
            const [view, form] = await Promise.all([ApplicationsApi.get(id), ApplicationsApi.formDefinition()]);
            this.form = form;
            this.render(view);
        } catch (error) {
            this.view = undefined;
            PageState.failed(this.content, `${id} could not be loaded`, error);
        }
    }

    name(buPrincipal) {
        return (this.view && this.view.names[buPrincipal]) || buPrincipal;
    }

    render(view) {
        this.view = view;
        this.routeEditor = undefined;
        const a = view.application;
        const can = (action) => view.allowed.includes(action) && App.mayChange;
        const categories = this.form.categories;
        this.content.innerHTML = `
            <header class="page-header">
                <div>
                    <h1 class="page-title">${Html.escape(a.applicant.name)} <span class="secondary">${Html.escape(a.id)}</span></h1>
                    <p class="page-description">
                        ${AppText.status(a.status)}
                        · ${Html.escape(view.unit.name)}${view.unit.school ? `, ${Html.escape(view.unit.school.name)}` : ''}
                        · ${Html.escape(categories[a.category] || 'Category not chosen')}
                        · ${Html.escape(AppText.approvalType(a.approvalType))}
                        ${a.renews ? ` · ${Html.tag(`Renews ${a.renews}`)}` : ''}
                    </p>
                </div>
            </header>
            ${this.noticesHtml(a)}
            ${this.actionsHtml(view, can)}
            ${a.route.length ? this.routeHtml(a, view) : ''}
            ${this.requirementsHtml(a, can)}
            ${a.decision ? this.decisionHtml(a) : ''}
            ${this.answersHtml(a)}
            ${this.attachmentsHtml(a)}
            ${this.eventsHtml(a)}
        `;
    }

    noticesHtml(a) {
        const notices = [];
        if (a.status === 'Returned' && a.returnNote) {
            notices.push(['warning', 'fa-reply', `<strong>Returned for revision:</strong> ${Html.escape(a.returnNote)}`]);
        }
        const decline = a.route.flatMap(s => s.steps).find(s => s.action === 'declined');
        if (decline) {
            notices.push(['danger', 'fa-xmark', `<strong>Declined by the ${Html.escape(decline.role)}</strong> (${Html.escape(this.name(decline.actedBy))}): ${Html.escape(String(decline.reason).replace(/[.s]+$/, ''))}. It can't be approved until they retract it.`]);
        }
        if (a.deadlineWarning) {
            notices.push(['warning', 'fa-clock', 'Submitted less than a month before the Proposal Summary Form date the policy asks for.']);
        }
        if (a.precheck.class === 'not-eligible' || a.precheck.class === 'not-found') {
            const d = a.precheck.dispute;
            notices.push([d && d.confirmedBy ? 'info' : 'warning', 'fa-user-shield',
                `<strong>Pre-check:</strong> ${Html.escape(a.precheck.basis)}.` +
                (d ? ` Explanation: ${Html.escape(d.explanation)}. ${d.confirmedBy ? `Confirmed by ${Html.escape(this.name(d.confirmedBy))}.` : 'Waiting for an OR staffer to confirm.'}` : '')]);
        }
        if (a.precheck.class === 'not-found' && App.can('application:administer') && App.mayChange) {
            notices.push(['info', 'fa-envelope', `Not in BU's systems yet, so they have no BU login. <button type="button" class="btn btn-sm btn-outline-primary ms-2" data-invite>Send an invitation</button>`]);
        }
        if (!a.applicant.inHuron && a.status !== 'Draft') {
            notices.push(['info', 'fa-circle-info', 'The applicant isn\'t in Huron yet. Nothing waits on that before approval; the status is written to Huron once they are.']);
        }
        return notices.map(([tone, icon, html]) =>
            `<div class="alert alert-${tone} app-notice" role="status"><i class="fas ${icon} me-2" aria-hidden="true"></i>${html}</div>`).join('');
    }

    actionsHtml(view, can) {
        const buttons = Object.entries(ApplicationPage.ACTIONS)
            .filter(([action]) => can(action))
            .map(([action, spec]) => spec.link
                ? `<a class="btn btn-sm btn-${spec.style}" href="#prepare/${encodeURIComponent(view.application.id)}"><i class="fas ${spec.icon} me-1"></i>${spec.label}</a>`
                : `<button type="button" class="btn btn-sm btn-${spec.style}" data-act="${action}"><i class="fas ${spec.icon} me-1"></i>${spec.label}</button>`);
        if (!buttons.length) {
            return App.mayChange ? '' : '<p class="secondary">Viewing only while impersonating.</p>';
        }
        return `<section class="page-section"><div class="app-actions">${buttons.join('')}</div><div data-act-form></div></section>`;
    }

    stepState(step) {
        if (step.skipped) return Html.badge('Skipped', undefined);
        if (step.action === 'endorsed') return Html.badge('Endorsed', 'success');
        if (step.action === 'declined') return Html.badge('Declined', 'danger');
        return Html.badge('Waiting', 'warning');
    }

    routeHtml(a, view) {
        const stages = a.route.map((stage, i) => {
            const state = i < view.openStage ? 'complete' : i === view.openStage ? 'open' : 'later';
            const label = { complete: 'Complete', open: 'Open', later: 'Not open yet' }[state];
            return `
                <li class="app-stage app-stage-${state}">
                    <div class="app-stage-label">Stage ${i + 1} <span class="secondary">· ${label}</span></div>
                    <ul class="app-steps">
                        ${stage.steps.map(step => `
                            <li class="app-step">
                                <span class="app-step-role">${Html.escape(step.role)}</span>
                                <span class="app-step-who">${Html.escape(step.assignee.name)}${step.actedBy && step.assignee.kind === 'role' ? ` (${Html.escape(this.name(step.actedBy))})` : ''}</span>
                                ${step.assignee.kind === 'unassigned' ? Html.badge('Unassigned', 'danger') : state === 'later' && !step.action ? '' : this.stepState(step)}
                                ${step.actedAt ? `<span class="secondary">${Html.escape(AppText.dateTime(step.actedAt))}</span>` : ''}
                                ${step.reason ? `<div class="app-step-reason">${Html.escape(step.reason)}</div>` : ''}
                            </li>`).join('')}
                    </ul>
                </li>`;
        }).join('');
        return `<section class="page-section"><h2 class="section-title">Route</h2><div class="surface"><ol class="app-stages">${stages}</ol></div></section>`;
    }

    requirementsHtml(a, can) {
        if (!a.requirements.length && !can('add-requirement')) {
            return '';
        }
        const rows = a.requirements.map(r => {
            const tone = r.status === 'unmet' ? 'warning' : 'success';
            const marks = can('mark-requirement') || can('waive-requirement')
                ? `<div class="app-requirement-controls">
                        ${can('mark-requirement') ? `
                        <button type="button" class="btn btn-sm btn-outline-secondary" data-requirement="${r.id}" data-mark="${r.status === 'met' ? 'unmet' : 'met'}" ${r.status === 'waived' ? 'hidden' : ''}>Mark ${r.status === 'met' ? 'unmet' : 'met'}</button>` : ''}
                        ${can('waive-requirement') && r.status !== 'waived' ? `<button type="button" class="btn btn-sm btn-outline-secondary" data-requirement="${r.id}" data-waive>Waive</button>` : ''}
                   </div>`
                : '';
            return `
                <li class="app-requirement">
                    ${Html.badge(r.status, tone)}
                    <span class="app-requirement-text">${Html.escape(r.text)}</span>
                    <span class="secondary">added by ${Html.escape(this.name(r.addedBy))}</span>
                    ${r.waiverReason ? `<div class="app-step-reason">Waived: ${Html.escape(r.waiverReason)}</div>` : ''}
                    ${marks}
                </li>`;
        }).join('');
        const add = can('add-requirement') ? `
            <form class="app-inline-form" data-form="add-requirement">
                <input class="form-control form-control-sm" name="text" list="conditionPicklist" placeholder="Something that must be satisfied before approval: type, or pick from the list" required>
                <datalist id="conditionPicklist">${(this.form.conditions || []).map(c => `<option value="${Html.escape(c)}">`).join('')}</datalist>
                <button class="btn btn-sm btn-outline-primary" type="submit">Add requirement</button>
            </form>` : '';
        return `
            <section class="page-section">
                <h2 class="section-title">Requirements</h2>
                <div class="surface">
                    ${rows ? `<ul class="app-requirements">${rows}</ul>` : '<p class="secondary">None.</p>'}
                    ${add}
                    <div data-requirement-form></div>
                </div>
            </section>`;
    }

    decisionHtml(a) {
        const d = a.decision;
        return `
            <section class="page-section">
                <h2 class="section-title">Decision</h2>
                <div class="surface">
                    <p>${AppText.status(d.outcome)} by ${Html.escape(this.name(d.by))}, ${Html.escape(AppText.dateTime(d.at))}</p>
                    ${d.effectiveDate ? `<p>Effective ${Html.escape(AppText.date(d.effectiveDate))}${d.expirationDate ? `, expires ${Html.escape(AppText.date(d.expirationDate))}` : ''}</p>` : ''}
                    ${d.reason ? `<p>Reason: ${Html.escape(d.reason)}</p>` : ''}
                    ${d.conditions && d.conditions.length ? `<p>Conditions of approval:</p><ul>${d.conditions.map(c => `<li>${Html.escape(c)}</li>`).join('')}</ul>` : ''}
                </div>
            </section>`;
    }

    answersHtml(a) {
        const form = this.form.forms[a.formVersion] || this.form.form;
        const applies = (cond) => FormRules.applies(cond, a.category, a.answers.approvalType);
        const value = (field) => {
            const v = a.answers[field.id];
            if (v === undefined || v === '') return '<span class="secondary">Not answered</span>';
            if (field.type === 'yes-no' || field.type === 'yes-no-na') return Html.escape({ yes: 'Yes', no: 'No', na: 'Not applicable' }[v] || v);
            if (field.type === 'choice') return Html.escape((field.options.find(o => o.value === v) || {}).label || v);
            if (field.type === 'date') return Html.escape(AppText.date(v));
            return Html.escape(v);
        };
        const sections = form.sections.filter(s => applies(s.showWhen)).map(section => `
            <h3 class="app-answers-heading">${Html.escape(section.title)}</h3>
            <dl class="app-answers">
                ${section.fields.filter(f => applies(f.showWhen)).map(f => `<dt>${Html.escape(f.label)}</dt><dd>${value(f)}</dd>`).join('')}
            </dl>`).join('');
        return `<section class="page-section"><h2 class="section-title">Application <span class="secondary">(form version ${a.formVersion})</span></h2><div class="surface">${sections}</div></section>`;
    }

    attachmentsHtml(a) {
        const kind = { letter: 'Letter of recommendation', cv: 'CV', other: 'Other' };
        const rows = a.attachments.map(f => `<tr><td>${Html.escape(kind[f.kind])}</td><td>${Html.escape(f.name)}</td><td>${f.version}</td><td>${Html.escape(this.name(f.uploadedBy))}</td><td>${Html.escape(AppText.date(f.uploadedAt))}</td></tr>`).join('');
        return `
            <section class="page-section">
                <h2 class="section-title">Documents</h2>
                <div class="surface surface-flush">
                    ${rows ? `<div class="table-responsive"><table class="table data-table"><thead><tr><th>Kind</th><th>File</th><th>Version</th><th>By</th><th>On</th></tr></thead><tbody>${rows}</tbody></table></div>`
                        : '<p class="secondary p-3 mb-0">None attached yet.</p>'}
                </div>
            </section>`;
    }

    eventsHtml(a) {
        const items = [...a.events].reverse().map(e => `
            <li class="app-event">
                <span class="secondary">${Html.escape(AppText.dateTime(e.at))}</span>
                <strong>${Html.escape(this.name(e.actor))}</strong> ${Html.escape(e.what)}${e.detail ? `: <span class="app-event-detail">${Html.escape(e.detail)}</span>` : ''}
            </li>`).join('');
        return `<section class="page-section"><h2 class="section-title">History</h2><div class="surface"><ul class="app-events">${items}</ul></div></section>`;
    }

    // --- Actions ---------------------------------------------------------------------------------------------------

    onClick(event) {
        const act = event.target.closest('[data-act]');
        if (act) {
            this.startAction(act.dataset.act);
            return;
        }
        const mark = event.target.closest('[data-mark]');
        if (mark) {
            this.run('mark-requirement', { requirementId: mark.dataset.requirement, requirementStatus: mark.dataset.mark });
            return;
        }
        const waive = event.target.closest('[data-waive]');
        if (waive) {
            const holder = this.content.querySelector('[data-requirement-form]');
            holder.innerHTML = `
                <form class="app-inline-form" data-form="waive" data-requirement="${waive.dataset.requirement}">
                    <input class="form-control form-control-sm" name="reason" placeholder="Why it's waived" required>
                    <button class="btn btn-sm btn-primary" type="submit">Waive</button>
                    <button class="btn btn-sm btn-link" type="button" data-cancel>Cancel</button>
                </form>`;
            holder.querySelector('input').focus();
            return;
        }
        const condition = event.target.closest('[data-add-condition]');
        if (condition) {
            const area = condition.closest('form').querySelector('[name="conditions"]');
            area.value = `${area.value.trim() ? `${area.value.trim()}
` : ''}${condition.dataset.addCondition}`;
            return;
        }
        if (event.target.closest('[data-invite]')) {
            postSectionData('/api/invitations', { applicationId: this.view.application.id }).catch(error => this.showError(error));
            return;
        }
        if (event.target.closest('[data-cancel]') && !event.target.closest('[data-route-editor]')) {
            event.target.closest('form').remove();
        }
    }

    startAction(action) {
        const spec = ApplicationPage.ACTIONS[action];
        const holder = this.content.querySelector('[data-act-form]');
        if (this.routeEditor) {
            this.routeEditor.close();
            this.routeEditor = undefined;
        }
        if (action === 'delete') {
            if (window.confirm('Delete this draft? This can\'t be undone.')) {
                ApplicationsApi.remove(this.view.application.id)
                    .then(() => { window.location.hash = '#home'; })
                    .catch(error => this.showError(error));
            }
            return;
        }
        if (!spec.asks) {
            this.run(action, {});
            return;
        }
        if (spec.asks === 'route') {
            this.routeEditor = new RouteEditor(holder, this.view, this.form, (input) => this.run('change-route', input), () => { this.routeEditor = undefined; holder.replaceChildren(); });
            return;
        }
        // Today in the viewer's own time zone, not UTC
        const now = new Date();
        const today = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
        const fields = {
            reason: `<textarea class="form-control" name="reason" rows="2" required placeholder="${Html.escape(spec.prompt)}"></textarea>`,
            'optional-reason': `<textarea class="form-control" name="reason" rows="2" placeholder="${Html.escape(spec.prompt)}"></textarea>`,
            note: `<textarea class="form-control" name="note" rows="2" required placeholder="${Html.escape(spec.prompt)}"></textarea>`,
            notify: `<div class="form-check"><input class="form-check-input" type="checkbox" name="notifyApplicant" id="notifyApplicant">
                     <label class="form-check-label" for="notifyApplicant">Email the applicant that an application about them was submitted</label></div>
                     <p class="form-text">They're told the decision either way.</p>`,
            approve: `<label class="form-label">Effective date</label>
                      <input class="form-control form-control-sm app-date" type="date" name="effectiveDate" value="${today}">
                      <label class="form-label mt-2">Conditions of approval (one per line, optional)</label>
                      <textarea class="form-control" name="conditions" rows="2"></textarea>
                      ${(this.form.conditions || []).length ? `<div class="app-picklist"><span class="secondary">From the picklist:</span> ${this.form.conditions.map(c => `<button type="button" class="btn btn-sm btn-outline-secondary" data-add-condition="${Html.escape(c)}">${Html.escape(c)}</button>`).join('')}</div>` : ''}`
        }[spec.asks];
        holder.innerHTML = `
            <form class="app-action-form surface" data-form="${action}">
                ${fields}
                <div class="app-actions mt-2">
                    <button class="btn btn-sm btn-${spec.style.replace('outline-', '')}" type="submit">${spec.label}</button>
                    <button class="btn btn-sm btn-link" type="button" data-cancel>Cancel</button>
                </div>
            </form>`;
        const first = holder.querySelector('textarea, input');
        if (first) first.focus();
    }

    onSubmit(event) {
        const form = event.target.closest('form[data-form]');
        if (!form || form.closest('[data-route-editor]')) return;
        event.preventDefault();
        const data = new FormData(form);
        const action = form.dataset.form;
        if (action === 'add-requirement') {
            this.run('add-requirement', { text: data.get('text') });
        } else if (action === 'waive') {
            this.run('waive-requirement', { requirementId: form.dataset.requirement, reason: data.get('reason') });
        } else {
            this.run(action, {
                reason: data.get('reason') || undefined,
                note: data.get('note') || undefined,
                notifyApplicant: data.get('notifyApplicant') === 'on',
                effectiveDate: data.get('effectiveDate') || undefined,
                conditions: data.get('conditions') ? String(data.get('conditions')).split('\n') : undefined
            });
        }
    }

    async run(action, input) {
        try {
            const view = await ApplicationsApi.act(this.view.application.id, action, input);
            this.render(view);
        } catch (error) {
            this.showError(error);
        }
    }

    showError(error) {
        const holder = this.content.querySelector('[data-act-form]') || this.content;
        holder.insertAdjacentHTML('afterbegin', `<div class="alert alert-danger app-notice" role="alert">${Html.escape(error.message)}</div>`);
    }
}

/**
 * Changing a route in progress (OR staffers): reassign, move or remove the steps whose reviewers haven't acted, add
 * steps and stages, with a required reason. Completed stages and acted steps are shown but can't change, the roles every
 * route keeps can't be removed, and the final approver stays alone and last; the server checks all of it again.
 */
class RouteEditor {
    constructor(holder, view, form, submit, cancel) {
        this.holder = holder;
        this.view = view;
        this.form = form;
        this.submit = submit;
        this.cancel = cancel;
        this.open = view.openStage;
        this.stages = view.application.route.map((stage, i) => ({
            complete: i < view.openStage,
            steps: stage.steps.map(step => ({ id: step.id, role: step.role, kind: step.kind, assignee: step.assignee, acted: !!step.action || !!step.skipped }))
        }));
        this.picking = undefined;
        holder.addEventListener('click', this.onClick = (event) => this.click(event));
        holder.addEventListener('input', this.onInput = (event) => this.input(event));
        holder.addEventListener('change', this.onChange = (event) => this.change(event));
        holder.addEventListener('submit', this.onSubmit = (event) => this.send(event));
        this.render();
    }

    /** Stages a step may move to: open or later, never the final approver's */
    targets() {
        return this.stages.map((stage, i) => i).filter(i => i < this.stages.length - 1 && !this.stages[i].complete);
    }

    render() {
        const last = this.stages.length - 1;
        const locked = this.form.lockedRoles || [];
        const roles = (this.form.buffet || []).filter(r => r.fill !== 'final');
        const stageLabel = (i) => i === last ? 'Last stage' : `Stage ${i + 1}${this.stages[i].complete ? ' · complete' : i === this.open ? ' · open' : ''}`;
        const targetOptions = (current) => [...this.targets().map(i => `<option value="${i}" ${i === current ? 'selected' : ''}>Stage ${i + 1}</option>`), '<option value="new">A new stage, before the final approver</option>'].join('');
        const stepRow = (step, i, j) => {
            const fixed = step.acted || this.stages[i].complete || i === last;
            const picking = this.picking && this.picking.stage === i && this.picking.step === j;
            return `
                <li class="route-edit-step">
                    <span class="app-step-role">${Html.escape(step.role)}</span>
                    <span class="app-step-who">${Html.escape(step.assignee.name)}</span>
                    ${step.assignee.kind === 'unassigned' ? Html.badge('Unassigned', 'danger') : ''}
                    ${fixed ? `<span class="secondary">${step.acted ? 'Has acted: can\'t change' : i === last ? 'Always last' : 'Stage complete'}</span>` : `
                        ${step.assignee.kind === 'role' ? '' : `<button type="button" class="btn btn-sm btn-outline-secondary" data-route-reassign="${i}.${j}">Reassign</button>`}
                        <select class="form-select form-select-sm route-edit-move" data-route-move="${i}.${j}" aria-label="Move to">${targetOptions(i)}</select>
                        ${locked.includes(step.role) ? '' : `<button type="button" class="btn btn-sm btn-outline-danger" data-route-remove="${i}.${j}" aria-label="Remove ${Html.escape(step.role)}"><i class="fas fa-xmark"></i></button>`}`}
                    ${picking ? this.pickerHtml('reassign') : ''}
                </li>`;
        };
        this.holder.innerHTML = `
            <form class="app-action-form surface" data-route-editor>
                <h3 class="app-answers-heading mt-0">Change the route</h3>
                <p class="form-text">Only the steps whose reviewers haven't acted can change, so a decline can't be bypassed this way. Those the change puts in the open stage are told it's waiting on them.</p>
                <ol class="route-edit-stages">
                    ${this.stages.map((stage, i) => `<li><div class="app-stage-label">${stageLabel(i)}</div><ul class="app-steps">${stage.steps.map((step, j) => stepRow(step, i, j)).join('')}</ul></li>`).join('')}
                </ol>
                <div class="route-edit-add">
                    <span class="form-label mb-0">Add a step:</span>
                    <select class="form-select form-select-sm" data-route-add-role aria-label="Role">${roles.map(r => `<option value="${Html.escape(r.id)}">${Html.escape(r.label)}</option>`).join('')}</select>
                    <select class="form-select form-select-sm" data-route-add-stage aria-label="Stage">${targetOptions(this.open)}</select>
                    <button type="button" class="btn btn-sm btn-outline-primary" data-route-add>Choose who</button>
                </div>
                ${this.picking && this.picking.adding ? this.pickerHtml('add') : ''}
                <div data-route-message></div>
                <label class="form-label mt-2" for="routeReason">Why the route changes</label>
                <textarea id="routeReason" class="form-control" name="reason" rows="2" required>${Html.escape(this.reason || '')}</textarea>
                <div class="app-actions mt-2">
                    <button class="btn btn-sm btn-primary" type="submit">Change the route</button>
                    <button class="btn btn-sm btn-link" type="button" data-route-cancel>Cancel</button>
                </div>
            </form>`;
        const search = this.holder.querySelector('[data-route-search]');
        if (search) search.focus();
    }

    pickerHtml(kind) {
        const office = kind === 'add' && this.picking.fill === 'office';
        return office
            ? `<div class="route-edit-picker"><button type="button" class="btn btn-sm btn-outline-primary" data-route-office>Add: any OR staffer</button>
                <button type="button" class="btn btn-sm btn-link" data-route-unpick>Cancel</button></div>`
            : `<div class="route-edit-picker">
                <input class="form-control form-control-sm" data-route-search placeholder="Search for the person by name" autocomplete="off">
                <ul class="people-picker-matches" data-route-matches></ul>
                <button type="button" class="btn btn-sm btn-link" data-route-unpick>Cancel</button>
            </div>`;
    }

    message(text) {
        const holder = this.holder.querySelector('[data-route-message]');
        if (holder) holder.innerHTML = `<div class="alert alert-warning app-notice mt-2">${Html.escape(text)}</div>`;
    }

    at(path) {
        const [i, j] = path.split('.').map(Number);
        return { i, j, step: this.stages[i].steps[j] };
    }

    /** Move a step to another stage (or a new one before the final approver's), dropping any stage left empty */
    move(i, j, to) {
        const [step] = this.stages[i].steps.splice(j, 1);
        if (to === 'new') {
            this.stages.splice(this.stages.length - 1, 0, { complete: false, steps: [step] });
        } else {
            this.stages[Number(to)].steps.push(step);
        }
        this.stages = this.stages.filter(stage => stage.steps.length);
    }

    keepReason() {
        const area = this.holder.querySelector('[name="reason"]');
        if (area) this.reason = area.value;
    }

    click(event) {
        const t = event.target;
        if (!t.closest('[data-route-editor]')) return;
        this.keepReason();
        if (t.closest('[data-route-cancel]')) return this.close(), this.cancel();
        const reassign = t.closest('[data-route-reassign]');
        if (reassign) {
            const { i, j } = this.at(reassign.dataset.routeReassign);
            this.picking = { stage: i, step: j };
            return this.render();
        }
        const remove = t.closest('[data-route-remove]');
        if (remove) {
            const { i, j } = this.at(remove.dataset.routeRemove);
            this.stages[i].steps.splice(j, 1);
            this.stages = this.stages.filter(stage => stage.steps.length);
            return this.render();
        }
        if (t.closest('[data-route-add]')) {
            const roleId = this.holder.querySelector('[data-route-add-role]').value;
            const role = (this.form.buffet || []).find(r => r.id === roleId);
            if (!role) return;
            this.picking = { adding: true, role: role.label, fill: role.fill, to: this.holder.querySelector('[data-route-add-stage]').value };
            return this.render();
        }
        if (t.closest('[data-route-unpick]')) {
            this.picking = undefined;
            return this.render();
        }
        if (t.closest('[data-route-office]')) {
            return this.place({ kind: 'role', role: 'ORStaffer', name: 'Office of Research' });
        }
        const pick = t.closest('[data-route-pick]');
        if (pick) return this.place({ kind: 'person', buPrincipal: pick.dataset.routePick, name: pick.dataset.name });
    }

    /** Put the picked assignee on the step being reassigned, or on the step being added */
    place(assignee) {
        const p = this.picking;
        if (p.adding) {
            const step = { role: p.role, kind: 'review', assignee, acted: false };
            if (p.to === 'new') {
                this.stages.splice(this.stages.length - 1, 0, { complete: false, steps: [step] });
            } else {
                this.stages[Number(p.to)].steps.push(step);
            }
        } else {
            this.stages[p.stage].steps[p.step].assignee = assignee;
        }
        this.picking = undefined;
        this.render();
    }

    async input(event) {
        if (!event.target.matches('[data-route-search]')) return;
        const q = event.target.value.trim();
        const list = this.holder.querySelector('[data-route-matches]');
        if (q.length < 2) return list.replaceChildren();
        try {
            const { people } = await ApplicationsApi.search(q);
            if (event.target.value.trim() !== q) return;
            const withLogin = people.filter(p => p.buPrincipal);
            list.innerHTML = withLogin.length
                ? withLogin.map(p => `<li><button type="button" class="btn btn-link btn-sm" data-route-pick="${Html.escape(p.buPrincipal)}" data-name="${Html.escape(p.name)}">${Html.escape(p.name)}</button> <span class="secondary">${Html.escape(p.title || '')}</span></li>`).join('')
                : '<li class="secondary">No one with a BU login found.</li>';
        } catch (error) {
            list.innerHTML = `<li class="text-danger">${Html.escape(error.message)}</li>`;
        }
    }

    change(event) {
        const select = event.target.closest('[data-route-move]');
        if (!select) return;
        this.keepReason();
        const { i, j } = this.at(select.dataset.routeMove);
        if (select.value !== String(i)) this.move(i, j, select.value);
        this.render();
    }

    send(event) {
        if (!event.target.closest('[data-route-editor]')) return;
        event.preventDefault();
        this.keepReason();
        if (!this.reason || !this.reason.trim()) return this.message('Say why the route changes.');
        this.submit({
            reason: this.reason,
            route: this.stages.map(stage => ({ steps: stage.steps.map(step => ({ ...(step.id && { id: step.id }), role: step.role, assignee: step.assignee })) }))
        });
    }

    close() {
        this.holder.removeEventListener('click', this.onClick);
        this.holder.removeEventListener('input', this.onInput);
        this.holder.removeEventListener('change', this.onChange);
        this.holder.removeEventListener('submit', this.onSubmit);
    }
}

/** The form's show/hide rules, as the server has them (src/domain/FormDefinition.ts) */
const FormRules = {
    applies(condition, category, approvalType) {
        if (!condition) return true;
        if (condition.categories && (!category || !condition.categories.includes(category))) return false;
        if (condition.notCategories && category && condition.notCategories.includes(category)) return false;
        if (condition.approvalType && condition.approvalType !== approvalType) return false;
        return true;
    },
    blanketAllowed: (category) => !['postdoc', 'lecturer'].includes(category)
};

window.addEventListener('load', function () {
    const root = document.getElementById('application');
    if (root) {
        const page = new ApplicationPage(root);
        App.registerPage('application', { show: (id) => page.show(id), hasDetails: true });
    }
});
