// the PNG of the tests in jsdom, which has no canvas: a test file mocks
// the raster with this module, `vi.mock('@/utils/raster.js', () =>
// import('./helpers/raster.js'))`; the copy of the chart which is drawn
// (the last one of the page, see placeNear of utils/export.js), the width
// of its container, the scale and the svg are kept in `screenshot`
export const screenshot = { copy: null, width: null, scale: null, svg: null };

export const rasterize = async options => {
    const node = [...document.querySelectorAll('.vis')].at(-1);
    screenshot.copy = node?.cloneNode(true) ?? null;
    screenshot.width = node?.parentElement.style.width ?? null;
    screenshot.scale = options.scale;
    screenshot.svg = options.svg;
    return new Blob(['png'], { type: 'image/png' });
};
