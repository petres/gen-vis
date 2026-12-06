// a consumer of the package as docs/usage.md, docs/export.md and
// docs/extensions.md show it, compiled against types/ (`npm run typecheck`,
// tests/review2-types.test.js), by the names of the package (the exports of
// package.json); the definitions of data/ are typed by scripts/typecheck.js
import { createApp, defineComponent, h, ref } from 'vue';
import * as Vue from 'vue';
import {
    createGenVis, mountGenVisElement, mountGenVisByClass, unmountGenVisElement,
    registerMarkType, registerCoord, registerScheme, registerDefaults, perRow, perGroup,
} from '@preschen/gen-vis';
import type {
    Definition, Mark, Dim, Control, State, HoverEvent, GenVisInstance, GenVisOptions, GenVisDefaults,
    GenVisExport, GenVisExportOptions, GenVisExportResult, MarkType, ExportSvgOptions,
} from '@preschen/gen-vis';
import GenVisPlugin, { GenVis, createVueComponent, vuePlugin } from '@preschen/gen-vis/vue';
import type { GenVisComponentInstance } from '@preschen/gen-vis/vue';
import { resolveParents, validateDef, resolve, variants, parseData, dataFormat, loadTransforms } from '@preschen/gen-vis/check';
import * as esm from '@preschen/gen-vis/esm';

// the definitions of the docs
const line: Mark = { type: 'line', by: 'land' };
const def: Definition = { data: 'data.csv', dims: { x: 'Jahr', y: 'Einwohner', land: 'Bundesland' }, marks: line };
const year: Dim = { column: 'Jahr', type: 'date', format: '%Y' };
const control: Control = { type: 'radio', global: 'scale', values: ['linear', 'log'] };
const withParts: Definition = {
    $schema: 'https://unpkg.com/@preschen/gen-vis@5/schema.json',
    globals: { scale: 'linear' },
    controls: [control],
    dims: { x: year, y: { column: 'value', scale: { type: '=@scale' }, zero: true } },
    marks: [{ type: 'bar', x: 'x', y: 'y' }, { type: 'point', r: 3 }],
    hover: false,
    margins: { left: 60 },
};
// @ts-expect-error a mark type is a string
const wrongMark: Mark = { type: 1 };
// @ts-expect-error unknown keys of the definition
const wrongDef: Definition = { dimz: {} };

// JavaScript, see docs/usage.md
const element = document.getElementById('chart')!;
const chart: GenVisInstance = createGenVis(element, {
    defFile: '/data/bev/def.json',
    download: true,
    'onUpdate:state': (state: State) => localStorage.chart = JSON.stringify(state),
});
chart.on('select', e => console.log(e.key, e.rows.length, e.nearest?.land));
chart.on('hover', e => e?.title);
chart.off('hover');
chart.update({ globals: { lang: 'en' } }).update({ def: withParts, data: [{ Jahr: 2020, Einwohner: 1 }] });
const shown: State | null = chart.state;
const el: HTMLElement = chart.el;
chart.setHighlight({ country: 'AT' });
chart.setHighlight(null);
chart.showTable();
chart.showTable(false);
const png: Promise<Blob> = chart.image();
const svgOptions: ExportSvgOptions = { parts: ['plot', 'legend'], unit: 'cm', background: null };
const svg: Promise<string> = chart.exportSvg(svgOptions);
void chart.exportPng('bev');
void chart.exportCsv();
void chart.copyPng();
chart.destroy();

// with `root` and the slots of the core
const options: GenVisOptions = {
    def: JSON.stringify(def), data: new Uint8Array(4), lazy: '800px', imageWidth: 'screen', nonce: 'abc',
    highlight: { country: 'AT' }, csv: 'data', svg: true, table: true, copy: true, check: true,
    onHover: (e: HoverEvent | null) => e?.rows,
    slots: {
        hover: ({ title, nearest, entries }) => `${title}: ${nearest?.y} ${entries[0]?.nearest}`,
        header: ({ title }) => title ?? null,
        footer: ({ footer }) => [footer ?? '', document.createElement('hr')],
        buttons: ({ save, table, tableShown, canCopy }) => Object.assign(document.createElement('button'),
            { textContent: tableShown && canCopy ? 'PNG' : 'Table', onclick: () => { void save(); table(); } }),
    },
};
createGenVis(element, options, { root: true });

// linked charts
const ranking = createGenVis(element, { defFile: '/data/ranking.json' });
createGenVis(element, { defFile: '/data/map.json', onHover: e => ranking.setHighlight(e && { country: e.key }) });

// the browser module's functions, also of the package
const mounted: GenVisInstance = mountGenVisElement(element, { onSelect: e => location.href = `/region/${e.key}` });
const all: GenVisInstance[] = mountGenVisByClass('genVis');
const removed: boolean = unmountGenVisElement(element);
const esmMounted: GenVisInstance[] = esm.mountGenVisByClass('genVis');
esm.vuePlugin(Vue);

// defaults and schemes, see docs/definition.md "Defaults" and docs/extensions.md
const defaults: GenVisDefaults = { axis: { padding: 2, tickMarks: { size: 4, inset: 0 } }, margins: { left: 60 }, marks: { line: { 'stroke-width': 1.33 } } };
registerDefaults(defaults);
registerDefaults(null);
const restore: () => void = registerScheme('house', ['#005CA9', '#E6A000']);
registerScheme('sizes', [null, null, ['#9EC5E8', '#005CA9']]);
restore();

// a mark type of its own, see docs/extensions.md
const spike: MarkType = {
    marks: (groups, mark, ctx) => perRow(groups, 'line', ({ x, y }) => ({ x1: x, x2: x, y1: ctx.innerHeight, y2: y })),
    defaults: { stroke: 'black' },
};
registerMarkType('spike', spike);
registerMarkType('my:spike', {
    update: true,
    defaults: { x: '@x:scaled', fill: { or: ['@color', 'currentColor'] } },
    marks: (groups, mark, ctx) => perRow(groups, 'rect', v => ({
        ...v, x: v.x - 1, width: 2, height: ctx.innerHeight,
    })),
});
registerMarkType('my:label', {
    marks: (groups, mark, ctx) => ({
        element: 'text',
        groups: groups.map(g => ({ categories: g.categories, items: g.rows.map(r => ({ ...g.at(r), text: ctx.store.text(mark.text) })) })),
        key: item => item.text,
        fit: true,
    }),
    defaults: props => ({ ...props, 'font-size': 11 }),
});
registerMarkType('band', { marks: groups => perGroup(groups, g => `M${g.rows.length},0`) });
registerCoord('my', {});

// the Vue component, see docs/usage.md "Vue component"
const app = createApp({});
app.use(GenVisPlugin);
app.use(vuePlugin(Vue));
app.component('GenVis', vuePlugin(Vue).component);
const Other = createVueComponent(Vue);
const Page = defineComponent({
    setup() {
        const chartRef = ref<GenVisComponentInstance | null>(null);
        const state = ref<State | null>(null);
        const other = ref<InstanceType<typeof GenVis> | null>(null);
        void other.value?.exportSvg({ unit: 'mm' }).then(svg => svg.length);
        other.value?.setHighlight({ land: 'Wien' });
        const def0: Definition | string | null | undefined = other.value?.$props.def;
        return () => [
            h(GenVis, {
                ref: chartRef, defFile: '/data/bev/def.json', state: state.value, lazy: true,
                'onUpdate:state': (s: State) => state.value = s,
                onSelect: (e: HoverEvent) => console.log(e.key),
            }, {
                hover: ({ title, nearest }: HoverEvent) => `${title} ${nearest?.land}`,
                buttons: ({ save }: { save: () => Promise<void> }) => h('button', { onClick: save }, 'PNG'),
            }),
            h(Other, { def }),
            h('button', { onClick: () => chartRef.value?.exportPng('bev') }, 'PNG'),
        ];
    },
});
app.component('Page', Page);

// the export page, see docs/export.md
declare global {
    interface Window { genVisExport: GenVisExport }
}
const exportOptions: GenVisExportOptions = {
    defUrl: '/data/bev/def.json', width: '16cm', padding: 15, unit: 'cm', css: ['theme.css', '.vis { color: red; }'],
    classes: 'dark', fontSize: '8pt', background: null, parts: ['title', 'plot'], timeout: 10000,
    data: { base64: 'AAAA' },
    schemes: merged => ({ house: [merged.marks].flat().some(m => typeof m == 'object' && m != null && 'type' in m && m.type == 'bar') ? ['#005CA9'] : ['#E6A000'] }),
    defaults: async () => null,
};
const exportBytes: GenVisExportOptions = { def, data: new Uint8Array(8) };
const result: Promise<GenVisExportResult> = window.genVisExport(exportOptions);
const merged: Promise<Definition> = window.genVisExport.resolve({ def });
const protocol: 1 = window.genVisExport.version;

// the check outside the browser, see docs/extensions.md
const url = 'file:///data/ecad/polar-tg.json';
const checked: Promise<string[]> = resolveParents(def, url, u => u).then(d => validateDef(d, [{ x: 1 }]));
const resolved: Definition = resolve(def, { year: 2024 });
const each: Definition[] = variants(withParts);
const rows: Promise<Record<string, unknown>[]> = parseData('a,b\n1,2', 'csv', ['a']);
const format: 'csv' | 'tsv' | 'json' | 'parquet' | undefined = dataFormat('x.parquet');
void loadTransforms();

export { exportBytes, wrongMark, wrongDef, shown, el, png, svg, mounted, all, removed, esmMounted, result, merged, protocol, checked, resolved, each, rows, format };
