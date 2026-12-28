export { createStore };

import { distinctValues, prepareData, sourceRows, updateData, updateDataValues } from "@/utils/data";
import { scaleDef } from "@/utils/normalize";
import { warnOnce } from "@/utils/warn";
import { fail, say } from "@/utils/messages";
import { applyTransforms, dateColumns } from "@/utils/transform";
import { applyResolved, formatOf, languageOf } from "@/utils/def";
import { fillHtml, fillText } from "@/utils/templates";
import { namesOf } from "@/utils/resolve";
import { inferTypes } from "@/utils/data";
import { escapeHtml, sameValue } from "@/utils/values";
import { markTypes } from "@/marks";
import { panelCoord } from "@/marks/names";
import { applyGlobals, applyState, choicesOf, copyOf, diffState, shownIn, shownOf, snapshot, userControls, withShown, zoomOf } from "@/utils/state";
import { getLocale } from "@/utils/locale";
import { evaluate, formatter, isOperator, refNames } from "@/utils/expr";
import { formatExpression } from "@/utils/expr-parse";
import { axisNames } from "@/layout";
import { axisDefaults, symbolDefaults, marginDefaults, withMarkDefaults, rankDefaults } from "@/utils/defaults";
import { geoParts, load, loadGeo, raw, valueFormat } from "@/utils/load";

// the formatters of the locales by their definition, the last ones are kept
const locales = new Map();
const localeOf = locale => {
    const key = JSON.stringify(locale ?? null);
    if (!locales.has(key)) {
        if (locales.size >= 20)
            locales.delete(locales.keys().next().value);
        locales.set(key, getLocale(locale ?? undefined));
    }
    return locales.get(key);
};

class Store {
    defUrl = null;
    defOrg = null;
    // the definition of gen-vis 5 with its expressions of the globals, see
    // utils/resolve.js and applyResolved of utils/def.js
    authored = null;
    // the coordinate system of the definition, of the values of its globals
    // the one of them, of the ones loaded by their name (`coords`), see
    // applyControls
    coord = null;
    coords = null;
    // the map of the definition, see geoOf, of the module of maps and of the
    // geometries of all values of the controls by their key, see
    // loadGeometries of utils/load.js
    geo = null;
    geoModule = null;
    // the placement of labels inside of bands, loaded for them, see marks/inside.js
    inside = null;
    // the marks of many elements on a canvas, loaded for them, see marks/canvas.js
    canvas = null;
    // the layout of panels, loaded for them, see utils/panels.js
    panels = null;
    // the zoom of maps, loaded for them, see comp/zoom.js, and the section
    // shown, of the user or a state, see zoomOf of utils/state.js
    zoomer = null;
    zoom = null;
    geometries = null;
    // the prepared definition, a value: a change of the globals, e.g. of a
    // control, prepares a new one, see applyControls
    def = null;
    // the entries of the legends shown or hidden by the user or a state, by
    // dim and key, a value beside the definition, see utils/state.js
    shown = null;
    rows = null;
    // the columns of the transforms, see utils/transform.js
    columns = null;
    // the rows of the files of marks by their url, see applyResolved of
    // utils/def.js
    files = null;
    data = null;
    defaults = null;
    // the globals of the prepared definition before the ones of the page
    initial = null;
    // the defaults of the parts of the chart of its prop `defaults`, before
    // the ones of the page and the built-in ones, see utils/defaults.js
    chartDefaults = null;
    // the definition of the page as it was applied (a copy of an object, or
    // its text), see init
    givenDef = null;
    // the environment of the view drawn (the width of the plots and of the
    // visualisation, the font, ...), a value set whole by the visualisation,
    // see comp/env.js; the layout gets its own as an argument, the scope of
    // the texts has its width (`totalWidth`)
    env = null;
    runs = 0;
    // the number of the definitions loaded, a new one is drawn anew, while it
    // is loaded the one before is shown, see comp/app.js
    loads = 0;
    loading = false;
    // called if the state or the globals are set from outside, e.g. the
    // visualisation draws a new view
    listeners = new Set();
    // the globals of the page, see setGlobals
    globals = null;
    // the rows highlighted by the page, values of dims, see comp/app.js
    highlighted = null;
    // the categories of the data of the last column, see dataKeys
    keyCache = null;
    // the legends of scales of colors (see comp/color-legend.js), loaded for definitions with one
    colorLegend = null;

    get loaded() { return this.def !== null && this.data !== null }

    // the formatters of the locale of the definition, also of a global,
    // e.g. of a control of the language, see utils/locale.js
    get locale() { return localeOf(this.def?.locale) }

    // the changes of the user compared to the definition, see utils/state.js
    get state() { return this.loaded ? { ...diffState(snapshot(this.def, this.shown), this.defaults), ...(this.zoom ? { zoom: this.zoom } : {}) } : null }

    // the names of the dims of the positions (h) and of the values (v) of
    // the hover and the stacks, see layout.js
    get axis() { return axisNames(this) }

    // the format of the values of a dim in the hover and in labels: its
    // own, the one of its axis, of a dim on the scale of another one
    // (`scale.of`, e.g. a second column of a line) the one of that dim (not
    // an expression, of its name) or the default of the locale, `scale` is the
    // one of the facet, see valueFormat of utils/locale.js
    valueFormat(n, scale) {
        const m = this.def.dims[n];
        const owner = this.def.dims[m.scale?.of];
        const shared = owner && owner.type === m.type ? formatOf(owner, 'hover') : undefined;
        const format = formatOf(m, 'hover') ?? (typeof shared == 'string' && !/^[=@]/.test(shared) ? shared : undefined);
        return format ? this.format(format, n) : this.locale.valueFormat(m, scale);
    }

    // the names of the references in all parts of the definition, the globals
    // and the width of the visualisation (`totalWidth`, also of plots beside
    // legends, which have less), a facet adds its sizes, a mark the
    // props of the categories and the row, see docs/definition.md "Expressions" > "Names"
    get scope() {
        const names = this.names;
        const totalWidth = this.env?.visWidth ?? null;
        if (this.scopeCache?.names !== names || this.scopeCache.totalWidth !== totalWidth)
            this.scopeCache = { names, totalWidth, scope: Object.freeze(this.scopeAt(totalWidth)) };
        return this.scopeCache.scope;
    }
    // the scope of a width of the visualisation, e.g. of a layout without one (a test)
    scopeAt(totalWidth) { return { ...this.names, totalWidth, [formatter]: this.formatOf } }
    // the last scope and names, see names
    scopeCache = null;
    formatOf = (format, name) => this.format(format, name);

    // a d3 format in the locale of the values of a dim, of times if it is
    // a dim of dates or of a time scale, e.g. "%Y", local or UTC of a
    // `utc` scale, of numbers otherwise, or an expression of the value (the
    // name of the dim `name`), see also the prop format of utils/expr.js
    format(format, name) {
        // an expression of the value, the name of the dim, e.g.
        // "=format(@y / 1000, ',.0f')" of an axis in thousands
        if (isOperator(format) || (format !== null && typeof format == 'object') || (typeof format == 'string' && format.startsWith('@'))) {
            const scope = this.scope;
            return v => {
                const t = evaluate(format, { ...scope, [name]: v });
                return t === null || t === undefined ? '' : String(t);
            };
        }
        const m = Object.hasOwn(this.def.dims, name) ? this.def.dims[name] : undefined;
        const type = scaleDef(this.def.dims, m)?.type;
        if (type == 'utc' || type == 'time' || m?.type == 'date')
            return this.locale.time[type == 'utc' ? 'utcFormat' : 'format'](format);
        // an invalid format of numbers names its dim, e.g. "%,.0f" of a time
        // format and a number format
        // (a name stays as it is, e.g. of an axis of categories, no "NaN")
        try {
            const f = this.locale.number.format(format);
            return v => typeof v == 'string' && Number.isNaN(Number(v)) ? v : f(v);
        } catch (error) {
            throw fail(m ? `dims.${name}.format` : 'format', 'numberFormat', format, error.message);
        }
    }

    dim(n) { return this.def.dims[n] }

    // the defaults of the axes of a position, e.g. "left", and of the type
    // of their scale, e.g. "band", see axisDefaults of utils/defaults.js
    axisDefaults(position, scaleType) { return axisDefaults(this.chartDefaults, position, scaleType) }
    // the margins of the defaults of the page and of the chart, see utils/defaults.js
    marginDefaults() { return marginDefaults(this.chartDefaults) }

    // the names of the templates, the globals and the fields of the selected
    // entries of the controls, e.g. `group:name`, see namesOf of utils/resolve.js
    // (built once per prepared definition: it is a value, a change of its
    // globals or of the names of the entries of its controls, e.g. of a
    // language, is a new one, see applyControls)
    get names() {
        if (this.namesCache?.def !== this.def)
            this.namesCache = { def: this.def, names: Object.freeze(namesOf(this.def)) };
        return this.namesCache.names;
    }
    namesCache = null;

    // the coordinate system of a panel (see `coord` of panels), of none the one of the chart
    coordOf(panel) {
        return panel?.coord === undefined ? this.coord : this.coords.get(panelCoord(this.def, panel));
    }

    // a text of the definition with the values of the globals, e.g. "{base} = 100"
    text(t) { return fillText(this.textOf(t), this.names) }
    // html of the definition, e.g. the footer, with the values of the globals
    // as text, they can be values of the data, e.g. of a control
    // (of an expression the texts of its names, e.g. globals of the page, as
    // text, the texts of the expression itself as html)
    html(t) { const v = this.textOf(t, true); return typeof v == 'string' ? fillHtml(v, this.names) : v }
    // a text which is an expression of names which are not all globals
    // (those are evaluated before, see utils/resolve.js), evaluated in the
    // scope of the chart, e.g. "=cat('Breite ', @totalWidth)", no value is
    // the empty text, never the expression; a name which is none of the
    // scope (no global, no size) has no value, a warning once
    textOf(t, html = false) {
        if (!isOperator(t))
            return t;
        // (of html its texts escaped, the formatter of the locale kept, a symbol)
        const scope = html ? { ...this.scope, ...Object.fromEntries(Object.entries(this.scope).filter(([, v]) => typeof v == 'string').map(([k, v]) => [k, escapeHtml(v)])) } : this.scope;
        const unknown = refNames(t).filter(n => typeof n == 'string' && !Object.hasOwn(scope, n));
        if (unknown.length > 0)
            warnOnce(this, `text:${JSON.stringify(t)}`, `expression "=${formatExpression(t)}": ${unknown.map(n => say('reference', n, '')).join(', ')}, `
                + `no global (of "globals" or a control) and no size (totalWidth): no value`);
        const v = evaluate(t, scope);
        return v === null || v === undefined ? '' : String(v);
    }
    // the props of a category, e.g. of a value of the data, undefined for other values
    prop(n, k) { const props = this.def.dims[n].categoryProps; return Object.hasOwn(props, k) ? props[k] : undefined }
    dimNamesWithKey(k) { return Object.keys(this.def.dims).filter(n => Boolean(this.def.dims[n][k])) }

    /**
     * def is an object or a JSON string, if it is null the def is loaded from
     * defUrl. data are rows or a CSV/JSON string, if it is null it is loaded
     * from the url given in the def. state is applied to the def, see
     * utils/state.js. check logs the warnings of the check of the definition
     * (validateDef) in the console, it is only loaded then, of `'auto'` by
     * `checkLater()` after the draw (see comp/app.js). Returns false if
     * a newer init was started meanwhile,
     * its result (or its error) is the one of the store.
     */
    async init(sources) {
        const run = ++this.runs;
        this.loading = true;
        // copies of the globals and the defaults of the page, which it may
        // change in place, see copyOf of utils/state.js
        const globals = copyOf(sources.globals);
        const chartDefaults = copyOf(sources.defaults);
        // and of a definition of an object, the one applied is the one of
        // the copy of the images (`givenDef`, see imageSource of comp/app.js)
        const givenDef = sources.def && typeof sources.def == 'object' ? copyOf(sources.def) : sources.def;
        try {
            const state = await load({ ...sources, def: givenDef, globals, defaults: chartDefaults });
            if (run != this.runs)
                return false;
            Object.assign(this, state, { globals, chartDefaults, givenDef, zoom: zoomOf(state.def, sources.state) });
            this.warnNotes();
            this.loads++;
            return true;
        } catch (error) {
            // a newer init was started in the meantime
            if (run == this.runs)
                throw error;
            return false;
        } finally {
            if (run == this.runs)
                this.loading = false;
        }
    }

    // a running init is not applied anymore, e.g. the definition was
    // removed or the visualisation unmounted while it was loaded
    cancel() {
        this.runs++;
        this.loading = false;
    }

    // the parts of the definition of the values of the globals (of the
    // controls), see applyResolved of utils/def.js, the columns of dims
    // might have changed, and the ones of transforms of the globals, e.g. an
    // index of a base year, the transforms are computed from the first one of
    // a changed global before the dims, their categories can be the ones
    // of a transform, and again after them, e.g. of a global of a scale of
    // dates to utc. The prepared definition is a new one, a copy of the one
    // before (see writable) of the globals set by `set(def)` first, e.g. of
    // a control; the one before is not changed (its parts which stay the
    // same are the parts of the new one). `kept` are the globals which the
    // entries of the controls do not change, see entryGlobals of utils/def.js
    applyControls(kept = [], set = () => {}) {
        const def = writable(this.def);
        set(def);
        try {
            this.prepareControls(def, kept);
        } finally {
            // (also of an error, e.g. of a value of a control: the error is
            // the one of the value chosen, which the control shows)
            this.def = def;
        }
    }
    prepareControls(def, kept) {
        const changedColumns = new Set();
        const transform = () => {
            const columns = applyTransforms(this.rows, def.transform, def.globals, dateColumns(def), this.columns, this.files, def.locale);
            if (columns !== this.columns) {
                this.columns = columns;
                columns.changed.forEach(c => changedColumns.add(c));
            }
        };
        const source = sourceRows(this.rows, this.columns);
        const changed = [];
        // a second pass if a global of a control of a column was none of
        // its new values and is the last one now, see below
        for (let pass = 0; pass < 2; pass++) {
            const before = sourceRows(this.rows, this.columns);
            const columnsBefore = new Set(changedColumns);
            applyResolved(def, this.defOrg, { dataKeys: (column, inOrder) => this.dataKeys(column, inOrder), transform, files: this.files,
                symbols: symbolDefaults(this.chartDefaults), ranks: rankDefaults(this.chartDefaults), authored: this.authored, markTypes: withMarkDefaults(markTypes, this.chartDefaults),
                types: part => inferTypes(part, this.rows, this.columns), kept }).forEach(n => changed.includes(n) || changed.push(n));
            transform();
            Object.keys(def.dims).filter(n => changedColumns.has(def.dims[n].column) && !changed.includes(n))
                .forEach(n => changed.push(n));
            // the values of controls of columns of transforms computed
            // again, e.g. the classes of other edges of a bin, and their names
            // of another language; a global which is none of them anymore is
            // the last one (not one of the page), e.g. of a filter
            const passRows = sourceRows(this.rows, this.columns) !== before;
            const passColumns = [...changedColumns].filter(c => !columnsBefore.has(c));
            const language = languageOf(def, def.globals);
            const languageChanged = language !== this.valuesLanguage;
            this.valuesLanguage = language;
            if (!passRows && passColumns.length == 0 && !languageChanged)
                break;
            const reset = updateDataValues(this.defOrg ?? {}, def, this.rows, this.columns, valueFormat(def.locale),
                spec => passRows || languageChanged || passColumns.includes(spec.column) || passColumns.includes(spec.names) || passColumns.includes(spec.default),
                language, ref => this.globals?.[ref] !== undefined);
            if (reset.length == 0)
                break;
        }
        this.warnNotes();
        const rowsChanged = sourceRows(this.rows, this.columns) !== source;
        // other rows of a transform of rows, e.g. the classes of other edges
        // of a bin, are prepared again, the same ones are updated in place
        if (rowsChanged)
            this.data = raw(prepareData(this.rows, def, this.columns));
        else if (changed.length > 0)
            this.data = raw(updateData(this.rows, this.data, def, changed, this.columns));
        // the coordinate system of a global, e.g. polar instead of cartesian
        const coord = this.coords?.get(def.coord ?? 'cartesian');
        if (coord && coord !== this.coord)
            this.coord = coord;
        // another geometry or the features of another part of a map, e.g. of
        // other countries
        if ((this.geo?.source ?? null) !== (def.geo?.data ? geoParts(def.geo) : null))
            this.geo = this.geometries && loadGeo(this.geometries, this.geoModule, def);
    }

    // the warnings of the transforms, e.g. of values outside the edges of a bin
    warnNotes() {
        (this.columns?.notes ?? []).forEach(note => warnOnce(this, note, note));
    }

    // the categories of the data of a column, e.g. of a column of a form
    // element, the last ones are kept
    dataKeys(column, inOrder = false) {
        const source = this.columns?.get(column) ?? sourceRows(this.rows, this.columns);
        if (this.keyCache?.column !== column || this.keyCache.source !== source || this.keyCache.inOrder !== inOrder)
            this.keyCache = { column, source, inOrder, keys: distinctValues(this.rows, this.columns, column, inOrder).map(String) };
        return this.keyCache.keys;
    }

    // the value `value` of the global of a control of the user (`global`),
    // e.g. of its element, see comp/control.js
    select(global, value) {
        this.applyControls([], def => def.globals[global] = value);
    }

    // the category `key` of the dim `n` is shown, of the user (see show), a
    // state or the definition, see shownIn of utils/state.js
    isShown(n, key) { return shownIn(this.def, this.shown, n, key) }
    // the categories of the dim `n` shown or hidden by the user, by their
    // keys, e.g. of a click on an entry of its legend
    show(n, keys) { this.shown = withShown(this.shown, n, keys) }

    // the values of the controls of the user, see choicesOf of utils/state.js
    get choices() { return this.def ? choicesOf(this.def) : null }

    // replaces the state of the loaded visualisation, null for the defaults,
    // the globals of the page are kept, but for the `choices` of the user (of
    // a reload, see comp/app.js)
    setState(state, choices = null) {
        // the state has the globals of the controls of the user, the
        // globals of their entries do not change them, see entryGlobals of
        // utils/def.js
        this.applyControls(userControls(this.def).map(e => e.global), def => {
            applyState(def, this.defaults);
            applyState(def, state);
            applyGlobals(def, this.globals);
            applyState(def, { globals: choices });
        });
        // the entries of the legends are the ones of the definition and of the state, not the ones before
        this.shown = shownOf(this.def, state?.visible);
        this.zoom = zoomOf(this.def, state);
        this.changed();
    }

    // the globals of the page, e.g. the language, see applyGlobals, they
    // are kept for a new state
    setGlobals(globals) {
        // the ones the page takes back (null or a key less) are the ones of the
        // definition again, but for a control in which the user chose another value
        const gone = Object.entries(this.globals ?? {}).filter(([r, v]) => !Object.hasOwn(globals ?? {}, r) && sameValue(this.def.globals[r], v)).map(([r]) => r);
        this.globals = globals;
        this.applyControls([], def => {
            gone.forEach(r => Object.hasOwn(this.initial ?? {}, r) ? def.globals[r] = this.initial[r] : delete def.globals[r]);
            applyGlobals(def, globals);
        });
        this.changed();
    }

    // the state or the globals were set from outside
    changed() {
        this.listeners.forEach(fn => fn());
    }
}

// a copy of a prepared definition which becomes the new one (see
// applyControls): its globals and its controls (the names and values of
// their entries are set again) are its own, its other parts are the ones of
// `def` until they are prepared again, they are not changed in place
const writable = def => ({
    ...def,
    globals: { ...def.globals },
    ...(Array.isArray(def.controls) ? { controls: def.controls.map(e => e && typeof e == 'object'
        ? { ...e, ...(Array.isArray(e.values) ? { values: e.values.map(v => v && typeof v == 'object' ? { ...v } : v) } : {}) } : e) } : {}),
});

// every visualisation has its own store, it is given to all its parts
const createStore = () => new Store();
