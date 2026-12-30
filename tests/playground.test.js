// the playground of the site as it is built, in the browser of the system:
// own files and charts, kept in the browser (site/Playground.vue)
import { describe, test, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'node:fs';
import { browser, openSite, root } from './browser.js';

// (confirm and what it asked: the browser waits for an answer otherwise; the
// urls the page asks for, so a file which is sent anywhere is seen)
const before = `window.asked = []; window.answer = true; window.confirm = text => (window.asked.push(text), window.answer);
    window.sent = []; const get = window.fetch; window.fetch = (url, options) => { if (options?.body) window.sent.push(String(url)); return get(url, options); };`;

const session = async (options = {}, page = 'playground.html') => {
    const p = await openSite(page, { width: 1200, height: 900, ...options, before: before + (options.before ?? '') });
    const until = async (fn, ...args) => {
        for (let i = 0; i < 100; i++) {
            const value = await p.run(fn, ...args);
            if (value)
                return value;
            await new Promise(r => setTimeout(r, 50));
        }
        throw new Error(`not reached: ${fn} ${JSON.stringify(args)}\n${await p.run(() => document.querySelector('main').innerText.slice(0, 1500))}`);
    };
    const text = selector => p.run(s => document.querySelector(s)?.textContent.trim().replace(/\s+/g, ' ') ?? null, selector);
    // a button by its text
    const click = name => p.run(n => {
        const b = [...document.querySelectorAll('button')].find(b => b.textContent.trim() == n);
        if (!b)
            throw new Error(`no button ${n}`);
        b.click();
    }, name);
    const files = given => p.run(async list => {
        const transfer = new DataTransfer();
        for (const { name, text, base64 } of list)
            transfer.items.add(new File([text ?? Uint8Array.from(atob(base64), c => c.charCodeAt(0))], name));
        const input = document.querySelector('.file-input');
        input.files = transfer.files;
        input.dispatchEvent(new Event('change'));
    }, given);
    const definition = () => p.run(() => [...document.querySelectorAll('#panel-def .cm-line')].map(l => l.textContent).join('\n'));
    const type = async value => {
        await p.run(() => document.querySelector('#panel-def .cm-content').focus());
        await p.run(() => document.execCommand('selectAll'));
        await p.send('Input.insertText', { text: value });
    };
    const value = (selector, v) => p.run((s, v) => {
        const e = document.querySelector(s);
        e.value = v;
        e.dispatchEvent(new Event(e.tagName == 'SELECT' ? 'change' : 'input'));
    }, selector, v);
    const title = t => until(t => document.querySelector('.stage .vis-title')?.textContent.trim() == t, t);
    // (the last change is kept)
    const reload = async (page = 'playground.html') => {
        await new Promise(r => setTimeout(r, 600));
        if (page === null) {
            await p.run(() => { window.old = true; setTimeout(() => location.reload()); });
            await until(() => !window.old && document.readyState == 'complete');
        } else
            await p.open(page);
        await until(() => document.querySelector('.stage svg'));
    };
    const options_ = () => p.run(() => [...document.querySelectorAll('.start optgroup[label="Your charts"] option')].map(o => o.textContent));
    const tabs = () => p.run(() => [...document.querySelectorAll('.viewer [role=tab]')].map(t => t.textContent));
    await until(() => document.querySelector('.stage svg'));
    return { ...p, until, text, click, files, definition, type, value, title, reload, own: options_, tabs };
};

const csv = 'year;land;sales\n2023;Wien;12,5\n2023;Graz;8\n2024;Wien;14,25\n2024;Graz;\n';

describe.skipIf(!browser)('the playground', () => {
    let p;
    beforeAll(async () => p = await session(), 120000);
    afterAll(() => p?.close());

    test('begins with an example and its data, with nothing of its own', async () => {
        await p.title('Solar power in the EU');
        await p.until(() => /^252 rows, 3 columns, the first 100 rows are shown$/.test(document.querySelector('.viewer-info p')?.textContent.trim()));
        expect(await p.tabs()).toEqual(['electricity.csv']);
        expect(await p.own()).toEqual([]);
        expect(await p.text('.status')).toBe('No errors');
        expect(await p.run(() => /image server|iframe|Link it/i.test(document.body.innerText))).toBe(false);
    }, 30000);

    test('a pasted table: a file with a first chart, its columns and missing values', async () => {
        await p.click('Paste a table');
        await p.value('#paste-text', csv);
        await p.value('#paste-name', 'My sales');
        await p.click('Add');
        await p.title('My sales');
        expect(await p.definition()).toContain('"data": "My sales.csv"');
        await p.until(() => document.querySelectorAll('.viewer tbody tr').length == 4);
        expect(await p.run(() => [...document.querySelectorAll('.viewer th')].map(t => t.innerText.replace('\n', ' ')))).toEqual(['year number', 'land text', 'sales number, 1 missing']);
        expect(await p.run(() => document.querySelectorAll('.stage path.vis-line, .stage g.vis-mark path').length)).toBeGreaterThan(1);
        expect(await p.run(() => document.querySelector('#paste'))).toBeNull();
        expect(await p.own()).toEqual(['My sales']);
    }, 30000);

    test('a change is drawn, warned of and there after a reload; an example does not overwrite it', async () => {
        const def = { $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', data: 'My sales.csv', title: 'My own', dims: { x: 'year', y: 'sale' }, marks: { type: 'point' } };
        await p.type(JSON.stringify(def));
        await p.title('My own');
        // (the check has the rows)
        await p.until(() => document.querySelector('.warnings')?.textContent.includes("'sale'"));
        def.dims.y = 'sales';
        await p.type(JSON.stringify(def));
        await p.until(() => document.querySelector('.status').textContent.includes('No errors') && document.querySelector('.stage svg'));
        await p.reload(null);
        await p.title('My own');
        await p.value('.start select', await p.run(() => [...document.querySelectorAll('.start option')].find(o => o.value.startsWith('gallery-data/')).value));
        await p.until(() => document.querySelector('.notice')?.textContent.includes('“My own” is kept'));
        expect(await p.run(() => location.search)).toMatch(/^\?def=gallery-data/);
        expect(await p.own()).toEqual(['My own']);
        // an example which is looked at is no chart of one's own, a changed one is, beside the other
        await p.type(JSON.stringify({ ...def, title: 'Second' }));
        await p.title('Second');
        await p.until(() => document.querySelectorAll('optgroup[label="Your charts"] option').length == 2);
        expect(await p.run(() => location.search)).toBe('');
        await p.click('×');
        await p.value('.start select', await p.run(() => [...document.querySelectorAll('.start option')].find(o => o.textContent == 'My own').value));
        await p.title('My own');
        await p.run(() => history.back());
        await p.title('Second');
        await p.reload(null);
        await p.title('Second');
        expect((await p.own()).sort()).toEqual(['My own', 'Second']);
    }, 60000);

    test('an error of the JSON is named, what was typed is kept', async () => {
        await p.type('{ "title": ');
        await p.until(() => document.querySelector('.status.error')?.textContent.includes('Invalid JSON'));
        await new Promise(r => setTimeout(r, 500));
        await p.open('playground.html');
        await p.until(() => document.querySelector('.status.error'));
        expect(await p.definition()).toBe('{ "title": ');
        await p.click('Delete');
        await p.title('My own');
    }, 30000);

    test('files: parquet, one of the same name, a new name, one which is none', async () => {
        await p.run(() => window.asked = []);
        await p.files([{ name: 'types.parquet', base64: readFileSync(`${root}/tests/parquet/types.parquet`).toString('base64') }, { name: 'My sales.csv', text: 'a,b\nx,1\n' }]);
        await p.until(() => [...document.querySelectorAll('.viewer [role=tab]')].some(t => t.textContent == 'types.parquet' && t.ariaSelected == 'true'));
        expect(await p.run(() => window.asked)).toEqual([expect.stringContaining('My sales.csv already. Replace it?')]);
        await p.until(() => /^\d+ rows?, \d+ columns/.test(document.querySelector('.viewer-info p')?.textContent.trim()));
        // (the chart in work is not left, a button makes one)
        expect(await p.text('.notice')).toContain('types.parquet is added. Make a chart with it');
        await p.run(() => window.answer = false);
        await p.files([{ name: 'My sales.csv', text: csv }]);
        await p.until(() => [...document.querySelectorAll('.viewer [role=tab]')].some(t => t.textContent == 'My sales-2.csv' && t.ariaSelected == 'true'));
        await p.run(() => window.answer = true);
        await p.run(() => document.querySelector('.viewer [role=tab]').click());
        await p.click('Rename');
        await p.value('.viewer-info input', 'Table/1');
        await p.click('Save');
        await p.until(() => [...document.querySelectorAll('.viewer [role=tab]')][0].textContent == 'Table 1.csv');
        expect(await p.definition()).toContain('"Table 1.csv"');
        await p.files([{ name: 'book.xlsx', text: 'PK\u0003\u0004' }, { name: 'bad.json', text: '{"a":1}' }]);
        await p.until(() => /Save the sheet as CSV.*no list of rows/.test(document.querySelector('.notice.error')?.textContent));
        await p.reload();
        expect((await p.tabs()).sort()).toEqual(['My sales-2.csv', 'Table 1.csv', 'types.parquet']);
        await p.until(() => document.querySelector('.viewer tbody td')?.textContent == 'x');
    }, 60000);

    test('names and values are text, never HTML', async () => {
        const bad = '<img src=x onerror="window.hacked=1">';
        await p.files([{ name: 'a<img src=x onerror=alert(1)>.csv', text: `year,${bad.replaceAll('"', '')},v\n2020,${bad.replaceAll('"', '')},1\n2021,<b>B</b>,2\n` }]);
        await p.until(() => document.querySelector('.viewer td')?.textContent == '2020');
        await p.click('Make a chart');
        await p.title('a img src=x onerror=alert(1)');
        await new Promise(r => setTimeout(r, 300));
        expect(await p.run(() => [window.hacked ?? null, document.querySelectorAll('main img').length, document.querySelector('.viewer td + td').textContent])).toEqual([null, 0, bad.replaceAll('"', '')]);
    }, 30000);

    test('deleted files and charts are gone after a reload, nothing was sent', async () => {
        await p.until(() => document.querySelector('.viewer-info .actions'));
        const [name] = await p.tabs();
        await p.run(() => [...document.querySelectorAll('.viewer-info button')].find(b => b.textContent == 'Delete').click());
        await p.until(n => document.querySelector('.warnings')?.textContent.includes(`'${n}' is none of your files`), name);
        expect(await p.text('.viewer .data-error')).toBe(`${name} is none of your files.`);
        await p.click('Delete all my files and charts');
        await p.title('Solar power in the EU');
        await p.reload();
        expect(await p.tabs()).toEqual(['electricity.csv']);
        expect(await p.own()).toEqual([]);
        expect(await p.run(() => window.sent)).toEqual([]);
    }, 30000);
});

describe.skipIf(!browser)('the playground', () => {
    test('without a storage: a message, everything else works', async () => {
        const p = await session({ before: `Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('denied', 'SecurityError'); } }); Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('denied', 'SecurityError'); } });` });
        try {
            expect(await p.text('.notice.warning')).toContain('keeps no data for this page');
            await p.files([{ name: 'a.csv', text: csv }]);
            await p.title('a');
            expect(await p.own()).toEqual(['a']);
            expect(await p.text('.notice.error')).toBeNull();
        } finally {
            await p.close();
        }
    }, 120000);

    test('a full storage: the file is used, a message says that it is not kept', async () => {
        const p = await session({ before: `const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (v) { if (v.blob) throw new DOMException('full', 'QuotaExceededError'); return put.call(this, v); };` });
        try {
            await p.files([{ name: 'a.csv', text: csv }]);
            await p.title('a');
            expect(await p.text('.notice.error')).toContain('The storage of this browser is full: a.csv');
        } finally {
            await p.close();
        }
    }, 120000);

    test('a definition by its url with its parents, a link of before, on a phone nothing is wider than the page', async () => {
        const { deflateRawSync } = await import('node:zlib');
        const p = await session({ width: 390, height: 800, touch: true }, 'playground.html?def=gallery-data/basics/wind-solar-coal.json');
        try {
            await p.title('Wind and solar overtook coal in 2019 and now generate three times as much');
            expect(await p.definition()).toMatch(/"data": "http:\/\/127\.0\.0\.1:\d+\/gallery-data\/basics\/electricity\.csv"/);
            expect(await p.run(() => document.documentElement.scrollWidth)).toBe(390);
            const z = deflateRawSync(JSON.stringify({ $schema: 'https://unpkg.com/@preschen/gen-vis@6/schema.json', title: 'Old link', data: 'electricity.csv', dims: { x: 'year', y: 'twh' }, marks: { type: 'point' } })).toString('base64url');
            await p.open('about:blank');
            await p.open(`playground.html#z=${z}&base=${encodeURIComponent(await p.run(() => location.href) && 'gallery-data/basics/')}`);
            await p.title('Old link');
            await p.open('playground.html?def=gallery-data/none.json');
            await p.until(() => document.querySelector('.notice.error')?.textContent.includes('404'));
        } finally {
            await p.close();
        }
    }, 120000);
});
