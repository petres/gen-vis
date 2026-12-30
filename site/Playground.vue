<template>
    <div class="page" @dragover.prevent="dropping = true" @dragleave="leave" @drop.prevent="drop">
        <header class="hero">
            <div class="brand">
                <a class="wordmark" href="./">gen-vis</a>
                <span class="version">{{ version }}</span>
                <nav class="links">
                    <a href="./#agent">With an agent</a>
                    <a href="./#examples">Examples</a>
                    <a href="gallery.html">Gallery</a>
                    <a href="guide.html">How it works</a>
                    <a :href="`${repo}/blob/${branch}/docs/definition.md`">Definition language</a>
                    <a :href="repo">GitHub</a>
                </nav>
            </div>
            <h1>Playground</h1>
            <p class="lead">Try gen-vis with an example or with your own data. Change the definition and the chart follows.</p>
            <div class="start">
                <select aria-label="Open a chart" :value="''" @change="pick">
                    <option value="">Open a chart …</option>
                    <optgroup v-if="charts.length" label="Your charts">
                        <option v-for="c in recent" :key="c.id" :value="`own ${c.id}`">{{ c.title }}</option>
                    </optgroup>
                    <optgroup v-for="g in groups" :key="g.id" :label="g.name">
                        <option v-for="e in g.entries" :key="e.id" :value="`gallery-data/${e.file}`">{{ e.name }}</option>
                    </optgroup>
                </select>
                <button type="button" @click="choose">Add a data file</button>
                <button type="button" :aria-expanded="pasting" aria-controls="paste" @click="pasting = !pasting">Paste a table</button>
                <input ref="input" class="file-input" type="file" multiple accept=".csv,.tsv,.txt,.json,.parquet" aria-label="Data files" tabindex="-1" @change="chosen">
            </div>
            <form v-if="pasting" id="paste" class="paste" @submit.prevent="paste">
                <label for="paste-text">CSV, or cells copied from a spreadsheet, with a line of column names</label>
                <textarea id="paste-text" ref="pasted" v-model="pastedText" rows="7" spellcheck="false" placeholder="year;sales&#10;2024;12,5&#10;2025;14,1"/>
                <label for="paste-name">Name</label>
                <input id="paste-name" v-model="pastedName" type="text" spellcheck="false">
                <button type="submit" :disabled="!pastedText.trim()">Add</button>
                <button type="button" @click="pasting = false">Cancel</button>
            </form>
            <p class="start-note">
                You can also drop files here: CSV, TSV, JSON or parquet. Your files and charts stay in this browser, nothing is uploaded.
            </p>
            <details class="address" :open="!!address && !address.startsWith('gallery-data/')">
                <summary>Open a definition by its address</summary>
                <form @submit.prevent="open(address)">
                    <input v-model="address" type="text" inputmode="url" spellcheck="false" aria-label="Address of a definition" placeholder="https://github.com/owner/repo/blob/main/chart.json">
                    <button type="submit">Open</button>
                </form>
            </details>
        </header>
        <main>
            <p v-if="!kept" class="notice warning" role="status">
                This browser keeps no data for this page, for example in a private window. Everything works, but your files and charts are gone when you close or reload it.
            </p>
            <p v-if="error" class="notice error" role="alert">{{ error }}</p>
            <p v-if="notice" class="notice" role="status">
                {{ notice.text }}
                <button v-if="notice.file" type="button" @click="startWith(notice.file)">Make a chart with it</button>
                <button v-if="notice.chart" type="button" @click="openOwn(notice.chart)">Back to it</button>
                <button type="button" aria-label="Close this message" @click="notice = null">×</button>
            </p>
            <PlaygroundItem v-if="chart" :key="chart.key" :text="chart.text" :original="chart.original" :base="chart.base" :files="files" :own="!!chart.id" :show="shown"
                @edit="edit" @remove="removeChart" @use="startWith" @rename="rename" @delete-file="removeFile"/>
            <p v-if="files.length || charts.length" class="clear">
                <button type="button" @click="clear">Delete all my files and charts</button>
            </p>
        </main>
        <div v-if="dropping" class="drop-hint">Drop your files to add them</div>

        <ThemeSwitch/>
    </div>
</template>

<script>
import { markRaw } from 'vue';
import ThemeSwitch from './components/ThemeSwitch.vue';
import PlaygroundItem from './components/PlaygroundItem.vue';
import gallery, { groups } from './gallery/index.js';
import { parseDef, json } from './editor/live.js';
import { unpack } from './playground/links.js';
import { cleanName, freeName, readFile, renamed, typeOf, withUrls } from './playground/files.js';
import { startOf } from './playground/columns.js';
import { openStore } from './playground/store.js';
import { readTable } from './playground/table.js';
import { sourceUrl } from '../server/source.js';

const start = {
    $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
    title: 'Solar power in the EU',
    subtitle: 'gross generation in TWh',
    source: 'Eurostat (nrg_bal_peh)',
    height: 320,
    data: 'gallery-data/basics/electricity.csv',
    filter: "@source == 'Solar' and @year >= 2005",
    dims: { x: 'year', y: { column: 'twh', format: ',.0f', grid: true } },
    marks: { type: 'bar', fill: 'light-dark(#E0A400, #F0C330)' },
};

const page = () => new URL('.', document.baseURI).href;
// the title of a chart for the list, as text
const titleOf = text => {
    const { title } = parseDef(text).def ?? {};
    return typeof title == 'string' && title.trim() && !/^[=@]/.test(title) ? title.replace(/<[^>]*>/g, '').slice(0, 80) : 'Without a title';
};

// the store of this browser, not reactive
let store = null;

// what is open: `?def=` the url of a definition, `#z=` the text of one packed
// (old links), else the own chart of the entry of the history, the last one
// or the first example. An own chart is every definition which was changed,
// kept as it is typed; opening another one leaves it in the list, so
// nothing is overwritten. The own files have a url in this browser each
export default {
    components: { ThemeSwitch, PlaygroundItem },
    data: () => ({
        repo: 'https://github.com/petres/gen-vis',
        version: __VERSION__,
        branch: __BRANCH__,
        groups: groups.map(g => ({ ...g, entries: gallery.filter(e => e.group == g.id) })),
        address: '',
        files: /** @type {any[]} */ ([]),
        charts: /** @type {any[]} */ ([]),
        kept: true,
        chart: /** @type {any} */ (null),
        error: /** @type {string | null} */ (null),
        notice: /** @type {any} */ (null),
        // the file the viewer shows after it was added
        shown: /** @type {string | null} */ (null),
        dropping: false,
        pasting: false,
        pastedText: '',
        pastedName: 'pasted',
    }),
    computed: {
        recent() { return [...this.charts].sort((a, b) => b.time - a.time) },
    },
    watch: {
        pasting(on) {
            if (on)
                this.$nextTick(() => /** @type {HTMLElement} */ (this.$refs.pasted).focus());
        },
    },
    async mounted() {
        store = await openStore();
        this.kept = store.kept;
        this.files = store.files.map(f => this.withUrl(f));
        this.charts = store.charts;
        await this.read();
        addEventListener('popstate', this.read);
        addEventListener('hashchange', this.read);
    },
    beforeUnmount() {
        removeEventListener('popstate', this.read);
        removeEventListener('hashchange', this.read);
    },
    methods: {
        withUrl: file => markRaw({ ...file, url: URL.createObjectURL(file.blob) }),

        // the charts

        async read() {
            const def = new URLSearchParams(location.search).get('def');
            const hash = new URLSearchParams(location.hash.slice(1));
            this.address = def ?? '';
            this.error = null;
            if (def)
                return this.load(def);
            const z = hash.get('z');
            if (z) {
                try {
                    return this.show({ text: json(JSON.parse(await unpack(z))), base: new URL(hash.get('base') ?? '', page()).href });
                } catch {
                    this.error = 'The definition of the link could not be read, the link is not complete.';
                }
            }
            const own = this.charts.find(c => c.id == history.state?.chart) ?? (z ? null : this.recent[0]);
            this.show(own ? { ...own } : { text: json(start), base: page() });
        },
        async load(def) {
            try {
                const url = sourceUrl(new URL(def, document.baseURI).href);
                const response = await fetch(url);
                if (!response.ok)
                    throw new Error(`${response.status} ${response.statusText}`);
                const text = await response.text();
                if (this.address != def)
                    return;
                const { error } = parseDef(text);
                if (error)
                    throw new Error(error);
                this.show({ text: withUrls(text, url), base: url });
            } catch (error) {
                // (a page may read a file of another site only if that site allows it)
                this.error = `${def} could not be loaded: ${error instanceof TypeError ? 'not reachable, or its site does not let other pages read it (CORS); files of GitHub work' : error.message}`;
                if (!this.chart)
                    this.show({ text: json(start), base: page() });
            }
        },
        show({ id = null, text, base, original = text, touched = false }) {
            this.shown = null;
            this.chart = { id, text, base, original, touched, key: `${id ?? base} ${Date.now()}` };
        },
        // another chart is opened: the changed one is kept, a message says where
        leaveChart() {
            const { id, touched } = this.chart ?? {};
            this.notice = id && touched ? { text: `Your chart “${titleOf(this.chart.text)}” is kept, see “Your charts” in the list.`, chart: id } : null;
        },
        pick(event) {
            const { value } = event.target;
            event.target.value = '';
            if (value.startsWith('own '))
                this.openOwn(value.slice(4));
            else if (value)
                this.open(value);
        },
        open(address) {
            if (!address.trim())
                return;
            this.leaveChart();
            history.pushState(null, '', `${location.pathname}?def=${encodeURIComponent(address.trim())}`);
            this.read();
        },
        openOwn(id) {
            this.leaveChart();
            if (this.notice?.chart == id)
                this.notice = null;
            history.pushState({ chart: id }, '', location.pathname);
            this.read();
        },
        // the text of the chart changed: from now on it is an own one
        edit(text) {
            this.keep({ ...this.chart, id: this.chart.id ?? newId(), text, touched: true });
        },
        async keep(chart) {
            const { id, text, base, original, touched } = chart;
            const first = !this.charts.some(c => c.id == id);
            const record = { id, text, base, original, touched, title: titleOf(text), time: Date.now() };
            this.chart = chart;
            this.charts = [...this.charts.filter(c => c.id != id), record];
            if (first)
                history.replaceState({ chart: id }, '', location.pathname);
            if (!await store.put('charts', { ...record }) && this.kept)
                this.full('your chart');
        },
        // a definition made here, e.g. the first one of a file
        begin(def, touched = false) {
            this.leaveChart();
            history.pushState(null, '', location.pathname);
            const text = typeof def == 'string' ? def : json(def);
            this.show({ id: newId(), text, base: page(), touched });
            this.keep(this.chart);
        },
        removeChart() {
            const { id, text } = this.chart;
            if (!confirm(`Delete your chart “${titleOf(text)}”?`))
                return;
            this.charts = this.charts.filter(c => c.id != id);
            store.remove('charts', id);
            this.notice = null;
            history.replaceState(null, '', location.pathname);
            this.read();
        },

        // the files

        leave(event) {
            if (!event.relatedTarget)
                this.dropping = false;
        },
        drop(event) {
            this.dropping = false;
            this.add([...event.dataTransfer.files]);
        },
        choose() { /** @type {HTMLInputElement} */ (this.$refs.input).click() },
        chosen(event) {
            this.add([...event.target.files]);
            event.target.value = '';
        },
        async paste() {
            const text = this.pastedText.replace(/^\s*\n/, '');
            const type = typeOf(text);
            if (await this.add([new File([text], cleanName(this.pastedName, type))])) {
                this.pasting = false;
                this.pastedText = '';
                this.pastedName = 'pasted';
            }
        },
        async add(files) {
            this.error = null;
            this.notice = null;
            const errors = [];
            let first = null;
            for (const given of files) {
                try {
                    const { definition, ...file } = await readFile(given);
                    if (definition) {
                        this.begin(definition, true);
                        continue;
                    }
                    const taken = this.files.map(f => f.name);
                    if (taken.includes(file.name) && !confirm(`You have a file ${file.name} already. Replace it? (Cancel keeps both.)`))
                        file.name = freeName(file.name, taken);
                    const added = this.withUrl(file);
                    try {
                        await readTable({ url: added.url, format: added.hint ?? added.type });
                    } catch (error) {
                        URL.revokeObjectURL(added.url);
                        throw new Error(`${given.name} could not be read: ${error.message.replaceAll(added.url, given.name)}`);
                    }
                    this.setFile(file.name, added);
                    first ??= added;
                    const { url, ...record } = added;
                    if (!await store.put('files', record) && this.kept)
                        errors.push(fullText(added.name));
                } catch (error) {
                    errors.push(error.message);
                }
            }
            this.error = errors.join(' ') || null;
            if (!first)
                return errors.length == 0;
            // a first chart of it, but not in place of one which is worked on
            const busy = this.chart?.id && this.chart.touched;
            if (busy || !await this.startWith(first.name)) {
                this.shown = first.name;
                this.notice ??= { text: `${first.name} is added.`, file: busy ? first.name : null };
            }
            return true;
        },
        // the file of a name, null: none any more
        setFile(name, file) {
            const old = this.files.find(f => f.name == name);
            this.files = [...this.files.filter(f => f.name != name), ...(file ? [file] : [])].sort((a, b) => a.name.localeCompare(b.name));
            // (the chart may still read it)
            if (old)
                setTimeout(() => URL.revokeObjectURL(old.url), 10000);
        },
        async startWith(name) {
            const file = this.files.find(f => f.name == name);
            try {
                const { columns, rows } = await readTable({ url: file.url, format: file.hint ?? file.type });
                const def = startOf({ name, columns, rows, hint: file.hint });
                if (def)
                    this.begin(def);
                else
                    this.notice = { text: `${name} has no columns for a first chart. You can write a definition for it, with "data": "${name}".` };
                return !!def;
            } catch (error) {
                this.error = `${name} could not be read: ${error.message}`;
                return false;
            }
        },
        rename(name, given) {
            const file = this.files.find(f => f.name == name);
            const to = freeName(cleanName(given, file.type), this.files.filter(f => f != file).map(f => f.name));
            if (to == name)
                return;
            // (the same url, the chart goes on with it)
            const next = markRaw({ ...file, name: to });
            this.files = this.files.map(f => f == file ? next : f);
            const { url, ...record } = next;
            store.put('files', record).then(kept => (kept || !this.kept) && store.remove('files', name));
            // the charts which use it
            this.charts = this.charts.map(c => {
                const text = renamed(c.text, name, to);
                if (text == c.text)
                    return c;
                const changed = { ...c, text, original: renamed(c.original, name, to) };
                store.put('charts', { ...changed });
                if (this.chart.id == c.id)
                    this.chart = { ...this.chart, text, original: changed.original };
                return changed;
            });
            this.shown = to;
        },
        removeFile(name) {
            const used = this.charts.filter(c => renamed(c.text, name, '') != c.text).length;
            if (!confirm(`Delete ${name}?${used ? ` ${used == 1 ? 'One of your charts uses' : `${used} of your charts use`} it.` : ''}`))
                return;
            this.setFile(name, null);
            store.remove('files', name);
            this.notice = null;
        },
        clear() {
            if (!confirm('Delete all your files and charts from this browser?'))
                return;
            this.files.forEach(f => URL.revokeObjectURL(f.url));
            this.files = [];
            this.charts = [];
            store.clear();
            this.notice = null;
            this.error = null;
            history.replaceState(null, '', location.pathname);
            this.read();
        },
        full(what) {
            this.error = fullText(what);
        },
    },
};

const fullText = what => `The storage of this browser is full: ${what} is only here until you close or reload the page. Delete files you do not need any more.`;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
</script>
