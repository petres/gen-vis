// @vitest-environment jsdom
// the Vue adapter (src/vue.js): the props, v-model:state, the events, the
// slots (also of data of the page which changes), the methods, the plugin,
// the component of another Vue and the unmount, e.g. as the pages of an
// application use it
import { describe, test, expect, vi } from 'vitest';
import * as Vue from 'vue';
import { createApp, h, nextTick as vueTick, ref, reactive } from 'vue';
import plugin, { GenVis, createVueComponent, vuePlugin } from '@/vue.js';
import { errors, useDom, rendered, mount, pointer, nextTick, stubIntersectionObserver, mountVis } from './dom.js';
import { pointDef } from './helpers/fixtures.js';
import { mountApp } from './helpers/vue.js';

vi.mock('@/utils/raster.js', () => import('./helpers/raster.js'));

useDom({ strict: true });

// the points of the fixtures of a control of the column of y, a title and a source
const lineDef = (options = {}) => {
    const def = pointDef({ title: 'Titel', source: 'Quelle', globals: { column: 'value' },
        controls: [{ id: 'column', name: 'Wert', global: 'column', type: 'radio', values: [
            { id: 'value', name: 'Value', value: 'value' },
            { id: 'other', name: 'Other', value: 'other' },
        ] }] });
    def.dims.y.column = '{column}';
    def.dims.c.legend = {};
    return { ...def, ...options };
};

const lineData = `year,value,other,land
2020,1,10,Wien
2021,2,20,Wien
2020,2,20,Tirol
2021,2,20,Tirol`;

const html = el => el.innerHTML.replace(/<!--[\s\S]*?-->/g, '').replace(/ gen-vis-(gradient|control|facet)-\d+/g, ' gen-vis-$1-N').replace(/"gen-vis-(gradient|control|facet)-\d+/g, '"gen-vis-$1-N');

describe('the component', () => {
    test('draws the same elements as the core, in the element of the component with the classes of the page', async () => {
        const { el } = await mountApp(() => h(GenVis, { class: 'card', def: lineDef(), data: lineData, csv: true }));
        const core = await mount({ def: lineDef(), data: lineData, csv: true });
        const outer = el.firstElementChild;
        expect(outer.className).toBe('vis-outer card');
        const same = h => h.replace(/gen-vis-\w+-\d+/g, 'ID').replace(/data-vis="\d+"/g, 'data-vis="N"');
        expect(same(html(outer))).toBe(same(html(core.firstElementChild)));
    });

    test('the props: a new definition is loaded, a new state and globals are applied, the buttons follow', async () => {
        const def = ref(lineDef());
        const state = ref(null);
        const download = ref(false);
        const { el } = await mountApp(() => h(GenVis, { def: def.value, data: lineData, state: state.value, download: download.value }));
        expect(el.querySelector('.vis-buttons')).toBeNull();
        download.value = 'chart';
        await vueTick();
        await nextTick();
        expect(el.querySelector('.vis-download')).not.toBeNull();

        state.value = { globals: { column: 'other' }, visible: { c: { Tirol: false } } };
        await vueTick();
        await nextTick();
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.visible)).toEqual(['true', 'false']);
        expect(el.querySelectorAll('.vis-control input')[1].checked).toBe(true);

        def.value = lineDef({ title: 'Neu' });
        await vi.waitFor(() => expect(el.querySelector('.vis-title').textContent).toBe('Neu'));
    });

    // review of 5.0: a definition written in the template (a new object of every render) loaded it again
    test('a definition of the same content as a new object of a render of the page is not loaded again', async () => {
        const download = ref(false);
        const title = ref('Titel');
        let loads = 0;
        const { el } = await mountApp(() => h(GenVis, { def: lineDef({ title: title.value }), data: lineData, download: download.value, onRendered: () => loads++ }));
        await vi.waitFor(() => expect(loads).toBe(1));
        el.querySelectorAll('.vis-control input')[1].click();
        download.value = 'chart';
        await vueTick();
        await nextTick();
        await vi.waitFor(() => expect(el.querySelector('.vis-download')).not.toBeNull());
        // (a load of the same definition would also be counted before the one of another content below, which expects 2)
        expect(loads).toBe(1);
        expect(el.querySelectorAll('.vis-control input')[1].checked).toBe(true);
        // another content is
        title.value = 'Neu';
        await vi.waitFor(() => expect(el.querySelector('.vis-title').textContent).toBe('Neu'));
        expect(loads).toBe(2);
    });

    test('the defaults of the parts, e.g. of the tick marks, also changed ones', async () => {
        const defaults = ref({ axis: { padding: 1, tickMarks: { size: 4 } } });
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data: lineData, defaults: defaults.value }));
        const label = () => el.querySelector('.vis-axis-bottom .tick text').getAttribute('y');
        expect(el.querySelector('.vis-axis-bottom .tick line').getAttribute('y2')).toBe('4');
        // the marks inside (their inset of 4), the padding of 1
        expect(label()).toBe('1');
        defaults.value = { axis: { tickMarks: { size: 2 } } };
        await vi.waitFor(() => expect(label()).toBe('3'));
        await vi.waitFor(() => expect(el.querySelector('.vis-axis-bottom .tick line').getAttribute('y2')).toBe('2'));
    });

    test('v-model:state reports the changes of the user and takes the ones of the page', async () => {
        const state = ref(null);
        const updates = [];
        // the same definition, a new one is loaded again
        const def = lineDef();
        const { el } = await mountApp(() => h(GenVis, { def, data: lineData, state: state.value, 'onUpdate:state': s => {
            updates.push(s);
            state.value = s;
        } }));
        el.querySelectorAll('.vis-control .vis-radio input')[1].click();
        await vueTick();
        el.querySelector('.vis-legend-entry[data-key="Tirol"]').click();
        await vueTick();
        await nextTick();
        expect(updates).toEqual([
            { globals: { column: 'other' } },
            { globals: { column: 'other' }, visible: { c: { Tirol: false } } },
        ]);
        // the page resets it, not reported as a change
        state.value = null;
        await vueTick();
        await nextTick();
        expect([...el.querySelectorAll('.vis-legend-entry')].map(e => e.dataset.visible)).toEqual(['true', 'true']);
        expect(updates).toHaveLength(2);
        // a change of the state of the page in place, e.g. of a reactive object
        const kept = reactive({ visible: { c: { Wien: true } } });
        state.value = kept;
        await vueTick();
        kept.visible.c.Wien = false;
        await vueTick();
        await nextTick();
        expect(el.querySelector('.vis-legend-entry[data-key="Wien"]').dataset.visible).toBe('false');
    });

    test('the events: rendered, hover, select and error', async () => {
        const events = [];
        const on = name => e => events.push([name, e && (e.key ?? e)]);
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data: lineData, onRendered: on('rendered'), onHover: on('hover'), onSelect: on('select') }));
        const area = el.querySelector('rect.vis-events');
        area.dispatchEvent(pointer('pointermove', { clientX: 549, clientY: 0 }));
        area.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: 549, clientY: 0 }));
        area.dispatchEvent(pointer('pointerleave'));
        expect(events).toEqual([['rendered', undefined], ['hover', 2021], ['select', 2021], ['hover', null]]);

        const failed = [];
        const { el: broken } = await mountApp(() => h(GenVis, { defFile: '/data/missing.json', onError: e => failed.push(e) }));
        expect(broken.querySelector('.vis-error')).not.toBeNull();
        expect(failed).toHaveLength(1);
        errors.length = 0;
    });

    test('the slots: header, footer, hover and buttons, with the data of the page', async () => {
        const active = ref(false);
        const save = vi.fn();
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data: lineData }, {
            header: ({ title }) => h('h2', title.toUpperCase()),
            footer: ({ footer }) => h('small', `${footer}!`),
            hover: ({ title, rows }) => h('div', { class: 'own' }, `${title}: ${rows.map(r => r.c).join(', ')}`),
            buttons: ({ save: s, canCopy }) => [
                h('button', { class: ['fav', { active: active.value }], onClick: () => active.value = !active.value }),
                h('button', { class: 'own-save', 'data-copy': String(canCopy), onClick: () => { save(); s; } }),
            ],
        }));
        expect(el.querySelector('.vis-header h2').textContent).toBe('TITEL');
        expect(el.querySelector('.vis-footer-content small').textContent).toBe('Quelle!');
        expect([...el.querySelectorAll('.vis-buttons button')].map(b => b.className)).toEqual(['fav', 'own-save']);
        // the content of a slot follows the data of the page it uses
        el.querySelector('.fav').click();
        await vueTick();
        expect(el.querySelector('.fav').className).toBe('fav active');
        el.querySelector('.own-save').click();
        expect(save).toHaveBeenCalledTimes(1);

        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 549, clientY: 0 }));
        expect(el.querySelector('.vis-hover .own').textContent).toBe('2021: Wien, Tirol');
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 1, clientY: 0 }));
        expect(el.querySelector('.vis-hover .own').textContent).toBe('2020: Wien, Tirol');
        expect(el.querySelectorAll('.vis-hover .own')).toHaveLength(1);

        // a new state draws the header again
        el.querySelectorAll('.vis-control .vis-radio input')[1].click();
        await nextTick();
        expect(el.querySelectorAll('.vis-header h2')).toHaveLength(1);
    });

    test('a slot of v-if, e.g. buttons of the settings of the page', async () => {
        const settings = ref(false);
        const movable = ref(false);
        const def = lineDef();
        const { el } = await mountApp(() => h(GenVis, { def, data: lineData, download: 'name', copy: true, imageWidth: 'screen' },
            settings.value ? { buttons: () => [h('button', { class: 'reset' }), movable.value ? h('button', { class: 'move' }) : null] } : {}));
        expect([...el.querySelectorAll('.vis-buttons button')].map(b => b.className)).toEqual(['vis-button vis-download']);
        settings.value = true;
        await vueTick();
        await nextTick();
        expect([...el.querySelectorAll('.vis-buttons button')].map(b => b.className)).toEqual(['reset', 'vis-button vis-download']);
        // the content of the slot changes, Vue draws it between the nodes of the slot
        movable.value = true;
        await vueTick();
        expect([...el.querySelectorAll('.vis-buttons button')].map(b => b.className)).toEqual(['reset', 'move', 'vis-button vis-download']);
        settings.value = false;
        await vueTick();
        await nextTick();
        expect([...el.querySelectorAll('.vis-buttons button')].map(b => b.className)).toEqual(['vis-button vis-download']);
    });

    test('the methods of a ref, the image and the CSV', async () => {
        URL.createObjectURL = () => 'blob:png';
        URL.revokeObjectURL = () => {};
        const files = [];
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () { files.push(this.download); });
        const chart = ref();
        const { el } = await mountApp(() => h(GenVis, { ref: chart, def: lineDef(), data: lineData, imageWidth: 'screen' }), { chart });
        await expect(chart.value.image()).resolves.toBeInstanceOf(Blob);
        await chart.value.exportPng('bild');
        await chart.value.exportCsv();
        expect(files).toEqual(['bild.png', 'Titel.csv']);
        // the copy of the image is removed again
        expect(document.querySelectorAll('.vis')).toHaveLength(1);
        chart.value.setHighlight({ c: 'Wien' });
        expect(el.querySelectorAll('circle.vis-highlight').length).toBe(0);
        // the rows as a table and the chart again
        chart.value.showTable(true);
        await vi.waitFor(() => expect(el.querySelector('table.vis-table')).not.toBeNull());
        chart.value.showTable(false);
        await nextTick();
        expect(el.querySelector('table.vis-table')).toBeNull();
    });

    test('the prop table, a button of the table', async () => {
        const table = ref(true);
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data: lineData, table: table.value }), { table });
        expect(el.querySelector('.vis-buttons .vis-table')).not.toBeNull();
        table.value = false;
        await vueTick();
        await nextTick();
        expect(el.querySelector('.vis-buttons .vis-table')).toBeNull();
    });

    test('the element of the component, e.g. for its position on the page', async () => {
        const chart = ref();
        await mountApp(() => h(GenVis, { ref: chart, class: 'visEntry', def: lineDef(), data: lineData }), { chart });
        expect(chart.value.$el.classList.contains('vis-outer')).toBe(true);
        expect(chart.value.$el.classList.contains('visEntry')).toBe(true);
        expect(chart.value.$el.getBoundingClientRect().width).toBe(800);
    });

    test('a lazy one has the class vis-loading also after a change of the classes of the page', async () => {
        const observers = stubIntersectionObserver();
        const cls = ref('a');
        const def = lineDef();
        const el = document.body.appendChild(document.createElement('div'));
        createApp({ render: () => h(GenVis, { class: cls.value, def, data: lineData, lazy: true }) }).mount(el);
        await nextTick();
        expect(el.firstElementChild.className).toBe('vis-outer a vis-loading');
        cls.value = 'b';
        await vueTick();
        await nextTick();
        expect(el.firstElementChild.classList.contains('vis-loading')).toBe(true);
        expect(el.firstElementChild.classList.contains('b')).toBe(true);
        observers[0].callback([{ isIntersecting: true }]);
        await rendered(el);
        expect(el.firstElementChild.classList.contains('vis-loading')).toBe(false);
    });

    test('a component of a new key while the one before is loaded: a new element of the visualisation', async () => {
        const key = ref(1);
        const cls = ref('a');
        const def = lineDef({ title: 'Schlüssel' });
        const { el } = await mountApp(() => h(GenVis, { key: key.value, class: cls.value, def, data: lineData }));
        const first = el.firstElementChild;
        // drawn anew, the one before is destroyed while it is loaded (with its height of 400)
        key.value = 2;
        await vueTick();
        key.value = 3;
        cls.value = 'b';
        await vueTick();
        await rendered(el);
        await nextTick();
        expect(el.children).toHaveLength(1);
        expect(el.firstElementChild).not.toBe(first);
        expect(el.firstElementChild.className).toBe('vis-outer b');
        expect(el.firstElementChild.getAttribute('style')).toBeNull();
        expect(el.querySelector('.vis-title').textContent).toBe('Schlüssel');
    });

    test('the unmount removes the visualisation, its listeners and the slots', async () => {
        const remove = vi.spyOn(document, 'removeEventListener');
        const show = ref(true);
        const def = lineDef();
        const { el } = await mountApp(() => show.value ? h(GenVis, { def, data: lineData }, { header: () => h('h2', 'Kopf') }) : null);
        el.querySelector('rect.vis-events').dispatchEvent(pointer('pointermove', { clientX: 549, clientY: 0 }));
        show.value = false;
        await vueTick();
        expect(el.innerHTML.replace(/<!--[\s\S]*?-->/g, '')).toBe('');
        expect(remove).toHaveBeenCalledWith('pointerdown', expect.any(Function), true);
    });
});

describe('the plugin and another Vue', () => {
    test('app.use registers <GenVis>', async () => {
        const el = document.body.appendChild(document.createElement('div'));
        createApp({ template: '<GenVis :def="def" data="year,value,other,land\n2020,1,10,Wien"/>', data: () => ({ def: lineDef() }) })
            .use(plugin).mount(el);
        await rendered(el);
        expect(el.querySelector('.vis-title').textContent).toBe('Titel');
    });

    test('the component and the plugin of the Vue of a page, e.g. the global Vue', async () => {
        const component = createVueComponent(Vue);
        expect(component.name).toBe('GenVis');
        const own = vuePlugin(Vue);
        const el = document.body.appendChild(document.createElement('div'));
        createApp({ render: () => h(own.component, { def: lineDef(), data: lineData }) }).use(own).mount(el);
        await rendered(el);
        expect(el.querySelector('svg.vis-svg')).not.toBeNull();
    });
});

const data = 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2022,3,Wien\n2020,2,Tirol\n2021,3,Tirol\n2022,1,Tirol\n2020,3,Salzburg\n2021,1,Salzburg\n2022,2,Salzburg';

const title = el => el.querySelector('.vis-title')?.textContent;

const tickSize = el => el.querySelector('.vis-axis-bottom .tick line').getAttribute('y2');

describe('objects of the page changed in place (review of 5.1)', () => {
    // the points of the fixtures of three lands, a title of a global
    const lineDef = (options = {}) => {
        const def = pointDef({ title: '{col}', globals: { col: 'value' } });
        def.dims.c.categories.Salzburg = 'green';
        return { ...def, ...options };
    };

    test('globals changed in place are new ones with update', async () => {
        const globals = { col: 'value' };
        const { el, vis } = await mountVis({ def: lineDef(), data, globals });
        expect(title(el)).toBe('value');
        globals.col = 'other';
        vis.update({ globals });
        await vi.waitFor(() => expect(title(el)).toBe('other'));
        // the store has its own copy, the page's object is not changed by it
        expect(vis.store.globals).not.toBe(globals);
    });

    test('globals of Vue changed in place (reactive, watched deeply)', async () => {
        const globals = reactive({ col: 'value' });
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data, globals }));
        expect(title(el)).toBe('value');
        globals.col = 'other';
        await vueTick();
        await vi.waitFor(() => expect(title(el)).toBe('other'));
    });

    test('defaults changed in place are loaded again with update, not half applied before', async () => {
        const defaults = { axis: { tickMarks: { size: 4 } } };
        const { el, vis } = await mountVis({ def: lineDef(), data, defaults });
        expect(tickSize(el)).toBe('4');
        // changed in place without update: the chart keeps the ones loaded, also when drawn again
        defaults.axis.tickMarks.size = 2;
        vis.showTable(true);
        await nextTick();
        vis.showTable(false);
        await vi.waitFor(() => expect(el.querySelector('.vis-axis-bottom .tick line')).not.toBeNull());
        expect(tickSize(el)).toBe('4');
        vis.update({ defaults });
        await vi.waitFor(() => expect(tickSize(el)).toBe('2'));
    });

    test('defaults of Vue changed in place (reactive, watched deeply)', async () => {
        const defaults = reactive({ axis: { tickMarks: { size: 4 } } });
        const { el } = await mountApp(() => h(GenVis, { def: lineDef(), data, defaults }));
        expect(tickSize(el)).toBe('4');
        defaults.axis.tickMarks.size = 2;
        await vueTick();
        await vi.waitFor(() => expect(tickSize(el)).toBe('2'));
    });
});
