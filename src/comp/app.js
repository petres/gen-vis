export { createGenVis, propNames, localPage };

import { createStore } from '@/store.js';
import { copyOf } from '@/utils/state';
import { sameValue } from "@/utils/def";
import { hashOf } from "@/utils/values";
import { scaleOf } from "@/utils/dom";
import { el, emitter, setText } from '@/comp/html';
import { createVis } from '@/comp/vis';
import { createFiles, nameOf } from '@/comp/files';
import { watchNear, whenIdle } from '@/comp/near';
import { warnOnce, warned } from '@/utils/warn';
import '@/styles.css';

// the heights of the visualisations drawn on the page by their definition,
// one drawn again, e.g. after a navigation of the page, has the space of
// the one before while it is loaded, the last ones are kept
const heights = new Map();
const keptHeights = 500;

// the props and their defaults, see docs/usage.md "Props", `slots` are the
// functions of the slots (see docs/usage.md "Events and slots"), props `on…` of a
// function are listeners of the events, e.g. `onSelect`
const defaults = {
    // shows the prepared definition, its warnings are logged, see check
    debug: false,
    // the warnings of the check of the definition in the console, e.g.
    // unknown mark types, while it is written, the check is only loaded
    // then; true before the draw, false never, null (not given) after the
    // first draw on a local page (see localPage), else never
    check: null,
    defFile: null,
    // an object or a JSON string
    def: null,
    // rows, a CSV/JSON string or parquet as an ArrayBuffer or Uint8Array
    data: null,
    // the changes of the user, e.g. kept by the page, see utils/state.js,
    // the event update:state has every change
    state: null,
    // the globals of the page, e.g. the language, also of hidden form
    // elements, they are applied without loading it again
    globals: null,
    // the rows highlighted by the page, values of dims, e.g. the
    // country under the mouse of another chart, { "country": "AT" }
    highlight: null,
    // the defaults of the parts of the chart instead of the built-in ones,
    // e.g. { "axis": { "padding": 2, "tickMarks": { "size": 4 } } }, values
    // of the definition take precedence, see utils/defaults.js
    defaults: null,
    // a button in the footer to save it as a PNG, a string is the name of the file
    download: false,
    // a button in the footer to copy the PNG to the clipboard
    copy: false,
    // a button in the footer to save the data shown as CSV, a string is the name of the file
    csv: false,
    // a button in the footer to save it as an SVG, a string is the name of the file
    svg: false,
    // a button in the footer which shows the rows as a table instead of the
    // plots and the chart again, see showTable
    table: false,
    // the width of the images, independent of the screen, the one of the
    // definition otherwise or 800, `screen` is the one on the screen
    imageWidth: null,
    // loads the definition and the data when the visualisation is near
    // the viewport, true within one height of it, a string is the rootMargin of the
    // IntersectionObserver, e.g. "800px 0px", a number pixels, see observe
    lazy: false,
    // the content of the header, the footer, the buttons and the hover, functions
    // of their props which return a node, a text or null
    slots: null,
    // the nonce of a content security policy of the page (`style-src
    // 'nonce-…'`) for the stylesheets of the package and of the chart
    nonce: null,
};
const propNames = Object.keys(defaults);

// the stylesheet of the package (injected by the script, see vite.config.js)
// with the nonce of a content security policy, its text set again, so the
// browser checks it again with the nonce (a stylesheet blocked before
// applies then); not one of another nonce, e.g. of the script of the page
const styleNonce = nonce => {
    const style = typeof document == 'undefined' ? null : document.querySelector('style[data-gen-vis]');
    if (!nonce || !style || style.nonce === String(nonce))
        return;
    style.nonce = String(nonce);
    style.textContent = style.textContent;
};

// the events, see docs/usage.md "Events and slots"
// a page of an author, the check runs there by itself (see the prop
// check): a file, localhost or a host of a private network
const localPage = () => globalThis.location?.protocol == 'file:'
    || /^(localhost|\[::1\])$|^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))(\.\d+)+$|\.localhost$/.test(globalThis.location?.hostname);

const events = { onRendered: 'rendered', onError: 'error', onHover: 'hover', onSelect: 'select', 'onUpdate:state': 'update:state' };

/**
 * A visualisation in `element` (in a new element `.vis-outer` at its end,
 * with `{ root: true }` the element is the one of the visualisation), see
 * docs/usage.md. `props` are the props of docs/usage.md "Props", `slots` and the
 * listeners of the events (e.g. `onSelect`); `still` is true of an image and `fixedWidth` the width of
 * the chart of an image, see staticCopy of utils/export.js. Returns the visualisation:
 * `update(props)` changes props (together in a microtask, a new
 * definition or new data is loaded again, a new state, globals and
 * highlight are applied), `on(event, fn)` and `off(event, fn)` of the
 * events, `destroy()` removes it (of `root` the element stays, without
 * its content, its classes and its min-height), the methods of the files (`exportPng`,
 * `copyPng`, `image`, `exportSvg`, `exportCsv`), `showTable(on)`, `setHighlight(entry)`, `state` (the
 * changes of the user) and `el`, its element.
 */
const createGenVis = (element, given = {}, { root = false, fixedWidth = null, still = false } = {}) => {
    const props = { ...defaults };
    const bus = emitter();
    const store = createStore();
    const outer = root ? element : el('div', { class: 'vis-outer' });
    let error = null;
    // the error is one of a draw of the definition loaded, not of its load:
    // the controls stay above it (see `failed` of createVis), a change of
    // the state, the globals or the width draws it again, see retry
    let drawFailed = false;
    let errorEl = null;
    let debugEl = null;
    let vis = null;
    let visLoads = null;
    // the end of the wait of a lazy visualisation, see observe
    let stopWaiting = null;
    let prefetched = null;
    let removed = false;
    let heightKey = null;
    // the height of the visualisation of the same definition and width
    // drawn before, null if there is none, see heights
    let reserved = null;
    // the min-height set of it while it is loaded and the one of the page
    // before, which it has again, see release
    let held = null;
    // the props given while they are applied, see update
    let pending = null;
    // a reload without a state of the page keeps the state of the chart
    // (`ownState`, also the changes of the user while it is loaded), as if
    // the page had passed it back, see apply and wantedState
    let keepOwn = false;
    let ownState = null;
    // the values of its controls then, see keep
    let ownChoices = null;
    // the definition object of the load as JSON, a new object of the same
    // content is not loaded again, e.g. one written in a template of Vue,
    // a new one of every render of the page (not the data, a structural
    // compare of many rows would cost more than it saves)
    let loadedDef = null;
    // the defaults of the load as JSON, other ones (also of the same object
    // changed in place) are loaded again, see apply
    let loadedDefaults = null;
    // the listeners of the props, see setListeners
    const propListeners = {};
    // the table instead of the plots, also of a definition loaded again,
    // not of the state, see showTable
    let tableShown = false;

    const emit = (name, ...args) => {
        if (!removed)
            bus.emit(name, ...args);
    };

    // the listeners of the props `on…`, e.g. of mountGenVisElement
    const setListeners = next => {
        Object.entries(events).forEach(([prop, name]) => {
            if (!(prop in next) || next[prop] === propListeners[prop])
                return;
            if (propListeners[prop])
                bus.off(name, propListeners[prop]);
            propListeners[prop] = next[prop];
            if (typeof next[prop] == 'function')
                bus.on(name, next[prop]);
        });
    };
    const assign = next => {
        setListeners(next);
        propNames.filter(k => k in next).forEach(k => props[k] = next[k] === undefined ? defaults[k] : next[k]);
    };
    assign(given);

    // nothing is drawn yet, the space is the one drawn before or the css
    // variable --gen-vis-loading-height
    const waiting = () => !store.loaded && !error;

    // the root, the error or the visualisation, and the prepared definition of debug
    const render = () => {
        if (removed)
            return;
        const wait = waiting();
        outer.classList.add('vis-outer');
        outer.classList.toggle('vis-loading', wait);
        if (wait && reserved) {
            held ??= { before: outer.style.minHeight };
            outer.style.minHeight = held.value = `${reserved}px`;
        } else
            release();
        if (error && !drawFailed) {
            errorEl ??= el('div', { class: 'vis-error' });
            setText(errorEl, error);
            outer.insertBefore(errorEl, outer.firstChild);
        } else if (errorEl) {
            errorEl.remove();
            errorEl = null;
        }
        drawDebug();
    };

    const release = () => {
        if (held && outer.style.minHeight === held.value)
            outer.style.minHeight = held.before;
        held = null;
        dropEmpty('style');
    };
    // an attribute of the root which is empty, as before the visualisation
    const dropEmpty = name => {
        if (outer.hasAttribute(name) && !outer.getAttribute(name))
            outer.removeAttribute(name);
    };

    // the prepared definition and the one of the file, e.g. while it is written
    const drawDebug = () => {
        if (props.debug && store.def) {
            if (!debugEl) {
                const pre = () => el('pre', { style: 'height: 500px; overflow: auto; font-size: 11px;' });
                debugEl = el('div', null, el('h3', null, 'prepared:'), pre(), el('h3', null, 'org:'), pre());
            }
            const [, prepared, , org] = debugEl.children;
            setText(prepared, JSON.stringify(store.def, null, 4));
            setText(org, JSON.stringify(store.defOrg, null, 4));
            if (debugEl.parentNode !== outer || debugEl.nextSibling)
                outer.appendChild(debugEl);
        } else if (debugEl) {
            debugEl.remove();
            debugEl = null;
        }
    };

    // the visualisation of the definition loaded, a new definition is drawn
    // anew, the one before is shown while it is loaded
    const showVis = () => {
        if (error || !store.loaded) {
            dropVis();
            return;
        }
        if (vis && visLoads === store.loads)
            return;
        dropVis();
        // errors of the draw are shown instead of it
        try {
            placeVis();
        } catch (e) {
            showError(e, true);
            return;
        }
        // the facets are drawn, once it is in the page
        const drawn = vis;
        queueMicrotask(() => {
            if (vis === drawn)
                rendered();
        });
    };
    // the visualisation of the definition loaded in the root, before the
    // debug, with `failed` its controls and the error of its draw
    const placeVis = (failed = null) => {
        vis = createVis(visApp, failed);
        visLoads = store.loads;
        outer.insertBefore(vis.el, debugEl && debugEl.parentNode === outer ? debugEl : null);
        vis.mounted();
    };
    // (also of a listener of the last `hover` which destroys it meanwhile)
    const dropVis = () => {
        const drop = vis;
        if (!drop)
            return;
        vis = null;
        visLoads = null;
        drop.destroy();
        drop.el.remove();
    };

    // the parts of the visualisation of the props, the slots and the files
    const visApp = {
        store,
        // the width of an image (see staticCopy of utils/export.js), else the
        // one of the definition or of the page
        fixedWidth,
        // the chart of an image has an element per row, see marks/canvas.js
        still,
        props: () => props,
        slots: () => props.slots,
        emit,
        // (of the buttons and their slot: a name of the file, not an event of a
        // listener, e.g. `onclick: save`)
        files: { save: name => exportPng(nameOf(name)), copy: () => copyPng(), csv: name => exportCsv(nameOf(name)), svg: name => saveSvg(nameOf(name)) },
        table: { shown: () => tableShown, show: on => showTable(on) },
        stateChanged: () => {
            keep();
            emit('update:state', ownState);
        },
        // after every draw, e.g. of a new width or a legend toggled
        drawn: () => {
            drawDebug();
            measureLater();
        },
        showError: e => showError(e, true),
        retry: () => queueMicrotask(retry),
    };

    // a lazy visualisation waits until it is near the viewport, then it is
    // drawn with the props it has then, also the ones changed while it
    // waited, and stays drawn, its files and data are loaded ahead of it,
    // see comp/near.js; false if it does not wait, e.g. without an
    // IntersectionObserver (old browsers, jsdom)
    const observe = () => {
        stopWaiting = watchNear(outer, props.lazy, {
            near: () => {
                stopWaiting = null;
                init();
            },
            ahead: prefetch,
        });
        return Boolean(stopWaiting);
    };
    const stopObserving = () => {
        stopWaiting?.();
        stopWaiting = null;
    };

    // the sources of the load of the store, the ones of the props
    const sources = () => ({ def: props.def, defUrl: props.defFile, data: props.data, state: wantedState(), globals: props.globals, choices: wantedChoices(),
        defaults: props.defaults, check: props.check || props.debug || (props.check == null && localPage() && 'auto') });
    // the load of a visualisation still waiting (see observe) with its
    // sources, null if the props changed since, the draw loads it anew
    const prefetch = () => {
        if (removed || !stopWaiting || prefetched || (props.def === null && props.defFile === null))
            return;
        const given = sources();
        const done = store.init(given);
        // its errors are the ones of the draw, not unhandled ones before it
        done.catch(() => {});
        prefetched = { given, done, defaults: JSON.stringify(given.defaults ?? null) };
    };
    const prefetchedFor = given => {
        const p = prefetched;
        prefetched = null;
        // (the defaults also by their content, the page may change them in place)
        return p && ['def', 'defUrl', 'data', 'defaults', 'check'].every(k => p.given[k] === given[k])
            && p.defaults === JSON.stringify(given.defaults ?? null) ? p.done : null;
    };

    // the definition of the visualisation, the key of its height; not with
    // its width, which would force a layout of the page at the mount of
    // every chart, the height of the same definition at another width is
    // only a guess of the space, the real one follows with the draw; of an
    // inline one a hash and the length of its text, not the text, the map
    // keeps 500 (a collision is only a wrong guess of the space)
    const sourceKey = (json = typeof props.def == 'string' ? props.def : JSON.stringify(props.def)) =>
        props.defFile ?? (json === undefined ? 'undefined' : `${hashOf(json)}:${json.length}`);

    const init = async () => {
        // the props are used when it is near the viewport
        if (stopWaiting || removed)
            return;
        loadedDef = props.def && typeof props.def == 'object' ? JSON.stringify(props.def) : null;
        loadedDefaults = JSON.stringify(props.defaults ?? null);
        heightKey = sourceKey(loadedDef ?? undefined);
        // the definition loaded before is not shown when it is ready
        if (props.def === null && props.defFile === null) {
            store.cancel();
            return showError(new Error('No definition given.'));
        }
        try {
            // a definition loaded after a newer one was given is not shown,
            // the one loaded ahead of the same sources is (see prefetch), its
            // state and globals are the ones of the props below
            const given = sources();
            if (!await (prefetchedFor(given) ?? store.init(given)))
                return;
            // the check of a local page, after the draw (see the prop check)
            const later = store.checkLater;
            if (later)
                whenIdle(() => removed || later());
            store.highlighted = copyOf(props.highlight);
            // the error is kept while the new definition is loaded, a
            // definition which could not be drawn is not drawn again meanwhile
            error = null;
            drawFailed = false;
            // the state and the globals might have changed while loading,
            // the store has the ones given when it started, the visualisation
            // before is not drawn with them
            dropVis();
            syncState();
            syncGlobals();
            // the choices of the user which do not apply anymore, e.g. a
            // category which is not in the new data, are the defaults now
            if (keepOwn && !sameValue(ownState ?? {}, store.state)) {
                keep();
                emit('update:state', ownState);
            }
            showVis();
            render();
        } catch (e) {
            showError(e);
        }
    };

    const rendered = () => {
        measureLater();
        hintEmpty();
        emit('rendered');
    };

    // a chart whose marks draw no element says so
    // once, e.g. of a misspelt category or a filter which keeps no row; not
    // of data without rows and not of rows without a position (the draw
    // says so), nor with `check: false`
    const hintEmpty = () => {
        const marks = [...outer.querySelectorAll('g.vis-mark')];
        if (props.check !== false && store.rows?.length && marks.length && !marks.some(g => g.querySelector(':not(g)'))
            && ![...warned.get(store) ?? []].some(id => id.endsWith(':missing')))
            warnOnce(store, 'empty', 'the marks draw nothing, e.g. of a filter which keeps no row; the check names the reason (data-check)');
    };

    // the height of a draw is measured at the next frame, when the browser
    // lays the page out anyway, a measure now would lay it out once more,
    // e.g. of every chart of a page drawn at once; the destroy measures it
    // only if that frame has not come yet (`unmeasured`), a measure of every
    // chart removed would lay out the page once per chart
    let unmeasured = false;
    const measureLater = () => {
        if (unmeasured)
            return;
        unmeasured = true;
        requestAnimationFrame(() => {
            if (!removed && unmeasured)
                remember();
        });
    };

    // the height of the visualisation drawn, see heights
    const remember = () => {
        unmeasured = false;
        if (!store.loaded || error || props.debug)
            return;
        heights.delete(heightKey);
        heights.set(heightKey, Math.round(outer.getBoundingClientRect().height/scaleOf(outer)));
        if (heights.size > keptHeights)
            heights.delete(heights.keys().next().value);
    };

    // the state the chart shows: the one of the page, after a reload
    // without one its own one, see keepOwn
    const wantedState = () => keepOwn ? ownState : props.state;
    const wantedChoices = () => keepOwn ? ownChoices : null;
    // the state of the chart and the values of its controls, which a reload
    // keeps, also of a control the page gave a value by `globals`, unless
    // the page gives it another one now
    const keep = () => {
        ownState = store.state;
        ownChoices = store.choices;
        Object.entries(props.globals ?? {}).filter(([r, v]) => !sameValue(v, store.globals?.[r])).forEach(([r]) => delete ownChoices?.[r]);
    };
    // only if it differs, the own updates of update:state come back
    // unchanged; true if it was set
    const syncState = () => {
        const state = wantedState();
        if (!store.loaded || sameValue(state ?? {}, store.state))
            return false;
        store.setState(state, wantedChoices());
        return true;
    };
    const syncGlobals = () => {
        if (!store.loaded || sameValue(props.globals ?? {}, store.globals ?? {}))
            return false;
        store.setGlobals(copyOf(props.globals));
        return true;
    };

    // the definition whose draw failed drawn again, e.g. of another value
    // of a control, its error again if it fails again
    const retry = () => {
        if (!drawFailed || removed)
            return;
        drawFailed = false;
        error = null;
        dropVis();
        showVis();
        render();
    };

    // the elements of the rows of the values of dims in all facets,
    // e.g. { "country": "AT" }, null ends it, the hover of the chart
    // replaces it while it is shown; it is the prop `highlight`, so one
    // set while it is loaded is shown once it is drawn
    const setHighlight = entry => {
        props.highlight = entry ?? null;
        store.highlighted = copyOf(entry);
        vis?.highlight({});
    };

    // not after it was removed, e.g. a load failing later; an error of a
    // draw (`drawn`) of the definition loaded is shown below its controls,
    // not one of the controls themselves
    const showError = (e, drawn = false) => {
        if (removed)
            return;
        console.error(e);
        error = e.message;
        const again = vis?.failed;
        dropVis();
        drawFailed = drawn && store.loaded && !again;
        if (drawFailed) {
            try {
                placeVis(error);
            } catch {
                dropVis();
                drawFailed = false;
            }
        }
        render();
        emit('error', e.message);
    };

    // the files of the chart, see comp/files.js
    const { image, exportSvg, exportPng, exportCsv, saveSvg, copyPng } = createFiles({ store, outer, propsOf: () => props, errorOf: () => error, copyOf: createGenVis });

    // the rows shown as a table instead of the plots (true) or the chart
    // (false), without an argument the other one, e.g. of a button of the
    // page, see drawTable of utils/table.js
    const showTable = (on = !tableShown) => {
        tableShown = Boolean(on);
        vis?.invalidate();
    };

    // the props given since the last update, applied together: a new
    // definition or new data is loaded again, the others are applied
    const apply = () => {
        const next = pending;
        pending = null;
        if (!next || removed)
            return;
        // the root again, e.g. of the Vue adapter after Vue set its classes
        render();
        const before = { ...props };
        assign(next);
        const changed = k => k in next && next[k] !== before[k];
        // other defaults are drawn anew, the same ones of a new object not
        const newDef = changed('def') && !(loadedDef !== null && props.def && typeof props.def == 'object' && JSON.stringify(props.def) === loadedDef);
        const reload = newDef || changed('defFile') || changed('data') || ('defaults' in next && JSON.stringify(props.defaults ?? null) !== loadedDefaults);
        // a state of the page wins, without one a reload keeps the chart's own one
        if ('state' in next)
            keepOwn = false;
        else if (reload && store.loaded) {
            keepOwn = true;
            keep();
        }
        if (reload)
            init();
        // a waiting visualisation which is not lazy anymore is loaded
        if (changed('lazy') && props.lazy === false && stopWaiting) {
            stopObserving();
            init();
        }
        if (!reload) {
            const set = ['state' in next && syncState(), 'globals' in next && syncGlobals()];
            // a draw which failed is tried again with them
            if (set.some(Boolean))
                retry();
        }
        if ('highlight' in next)
            setHighlight(props.highlight);
        // without the button the chart is shown
        if (changed('table') && !props.table)
            tableShown = false;
        if (['download', 'copy', 'csv', 'svg', 'table', 'slots'].some(changed))
            vis?.invalidate();
        if (changed('debug'))
            render();
        if (changed('nonce')) {
            styleNonce(props.nonce);
            vis?.invalidate();
        }
    };

    const instance = {
        el: outer,
        store,
        // the changes of the user, see docs/usage.md "State", and the props
        get state() { return store.state },
        get props() { return { ...props } },
        update(next = {}) {
            pending = { ...pending, ...next };
            queueMicrotask(apply);
            return instance;
        },
        on(name, fn) {
            bus.on(name, fn);
            return instance;
        },
        off(name, fn) {
            bus.off(name, fn);
            return instance;
        },
        image,
        exportSvg,
        exportPng,
        exportCsv,
        copyPng,
        showTable,
        setHighlight,
        destroy() {
            if (removed)
                return;
            stopObserving();
            if (unmeasured)
                remember();
            // a definition still loaded is not shown, nor its error
            store.cancel();
            // a hover shown ends with `hover` null, e.g. for the highlights
            // of other charts linked by the page, the last event
            dropVis();
            removed = true;
            bus.clear();
            // the element of the page is left as it was, without the
            // classes and the space of the visualisation
            if (root) {
                outer.replaceChildren();
                outer.classList.remove('vis-outer', 'vis-loading');
                release();
                dropEmpty('class');
            } else
                outer.remove();
        },
    };

    if (!root)
        element.appendChild(outer);
    styleNonce(props.nonce);
    reserved = heights.get(sourceKey()) ?? null;
    render();
    if (!observe())
        init();
    return instance;
};
