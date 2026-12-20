export { coordOf, kindOf };

// the parts of the name of a mark type: its coordinate system (`svg` of the
// elements of every one, `annotation` of the annotations) and its kind, e.g.
// "cartesian" and "line" of "cartesian:line"; a name without a coordinate
// system is a kind, e.g. "line" as written, see markType of marks/index.js
const coordOf = name => {
    const i = String(name).indexOf(':');
    return i < 0 ? undefined : String(name).slice(0, i);
};
const kindOf = name => String(name).slice(String(name).indexOf(':') + 1);
