// the parts of d3 the package uses, so a bundle has only them, not all of
// d3, e.g. without forces and zoom. The names of the definitions, e.g. of
// scales and interpolators, are looked up in the registries below. The
// colors of d3-scale-chromatic are only loaded for definitions which name
// one (see loadColors), the projections of maps with the first map (see
// coords/geo.js).
import { scaleBand, scaleLinear, scaleLog, scaleOrdinal, scalePoint, scalePow, scaleSequential, scaleSqrt, scaleThreshold, scaleTime, scaleUtc } from '@/vendor/d3/d3-scale/index.js';
import { named } from '@/utils/registry';

export { bisectCenter, bisectLeft, bisectRight, extent, greatest, group, least, max, mean, min, nice, range, tickStep, ticks } from '@/vendor/d3/d3-array/index.js';
export { csvFormat, dsvFormat } from '@/vendor/d3/d3-dsv/index.js';
export { formatLocale, precisionFixed } from '@/vendor/d3/d3-format/index.js';
export { interpolate, piecewise } from '@/vendor/d3/d3-interpolate/index.js';
export { scaleLinear } from '@/vendor/d3/d3-scale/index.js';
export {
    area, line,
    curveLinear, curveLinearClosed, curveMonotoneX, curveStep, curveStepAfter, curveStepBefore,
} from '@/vendor/d3/d3-shape/index.js';
export {
    timeSecond, timeMinute, timeHour, timeDay, timeWeek, timeMonday, timeMonth, timeYear,
    utcSecond, utcMinute, utcHour, utcDay, utcWeek, utcMonday, utcMonth, utcYear,
    timeTickInterval, utcTickInterval,
} from '@/vendor/d3/d3-time/index.js';
export { timeFormatLocale } from '@/vendor/d3/d3-time-format/index.js';
import { lazy } from '@/utils/lazy';

export { named };

// the scales (`scale.type`), e.g. linear, time, band or sequential: the
// common ones, the others (see scaleNames) are loaded for the definitions
// which name one, see loadMore
export const scales = {
    band: scaleBand, linear: scaleLinear, log: scaleLog, ordinal: scaleOrdinal, point: scalePoint, pow: scalePow,
    sequential: scaleSequential, sqrt: scaleSqrt, threshold: scaleThreshold, time: scaleTime, utc: scaleUtc,
};
// the names of all scales and curves, known before the others are loaded, e.g. to validateDef
export const scaleNames = ['band', 'diverging', 'divergingLog', 'divergingPow', 'divergingSqrt', 'divergingSymlog', 'identity', 'linear',
    'log', 'ordinal', 'point', 'pow', 'quantile', 'quantize', 'radial', 'sequential', 'sequentialLog', 'sequentialPow',
    'sequentialQuantile', 'sequentialSqrt', 'sequentialSymlog', 'sqrt', 'symlog', 'threshold', 'time', 'utc'];
export const curveNames = ['linear', 'monotoneX', 'natural', 'catmullRom', 'basis', 'step', 'stepBefore', 'stepAfter', 'linearClosed',
    'catmullRomClosed', 'basisClosed'];
// the scales and the curves which are loaded when a definition names one:
// true of a name of them which is not loaded yet
export const later = (registry, names, name) => names.some(n => n.toLowerCase() === String(name).toLowerCase()) && !named(registry, name);
let more = null;
export const loadMore = async curves => {
    more ??= await lazy.more();
    Object.assign(scales, more.scales);
    Object.assign(curves, more.curves);
};

// the names of the colors of sequential and diverging scales
// (`scale.interpolator`), e.g. Blues or RdYlGn, and of the schemes of the
// ranges and categories (`scheme`), e.g. Tableau10, known before the colors
// are loaded, e.g. to validateDef
const registry = names => Object.fromEntries(names.map(n => [n, true]));
export const interpolatorNames = registry([
    'blues', 'brBG', 'buGn', 'buPu', 'cividis', 'cool', 'cubehelixDefault', 'gnBu', 'greens',
    'greys', 'inferno', 'magma', 'orRd', 'oranges', 'pRGn', 'piYG', 'plasma', 'puBu', 'puBuGn',
    'puOr', 'puRd', 'purples', 'rainbow', 'rdBu', 'rdGy', 'rdPu', 'rdYlBu', 'rdYlGn', 'reds',
    'sinebow', 'spectral', 'turbo', 'viridis', 'warm', 'ylGn', 'ylGnBu', 'ylOrBr', 'ylOrRd',
]);
export const schemeNames = registry([
    'accent', 'blues', 'brBG', 'buGn', 'buPu', 'category10', 'dark2', 'gnBu', 'greens', 'greys',
    'observable10', 'orRd', 'oranges', 'pRGn', 'paired', 'pastel1', 'pastel2', 'piYG', 'puBu',
    'puBuGn', 'puOr', 'puRd', 'purples', 'rdBu', 'rdGy', 'rdPu', 'rdYlBu', 'rdYlGn', 'reds',
    'set1', 'set2', 'set3', 'spectral', 'tableau10', 'ylGn', 'ylGnBu', 'ylOrBr', 'ylOrRd',
]);

// the schemes registered by the page (registerScheme), e.g. the colors of
// a house style, by their names with the first letter in lower case as the
// ones of d3, they need no colors of d3 and take precedence over them
const ownSchemes = {};

// a list of CSS colors, of `n` of them if n is given
const colorList = (c, n = c?.length) => Array.isArray(c) && c.length > 0 && c.length == n && c.every(e => typeof e == 'string' && e);

/**
 * A scheme of its own (`name`, e.g. "house") of `colors` (CSS colors), for
 * `scheme` of the categories and of the scales as the ones of d3, known to
 * validateDef, registered before the visualisations are loaded. A scheme of
 * several sizes as the ones of d3, e.g. "Blues", is a list whose entry n is
 * the list of n colors, the others empty (null), e.g. [null, null, null,
 * ["#a", "#b", "#c"], ["#a", "#b", "#c", "#d"]], see sizedColors. The
 * scheme `observable10` is also the one of the categories without colors.
 * Returns the function which restores the scheme of the name before.
 */
export const registerScheme = (name, colors) => {
    if (typeof name != 'string' || !name)
        throw new Error('registerScheme: the name of a scheme is a string, e.g. "house"');
    const sized = Array.isArray(colors) && !colorList(colors) && Array.from(colors).every((c, n) => c == null || colorList(c, n)) && colors.some(c => c != null);
    if (!colorList(colors) && !sized)
        throw new Error(`registerScheme: the colors of the scheme '${name}' are an array of CSS colors, e.g. ["#1F77B4", "#FF7F0E"], or of several sizes, an array whose entry n is the array of n colors (or null)`);
    const key = name.charAt(0).toLowerCase() + name.slice(1);
    const [had, before, known] = [Object.hasOwn(ownSchemes, key), ownSchemes[key], Object.hasOwn(schemeNames, key)];
    ownSchemes[key] = Array.from(colors, c => Array.isArray(c) ? [...c] : c ?? undefined);
    schemeNames[key] = true;
    // the function which restores the scheme before, e.g. of the export page
    return () => {
        had ? ownSchemes[key] = before : delete ownSchemes[key];
        if (!known)
            delete schemeNames[key];
    };
};

// a scheme registered by the page, e.g. a definition of one needs no colors of d3
export const ownScheme = name => named(ownSchemes, name);

// the colors of a scheme for `n` categories or classes: all of a scheme of
// one size, of a scheme of several sizes (entry n the n colors, e.g. the ones
// of d3 from 3 colors) the first n of the smallest size of at least n
// colors, the largest one if it has fewer
const sizedColors = (scheme, n) => {
    if (typeof scheme.at(-1) == 'string')
        return scheme;
    const sizes = scheme.flatMap((c, i) => Array.isArray(c) ? [i] : []);
    return scheme[sizes.find(i => i >= n) ?? sizes.at(-1)].slice(0, n);
};

// the colors of a scheme registered by the page for `n` categories,
// undefined if there is none of the name
export const ownColors = (name, n) => {
    const own = ownScheme(name);
    return own && sizedColors(own, n);
};

// the colors of d3-scale-chromatic, loaded once by loadColors
let colors = null;
export const loadColors = async () => colors ??= await lazy.colors();

const loaded = () => {
    if (!colors)
        throw new Error('The colors of d3 are not loaded, see loadColors');
    return colors;
};

// the interpolator of a name, e.g. "Blues", undefined if it is unknown
export const interpolator = name => named(loaded().interpolators, name);

// the colors of a scheme, e.g. "Tableau10" or one registered, of a scheme of
// several sizes, e.g. "Blues", `n` colors (see sizedColors), undefined if it
// is unknown
export const schemeColors = (name, n) => {
    const scheme = ownScheme(name) ?? named(loaded().schemes, name);
    return scheme && sizedColors(scheme, n);
};
