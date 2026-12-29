// the workers of the server, browsers (or the threads of the check): each
// one draws one chart at a time, the next requests wait, at most `waiting` of
// them and `patience` ms. A worker is a new one after `charts` charts, and
// after it ended (e.g. of a chart which needs all memory)
import { createExporter } from '../bin/export.js';

export class Busy extends Error {}

const offline = ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND', '--disable-background-networking',
    '--disable-component-update', '--disable-default-apps', '--disable-sync', '--no-pings', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'];

// a browser, it has no network of its own: every request of a page is answered
// by the exporter, what is left goes to a proxy which does not exist
export const browserOf = options => load => createExporter({ ...options, args: offline, allowNet: load });

/**
 * A pool of workers `{ draw(...args), close() }`, `create(load)` makes one,
 * `load(url, budget)` is the one of server/fetch.js, the first argument of `draw`
 * of the pool is the budget of the chart (server/limits.js).
 */
export const createPool = ({ create, workers = 2, waiting = 20, patience = 15000, charts = 300, load }) => {
    const queue = [];
    const busy = () => new Busy('the server draws many charts now, try it again in a moment');
    let closed = false;
    const all = Array.from({ length: workers }, () => ({ busy: false, count: 0, drawer: null, budget: null }));

    const end = async worker => {
        const old = worker.drawer;
        worker.drawer = null;
        worker.count = 0;
        await old?.close().catch(() => {});
    };
    const started = async worker => worker.drawer ??= await create(url => load(url, worker.budget));
    const run = async (worker, { budget, args, resolve, reject }) => {
        worker.busy = true;
        worker.budget = budget;
        try {
            resolve(await (await started(worker)).draw(...args));
        } catch (error) {
            reject(error);
            if (error.ended || /the browser (closed|ended)|did not start/.test(error.message))
                await end(worker);
        }
        if (++worker.count >= charts)
            await end(worker);
        worker.busy = false;
        next();
    };
    const next = () => {
        const worker = !closed && queue.length && all.find(w => !w.busy);
        if (worker)
            run(worker, queue.shift());
    };
    return {
        // the first worker, an error if it can not start, e.g. without a sandbox
        start: () => started(all[0]).then(() => {}),
        draw: (budget, ...args) => new Promise((resolve, reject) => {
            if (closed || queue.length >= waiting)
                return reject(busy());
            const asked = { budget, args, resolve, reject };
            const late = setTimeout(() => {
                const i = queue.indexOf(asked);
                if (i >= 0) {
                    queue.splice(i, 1);
                    reject(busy());
                }
            }, patience);
            late.unref();
            queue.push(asked);
            next();
        }),
        close: async () => {
            closed = true;
            queue.splice(0).forEach(({ reject }) => reject(new Busy('the server ends')));
            await Promise.all(all.map(end));
        },
    };
};
