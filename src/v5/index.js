// the part `v5`: the definitions of gen-vis 5 read as the ones of 6, in
// memory (see resolveParents of utils/load.js), loaded with the first file
// of 5 of a page; the rules are the ones of `gen-vis migrate`, see rules.js.
// gen-vis 7 removes it, the CLI keeps migrating.
export { readPart, readChart };

import { migrate, withoutLegends, withLocale5, withClosedCategories, withRowHeaders5, withAnnotationMarks } from '@/v5/rules';

// a file (a part) of 5 as one of 6, its $schema stays the one of 5, so the
// merged definition of a chart of 5 is known as one, e.g. to the check
const readPart = def => {
    const { def: read } = migrate(def, { annotations: false });
    if (def.$schema !== undefined)
        read.$schema = def.$schema;
    return read;
};

// the merged definition of a chart of 5 (its file is of 5) with the defaults
// of 5: no legend of a dim without one, see withoutLegends, the locale de,
// see withLocale5, the listed categories all of them, see withClosedCategories,
// the titles of the rows right of them, see withRowHeaders5, the annotations
// as marks, see withAnnotationMarks
const readChart = def => withAnnotationMarks(withRowHeaders5(withClosedCategories(withLocale5(withoutLegends(def)))));
