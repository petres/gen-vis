<template>
    <template v-if="embed">
        <p v-if="error" class="data-error">{{ error }}</p>
        <PlaygroundItem v-else-if="chart" :key="chart.key" v-bind="chart" embed/>
    </template>
    <div v-else class="page">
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
            <p class="lead">
                Look at a definition and adjust it, for example one your agent wrote. Open it by its address or
                paste it into the editor, and the chart updates as you type. You can save it as an image, share a link or embed it in a page.
            </p>
            <form class="address" @submit.prevent="open(address)">
                <label for="address">Address of a definition</label>
                <input id="address" v-model="address" type="text" inputmode="url" spellcheck="false" placeholder="https://github.com/owner/repo/blob/main/chart.json">
                <button type="submit">Open</button>
                <select aria-label="A chart of the gallery" v-model="picked" @change="picked && open(picked)">
                    <option value="">or one of the gallery …</option>
                    <optgroup v-for="g in groups" :key="g.id" :label="g.name">
                        <option v-for="e in g.entries" :key="e.id" :value="`gallery-data/${e.file}`">{{ e.name }}</option>
                    </optgroup>
                </select>
            </form>
        </header>
        <main>
            <p v-if="error" class="data-error" role="alert">{{ error }}</p>
            <PlaygroundItem v-if="chart" :key="chart.key" v-bind="chart"/>
        </main>

        <ThemeSwitch/>

        <footer class="footer">
            <p>The definition stays in your browser unless you send it to the <a :href="`${repo}/tree/${branch}/server`">image server</a> yourself.</p>
        </footer>
    </div>
</template>

<script>
import ThemeSwitch from './components/ThemeSwitch.vue';
import PlaygroundItem from './components/PlaygroundItem.vue';
import gallery, { groups } from './gallery/index.js';
import { parseDef, json } from './editor/live.js';
import { unpack } from './editor/share.js';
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

// the parameters: `def` the url of a definition, or behind the `#` `z` its
// text packed (see editor/share.js) and `base` the url of its urls; `embed`
// is only the chart, with the `theme` light or dark, e.g. in a frame
export default {
    components: { ThemeSwitch, PlaygroundItem },
    data: () => ({
        repo: 'https://github.com/petres/gen-vis',
        version: __VERSION__,
        branch: __BRANCH__,
        groups: groups.map(g => ({ ...g, entries: gallery.filter(e => e.group == g.id) })),
        embed: new URLSearchParams(location.search).has('embed'),
        address: '',
        picked: '',
        chart: null,
        error: null,
    }),
    created() {
        if (this.embed) {
            document.documentElement.classList.add('embedded');
            const theme = new URLSearchParams(location.search).get('theme');
            if (theme)
                document.documentElement.classList.toggle('gen-vis-dark', theme == 'dark');
        }
    },
    mounted() {
        this.read();
        addEventListener('popstate', this.read);
        addEventListener('hashchange', this.read);
    },
    beforeUnmount() {
        removeEventListener('popstate', this.read);
        removeEventListener('hashchange', this.read);
    },
    methods: {
        // the chart of the address of the page
        async read() {
            const def = new URLSearchParams(location.search).get('def');
            const hash = new URLSearchParams(location.hash.slice(1));
            this.address = def ?? '';
            if (def)
                return this.load(def);
            try {
                const z = hash.get('z');
                this.show(z ? json(JSON.parse(await unpack(z))) : json(start), new URL(hash.get('base') ?? '', document.baseURI).href, false);
            } catch {
                this.fail(`The definition of the link could not be read, the link is not complete.`);
            }
        },
        open(address) {
            if (!address.trim())
                return;
            history.pushState(null, '', `${location.pathname}?def=${encodeURIComponent(address.trim())}`);
            this.read();
        },
        async load(def) {
            let url;
            try {
                url = sourceUrl(new URL(def, document.baseURI).href);
                const response = await fetch(url);
                if (!response.ok)
                    throw new Error(`${response.status} ${response.statusText}`);
                const text = await response.text();
                if (this.address == def)
                    this.show(text, url, true);
            } catch (error) {
                // (a page may read a file of another site only if that site allows it)
                this.fail(`${def} could not be loaded: ${error instanceof TypeError ? 'not reachable, or its site does not let other pages read it (CORS); files of GitHub work' : error.message}`);
            }
        },
        show(text, url, file) {
            const { error } = parseDef(text);
            if (error)
                return this.fail(error);
            this.error = null;
            this.chart = { text, url, file, key: `${url} ${Date.now()}` };
        },
        fail(message) {
            this.error = message;
            this.chart = null;
        },
    },
};
</script>
