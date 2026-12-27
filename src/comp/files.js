export { createFiles, nameOf };

import { copyImage } from '@/utils/clipboard.js';
import { lazy } from '@/utils/lazy';
import { pixelsOf } from '@/utils/warn';
import { scaleOf } from '@/utils/dom';
import { pageGlobals } from '@/utils/state';
import { layout } from '@/layout';

// a name of a file given, a text, e.g. not an event of a button
const nameOf = name => typeof name == 'string' && name ? name : undefined;

/**
 * The files of a chart (see comp/app.js): its PNG (`image`, `exportPng`,
 * `copyPng`), its SVG (`exportSvg`, `saveSvg`) and the CSV of the rows
 * shown (`exportCsv`). `store` is the one of the chart, `outer` its element,
 * `propsOf()` its props, `errorOf()` the error it shows, `copyOf(holder,
 * props, options)` mounts a copy of a chart (createGenVis) for the images,
 * see staticCopy of utils/export.js.
 */
const createFiles = ({ store, outer, propsOf, errorOf, copyOf }) => {
    // the exports need the visualisation loaded, also while a new definition
    // or new data is loaded they are refused, the image would be drawn
    // with the props of the new one and the rows of the one before
    const assertLoaded = () => {
        if (!store.loaded)
            throw new Error('The visualisation is not loaded yet, e.g. a lazy one out of view.');
        if (store.loading)
            throw new Error('The visualisation is not loaded yet, a new definition or new data is loaded.');
        if (errorOf())
            throw new Error(`The visualisation shows an error, there is nothing to export: ${errorOf()}`);
    };

    // a copy of the visualisation for the images (see staticCopy of
    // utils/export.js), the width of the images and the module of the export
    const imageSource = async () => {
        assertLoaded();
        // the rows already loaded, the data is not loaded and parsed again,
        // taken before the export is loaded, a new definition given
        // meanwhile is not drawn with the rows of this one
        const def = store.def;
        const props = propsOf();
        const copy = {
            def: store.givenDef, defFile: props.defFile, data: store.rows,
            state: JSON.parse(JSON.stringify(store.state)),
            // the ones applied, not ones changed in place by the page since
            // (also the definition), of a control of the user its choice in the
            // state, not the value the page started with
            globals: pageGlobals(def, store.globals),
            defaults: store.chartDefaults,
            slots: props.slots,
            nonce: props.nonce,
            // (the chart itself is checked, see the prop check)
            check: false,
        };
        // the classes of the page, e.g. of the styles of a card
        const classes = [...outer.classList].filter(c => c != 'vis-loading' && c != 'vis-outer');
        const exporting = await lazy.exporting();
        // the width of `imageWidth` is the one of the chart, also of a
        // definition with a width of its own, see staticCopy
        // (of a hidden chart, which has no width on the screen, the one of
        // the definition or the default)
        const fixed = Boolean(props.imageWidth);
        const vis = outer.querySelector('.vis');
        const screen = props.imageWidth == 'screen' ? pixelsOf(def.width) || vis && vis.getBoundingClientRect().width/scaleOf(vis) : null;
        const width = screen || Number((props.imageWidth != 'screen' && props.imageWidth) || pixelsOf(def.width) || exporting.defaultWidth);
        const mount = (holder, done, fixedWidth) => {
            const shown = copyOf(holder, { ...copy, onRendered: done.resolve, onError: done.reject }, { fixedWidth, still: true });
            shown.el.classList.add(...classes);
            return shown;
        };
        return { exporting, mount, width, fixed, nonce: props.nonce };
    };

    // the visualisation as a PNG (a Blob) without the controls, of a
    // copy of the width of the images, see utils/export.js
    const image = async () => {
        const { exporting, mount, width, fixed, nonce } = await imageSource();
        return await exporting.renderImage(outer, mount, { width, fixed, nonce });
    };

    // the visualisation as an SVG (a string) of the copy of the images, of
    // the `parts` chosen, see docs/usage.md ("Static export") and utils/export-svg.js
    const exportSvg = async (options = {}) => {
        const { exporting, mount, width, fixed, nonce } = await imageSource();
        return await exporting.renderSvg(outer, mount, { ...options, width, fixed, nonce });
    };

    // the name of a file, the one of the prop, e.g. `download`, or the
    // title (with the values of the globals)
    const fileName = prop => {
        const title = store.def.title;
        return typeof prop == 'string' && prop ? prop : (title ? store.text(title) : 'gen-vis');
    };

    // a file of its extension, the name is the argument or the one of
    // fileName of the prop of its button
    const saveAs = async (blob, ext, prop, name) => {
        const { saveFile } = await lazy.exporting();
        saveFile(blob, `${name ?? fileName(prop)}.${ext}`);
    };
    const exportPng = async name => saveAs(await image(), 'png', propsOf().download, name);
    // the rows shown in the columns of their dims, see utils/export.js
    const exportCsv = async name => {
        assertLoaded();
        const { csvOf } = await lazy.exporting();
        const rows = layout(store, store.env).rows;
        await saveAs(new Blob([csvOf(store, rows)], { type: 'text/csv' }), 'csv', propsOf().csv, name);
    };
    const saveSvg = async name => saveAs(new Blob([await exportSvg()], { type: 'image/svg+xml' }), 'svg', propsOf().svg, name);
    const copyPng = () => copyImage(image());

    return { image, exportSvg, exportPng, exportCsv, saveSvg, copyPng };
};
