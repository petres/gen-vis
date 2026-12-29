// the browsers of the server: each one draws one chart at a time, the next
// requests wait, at most `waiting` of them and `patience` ms. They have no
// network of their own: every request of a page is answered by the exporter,
// what is left goes to a proxy which does not exist. A browser is a new one after
// `charts` charts, and after it ended (e.g. of a chart which needs all memory)
import { createExporter } from '../bin/export.js';

export class Busy extends Error {}

const offline = ['--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--host-resolver-rules=MAP * ~NOTFOUND', '--disable-background-networking',
    '--disable-component-update', '--disable-default-apps', '--disable-sync', '--no-pings', '--force-webrtc-ip-handling-policy=disable_non_proxied_udp'];

export const createPool = ({ workers = 2, waiting = 20, patience = 15000, charts = 300, load, bytes = 50e6, ...exporter }) => {
    const queue = [];
    const busy = () => new Busy('the server draws many charts now, try it again in a moment');
    let closed = false;
    const all = Array.from({ length: workers }, () => ({ busy: false, count: 0, exporter: null, budget: { bytes } }));

    const end = async worker => {
        const old = worker.exporter;
        worker.exporter = null;
        worker.count = 0;
        await old?.close().catch(() => {});
    };
    const started = async worker => worker.exporter ??= await createExporter({ ...exporter, args: offline, allowNet: url => load(url, worker.budget) });
    const run = async (worker, { args, resolve, reject }) => {
        worker.busy = true;
        // (the files of a chart together)
        worker.budget = { bytes };
        try {
            resolve(await (await started(worker)).draw(...args));
        } catch (error) {
            reject(error);
            if (/the browser (closed|ended)|did not start/.test(error.message))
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
        // the first browser, an error if it can not start, e.g. without a sandbox
        start: () => started(all[0]).then(() => {}),
        draw: (...args) => new Promise((resolve, reject) => {
            if (closed || queue.length >= waiting)
                return reject(busy());
            const asked = { args, resolve, reject };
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
