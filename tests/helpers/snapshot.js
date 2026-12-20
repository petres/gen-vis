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
