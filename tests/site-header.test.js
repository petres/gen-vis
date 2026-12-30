// the line at the top of the pages of the site as they are built
// (site/components/SiteHeader.vue): the menu and the switch of the theme
import { describe, test, expect } from 'vitest';
import { browser, openSite } from './browser.js';

// (the theme of <html> when the body begins, before anything is painted)
const before = `new MutationObserver((_, o) => { if (document.body) { window.first = document.documentElement.classList.contains('gen-vis-dark'); o.disconnect(); } }).observe(document, { childList: true, subtree: true });`;
const ready = async p => {
    for (let i = 0; i < 100 && !await p.run(() => !!document.querySelector('.theme-switch')); i++)
        await new Promise(r => setTimeout(r, 50));
};
const state = p => p.run(() => ({ dark: document.documentElement.classList.contains('gen-vis-dark'), name: document.querySelector('.theme-switch').getAttribute('aria-label') }));
const press = async (p, key, code, text) => {
    await p.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: code, ...(text ? { text } : {}) });
    await p.send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: code });
};

describe.skipIf(!browser)('the menu', () => {
    test.each(['index', 'gallery', 'guide', 'playground', 'examples'])('of %s has the switch at its right end, the choice is kept', async page => {
        const p = await openSite(`${page}.html`, { width: 1280, height: 900, before });
        try {
            await p.send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: 'light' }] });
            await ready(p);
            for (const width of [1280, 800, 561, 560, 390, 360]) {
                await p.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile: false });
                // (the charts follow the width a moment later)
                for (let i = 0; i < 60 && await p.run(() => document.documentElement.scrollWidth > innerWidth); i++)
                    await new Promise(r => setTimeout(r, 50));
                const { brand, name, button, links, floating, over } = await p.run(() => {
                    const box = s => (({ left, right, top, bottom, width, height }) => ({ left, right, top, bottom, width, height }))(document.querySelector(s).getBoundingClientRect());
                    return { brand: box('.brand'), name: box('.wordmark'), button: box('.brand > button.theme-switch'), links: box('.brand .links'),
                        // (without the texts of the editors for screen readers, far above the page)
                        floating: [...document.querySelectorAll('.page *')].filter(e => getComputedStyle(e).position == 'fixed' && e.getBoundingClientRect().bottom > 0).map(e => e.className),
                        over: document.documentElement.scrollWidth - innerWidth };
                });
                const at = `${page} ${width}`;
                expect(floating, at).toEqual([]);
                expect(over, at).toBeLessThanOrEqual(0);
                // (the icon ends with the page, the button is 7 pixels larger)
                expect(button.right - brand.right, at).toBeCloseTo(7, 0);
                expect(Math.abs((button.top + button.bottom - name.top - name.bottom)/2), at).toBeLessThan(3);
                expect(Math.min(button.width, button.height), at).toBeGreaterThanOrEqual(32);
                // in the line of the name, or the links are the line below
                expect(links.right <= button.left || links.top >= name.bottom, at).toBe(true);
            }
            expect(await state(p)).toEqual({ dark: false, name: 'Dark page' });
            // by the keyboard: after the last link of the menu
            await p.run(() => [...document.querySelectorAll('.links a')].at(-1).focus());
            await press(p, 'Tab', 9);
            expect(await p.run(() => document.activeElement.className)).toBe('theme-switch');
            await press(p, 'Enter', 13, '\r');
            expect(await state(p)).toEqual({ dark: true, name: 'Light page' });
            await p.open(`${page}.html`);
            await ready(p);
            expect(await p.run(() => window.first)).toBe(true);
            expect(await state(p)).toEqual({ dark: true, name: 'Light page' });
            await p.run(() => document.querySelector('.theme-switch').click());
            expect(await state(p)).toEqual({ dark: false, name: 'Dark page' });
        } finally {
            await p.close();
        }
    }, 60000);
});
