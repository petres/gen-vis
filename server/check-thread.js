// the thread of server/check.js
import { parentPort } from 'node:worker_threads';
import { createChecker } from '../bin/check.js';

// the url of a definition without one
const nowhere = 'http://definition.invalid/';

const waiting = new Map();
let last = 0;
const load = async url => {
    if (url.startsWith(nowhere))
        throw new Error(`'${url.slice(nowhere.length)}' is relative to nothing: the parameter base is the url it is relative to, or put the data into the definition ("data": [{...}, ...])`);
    if (url.startsWith('data:'))
        return new Uint8Array(await (await fetch(url)).arrayBuffer());
    const id = ++last;
    const answer = new Promise(resolve => waiting.set(id, resolve));
    parentPort.postMessage({ id, url });
    const { bytes, error } = await answer;
    if (error)
        throw new Error(error);
    return bytes;
};

// (the package writes warnings to the console, they are findings too)
console.warn = () => {};
let checker;
const findings = async ({ def, defUrl, baseUrl }) => {
    try {
        let raw = def;
        if (defUrl) {
            const text = new TextDecoder().decode(await load(defUrl));
            try {
                raw = JSON.parse(text);
            } catch (error) {
                throw new Error(`invalid JSON: ${error.message}`);
            }
        }
        return (await checker.checkDef(raw, defUrl ?? baseUrl ?? nowhere, load)).findings;
    } catch (error) {
        return [{ severity: 'error', path: null, pointer: null, message: error.message.replaceAll(`'${nowhere}'`, 'the definition') }];
    }
};

parentPort.on('message', async m => {
    if (m.id === undefined)
        return parentPort.postMessage({ findings: await findings(m) });
    waiting.get(m.id)?.(m);
    waiting.delete(m.id);
});
createChecker().then(c => {
    checker = c;
    parentPort.postMessage({ ready: true });
}, error => parentPort.postMessage({ error: error.message }));
