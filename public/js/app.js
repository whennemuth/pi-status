/**
 * Starts the page: the page navigation, the JSON helpers every page uses, and each page's loader.
 *
 * Adapted from integration-huron-person-fargate/dashboard/public/js/dashboard.js, keeping its page navigation and
 * fetch helpers and dropping its sync pages. Pages register themselves instead of being listed here:
 *
 *     App.registerPage('home', { load: () => homePage.load() });
 *     App.registerPage('apps', { show: (detail) => appsPage.show(detail), hasDetails: true });
 *
 * `load()` runs each time the page is shown; a page with details (#<page>/<detail>) gets `show(detail)` instead, also
 * when only the detail changes. Pages never poll: they load when shown and on Refresh.
 *
 * Minified by terser for the Lambda (scripts/BuildTemplates.ts), so ordinary JavaScript is fine here.
 */

const API_BASE = window.location.origin;

/** Fetch a route's JSON, throwing an Error carrying the server's message when the response isn't OK */
async function fetchSectionData(path) {
    return readSectionResponse(await fetch(`${API_BASE}${path}`));
}

/** POST JSON to a route and read its JSON answer, failing as fetchSectionData() does */
async function postSectionData(path, body) {
    return sendSectionData('POST', path, body);
}

/** Send JSON with a method (POST, PUT, DELETE) and read its JSON answer, failing as fetchSectionData() does */
async function sendSectionData(method, path, body) {
    return readSectionResponse(await fetch(`${API_BASE}${path}`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) })
    }));
}

/** A response's JSON, or an Error carrying the server's message, its status, its code and the refused action */
async function readSectionResponse(response) {
    let data = {};
    try {
        data = await response.json();
    } catch (parseError) {
        // A response with no JSON body: the status line says enough
    }
    if (!response.ok) {
        const error = new Error(data.message || data.error || `The server answered ${response.status}`);
        error.status = response.status;
        error.code = data.code;
        error.action = data.action;
        throw error;
    }
    return data;
}

const App = {
    /** page id → { load?(), show?(detail), hasDetails? } */
    pages: {},

    /**
     * Whether the user's roles grant this action (the UI omits what the roles don't allow). Build a control
     * only when this is true; the API checks every request again. From <body data-actions>, rendered by the server.
     */
    can(action) {
        return (document.body.dataset.actions || '').split(' ').includes(action);
    },

    /** False while impersonating (viewing only): omit every control that would change something */
    get mayChange() {
        return document.body.dataset.mayChange !== 'false';
    },

    registerPage(id, page) {
        this.pages[id] = page;
    },

    /** Load the page being shown; a page with details is told which one the fragment names */
    pageShown(id) {
        const page = this.pages[id];
        if (!page) {
            return;
        }
        if (page.hasDetails && page.show) {
            page.show(detailFromFragment(id));
        } else if (page.load) {
            page.load();
        }
    }
};

/** The page named by the URL fragment (#<page>[/<detail>]), if any */
function pageFromFragment() {
    const fragment = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    return fragment.split('/')[0] || undefined;
}

/** The detail the URL fragment names within a page (#<page>/<detail>), if it names that page */
function detailFromFragment(page) {
    const fragment = decodeURIComponent(window.location.hash.replace(/^#/, ''));
    const slash = fragment.indexOf('/');
    if (slash < 0 || fragment.slice(0, slash) !== page) {
        return undefined;
    }
    return fragment.slice(slash + 1) || undefined;
}

/** Below the lg breakpoint the sidebar is an off-canvas menu: close it once a page is chosen */
function closeSidebarMenu() {
    const sidebar = document.getElementById('appSidebar');
    const menu = sidebar && bootstrap.Offcanvas.getInstance(sidebar);
    if (menu) {
        menu.hide();
    }
}

/**
 * Sidebar page navigation. The server renders one page active (?page=<id>, else Home). A URL fragment takes
 * precedence, since the server never sees it, so a page can be linked to and a refresh stays on it. Choosing a page
 * records its fragment in the browser history, so back and forward move between pages.
 */
function initializePageNavigation() {
    const navItems = Array.from(document.querySelectorAll('#appPages [data-page]'));
    const navItemFor = (page) => navItems.find(item => item.dataset.page === page);
    const renderedItem = navItems.find(item => item.classList.contains('active'));
    const renderedPage = renderedItem && renderedItem.dataset.page;

    // True while a page is shown because the URL changed (back/forward, initial fragment): that URL is already in the
    // history, and pushing another entry would cut off "forward"
    let followingUrl = false;

    navItems.forEach(item => {
        item.addEventListener('shown.bs.tab', function () {
            const page = this.dataset.page;
            if (!followingUrl && pageFromFragment() !== page) {
                history.pushState(null, '', `#${page}`);
            }
            followingUrl = false;
            closeSidebarMenu();
            App.pageShown(page);
        });
        // Choosing the page already shown, while it shows a detail: back to the page itself
        item.addEventListener('click', function () {
            const page = this.dataset.page;
            if (this.classList.contains('active') && pageFromFragment() === page && detailFromFragment(page)) {
                history.pushState(null, '', `#${page}`);
                closeSidebarMenu();
                App.pageShown(page);
            }
        });
    });

    // Back/forward, or a fragment link followed from within the page. A fragment change fires both popstate and
    // hashchange, so this runs twice: pages with details ignore a repeat
    const showPageFromFragment = () => {
        const item = navItemFor(pageFromFragment()) || navItemFor(renderedPage);
        if (!item) {
            return;
        }
        if (item.classList.contains('active')) {
            const page = App.pages[item.dataset.page];
            if (page && page.hasDetails) {
                App.pageShown(item.dataset.page);
            }
        } else {
            followingUrl = true;
            bootstrap.Tab.getOrCreateInstance(item).show();
        }
    };
    window.addEventListener('popstate', showPageFromFragment);
    window.addEventListener('hashchange', showPageFromFragment);

    const requested = navItemFor(pageFromFragment());
    if (requested && !requested.classList.contains('active')) {
        followingUrl = true;
        bootstrap.Tab.getOrCreateInstance(requested).show(); // fires shown.bs.tab, which loads the page
    } else if (renderedPage) {
        App.pageShown(renderedPage);
    }
}

// 'load' rather than 'DOMContentLoaded': the scripts are inline, after the content
window.addEventListener('load', function () {
    const whoAmI = new WhoAmI({ getJson: fetchSectionData, root: document });
    if (document.querySelector('[data-no-role-notice], #whoAmIDialog')) {
        whoAmI.start();
    }
    new ImpersonateControl({ getJson: fetchSectionData, sendJson: sendSectionData, root: document }).start();

    const accessRoot = document.getElementById('access');
    if (accessRoot) {
        const accessPage = new AccessPage({ getJson: fetchSectionData, sendJson: sendSectionData, me: () => whoAmI.me(), root: accessRoot });
        App.registerPage('access', { load: () => accessPage.load() });
    }
    const auditRoot = document.getElementById('audit');
    if (auditRoot) {
        const auditTrailPage = new AuditTrailPage({ getJson: fetchSectionData, root: auditRoot });
        App.registerPage('audit', { load: () => auditTrailPage.load() });
    }

    // Local, offline runs only: sign in as another sample person
    const localUserSwitcher = document.getElementById('localUserSwitcher');
    if (localUserSwitcher) {
        localUserSwitcher.addEventListener('change', function () {
            window.location.assign(`/local/switch-user?user=${encodeURIComponent(this.value)}`);
        });
    }

    // Landscape navigator: go to the chosen landscape
    const landscapeNavigator = document.getElementById('landscapeNavigator');
    if (landscapeNavigator) {
        landscapeNavigator.addEventListener('change', function () {
            if (this.value) {
                window.location.assign(this.value);
            }
        });
    }

    initializePageNavigation();
});

// Coming back to this page from the browser's history: select this landscape again in the navigator
window.addEventListener('pageshow', function () {
    const landscapeNavigator = document.getElementById('landscapeNavigator');
    if (landscapeNavigator) {
        Array.from(landscapeNavigator.options).forEach(option => option.selected = option.defaultSelected);
    }
});
