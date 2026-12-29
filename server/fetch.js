// the requests of the charts of a public server: a definition names the urls
// of its data, so anyone can make the server load one. Only files of the
// public internet are loaded: http(s) at the usual ports, of a public
// address of IPv4, checked at the connection (so a name can not point
// elsewhere after the check), also of every redirect, with limits of the
// size and the time. No headers of the page or the server go along.
import http from 'node:http';
import https from 'node:https';
import { lookup as resolve } from 'node:dns';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';
import { createBudget, createDay, DayUsed, kB, tooLarge } from './limits.js';

// the addresses which are not of the public internet (IANA, special purpose)
const special = ['0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8', '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.0.2.0/24',
    '192.88.99.0/24', '192.168.0.0/16', '198.18.0.0/15', '198.51.100.0/24', '203.0.113.0/24', '224.0.0.0/4', '240.0.0.0/4'];

const decoders = { gzip: createGunzip, 'x-gzip': createGunzip, deflate: createInflate, br: createBrotliDecompress };

/**
 * `load(url, budget)` is the Response of a url, an error if it is not
 * allowed or too large. `deny` are more addresses (of IPv4, also ranges) and
 * names (with the ones below them), e.g. the ones of the server itself: its
 * other sites may let it in. `size` are the bytes of a file at most, of the
 * wire and unpacked, `day` the ones of all files of a day and `budget` the ones
 * of a chart (server/limits.js), `timeout` in ms. `lookup` is the one of node:dns
 * and `ports` the allowed ones, for the tests.
 */
export const createFetch = ({ deny = [], size = 512*kB, day = createDay(), timeout = 10000, redirects = 3, lookup = resolve, ports = ['', '80', '443'], blocked = special } = {}) => {
    const list = new BlockList();
    const names = [];
    [...blocked, ...deny].map(d => d.trim().toLowerCase()).filter(Boolean).forEach(d => {
        const [address, bits] = d.split('/');
        if (isIP(address) == 4)
            list.addSubnet(address, Number(bits ?? 32), 'ipv4');
        else if (/^\*?\.?[a-z0-9-]+(\.[a-z0-9-]+)*$/.test(d) && !/^[\d.]+$/.test(d))
            names.push(d.replace(/^\*?\.?/, ''));
        else
            throw new Error(`${d} is no address of IPv4, no range of them and no name`);
    });
    const refused = message => Object.assign(new Error(message), { refused: true });
    const allowed = address => isIP(address) == 4 && !list.check(address, 'ipv4');

    // the address of a name, the connection uses this one
    const publicLookup = (name, options, callback) => lookup(name, { family: 4, all: true }, (error, found) => {
        if (error)
            return callback(error);
        const address = found.map(f => f.address).find(allowed);
        if (!address)
            return callback(refused(`${name} is no address of the public internet`));
        options.all ? callback(null, [{ address, family: 4 }]) : callback(null, address, 4);
    });

    const check = url => {
        if (!['http:', 'https:'].includes(url.protocol))
            throw refused(`only http and https urls are loaded, not ${url.protocol}`);
        if (!ports.includes(url.port))
            throw refused(`only the ports 80 and 443 are loaded, not ${url.port}`);
        if (url.username || url.password)
            throw refused('an url with a password is not loaded');
        // (the name of an address is not looked up)
        const host = url.hostname.replace(/^\[|\]$/g, '');
        if (isIP(host) && !allowed(host))
            throw refused(`${host} is no address of the public internet`);
        const name = host.toLowerCase().replace(/\.$/, '');
        if (names.some(n => name == n || name.endsWith(`.${n}`)))
            throw refused(`${host} is not loaded by this server`);
    };

    // the error of a limit, kept for the answer of the server
    const stop = (budget, error) => {
        // (a used up day is the answer, whatever else was too large)
        if (!budget.stopped || error instanceof DayUsed)
            budget.stopped = error;
        return error;
    };

    const request = (url, budget, signal) => new Promise((resolve, reject) => {
        const get = (url.protocol == 'https:' ? https : http).request;
        const sent = get(url, {
            method: 'GET', agent: false, family: 4, lookup: publicLookup, signal,
            headers: { 'User-Agent': 'gen-vis-server', Accept: '*/*', 'Accept-Encoding': 'gzip, deflate, br' },
        }, response => {
            const { statusCode, headers } = response;
            // (the bodies as they arrive, so also the ones which are stopped or fail)
            const count = bytes => {
                day.add(bytes);
                budget.wire += bytes;
                budget.loaded.set(url.hostname, (budget.loaded.get(url.hostname) ?? 0) + bytes);
            };
            count(0);
            if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
                response.destroy();
                return resolve({ location: headers.location });
            }
            const decoder = decoders[headers['content-encoding']]?.();
            const parts = [];
            const fail = error => {
                response.destroy();
                decoder?.destroy();
                reject(error);
            };
            let wire = 0, unpacked = 0;
            // `more` bytes of the wire are announced, false if a limit is reached
            const within = (more = 0) => {
                const error = day.used() > day.limit ? new DayUsed(day.limit)
                    : Math.max(wire + more, unpacked) > size ? refused(tooLarge(`${url.href} is`, size))
                    : Math.max(budget.wire + more, budget.unpacked) > budget.most ? refused(tooLarge('the files of the chart are together', budget.most)) : null;
                if (error)
                    fail(stop(budget, error));
                return !error;
            };
            response.on('error', fail);
            if (!within(Number(headers['content-length']) || 0))
                return;
            response.on('data', part => {
                wire += part.length;
                count(part.length);
                within();
            });
            const body = decoder ? response.pipe(decoder) : response;
            if (decoder)
                decoder.on('error', fail);
            body.on('data', part => {
                // (the bytes as they are used, a small file can be a large one packed)
                unpacked += part.length;
                budget.unpacked += part.length;
                if (within())
                    parts.push(part);
            });
            body.on('end', () => resolve({ response: new Response([204, 205, 304].includes(statusCode) ? null : Buffer.concat(parts), {
                status: statusCode < 200 ? 502 : statusCode, headers: { 'Content-Type': headers['content-type'] ?? 'application/octet-stream' },
            }) }));
        });
        sent.on('error', reject);
        sent.end();
    });

    return async (text, budget = createBudget()) => {
        const signal = AbortSignal.timeout(timeout);
        let url = new URL(text);
        for (let i = 0; i <= redirects; i++) {
            check(url);
            // (a chart which is refused anyway loads no more files)
            if (budget.stopped)
                throw budget.stopped;
            if (day.used() >= day.limit)
                throw stop(budget, new DayUsed(day.limit));
            const { response, location } = await request(url, budget, signal).catch(error => {
                throw signal.aborted && !budget.stopped ? refused(`${url.href} was not loaded in ${timeout/1000} s`) : error;
            });
            if (response)
                return response;
            url = new URL(location, url);
        }
        throw refused(`${text} has more than ${redirects} redirects`);
    };
};
