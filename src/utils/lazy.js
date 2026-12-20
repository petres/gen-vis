// the parts which are loaded when a chart needs them, so a bundler of an
// application puts them into chunks of their own: the check of the
// definitions, the colors of d3, the layout of panels,
// the parts of maps, the parquet reader, the SVG of the images and their PNG, the table of
// the rows shown, the hover (after the first draw, see comp/lazy-hover.js) and the reader of
// the definitions of gen-vis 5.
export const lazy = {
    validate: () => import('@/utils/validate.js'),
    transform: () => import('@/utils/transform-types.js'),
    inside: () => import('@/marks/inside.js'),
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
    v5: () => import('@/v5/index.js'),
};
