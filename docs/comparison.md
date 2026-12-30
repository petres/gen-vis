# gen-vis and other libraries

In gen-vis a chart is data, not code: a JSON file beside its data. It has a few kinds of marks which are combined in
layers, facets and panels. They cover most of the charts in use: lines, bars, areas, scatter plots, heatmaps,
histograms, small multiples, pies, polar charts and maps. It is still growing and does not have every special chart:
sankey diagrams and treemaps are not there yet, and it draws no 3D.

One of the libraries beside it is the better choice for the charts it does not have, for data of several hundred
thousand points in a chart (WebGL, see [how many marks](usage.md#many-marks)), for the statistics of a grammar of
graphics or for a large community.

| | gen-vis | [Vega-Lite](https://vega.github.io/vega-lite/) | [ECharts](https://echarts.apache.org/) | [Plotly.js](https://plotly.com/javascript/) | [Highcharts](https://www.highcharts.com/) | [Chart.js](https://www.chartjs.org/) | [Observable Plot](https://observablehq.com/plot/) |
|---|---|---|---|---|---|---|---|
| **A chart is** | a JSON file | a JSON file | a JS object (options) | a JSON figure | a JS object (options) | a JS object (config) | JS code |
| **Shared parts of definitions** | parents and mixins, any part; schemes, defaults and CSS variables of the page | config of defaults | themes | templates of the layout | global options, themes | global defaults | — |
| **Loads its data** | CSV, TSV, JSON, parquet | CSV, TSV, JSON, TopoJSON | — | — | CSV, JSON, Google Sheets (data module) | — | — |
| **Transforms of the data** | index, mean, share, rolling, cumulative, calc, filter, rank, lookup, year, align, bin, random, fold, aggregate, window | calculate, aggregate, window, fold, … | filter, sort (dataset) | — (removed in v3) | — | — | bin, group, stack, window, … |
| **Controls in the definition** | radio, select, slider, hidden, any part of the definition an expression of their globals | inputs bound to parameters | legend, data zoom, timeline | buttons, dropdowns, sliders | legend, range selector (Stock) | legend | — |
| **Kinds of charts** | lines, areas, bars (stacked, dodged), points, texts, rules, cells (heatmaps), histograms, polar plots, pies, maps, grids of facets | many (a grammar of marks) | many, also graphs, sankey, 3D (GL) | many, also 3D and statistical | many, also stock and Gantt | 8 types | many (a grammar of marks) |
| **Maps** | GeoJSON, TopoJSON, d3 projections | GeoJSON, TopoJSON, projections | GeoJSON | geo, choropleth, tiles | Highcharts Maps (a product of its own) | plugin | GeoJSON, projections |
| **Rendering** | SVG, many marks on a canvas | SVG or canvas | canvas or SVG | SVG, WebGL | SVG | canvas | SVG |
| **Keyboard and screen readers** | hover by keys, read by screen readers | ARIA of SVG marks | ARIA description, decal patterns | limited | accessibility module, also keys | up to the page (canvas) | ARIA of marks |
| **Export** | PNG, SVG, CSV, clipboard, a CLI of SVG, PNG and PDF | PNG, SVG (vega-embed) | PNG, SVG, data view | PNG, SVG | PNG, JPEG, PDF, SVG, CSV, XLS (modules) | image by its API | — |
| **Vue** | a component of Vue 3, a standalone script | vega-embed into an element | vue-echarts | wrappers of the community | highcharts-vue | vue-chartjs | an element of its own |
| **Size (gzipped)** | as a module about 120 kB at first, more parts when a chart needs them | 280 kB (Vega, Vega-Lite, vega-embed) | 367 kB | 1 475 kB | 102 kB, more with modules | 70 kB | 68 kB, with d3 160 kB |
| **License** | MIT | BSD-3-Clause | Apache-2.0 | MIT | commercial, free for personal and educational use | MIT | ISC |
| **Made by** | one author | UW Interactive Data Lab and others | Apache Software Foundation | Plotly | Highsoft | community | Observable |

From the documentation of the libraries in October 2026. The sizes are the gzipped browser builds of their npm
packages (all of each, smaller with fewer modules or tree shaking in a bundler). Corrections are welcome as
[issues](https://github.com/petres/gen-vis/issues).
