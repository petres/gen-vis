<template>
    <div class="page home">
        <header><SiteHeader current="./"/></header>

        <main>
            <section id="agent" class="first">
                <div>
                    <h1>{{ headline }}</h1>
                    <p class="lead">{{ about }}</p>

                    <h2>1. Give your agent the skill</h2>
                    <div class="command">
                        <pre><code>{{ install }}</code></pre>
                        <button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
                    </div>
                    <p>For Claude Code, in a terminal. Give other agents the file <a :href="skillUrl">SKILL.md</a>; it is not tested with them yet.</p>

                    <h2>2. Ask for a chart</h2>
                    <blockquote>{{ request }}</blockquote>
                    <p>
                        <strong>Where the data goes:</strong> the agent draws on a public <a :href="`${repo}/tree/${branch}/server`">image server</a>,
                        only with data that may be public. All other charts it draws on your computer, with Node 22 and Chromium, Chrome or Edge.
                    </p>
                    <p>
                        <strong>Why a file:</strong> you can read it, compare its versions in git and check it before it is drawn, and new data needs no
                        new definition. It can compute, with short expressions like <code>"=@value / 1000"</code>, but it is not a program.
                    </p>
                </div>
                <figure>
                    <div class="card"><GenVis :def-file="defFile" download svg csv/></div>
                    <figcaption>
                        An agent which knew only the skill made this chart from the request.
                        <a :href="defFile">Its definition</a>, <a :href="`playground.html?def=${defFile}`">open in the playground</a>
                    </figcaption>
                </figure>
            </section>

            <section id="charts">
                <h2>What it draws</h2>
                <p>Real data. A click leads to the large chart and its definition in the <a href="gallery.html">gallery</a>, with about 70 more, three of them in <a href="gallery.html#section-looks">other looks</a>.</p>
                <div class="overview">
                    <a v-for="c in overview" :key="c.id" class="card" :href="`gallery.html#${c.id}`">
                        <h3>{{ c.title }}</h3>
                        <p>{{ c.measure }}</p>
                        <GenVis :def="c.def" :def-file="c.defFile" lazy inert/>
                        <footer><span>{{ c.source }}</span><span class="kind">{{ c.kind }}</span></footer>
                    </a>
                </div>
            </section>

            <section id="page" class="own">
                <div>
                    <h2>In your own page</h2>
                    <p>
                        The chart is live there, with legends, hover and controls. This is a whole page, save it as a file and open it. For an application:
                        <code>npm install @preschen/gen-vis</code>, with Vue <code>&lt;GenVis def-file="chart.json"/&gt;</code>.
                        More in <a :href="`${docs}/usage.md`">usage</a> and the <a href="guide.html">docs</a>.
                    </p>
                    <h2>For agents and scripts</h2>
                    <ul>
                        <li v-for="[name, url, text] in agentDocs" :key="name"><a :href="url">{{ name }}</a>: {{ text }}</li>
                    </ul>
                </div>
                <pre class="card"><code>{{ example }}</code></pre>
            </section>
        </main>

        <SiteFooter> · Data: Eurostat, GeoSphere Austria, ENTSO-E and others, named in the gallery · Boundaries © EuroGeographics</SiteFooter>
    </div>
</template>

<script>
import { GenVis } from '@preschen/gen-vis/vue';
import SiteHeader from './components/SiteHeader.vue';
import SiteFooter from './components/SiteFooter.vue';
import { about, file, headline, install, request, skillUrl } from './agent.js';
import { agentDocs, repo } from './docs.js';
import example from './example.html?raw';
import overview from './overview.js';

export default {
    components: { GenVis, SiteHeader, SiteFooter },
    data: () => ({
        about, agentDocs, headline, install, overview, repo, request, skillUrl,
        example: example.trim(),
        defFile: `gallery-data/${file}`,
        branch: __BRANCH__,
        docs: `${repo}/blob/${__BRANCH__}/docs`,
        copied: false,
    }),
    // the addresses of the parts which were here before
    mounted() {
        const docs = this.docs;
        /** @type {Record<string, string>} */
        const moved = { vue: `${docs}/usage.md#vue-component`, standalone: `${docs}/usage.md#browser-module`, export: `${docs}/usage.md#static-export`, comparison: `${docs}/comparison.md` };
        // (the ten examples: three are the first ones of the gallery, for the others the entry which shows the same)
        const entries = { examples: 'section-looks', line: 'fuel-prices', polar: 'temperature', many: 'earthquakes', bars: 'regimes', area: 'area', map: 'europe', ranking: 'growth', jitter: 'histogram', grid: 'grid', balance: 'deaths' };
        Object.entries(entries).forEach(([id, entry]) => moved[id] = `gallery.html#${entry}`);
        const follow = () => {
            const url = moved[location.hash.slice(1)];
            if (url)
                location.replace(url);
        };
        follow();
        addEventListener('hashchange', follow);
    },
    methods: {
        async copy() {
            await navigator.clipboard.writeText(install);
            this.copied = true;
            setTimeout(() => this.copied = false, 1500);
        },
    },
};
</script>
