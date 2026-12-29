// how a chart of the playground is used elsewhere: the links of the page (also
// in a frame), and an image by the image server (server/README.md) as a short
// example for a shell and for Python. A definition with an url is named by it,
// an edited one is packed (deflate-raw, base64url) into the link behind the
// `#`, which no server gets, or sent to the image server as the file def.json
export { pack, unpack, linksOf, examplesOf, imageServer, longest };

const imageServer = 'https://gen-vis.abteil.org';
// the characters of a url which work everywhere
const longest = 8000;

const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

const pack = async text => {
    const bytes = await through(new TextEncoder().encode(text), new CompressionStream('deflate-raw'));
    return btoa(Array.from(bytes, b => String.fromCharCode(b)).join('')).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
};
const unpack = async text => {
    const bytes = Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0));
    return new TextDecoder().decode(await through(bytes, new DecompressionStream('deflate-raw')));
};

// (the apostrophe ends a text of the shell)
const query = (...entries) => entries.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v).replaceAll("'", '%27')}`).join('&');

/**
 * The links `[{ id, name, text }]` of a definition: `def` its url or null,
 * `packed` its text (see pack) if it has none or was edited, `base` the url
 * its own urls are relative to, `theme` of the frame, `name` the title of the
 * chart, `page` the url of the playground.
 */
const linksOf = ({ def = null, packed = null, base = null, theme = 'light', name = 'Chart', page }) => {
    const own = embed => packed ? `${page}${embed ? `?${query(['embed', '1'], ['theme', theme])}` : ''}#${query(['z', packed], ['base', base])}`
        : `${page}?${query(['def', def], ['embed', embed && '1'], ['theme', embed && theme])}`;
    const attribute = name.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    return [
        { id: 'page', name: 'This page', text: own(false) },
        { id: 'iframe', name: 'Interactive (iframe)', text: `<iframe src="${own(true).replaceAll('&', '&amp;')}" title="${attribute}" width="100%" height="500" style="border: 0" loading="lazy"></iframe>` },
    ];
};

// whether a definition has relative urls (of its data, a parent, a geometry)
const hasRelative = value => value !== null && typeof value == 'object' && Object.entries(value).some(([k, v]) =>
    ['data', 'parent'].includes(k) && [v].flat().some(u => typeof u == 'string' && !/^[a-z][a-z0-9+.-]*:/i.test(u) && !u.includes('\n')) || hasRelative(v));

/**
 * The examples `[{ id, name, text }]` which save the image of a definition:
 * of its url `url`, or of the file def.json with the definition `def`, whose
 * relative urls need the `base`; `format` and `theme` of the image.
 */
const examplesOf = ({ url = null, def = null, base = null, format = 'svg', theme = 'light' }) => {
    const options = query(['def', url], ['base', !url && hasRelative(def) && base], ['theme', theme == 'dark' && theme]);
    const address = `${imageServer}/chart.${format}${options && `?${options}`}`;
    return [
        { id: 'bash', name: 'Bash', text: `curl -sS --fail-with-body -o chart.${format} \\\n  ${url ? '' : '--data-binary @def.json \\\n  '}'${address}'` },
        { id: 'python', name: 'Python', text: url ? `from urllib.request import urlretrieve\n\nurlretrieve("${address}", "chart.${format}")`
            : `from pathlib import Path\nfrom urllib.request import urlopen\n\nanswer = urlopen("${address}", Path("def.json").read_bytes())\nPath("chart.${format}").write_bytes(answer.read())` },
    ];
};
