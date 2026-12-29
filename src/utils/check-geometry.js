// the geometry of the map of a definition for the check of its keys, see
// checkMapKeys of utils/validate.js; the features and their keys are the ones
// of the draw (utils/geo.js, loaded with the first map)
export { loadGeometry };

import { resolve, namesOf } from '@/utils/resolve';
import { featureByKey, geoFeatures, geoKey, leftOut } from '@/utils/geo';
import { isObject } from '@/utils/values';

const coordName = c => isObject(c) ? c.type : c;

/**
 * The geometry of a (merged) definition for `validateDef(def, rows, {
 * geometry })`: `load(url)` resolves to the text of its url (`geo.data`, as
 * written, e.g. relative), a geometry in the definition needs none. Null if
 * the definition draws no map (with the defaults of its globals) or joins no rows to it.
 */
const loadGeometry = async (def, load) => {
    const { geo, coord, panels } = resolve(def, namesOf(def));
    if (!isObject(geo) || typeof geo.join != 'string' || ![coord, ...(Array.isArray(panels) ? panels.map(p => p?.coord) : [])].some(c => coordName(c) == 'geo'))
        return null;
    const { data } = geo;
    // (an expression which is not one of the globals has no url)
    if (!isObject(data) && (typeof data != 'string' || /^[=@]/.test(data)))
        return null;
    let json = data;
    if (typeof data == 'string') {
        const text = await load(data);
        try {
            json = JSON.parse(text);
        } catch (error) {
            throw new Error(`invalid JSON: ${error.message}`);
        }
    }
    const kept = new Map();
    // the features of the part `geo` of the definition (another one of a
    // control has other keys), null of another geometry
    const of = part => {
        if (JSON.stringify(part.data) != JSON.stringify(data))
            return null;
        const id = JSON.stringify([part.object, part.key, part.include, part.exclude]);
        if (!kept.has(id)) {
            const key = geoKey(part.key ?? 'id'), left = leftOut(part);
            const features = geoFeatures(json, part.object).filter(f => !left(key(f)));
            const byKey = new Map(features.map(f => [key(f), f]));
            kept.set(id, {
                has: k => Boolean(featureByKey({ byKey }, k)),
                left,
                keys: [...byKey.keys()].filter(k => k !== null),
                // the key which has the most of the values, none of them is undefined
                keyOf(values) {
                    const names = new Set(['id', ...features.flatMap(f => Object.keys(f.properties ?? {}))]);
                    const counts = [...names].map(n => {
                        const own = new Set(features.map(geoKey(n)));
                        return [n, values.filter(v => own.has(v)).length];
                    }).sort((a, b) => b[1] - a[1]);
                    return counts[0][1] > 0 ? counts[0][0] : undefined;
                },
            });
        }
        return kept.get(id);
    };
    of(geo); // (an object the TopoJSON has not is an error now)
    return { of };
};
