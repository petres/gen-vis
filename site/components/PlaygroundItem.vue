<template>
    <div>
        <div class="example-body">
            <div class="stage">
                <GenVis v-if="def" :def="drawn" :def-file="base" table download csv svg/>
                <p v-else class="data-info">The chart is drawn as soon as the definition is valid JSON.</p>
            </div>

            <div class="panel">
                <div class="panel-bar">
                    <div class="tabs" role="tablist" aria-label="Definition">
                        <button v-for="t in tabs" :key="t.id" :id="`tab-${t.id}`" role="tab" type="button"
                            :aria-selected="tab == t.id" :aria-controls="`panel-${t.id}`" @click="tab = t.id">{{ t.name }}</button>
                    </div>
                    <div class="actions">
                        <button type="button" @click="copy">{{ copied ? 'Copied' : 'Copy' }}</button>
                        <button type="button" :disabled="defText == original" @click="defText = original">Reset</button>
                        <button v-if="own" type="button" @click="$emit('remove')">Delete</button>
                    </div>
                </div>
                <div class="editor-wrap">
                    <div v-show="tab == 'def'" id="panel-def" role="tabpanel" aria-labelledby="tab-def" class="tab-panel">
                        <CodeEditor v-model="defText" lang="json" label="Definition"/>
                    </div>
                    <div v-if="tab == 'merged'" id="panel-merged" role="tabpanel" aria-labelledby="tab-merged" class="tab-panel">
                        <CodeEditor :model-value="mergedText" lang="json" label="Merged with its parents" readonly/>
                    </div>
                </div>
                <div class="status" :class="parseError ? 'error' : warnings.length ? 'warning' : 'ok'" role="status">
                    <span class="status-dot"/>
                    <span>{{ parseError ?? (warnings.length ? `Drawn, with ${warnings.length} warning${warnings.length > 1 ? 's' : ''}` : 'No errors') }}</span>
                </div>
                <ul v-if="warnings.length && !parseError" class="warnings">
                    <li v-for="w in warnings" :key="w">{{ w }}</li>
                </ul>
            </div>
        </div>
        <DataViewer :sources="sources" :show="show" @use="n => $emit('use', n)" @rename="(n, to) => $emit('rename', n, to)" @remove="n => $emit('delete-file', n)"/>
    </div>
</template>

<script>
import { markRaw } from 'vue';
import { GenVis } from '@preschen/gen-vis/vue';
import { resolveParents } from '@preschen/gen-vis/check';
import CodeEditor from './CodeEditor.vue';
import DataViewer from './DataViewer.vue';
import { json, parseDef } from '../editor/live.js';
import { dataRefs, withFiles } from '../playground/files.js';
import { checkDefinition } from '../playground/table.js';

// the chart of the playground, its editor and its data: the definition
// `text` whose relative urls are the ones of `base`, a name of one of the
// `files` is this file; `original` is the text before the changes, `show` the
// name of the file the viewer shows
export default {
    components: { GenVis, CodeEditor, DataViewer },
    props: { text: { type: String, required: true }, original: { type: String, required: true }, base: { type: String, required: true }, files: { type: /** @type {import('vue').PropType<any[]>} */ (Array), required: true }, own: Boolean, show: { type: String, default: null } },
    emits: ['edit', 'remove', 'use', 'rename', 'delete-file'],
    data() {
        const { def, error } = parseDef(this.text);
        return { defText: this.text, def: def && markRaw(def), parseError: error ?? null, merged: /** @type {any} */ (null), warnings: /** @type {string[]} */ ([]), tab: 'def', copied: false,
            timer: /** @type {any} */ (null) };
    },
    computed: {
        tabs() { return [{ id: 'def', name: 'Definition' }, ...(this.def?.parent !== undefined ? [{ id: 'merged', name: 'With its parents' }] : [])] },
        mergedText() { return this.merged ? json(this.merged) : 'loading the parents ...' },
        drawn() { return markRaw(withFiles(this.def, this.files)) },
        // the data of the chart, then the other own files
        sources() {
            const { merged, files } = this;
            const file = name => files.find(f => f.name == name);
            const ofFile = f => ({ key: f.name, name: f.name, own: true, source: { url: f.url, format: f.hint ?? f.type } });
            const used = merged ? dataRefs(merged).filter(o => !/^[=@]|[{\n]/.test(o.data)).map(({ data, dataFormat }) => {
                const own = file(data);
                // (a deleted one, or a name which is misspelt: a chart of its own page has no other files)
                if (!own && this.base == new URL('.', document.baseURI).href && !/[/:]/.test(data))
                    return { key: data, name: data, own: false, missing: true, source: null };
                const { url, format } = own ? ofFile(own).source : { url: new URL(data, this.base).href, format: undefined };
                const type = own?.type ?? undefined;
                const given = dataFormat && typeof dataFormat == 'object' ? { ...(type ? { type } : {}), ...dataFormat } : dataFormat ?? format;
                return { key: data, name: decodeURI(data.split(/[?#]/)[0].split('/').pop()) || data, own: !!own, source: { url, ...(given ? { format: given } : {}) } };
            }) : [];
            const rows = Array.isArray(merged?.data) ? [{ key: ' rows', name: 'Rows of the definition', own: false, source: { rows: merged.data } }] : [];
            const all = /** @type {any[]} */ ([...rows, ...used, ...files.map(ofFile)]);
            return all.filter((s, i) => all.findIndex(o => o.key == s.key) == i);
        },
    },
    watch: {
        defText(text) {
            clearTimeout(this.timer);
            if (text != this.text)
                this.timer = setTimeout(() => this.apply(text), 300);
        },
        // changed outside, e.g. by the new name of a file
        text(text) {
            if (text == this.defText)
                return;
            this.defText = text;
            this.parse(text);
        },
        files() { this.check() },
    },
    created() { this.check() },
    beforeUnmount() {
        // (what was typed just before another chart is opened)
        clearTimeout(this.timer);
        if (this.defText != this.text)
            this.$emit('edit', this.defText);
    },
    methods: {
        apply(text) {
            this.$emit('edit', text);
            this.parse(text);
        },
        parse(text) {
            const { def, error } = parseDef(text);
            this.parseError = error ?? null;
            if (error)
                return;
            this.def = markRaw(def);
            this.check();
        },
        async check() {
            const { def } = this;
            if (!def)
                return;
            let warnings;
            try {
                const merged = markRaw(await resolveParents(JSON.parse(JSON.stringify(def)), this.base));
                if (this.def !== def)
                    return;
                this.merged = merged;
                const { source } = this.sources.find(s => s.key == merged.data || s.key == ' rows') ?? {};
                warnings = [...this.sources.filter(s => s.missing).map(s => `data: '${s.name}' is none of your files`), ...await checkDefinition(merged, source)];
            } catch (error) {
                warnings = [error.message];
            }
            if (this.def === def)
                this.warnings = warnings;
        },
        async copy() {
            await navigator.clipboard.writeText(this.defText);
            this.copied = true;
            setTimeout(() => this.copied = false, 1500);
        },
    },
};
</script>
