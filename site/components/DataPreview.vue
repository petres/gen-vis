<template>
    <div class="data">
        <p v-if="error" class="data-error">{{ error }}</p>
        <template v-else-if="table">
            <p class="data-info">
                <a :href="url" download>{{ file }}</a> · {{ table.rows.toLocaleString('en') }} rows, the first {{ table.head.length }}
            </p>
            <table>
                <thead><tr><th v-for="c in table.columns" :key="c">{{ c }}</th></tr></thead>
                <tbody>
                    <tr v-for="(r, i) in table.head" :key="i"><td v-for="c in table.columns" :key="c">{{ shown(r[c]) }}</td></tr>
                </tbody>
            </table>
        </template>
        <p v-else class="data-info">Loading…</p>
    </div>
</template>

<script>
// the first rows of the data of the definition, read as gen-vis reads them
// (CSV, TSV, JSON or parquet by the extension of the file); the reader is
// the one of the check, loaded with the first preview
const reader = () => import('@preschen/gen-vis/check');

// a value of a cell: dates as ISO texts (without the time at midnight UTC)
const shown = v => v == null ? ''
    : v instanceof Date ? v.toISOString().replace(/T00:00:00\.000Z$/, '').replace(/\.000Z$/, 'Z')
        : typeof v == 'object' ? JSON.stringify(v) : String(v);

export default {
    props: { url: String },
    data: () => ({ table: null, error: null }),
    computed: {
        file() { return this.url?.split('/').pop() },
    },
    watch: {
        url: { handler: 'load', immediate: true },
    },
    methods: {
        shown,
        async load() {
            this.table = null;
            this.error = null;
            if (!this.url)
                return this.error = 'The definition has no url of the data.';
            try {
                const { parseData, dataFormat } = await reader();
                const format = dataFormat(this.url) ?? 'csv';
                const response = await fetch(this.url);
                if (!response.ok)
                    throw new Error(`${response.status} ${response.statusText}`);
                const rows = await parseData(format == 'parquet' ? await response.arrayBuffer() : await response.text(), format);
                // (the columns of a CSV in their order, of others the keys of the first rows)
                const columns = /** @type {{ columns?: string[] }} */ (rows).columns ?? [...new Set(rows.slice(0, 100).flatMap(r => Object.keys(r)))];
                this.table = { columns, rows: rows.length, head: rows.slice(0, 40) };
            } catch (error) {
                this.error = `Could not load ${this.url}: ${error.message}`;
            }
        },
    },
};
</script>
