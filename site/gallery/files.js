// the files of data/ a definition of the gallery needs: the definition, its
// parents (and theirs), the data of the definition, of its marks (also the
// ones of its panels) and its transforms (lookups) and the geometry of a
// map, as paths relative to
// data/, see the plugin gallery-data of vite.config.js and tests/site.test.js;
// the url of a parent is relative to the definition naming it, the data and
// the geometry of a parent are relative to the loaded definition (the one of
// the gallery), see "Parents and mixins" of docs/definition.md
import { readFileSync } from 'node:fs';
import path from 'node:path';

const isUrl = v => typeof v == 'string' && !/^[a-z]+:/.test(v) && !v.includes('{');

export const galleryFiles = (dataDir, files) => {
    const found = new Set();
    const seen = new Set();
    // `base`: the directory of the loaded definition, of its urls of data
    const add = (file, base) => {
        const rel = file.split(path.sep).join('/');
        if (seen.has(`${rel}|${base}`))
            return;
        seen.add(`${rel}|${base}`);
        found.add(rel);
        if (!rel.endsWith('.json'))
            return;
        let def;
        try {
            def = JSON.parse(readFileSync(path.join(dataDir, rel), 'utf8'));
        } catch {
            return;
        }
        if (!def || typeof def != 'object' || Array.isArray(def) || def.type)
            return;
        const dir = base ?? path.posix.dirname(rel);
        const relative = (from, p) => path.posix.normalize(path.posix.join(from, p));
        [def.parent ?? []].flat().filter(isUrl).forEach(p => add(relative(path.posix.dirname(rel), p), dir));
        const marks = [def.marks ?? [], ...[def.panels ?? []].flat().map(p => p?.marks ?? [])].flat();
        [def.data, def.geo?.data, ...[def.transform ?? []].flat().map(t => t?.data), ...marks.map(m => m?.data)]
            .filter(isUrl).forEach(p => add(relative(dir, p), dir));
    };
    files.forEach(f => add(f));
    return [...found].sort();
};
