export { markTypes, registerMarkType, markType, shortNames };

import elements from "@/marks/elements";
import cartesian from "@/marks/cartesian";
import geo from "@/marks/geo";
import annotations from "@/marks/annotations";
import { defaults } from "@/marks/defaults";
import { publicType } from "@/marks/public";
import { coordOf, kindOf } from "@/marks/names";
import { markAliases, typeOf } from "@/utils/language";
import { resolveType } from "@/utils/normalize";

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
 * - `filled`: its marks are areas filled with the color of their category,
 *   e.g. bars, not lines or points, see markType
 * - `defaults`: the default props of the marks of the type, written with or
 *   without the prefix of the coordinate system ("line" is
 *   "cartesian:line"), an object or a function of the props of the mark,
 *   see marks/defaults.js and utils/normalize.js
 */
// the mark types of polar plots are loaded with the first one, until then
// they are known by their names, e.g. to validateDef, see coords/polar.js
const later = (name, parts) => ({
    ...parts,
    coords: ['polar'],
    update: true,
    marks() { throw new Error(`the mark type '${name}' is one of polar charts, of "coord": "polar"`); },
});
const polar = {
    'polar:line': later('polar:line', { curve: true }),
    'polar:area': later('polar:area', { curve: true, filled: true }),
    'polar:arc': later('polar:arc', { filled: true }),
    'polar:circle': later('polar:circle'),
    'polar:text': later('polar:text'),
};

const markTypes = { ...elements, ...cartesian, ...polar, ...geo, ...annotations };
Object.entries(defaults).forEach(([name, d]) => markTypes[name].defaults = d);

// the types of the package get the context of the facet with its store, the
// ones of a page the context with the store of the mark types, see
// marks/public.js; a type of the package under another name is itself
const builtIn = new WeakSet(Object.values(markTypes));
const registerMarkType = (name, type) => {
    markTypes[name] = builtIn.has(type) || typeof type?.marks != 'function' ? type : publicType(type);
};

// the type is one of the coordinate system `coord`
const ofCoord = (name, coord) => !markTypes[name].coords || markTypes[name].coords.includes(coord);

/**
 * A mark type by its name, also as written in a definition of the
 * coordinate system `coord` (a kind, e.g. "bar", or a name of 5.0, e.g.
 * "cell"): its full `name`, its coordinate system (`coord`, `svg` of the
 * elements of every one, `annotation` of the annotations), its `kind` and
 * whether its marks are filled areas (`filled`), e.g. the bars, areas, arcs,
 * regions and rects, for the colors of a house style; undefined of an
 * unknown type.
 */
const markType = (written, coord = 'cartesian') => {
    const typed = typeOf(written, coord);
    const name = Object.hasOwn(markTypes, typed) ? typed : resolveType(written, coord, markTypes);
    return name === undefined ? undefined : { name, coord: coordOf(name), kind: kindOf(name), filled: markTypes[name].filled === true };
};

// the names of the mark types of the coordinate system `coord` without it,
// its kinds and the names of 5.0, e.g. "line" and "point", no annotations
const shortNames = coord => [...new Set([...Object.keys(markTypes).filter(t => coordOf(t) != 'annotation' && ofCoord(t, coord)).map(kindOf), ...markAliases])];
