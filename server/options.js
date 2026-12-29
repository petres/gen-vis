// the options of a request: the definition (`def` a url, `json` its text,
// `z` its text packed, or the body of a POST) and the options of the image,
// checked, as the ones of `draw` of bin/export.js; an error is a message for
// the caller
import { inflateRawSync } from 'node:zlib';
import { kB, tooLarge } from './limits.js';
import { sourceUrl } from './source.js';

export class BadRequest extends Error {}

/** The definition has more than `most` bytes. */
export const definitionTooLarge = most => new BadRequest(tooLarge('the definition is', most));

const units = { px: 1, pt: 96/72, cm: 96/2.54, mm: 96/25.4, in: 96 };

const numberOf = (name, text, min, max) => {
    const v = Number(text);
    if (!text.trim() || !(v >= min && v <= max))
        throw new BadRequest(`${name} is a number from ${min} to ${max}, not ${text}`);
    return v;
};
const lengthOf = (name, text, min, max) => {
    const [, n, unit = 'px'] = text.match(/^(\d+(?:\.\d+)?)(px|pt|cm|mm|in)?$/) ?? [];
    const px = n*units[unit];
    if (!(px >= min && px <= max))
        throw new BadRequest(`${name} is a length of ${min} to ${max} pixels, e.g. ${name == 'width' ? '800 or 16cm' : '8pt'}, not ${text}`);
    return `${n}${unit}`;
};
const urlOf = (name, text) => {
    try {
        return sourceUrl(text);
    } catch {
        throw new BadRequest(`${name} is no url: ${text}`);
    }
};
const jsonOf = (name, text) => {
    let value;
    try {
        value = JSON.parse(text);
    } catch (error) {
        throw new BadRequest(`${name} is no JSON: ${error.message}`);
    }
    if (value === null || typeof value != 'object' || Array.isArray(value))
        throw new BadRequest(`${name} is a JSON object`);
    return value;
};
const unpacked = (text, most) => {
    try {
        return inflateRawSync(Buffer.from(text, 'base64url'), { maxOutputLength: most }).toString();
    } catch (error) {
        if (error.code == 'ERR_BUFFER_TOO_LARGE')
            throw definitionTooLarge(most);
        throw new BadRequest(`z is no packed definition (deflate-raw, base64url): ${error.message}`);
    }
};

const themes = { light: [], dark: ['gen-vis-dark'] };
const known = ['def', 'json', 'z', 'base', 'width', 'theme', 'scale', 'padding', 'background', 'font-size', 'parts', 'globals'];

// the definition of a request, `{ defUrl }` or `{ def, baseUrl }`
const definitionOf = (query, body, most) => {
    const given = Object.fromEntries(query);
    const unknown = Object.keys(given).filter(k => !known.includes(k));
    if (unknown.length)
        throw new BadRequest(`unknown parameter ${unknown.join(', ')}, expected some of ${known.join(', ')}`);
    const sources = [given.def, given.json, given.z, body].filter(v => v !== null && v !== undefined);
    if (sources.length != 1)
        throw new BadRequest('one definition is needed: def (its url), json (its text), z (its text packed) or the body of a POST');
    if (given.def !== undefined)
        return { defUrl: urlOf('def', given.def) };
    const text = given.json ?? body ?? unpacked(given.z, most);
    if (Buffer.byteLength(text) > most)
        throw definitionTooLarge(most);
    return { def: jsonOf('the definition', text), ...(given.base !== undefined ? { baseUrl: urlOf('base', given.base) } : {}) };
};

/** The options of a request of the image `kind`, `query` its URLSearchParams, `body` the text of a POST, `most` the bytes of a definition. */
export const optionsOf = (kind, query, body = null, most = 512*kB) => {
    const options = definitionOf(query, body, most);
    const given = Object.fromEntries(query);
    const has = name => given[name] !== undefined;
    const theme = given.theme ?? 'light';
    if (!Object.hasOwn(themes, theme))
        throw new BadRequest(`theme is ${Object.keys(themes).join(' or ')}, not ${theme}`);
    if (has('background') && !/^(none|#[0-9a-f]{3,8}|[a-z]{3,30}|(rgb|hsl)a?\([\d\s.,%/]+\))$/i.test(given.background))
        throw new BadRequest(`background is a color or none, not ${given.background}`);
    const draw = kind == 'png' ? { scale: has('scale') ? numberOf('scale', given.scale, 0.25, 4) : 2 } : {};
    return { draw, options: {
        ...options,
        classes: themes[theme],
        ...(has('width') ? { width: lengthOf('width', given.width, 100, 4000) } : {}),
        ...(has('padding') ? { padding: numberOf('padding', given.padding, 0, 200) } : {}),
        ...(has('font-size') ? { fontSize: lengthOf('font-size', given['font-size'], 4, 60) } : {}),
        ...(has('background') ? { background: given.background == 'none' ? null : given.background } : {}),
        ...(has('parts') ? { parts: given.parts.split(',').map(p => p.trim()).filter(Boolean) } : {}),
        ...(has('globals') ? { globals: jsonOf('globals', given.globals) } : {}),
    } };
};
