export { template, templateKeys, templateRefs, globalOf, fieldOf, fillTemplate, fillText, fillHtml };

import { escapeHtml } from '@/utils/values';
import { globalParts } from '@/utils/channels';

/**
 * The templates of the texts of a definition, one grammar for all of them
 * (a title, a name, a column, a text of a mark, the hover) and for the check:
 * `{name}` is the value of a global, `{name:field}` a field of the entry of
 * a control its global selects, e.g. `{year:name}`, both also as
 * `{globals.name}` (of a global a dim of the same name shadows, as
 * `@globals.name` of an expression). Where there is a row (the hover) also
 * `{dim}` and `{dim.prop}`, the name and a prop of its category, e.g.
 * `{land.unit}`, see namesOf of comp/hover.js. A name is of letters of any
 * language, digits, `_`, `-` and dots (a field without the last two), e.g.
 * {größe}; a template of no known name is kept, so a text can have braces.
 * The names of the globals are the ones of namesOf of utils/resolve.js.
 */
const template = /\{([\p{L}\p{N}_.-]+(?::[\p{L}\p{N}_]+)?)\}/gu;

// the names of the templates of a text as they are, e.g. `group:name` of
// "{group:name}", `land.unit` of "{land.unit}"
const templateKeys = text => typeof text == 'string' ? [...text.matchAll(template)].map(m => m[1]) : [];

// the global a name of a template reads, e.g. `year` of `year`,
// `year:name` and `globals.year`; of a name of a row the name itself, e.g.
// `land.unit`, which is no global
const globalOf = name => globalParts(name).dim;
// the field of the entry of a name, e.g. `name` of `year:name`
const fieldOf = name => globalParts(name).field || undefined;

// the globals the templates of a text read, e.g. `values` and `share` of
// "{values}{share}", `group` of "{group:name}"
const templateRefs = text => templateKeys(text).map(globalOf);

// a text with the values of its names, `show` is the text of a value; a
// name without a value (none of `names`, null or undefined) is kept
const filled = (text, names, show) => text.replace(template, (t, n) =>
    Object.hasOwn(names, n) && names[n] != null ? show(names[n]) : t);

// (a list, e.g. of the countries a page selects, as "AT, DE")
const textOf = v => Array.isArray(v) ? v.join(', ') : String(v);
const fillTemplate = (text, names = {}) => filled(text, names, textOf);

// a text of the definition with the values of the names, e.g. a title or a
// name, other values are kept, e.g. undefined
const fillText = (text, names) => typeof text == 'string' ? fillTemplate(text, names) : text;

// a template of html, e.g. of the hover, with the values of `names` as text
const fillHtml = (text, names) => filled(text, names, v => escapeHtml(textOf(v)));
