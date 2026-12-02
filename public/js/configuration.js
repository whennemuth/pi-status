/**
 * Configuration (#configuration): what the Office of Research configures, one tab per kind, each saved as a whole (a
 * new version) with its own Save button. Edits are kept in a draft per kind until saved or reset, so switching tabs
 * loses nothing. While impersonating, everything shows read-only.
 *
 * Inputs bind to the draft by path (data-bind="pairings.0.when.category"); lists are changed with buttons
 * (data-list-add, data-list-remove, data-list-move); plates also by dragging roles between the buffet and stages.
 */
class ConfigurationPage {

    static KINDS = {
        plates: 'Plates', pairings: 'Pairings', directory: 'Approver directory', conditions: 'Conditions',
        durations: 'Durations', eligibility: 'Eligibility rules', emails: 'Emails'
    };

    constructor(root) {
        this.root = root;
        this.content = root.querySelector('[data-config-content]');
        this.tabs = root.querySelector('[data-config-tabs]');
        this.tab = 'plates';
        this.plate = undefined;
        this.drafts = {};
        this.tabs.addEventListener('click', event => {
            const tab = event.target.closest('[data-config-tab]');
            if (tab) this.showTab(tab.dataset.configTab);
        });
        this.content.addEventListener('input', event => this.onInput(event));
        this.content.addEventListener('change', event => this.onInput(event));
        this.content.addEventListener('click', event => this.onClick(event));
        this.content.addEventListener('dragstart', event => this.onDragStart(event));
        this.content.addEventListener('dragover', event => this.onDragOver(event));
        this.content.addEventListener('dragleave', event => event.target.closest('[data-drop]')?.classList.remove('plate-drop-over'));
        this.content.addEventListener('drop', event => this.onDrop(event));
    }

    async load() {
        PageState.loading(this.content, 'Loading the configuration');
        try {
            const [view, orgs] = await Promise.all([fetchSectionData('/api/configuration'), fetchSectionData('/api/orgs/search?q=')]);
            this.view = view;
            this.organizations = orgs.organizations;
            this.drafts = {};
            Object.keys(ConfigurationPage.KINDS).forEach(kind => this.drafts[kind] = structuredClone(view[kind].value));
            this.plate = this.plate && this.drafts.plates.plates.some(p => p.id === this.plate) ? this.plate : this.drafts.plates.defaultPlate;
            this.render();
        } catch (error) {
            PageState.failed(this.content, 'The configuration could not be loaded', error);
        }
    }

    get readOnly() {
        return !App.mayChange;
    }

    showTab(tab) {
        this.tab = tab;
        this.tabs.querySelectorAll('[data-config-tab]').forEach(button => button.classList.toggle('active', button.dataset.configTab === tab));
        this.render();
    }

    dirty(kind) {
        return JSON.stringify(this.drafts[kind]) !== JSON.stringify(this.view[kind].value);
    }

    /** Mark the tabs with unsaved changes */
    markTabs() {
        this.tabs.querySelectorAll('[data-config-tab]').forEach(button => {
            const kind = button.dataset.configTab;
            button.textContent = `${ConfigurationPage.KINDS[kind]}${this.view && this.dirty(kind) ? ' •' : ''}`;
            button.title = this.view && this.dirty(kind) ? 'Unsaved changes' : '';
        });
    }

    render() {
        if (!this.view) return;
        const kind = this.tab;
        const body = this[`${kind}Html`]();
        const { version, updatedBy, updatedAt } = this.view[kind];
        this.content.innerHTML = `
            <section class="page-section config-section">
                ${body}
                <div class="config-footer">
                    <span class="secondary">Version ${version}${updatedBy ? `, saved by ${Html.escape(this.name(updatedBy))} ${Html.escape(AppText.dateTime(updatedAt))}` : ', as the app started'}</span>
                    ${this.readOnly ? '<span class="secondary">Viewing only while impersonating.</span>' : `
                    <button type="button" class="btn btn-sm btn-link" data-reset ${this.dirty(kind) ? '' : 'disabled'}>Undo changes</button>
                    <button type="button" class="btn btn-sm btn-primary" data-save ${this.dirty(kind) ? '' : 'disabled'}><i class="fas fa-floppy-disk me-1"></i>Save ${Html.escape(ConfigurationPage.KINDS[kind].toLowerCase())}</button>`}
                </div>
                <div data-config-message></div>
            </section>`;
        if (this.readOnly) {
            this.content.querySelectorAll('input, select, textarea, [data-list-add], [data-list-remove], [data-list-move], [data-plate-op], [data-chip-move], [data-chip-remove], [data-buffet-add]')
                .forEach(element => element.disabled = true);
            this.content.querySelectorAll('[draggable]').forEach(element => element.draggable = false);
            // Looking at another plate changes nothing
            this.content.querySelectorAll('[data-plate-choice], [data-try]').forEach(element => element.disabled = false);
        }
        this.markTabs();
    }

    name(buPrincipal) {
        return this.view.names[buPrincipal] || buPrincipal;
    }

    message(html, tone = 'success') {
        const holder = this.content.querySelector('[data-config-message]');
        if (holder) holder.innerHTML = `<div class="alert alert-${tone} app-notice mt-2" role="${tone === 'danger' ? 'alert' : 'status'}">${html}</div>`;
    }

    // --- Binding ---------------------------------------------------------------------------------------------------

    /** The draft value at a path: "pairings.0.when.category" */
    get(path) {
        return path.split('.').reduce((value, key) => value == null ? undefined : value[key], this.drafts);
    }

    set(path, value) {
        const keys = path.split('.');
        const last = keys.pop();
        const holder = keys.reduce((object, key) => object[key], this.drafts);
        if (Array.isArray(holder)) {
            holder[last] = value === undefined ? '' : value;
        } else if (value === '' || value === undefined) {
            delete holder[last];
        } else {
            holder[last] = value;
        }
    }

    onInput(event) {
        const input = event.target.closest('[data-bind]');
        if (!input) return;
        const raw = input.type === 'checkbox' ? input.checked : input.value;
        const value = input.dataset.type === 'number' ? (raw === '' ? '' : Number(raw))
            : input.dataset.type === 'list' ? String(raw).split(/[,\s]+/).filter(Boolean).map(Number) : raw;
        this.set(input.dataset.bind, value);
        if (event.type === 'change' && input.dataset.rerender !== undefined) {
            this.render();
        } else {
            this.markTabs();
            this.content.querySelectorAll('[data-save], [data-reset]').forEach(button => button.disabled = !this.dirty(this.tab));
        }
    }

    bound(path, attributes = '') {
        const value = this.get(path);
        return `data-bind="${path}" value="${Html.escape(value === undefined ? '' : value)}" ${attributes}`;
    }

    select(path, options, attributes = '') {
        const value = this.get(path);
        return `<select class="form-select form-select-sm" data-bind="${path}" ${attributes}>${options.map(([v, label]) =>
            `<option value="${Html.escape(v)}" ${String(value ?? '') === String(v) ? 'selected' : ''}>${Html.escape(label)}</option>`).join('')}</select>`;
    }

    listButtons(path, index, length) {
        return `<span class="config-row-buttons">
            <button type="button" class="btn btn-sm btn-outline-secondary" data-list-move="${path}" data-index="${index}" data-by="-1" ${index === 0 ? 'disabled' : ''} title="Move up" aria-label="Move up"><i class="fas fa-arrow-up"></i></button>
            <button type="button" class="btn btn-sm btn-outline-secondary" data-list-move="${path}" data-index="${index}" data-by="1" ${index === length - 1 ? 'disabled' : ''} title="Move down" aria-label="Move down"><i class="fas fa-arrow-down"></i></button>
            <button type="button" class="btn btn-sm btn-outline-danger" data-list-remove="${path}" data-index="${index}" title="Remove" aria-label="Remove"><i class="fas fa-xmark"></i></button>
        </span>`;
    }

    // --- Plates ----------------------------------------------------------------------------------------------------

    roleOf(id) {
        return this.drafts.plates.buffet.find(r => r.id === id) || { id, label: id };
    }

    currentPlate() {
        return this.drafts.plates.plates.find(p => p.id === this.plate) || this.drafts.plates.plates[0];
    }

    platesHtml() {
        const config = this.drafts.plates;
        const plate = this.currentPlate();
        const index = config.plates.indexOf(plate);
        const onPlate = plate.stages.flat();
        const chip = (role, stage) => {
            const r = this.roleOf(role);
            // How the approver directory stocks the dish: how many people it lists for the role
            const stock = r.fill === 'directory' ? this.stockOf(role) : undefined;
            const stockHtml = stock === undefined ? ''
                : `<span class="plate-chip-stock${stock ? '' : ' plate-chip-unstocked'}" title="${stock ? `${stock} ${stock === 1 ? 'person' : 'people'} in the approver directory` : 'No one in the approver directory fills it yet'}"><i class="fas fa-user" aria-hidden="true"></i>${stock}</span>`;
            return `<span class="plate-chip ${r.locked ? 'plate-chip-locked' : ''}" draggable="true" data-role="${Html.escape(role)}" data-from="${stage}">
                ${r.locked ? '<i class="fas fa-lock" title="Every plate includes it" aria-label="Locked"></i>' : ''}${Html.escape(r.label)}${stockHtml}
                ${stage === 'buffet'
                    ? `<button type="button" class="plate-chip-button" data-chip-move="${Html.escape(role)}" data-from="buffet" data-by="0" title="Add to the last stage" aria-label="Add ${Html.escape(r.label)}"><i class="fas fa-plus"></i></button>`
                    : `<button type="button" class="plate-chip-button" data-chip-move="${Html.escape(role)}" data-from="${stage}" data-by="-1" title="Earlier stage" aria-label="Move ${Html.escape(r.label)} to an earlier stage" ${stage === 0 ? 'disabled' : ''}><i class="fas fa-chevron-left"></i></button>
                       <button type="button" class="plate-chip-button" data-chip-move="${Html.escape(role)}" data-from="${stage}" data-by="1" title="Later stage" aria-label="Move ${Html.escape(r.label)} to a later stage"><i class="fas fa-chevron-right"></i></button>
                       ${r.locked ? '' : `<button type="button" class="plate-chip-button" data-chip-remove="${Html.escape(role)}" data-from="${stage}" title="Back to the buffet" aria-label="Remove ${Html.escape(r.label)}"><i class="fas fa-xmark"></i></button>`}`}
            </span>`;
        };
        const buffet = config.buffet.filter(r => r.id !== 'final' && !onPlate.includes(r.id));
        return `
            <div class="surface config-overview">
                <h3 class="app-answers-heading mt-0">Plates and the buffet: how routing works</h3>
                <p>Think of routing as a buffet. Each dish on the <strong>buffet</strong> is a role that can review an application:
                the chair or center director, the dean, the Provost, an OR staffer review, and any role you set out. The
                <strong>approver directory</strong> stocks each dish: it lists who fills that role in which department, school or
                the university as a whole (the number on a dish is how many people it lists). An OR staffer review is served by
                any OR staffer.</p>
                <p>A <strong>plate</strong> is a routing template: servings taken from the buffet and arranged into
                <strong>stages</strong>. Roles in the same stage review at the same time, in any order; stages follow one
                another; the final approver always comes last, alone. Dishes with a lock are on every plate, because the policy
                or the form requires their signature.</p>
                <p class="mb-0">When an application is submitted, the <strong>pairings</strong> choose its plate (the
                <strong>default plate</strong> serves every application no pairing matches), and each serving is filled from the
                directory with the person nearest the applicant's department. Editing a plate never changes an application
                already submitted: each keeps its own copy of its route.</p>
            </div>
            <div class="config-toolbar">
                <label class="form-label mb-0" for="plateChoice">Plate</label>
                <select id="plateChoice" class="form-select form-select-sm" data-plate-choice>
                    ${config.plates.map(p => `<option value="${Html.escape(p.id)}" ${p.id === plate.id ? 'selected' : ''}>${Html.escape(p.name)}${p.id === config.defaultPlate ? ' (default)' : ''}</option>`).join('')}
                </select>
                <button type="button" class="btn btn-sm btn-outline-primary" data-plate-op="new"><i class="fas fa-plus me-1"></i>New plate</button>
                <button type="button" class="btn btn-sm btn-outline-secondary" data-plate-op="default" ${plate.id === config.defaultPlate ? 'disabled' : ''}>Make it the default</button>
                <button type="button" class="btn btn-sm btn-outline-danger" data-plate-op="delete" ${plate.id === config.defaultPlate || config.plates.length < 2 ? 'disabled' : ''}>Delete plate</button>
            </div>
            <div class="surface">
                <label class="form-label" for="plateName">Name</label>
                <input id="plateName" class="form-control form-control-sm config-narrow" ${this.bound(`plates.plates.${index}.name`)}>
                <p class="form-text">Drag dishes from the buffet into stages, or use the buttons on each one.</p>
                <div class="plate-stages">
                    ${plate.stages.map((stage, i) => `
                        <div class="plate-stage" data-drop="${i}">
                            <div class="plate-stage-label">Stage ${i + 1}</div>
                            ${stage.map(role => chip(role, i)).join('')}
                        </div>`).join('')}
                    <div class="plate-stage plate-stage-new" data-drop="new"><div class="plate-stage-label">New stage</div><span class="secondary">Drop a role here</span></div>
                    <div class="plate-stage plate-stage-final">
                        <div class="plate-stage-label">Last stage</div>
                        <span class="plate-chip plate-chip-locked"><i class="fas fa-lock" aria-label="Locked"></i>${Html.escape(this.roleOf('final').label)}</span>
                        <span class="secondary">Always alone, always last</span>
                    </div>
                </div>
                <h3 class="app-answers-heading">Buffet</h3>
                <div class="plate-buffet" data-drop="buffet">
                    ${buffet.length ? buffet.map(r => chip(r.id, 'buffet')).join('') : '<span class="secondary">Every role is on this plate.</span>'}
                </div>
                <h3 class="app-answers-heading">Set out a new dish</h3>
                <p class="form-text">For a reviewing role the buffet doesn't have yet, such as an Associate Dean for Research. As
                you type its name, the roles that already exist are listed, so you don't set out the same dish twice. Once it's
                out, stock it on the Approver directory tab (who fills it where); a plate that serves an unstocked dish
                gets an unassigned step for an OR staffer to fill.</p>
                <div class="app-inline-form mt-0">
                    <label class="visually-hidden" for="buffetLabel">The new role's name</label>
                    <input id="buffetLabel" class="form-control form-control-sm config-narrow" data-buffet-label placeholder="The new role's name, e.g. Associate Dean for Research" autocomplete="off">
                    <select class="form-select form-select-sm config-narrow" data-buffet-fill aria-label="Who fills it">
                        <option value="directory">Stocked by the approver directory</option>
                        <option value="office">Served by any OR staffer</option>
                    </select>
                    <button type="button" class="btn btn-sm btn-outline-primary" data-buffet-add>Set it out</button>
                </div>
                <ul class="people-picker-matches mt-1" data-buffet-matches aria-live="polite"></ul>
            </div>`;
    }

    /** How many people the approver directory lists for a role (its stock), in the unsaved directory */
    stockOf(roleId) {
        return this.drafts.directory.entries.filter(entry => entry.role === roleId).length;
    }

    /** As a new role's name is typed: the roles that already exist with a name like it, and where each is */
    matchRoles(input) {
        const list = this.content.querySelector('[data-buffet-matches]');
        const q = input.value.trim().toLowerCase();
        if (!q) return list.replaceChildren();
        const plate = this.currentPlate();
        const stageOf = (id) => plate.stages.findIndex(stage => stage.includes(id));
        const roles = [
            ...this.drafts.plates.buffet.map(r => {
                const where = r.id === 'final' ? 'always last on every plate'
                    : stageOf(r.id) >= 0 ? `on this plate, in stage ${stageOf(r.id) + 1}`
                    : 'on the buffet, not on this plate';
                return { r, where, onBuffet: r.id !== 'final' && stageOf(r.id) < 0 };
            }),
            // In the directory but not a reviewer, so never on the buffet
            { r: { id: 'submitter', label: 'Unit submitter' }, where: 'an approver directory role, but submitters don\'t review, so it isn\'t on the buffet' }
        ].filter(({ r }) => r.label.toLowerCase().includes(q));
        list.innerHTML = roles.length
            ? roles.map(({ r, where, onBuffet }) => `<li><strong>${Html.escape(r.label)}</strong> <span class="secondary">${Html.escape(where)}</span>
                ${onBuffet && !this.readOnly ? ` <button type="button" class="btn btn-link btn-sm" data-chip-move="${Html.escape(r.id)}" data-from="buffet" data-by="0">Serve it on this plate</button>` : ''}</li>`).join('')
            : '<li class="secondary">No role by that name yet: set it out as a new dish.</li>';
    }

    movePlateRole(role, from, to) {
        const plate = this.currentPlate();
        const r = this.roleOf(role);
        if (to === 'buffet' && r.locked) {
            this.render();
            this.message(`The ${Html.escape(r.label)} is on every plate: it can move between stages but not leave.`, 'warning');
            return;
        }
        if (from !== 'buffet') plate.stages[from] = plate.stages[from].filter(id => id !== role);
        if (to === 'buffet') {
            // Back to the buffet: off the plate
        } else if (to === 'new' || to >= plate.stages.length) {
            plate.stages.push([role]);
        } else {
            plate.stages[Math.max(0, to)].push(role);
        }
        plate.stages = plate.stages.filter(stage => stage.length);
        this.render();
    }

    onDragStart(event) {
        const chip = event.target.closest('[data-role][draggable="true"]');
        if (!chip) return;
        event.dataTransfer.setData('text/plain', JSON.stringify({ role: chip.dataset.role, from: chip.dataset.from }));
        event.dataTransfer.effectAllowed = 'move';
    }

    onDragOver(event) {
        const zone = event.target.closest('[data-drop]');
        if (!zone) return;
        event.preventDefault();
        zone.classList.add('plate-drop-over');
    }

    onDrop(event) {
        const zone = event.target.closest('[data-drop]');
        if (!zone) return;
        event.preventDefault();
        let moved;
        try { moved = JSON.parse(event.dataTransfer.getData('text/plain')); } catch { return; }
        const from = moved.from === 'buffet' ? 'buffet' : Number(moved.from);
        const to = ['buffet', 'new'].includes(zone.dataset.drop) ? zone.dataset.drop : Number(zone.dataset.drop);
        if (from === to) return this.render();
        this.movePlateRole(moved.role, from, to);
    }

    plateOp(op) {
        const config = this.drafts.plates;
        const plate = this.currentPlate();
        if (op === 'new') {
            const name = window.prompt('The new plate\'s name');
            if (!name || !name.trim()) return;
            const id = name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || `plate-${config.plates.length + 1}`;
            if (config.plates.some(p => p.id === id)) return this.message('A plate with that name already exists.', 'warning');
            const locked = config.buffet.filter(r => r.locked && r.id !== 'final').map(r => r.id);
            config.plates.push({ id, name: name.trim(), stages: [locked] });
            this.plate = id;
        } else if (op === 'default') {
            config.defaultPlate = plate.id;
        } else if (op === 'delete') {
            if (this.drafts.pairings.some(p => p.plate === plate.id)) {
                return this.message('A pairing uses this plate: change the pairing first.', 'warning');
            }
            config.plates = config.plates.filter(p => p !== plate);
            this.plate = config.defaultPlate;
        }
        this.render();
    }

    // --- Pairings --------------------------------------------------------------------------------------------------

    pairingsHtml() {
        const pairings = this.drafts.pairings;
        const plates = this.drafts.plates.plates.map(p => [p.id, p.name]);
        const any = (label) => [['', label]];
        const rows = pairings.map((p, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${this.select(`pairings.${i}.when.category`, [...any('Any category'), ...Object.entries(this.view.categories)])}</td>
                <td>${this.select(`pairings.${i}.when.approvalType`, [...any('Any approval'), ['blanket', 'Blanket'], ['one-time', 'One-time']])}</td>
                <td>${this.select(`pairings.${i}.when.unitType`, [...any('Any unit'), ['department', 'Department'], ['center', 'University-wide center']])}</td>
                <td>${this.select(`pairings.${i}.when.campus`, [...any('Any campus'), ['Charles River', 'Charles River'], ['Medical', 'Medical']])}</td>
                <td>${this.select(`pairings.${i}.plate`, plates)}</td>
                <td>${this.listButtons('pairings', i, pairings.length)}</td>
            </tr>`).join('');
        const fallback = this.drafts.plates.plates.find(p => p.id === this.drafts.plates.defaultPlate);
        return `
            <p class="section-description">On submission the first pairing whose facts all match chooses the plate (the routing template built on the Plates tab); with no match, the default plate (${Html.escape(fallback ? fallback.name : '')}) applies. Keep the list short: pairings, not a rule engine.</p>
            <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table config-table">
                <thead><tr><th>#</th><th>Category</th><th>Approval</th><th>Unit type</th><th>Campus</th><th>Plate</th><th></th></tr></thead>
                <tbody>${rows || '<tr><td colspan="7" class="secondary">No pairings: every application gets the default plate.</td></tr>'}</tbody>
            </table></div></div>
            <button type="button" class="btn btn-sm btn-outline-primary mt-2" data-list-add="pairings"><i class="fas fa-plus me-1"></i>Add a pairing</button>`;
    }

    // --- Approver directory ----------------------------------------------------------------------------------------

    directoryHtml() {
        const { entries, delegations } = this.drafts.directory;
        const saved = this.view.plates.value.buffet.map(r => r.id);
        // Every role the directory stocks: the unit submitters, every buffet role filled from the directory, and the
        // final approver (and any role a row names that the buffet no longer has)
        const roles = [
            { id: 'submitter', label: 'Unit submitter', note: 'Submits applications for the unit; doesn\'t review' },
            ...this.drafts.plates.buffet.filter(r => r.fill === 'directory' || r.id === 'final')
                .map(r => ({ id: r.id, label: r.label, note: r.id === 'final' ? 'The final approver and designees, for the record (the Access page still grants the role)' : '' })),
        ];
        entries.filter(e => !roles.some(r => r.id === e.role)).forEach(e => roles.push({ id: e.role, label: e.role, note: 'Not on the buffet' }));
        const orgs = this.organizations.map(o => [o.code, `${o.name} (${o.kind})`]);
        const picker = (path) => `
            <div class="people-picker">
                <input class="form-control form-control-sm" data-picker="${path}" value="${Html.escape(this.get(path) ? this.name(this.get(path)) : '')}" placeholder="Name" autocomplete="off">
                <ul class="people-picker-matches" data-picker-matches="${path}"></ul>
            </div>`;
        const remove = (path, i) => `<button type="button" class="btn btn-sm btn-outline-danger" data-list-remove="${path}" data-index="${i}" title="Remove" aria-label="Remove"><i class="fas fa-xmark"></i></button>`;
        const group = (role) => {
            const rows = entries.map((e, i) => ({ e, i })).filter(({ e }) => e.role === role.id);
            const unsaved = role.id !== 'submitter' && !saved.includes(role.id);
            const stock = rows.length
                ? `<span class="plate-chip-stock" title="${rows.length} ${rows.length === 1 ? 'person' : 'people'}"><i class="fas fa-user" aria-hidden="true"></i>${rows.length}</span>`
                : `<span class="plate-chip-stock plate-chip-unstocked"><i class="fas fa-user" aria-hidden="true"></i>0</span>`;
            return `
                <tr class="config-group-row"><th colspan="3" scope="rowgroup">
                    ${Html.escape(role.label)} ${stock}
                    ${role.note ? `<span class="secondary fw-normal">${Html.escape(role.note)}</span>` : ''}
                    ${unsaved ? '<span class="text-warning fw-normal">Not saved yet: save the plates first</span>' : ''}
                </th></tr>
                ${rows.map(({ i }) => `<tr>
                    <td>${this.select(`directory.entries.${i}.org`, orgs)}</td>
                    <td>${picker(`directory.entries.${i}.buPrincipal`)}</td>
                    <td>${remove('directory.entries', i)}</td>
                </tr>`).join('')}
                ${rows.length || role.id === 'submitter' ? '' : '<tr><td colspan="3" class="secondary">No one fills it yet: a plate that serves it gets an unassigned step, for an OR staffer to fill.</td></tr>'}
                <tr><td colspan="3"><button type="button" class="btn btn-sm btn-link p-0" data-list-add="directory.entries" data-role="${Html.escape(role.id)}"><i class="fas fa-plus me-1"></i>Add someone as ${Html.escape(role.label)}</button></td></tr>`;
        };
        return `
            <p class="section-description">The directory stocks the buffet: for each role, who fills it at which organization. A route looks for each role walking up from the applicant's department (department, then school, then the university), so a dean is listed once, at the school. Assigning the final approver or VPR role tells Admin, and you can't assign either to yourself. The organization list is a stub: the real one is Huron's organization tree.</p>
            <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table config-table">
                <thead><tr><th>Organization</th><th>Person</th><th></th></tr></thead>
                <tbody>${roles.map(group).join('')}</tbody>
            </table></div></div>
            <h3 class="app-answers-heading mt-4">Delegates</h3>
            <p class="section-description">A delegate acts, under their own name, for the person they're a delegate of: the form's "or Designee".</p>
            <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table config-table">
                <thead><tr><th>Delegate</th><th>Acts for</th><th></th></tr></thead>
                <tbody>${delegations.map((d, i) => `<tr>
                    <td>${picker(`directory.delegations.${i}.delegate`)}</td>
                    <td>${picker(`directory.delegations.${i}.for`)}</td>
                    <td>${remove('directory.delegations', i)}</td>
                </tr>`).join('') || '<tr><td colspan="3" class="secondary">No delegates.</td></tr>'}</tbody>
            </table></div></div>
            <button type="button" class="btn btn-sm btn-outline-primary mt-2" data-list-add="directory.delegations"><i class="fas fa-plus me-1"></i>Add a delegate</button>`;
    }

    async searchPeople(input) {
        const path = input.dataset.picker;
        const list = this.content.querySelector(`[data-picker-matches="${path}"]`);
        const q = input.value.trim();
        if (q.length < 2) {
            list.replaceChildren();
            return;
        }
        try {
            const { people } = await ApplicationsApi.search(q);
            if (input.value.trim() !== q) return;
            const withLogin = people.filter(p => p.buPrincipal);
            list.innerHTML = withLogin.length
                ? withLogin.map(p => `<li><button type="button" class="btn btn-link btn-sm" data-pick-person="${Html.escape(p.buPrincipal)}" data-pick-name="${Html.escape(p.name)}" data-path="${path}">${Html.escape(p.name)}</button> <span class="secondary">${Html.escape(p.title || '')}</span></li>`).join('')
                : '<li class="secondary">No one found.</li>';
        } catch (error) {
            list.innerHTML = `<li class="text-danger">${Html.escape(error.message)}</li>`;
        }
    }

    // --- Conditions, durations -------------------------------------------------------------------------------------

    conditionsHtml() {
        const conditions = this.drafts.conditions;
        return `
            <p class="section-description">The picklist for requirements and conditions of approval. A condition's wording is copied onto the application when used, so changing it here never changes past decisions.</p>
            <div class="surface">
                ${conditions.map((c, i) => `<div class="config-row"><input class="form-control form-control-sm" ${this.bound(`conditions.${i}`)}>${this.listButtons('conditions', i, conditions.length)}</div>`).join('')}
                <button type="button" class="btn btn-sm btn-outline-primary mt-2" data-list-add="conditions"><i class="fas fa-plus me-1"></i>Add a condition</button>
            </div>`;
    }

    durationsHtml() {
        return `
            <div class="surface config-durations">
                <label class="form-label" for="blanketYears">Blanket approval, in years from the effective date</label>
                <input id="blanketYears" type="number" min="1" max="10" class="form-control form-control-sm config-narrow" data-type="number" ${this.bound('durations.blanketYears')}>
                <label class="form-label" for="emeritiYears">Emeriti approval, in years (the annual extension-of-service review)</label>
                <input id="emeritiYears" type="number" min="1" max="5" class="form-control form-control-sm config-narrow" data-type="number" ${this.bound('durations.emeritiYears')}>
                <p class="form-text">A one-time approval ends on the project end date the submitter enters.</p>
                <label class="form-label" for="reminderDays">Expiration reminders, in days before (comma-separated)</label>
                <input id="reminderDays" class="form-control form-control-sm config-narrow" data-type="list" data-bind="durations.reminderDays" value="${Html.escape(this.drafts.durations.reminderDays.join(', '))}">
                <label class="form-label" for="huronAlertDays">Alert OR staffers when a Huron write has failed for this many days</label>
                <input id="huronAlertDays" type="number" min="1" max="60" class="form-control form-control-sm config-narrow" data-type="number" ${this.bound('durations.huronAlertDays')}>
            </div>`;
    }

    // --- Eligibility rules -----------------------------------------------------------------------------------------

    eligibilityHtml() {
        const rules = this.drafts.eligibility;
        const classes = [['automatic', '(a) Automatic'], ['not-eligible', '(b) No PI privileges'], ['with-approval', '(c) With approval']];
        const rows = rules.map((r, i) => `
            <tr>
                <td>${i + 1}</td>
                <td><input class="form-control form-control-sm" ${this.bound(`eligibility.${i}.pattern`)} aria-label="Title pattern"></td>
                <td><input type="number" class="form-control form-control-sm config-percent" data-type="number" ${this.bound(`eligibility.${i}.minPercent`)} aria-label="At least percent time"></td>
                <td><input type="number" class="form-control form-control-sm config-percent" data-type="number" ${this.bound(`eligibility.${i}.maxPercent`)} aria-label="At most percent time"></td>
                <td>${this.select(`eligibility.${i}.class`, classes, 'data-rerender')}</td>
                <td>${r.class === 'with-approval' ? this.select(`eligibility.${i}.category`, [['', 'Choose'], ...Object.entries(this.view.categories)]) : ''}</td>
                <td><input class="form-control form-control-sm" ${this.bound(`eligibility.${i}.explanation`)} aria-label="Explanation"></td>
                <td>${this.listButtons('eligibility', i, rules.length)}</td>
            </tr>`).join('');
        return `
            <p class="section-description">The pre-check reads the applicant's title and percent time from BU's HR records; the first rule that matches decides the policy class and the likely category. Patterns are case-insensitive regular expressions ("professor", "research scholar|staff scientist"). Put the most specific rules first.</p>
            <div class="surface surface-flush"><div class="table-responsive"><table class="table data-table config-table">
                <thead><tr><th>#</th><th>Title pattern</th><th>At least %</th><th>At most %</th><th>Class</th><th>Category</th><th>Explanation</th><th></th></tr></thead>
                <tbody>${rows}</tbody>
            </table></div></div>
            <button type="button" class="btn btn-sm btn-outline-primary mt-2" data-list-add="eligibility"><i class="fas fa-plus me-1"></i>Add a rule</button>
            <div class="surface mt-3">
                <h3 class="app-answers-heading mt-0">Try the rules</h3>
                <div class="app-inline-form">
                    <input class="form-control form-control-sm config-narrow" data-try="title" placeholder="A title, e.g. Research Assistant Professor">
                    <input type="number" class="form-control form-control-sm config-percent" data-try="percent" placeholder="% time" value="100">
                </div>
                <p class="mt-2 mb-0" data-try-result></p>
            </div>`;
    }

    /** The same matching as the server's classify(), on the unsaved rules */
    tryRules() {
        const title = (this.content.querySelector('[data-try="title"]') || {}).value || '';
        const percent = Number((this.content.querySelector('[data-try="percent"]') || {}).value || 100);
        const result = this.content.querySelector('[data-try-result]');
        if (!title.trim()) {
            result.textContent = '';
            return;
        }
        const rule = this.drafts.eligibility.find((r, i) => {
            try {
                return new RegExp(r.pattern, 'i').test(title) && (r.minPercent === undefined || percent >= r.minPercent) && (r.maxPercent === undefined || percent <= r.maxPercent);
            } catch {
                return false;
            }
        });
        const classes = { automatic: '(a) Automatic', 'not-eligible': '(b) No PI privileges', 'with-approval': '(c) With approval' };
        result.innerHTML = rule
            ? `Rule ${this.drafts.eligibility.indexOf(rule) + 1}: <strong>${Html.escape(classes[rule.class])}</strong>${rule.category ? `, ${Html.escape(this.view.categories[rule.category])}` : ''} (${Html.escape(rule.explanation)})`
            : 'No rule matches: the preparer chooses the category.';
    }

    // --- Emails ----------------------------------------------------------------------------------------------------

    emailsHtml() {
        return `
            <p class="section-description">Every email is a notice with a link: everything happens in the app after sign-in. Placeholders in double braces, such as {{applicant}}, {{id}} and {{link}}, are filled in when it's sent.</p>
            ${this.drafts.emails.map((t, i) => `
                <div class="surface config-email">
                    <h3 class="app-answers-heading mt-0">${Html.escape(t.label)}</h3>
                    <p class="form-text">To: ${Html.escape(t.to)}</p>
                    <label class="form-label" for="emailSubject${i}">Subject</label>
                    <input id="emailSubject${i}" class="form-control form-control-sm" ${this.bound(`emails.${i}.subject`)}>
                    <label class="form-label mt-2" for="emailBody${i}">Body</label>
                    <textarea id="emailBody${i}" class="form-control form-control-sm" rows="2" data-bind="emails.${i}.body">${Html.escape(t.body)}</textarea>
                </div>`).join('')}`;
    }

    // --- Clicks ----------------------------------------------------------------------------------------------------

    onClick(event) {
        const target = event.target;
        const add = target.closest('[data-list-add]');
        if (add) {
            const path = add.dataset.listAdd;
            const blank = {
                pairings: { when: {}, plate: this.drafts.plates.defaultPlate },
                'directory.entries': { role: add.dataset.role || 'submitter', org: this.organizations[0].code, buPrincipal: '' },
                'directory.delegations': { delegate: '', for: '' },
                conditions: '',
                eligibility: { pattern: '', class: 'with-approval', explanation: '' }
            }[path];
            this.get(path).push(structuredClone(blank));
            return this.render();
        }
        const remove = target.closest('[data-list-remove]');
        if (remove) {
            this.get(remove.dataset.listRemove).splice(Number(remove.dataset.index), 1);
            return this.render();
        }
        const move = target.closest('[data-list-move]');
        if (move) {
            const list = this.get(move.dataset.listMove);
            const from = Number(move.dataset.index);
            const to = from + Number(move.dataset.by);
            [list[from], list[to]] = [list[to], list[from]];
            return this.render();
        }
        const chipMove = target.closest('[data-chip-move]');
        if (chipMove) {
            const from = chipMove.dataset.from === 'buffet' ? 'buffet' : Number(chipMove.dataset.from);
            const plate = this.currentPlate();
            const to = from === 'buffet' ? Math.max(0, plate.stages.length - 1) : from + Number(chipMove.dataset.by);
            if (to < 0) return;
            return this.movePlateRole(chipMove.dataset.chipMove, from, to);
        }
        const chipRemove = target.closest('[data-chip-remove]');
        if (chipRemove) return this.movePlateRole(chipRemove.dataset.chipRemove, Number(chipRemove.dataset.from), 'buffet');
        const plateOp = target.closest('[data-plate-op]');
        if (plateOp) return this.plateOp(plateOp.dataset.plateOp);
        if (target.closest('[data-buffet-add]')) {
            const label = this.content.querySelector('[data-buffet-label]').value.trim();
            if (!label) return this.message('Type the new role\'s name first.', 'warning');
            const id = label.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
            const existing = this.drafts.plates.buffet.find(r => r.id === id || r.label.toLowerCase() === label.toLowerCase());
            if (existing) return this.message(`The buffet already has the ${Html.escape(existing.label)}.`, 'warning');
            if (id === 'submitter' || id === 'unit-submitter') return this.message('Unit submitters submit applications rather than review them, so they aren\'t on the buffet.', 'warning');
            const fill = this.content.querySelector('[data-buffet-fill]').value;
            this.drafts.plates.buffet.push({ id, label, fill });
            this.render();
            return this.message(fill === 'directory'
                ? `The ${Html.escape(label)} is on the buffet, unstocked. Save the plates, then stock it on the Approver directory tab: say who fills it where.`
                : `The ${Html.escape(label)} is on the buffet, served by any OR staffer. Save the plates to keep it.`);
        }
        const pick = target.closest('[data-pick-person]');
        if (pick) {
            this.set(pick.dataset.path, pick.dataset.pickPerson);
            this.view.names[pick.dataset.pickPerson] = pick.dataset.pickName;
            return this.render();
        }
        if (target.closest('[data-save]')) return this.save();
        if (target.closest('[data-reset]')) {
            this.drafts[this.tab] = structuredClone(this.view[this.tab].value);
            return this.render();
        }
    }

    async save() {
        const kind = this.tab;
        try {
            const view = await sendSectionData('PUT', `/api/configuration/${kind}`, { value: this.drafts[kind] });
            this.view = view;
            this.drafts[kind] = structuredClone(view[kind].value);
            // The application pages cache the form definition, which carries the picklist and the plate roles
            ApplicationsApi.formRequest = undefined;
            this.render();
            this.message(`Saved as version ${view[kind].version}.`);
        } catch (error) {
            this.message(Html.escape(error.message), 'danger');
        }
    }
}

window.addEventListener('load', function () {
    const root = document.getElementById('configuration');
    if (root) {
        const page = new ConfigurationPage(root);
        root.addEventListener('input', event => {
            if (event.target.matches('[data-picker]')) page.searchPeople(event.target);
            if (event.target.matches('[data-try]')) page.tryRules();
            if (event.target.matches('[data-buffet-label]')) page.matchRoles(event.target);
        });
        root.querySelector('[data-config-content]').addEventListener('change', event => {
            if (event.target.matches('[data-plate-choice]')) {
                page.plate = event.target.value;
                page.render();
            }
        });
        App.registerPage('configuration', { load: () => page.load() });
    }
});
