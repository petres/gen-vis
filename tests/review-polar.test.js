// @vitest-environment jsdom
// the findings of a review of the polar charts, the maps, the highlight and
// the exports, see their describes
import { describe, test, expect } from 'vitest';
import { useDom, mount, errors, nextTick, pointer, highlighted } from './dom.js';

useDom();

const tau = 2*Math.PI;
const texts = (el, mark = 1) => [...el.querySelectorAll(`g.vis-mark.mark-${mark} text`)];
const at = t => [+t.getAttribute('x'), +t.getAttribute('y')];

describe('the highlight of a dim whose name has a space', () => {
    test('the groups get an attribute of the encoded name, the highlight finds them', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', 'my land': { column: 'land', legend: {}, hover: {} } },
            marks: [{ type: 'line', by: 'my land', highlight: { 'stroke-width': 4 } }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol' });
        expect(el.querySelector('.vis-error')).toBe(null);
        const paths = [...el.querySelectorAll('g.vis-mark path')];
        expect(paths).toHaveLength(2);
        const names = paths.flatMap(p => [...p.attributes].map(a => a.name).filter(n => n.startsWith('data-group-')));
        expect(names).toEqual(['data-group-my.20.land', 'data-group-my.20.land']);
        el.querySelector('.vis-legend-entry[data-key="Wien"]').dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
        await nextTick();
        expect(highlighted(el, 'path').map(p => p.getAttribute('data-group-my.20.land'))).toEqual(['Wien']);
        expect(errors).toEqual([]);
    });
});

const months = [...Array(12).keys()];
const polarData = 'month,value\n' + months.map(m => `${m},${m + 1}`).join('\n');
const polarDef = (x = {}, annotations = []) => ({
    coord: 'polar', width: 400, height: 400, margins: { top: 50, right: 50, bottom: 50, left: 50 },
    dims: { x: { column: 'month', type: 'numeric', domain: [0, 12], ...x }, y: { column: 'value', type: 'numeric', domain: [0, 12] } },
    marks: [{ type: 'point' }],
    annotations,
});

describe('bands of polar annotations', () => {
    // the angle of the band in degrees, from the start and the end of its outer arc
    const bandAngle = el => {
        const d = el.querySelector('path.vis-band').getAttribute('d');
        const large = +d.match(/A[\d.e-]+,[\d.e-]+,[\d.e-]+,([01]),/)[1];
        const [x0, y0] = d.match(/^M(-?[\d.e-]+),(-?[\d.e-]+)/).slice(1).map(Number);
        const [x1, y1] = d.match(/A[^A]*?,(-?[\d.e-]+),(-?[\d.e-]+)L/).slice(1).map(Number);
        const between = Math.acos((x0*x1 + y0*y1)/Math.hypot(x0, y0)/Math.hypot(x1, y1))*180/Math.PI;
        return Math.round(large ? 360 - between : between);
    };

    test('of a counterclockwise range or a reversed domain the angles between the values', async () => {
        for (const x of [{}, { range: [0, -tau] }, { domain: [12, 0] }]) {
            const el = await mount({ def: polarDef(x, [{ type: 'band', x: [2, 4] }]), data: polarData });
            expect(bandAngle(el)).toBe(60);
        }
    });

    test('also across the top, e.g. from November to February', async () => {
        for (const x of [{}, { range: [0, -tau] }, { domain: [12, 0] }]) {
            const el = await mount({ def: polarDef(x, [{ type: 'band', x: [11, 1] }]), data: polarData });
            expect(bandAngle(el)).toBe(60);
        }
    });
});

describe('labels of the slices of a pie', () => {
    const pieDef = (values, label = {}, arc = {}) => ({
        def: {
            coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            dims: { x: { column: 'value', axis: false }, type: { column: 'type' } },
            marks: [
                { type: 'arc', by: 'type', stack: true, ...arc },
                { type: 'label', by: 'type', stack: true, anchor: 'inside', text: '@type', 'font-size': 11, 'text-overflow': 'outside', ...label },
            ],
        },
        data: 'type,value\n' + values.map((v, i) => `${String.fromCharCode(97 + i)},${v}`).join('\n'),
    });
    const radius = el => +el.querySelector('g.vis-mark.mark-0 path').getAttribute('d').match(/A([\d.]+)/)[1];

    test('the ones beside the circle stay outside of it, also moved apart', async () => {
        const el = await mount(pieDef([5, 1, 1, 1, 1, 1, 90]));
        const r = radius(el);
        const outside = texts(el).filter(t => t.getAttribute('text-anchor') != 'middle' || t.getAttribute('dominant-baseline') != 'central');
        expect(outside.length).toBeGreaterThan(4);
        // the edge of the label towards the circle is outside of it
        outside.forEach(t => expect(Math.hypot(...at(t)), t.textContent).toBeGreaterThan(r + 5));
    });

    test('many small slices: the labels beyond them do not overlap, also the ones above the circle and the ones beside it', async () => {
        const values = [40, 20, 10, ...Array.from({ length: 14 }, (v, i) => 1 + (i + 1)%3)];
        const { def } = pieDef(values);
        Object.assign(def, { width: 400, height: 400 });
        const el = await mount({ def, data: 'type,value\n' + values.map((v, i) => `Sehr klein ${i},${v}`).join('\n') });
        // the boxes of the labels, 0.55 em per character in jsdom (see utils/measure.js)
        const box = t => {
            const [x, y] = at(t), w = 0.55*11*t.textContent.length, h = 11;
            const anchor = t.getAttribute('text-anchor'), baseline = t.getAttribute('dominant-baseline');
            const x0 = anchor == 'start' ? x : anchor == 'end' ? x - w : x - w/2;
            const y0 = baseline == 'central' ? y - h/2 : baseline == 'hanging' ? y : y - h;
            return [x0, x0 + w, y0, y0 + h];
        };
        const outside = texts(el).filter(t => !(t.getAttribute('text-anchor') == 'middle' && t.getAttribute('dominant-baseline') == 'central'));
        expect(outside.length).toBeGreaterThan(10);
        expect(outside.some(t => t.getAttribute('text-anchor') == 'middle')).toBe(true);
        const boxes = outside.map(box);
        boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b, j) => {
            const overlap = a[0] < b[1] - 0.01 && b[0] < a[1] - 0.01 && a[2] < b[3] - 0.01 && b[2] < a[3] - 0.01;
            expect(overlap, `${outside[i].textContent} and ${outside[i + 1 + j].textContent}`).toBe(false);
        }));
    });

    test('a slice of zero or of a negative value has no label', async () => {
        const el = await mount(pieDef([0, 5, 5]));
        expect(texts(el).map(t => t.textContent)).toEqual(['b', 'c']);
        errors.length = 0;
        const negative = await mount(pieDef([-2, 5, 5]));
        expect(texts(negative).map(t => t.textContent)).toEqual(['b', 'c']);
        errors.length = 0;
    });

    test('of a single slice of the whole circle in its center', async () => {
        const el = await mount(pieDef([5]));
        expect(texts(el).map(at)).toEqual([[0, 0]]);
        // of a donut in the ring, at the middle of the angles, at the bottom
        const donut = await mount(pieDef([5], { innerRadius: '@radius * 0.6' }, { innerRadius: '@radius * 0.6' }));
        const [x, y] = at(texts(donut)[0]);
        expect(x).toBeCloseTo(0, 6);
        expect(y).toBeCloseTo(0.8*radius(donut), 1);
    });
});

describe('the hover of a donut', () => {
    test('no slice in the hole', async () => {
        const def = {
            coord: 'polar', width: 300, height: 300, margins: { top: 50, right: 50, bottom: 50, left: 50 },
            dims: { x: { column: 'value', axis: false, hover: {} }, type: { column: 'type', hover: {} } },
            marks: [{ type: 'arc', by: 'type', stack: true, innerRadius: '@radius * 0.6' }],
        };
        const el = await mount({ def, data: 'type,value\na,1\nb,1' });
        const events = el.querySelector('rect.vis-events');
        const hovered = async (x, y) => {
            events.dispatchEvent(pointer('pointermove', { clientX: x, clientY: y }));
            await nextTick();
            return el.querySelector('.vis-hover')?.textContent ?? '';
        };
        // (the pointer from the center) the radius 100, the hole 60
        expect(await hovered(80, 0)).toContain('a');
        events.dispatchEvent(pointer('pointerleave'));
        await nextTick();
        expect(await hovered(20, 0)).toBe('');
        expect(await hovered(0, 0)).toBe('');
    });
});

describe('the projections and the labels of maps', () => {
    const feature = (id, geometry) => ({ type: 'Feature', id, properties: { name: id }, geometry });
    const square = (id, x, y, size = 2) => feature(id, { type: 'Polygon', coordinates: [[[x, y], [x, y + size], [x + size, y + size], [x + size, y], [x, y]]] });
    const point = (id, x, y) => feature(id, { type: 'Point', coordinates: [x, y] });
    const mapDef = (features, geo = {}, marks = []) => ({
        coord: 'geo', width: 300, height: 200, margins: { top: 0, right: 0, bottom: 0, left: 0 },
        geo: { data: { type: 'FeatureCollection', features }, join: 'region', ...geo },
        dims: { region: { column: 'region', type: 'categorical', hover: {} } },
        marks: [{ type: 'base', fill: '#EEE' }, ...marks],
    });
    const numbers = d => [...d.matchAll(/-?[\d.]+(?:e-?\d+)?/g)].map(m => +m[0]);

    test('a fit to a single point draws the map, at the scale of all features or around the point', async () => {
        const el = await mount({ def: mapDef([square('a', 10, 46), point('p', 12, 47)], { fit: ['p'] }, [{ type: 'point', by: 'region' }]), data: 'region\np' });
        expect(el.querySelector('.vis-error')).toBe(null);
        expect(el.querySelector('.vis-svg').outerHTML).not.toMatch(/NaN|Infinity/);
        expect(numbers(el.querySelector('g.vis-mark.mark-0 path').getAttribute('d')).length).toBeGreaterThan(4);
        // only a point: in the middle
        const only = await mount({ def: mapDef([point('p', 12, 47)], {}, [{ type: 'point', by: 'region' }]), data: 'region\np' });
        const c = only.querySelector('g.vis-mark.mark-1 circle');
        expect([+c.getAttribute('cx'), +c.getAttribute('cy')]).toEqual([150, 100]);
        expect(errors).toEqual([]);
    });

    test('the labels and the points of features on the other side of a globe are not drawn', async () => {
        // the orthographic projection is centered on the features, b is behind the globe
        const features = [square('a', 10, 46), square('c', 30, 46), square('b', -170, -46)];
        const def = mapDef(features, { fit: ['a', 'c'], projection: { type: 'orthographic' } }, [
            { type: 'text', by: 'region', text: '@region' },
            { type: 'point', by: 'region' },
        ]);
        def.annotations = [{ type: 'circle', lon: -169, lat: -45 }, { type: 'circle', lon: 11, lat: 47 }];
        const el = await mount({ def, data: 'region\na\nb\nc' });
        expect(texts(el).map(t => t.textContent)).toEqual(['a', 'c']);
        expect(el.querySelectorAll('g.vis-mark.mark-2 circle')).toHaveLength(2);
        expect(el.querySelectorAll('circle.vis-annotation')).toHaveLength(1);
        // points at their lon and lat
        const at = await mount({ def: mapDef(features, { fit: ['a', 'c'], projection: { type: 'orthographic' } },
            [{ type: 'point', lon: '=@region == "b" ? -169 : 11', lat: '=@region == "b" ? -45 : 47' }]), data: 'region\na\nb' });
        expect(at.querySelectorAll('g.vis-mark.mark-1 circle')).toHaveLength(1);
        expect(errors).toEqual([]);
    });

    test('a cylindrical projection is centered on features across the antimeridian, others stay as they are', async () => {
        // two parts of an island east and west of the antimeridian, e.g. Fiji
        const fiji = [feature('f', { type: 'MultiPolygon', coordinates: [
            [[[177, -18], [177, -16], [179.9, -16], [179.9, -18], [177, -18]]],
            [[[-180, -18], [-180, -16], [-179, -16], [-179, -18], [-180, -18]]],
        ] })];
        for (const type of ['mercator', 'equalEarth', 'naturalEarth1', 'equirectangular']) {
            const el = await mount({ def: mapDef(fiji, { projection: { type } }), data: 'region\nf' });
            const ys = numbers(el.querySelector('g.vis-mark.mark-0 path').getAttribute('d')).filter((v, i) => i % 2 == 1);
            // the island is not split to the ends of a map of the whole
            // world, it fills the map, 4 degrees wide and 2 high
            expect(Math.max(...ys) - Math.min(...ys), type).toBeGreaterThan(100);
        }
        // a map which does not cross is as it was, of the meridian 0
        const path = async projection => (await mount({ def: mapDef([square('a', 10, 46, 6)], { projection }), data: 'region\na' }))
            .querySelector('g.vis-mark.mark-0 path').getAttribute('d');
        expect(await path({ type: 'mercator' })).toBe(await path({ type: 'mercator', rotate: [0, 0] }));
        // so is a map of the world, also with a feature across the antimeridian
        const world = [-178, -120, -60, 0, 60, 120, 178].map((x, i) => square(`w${i}`, x, 0));
        const worldPath = async projection => (await mount({ def: mapDef(world, { projection }), data: 'region\nw0' }))
            .querySelector('g.vis-mark.mark-0 path').getAttribute('d');
        expect(await worldPath({ type: 'mercator' })).toBe(await worldPath({ type: 'mercator', rotate: [0, 0] }));
    });

    test('the hover of a region is beside its label place, inside of it', async () => {
        // a C shape (clockwise, as d3 wants it): its centroid is outside of it, in its opening
        const c = feature('c', { type: 'Polygon', coordinates: [[[0, 0], [0, 10], [10, 10], [10, 8], [2, 8], [2, 2], [10, 2], [10, 0], [0, 0]]] });
        const { default: geo } = await import('@/coords/geo-map.js');
        const { geoEquirectangular, geoPath, geoContains } = await import('d3-geo');
        const projection = geoEquirectangular().fitSize([300, 200], c);
        const ctx = { projection, path: geoPath(projection), innerWidth: 300, innerHeight: 200, store: { geo: { byKey: new Map([['c', c]]) } } };
        const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
        const { x, y } = geo.hover.marker(ctx, 'c', {}, line);
        expect(geoContains(c, projection.invert([x, y]))).toBe(true);
    });
});

describe('the baselines of the texts of the svg of the exports', () => {
    test('a text along a path is shifted perpendicular to it (dy), others by a translate', async () => {
        const { composeSvg } = await import('@/utils/export-svg.js');
        const root = document.body.appendChild(document.createElement('div'));
        root.innerHTML = '<svg width="100" height="100"><path id="p" d="M0,50A50,50 0 0,0 100,50"/>'
            + '<text dominant-baseline="hanging"><textPath href="#p">Juli</textPath></text>'
            + '<text dominant-baseline="hanging" x="5" y="5">A</text></svg>';
        // jsdom has no layout and no baselines: a hanging text is 9 pixels lower
        // than an alphabetic one, of the attribute or of the style which the export sets
        const baselineOf = e => e.style.dominantBaseline || e.getAttribute('dominant-baseline') || 'auto';
        const proto = Object.getPrototypeOf(root.querySelector('text'));
        const computed = window.getComputedStyle;
        const restore = [];
        try {
            proto.getBBox = function() { return { x: 0, y: baselineOf(this) == 'hanging' ? 9 : 0, width: 10, height: 10 }; };
            restore.push(() => delete proto.getBBox);
            window.getComputedStyle = (e, pseudo) => {
                const cs = computed(e, pseudo);
                return e.localName == 'text' && !pseudo ? new Proxy(cs, { get: (o, k) => k == 'dominantBaseline' ? baselineOf(e) : k == 'alignmentBaseline' ? 'auto'
                    : typeof o[k] == 'function' ? o[k].bind(o) : o[k] }) : cs;
            };
            restore.push(() => window.getComputedStyle = computed);
            const out = new DOMParser().parseFromString(composeSvg(root), 'image/svg+xml').documentElement;
            const [curved, straight] = out.querySelectorAll('text');
            expect(curved.getAttribute('dy')).toBe('9');
            expect(curved.hasAttribute('transform')).toBe(false);
            expect(straight.getAttribute('transform')).toBe('translate(0 9)');
            expect(straight.hasAttribute('dy')).toBe(false);
            // the texts measured are gone
            expect(root.querySelectorAll('text')).toHaveLength(2);
        } finally {
            restore.forEach(f => f());
            root.remove();
        }
    });
});

describe('--root of the CLI', () => {
    test('a file or a path which does not exist is no root, of check and of export', async () => {
        const { spawnSync } = await import('node:child_process');
        const cli = args => spawnSync(process.execPath, ['bin/gen-vis.js', ...args], { encoding: 'utf8' });
        for (const root of ['package.json', 'no-such-directory']) {
            for (const args of [['check', 'data/bev/def.json'], ['export', 'data/bev/def.json', '/tmp/never.png']]) {
                const r = cli([...args, '--root', root]);
                expect(r.status).toBe(1);
                expect(r.stderr).toBe(`gen-vis: the root ${root} is no directory\n`);
            }
        }
    });
});

describe('the markers of arrowheads', () => {
    test('the ones of colors no longer drawn are removed at the next draw, the ids stay unique', async () => {
        const def = {
            width: 400, height: 200,
            dims: { x: { column: 'year', type: 'numeric' }, y: 'value', c: { column: 'land', legend: {}, categories: { Wien: '#C3423F', Tirol: '#1E4F77', Graz: '#3F766B' } } },
            marks: [{ type: 'line', by: 'c', 'marker-end': 'arrow' }],
        };
        const el = await mount({ def, data: 'year,value,land\n2020,1,Wien\n2021,2,Wien\n2020,3,Tirol\n2021,4,Tirol\n2020,5,Graz\n2021,6,Graz' });
        const markers = () => [...el.querySelectorAll('defs.vis-defs > marker.vis-arrow')];
        const colors = () => markers().map(m => m.getAttribute('data-color')).sort();
        expect(colors()).toEqual(['#1E4F77', '#3F766B', '#C3423F']);
        const toggle = async key => {
            el.querySelector(`.vis-legend-entry[data-key="${key}"]`).click();
            await nextTick();
        };
        // (a marker is removed at the next draw after its last one)
        await toggle('Wien');
        await toggle('Graz');
        expect(colors()).not.toContain('#C3423F');
        expect(colors()).toContain('#1E4F77');
        // a color drawn again gets a marker of an id of its own
        await toggle('Wien');
        await toggle('Graz');
        expect(colors()).toEqual(['#1E4F77', '#3F766B', '#C3423F']);
        const ids = markers().map(m => m.id);
        expect(new Set(ids).size).toBe(3);
        [...el.querySelectorAll('g.vis-mark path')].forEach(p => expect(ids).toContain(p.getAttribute('marker-end').slice(5, -1)));
        expect(errors).toEqual([]);
    });
});
