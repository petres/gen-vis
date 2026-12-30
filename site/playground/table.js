// the worker of the playground (worker.js) as functions of promises
export { readTable, checkDefinition };

let worker = null;
let last = 0;
const waiting = new Map();

const start = () => {
    worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data: { id, result, error } }) => {
        const { resolve, reject } = waiting.get(id);
        waiting.delete(id);
        error === undefined ? resolve(result) : reject(new Error(error));
    };
    // e.g. out of memory: the next task starts a new one
    worker.onerror = event => {
        worker.terminate();
        worker = null;
        waiting.forEach(({ reject }) => reject(new Error(event.message || 'the data could not be read')));
        waiting.clear();
    };
};

const run = (task, ...args) => new Promise((resolve, reject) => {
    if (!worker)
        start();
    waiting.set(++last, { resolve, reject });
    // (a copy without the proxies of vue)
    worker.postMessage({ id: last, task, args: JSON.parse(JSON.stringify(args)) });
});

/** `{ columns, rows, head }` of a source `{ url, format }` or `{ rows }`, see profileOf. */
const readTable = source => run('read', source);
/** The warnings of a merged definition with the rows of its source, if there is one. */
const checkDefinition = (def, source = null) => run('check', def, source);
