// @vitest-environment jsdom
// every example definition of data/, mounted once: the check finds nothing
// (with the rows of its data, as gen-vis check), the html drawn, hovered and
// with the first entry of the legend toggled is the one of tests/snapshots/
// (changes of the code which change the charts are seen in its diff, `vitest
// -u` takes intended changes), the hover shows rows, the highlight of a move
// is the one of the last position, all entries hidden and no data draw no
// error. The PNG of the examples in a browser: png.test.js.
import { describe, test, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { validateDef } from '@/utils/validate';
import { prepareDef } from '@/utils/def';
import { normalize } from '@/utils/normalize';
import { parseData, dataFormat } from '@/utils/data';
import { loadTransforms } from '@/utils/transform';
import { markTypes } from '@/marks';
import { resolveParents } from '@/utils/load';
import { translate } from '@/utils/language';
import { resolve, namesOf } from '@/utils/resolve';
import { examples, exampleDefs, root } from './helpers/fixtures.js';
import { useDom, mount, mountFrozen, pointer, nextTick, settled } from './dom.js';

useDom({ strict: true });

// the attributes of the start tags of serialized html sorted by their names,
// their order does not change the drawing, e.g. the one of the props of a
// mark and of its defaults; the values of the serialization are quoted with
// `"`, which is escaped in them, a `<` of a text is escaped as well
const sortAttributes = html => html.replace(/<([a-zA-Z][^\s/>]*)((?:\s+[^\s"'>\/=]+(?:="[^"]*")?)*)(\s*\/?)>/g, (tag, name, attrs, end) => {
    const sorted = (attrs.match(/[^\s"'>\/=]+(?:="[^"]*")?/g) ?? []).sort((a, b) => {
        const [x, y] = [a, b].map(v => v.split('=')[0]);
        return x < y ? -1 : (x > y ? 1 : 0);
    });
    return `<${name}${sorted.map(a => ` ${a}`).join('')}${end}>`;
});

// without the counters of the ids of a page, numbers are rounded, e.g. the
// positions, so a different order of the computation is no change, three
// decimals are kept, e.g. 1.234 in german, the attributes sorted
const normalizeHtml = html => sortAttributes(html
    .replace(/gen-vis-(gradient|control|facet)-\d+/g, 'gen-vis-$1-N')
    .replace(/data-vis="\d+"/g, 'data-vis="N"')
    .replace(/-?\d+\.\d{4,}(e-?\d+)?/g, n => String(+Number(n).toFixed(3))))
    .replace(/></g, '>\n<');

const snapshot = el => normalizeHtml(el.querySelector('.vis')?.outerHTML ?? el.innerHTML);

// the snapshots are the ones of the time zone of Vienna (see vite.config.js),
// in another one (TEST_TZ, npm run test:utc) the other steps run
const zoned = process.env.TZ == 'Europe/Vienna';
const matches = async (el, url, step) => {
    if (zoned)
        await expect(snapshot(el)).toMatchFileSnapshot(file(url, step));
};

// the file of a step of a definition in tests/snapshots/
const file = (def, step) => `./snapshots/${def.replace(/^\/data\//, '').replace(/\.json$/, '').replaceAll('/', '__')}.${step}.html`;

const plotElements = el => el.querySelectorAll('g.vis-mark path, g.vis-mark circle, g.vis-mark rect, g.vis-mark text').length;

// the rows of the hover shown, of a hover without a box (`"box": false`) 1
// if it highlights elements
const hoverRows = el => {
    const rows = el.querySelectorAll('.vis-hover tr.vis-hover-entry, .vis-hover .vis-hover-row').length;
    return rows > 0 || el.querySelector('.vis-hover') ? rows : (el.querySelector('.vis-mark .vis-highlight') ? 1 : 0);
};

// the positions the mouse tries in a facet (of 800 x 400 pixels in jsdom),
// until one shows a hover: the middle first, then other heights and widths,
// e.g. the space between the groups of the rows of horizontal bars
const positions = [[300, 150], [400, 200], [100, 150], [500, 150], [700, 150], [200, 100], [100, 100], [600, 250], [300, 50], [300, 300], [50, 200], [750, 350]];

// moves the mouse in every facet, returns the most hover rows of a facet
const hover = async el => {
    let rows = 0;
    for (const events of el.querySelectorAll('rect.vis-events')) {
        for (const [x, y] of positions) {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
            await nextTick();
            const found = hoverRows(el);
            rows = Math.max(rows, found);
            if (found > 0)
                break;
        }
        events.dispatchEvent(pointer('pointerleave'));
    }
    return rows;
};

// the elements of a drawing, not their order: a highlight puts the
// highlighted groups after the others (also after it ends)
const elements = el => snapshot(el).split('\n').sort();

// the definitions with others- props or highlights of rows
const highlights = /generation-hourly|wc\/def|bev\/def-bar|fti\/d2-series|rechtsform\/def-stacked-p|sprit-nuts\/def-facets/;

// merged with their parents, as by a check before a deploy, resolved with
// their globals, translated (the form the engine reads), normalized and
// prepared, as by the load
const check = async (url, org) => {
    const href = `file://${root}${url}`;
    const source = await resolveParents(structuredClone(org), href, u => readFileSync(new URL(u), 'utf8'));
    expect(validateDef(source)).toEqual([]);
    // with the rows of its data, as gen-vis check does
    if (typeof source.data == 'string' && !source.data.includes('{')) {
        const data = new URL(source.data, href);
        const format = dataFormat(data.href, source.dataFormat);
        if (existsSync(data)) {
            await loadTransforms();
            const rows = await parseData(format == 'parquet' ? readFileSync(data) : readFileSync(data, 'utf8'), format);
            expect(validateDef(source, rows)).toEqual([]);
        }
    }
    const def = translate(resolve(source, namesOf(source)));
    expect(() => prepareDef(normalize(def, { markTypes }))).not.toThrow();
};

describe('the example definitions', () => {
    test('are found', () => {
        expect(examples.length).toBeGreaterThan(10);
        expect(examples.filter(d => highlights.test(d)).length).toBeGreaterThan(4);
    });

    test.each(exampleDefs.map(({ path, def }) => [`/data/${path}`, def]))('%s', async (url, org) => {
        await check(url, org);

        // (its prepared definitions are values, frozen: nothing changes them, D10)
        const { el } = await mountFrozen({ defFile: url });
        expect(el.querySelector('.vis-error')).toBeNull();
        expect(plotElements(el)).toBeGreaterThan(0);
        await matches(el, url, '1-drawn');
        const drawn = elements(el);

        // the hover in the middle of the first facet
        const events = el.querySelector('rect.vis-events');
        if (events) {
            events.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 150 }));
            await nextTick();
            await matches(el, url, '2-hover');
            events.dispatchEvent(pointer('pointerleave'));
        }

        const entry = el.querySelector('.vis-legend .vis-legend-entries > div');
        if (entry) {
            entry.click();
            await nextTick();
            await matches(el, url, '3-toggled');
            entry.click();
            await nextTick();
        }

        expect(await hover(el)).toBeGreaterThan(0);

        // moves of the pointer are the highlight of the last position (the
        // one of a chart which is moved there at once), its end the drawing
        if (highlights.test(url)) {
            const fresh = await mount({ defFile: url });
            const first = fresh.querySelector('rect.vis-events');
            first.dispatchEvent(pointer('pointermove', { clientX: 300, clientY: 150 }));
            await nextTick();
            await settled(fresh);
            const at = elements(fresh);
            for (const x of [100, 300, 320, 500, 300]) {
                first.dispatchEvent(pointer('pointermove', { clientX: x, clientY: 150 }));
                await nextTick();
            }
            // the end of the transitions, e.g. of a draw of a definition of a transition
            await settled(fresh);
            expect(elements(fresh)).toEqual(at);
            first.dispatchEvent(pointer('pointerleave'));
            await nextTick();
            await settled(fresh);
            expect(elements(fresh)).toEqual(drawn);
        }

        // all entries of the legends hidden, the hover has nothing to show
        for (const shown of el.querySelectorAll('.vis-legend .vis-legend-entries > div[data-visible="true"]'))
            shown.click();
        await nextTick();
        await hover(el);
    }, 60000);

    // a column without values is of no type, e.g. a time format of its axis
    test.each(examples)('%s without data', async url => {
        const el = await mount({ defFile: url, data: [] });
        expect(el.querySelector('.vis-error')?.textContent ?? null).toBeNull();
        await hover(el);
    }, 60000);
});
