export { coordOf, kindOf, ofCoord };

// the parts of the name of a mark type: its coordinate system (`svg` of the
// elements of every one, `annotation` of the annotations) and its kind, e.g.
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
