// what the playground keeps in this browser: the own files and the own charts
// (definitions), in IndexedDB. Without it (blocked, or a private window of
// some browsers) or if it is full they are kept in the memory of the page,
// `put` tells it. Nothing of it is sent anywhere
export { openStore };

// (github.io has one storage for the pages of all repositories)
const database = 'gen-vis-playground';
const stores = { files: 'name', charts: 'id' };

const done = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

const open = () => new Promise((resolve, reject) => {
    // (a browser which blocks the storage throws or never answers)
    setTimeout(() => reject(new Error('no answer')), 3000);
    const request = indexedDB.open(database, 1);
    request.onupgradeneeded = () => Object.entries(stores).forEach(([name, keyPath]) => request.result.createObjectStore(name, { keyPath }));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
});

/**
 * The store: `files` and `charts` as they were kept, `kept` whether this
 * browser keeps anything, `put(store, value)` resolves to whether the value
 * is kept, `remove(store, key)`, `clear()`.
 */
const openStore = async () => {
    let db = null;
    const read = { files: [], charts: [] };
    try {
        db = await open();
        // a version of another tab deletes or changes it
        db.onversionchange = () => db.close();
        for (const name of Object.keys(stores))
            read[name] = await done(db.transaction(name).objectStore(name).getAll());
    } catch {
        db = null;
    }
    // (a change is kept when its transaction is complete, a full storage aborts it)
    const change = async (names, fn) => {
        if (!db)
            return false;
        try {
            const transaction = db.transaction(names, 'readwrite');
            const complete = new Promise((resolve, reject) => {
                transaction.oncomplete = resolve;
                transaction.onabort = transaction.onerror = () => reject(transaction.error);
            });
            names.forEach(name => fn(transaction.objectStore(name)));
            await complete;
            return true;
        } catch {
            return false;
        }
    };
    return {
        ...read,
        kept: db !== null,
        put: (store, value) => change([store], s => s.put(value)),
        remove: (store, key) => change([store], s => s.delete(key)),
        clear: () => change(Object.keys(stores), s => s.clear()),
    };
};
