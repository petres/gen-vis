// the module of the browser (dist-lib/esm/gen-vis.js), see docs/usage.md, the
// component of the Vue of the page is vuePlugin(Vue) or createVueComponent(Vue)
// of the module of the Vue adapter (dist-lib/esm/vue-adapter.js)
export { createGenVis, mountGenVisElement, mountGenVisByClass, unmountGenVisElement, registerMarkType, markType, registerCoord, registerScheme, registerDefaults, registerCompressors, perRow, perGroup } from '@/index.js';
import { mountGenVisElement, mountGenVisByClass, unmountGenVisElement } from '@/index.js';

// the globals of a page without a bundler; an import outside a browser (e.g. the
// rendering of a page on a server) has no window
if (typeof window !== 'undefined')
    Object.assign(window, { mountGenVisElement, mountGenVisByClass, unmountGenVisElement });
