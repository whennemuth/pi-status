/**
 * Preparing an application (#prepare for a new one, #prepare/<id> to edit a draft or a returned application): choose
 * the applicant (search, "Prepare for Myself" for submitters, or a future faculty member not in the records), see the
 * pre-check, fill in the form's sections for the applicant's category, attach documents, then send the draft to the
 * submitters or, as a submitter, submit it.
 */
class PreparePage {
    constructor(root) {
        this.root = root;
        this.content = root.querySelector('[data-prepare-content]');
        this.content.addEventListener('input', event => this.onInput(event));
        this.content.addEventListener('change', event => this.onChange(event));
        this.content.addEventListener('click', event => this.onClick(event));
        this.content.addEventListener('submit', event => this.onSubmit(event));
    }

    async show(id) {
        if (id === this.shownId && Date.now() - (this.shownAt || 0) < 1500) return;
        this.shownId = id;
        this.shownAt = Date.now();
        PageState.loading(this.content, 'Loading');
        try {
            this.definition = await ApplicationsApi.formDefinition();
            if (id) {
                this.renderForm(await ApplicationsApi.get(id));
            } else {
                this.renderChooser();
            }
        } catch (error) {
            PageState.failed(this.content, 'The application could not be loaded', error);
        }
    }

    // --- Choosing the applicant ------------------------------------------------------------------------------------

    renderChooser() {
        this.view = undefined;
        const units = this.definition.units.map(u => `<option value="${Html.escape(u.code)}">${Html.escape(u.name)}</option>`).join('');
        this.content.innerHTML = `
            <header class="page-header">
                <div>
                    <h1 class="page-title">Prepare an application</h1>
                    <p class="page-description">For someone else, or, as a submitter, for yourself. The applicant's department submits it.</p>
                </div>
            </header>
            <section class="page-section">
                <div class="surface">
                    <label for="applicantSearch" class="form-label">Applicant</label>
                    <input id="applicantSearch" class="form-control" data-search placeholder="Name or BUID" autocomplete="off">
                    <ul class="prepare-matches" data-matches></ul>
                    ${App.can('application:submit') && App.mayChange ? '<button type="button" class="btn btn-sm btn-outline-primary mt-2" data-for-myself><i class="fas fa-user me-1"></i>Prepare for Myself</button>' : ''}
                    <details class="mt-3">
                        <summary>Not found? A faculty member whose appointment starts in the future</summary>
                        <p class="form-text">Only for category (iii): someone who isn't in BU's HR records or Huron yet. An OR staffer must confirm them before the application can be submitted.</p>
                        <form class="prepare-not-found" data-form="not-found">
                            <input class="form-control form-control-sm" name="name" placeholder="Name" required>
                            <input class="form-control form-control-sm" name="email" type="email" placeholder="Email" required>
                            <select class="form-select form-select-sm" name="unit" required><option value="">Their department</option>${units}</select>
                            <textarea class="form-control form-control-sm" name="explanation" rows="2" placeholder="Their appointment: start date, Provost approval" required></textarea>
                            <button class="btn btn-sm btn-outline-primary" type="submit">Start the application</button>
                        </form>
                    </details>
                    <div data-chooser-error></div>
                </div>
            </section>`;
    }

    async search(q) {
        const list = this.content.querySelector('[data-matches]');
        if (q.trim().length < 2) {
            list.replaceChildren();
            return;
        }
        const asked = q;
        const { people } = await ApplicationsApi.search(q);
        if (asked !== this.content.querySelector('[data-search]').value) return;
        list.innerHTML = people.length
            ? people.map(p => `<li><button type="button" class="btn btn-link" data-pick="${Html.escape(p.buid)}">${Html.escape(p.name)}</button>
                <span class="secondary">${Html.escape(p.title || '')}${p.unitName ? `, ${Html.escape(p.unitName)}` : ''} · ${Html.escape(p.buid)}</span></li>`).join('')
            : '<li class="secondary">No one found.</li>';
    }

    async start(body) {
        try {
            const view = await ApplicationsApi.create(body);
            this.shownId = view.application.id;
            this.shownAt = Date.now();
            history.replaceState(null, '', `#prepare/${encodeURIComponent(view.application.id)}`);
            this.renderForm(view);
        } catch (error) {
            this.content.querySelector('[data-chooser-error]').innerHTML = `<div class="alert alert-danger mt-3">${Html.escape(error.message)}</div>`;
        }
    }

    // --- The form --------------------------------------------------------------------------------------------------

    renderForm(view) {
        this.view = view;
        const a = view.application;
        const can = (action) => view.allowed.includes(action) && App.mayChange;
        if (!can('edit')) {
            window.location.hash = `#application/${encodeURIComponent(a.id)}`;
            return;
        }
        const categories = this.definition.categories;
        this.content.innerHTML = `
            <header class="page-header">
                <div>
                    <h1 class="page-title">${Html.escape(a.applicant.name)} <span class="secondary">${Html.escape(a.id)}</span></h1>
                    <p class="page-description">${AppText.status(a.status)} · ${Html.escape(view.unit.name)} · prepared by ${Html.escape(view.names[a.preparer] || a.preparer)}${a.renews ? ` · ${Html.tag(`Renews ${a.renews}`)}` : ''}</p>
                </div>
                <div class="page-actions"><a class="btn btn-sm btn-outline-secondary" href="#application/${encodeURIComponent(a.id)}">View application</a></div>
            </header>
            ${a.status === 'Returned' && a.returnNote ? `<div class="alert alert-warning app-notice"><strong>Returned for revision:</strong> ${Html.escape(a.returnNote)}</div>` : ''}
            ${this.precheckHtml(a)}
            <form data-form="application" novalidate>
                <section class="page-section">
                    <div class="surface">
                        <label class="form-label" for="category">Category</label>
                        <select class="form-select" id="category" name="category">
                            <option value="">Choose the applicant's category</option>
                            ${Object.entries(categories).map(([value, label]) => `<option value="${value}" ${a.category === value ? 'selected' : ''}>${Html.escape(label)}</option>`).join('')}
                        </select>
                    </div>
                </section>
                <div data-sections></div>
                <div data-route-preview></div>
                ${this.attachmentsHtml(a, can)}
                <div data-form-message></div>
                <div class="app-actions prepare-buttons">
                    <button type="submit" class="btn btn-sm btn-outline-primary"><i class="fas fa-floppy-disk me-1"></i>Save</button>
                    ${can('send') ? '<button type="button" class="btn btn-sm btn-primary" data-do="send"><i class="fas fa-paper-plane me-1"></i>Save and send to the submitters</button>' : ''}
                    ${can('submit') ? `
                        <span class="form-check prepare-notify"><input class="form-check-input" type="checkbox" id="prepareNotify" name="notifyApplicant">
                        <label class="form-check-label" for="prepareNotify">Email the applicant that it was submitted</label></span>
                        <button type="button" class="btn btn-sm btn-primary" data-do="submit"><i class="fas fa-paper-plane me-1"></i>Save and ${a.status === 'Returned' ? 'resubmit' : 'submit'}</button>` : ''}
                    ${can('delete') ? '<button type="button" class="btn btn-sm btn-outline-danger" data-do="delete"><i class="fas fa-trash me-1"></i>Delete draft</button>' : ''}
                </div>
            </form>`;
        this.renderSections();
    }

    precheckHtml(a) {
        const p = a.precheck;
        const text = {
            'automatic': ['info', 'This person appears to have PI status already, through their appointment. Usually no application is needed; continue only if the records are wrong.'],
            'not-eligible': ['danger', 'The policy gives this person no PI privileges, so the application can\'t be submitted unless an OR staffer confirms the records are wrong.'],
            'with-approval': ['success', 'This person may apply with approval. The likely category is selected below.'],
            'not-found': ['warning', 'Not in BU\'s HR records or Huron: allowed only for a faculty member whose appointment starts in the future. An OR staffer must confirm them before it can be submitted.']
        }[p.class];
        const name = (buPrincipal) => Html.escape(this.view.names[buPrincipal] || buPrincipal);
        const d = p.dispute;
        const disputeForm = `<form class="app-inline-form mt-2" data-form="dispute"><input class="form-control form-control-sm" name="dispute" placeholder="Why the records are wrong" required><button class="btn btn-sm btn-outline-danger" type="submit">${d ? 'Dispute again' : 'Dispute'}</button></form>`;
        const dispute = d
            ? `<p class="mb-0 mt-2">Explanation: ${Html.escape(d.explanation.replace(/[.\s]+$/, ''))}. ${d.confirmedBy ? `Confirmed by ${name(d.confirmedBy)}.`
                : d.rejectedBy ? `<strong>${name(d.rejectedBy)} found they may not apply:</strong> ${Html.escape(d.rejection)}` : 'Waiting for an OR staffer to confirm.'}</p>`
              + (d.rejectedBy && p.class === 'not-eligible' ? disputeForm : '')
            : p.class === 'not-eligible' ? disputeForm : '';
        return `<div class="alert alert-${text[0]} app-notice"><strong>Pre-check:</strong> ${Html.escape(p.basis)}. ${text[1]}${dispute}</div>`;
    }

    attachmentsHtml(a, can) {
        const listed = a.attachments.length
            ? `<ul class="prepare-files">${a.attachments.map(f => `<li>${Html.escape({ letter: 'Letter', cv: 'CV', other: 'Other' }[f.kind])}: ${Html.escape(f.name)} <span class="secondary">v${f.version}</span></li>`).join('')}</ul>`
            : '<p class="secondary">None attached yet.</p>';
        const letter = can('attach-letter')
            ? '<label class="form-label">Letter of recommendation</label><input class="form-control form-control-sm" type="file" data-attach="letter">'
            : '<p class="form-text">The letter of recommendation is attached by the department (a submitter, or the chair or director).</p>';
        return `
            <section class="page-section">
                <h2 class="section-title">Section 5: Documents</h2>
                <div class="surface">
                    ${listed}
                    <p class="form-text">The letter must address: how the project fits the unit's interests; the applicant's qualifications for external funding;
                    their ability to carry out a PI's responsibilities, including managing finances and staff; and, for postdocs, the mentoring and reappointment plans.</p>
                    ${letter}
                    <label class="form-label mt-2">Updated CV</label><input class="form-control form-control-sm" type="file" data-attach="cv">
                    <label class="form-label mt-2">Other document</label><input class="form-control form-control-sm" type="file" data-attach="other">
                    <p class="form-text">In this mockup only the file's name is kept.</p>
                </div>
            </section>`;
    }

    /** The answers as the form holds them now (unsaved changes included) */
    currentAnswers() {
        const form = this.content.querySelector('form[data-form="application"]');
        const answers = { ...this.view.application.answers };
        for (const el of form.querySelectorAll('[data-field]')) {
            if (el.type === 'radio') {
                if (el.checked) answers[el.name] = el.value;
            } else {
                answers[el.name] = el.value;
            }
        }
        return answers;
    }

    renderSections() {
        const a = this.view.application;
        const holder = this.content.querySelector('[data-sections]');
        const answers = holder.childElementCount ? this.currentAnswers() : { ...a.answers };
        const category = this.content.querySelector('#category').value || undefined;
        if (!FormRules.blanketAllowed(category)) answers.approvalType = 'one-time';
        const applies = (cond) => FormRules.applies(cond, category, answers.approvalType);
        holder.innerHTML = this.definition.form.sections.filter(s => applies(s.showWhen)).map(section => `
            <section class="page-section">
                <h2 class="section-title">${Html.escape(section.title)}</h2>
                <div class="surface">
                    ${section.description ? `<p class="form-text">${Html.escape(section.description)}</p>` : ''}
                    ${section.fields.filter(f => applies(f.showWhen)).map(f => this.fieldHtml(f, answers[f.id], category)).join('')}
                </div>
            </section>`).join('');
        this.updateDeadlineWarning();
        this.renderRoutePreview(category, answers.approvalType);
    }

    /**
     * Who the application would go to on submission, from the plate (routing template) the pairings choose and the approver directory
     * (stubbed: the real lookup walks Huron's organization tree up from the applicant's department)
     */
    async renderRoutePreview(category, approvalType) {
        const holder = this.content.querySelector('[data-route-preview]');
        const a = this.view.application;
        if (!holder || a.status !== 'Draft' || a.applicant.buid.startsWith('NEW-')) return;
        const asked = `${category}|${approvalType}`;
        this.previewAsked = asked;
        try {
            const params = new URLSearchParams({ applicant: a.applicant.buid, category: category || '', approvalType: approvalType || '' });
            const { route, plate, unit } = await fetchSectionData(`/api/approvers/resolve?${params}`);
            if (this.previewAsked !== asked) return;
            holder.innerHTML = `
                <section class="page-section">
                    <h2 class="section-title">Who this application goes to</h2>
                    <div class="surface">
                        <p class="form-text">On submission, routed by the Office of Research's "${Html.escape(plate)}" routing template, with the people the approver directory lists for ${Html.escape(unit.name)}${unit.school ? `, ${Html.escape(unit.school.name)}` : ''}. Reviewers in a stage act at the same time, in any order; stages follow one another.</p>
                        <ol class="app-stages">${route.map((stage, i) => `
                            <li class="app-stage app-stage-later"><div class="app-stage-label">Stage ${i + 1}</div>
                            <ul class="app-steps">${stage.steps.map(s => `<li class="app-step"><span class="app-step-role">${Html.escape(s.role)}</span>
                                <span class="app-step-who">${Html.escape(s.assignee.name)}</span>${s.assignee.kind === 'unassigned' ? Html.badge('Unassigned', 'danger') : ''}</li>`).join('')}</ul></li>`).join('')}
                        </ol>
                    </div>
                </section>`;
        } catch (error) {
            holder.innerHTML = `<div class="alert alert-warning app-notice">Who it goes to couldn't be worked out: ${Html.escape(error.message)}</div>`;
        }
    }

    fieldHtml(field, value, category) {
        const v = value === undefined ? '' : value;
        const id = `field-${field.id}`;
        const label = `<label class="form-label" for="${id}">${Html.escape(field.label)}${field.required && !field.prefilled ? ' <span class="text-danger" aria-hidden="true">*</span>' : ''}</label>`;
        const help = field.help ? `<div class="form-text">${Html.escape(field.help)}</div>` : '';
        const attrs = `id="${id}" name="${field.id}" data-field`;
        let control;
        switch (field.type) {
            case 'textarea':
                control = `<textarea class="form-control" rows="3" ${attrs}>${Html.escape(v)}</textarea>`;
                break;
            case 'yes-no':
            case 'yes-no-na': {
                const options = [['yes', 'Yes'], ['no', 'No'], ...(field.type === 'yes-no-na' ? [['na', 'Not applicable']] : [])];
                return `<fieldset class="prepare-field"><legend class="form-label fs-6">${Html.escape(field.label)}</legend>
                    ${options.map(([o, l]) => `<span class="form-check form-check-inline"><input class="form-check-input" type="radio" name="${field.id}" id="${id}-${o}" value="${o}" data-field ${v === o ? 'checked' : ''}>
                    <label class="form-check-label" for="${id}-${o}">${l}</label></span>`).join('')}${help}</fieldset>`;
            }
            case 'choice': {
                const options = field.options.filter(o => field.id !== 'approvalType' || o.value !== 'blanket' || FormRules.blanketAllowed(category));
                return `<fieldset class="prepare-field"><legend class="form-label fs-6">${Html.escape(field.label)}</legend>
                    ${options.map(o => `<div class="form-check"><input class="form-check-input" type="radio" name="${field.id}" id="${id}-${o.value}" value="${o.value}" data-field ${v === o.value ? 'checked' : ''}>
                    <label class="form-check-label" for="${id}-${o.value}">${Html.escape(o.label)}</label></div>`).join('')}${help}</fieldset>`;
            }
            default:
                control = `<input class="form-control" type="${field.type === 'number' ? 'number' : field.type}" value="${Html.escape(v)}" ${attrs} ${field.prefilled ? 'readonly' : ''}>`;
        }
        // OR staffers may fill a one-time project's end date from HRS instead (stubbed)
        const hrs = field.id === 'projectEndDate' && App.can('application:administer')
            ? '<button type="button" class="btn btn-sm btn-outline-secondary mt-1" data-hrs-lookup><i class="fas fa-magnifying-glass me-1"></i>Fill from an HRS proposal or award</button><div data-hrs-result></div>' : '';
        return `<div class="prepare-field">${label}${control}${help}${hrs}${field.id === 'deadline' ? '<div data-deadline-warning></div>' : ''}</div>`;
    }

    updateDeadlineWarning() {
        const input = this.content.querySelector('[name="deadline"]');
        const warning = this.content.querySelector('[data-deadline-warning]');
        if (!input || !warning) return;
        const monthAhead = new Date();
        monthAhead.setMonth(monthAhead.getMonth() + 1);
        const close = input.value && new Date(`${input.value}T00:00:00`) < monthAhead;
        warning.innerHTML = close
            ? '<div class="alert alert-warning py-1 px-2 mt-1 mb-0">Under a month away: the policy asks for a month. You can still submit; reviewers will see the warning.</div>'
            : '';
    }

    // --- Events ----------------------------------------------------------------------------------------------------

    onInput(event) {
        if (event.target.matches('[data-search]')) {
            this.search(event.target.value).catch(() => {});
        }
        if (event.target.name === 'deadline') {
            this.updateDeadlineWarning();
        }
    }

    onChange(event) {
        if (event.target.id === 'category' || event.target.name === 'approvalType') {
            this.renderSections();
        }
        const attach = event.target.closest('[data-attach]');
        if (attach && attach.files.length) {
            this.save({ attach: [{ kind: attach.dataset.attach, name: attach.files[0].name }] });
        }
    }

    onClick(event) {
        const pick = event.target.closest('[data-pick]');
        if (pick) return this.start({ applicantBuid: pick.dataset.pick });
        if (event.target.closest('[data-for-myself]')) return this.start({ forMyself: true });
        if (event.target.closest('[data-hrs-lookup]')) {
            const title = (this.content.querySelector('[name="projectTitle"]') || {}).value || '';
            const result = this.content.querySelector('[data-hrs-result]');
            fetchSectionData(`/api/hrs/awards/search?q=${encodeURIComponent(title)}`)
                .catch(error => { result.innerHTML = `<div class="form-text text-danger">${Html.escape(error.message)}</div>`; });
            return;
        }
        const button = event.target.closest('[data-do]');
        if (!button) return;
        const what = button.dataset.do;
        if (what === 'delete') {
            if (window.confirm('Delete this draft? This can\'t be undone.')) {
                ApplicationsApi.remove(this.view.application.id).then(() => { window.location.hash = '#home'; }).catch(error => this.message(error.message, 'danger'));
            }
            return;
        }
        const notifyApplicant = !!(this.content.querySelector('#prepareNotify') || {}).checked;
        this.save({}, async () => {
            const view = await ApplicationsApi.act(this.view.application.id, what, { notifyApplicant });
            window.location.hash = `#application/${encodeURIComponent(view.application.id)}`;
        });
    }

    onSubmit(event) {
        const form = event.target.closest('form[data-form]');
        if (!form) return;
        event.preventDefault();
        const data = new FormData(form);
        switch (form.dataset.form) {
            case 'not-found':
                this.start({ notFound: { name: data.get('name'), email: data.get('email'), unit: data.get('unit'), explanation: data.get('explanation') } });
                break;
            case 'dispute':
                this.save({ dispute: data.get('dispute') });
                break;
            case 'application':
                this.save({}).then(saved => saved && this.message('Saved.', 'success'));
                break;
        }
    }

    /** Save the form (plus any extra change), then run what follows; true when saved */
    async save(extra = {}, then) {
        const form = this.content.querySelector('form[data-form="application"]');
        const changes = form ? { category: this.content.querySelector('#category').value || undefined, answers: this.currentAnswers(), ...extra } : extra;
        try {
            const view = await ApplicationsApi.update(this.view.application.id, changes);
            this.renderForm(view);
            if (then) await then();
            return true;
        } catch (error) {
            this.message(error.message, 'danger');
            return false;
        }
    }

    message(text, tone) {
        const holder = this.content.querySelector('[data-form-message]');
        if (holder) holder.innerHTML = `<div class="alert alert-${tone} app-notice">${Html.escape(text)}</div>`;
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('prepare');
    if (root) {
        const page = new PreparePage(root);
        App.registerPage('prepare', { show: (id) => page.show(id), hasDetails: true });
    }
});
