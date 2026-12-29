// the limits of what the server loads: of a file, of all files of a chart and
// of all charts of a day, see "The limits" of server/README.md. A kB is
// 1024 bytes, a MB 1024 kB
export const kB = 1024, MB = 1024*kB;

const text = bytes => bytes >= MB ? `${Number((bytes/MB).toFixed(1))} MB` : `${Number((bytes/kB).toFixed(1))} kB`;

// the way out of a chart which is too large for this server (--allow-net: its data may be a url)
const local = 'draw it on your own computer, it has no such limit: npx -y @preschen/gen-vis@6 export def.json chart.svg --allow-net';

/** The message of something (`what`, e.g. "the definition is") of more than `most` bytes. */
export const tooLarge = (what, most) => `${what} too large, at most ${text(most)} unpacked; ${local}`;

/** The bytes of the day are used up, a 429. */
export class DayUsed extends Error {
    constructor(limit) {
        super(`this server has loaded its ${text(limit)} of the day (of UTC); a definition with its data in it is still drawn, or ${local}`);
    }
}

/**
 * The bytes all charts together load in a day of UTC, at most `limit`: `add(bytes)`,
 * `used()`, `seconds()` to its end. Only in memory, a new server begins at 0.
 */
export const createDay = (limit = Infinity, now = Date.now) => {
    const length = 24*3600*1000;
    let day = null, bytes = 0;
    const used = () => {
        const today = Math.floor(now()/length);
        if (today != day) {
            day = today;
            bytes = 0;
        }
        return bytes;
    };
    return { limit, used, add: n => { bytes = used() + n; }, seconds: () => Math.ceil((length - now()%length)/1000) };
};

/**
 * The bytes of the files of a chart, at most `most`: of the `wire` and
 * `unpacked`, both are counted. `loaded` are the ones of the wire by host, for
 * the log, `stopped` is the error of the limit which was reached (the page of
 * a chart knows only that a file is missing).
 */
export const createBudget = (most = Infinity, loaded = new Map()) => ({ most, loaded, wire: 0, unpacked: 0, stopped: null });

/** The hosts of a request and their bytes for the log, no more of the urls: they are the ones of someone. */
export const hostsOf = loaded => loaded.size ? `, loaded ${[...loaded].map(([host, bytes]) => `${host} ${Math.ceil(bytes/kB)} kB`).join(', ')}` : '';
