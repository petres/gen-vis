<template>
    <section class="viewer" aria-labelledby="viewer-name">
        <h2 id="viewer-name">Data</h2>
        <div class="panel">
            <div class="panel-bar">
                <div class="tabs" role="tablist" aria-label="Files">
                    <button v-for="(s, i) in sources" :id="`file-${i}`" :key="s.key" role="tab" type="button" :aria-selected="s == current" aria-controls="viewer-table" @click="picked = s.key">{{ s.name }}</button>
                </div>
            </div>
            <div class="viewer-info">
                <p v-if="error" class="data-error">{{ error }}</p>
                <p v-else-if="table">
                    {{ count(table.rows, 'row') }}, {{ count(table.columns.length, 'column') }}<template v-if="table.head.length < table.rows">, the first {{ table.head.length }} rows are shown</template>
                </p>
                <p v-else-if="current">Loading…</p>
                <p v-else>The definition names no data.</p>
                <form v-if="current?.own && renaming !== null" @submit.prevent="rename">
                    <input ref="name" v-model="renaming" type="text" spellcheck="false" aria-label="New name">
                    <button type="submit">Save</button>
                    <button type="button" @click="renaming = null">Cancel</button>
                </form>
                <div v-else-if="current?.own" class="actions">
                    <button type="button" @click="$emit('use', current.key)">Make a chart</button>
                    <button type="button" @click="startRename">Rename</button>
                    <button type="button" @click="$emit('remove', current.key)">Delete</button>
                </div>
            </div>
            <div v-if="table" id="viewer-table" class="viewer-table" role="tabpanel" :aria-labelledby="`file-${sources.indexOf(current)}`" tabindex="0">
                <table>
                    <thead>
                        <tr><th v-for="c in table.columns" :key="c.name" scope="col" :class="{ number: c.type == 'number' }">{{ c.name }}<small>{{ c.type }}<template v-if="c.missing">, {{ c.missing.toLocaleString('en') }} missing</template></small></th></tr>
                    </thead>
                    <tbody>
                        <tr v-for="(r, i) in table.head" :key="i"><td v-for="(v, j) in r" :key="j" :class="{ number: table.columns[j].type == 'number' }">{{ v }}</td></tr>
                    </tbody>
                </table>
            </div>
        </div>
    </section>
</template>

<script>
import { markRaw } from 'vue';
import { readTable } from '../playground/table.js';

// the data of the chart and the own files (`sources`, `{ key, name, own,
// source }`) as tables: their columns with the type and the missing values
// of all rows, and the first rows; `show` is the key of the one to show
export default {
    props: { sources: { type: /** @type {import('vue').PropType<any[]>} */ (Array), required: true }, show: { type: String, default: null } },
    emits: ['use', 'rename', 'remove'],
    data() { return { picked: this.show, table: /** @type {any} */ (null), error: /** @type {string | null} */ (null), renaming: /** @type {string | null} */ (null) } },
    computed: {
        current() { return this.sources.find(s => s.key == this.picked) ?? this.sources[0] ?? null },
        // (the same source after a change of the definition is not read again)
        wanted() { return JSON.stringify([this.current?.source ?? null, this.current?.missing && this.current.key]) },
    },
    watch: {
        show(key) { this.picked = key },
        wanted: { handler: 'load', immediate: true },
        current(now, before) {
            if (now?.key != before?.key)
                this.renaming = null;
        },
    },
    methods: {
        count: (n, what) => `${n.toLocaleString('en')} ${what}${n == 1 ? '' : 's'}`,
        async load(wanted) {
            this.table = null;
            this.error = null;
            const { current } = this;
            if (current?.missing)
                this.error = `${current.name} is none of your files.`;
            if (!current?.source)
                return;
            try {
                const table = await readTable(current.source);
                if (this.wanted == wanted)
                    this.table = markRaw(table);
            } catch (error) {
                if (this.wanted == wanted)
                    this.error = `${current.name} could not be read: ${error.message}`;
            }
        },
        startRename() {
            this.renaming = this.current.name.replace(/\.\w+$/, '');
            this.$nextTick(() => /** @type {HTMLInputElement} */ (this.$refs.name).select());
        },
        rename() {
            if (this.renaming?.trim())
                this.$emit('rename', this.current.key, this.renaming);
            this.renaming = null;
        },
    },
};
</script>
