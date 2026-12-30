---
name: gen-vis-charts
description: >-
  Makes charts as SVG, PNG or PDF from a JSON definition with gen-vis: lines, bars, areas, scatter plots, heatmaps, small
  multiples, pies, polar charts and maps, also as an interactive page. Use it when someone
  wants a chart, graph, plot or map of data (a CSV, a table, numbers in the text) as an image or a link, or when a gen-vis
  definition is to be written, checked, fixed or drawn. It needs only http: a public server draws the image. Not for
  charts of a house style with a skill of its own (e.g. WIFO), nor for code of another library (matplotlib, ggplot, D3).
---

# Charts with gen-vis

A chart is data, not code: a JSON definition with the data, the columns it uses (`dims`) and what is drawn of them
(`marks`). A server checks and draws it, nothing is installed.

## Where the data may go

**The server is a public one of someone else.** Use it only for data which may be public. For confidential, personal or
unpublished data draw on this computer, the definition is the same (needs Node 22 and a Chromium, Chrome or Edge):

```sh
npx -y @preschen/gen-vis@6 check def.json --strict
npx -y @preschen/gen-vis@6 export def.json chart.png chart.svg --width 800
```

If you do not know whether the data is public, ask. If there is no browser for `export`, say so; do not send it anyway.

## Steps

1. **Look at the data**: the exact names of the columns, the units, missing values. gen-vis wants a row per value
   (`year,country,value`), not a column per country (or the transform `fold`).
2. **Write `def.json`** from the closest [example](#examples) and the [rules](#rules). Do not guess keys from Vega-Lite,
   Plotly or ggplot: they have other names here, [look them up](#look-it-up).
3. **Data**: a url (`"data": "https://…/data.csv"`, also a CSV or parquet file on GitHub), or the rows in the definition:

   ```sh
   python3 - def.json data.csv > full.json <<'E'
   import csv, json, sys
   d = json.load(open(sys.argv[1]))
   rows = csv.DictReader(open(sys.argv[2], encoding="utf-8-sig"))  # delimiter=";" for many European files
   d["data"] = [{k: v for k, v in r.items() if v != ""} for r in rows]
   if len(sys.argv) > 3: d["geo"]["data"] = json.load(open(sys.argv[3]))  # the geometry of a map
   json.dump(d, sys.stdout)
   E
   ```

   Rows in the definition are taken as they are: turn a decimal comma (`44,6`) into a point there. Numbers as texts are fine.
4. **Check it**, with the width of the image: a misspelt key is ignored by the drawing, only the check names it, and it names texts
   which overlap or are cut or a label over the end of a bar (`gen-vis export` prints them on your computer). Fix every `error` and `warning`, read the `note`s.
   With the rows in the definition send `full.json` here and below:

   ```sh
   curl -s --data-binary @def.json 'https://gen-vis.abteil.org/check?width=800'
   ```
5. **Draw it and look at the image**, every time: a chart without a finding can still be wrong. Look for names which are
   missing, repeated labels of an axis, lines drawn across years without data, a line around a circle which is not closed, rounded values which
   read the same, regions without a color or too small to see, pale texts, too many colors. Unless it is only for print, also check and
   draw it with `width=380`, a phone: names which leave their area or squeeze the plot want to be shorter, or a legend instead.

   ```sh
   curl -sS --fail-with-body -o chart.png --data-binary @def.json 'https://gen-vis.abteil.org/chart.png?width=800'
   ```

   `chart.svg` and `chart.pdf` too; `theme=dark`, `background=none`; for a document `width=16cm`, `font-size=8pt` and `scale=3` (of a PNG, 2 by default). An error is
   a text with the reason (400, 422); at 503 wait some seconds.
   Limits: 512 kB a file (also `full.json`), 2 MB for all files of a chart, both unpacked, and 500 MB a day for all users (429,
   `Retry-After` has the seconds). Beyond them [draw on this computer](#where-the-data-may-go), a url as `data` needs `--allow-net`.
6. **Hand over the image file and the definition**, so the chart can be changed later. The person can look at it and adjust it in the
   [playground](https://petres.github.io/gen-vis/playground.html): paste the definition into the editor, nothing is sent. If the definition is
   a file on the web, link to it there: `https://petres.github.io/gen-vis/playground.html?def=<url>`.

## Look it up

The language by topic, 5 to 14 kB a file: `https://petres.github.io/gen-vis/docs/<file>`. Read the one or two you need, not all.

| You need | File |
|---|---|
| a whole chart to start from: 20 recipes, 1 to 4 kB each | `recipes/index.md` |
| a map; several maps or a map beside a plot | `maps.md`; `map-panels.md` |
| a pie, a donut, a radar, a rose, lines around a circle | `polar.md` |
| small multiples; plots of different measures | `facets.md`; `panels.md` |
| a line, a band or a text at a value or a date | `marks-at-values.md` |
| stacked or grouped bars, the places of texts | `stacking.md` |
| bars, heatmaps, histograms, error bars as examples | `mark-examples.md` |
| the types of marks; their keys (`curve`, `select`, ...) | `marks.md`; `mark-keys.md` |
| to compute: index, share, mean, bins, wide to long | `transform.md` |
| data formats, filters; types of columns, dates | `data.md`; `dims.md` |
| scales, order, colors by value or class; ticks, labels | `scales.md`; `axes.md` |
| names and colors of categories, all legends | `categories.md` |
| hover; radio buttons, selects, sliders | `hover.md`; `controls.md` |
| functions of expressions; texts, sizes, language | `expressions.md`; `options.md` |
| shared parts of definitions; a house style | `basics.md`; `defaults.md` |

The main keys of all parts on one page (19 kB): [card](https://raw.githubusercontent.com/petres/gen-vis/main/docs/card.md).

## A good chart

- **One message**, and the title says it ("Spain and Finland have the highest unemployment in the EU"), the subtitle what is
  shown and its unit, `source` where it is from (also the borders of a map). The numbers of the title are the ones of the data: compute them. If the
  data does not name its unit or its source, say so, do not guess.
- **The form of the question**: over time a line; sizes of categories bars, horizontal ones for long names, sorted by the value;
  parts of a whole stacked bars or areas; a sum against another series (wind and solar, coal) the parts stacked and the other as a line over them; two measures a scatter plot; more than about five lines one color for the line which
  matters and gray for the others, or small multiples (`facets`: the same measure per category).
- **Few colors**: gray and one accent, or a color per category and the same one in every chart. Names at the ends of lines
  instead of a legend; two or three stacked parts have a legend, or their names in the areas ([`stacking.md`](https://petres.github.io/gen-vis/docs/stacking.md)).
- **Honest axes**: bars start at 0; no second y axis, but `panels` (a measure each) or an index of a base year; a gap in the
  data is a gap (rule 5).
- **Not more ink than needed**: a light grid of the value axis, few ticks, no 3D, no pie of more than five parts.
- Do not invent or smooth data. Say what you left out.

## Rules

1. **Version**: `"$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json"` in every definition. Names of gen-vis 5 (`annotations`, `orient`, `scale.order`) are wrong in 6.
2. **Columns** exactly as in the data (case, umlauts, spaces). A dim is a column (`"x": "year"`) or an object (`"y": {"column": "value", "format": ",.0f", "grid": true}`).
3. **Margins** are measured (not of maps): leave `margins` out. Give a side only to align several charts; a fixed side cuts long labels off.
4. **Lines** need `"by": "<dim>"` for a line per category, without it there is one line through all rows.
5. **Gaps**: a line runs across years which have no row; `"gaps": 1` on the mark (the step of `x`) breaks it there.
6. **Bars** stand at categories, numbers or dates. Horizontal ones: the names on `y`, the numbers on `x`, nothing else. The first category is at the top.
7. **Years** are numbers: fine for lines and bars; `"type": "categorical"` only to have a label at every bar. The format `",.0f"` writes 2,024: leave it out for years. Full dates: `"type": "date", "format": "%Y"`. **Bars over time**: `"interval": "month"` (`"day"`, `"3 hours"`, ...) of `x`, the dates are the starts; no `x0` and `x1`.
8. **Ticks**: `"ticks": 5` of the dim; labels which repeat (84, 84, 85) are too many ticks for the format.
9. **Zero**: bars and areas start at 0 by themselves; lines and points start at the data, `"zero": true` for an axis from 0.
10. **Stacked**: `"stack": true` on the mark with `by`; beside each other `"dodge": true`. No `y0` and `y1` by hand.
11. **Categories**: listed `categories` come first, the others of the data follow; `"fromData": false` draws only the listed ones. A dim which colors a mark has a legend, `"legend": false` none.
12. **Keys of a mark**: its channels and its style (`fill`, `stroke`, `stroke-width`, `stroke-dasharray`, `opacity`, `r`, `font-size`, `font-weight`, `dx`, `text`) are keys of the mark; every other SVG attribute (`text-anchor`, `dominant-baseline`) goes into its `props`.
13. **A dim or its value**: `"fill": "share"` is the color of the scale of `share`, `"@share"` the number itself; `"@color"` and `"@name"` are the ones of the category. The `name` of a dim is the title of its legend, without it there is none.
14. **Values on an axis** are numbers (`"y": 100`, `"x0": 2024`); a date or a category is `"=literal('2024-06-01')"`, a bare text would be a dim.
15. **Lines, bands and texts at values** are marks: `{"type": "rule", "y": 100, "label": "2015"}`, `{"type": "rect", "x0": 2024, "label": "Projection", "layer": "below"}`; not `svg:line` in pixels.
16. **Expressions** are texts which start with `=` or `@` (`"=format(@y, ',.1f')"`), also a title. `+` adds numbers only, texts are joined by `cat`: `"=cat(@name, ' ', format(@y, ',.1f'))"`.
17. **Names of points**: `"overlap": false` leaves out the ones without room, silently: count them, a larger `height` has room for more. `"halo": true` keeps a text readable on lines.
18. **Filters**: an expression names columns (`"@year == 2024 and @land != 'EU'"`), the keys of an object are dims (`{"year": "2024"}` needs a dim `year`). A mark can have a `filter` of its own, e.g. names of some lines only. Later marks are drawn over earlier ones.
19. **Negative values**: bars have the axis at 0 by themselves, lines with `"axis": {"at": 0}` of `x`.
20. **Circle areas**: `"r": "pop"` of a dim with `"zero": true` and the scale `{"type": "sqrt", "range": [0, 20]}`.
21. **Language**: numbers and dates are English; `"locale": "de"` for a German chart (`1.234,5`).
22. **Urls** (data, parents) are relative to the file of the definition; a definition sent as text needs full ones.
23. **Dark pages**: texts and axes have dark colors by themselves. Write each color of yours as a pair, also in an expression: `"light-dark(#1E4F77, #6FA8DC)"`, a chart may land on a dark page later; only grays and colors readable on both can be single. An image is light or dark: draw both (`theme=dark`) and look at both.
24. **Many rows**: draw them all, up to about 100,000; many points, bars or cells go on a canvas by themselves. Sum up only for a better chart, not for speed. A CSV too large for the server: as parquet.
25. Keys are camelCase (`fromData`, `innerRadius`), SVG attributes kebab-case (`stroke-width`).

## Examples

Real ones, they can be sent as they are.

### Lines, two of them named, the others gray

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/recipes/gdp.csv",
  "title": "Poland's economy grew by 43% since 2015, Germany's by 9%",
  "subtitle": "real GDP, 2015 = 100",
  "source": "Eurostat (nama_10_gdp)",
  "height": 320,
  "transform": {"type": "index", "column": "gdp", "as": "index", "by": "country", "base": {"year": 2015}},
  "dims": {
    "x": "year",
    "y": {"column": "index", "format": ",.0f", "grid": true},
    "country": {"column": "country", "legend": false, "common": {"color": "#B8BDC4", "width": 1.5},
      "categories": {"Poland": {"color": "#1E4F77", "width": 2.5}, "Germany": {"color": "#C3423F", "width": 2.5}}}
  },
  "marks": [
    {"type": "line", "by": "country", "stroke-width": "@width"},
    {"type": "text", "by": "country", "select": "last", "spread": 13, "dx": 6, "text": "@name", "font-size": 12,
      "fill": "=@width > 2 ? @color : '#5F6670'", "props": {"dominant-baseline": "middle"}}
  ]
}
```

### Sorted horizontal bars with their values

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/recipes/unemp.csv",
  "title": "Spain and Finland have the highest unemployment in the EU",
  "subtitle": "unemployment rate 2025, in % of the labour force aged 15–74",
  "source": "Eurostat (une_rt_a)",
  "height": 520,
  "dims": {
    "x": {"column": "rate", "format": ".1f", "zero": true, "grid": true},
    "y": {"column": "country", "order": {"by": "x", "descending": true}}
  },
  "marks": [
    {"type": "bar", "fill": "=@x > 9 ? '#1E4F77' : '#9DB4C8'"},
    {"type": "label", "text": "@x:formatted", "anchor": "end", "font-size": 11}
  ]
}
```

### Stacked bars over time, a tick of another measure, a named period

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/energy/mobility/registrations.csv",
  "title": "Austria's car registrations fell to a third in the lockdown of 2020",
  "subtitle": "new cars registered per month of 2020 by drive, in thousands",
  "source": "Statistik Austria, new registrations of cars",
  "height": 320,
  "transform": {"type": "calc", "as": "cars", "expr": "@value / 1000"},
  "filter": "(@year == 2020 and @type != 'total') or (@year == 2019 and @type == 'total')",
  "dims": {
    "x": {"column": "date20", "interval": "month", "format": "%b"},
    "y": {"column": "cars", "format": ",.0f", "grid": true, "ticks": 5, "pad": [0, 0.12]},
    "type": {"column": "type", "fromData": false, "categories": {
      "petrol": {"name": "Petrol", "color": "#B8BDC4"}, "diesel": {"name": "Diesel", "color": "#5F6670"}, "hybrid": {"name": "Hybrid", "color": "#9DB4C8"},
      "phev": {"name": "Plug-in", "color": "#5B8DB8"}, "bev": {"name": "Electric", "color": "#1E4F77"}, "total": {"name": "All of 2019", "color": "#C3423F"}}}
  },
  "marks": [
    {"type": "rect", "x0": "=literal('2020-03-16')", "x1": "=literal('2020-05-01')", "label": "Lockdown", "layer": "below", "fill": "#F3EDE0"},
    {"type": "bar", "by": "type", "stack": true, "filter": {"type": ["petrol", "diesel", "hybrid", "phev", "bev"]}},
    {"type": "tick", "by": "type", "filter": {"type": "total"}, "stroke-width": 3}
  ]
}
```

Bars per day: `"interval": "day"`. `"pad": [0, 0.12]` is the room for the name of the period above the bars. The object as `filter` of the tick gives its
category a line in the legend instead of a box (an expression does not; `"symbol": "line"` of the category does it too).

### A scatter plot with names where there is room

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/recipes/scatter.csv",
  "title": "The poorer EU countries grew faster",
  "subtitle": "GDP per capita 2015 (log scale) and its real growth per year 2015–2025, circle area: population",
  "source": "Eurostat",
  "height": 380,
  "dims": {
    "x": {"column": "gdp_pc", "format": ",.0f", "pad": 0.06, "scale": {"type": "log"}, "axis": {"values": [50, 75, 100, 150, 200, 300], "title": "GDP per capita, EU = 100"}},
    "y": {"column": "growth", "format": ".1f", "grid": true, "pad": 0.08, "axis": {"title": "growth per year, %"}},
    "pop": {"column": "pop", "zero": true, "scale": {"type": "sqrt", "range": [0, 22]}},
    "country": "country"
  },
  "hover": {"mode": "point", "title": "{country}"},
  "marks": [
    {"type": "point", "r": "pop", "fill": "#1E4F77", "fill-opacity": 0.7},
    {"type": "text", "text": "@country", "overlap": false, "font-size": 11}
  ]
}
```

### A time series with panels below each other

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/panels/prices.csv",
  "title": "In 2025 electricity was cheapest in June, the month of the most solar power",
  "source": "Bundesnetzagentur | SMARD.de via Energy-Charts, Eurostat (nrg_cb_pem)",
  "height": 400,
  "filter": "@x < '2026-01-01'",
  "dims": {
    "x": {"column": "date", "interval": "month", "format": "%b"},
    "price": {"column": "price", "format": ",.0f", "zero": true, "grid": true, "ticks": 4},
    "volume": {"column": "volume", "format": ",.0f", "grid": true, "ticks": 4},
    "country": {"column": "country", "categories": {"AT": {"name": "Austria", "color": "#C3423F"}, "DE": {"name": "Germany", "color": "#1E4F77"}}}
  },
  "panels": [
    {"title": "Price, EUR per MWh", "marks": {"type": "line", "by": "country", "y": "price", "stroke-width": 2}},
    {"title": "Solar power, TWh", "marks": {"type": "bar", "by": "country", "y": "volume", "stack": true}}
  ]
}
```

The titles are above the panels; gen-vis up to 6.4 writes them at the right, vertical, so keep them short there.

### Two measures of the same countries in panels

```json
{
  "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
  "data": "https://raw.githubusercontent.com/petres/gen-vis/main/data/world/spending.csv",
  "title": "US health spending outran the rest of the G7, its life expectancy fell behind",
  "subtitle": "the United States and the other G7 countries since 1990",
  "source": "OECD, UN World Population Prospects, via Our World in Data",
  "height": 360,
  "filter": "@year >= 1990 and @country in ['United States', 'Canada', 'France', 'Germany', 'Italy', 'Japan', 'United Kingdom']",
  "dims": {
    "x": "year",
    "spending": {"column": "spending", "format": ",.0f", "zero": true, "grid": true, "ticks": 5},
    "life": {"column": "life", "format": ".0f", "grid": true, "ticks": 5},
    "country": {"column": "country", "legend": false, "common": {"color": "#B8BDC4", "width": 1.5}, "categories": {"United States": {"color": "#C3423F", "width": 2.5}}}
  },
  "panels": [
    {"title": "Spending per person, intl. $", "row": 0, "col": 0, "marks": [
      {"type": "line", "by": "country", "y": "spending", "stroke-width": "@width", "gaps": 1}
    ]},
    {"title": "Life expectancy, years", "row": 0, "col": 1, "marks": [
      {"type": "line", "by": "country", "y": "life", "stroke-width": "@width", "gaps": 1},
      {"type": "text", "by": "country", "y": "life", "select": "last", "spread": 12, "dx": 6, "text": "@name", "font-size": 11,
        "fill": "=@width > 2 ? @color : '#5F6670'", "props": {"dominant-baseline": "middle"}}
    ]}
  ]
}
```

Small multiples of one measure instead: `"facets": {"by": "country", "cols": 3, "scales": "shared"}` and no `by` of the line (without
`scales` every plot has axes of its own, which misleads in a comparison).
