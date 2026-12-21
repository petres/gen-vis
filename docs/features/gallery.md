# The gallery: entries and the features they show

The gallery (`site/gallery.html`, the entries in `site/gallery/index.js`) shows
charts of real data (see `data/SOURCES.md`), each with its finding in the title.
Its sections: the basic charts a newcomer looks for first, then the advanced
ones by kind. This is the audit of December 2026 (5.3.1): 42 entries, 38 before;
then five entries for features without an example (gaps of lines, `nice`
of dates, a diverging scale, a log scale, ranks), 47. On 2026-12-20 the look
of the entries was reworked, see [the look](#the-look) below, and a section
of four charts of the elections in Austria was added, 51, see
[elections in Austria](#elections-in-austria).

## The entries

| # | Section | Entry | Definition | Decision |
|---|---|---|---|---|
| 1 | basics | Line chart | `recipes/lines.json` | new: the recipe, plain lines with labels at the ends |
| 2 | basics | Columns | `basics/hot-days.json` | new: vertical bars of a year interval, `rolling` (no example before) |
| 3 | basics | Horizontal bars | `recipes/bars.json` | new: the recipe, plain sorted bars; replaces the sorted bars of `bev/def-hbar.json` |
| 4 | basics | Grouped bars | `rechtsform/def-dodged.json` | kept, moved; a finding instead of "(dodge)" in the subtitle |
| 5 | basics | Stacked bars above and below zero | `axis/balance.json` | kept, moved: plain stacked bars |
| 6 | basics | Stacked area | `basics/electricity.json` | new: stacked areas had no example; `hover.total` added |
| 7 | basics | Scatter plot | `recipes/bubbles.json` | kept, moved |
| 8 | basics | Donut | `recipes/donut.json` | new: the recipe, a plain donut with a select; `legend.onlyData` added (the sources of the selected country) |
| 9 | basics | Choropleth with labels | `recipes/map.json` | kept, moved |
| 10 | basics | Heatmap | `basics/inflation.json` | new: replaces `bev/def-heatmap.json` (the same finding as the growth bars) |
| 11 | bars | Sorted bars with a slider | `bev/def-bar.json` | new: replaces `bev/def-hbar.json` (it claimed a transition it had not); highlight and others, transition, top axis |
| 12 | bars | Shares as stacked bars | `rechtsform/def-stacked-p.json` | kept, a finding as title |
| 13 | bars | Population pyramid | `recipes/pyramid.json` | kept |
| 14 | bars | Lollipop chart | `recipes/lollipop.json` | kept |
| 15 | bars | Dumbbell chart | `recipes/dumbbell.json` | kept |
| 16 | bars | Slope chart | `recipes/slope.json` | kept |
| 17 | bars | Bump chart of ranks | `eu/rd-ranks.json` | new (second round): transform `rank`, `curve: monotoneX`, `clip` of a fixed domain, `common` color of the categories |
| 18 | bars | Bullet chart | `recipes/bullet.json` | kept |
| 19 | bars | Waterfall | `recipes/waterfall.json` | kept |
| 20 | bars | Diverging stacked bars of a survey | `recipes/likert.json` | kept |
| 21 | bars | Rows in groups | `fti/c7-bars.json` | new: scale groups and step, threshold colors, `svg:line`, message, highlight of a row |
| 22 | time | Annotated line chart with arrows | `recipes/arrows.json` | kept |
| 23 | time | Projection with a band | `recipes/band.json` | kept |
| 24 | time | A line with gaps | `climate/linz.json` | new (second round): `gaps` of a line (years without a value), `nice` of a date dim (`"10 years"`), annotation `circle` |
| 25 | time | Growth on a log scale | `basics/solar-log.json` | new (second round): a log scale (before only in `energy/economy/price-index.json`), a radio of the type of the scale |
| 26 | time | Warming stripes of months | `climate/vienna-months.json` | new (second round): a `diverging` scale (with `reverse`) of a heatmap |
| 27 | time | Calendar heatmap | `recipes/calendar.json` | kept |
| 28 | time | Mixins, annotations and controls | `energy/emissions/estimate.json` | kept, a finding as title; the list of parents |
| 29 | statistics | Histogram and strip plot | `stats/histogram.json` | kept |
| 30 | statistics | Densities in facets | `stats/density.json` | kept |
| 31 | statistics | Box plot | `recipes/boxplot.json` | kept |
| 32 | statistics | Error bars on grouped bars | `recipes/errorbars.json` | kept |
| 33 | statistics | Scatter plot with trend lines | `recipes/trend.json` | kept |
| 34 | statistics | Boundary lines with labels above the plot | `recipes/limits.json` | kept |
| 35 | maps | Symbols on a map | `bev/def-map.json` | kept, a finding as title |
| 36 | maps | Classes of changes in two languages | `districts/population.json` | new (second round): a threshold scale of a diverging scheme, `legend.classes`, texts in two languages (`language`, a radio) |
| 37 | maps | A map of Europe with controls | `energy/mobility/cars-map.json` | new: a map of Europe, `include`, `legend.missing`, a sqrt color scale, three controls; `hover.empty` added (the names of the countries without data) |
| 38 | maps | A map with a zoom beside it | `panels/districts-map.json` | kept |
| 39 | panels | Levels above growth rates in panels | `recipes/panels.json` | kept |
| 40 | panels | Prices above volumes | `panels/prices.json` | kept |
| 41 | panels | A time series beside its latest values | `panels/latest.json` | kept; `"nice": "year"` of the months added (the axis from 2021 to 2027) |
| 42 | panels | Scatter plot with marginal histograms | `panels/marginal.json` | kept |
| 43 | panels | Lines in facets with labels | `wc/def.json` | kept, a finding as title |
| 44 | panels | A grid of facets | `facets/unemployment.json` | new: a grid of two dims had no example |
| 45 | polar | Pies in facets | `rechtsform/def-pie.json` | kept, a finding as title, the transition its description named |
| 46 | polar | Radar | `wifo-radar/radar-countries.json` | new: replaces `bev/def-radar.json` (a radar of populations compares nothing); lookup, legend beside, hover at the pointer |
| 47 | polar | A year around a circle | `ecad/polar-tg.json` | new: replaces `rechtsform/def-rose.json` (hard to read); parquet, `year`, `align`, `mean`, utc, labels between |

Dropped (the files stay, the tests draw them): `bev/def.json` (lines without
a finding, the line chart is now the recipe), `bev/def-labels.json` (labels
at the ends and a parent: in the line chart and four entries with parents),
`bev/def-index.json` (the index is in the line chart and the growth bars),
`bev/def-heatmap.json`, `bev/def-hbar.json`, `rechtsform/def-stacked.json`
(stacked bars in facets: stacked bars, facets and the highlight are in other
entries), `rechtsform/def-rose.json`, `bev/def-radar.json`.

Not taken from `data/`: `bev/def-parquet.json` (a stacked area of
populations, parquet is in the circle of a year), `ecad/` years and lists,
`energy/` (generation by hour, weather, prices: German, several of the same
kind; the map of Europe and the mixins are in), `fti/` map, ranking and
series, `immo/`, `sprit-nuts/` (prices of 2021–2022 without a finding),
`stats/jitter.json` (the strip plot is in the histogram),
`wifo-radar/radar-years.json` (the radar is in).

## Coverage of the features

| Feature | Entries |
|---|---|
| marks: line | line, columns, grid, slope, ranks (`curve: monotoneX`), arrows, band, gaps (`gaps`), log, trend, density, facet-lines, radar, polar-year, panels-* |
| marks: bar | columns, bars, dodged, balance, growth, groups, pyramid, waterfall, likert, bullet, boxplot, errorbars, histogram, marginal, panels-* |
| marks: area | area (stack), band (y0), radar, polar-year (innerRadius) |
| marks: point, label, text, rule, tick, rect, cell | bubbles, lollipop, dumbbell, boxplot, ranks; growth, dodged, bars, pie, ranks; line, slope, likert, choropleth, log; arrows, waterfall, errorbars; bullet, boxplot; stacked-p; heatmap, calendar, stripes |
| marks: arc | donut, pie |
| marks: base, region, mesh | symbol-map, europe; choropleth, districts, europe, panels-map; districts, panels-map |
| marks: `svg:` elements | groups (`svg:line`) |
| stack, dodge, diverging stack | balance, area, donut, pie, panels-prices; dodged, errorbars; likert |
| select, dodge of texts | line, slope, log, facet-lines, dumbbell, boxplot, panels-latest |
| transforms | index (line, growth), rolling (columns), aggregate (heatmap, boxplot, dumbbell, slope), bin (histogram, density, marginal, limits), calc, cumulative, window, fold, filter, format, random, regression, share, lookup (radar), year, align, mean (polar-year), rank (ranks) |
| controls | radio (line, log (the type of the scale), districts (the language), mixins, europe, groups, radar, polar-year), select (donut, symbol-map, polar-year), slider (growth, pie, europe, radar) |
| globals and templates | line, donut, growth, pie, radar, polar-year, groups (`{group:name}`) |
| transition | growth, pie, stacked-p |
| parents and mixins | mixins (a list of four), europe, groups (a parent of a parent), radar, polar-year |
| coords | cartesian; polar: donut, pie, radar, polar-year; geo: choropleth, symbol-map, districts, europe, panels-map |
| facets | grid (cols × rows, scales per row), facet-lines, density, stacked-p, pie, mixins, panels (× panels) |
| panels | panels, panels-prices, panels-latest, marginal (grid), panels-map (maps), histogram |
| hover | position (default), point (bubbles, boxplot, trend, calendar, heatmap), cross (trend), box false and area facet (growth, groups), at the pointer (radar), center (polar-year), filter (histogram, likert), value false (pyramid, likert, waterfall, calendar), total (area), empty (europe) |
| highlight, others | growth, groups (mode row), ranks, line, slope, facet-lines, stacked-p, radar, choropleth, districts, panels-map |
| legends | categories (most), symbols (errorbars, likert, mixins), a color bar (choropleth, heatmap, calendar, panels-map), missing (europe), position and orientation (radar, groups), classes (districts), onlyData (donut), values of a color bar (stripes) |
| marks at values (the annotations of 5) | rule (bubbles, trend, limits with labels outside, arrows, gaps), rect (band), text (stacked-p, gaps), point (gaps), in panels (panels-prices) |
| scales | band, sqrt (bubbles, symbol-map), log (log, bubbles), sequential (heatmap, calendar, choropleth, panels-map), sequentialSqrt (europe), diverging (stripes, reversed), threshold (groups; districts, of a diverging scheme), utc (polar-year), a fixed domain with `clip` (ranks), reverse (ranks, stripes), order by a dim (bars, heatmap, growth), groups and step (groups) |
| dates | interval (columns, panels, panels-prices, panels-latest), parse (columns, heatmap), date dims (arrows, band, calendar, gaps), `nice` (gaps: `"10 years"`, panels-latest: `"year"`), labels between periods (columns; curved around a circle, polar-year) |
| axes | at (balance), top (slope, growth), fixed values and labels (calendar, heatmap, balance), titles (bubbles, trend, marginal, panels-prices), angular and radial (radar, polar-year) |
| data | CSV (all), parquet (polar-year), rows of a mark (arrows), a lookup file (radar) |
| locale | en (recipes, basics), de (balance, growth, stacked-p, panels), a locale object (polar-year, groups); texts in two languages, `language` (districts) |
| other | message (groups), class (groups), margins measured (most) |

## The look

The entries share one look (2026-12-20), so the gallery reads as one set and
a chart shows its finding before its features:

- **One ink and one accent.** A single series is navy (`#1E4F77`), the series
  or the mark the title names is red (`#C3423F`), a third one ochre
  (`#E0A400`), context is gray (`#B8BDC4` of lines, `#9DB4C8` of bars; a text
  on it `#6B727B`). The entries which had the defaults of other schemes
  (Tableau and Observable blues and oranges) have these colors now: balance,
  pyramid, columns, histogram, densities, ranks, trend, limits, panels,
  panels-prices, panels-latest.
- **The finding is drawn, not only written.** Line chart: the two countries of
  the title in color, the others gray (`common`), bold names. Horizontal bars:
  the two bars of the title dark. Scatter plot: the two groups of the finding
  in two colors with a legend, a log scale instead of two outliers which
  squeezed all others, fewer labels with halos. Slope chart: falls navy, rises
  red, the others fade under the pointer.
- **Colors of categories which are told apart.** The six legal forms of the
  housing charts (grouped bars, shares, pies; also the stacked bars and the
  rose outside the gallery) have six hues (blue, ochre, teal, red, purple, a
  gray of "Sonstige") instead of four light blues and two greens, and instead
  of the yellow beside the orange of the shares; the texts in the slices have
  the text color of their category.
- **Less ink of the frame.** The stacked area has six ticks instead of
  sixteen; white gaps of 1 to 2 px between stacked areas and slices; the donut
  writes its shares; the names of the symbol map are above their circles, not
  on them.

The palettes of categories were checked by a script, not by eye (OKLab
distances with simulated color vision deficiencies, a floor for normal
vision): the six hues of the housing charts for neighbours in a stack, the
five colors of the parties (`politics/`) for all pairs; the palette of the
shares before failed (yellow beside orange). Navy as the ink of a single
series is darker than a color of a category should be, which is why the
housing charts have a lighter blue. Ochre, the turquoise of the ÖVP and the
green of the Greens are below 3:1 against white, so they are never the only
mark of a value: a legend, a label or a header names them.

## Elections in Austria

A section of one topic (2026-12-20), the election of the Nationalrat of 2024,
of official data (`data/politics/`, see `data/SOURCES.md`): the shares of the
parties since 1945 (lines of dates, bands of the grand coalitions), the first
party of every district (a map filled by a categorical dim, the opacity of a
second dim), the seats of the possible coalitions (stacked bars of rows in the
definition, which had no example) and the municipalities by their size (small
multiples of scatter plots with shared scales, a `fold` and a regression of
the logarithm). The colors are the customary ones of the parties, adjusted
until all pairs passed the check (a darker red of the SPÖ beside the pink of
NEOS).

Not reworked: the definitions of `data/` outside the gallery which the tests
bind (`bev/def.json` and its children, `immo/`, `sprit-nuts/`, `ecad/` years
and lists) and the copies of charts of other sites (`energy/`, `fti/`).

## Features without an example in the gallery

The second round (December 2026) added the features of this list which make
an interesting chart of real data: `gaps` of lines (gaps), `nice` of dates
(gaps, panels-latest), a diverging scale (stripes), a log scale (log), the
transform `rank`, `curve: monotoneX` and `clip` (ranks), `hover.total`
(area), `legend.onlyData` (donut), `hover.empty` (europe), a point at
values (gaps), `legend.classes` and `language` (districts).

Still in `data/` but not in the gallery: the polygon grid of a radar
(`gridShape`, `bev/def-radar.json`), the `transition` of the highlight.

Not in `data/` at all (only in the docs and the tests): the control
`hidden` (a global of the page, nothing to see in a gallery of single
charts), `once` of a mark (no facet of the gallery needs a header of its
own). The rows of the data in the definition are in coalitions since
2026-12-20 (the rows of a mark are in arrows).
