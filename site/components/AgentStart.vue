<template>
    <section id="agent" class="agent" aria-labelledby="agent-name">
        <h2 id="agent-name">Give your agent the skill</h2>
        <p>In Claude Code, once:</p>
        <div class="agent-install">
            <pre><code>{{ install }}</code></pre>
            <button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
        </div>
        <p>
            Another agent: give it the address of the skill, <a :href="skillUrl">SKILL.md</a>, one Markdown file
            with the steps, the rules and some examples. It is tried with Claude only.
        </p>
        <p>
            <strong>Where the data goes.</strong> By the skill the agent draws with a public
            <a :href="`${repo}/tree/${branch}/server`">image server</a>. That is a test service with limits, and
            only for data which may be public. Everything else it draws on your computer, with
            <code>npx @preschen/gen-vis</code>, which needs Node 22 and a Chromium, Chrome or Edge.
        </p>

        <h2>Then ask for a chart</h2>
        <p>This chart came of two requests to an agent which knew only the skill:</p>
        <blockquote v-for="r in requests" :key="r" class="agent-request">{{ r }}</blockquote>
        <div class="agent-chart"><GenVis :def="def" :def-file="defFile" download svg csv/></div>
        <details class="agent-def">
            <summary>The definition the agent wrote</summary>
            <pre><code>{{ text }}</code></pre>
        </details>
        <p>
            To change it, ask again, or edit it yourself:
            <a :href="`playground.html?def=${defFile}`">open it in the playground</a>.
        </p>
    </section>
</template>

<script>
import { GenVis } from '@preschen/gen-vis/vue';
import { file, install, requests, skillUrl } from '../agent.js';
import text from '../../data/eu/rd-austria.json?raw';

export default {
    components: { GenVis },
    data: () => ({
        install,
        requests,
        skillUrl,
        // as the agent wrote it, with the whole url of its data
        text: text.trim().replace('"rd.csv"', '"https://raw.githubusercontent.com/petres/gen-vis/main/data/eu/rd.csv"'),
        def: JSON.parse(text),
        // its data is relative to it
        defFile: `gallery-data/${file}`,
        repo: 'https://github.com/petres/gen-vis',
        branch: __BRANCH__,
        copied: false,
    }),
    methods: {
        async copy() {
            await navigator.clipboard.writeText(install);
            this.copied = true;
            setTimeout(() => this.copied = false, 1500);
        },
    },
};
</script>
