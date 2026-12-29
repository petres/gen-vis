// the links of a chart of the playground: the page, an image of the server
// (server/README.md) and the code which embeds them. A definition with an
// url is named by it, an edited one is packed (deflate-raw, base64url) into
// the link; in the one of the page behind the `#`, which no server gets
export { pack, unpack, linksOf, imageServer, longest };

const imageServer = 'https://gen-vis.abteil.org';
// the characters of a url which work everywhere, e.g. in a README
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

/**
 * The links `[{ id, name, text }]` of a definition: `def` its url or null,
 * `packed` its text (see pack) if it has none or was edited, `base` the url
 * its own urls are relative to, `format` and `theme` of the image, `name`
 * the title of the chart, `page` the url of the playground.
 */
const linksOf = ({ def = null, packed = null, base = null, format = 'svg', theme = 'light', name = 'Chart', page }) => {
    const query = (...entries) => entries.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
    const dark = theme == 'dark' ? 'dark' : null;
    const image = `${imageServer}/chart.${format}?${packed ? query(['z', packed], ['base', base], ['theme', dark]) : query(['def', def], ['theme', dark])}`;
    const own = embed => packed ? `${page}${embed ? `?${query(['embed', '1'], ['theme', theme])}` : ''}#${query(['z', packed], ['base', base])}`
        : `${page}?${query(['def', def], ['embed', embed && '1'], ['theme', embed && theme])}`;
    const text = name.replace(/[[\]\\]/g, '');
    const attribute = name.replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
    return [
        { id: 'image', name: 'Image', text: image },
        ...(format == 'pdf' ? [] : [{ id: 'markdown', name: 'Markdown', text: `![${text}](${image})` }]),
        { id: 'page', name: 'This page', text: own(false) },
        { id: 'iframe', name: 'Interactive (iframe)', text: `<iframe src="${own(true).replaceAll('&', '&amp;')}" title="${attribute}" width="100%" height="500" style="border: 0" loading="lazy"></iframe>` },
    ];
};
