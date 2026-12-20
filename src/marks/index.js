export { markTypes, registerMarkType };

import elements from "@/marks/elements";
import cartesian from "@/marks/cartesian";
import annotations from "@/marks/annotations";
import { defaults } from "@/marks/defaults";
import { publicType } from "@/marks/public";

/**
 * The mark types by name, the `type` of a mark:
 * - `marks(groups, mark, ctx)` returns the layer of the elements of the
 *   groups of rows of the mark (one per combination of its categories), see
 *   drawLayer of utils/draw.js and perRow and perGroup of marks/elements.js,
 *   it does not draw, null draws nothing. A group has its `rows`, the props
 *   of its categories (`props`), the values of the props of the mark of a
 *   row, `at(row)`, of one prop `prop(name)(row)`, the ones which are the
 *   same for all rows (`attrs`), e.g. the color of a line, and
 *   `complete(row)`, false if a dim of the props has no value, see
 *   markGroups of utils/rows.js. The values are plain values, e.g. numbers of
 *   positions. `ctx` is the facet: the `store`, `inner` (the element `g`
 *   of the marks and axes, a DOM element), the `rows`, the `scales` by
 *   the names of the dims, `axis` (the names of the positions and the
 *   values), `stackOf(row)` (the start and the end of a stacked value),
 *   `scope` (the names of the references of the facet), `innerWidth`,
 *   `innerHeight` and `dims` (the sizes of the coordinate system), maps also
 *   `projection` and `path`
 * - `update`: the layer is drawn into the elements of the draw before, the
 *   elements of the others are removed before they are drawn again, see
 *   comp/facet.js
 * - `curve`: the type uses the `curve` of the mark
 * - `coords`: the coordinate systems of the type, all if it is not given
 * - `defaults`: the default props of the marks of the type, written with or
 *   without the prefix of the coordinate system ("line" is
 *   "cartesian:line"), an object or a function of the props of the mark,
 *   see marks/defaults.js and utils/normalize.js
 */
// the mark types of polar plots and of maps are loaded with the first one,
// until then they are known by their names, e.g. to validateDef, see
// coords/polar.js and coords/geo.js
const later = (coord, charts) => (name, parts) => [`${coord}:${name}`, {
    ...parts,
    coords: [coord],
    update: true,
    marks() { throw new Error(`the mark type '${coord}:${name}' is one of ${charts}, of "coord": "${coord}"`); },
}];
const polar = later('polar', 'polar charts');
const geo = later('geo', 'maps');
const loadedLater = Object.fromEntries([
    polar('line', { curve: true }), polar('area', { curve: true }), polar('arc'), polar('circle'), polar('text'),
    geo('base'), geo('region'), geo('circle'), geo('text'), geo('mesh'),
]);

const markTypes = { ...elements, ...cartesian, ...loadedLater, ...annotations };
Object.entries(defaults).forEach(([name, d]) => markTypes[name].defaults = d);

// the types of the package get the context of the facet with its store, the
// ones of a page the context with the store of the mark types, see
// marks/public.js; a type of the package under another name is itself
const builtIn = new WeakSet(Object.values(markTypes));
const registerMarkType = (name, type) => {
    markTypes[name] = builtIn.has(type) || typeof type?.marks != 'function' ? type : publicType(type);
};
