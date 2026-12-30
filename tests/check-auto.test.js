// @vitest-environment jsdom
// the check by itself on a local page (E1 of docs/todo/review-6.0.md of the tag v6.0.0): after
// the first draw, in the console, off of `check: false`, never on another
// page; `check: true` checks before the draw on every page
import { describe, test, expect, vi, afterEach } from 'vitest';
import { useDom, mountVis, errors } from './dom.js';
import { createGenVis } from '@/index.js';
import { localPage } from '@/comp/app.js';
import { lazy } from '@/utils/lazy.js';

useDom();

// the page of the test, the one of vite.config.js again after it
const at = url => jsdom.reconfigure({ url });
afterEach(() => at('http://example.test:3000/'));

// a typo of a key of a dim, which the draw does not see (ease m03)
const typo = (name = 'a') => ({
    $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json',
    title: name,
    height: 200,
    dims: { x: { column: 'year', type: 'categorical' }, y: { colum: 'value' } },
    marks: { type: 'bar', y: 'value' },
});
const data = 'year,value\n2020,1\n2021,2\n';
const found = ["gen-vis inline definition: dims.y: no 'column'", "gen-vis inline definition: dims.y.colum: unknown key, did you mean 'column'?"];

// what the console has once the check after the draw is done
const settled = async () => {
    await lazy.validate();
    await new Promise(r => setTimeout(r, 150));
};

describe('the check by itself on a local page', () => {
    test('the hosts of an author: localhost, a private network, a file', () => {
        const local = ['http://localhost:5173/', 'http://127.0.0.1:8000/', 'http://[::1]:8000/', 'http://10.1.2.3/', 'http://192.168.1.20/',
            'http://172.16.0.1/', 'http://172.31.255.1/', 'http://charts.localhost/', 'file:///home/a/page.html'];
        const other = ['https://example.org/', 'http://172.32.0.1/', 'http://172.15.0.1/', 'http://localhost.example.org/', 'http://10.example.org.test/x',
            'https://8000.example.org/'];
        local.forEach(url => { at(url); expect(localPage(), url).toBe(true); });
        other.forEach(url => { at(url); expect(localPage(), url).toBe(false); });
    });

    test('after the first draw: a note, then the findings in the console, of each definition once', async () => {
        at('http://localhost:5173/');
        // the bars drawn at every message (on a slow machine the check is
        // done before mountVis returns, so the console is not empty then)
        const drawn = [];
        const record = () => drawn.push(document.querySelectorAll('g.vis-mark rect').length);
        const info = vi.spyOn(console, 'info').mockImplementation(record);
        vi.spyOn(console, 'warn').mockImplementation((...a) => {
            record();
            errors.push(a.join(' '));
        });
        await mountVis({ def: typo(), data });
        await vi.waitFor(() => expect(errors).toEqual(found), { timeout: 5000 });
        // the note and the two findings, the chart is drawn before the first one
        expect(drawn).toEqual([2, 2, 2]);
        expect(info).toHaveBeenCalledTimes(1);
        expect(info.mock.calls[0][0]).toMatch(/runs by itself on a local page .*data-check="false" \(check: false\) turns it off/);
        // a second chart of the same definition: checked before
        await mountVis({ def: typo(), data });
        await settled();
        expect(errors).toEqual(found);
        // another definition: its findings, without the note again
        await mountVis({ def: typo('b'), data });
        await vi.waitFor(() => expect(errors).toEqual([...found, ...found]), { timeout: 5000 });
        expect(info).toHaveBeenCalledTimes(1);
    });

    test('check: false turns it off, also on a local page', async () => {
        at('http://127.0.0.1:8000/');
        await mountVis({ def: typo('off'), data, check: false });
        await settled();
        expect(errors).toEqual([]);
    });

    test('not on another page; check: true checks there, before the draw', async () => {
        await mountVis({ def: typo('remote'), data });
        await settled();
        expect(errors).toEqual([]);
        await mountVis({ def: typo('remote'), data, check: true });
        expect(errors).toEqual(found);
    });

    test('not of a chart removed before it', async () => {
        at('http://localhost/');
        // (removed at its draw, not after mountVis: the check could be done then)
        await new Promise((resolve, reject) => {
            const vis = createGenVis(document.body.appendChild(document.createElement('div')), { def: typo('removed'), data, onError: reject, onRendered: () => {
                vis.destroy();
                resolve();
            } });
        });
        await settled();
        expect(errors).toEqual([]);
    });
});

describe('the hint of an empty chart', () => {
    test('marks which draw nothing of rows: once, naming the check; not of check: false', async () => {
        // (a mark filter which keeps no row, ease m65)
        const def = { ...typo('empty'), dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, marks: { type: 'bar', filter: "@year == 2019" } };
        const { el, vis } = await mountVis({ def, data });
        expect(el.querySelectorAll('g.vis-mark rect')).toHaveLength(0);
        expect(errors).toEqual(['gen-vis inline definition: the marks draw nothing, e.g. of a filter which keeps no row; the check names the reason (data-check)']);
        errors.splice(0);
        vis.update({ globals: { any: 1 } });
        await new Promise(r => setTimeout(r, 50));
        expect(errors).toEqual([]);
        await mountVis({ def, data, check: false });
        expect(errors).toEqual([]);
    });

    test('not of a chart of annotations only, nor of data without rows', async () => {
        const def = { ...typo('none'), dims: { x: { column: 'year', type: 'categorical' }, y: 'value' }, marks: [],
            annotations: [{ type: 'line', y: 1 }] };
        await mountVis({ def, data });
        expect(errors).toEqual([]);
    });
});
