export { coordOf, kindOf, ofCoord, markAliases, typeOf, panelCoord, dimsCoord };

// the parts of the name of a mark type: its coordinate system (`svg` of the
// elements of every one) and its kind, e.g.
// "cartesian" and "line" of "cartesian:line"; a name without a coordinate
// system is a kind, e.g. "line" as written, see markType of marks/index.js
const coordOf = name => {
    const i = String(name).indexOf(':');
    return i < 0 ? undefined : String(name).slice(0, i);
};
const kindOf = name => String(name).slice(String(name).indexOf(':') + 1);

// the type `name` of the mark types `types` is one of the coordinate system
// `coord` (all without `coords`, see marks/index.js)
const ofCoord = (types, name, coord) => !types[name].coords || types[name].coords.includes(coord);

// the names of marks of 5.0 which are no kind of a mark type, see typeOf
const markAliases = ['point', 'label', 'cell', 'tick'];

// the full name of a mark type of a coordinate system, e.g. "cartesian:bar"
// of "bar", the ones of svg elements and the aliases of 5.0
const typeOf = (type, coord) => {
    if (typeof type != 'string')
        return type;
    if (coordOf(type) !== undefined)
        return type;
    if (type == 'point')
        return coord == 'polar' ? 'polar:circle' : coord == 'geo' ? 'geo:circle' : 'svg:circle';
    if (type == 'label' || type == 'text')
        return coord == 'polar' ? 'polar:text' : coord == 'geo' ? 'geo:text' : 'svg:text';
    if (type == 'cell')
        return 'svg:rect';
    // a short rule across the band of a categorical position, see tickOf
    if (type == 'tick')
        return 'cartesian:rule';
    // (a rule of a polar chart is a spoke or a circle, a rect always one of x and y)
    if (['line', 'area', 'bar', 'rule', 'rect'].includes(type))
        return coord == 'polar' && type != 'bar' && type != 'rect' ? `polar:${type}` : `cartesian:${type}`;
    if (type == 'arc')
        return 'polar:arc';
    if (['base', 'region', 'mesh'].includes(type))
        return `geo:${type}`;
    if (type == 'circle')
        return `svg:${type}`;
    return type;
};

// the coordinate system of a panel (its `coord`), of none or without one the
// one of the definition, e.g. of a map beside a plot
const panelCoord = (def, panel) => panel?.coord ?? def.coord ?? 'cartesian';
// the one of the dims of a definition with the panels `panels`: the axes of
// x and y are the ones of the plots beside maps
const dimsCoord = (def, panels) => {
    const names = (panels ?? []).map(p => panelCoord(def, p));
    return names.length > 0 ? names.find(n => n != 'geo') ?? 'geo' : panelCoord(def);
};
