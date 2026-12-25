// the values of the keys of a definition which the engine uses when the
// definition has none, e.g. a facet 400 pixels high (`height`): the
// `default`s of the schema (src/schema/definition.js and so the Default
// column of docs/reference.md) and of the code, written only here, named by
// their place in the definition (constants, so the first load has only the
// minified ones it reads). No imports: scripts/schema.js reads the schema
// with node.
//
// The other defaults of the schema describe what the engine does without
// the key (e.g. `hover.box`: a box unless it is false), the default props
// of the mark types are in marks/defaults.js, the defaults of the parts of a
// chart which a page can set in utils/defaults.js (they start with the ones
// here), the styles in styles.css. The defaults of the transforms are the
// ones of utils/transform-details.js (loaded with their computation).
export const height = 400;
export const localeBase = 'en';
export const hoverRadius = 30;
export const axisPadding = 3;
export const axisTitleGap = 8;
export const legendSize = 240;
export const markCurve = 'linear';
export const geoKey = 'id';
export const geoName = 'name';
export const geoProjection = 'mercator';
// the titles of the axes of panels (`facets.panels`) only at the outer
// facets, the ones of other facets in all (`facets.axisTitles`)
export const panelAxisTitles = 'outer';
// the corners of an inset (`inset` of a panel) and its share of the plot
// area it is in (its `width` and `height`)
export const insets = ['top-left', 'top-right', 'bottom-left', 'bottom-right'];
// (also a place, [x, y] of its left upper corner in shares of the plot area)
export const isInset = v => insets.includes(v) || (Array.isArray(v) && v.length == 2 && v.every(Number.isFinite));
export const insetShare = 0.4;
// the largest zoom of a map (`"zoom": true` of `geo`)
export const maxZoom = 20;
