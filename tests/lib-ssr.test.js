// @vitest-environment node
// the browser module imported outside a browser (e.g. the rendering of a page on a server)
import { test, expect } from 'vitest';

test('the browser module is imported without a window', async () => {
    expect(globalThis.window).toBeUndefined();
    const lib = await import('@/lib.js');
    expect(typeof lib.createGenVis).toBe('function');
});
