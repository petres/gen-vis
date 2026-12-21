// the html of a chart as the snapshots of the tests keep it (see
// examples.test.js and v5.test.js): without the counters of the ids of a
// page, numbers are rounded, e.g. the positions, so a different order of the
// computation is no change, three decimals are kept, e.g. 1.234 in german,
// the attributes sorted, a line per tag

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

export const normalizeHtml = html => sortAttributes(html
    .replace(/gen-vis-(gradient|control|facet)-\d+/g, 'gen-vis-$1-N')
    .replace(/data-vis="\d+"/g, 'data-vis="N"')
    .replace(/-?\d+\.\d{4,}(e-?\d+)?/g, n => String(+Number(n).toFixed(3))))
    .replace(/></g, '>\n<');

// the html of the chart of a mounted element
export const snapshot = el => normalizeHtml(el.querySelector('.vis')?.outerHTML ?? el.innerHTML);

// the snapshots are the ones of the time zone of Vienna (see vite.config.js),
// in another one (TEST_TZ, npm run test:utc) the other steps run
export const zoned = process.env.TZ == 'Europe/Vienna';

// the drawing of a snapshot (see snapshot): its elements of svg in their
// order (the order of their layers, e.g. a rule below the axes), each with
// the attributes of its geometry and its text, and the texts of the html,
// e.g. of a legend; not the classes and the styles, which are its names
// and colors (a chart of 5 with annotations is drawn with the marks of 6,
// D16, the same picture of other names, see v5.test.js)
const geometry = ['x', 'y', 'x1', 'x2', 'y1', 'y2', 'd', 'width', 'height', 'cx', 'cy', 'r', 'transform', 'dx', 'dy', 'text-anchor', 'dominant-baseline', 'points'];
export const drawing = html => [...html.matchAll(/<([a-zA-Z][\w-]*)\b([^>]*)>([^<]*)/g)]
    .filter(([, tag, , text]) => ['line', 'rect', 'path', 'circle', 'text', 'tspan', 'polygon', 'polyline'].includes(tag) || text.trim() !== '')
    .map(([, tag, attrs, text]) => {
        const values = Object.fromEntries([...attrs.matchAll(/([\w:-]+)="([^"]*)"/g)].map(([, k, v]) => [k, v]));
        return [tag, ...geometry.filter(k => values[k] !== undefined).map(k => `${k}=${values[k]}`), text.trim()].join(' ');
    });
