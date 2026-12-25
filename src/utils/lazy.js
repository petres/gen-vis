// The table of the parts which are loaded when a chart needs them, one line
// each, its name and its module, a dynamic import, so the build puts it
// into a file of its own (a chunk, see vite.config.js): the check of the
// definitions, the computation of the transforms, the labels inside bands,
// the marks of many elements on a canvas,
// the locales of Intl, the legend of a scale of colors, the colors of d3, the
// rare scales and curves, the parts of maps, the polar plots, the parquet
// reader, the files of a chart (its SVG, its PNG, its CSV), the table of the
// rows shown, the layout of panels, the hover (after the first draw, see
// comp/lazy-hover.js), the zoom of maps and the reader of the definitions of gen-vis 5.
// Read by the modules which load a part (`lazy.<name>()`), by the load of
// a definition (the parts it needs, see requirements of utils/load.js), by
// the build (the parts a part may import, which part is which file:
// dist-lib/parts.json), by the size budget (every part has its line, see
// scripts/size-budget.js) and by the tests. No imports: node reads it.
export const lazy = {
    validate: () => import('@/utils/validate.js'),
    transform: () => import('@/utils/transform-types.js'),
    inside: () => import('@/marks/inside.js'),
    canvas: () => import('@/marks/canvas.js'),
    intl: () => import('@/utils/locale-intl.js'),
    colorLegend: () => import('@/comp/color-legend.js'),
    colors: () => import('@/utils/colors.js'),
    more: () => import('@/utils/more.js'),
    geoMap: () => import('@/coords/geo-map.js'),
    polar: () => import('@/coords/polar-plot.js'),
    geo: () => import('@/utils/geo.js'),
    parquet: () => import('@/utils/parquet.js'),
    exporting: () => import('@/utils/export.js'),
    svg: () => import('@/utils/export-svg.js'),
    raster: () => import('@/utils/raster.js'),
    table: () => import('@/utils/table.js'),
    panels: () => import('@/utils/panels.js'),
    hover: () => import('@/comp/facet-hover.js'),
    zoom: () => import('@/comp/zoom.js'),
    v5: () => import('@/v5/index.js'),
};
