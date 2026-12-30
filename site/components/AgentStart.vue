<template>
    <section id="agent" class="agent" aria-labelledby="agent-name">
        <h2 id="agent-name">Give your agent the skill</h2>
        <p>For Claude Code, install the plugin in a terminal:</p>
        <div class="agent-install">
            <pre><code>{{ install }}</code></pre>
            <button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
        </div>
        <p>
            To get a newer version later, run <code>{{ update }}</code>, or turn on auto-update for gen-vis in
            <code>/plugin</code> under Marketplaces.
        </p>
        <p>
            For other agents, or without a plugin, use the file <a :href="skillUrl">SKILL.md</a>. It is a single Markdown
            file with the steps, the rules and some examples. So far it has only been tested with Claude.
        </p>
        <p>
            <strong>Where the data goes.</strong> With this skill, the agent draws charts on a public
            <a :href="`${repo}/tree/${branch}/server`">image server</a>. This is a test service with limits, and only
            for data that may be public. For all other data, the agent draws the chart on your computer with
            <code>npx @preschen/gen-vis</code>, which needs Node 22 and Chromium, Chrome or Edge.
        </p>

        <h2>Then ask for a chart</h2>
        <p>An agent that knew only the skill made this chart from one request:</p>
        <blockquote class="agent-request">{{ request }}</blockquote>
        <div class="agent-chart"><GenVis :def="def" :def-file="defFile" download svg csv/></div>
        <details class="agent-def">
            <summary>The definition the agent wrote</summary>
            <pre><code>{{ text }}</code></pre>
        </details>
        <p>
            To change the chart, ask the agent again or edit it yourself
            <a :href="`playground.html?def=${defFile}`">in the playground</a>.
        </p>
    </section>
</template>

<script>
import { GenVis } from '@preschen/gen-vis/vue';
import { file, install, request, skillUrl, update } from '../agent.js';
import text from '../../data/basics/wind-solar-coal.json?raw';

export default {
    components: { GenVis },
    data: () => ({
        install,
        request,
        skillUrl,
        update,
        // as the agent wrote it, with the whole url of its data
        text: text.trim().replace('"electricity.csv"', '"https://raw.githubusercontent.com/petres/gen-vis/main/data/basics/electricity.csv"'),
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
