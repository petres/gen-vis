// the check of a definition (gen-vis check, bin/check.js) in a thread of its
// own: a definition of anyone may compute without end, the thread is ended
// then. It has no network, its files come from `load` (server/fetch.js)
import { Worker } from 'node:worker_threads';

/** A worker of server/pool.js: `draw({ def, baseUrl } or { defUrl })` resolves to the findings, see bin/check.js. `timeout` is the one of a check, `start` of the start. */
export const createThread = async ({ load, timeout = 10000, start = 10000 }) => {
    const thread = new Worker(new URL('./check-thread.js', import.meta.url), { resourceLimits: { maxOldGenerationSizeMb: 384 }, env: {}, stdout: false });
    const ended = message => Object.assign(new Error(message), { ended: true });
    let settle = null;
    let failed = null;
    const fail = error => {
        failed = error;
        settle?.reject(error);
    };
    thread.on('error', error => fail(ended(error.code == 'ERR_WORKER_OUT_OF_MEMORY' ? 'the check needs too much memory' : `the check ended: ${error.message}`)));
    thread.on('exit', () => fail(failed ?? ended('the check ended')));
    thread.on('message', async m => {
        if (m.url === undefined)
            return settle?.resolve(m);
        let answer;
        try {
            const response = await load(m.url);
            answer = response.ok ? { bytes: new Uint8Array(await response.arrayBuffer()) } : { error: `Could not load '${m.url}': ${response.status}` };
        } catch (error) {
            answer = { error: `Could not load '${m.url}': ${error.message}` };
        }
        thread.postMessage({ id: m.id, ...answer });
    });
    const ask = (message, limit = timeout) => {
        let timer;
        return new Promise((resolve, reject) => {
            if (failed)
                return reject(failed);
            settle = { resolve, reject };
            timer = setTimeout(() => {
                thread.terminate();
                reject(ended(`the definition was not checked in ${limit/1000} s`));
            }, limit);
            if (message)
                thread.postMessage(message);
        }).finally(() => {
            clearTimeout(timer);
            settle = null;
        });
    };
    // (its first message is that it is ready, or why it is not)
    const { error } = await ask(null, start);
    if (error)
        throw new Error(`the check did not start: ${error}`);
    return {
        draw: async asked => (await ask(asked)).findings,
        close: () => thread.terminate(),
    };
};
