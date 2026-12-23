// a map, the features of the geometry of the definition in a projection, the
// rows are joined to them by the dim `join` of the geometry. The
// projection, the hover and the mark types (geo:region,
// ...), with d3-geo, are loaded with the first map, see coords/geo-map.js
// and loadCoord of coords/index.js.

import { lazy } from '@/utils/lazy';
import { continuous } from '@/utils/data';
import { refNames } from '@/utils/expr';
import { refDim } from '@/utils/channels';
import { markTypes } from '@/marks';

// the dim of the regions, its values are the keys of the features
const joinOf = store => store.def.geo?.join;

// the names of the projections (`geo.projection.type`), e.g. for validateDef
export const projectionNames = [
    'albers', 'albersUsa', 'azimuthalEqualArea', 'azimuthalEquidistant', 'conicConformal',
    'conicEqualArea', 'conicEquidistant', 'equalEarth', 'equirectangular', 'gnomonic', 'identity',
    'mercator', 'naturalEarth1', 'orthographic', 'stereographic', 'transverseMercator',
];

export default {
    ranges: {},
    axis: {},
    positions: [],
    dims: (width, height) => ({ width, height }),
    // the regions, the values of the hover are the first numeric dim with a
    // hover, of a panel (its `marks`) the first one its marks use, else
    // one no marks of other panels use, else e.g. the one of the plot beside it
    names(store, marks) {
        const h = joinOf(store);
        const all = store.dimNamesWithKey('hover').filter(n => n != h && continuous(store.dim(n)));
        const uses = list => new Set(list.flatMap(p => refNames(p.props ?? {}).map(refDim)));
        const own = uses(marks ?? []), others = uses(marks ? store.def.marks.filter(p => !marks.includes(p)) : []);
        const v = all.find(n => own.has(n)) ?? all.find(n => !others.has(n)) ?? all[0];
        return { ...(h ? { h } : {}), ...(v ? { v } : {}) };
    },
    axes: () => {},
    // a text or a circle at `lon` and `lat`, e.g. of a city
    load: () => lazy.geoMap().then(m => {
        Object.assign(markTypes, m.markTypes);
        return m;
    }),
};
