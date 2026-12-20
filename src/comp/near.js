export { watchNear, whenIdle };

// `fn` when the browser is idle, at the latest after 2 seconds (without
// requestIdleCallback after 100 ms)
const whenIdle = fn => typeof requestIdleCallback == 'function' ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 100);

// the margin of a lazy visualisation (see watchNear), one height of the
// viewport, a string of the prop `lazy` (its numbers without a unit are
// pixels, e.g. "800" of data-lazy) or a number of pixels
const defaultMargin = '100% 0px';
const rootMarginOf = lazy => typeof lazy == 'number' && Number.isFinite(lazy) ? `${lazy}px`
    : typeof lazy == 'string' && lazy.trim() ? lazy.trim().split(/\s+/).map(m => /^-?\d*\.?\d+$/.test(m) ? `${m}px` : m).join(' ')
    : defaultMargin;

/**
 * A lazy visualisation (the prop `lazy`) waits until its `element` is near
 * the viewport (one height of the viewport above or below it, or the margin
 * of `lazy`), then `near()` is called, once. Ahead of it (three heights of
 * the viewport) `ahead()` is called when the browser is idle, e.g. to load
 * its files and data, so it is drawn at once when it comes near. Returns
 * the function which stops waiting, null if it does not wait, e.g. without
 * an IntersectionObserver (old browsers, jsdom) or of `lazy` false.
 */
const watchNear = (element, lazy, { near, ahead }) => {
    if (lazy === false || typeof IntersectionObserver != 'function')
        return null;
    let observer = null, early = null;
    const stopAhead = () => {
        early?.disconnect();
        early = null;
    };
    const stop = () => {
        observer?.disconnect();
        observer = null;
        stopAhead();
    };
    const came = entries => {
        if (entries.some(e => e.isIntersecting)) {
            stop();
            near();
        }
    };
    // a margin the browser refuses is the default one
    try {
        observer = new IntersectionObserver(came, { rootMargin: rootMarginOf(lazy) });
    } catch (e) {
        console.warn(`gen-vis: lazy: the margin '${lazy}' is not one of an IntersectionObserver, e.g. "800px 0px", one height of the viewport is used: ${e.message}`);
        observer = new IntersectionObserver(came, { rootMargin: defaultMargin });
    }
    observer.observe(element);
    early = new IntersectionObserver(entries => {
        if (entries.some(e => e.isIntersecting)) {
            stopAhead();
            whenIdle(ahead);
        }
    }, { rootMargin: '300% 0px' });
    early.observe(element);
    return stop;
};
