// the values of the keys of a definition which the engine uses when the
// definition has none, by their place in it, e.g. a facet 400 pixels high
// (`height`): the `default`s of the schema (src/schema/definition.js and
// so the Default column of docs/reference.md) and of the code, written only
// here. No imports: scripts/schema.js reads the schema with node.
//
// The other defaults of the schema describe what the engine does without
// the key (e.g. `hover.box`: a box unless it is false), the default props
// of the mark types are in marks/defaults.js, the defaults of the parts of a
// chart which a page can set in utils/defaults.js (they start with the ones
// here), the styles in styles.css.
export const defaults = {
    height: 400,
    locale: { base: 'de' },
    hover: { radius: 30 },
    axis: { padding: 3, title: { gap: 8 } },
    legend: { size: 240 },
    mark: { curve: 'linear' },
    geo: { key: 'id', name: 'name', projection: { type: 'mercator' } },
    transform: { min: 1, seed: 0, scale: 100, offset: 1, year: 2020, method: 'linear', degree: 2 },
};
