<template>
    <div v-if="embed" class="embed">
        <GenVis :def="def" :def-file="url" download csv svg/>
    </div>
    <div v-else>
        <div class="example-body">
            <div class="stage">
                <GenVis :def="def" :def-file="url" table download csv svg/>
            </div>

            <div class="panel">
                <div class="panel-bar">
                    <div class="tabs" role="tablist" aria-label="Source">
                        <button v-for="t in tabs" :key="t.id" :id="`tab-${t.id}`" role="tab" type="button"
                            :aria-selected="tab == t.id" :aria-controls="`panel-${t.id}`" @click="tab = t.id">{{ t.name }}</button>
                    </div>
                    <div class="actions">
                        <button type="button" :disabled="!defChanged" @click="defText = text">Reset</button>
                    </div>
                </div>
                <div class="editor-wrap">
                    <div v-show="tab == 'def'" id="panel-def" role="tabpanel" aria-labelledby="tab-def" class="tab-panel">
                        <CodeEditor v-model="defText" lang="json" label="Definition"/>
                    </div>
                    <div v-if="tab == 'merged'" id="panel-merged" role="tabpanel" aria-labelledby="tab-merged" class="tab-panel">
                        <CodeEditor :model-value="mergedText" lang="json" label="Merged with its parents" readonly/>
                    </div>
                    <div v-if="tab == 'data' && dataUrl" id="panel-data" role="tabpanel" aria-labelledby="tab-data" class="tab-panel data-preview">
                        <DataPreview :url="dataUrl"/>
                    </div>
                </div>
                <div class="status" :class="parseError ? 'error' : warnings.length ? 'warning' : 'ok'" role="status">
                    <span class="status-dot"/>
                    <span>{{ parseError ?? (warnings.length ? `Drawn, with ${warnings.length} warning${warnings.length > 1 ? 's' : ''}` : 'Edit the definition, the chart follows') }}</span>
                </div>
                <ul v-if="warnings.length" class="warnings">
                    <li v-for="w in warnings" :key="w">{{ w }}</li>
                </ul>
            </div>
        </div>

        <section class="share" aria-labelledby="share-name">
            <h2 id="share-name">Use it elsewhere</h2>
            <p>
                <label>Image <select v-model="format"><option v-for="f in ['svg', 'png', 'pdf']" :key="f" :value="f">{{ f.toUpperCase() }}</option></select></label>
                <label><select v-model="imageTheme" aria-label="Theme of the image"><option value="light">light</option><option value="dark">dark</option></select></label>
            </p>
            <div v-for="l in links" :key="l.id" class="share-link">
                <label :for="`share-${l.id}`">{{ l.name }}</label>
                <input :id="`share-${l.id}`" :value="l.text" readonly @focus="select">
                <button type="button" @click="copy(l)">{{ copied == l.id ? 'Copied' : 'Copy' }}</button>
            </div>
            <p v-if="tooLong" class="share-note">
                The definition is in the link, which is long: many places cut a link of more than 8,000 characters. Put the definition
                (and its data) into a file on the web, e.g. in a repository, and open it here by its address.
            </p>
            <p v-else-if="defChanged || !file" class="share-note">The definition itself is in the links, a change of it needs new ones.</p>
            <p v-else class="share-note">The links name the file: a change of it shows by itself, in the images after some minutes.</p>
        </section>
    </div>
</template>

<script>
import { GenVis } from '@preschen/gen-vis/vue';
import CodeEditor from './CodeEditor.vue';
import DataPreview from './DataPreview.vue';
import { mergedDefinition } from '../editor/live.js';
import { linksOf, longest, pack } from '../editor/share.js';
import { theme } from '../theme.js';

// the chart of the playground: the definition `text` of the url `url` (its
// urls are relative to it), `file`: the url is the one of the definition,
// otherwise it is only the base of its urls
export default {
    components: { GenVis, CodeEditor, DataPreview },
    mixins: [mergedDefinition],
    props: { text: String, url: String, file: Boolean, embed: Boolean },
    data: () => ({ tab: 'def', copied: null, format: 'svg', imageTheme: theme.dark ? 'dark' : 'light', packed: null }),
    computed: {
        tabs() {
            return [{ id: 'def', name: 'Definition' }, ...(this.hasParents ? [{ id: 'merged', name: 'With its parents' }] : []), ...(this.dataUrl ? [{ id: 'data', name: 'Data' }] : [])];
        },
        links() {
            const title = this.merged?.title ?? this.def.title;
            const own = this.file && !this.defChanged;
            return own || this.packed ? linksOf({
                ...(own ? { def: this.url } : { packed: this.packed, base: this.url }),
                format: this.format, theme: this.imageTheme, page: location.origin + location.pathname,
                ...(typeof title == 'string' && !/^[=@]/.test(title) ? { name: title } : {}),
            }) : [];
        },
        tooLong() { return this.links.some(l => l.id == 'image' && l.text.length > longest) },
    },
    watch: {
        def: {
            immediate: true,
            async handler(def) {
                const packed = await pack(JSON.stringify(def));
                if (this.def === def)
                    this.packed = packed;
            },
        },
    },
    methods: {
        originalDef() { return this.text },
        /** @param {FocusEvent} event */
        select(event) { /** @type {HTMLInputElement} */ (event.target).select() },
        async copy({ id, text }) {
            await navigator.clipboard.writeText(text);
            this.copied = id;
            setTimeout(() => this.copied = null, 1500);
        },
    },
};
</script>
