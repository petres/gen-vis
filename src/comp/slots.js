export { slotPart, keepIf };

import { slotNodes, takeRange } from "@/comp/html";

// an element which is `wanted`, the one before or a new one, removed otherwise
const keepIf = (node, wanted, make) => {
    if (wanted)
        return node ?? make();
    node?.remove();
    return null;
};

// the same props of a slot, its content is drawn again otherwise
const sameProps = (a, b) => a && b && Object.keys(a).length == Object.keys(b).length
    && Object.keys(a).every(k => a[k] === b[k]);

// the content of a slot in `parent` before `before`, drawn again if the
// slot or its props change, see docs/usage.md "Events and slots". Its nodes are
// the ones from its first to its last, also the ones which the slot adds
// between them later, e.g. Vue (see vue-adapter.js), they are removed
// together, see takeRange
const slotPart = () => {
    let first = null, last = null, fn = null, props = null;
    const remove = () => {
        if (first)
            takeRange(first, last);
        first = last = null;
    };
    return {
        draw(parent, slot, next, before = null) {
            if (slot === fn && sameProps(props, next)) {
                if (first && (first.parentNode !== parent || last.nextSibling !== before))
                    parent.insertBefore(takeRange(first, last), before);
                return;
            }
            remove();
            fn = slot;
            props = next;
            const nodes = slotNodes(slot(next));
            nodes.forEach(n => parent.insertBefore(n, before));
            first = nodes[0] ?? null;
            last = nodes.at(-1) ?? null;
        },
        clear() {
            remove();
            fn = props = null;
        },
    };
};
