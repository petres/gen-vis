# Recipes

Definitions of common charts, each a file of [`data/recipes/`](../data/recipes)
with its data (real data, their sources in
[`data/SOURCES.md`](../data/SOURCES.md)), drawn by the tests as the other
examples. The keys are in the [reference](reference.md), the language in
[definition.md](definition.md).

## Sorted horizontal bars with their values

The countries are the categories of `y`, from the top down (the default of a
vertical axis of categories), in the order of their value (`order` of the dim by
`x`, descending). A `label` beside the end of each bar (`anchor: "end"`) writes
its formatted value; the margins are measured, also of the labels beyond the
plot area, so the definition gives none. The `fill` is an expression of the
value: the bars the title names are dark, the others light.

<!-- data/recipes/bars.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "unemp.csv",
    "title": "Spain and Finland have the highest unemployment in the EU",
    "subtitle": "unemployment rate 2025, in % of the labour force aged 15–74",
    "source": "Eurostat (une_rt_a)",
    "height": 520,
    "dims": {
        "x": {"column": "rate", "format": ".1f", "zero": true, "grid": true, "axis": {"format": "d"}},
        "y": {"column": "country", "order": {"by": "x", "descending": true}}
    },
    "marks": [
        {"type": "bar", "fill": "=@x > 9 ? 'light-dark(#1E4F77, #6FA8DC)' : '#9DB4C8'"},
        {"type": "label", "text": "@x:formatted", "anchor": "end", "font-size": 11}
    ]
}
```

## A population pyramid

The men are negative values of a column of a transform (`calc`), so their bars
go to the left; the labels of the axis are the values without their sign (an
expression of the labels, `labels.props.text`). The youngest group is at the
bottom (`"reverse": true`, the categories run from the top by default). The
hover shows the unsigned population (`columns`) instead of the signed value
of the position (`"value": false`).

<!-- data/recipes/pyramid.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "pyramid.csv",
    "title": "Austria's largest age group is 55 to 59",
    "subtitle": "population on 1 January 2025 by age and sex, in thousands",
    "source": "Eurostat (demo_pjangroup)",
    "height": 420,
    "transform": {"type": "calc", "as": "signed", "expr": "@sex == 'Men' ? -@pop : @pop"},
    "dims": {
        "x": {"column": "signed", "grid": true, "axis": {"labels": {"props": {"text": "=format(max(@x, -@x), ',.0f')"}}}},
        "y": {"column": "age", "type": "categorical", "reverse": true},
        "sex": {"column": "sex", "legend": {}, "categories": {"Men": "light-dark(#1E4F77, #6FA8DC)", "Women": "#C3423F"}},
        "pop": {"column": "pop", "format": ",.1f"}
    },
    "hover": {"value": false, "columns": ["sex", "pop"]},
    "marks": {"type": "bar", "by": "sex"}
}
```

## Dodged bars with error bars

`dodge` puts the bars of the periods side by side in the band of their month,
a `rule` with the same `dodge` is at the middle of the bar of its period, from
`lo` to `hi` (`y0`, `y1`), on the scale of `y`. The legend draws the rects of
the bars (`"symbol": "rect"`), not the rule through them. The bounds are
in the hover by `columns` (the ends of ranges are not by default).

<!-- data/recipes/errorbars.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "temperature.csv",
    "title": "Vienna is warmer in every month than it used to be",
    "subtitle": "mean temperature at Hohe Warte in °C, the means of 30 years with their 95% confidence intervals",
    "source": "GeoSphere Austria (klima-v2-1d), CC BY 4.0",
    "height": 300,
    "dims": {
        "x": {"column": "month", "type": "categorical"},
        "y": {"column": "value", "name": "mean", "format": ".1f", "zero": true, "grid": true, "axis": {"format": ".0f"}},
        "period": {"column": "period", "legend": {"symbol": "rect"}, "categories": {"1961–1990": "#9EC5E8", "1996–2025": "#C3423F"}},
        "lo": {"column": "lo", "name": "lower", "format": ".1f"},
        "hi": {"column": "hi", "name": "upper", "format": ".1f"}
    },
    "hover": {"columns": ["period", "lo", "hi"]},
    "marks": [
        {"type": "bar", "by": "period", "dodge": true},
        {"type": "rule", "by": "period", "dodge": true, "y0": "lo", "y1": "hi", "stroke": "var(--gen-vis-text-color, #333)", "stroke-width": 1.5}
    ]
}
```

## A scatter plot of bubbles with labels

The size of a point is a dim on a `sqrt` scale (circle areas proportional to
the population, `zero: true` so the smallest one is not a dot), its hover is
the one of the nearest point (`"mode": "point"`, the country as its title and
the values below it). The names are a `label` with `"overlap": false`: each at a
free side of its point, the largest points first, the ones without room are left out. The points have the color of their group, a column
of a `calc` transform (below or above the EU average) with its categories
and a legend; `x` is a log scale with fixed ticks (`axis.values`), so the
two rich outliers do not squeeze the others.

<!-- data/recipes/bubbles.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "scatter.csv",
    "title": "The poorer EU countries grew faster",
    "subtitle": "GDP per capita 2015 (log scale) and the average growth of real GDP per capita 2015–2025, circle area: population 2025",
    "source": "Eurostat (prc_ppp_ind, nama_10_pc, demo_pjan)",
    "height": 380,
    "transform": {"type": "calc", "as": "group", "expr": "=@gdp_pc < 100 ? 'below' : 'above'"},
    "dims": {
        "x": {"column": "gdp_pc", "name": "GDP per capita 2015", "format": ",.0f", "grid": true, "pad": 0.06, "scale": {"type": "log"},
            "axis": {"values": [50, 75, 100, 150, 200, 300], "title": {"name": "GDP per capita 2015, in PPS, EU = 100"}}},
        "y": {"column": "growth", "name": "Growth", "format": ".1f", "grid": true, "pad": 0.08, "axis": {"title": {"name": "Real GDP per capita, growth per year, %"}}},
        "pop": {"column": "pop", "name": "Population, m", "format": ",.1f", "zero": true, "hover": {}, "scale": {"type": "sqrt", "range": [0, 26]}},
        "country": {"column": "country", "fromData": false, "legend": false},
        "group": {"column": "group", "legend": {}, "categories": {
            "below": {"name": "below the EU average of 2015", "color": "#C3423F"}, "above": {"name": "above it", "color": "light-dark(#1E4F77, #6FA8DC)"}}}
    },
    "hover": {"mode": "point", "title": "{country}", "columns": ["x", "y", "pop"]},
    "marks": [
        {"type": "point", "by": ["country", "group"], "r": "pop", "fill-opacity": 0.75, "stroke": "var(--gen-vis-background, white)", "stroke-width": 1.5, "highlight": {"fill-opacity": 1, "stroke": "var(--gen-vis-text-color, #1F2328)", "stroke-width": 2}, "others": {"opacity": 0.3}},
        {"type": "label", "text": "@country", "overlap": false, "font-size": 11, "halo": true},
        {"type": "rule", "x": 100, "layer": "below", "stroke": "var(--gen-vis-line-color, #9AA0A8)"},
        {"type": "rule", "y": 0, "layer": "below", "stroke": "var(--gen-vis-line-color, #9AA0A8)"}
    ]
}
```

## A donut with a control

A polar chart (`coord`) of an `arc` per source, stacked into a ring, with a
hole of an expression of the radius (`innerRadius`). The filter keeps the year
and the country of the select: `@country` is the column of the row,
`@globals.country` the global of the control. The legend has only the
sources of the selected country (`onlyData`), e.g. no nuclear of Austria. A
`label` writes the share into its slice where it fits (`anchor: "inside"`),
else beside it (`text-overflow: "outside"`).

<!-- data/recipes/donut.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "energy.csv",
    "title": "Electricity generation of {country}, 2024",
    "subtitle": "shares by source: half of Austria's from hydro, two thirds of France's from nuclear, half of Poland's from coal",
    "source": "Eurostat (nrg_bal_peh); other: bioenergy, oil, waste, pumped storage",
    "coord": "polar",
    "height": 320,
    "globals": {"country": "Austria"},
    "controls": [{"type": "select", "global": "country", "name": "Country", "values": {"column": "country"}}],
    "filter": "@country == @globals.country and @year == 2024",
    "dims": {
        "x": {"column": "twh_share", "format": ".0%", "axis": false},
        "source": {"column": "source", "legend": {"onlyData": true}, "categories": {
            "Coal": "#5B5B5B", "Gas": "#B07AA1", "Nuclear": "#F28E2B", "Hydro": "#4E79A7", "Wind": "#76B7B2", "Solar": "#EDC948", "Other": "#BAB0AC"}}
    },
    "marks": [
        {"type": "arc", "by": "source", "stack": true, "stroke": "var(--gen-vis-background, white)", "stroke-width": 2, "innerRadius": "@radius * 0.6", "others": {"opacity": 0.4}},
        {"type": "label", "by": "source", "stack": true, "anchor": "inside", "innerRadius": "@radius * 0.6",
        "props": {"text-overflow": "outside", "pointer-events": "none"}, "text": "@x:formatted", "font-size": 12}
    ]
}
```

## A choropleth with labels

The regions of the TopoJSON are joined to the rows by `nuts` (`geo.join`) and
filled by the scale of colors of the rate (`"fill": "rate"`). A `text` per
region at its center writes the value, centered by default, with a halo. The
legend of a dim of a continuous scale of colors is its color bar.

<!-- data/recipes/map.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "states.csv",
    "title": "Unemployment in Vienna is more than twice as high as in the west",
    "subtitle": "unemployment rate by state 2025, in % of the labour force aged 15–74",
    "source": "Eurostat (lfst_r_lfu3rt); boundaries: © EuroGeographics",
    "coord": "geo",
    "height": 320,
    "geo": {"data": "../geo/austria.json", "join": "state", "projection": {"type": "conicConformal", "parallels": [46, 49]}},
    "dims": {
        "state": "nuts",
        "rate": {"column": "rate", "name": "Unemployment rate, %", "format": ".1f", "zero": true, "legend": {}, "hover": {},
                 "scale": {"type": "sequential", "interpolator": "Blues"}}
    },
    "marks": [
        {"type": "region", "by": "state", "fill": "rate", "stroke": "var(--gen-vis-background, white)", "highlight": {"stroke": "var(--gen-vis-text-color, #333)"}},
        {"type": "text", "by": "state", "text": "@rate:formatted", "font-size": 11, "halo": true, "fill": "var(--gen-vis-text-color, #222)"}
    ]
}
```

## Lines with labels at their ends and a switch

A radio button switches the column of `y` between the values and an index of
the first year (a `transform` of `index`): the column is a `match` of the
global. A line per country has the color and the width of its category: the
two countries of the title are listed with theirs, the other categories of
the data (`fromData`) have the gray of `common`. A text after the last point
of each line (`select: "last"`) writes the name, the texts are moved apart
vertically to at least 13 pixels (`spread`). The right margin is measured of
them. The rule at 100 is one of the index only (a `match` without a
value of the other entry leaves it out), below the axes (`"layer": "below"`).

<!-- data/recipes/lines.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "gdp.csv",
    "title": "Poland's economy grew by 43% since 2015, Germany's by 9%",
    "subtitle": "real GDP, {values:name}",
    "source": "Eurostat (nama_10_gdp), chain-linked volumes of 2020",
    "height": 320,
    "globals": {"values": "index"},
    "controls": [{"type": "radio", "global": "values", "name": "Values", "inImage": false,
        "values": [{"value": "abs", "name": "bn EUR"}, {"value": "index", "name": "Index 2015 = 100"}]}],
    "transform": {"type": "index", "column": "gdp", "as": "index", "by": "country", "base": {"year": 2015}},
    "dims": {
        "x": "year",
        "y": {"column": "=match(@values, {index: 'index'}, 'gdp')", "format": ",.0f", "grid": true},
        "country": {"column": "country", "fromData": "ascending", "common": {"color": "light-dark(#B8BDC4, #565D68)", "width": 1.5},
            "categories": {"Poland": {"color": "light-dark(#1E4F77, #6FA8DC)", "width": 2.5}, "Germany": {"color": "#C3423F", "width": 2.5}},
        "legend": false}
    },
    "marks": [
        {"type": "line", "by": "country", "stroke-width": "@width", "others": {"opacity": 0.35}},
        {"type": "text", "by": "country", "select": "last", "spread": 13, "dx": 6,
        "props": {"dominant-baseline": "middle"}, "text": "@name", "font-size": 12,
            "fill": "=@width > 2 ? @color : 'var(--gen-vis-muted-color, #5F6670)'", "font-weight": "=@width > 2 ? 600 : 400"},
        {
            "type": "rule",
            "y": "=match(@values, {index: 100})",
            "layer": "below",
            "stroke": "var(--gen-vis-line-color, #9AA0A8)"
        }
    ]
}
```

## A box plot

The quartiles and the median of the wages of every sector are columns
of its rows (an `aggregate` of the ops `q1`, `median` and `q3` by `sector`,
a column of each, named by the op), the whiskers end at the least and the
largest value within 1.5 times the interquartile range of the box (a
`calc` of the values inside, their `min` and `max` as `lo` and `hi`), the
values outside are the outliers. Every mark but the
outliers draws one row per sector (`by` the dim `x`, `select: "first"`):
the whisker a `rule` from `lo` to `hi`, its caps and the median `tick`s
across the band (`size` a share of it), the box a `bar` from `q1` (`y0`) to
`q3`. The sectors are in the order of their medians (`order` by them); the
hover of the nearest point (`"mode": "point"`) shows its country as its
title (a dim of a hover), its value and the quartiles of its sector.

<!-- data/recipes/boxplot.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "wages.csv",
    "title": "An hour in finance pays more than twice as much as one in hospitality",
    "subtitle": "wages and salaries per hour worked 2024 in the EU countries, in EUR; box: quartiles, whiskers: 1.5 times the interquartile range",
    "source": "Eurostat (lc_lci_lev), enterprises with 10 or more employees",
    "height": 340,
    "transform": [
        {"type": "aggregate", "column": "wage", "by": "sector", "op": ["q1", "median", "q3"]},
        {"type": "calc", "as": "inner", "expr": "=@q1 - 1.5 * (@q3 - @q1) <= @wage <= @q3 + 1.5 * (@q3 - @q1) ? @wage : null"},
        {"type": "aggregate", "column": "inner", "by": "sector", "op": ["min", "max"], "as": ["lo", "hi"]}
    ],
    "dims": {
        "x": {"column": "sector", "type": "categorical", "order": {"by": "median"}, "scale": {"padding": 0.4}},
        "y": {"column": "wage", "name": "Per hour", "format": ",.1f", "zero": true, "grid": true, "axis": {"format": ",.0f"}},
        "q1": {"column": "q1", "name": "Lower quartile", "format": ",.1f"},
        "median": {"column": "median", "name": "Median", "format": ",.1f"},
        "q3": {"column": "q3", "name": "Upper quartile", "format": ",.1f"},
        "country": {"column": "country", "fromData": false}
    },
    "hover": {"mode": "point", "layout": "lines", "title": "{x}, {country}", "columns": ["q1", "median", "q3"]},
    "marks": [
        {"type": "rule", "by": "x", "select": "first", "y0": "lo", "y1": "hi", "stroke": "var(--gen-vis-muted-color, #5F6670)"},
        {"type": "tick", "by": "x", "select": "first", "y": "lo", "size": 0.4, "stroke": "var(--gen-vis-muted-color, #5F6670)"},
        {"type": "tick", "by": "x", "select": "first", "y": "hi", "size": 0.4, "stroke": "var(--gen-vis-muted-color, #5F6670)"},
        {"type": "bar", "by": "x", "select": "first", "y": "q3", "y0": "q1", "fill": "#BBD7EE", "stroke": "light-dark(#1E4F77, #6FA8DC)", "highlight": {"stroke-width": 2.5}},
        {"type": "tick", "by": "x", "select": "first", "y": "median", "stroke": "light-dark(#1E4F77, #6FA8DC)", "stroke-width": 2.5},
        {"type": "point", "filter": "@inner == null", "r": 2.5, "fill": "none", "stroke": "light-dark(#1E4F77, #6FA8DC)", "highlight": {"r": 4.5, "fill": "light-dark(#1E4F77, #6FA8DC)"}}
    ]
}
```

## A scatter plot with trend lines

A `regression` of the change of the unemployment rate on the growth per
country writes the fitted value of every row (`trend`), a `line` of it per
country draws the trend through the range of the growth of the country
(Okun's law: the steeper the line, the more unemployment follows the
cycle). `method` fits other curves (`log`, `exp`, `poly`). The hover of the
nearest point has a crosshair (`cross`) through it, its title is the
country of the point.

<!-- data/recipes/trend.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "okun.csv",
    "title": "Unemployment in Spain follows growth the most",
    "subtitle": "change of the unemployment rate against real GDP growth, 2010–2025, with linear trends",
    "source": "Eurostat (nama_10_gdp, une_rt_a)",
    "height": 380,
    "transform": {"type": "regression", "column": "unemp_change", "x": "growth", "by": "country", "as": "trend"},
    "dims": {
        "x": {"column": "growth", "name": "GDP growth", "format": ".1f", "grid": true, "axis": {"format": ".1~f", "title": {"name": "Real GDP growth, %"}}},
        "y": {"column": "unemp_change", "name": "Change of unemployment", "format": "+.1f", "grid": true, "axis": {"format": "+.1~f", "title": {"name": "Change of the unemployment rate, pp"}}},
        "country": {"column": "country", "legend": {}, "categories": {"Austria": "#C3423F", "Germany": "light-dark(#1E4F77, #6FA8DC)", "Spain": "#E0A400"}},
        "year": "year"
    },
    "hover": {"mode": "point", "cross": true, "columns": ["country", "year"]},
    "marks": [
        {"type": "point", "by": "country", "r": 4, "fill-opacity": 0.7, "stroke": "var(--gen-vis-background, white)", "stroke-width": 1},
        {"type": "line", "by": "country", "y": "trend", "stroke-width": 2.5},
        {"type": "rule", "x": 0, "layer": "below", "stroke": "var(--gen-vis-line-color, #9AA0A8)"},
        {"type": "rule", "y": 0, "layer": "below", "stroke": "var(--gen-vis-line-color, #9AA0A8)"}
    ]
}
```

## A projection with a band

An `area` from `lo` (`y0`) to `hi` (`y`) draws the band of the projection
(here from its variant of lower to the one of higher migration), the rows
without bounds (the outcomes) are gaps of it; the outcome and the
projection are two `line`s of two columns, the first row of the projection is
its base year, an outcome, so they meet there. A `rect` from a date on (`x0`, to the end
without `x1`) with a `label` marks the period of the projection. A confidence band is drawn the same way. The bounds are columns of the data here; a `regression` or an
`aggregate` of quantiles (`q1`, `q3`, `quantile`) computes them of the
rows.

<!-- data/recipes/band.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "population.csv",
    "title": "How much Austria grows depends on migration",
    "subtitle": "population on 1 January in millions, the projection of 2022 with its band from lower to higher migration",
    "source": "Eurostat (demo_pjan; EUROPOP2023, proj_23np)",
    "height": 320,
    "dims": {
        "x": {"column": "date", "type": "date", "format": "%Y", "axis": {"format": "%Y"}},
        "y": {"column": "value", "name": "Population", "format": ".2f", "grid": true, "include": 8, "axis": {"format": ".1f"}},
        "forecast": {"column": "forecast", "name": "Projection", "format": ".2f"},
        "lo": {"column": "lo", "name": "Lower migration", "format": ".2f"},
        "hi": {"column": "hi", "name": "Higher migration", "format": ".2f"}
    },
    "hover": {"columns": ["forecast", "lo", "hi"]},
    "marks": [
        {"type": "area", "y": "hi", "y0": "lo", "fill": "light-dark(#1E4F77, #6FA8DC)", "fill-opacity": 0.18},
        {"type": "line", "y": "forecast", "stroke": "light-dark(#1E4F77, #6FA8DC)", "stroke-width": 2, "stroke-dasharray": "5 3"},
        {"type": "line", "stroke": "light-dark(#1E4F77, #6FA8DC)", "stroke-width": 2.5},
        {
            "type": "rect",
            "x0": "=literal('2022-01-01')",
            "label": "Projection",
            "layer": "below",
            "fill": "var(--gen-vis-band-color, #F1F2F4)"
        }
    ]
}
```

## A waterfall

The bars of the contributions start where the one before ends: the
`cumulative` sum of the contributions is the end of each bar, the end of
the bar before (a `window` of `lag`) its start, the total starts at 0. A
`bar` with `y0` draws them from `from` to `to`, its color of a dim of the
sign (`fill`), a `rule` from the end of each bar to the start of the next
one (pixels of the band: `@x:scaled + @x:bandwidth` to `@x:scaled +
@x:step`) connects them, a `label` above each bar writes its contribution
with its sign.

<!-- data/recipes/waterfall.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "contributions.csv",
    "title": "Why Austria's economy shrank in 2024",
    "subtitle": "contributions to the real GDP growth of Austria 2024, in percentage points (the total differs from their sum by rounding)",
    "source": "Eurostat (nama_10_gdp)",
    "height": 320,
    "transform": [
        {"type": "calc", "as": "delta", "expr": "=@total == 'yes' ? null : @value"},
        {"type": "cumulative", "column": "delta", "as": "end"},
        {"type": "window", "column": "end", "op": "lag", "as": "start"},
        {"type": "calc", "as": "from", "expr": "=@total == 'yes' ? 0 : (@start or 0)"},
        {"type": "calc", "as": "to", "expr": "=@total == 'yes' ? @value : @end"},
        {"type": "calc", "as": "top", "expr": "=max(@from, @to)"},
        {"type": "calc", "as": "sign", "expr": "=@total == 'yes' ? 'Total' : (@value < 0 ? 'Decrease' : 'Increase')"}
    ],
    "dims": {
        "x": {"column": "component", "type": "categorical", "order": "rows", "scale": {"padding": 0.25}},
        "y": {"column": "to", "format": ".1f", "grid": true},
        "sign": {"column": "sign", "legend": {"symbol": "rect"}, "categories": {"Increase": "#4B9847", "Decrease": "#C3423F", "Total": "light-dark(#1E4F77, #6FA8DC)"}},
        "value": {"column": "value", "name": "Contribution", "format": "+.1f"}
    },
    "hover": {"value": false, "columns": ["value"]},
    "marks": [
        {"type": "bar", "y0": "from", "fill": "sign"},
        {"type": "rule", "filter": "@total != 'yes'", "y": "end", "x0": "=@x:scaled + @x:bandwidth", "x1": "=@x:scaled + @x:step",
         "stroke": "var(--gen-vis-muted-color, #5F6670)", "stroke-dasharray": "2 2"},
        {"type": "label", "y": "top", "anchor": "top", "text": "=format(@value, '+.1f')", "font-size": 11},
        {"type": "rule", "y": 0, "layer": "below", "stroke": "var(--gen-vis-line-color, #9AA0A8)"}
    ]
}
```

## A lollipop chart

A `rule` from 0 (`x0`, a number on the scale of x) to the value (`x1`) at
the band of every country (`"y": "y"`) and a `point` at its end; the fill
of the points is an expression of the row, one country stands out. The
countries are in the order of their values, the labels after the points
(`dx` beyond the radius).

<!-- data/recipes/lollipop.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "rd.csv",
    "title": "Austria spends the second most on research in the EU",
    "subtitle": "gross domestic expenditure on research and development 2024, in % of GDP",
    "source": "Eurostat (rd_e_gerdtot)",
    "height": 560,
    "dims": {
        "x": {"column": "rd", "name": "R&D", "format": ".2f", "zero": true, "grid": true, "axis": {"format": ".1f"}},
        "y": {"column": "country", "order": {"by": "x", "descending": true}}
    },
    "marks": [
        {"type": "rule", "y": "y", "x0": 0, "x1": "x", "stroke": "#9AA0A8", "stroke-width": 1.5},
        {"type": "point", "r": 5, "fill": "=@y == 'Austria' ? '#C3423F' : 'light-dark(#1E4F77, #6FA8DC)'"},
        {"type": "label", "text": "@x:formatted", "anchor": "end", "dx": 9, "font-size": 11}
    ]
}
```

## A dumbbell chart

The two values of every country are rows of the data (`sex`), their least
and largest one are columns of every row of the country (`aggregate` with
`min` and `max`), so a `rule` of one row per country (`select: "first"`)
connects them; the points are the rows in the colors of their category, a
label after the larger one writes the gap. The countries are in the order
of the gap (`order` by a dim of it).

<!-- data/recipes/dumbbell.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "employment.csv",
    "title": "The gap between the employment of women and men is largest in Italy",
    "subtitle": "employment rate 2025, in % of the population aged 20–64, sorted by the gap",
    "source": "Eurostat (lfsi_emp_a)",
    "height": 600,
    "transform": [
        {"type": "aggregate", "column": "rate", "by": "country", "op": "min", "as": "lo"},
        {"type": "aggregate", "column": "rate", "by": "country", "op": "max", "as": "hi"},
        {"type": "calc", "as": "gap", "expr": "=@hi - @lo"}
    ],
    "dims": {
        "x": {"column": "rate", "name": "Employment rate", "format": ".1f", "grid": true, "pad": 0.05, "axis": {"format": ".0f"}},
        "y": {"column": "country", "order": {"by": "gap"}},
        "sex": {"column": "sex", "legend": {"symbol": "circle"}, "categories": {"Women": "#C3423F", "Men": "light-dark(#1E4F77, #6FA8DC)"}},
        "gap": {"column": "gap", "name": "Gap, pp", "format": ".1f"}
    },
    "hover": {"columns": ["sex", "gap"]},
    "marks": [
        {"type": "rule", "by": "y", "select": "first", "y": "y", "x0": "lo", "x1": "hi", "stroke": "light-dark(#BFC4CA, #565D68)", "stroke-width": 3},
        {"type": "point", "by": "sex", "r": 5.5, "stroke": "var(--gen-vis-background, white)", "stroke-width": 1},
        {"type": "label", "by": "y", "select": "first", "x": "hi", "anchor": "end", "dx": 10, "text": "=format(@gap, '+.1f')", "font-size": 11, "fill": "var(--gen-vis-muted-color, #5F6670)"}
    ]
}
```

## A slope chart

Two years as the categories of `x` (a point scale without padding: the
lines span the plot), a line per country, colored by a dim of the
direction of its change (a `window` of `diff` to the year before, its
`max` per country is the change of every row of the country, a `calc` of
its sign). The labels at the ends are texts of the first and the last row
of each line (`select`), moved apart (`spread`); the axis of the values is
left out, the labels are the values.

<!-- data/recipes/slope.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "slope.csv",
    "title": "Unemployment fell steeply in the south of the EU",
    "subtitle": "unemployment rate 2015 and 2025 in %: the five largest falls, every rise (in red) and Austria",
    "source": "Eurostat (une_rt_a)",
    "height": 440,
    "transform": [
        {"type": "window", "column": "rate", "by": "country", "order": "year", "op": "diff", "as": "diff"},
        {"type": "aggregate", "column": "diff", "by": "country", "op": "max", "as": "change"},
        {"type": "calc", "as": "trend", "expr": "=@change > 0 ? 'rising' : 'falling'"}
    ],
    "dims": {
        "x": {"column": "year", "type": "categorical", "scale": {"padding": 0}, "axis": {"position": "top", "tickMarks": false}},
        "y": {"column": "rate", "name": "Unemployment rate", "format": ".1f", "axis": false},
        "country": {"column": "country", "legend": false},
        "trend": {"column": "trend", "categories": {"falling": "light-dark(#1E4F77, #6FA8DC)", "rising": "#C3423F"}, "legend": false}
    },
    "hover": {"columns": ["country"]},
    "marks": [
        {"type": "line", "by": ["country", "trend"], "stroke-width": 2, "stroke-opacity": 0.85, "highlight": {"stroke-width": 3.5}, "others": {"opacity": 0.25}},
        {"type": "point", "by": ["country", "trend"], "r": 4, "stroke": "var(--gen-vis-background, white)", "stroke-width": 1.5, "others": {"opacity": 0.25}},
        {"type": "text", "by": ["country", "trend"], "select": "last", "spread": 13, "dx": 8, "props": {"dominant-baseline": "middle"}, "text": "=cat(@country, '  ', format(@y, '.1f'))", "font-size": 12, "others": {"opacity": 0.25}},
        {"type": "text", "by": ["country", "trend"], "select": "first", "spread": 13, "dx": -8, "props": {"dominant-baseline": "middle", "text-anchor": "end"}, "text": "=format(@y, '.1f')", "font-size": 12, "others": {"opacity": 0.25}}
    ]
}
```

## A bullet chart

Horizontal bars of the ranges, the largest one first (the lightest, from
the least value of the EU to the largest one), a thinner bar of the value
(its `height` a share of the band, centered) and a `tick` of the target
across 70% of the band (`size`). The ranges, the target and the value are
columns of a row per indicator, the dims of the bars on the scale of x.

<!-- data/recipes/bullet.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "targets.csv",
    "title": "Austria and the EU targets for 2030",
    "subtitle": "in %, 2025 (renewables 2024); bands: the least, the average and the largest value of the EU countries, line: the EU-wide target",
    "source": "Eurostat (lfsi_emp_a, edat_lfse_03, nrg_ind_ren)",
    "height": 260,
    "dims": {
        "x": {"column": "value", "name": "Austria", "format": ".1f", "zero": true, "grid": true, "axis": {"format": ".0f"}},
        "y": {"column": "indicator", "scale": {"padding": 0.3}},
        "target": {"column": "target", "name": "Target", "format": ".1f"},
        "low": {"column": "low", "name": "EU least"},
        "mid": {"column": "mid", "name": "EU average"},
        "high": {"column": "high", "name": "EU largest"}
    },
    "hover": {"columns": ["target", "low", "mid", "high"]},
    "marks": [
        {"type": "bar", "x": "high", "fill": "light-dark(#E8EBEE, #2B3038)"},
        {"type": "bar", "x": "mid", "fill": "light-dark(#D3D8DD, #424853)"},
        {"type": "bar", "x": "low", "fill": "light-dark(#BCC3CA, #565D68)"},
        {"type": "bar", "fill": "light-dark(#1E4F77, #6FA8DC)", "height": "=@y:bandwidth * 0.35"},
        {"type": "tick", "x": "target", "size": 0.7, "stroke": "#C3423F", "stroke-width": 2.5}
    ]
}
```

## A calendar heatmap

A cell per day: the week of the year (`%W`, weeks from Monday) and the
weekday (`%u`, 1 is Monday) of the date are columns of a `format`
transform, the dims of the bands of `x` and `y`. The weekdays are listed
categories with their names (the labels of the axis are the names of the
categories, as in a legend), the months are labels of fixed ticks at the
weeks of their first days. The hover of a cell is titled by the date (`title` of the template
of the nearest row, the date without a cell of its own).

<!-- data/recipes/calendar.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "prices.csv",
    "title": "Electricity is cheapest on spring and summer weekends",
    "subtitle": "day-ahead price in Austria per day of 2025, EUR/MWh",
    "source": "Bundesnetzagentur | SMARD.de via Energy-Charts, CC BY 4.0",
    "height": 220,
    "transform": [
        {"type": "format", "column": "date", "format": "%W", "as": "week"},
        {"type": "format", "column": "date", "format": "%u", "as": "weekday"}
    ],
    "dims": {
        "x": {"column": "week", "type": "categorical", "axis": {"tickMarks": false, "line": {"props": {"stroke": "none"}}, "values": ["00", "04", "08", "13", "17", "21", "26", "30", "35", "39", "43", "48"],
            "labels": {"props": {"text": "=match(@x, {'00': 'Jan', '04': 'Feb', '08': 'Mar', '13': 'Apr', '17': 'May', '21': 'Jun', '26': 'Jul', '30': 'Aug', '35': 'Sep', '39': 'Oct', '43': 'Nov', '48': 'Dec'})", "text-anchor": "start"}}}},
        "y": {"column": "weekday", "type": "categorical", "axis": {"tickMarks": false, "line": {"props": {"stroke": "none"}}}, "categories": {
            "1": {"name": "Mon"}, "2": {"name": "Tue"}, "3": {"name": "Wed"}, "4": {"name": "Thu"}, "5": {"name": "Fri"}, "6": {"name": "Sat"}, "7": {"name": "Sun"}}},
        "price": {"column": "price", "name": "Price", "format": ",.0f", "legend": {}, "scale": {"type": "sequential", "interpolator": "YlOrRd"}},
        "date": {"column": "date", "type": "date", "format": "%a, %-d %b %Y", "hover": {"cell": false}}
    },
    "hover": {"mode": "point", "value": false, "columns": ["date", "price"], "title": "{date}"},
    "marks": {"type": "cell", "fill": "price", "stroke": "var(--gen-vis-background, white)", "stroke-width": 1.5, "highlight": {"stroke": "var(--gen-vis-text-color, #1F2328)", "stroke-width": 2}}
}
```

## A diverging stacked bar of a survey

The bad answers are negative values, the good ones positive ones, the
neutral ones (fair) are split in half around the middle: a
`calc` of each side and a `fold` of the two give the neutral answers a row
on each side (the rows without a part are filtered out). A `"diverging"`
stack runs through the answers in their order from the left end to the
right one: the negative values are stacked in the reverse order, so the
neutral answers meet in the middle and the strong ones are outside. The
labels of the axis are the shares without their sign, the hover shows each
answer once (`filter`). The shares are written into their segments where
they fit (`"anchor": "inside"` of a text with the stack of the bars, the
ones which do not fit are left out), in a color of each answer (`text` of
the categories, white on the dark ones); the neutral share once, in the
middle (a text at `"x": 0` of the rows of the right side).

<!-- data/recipes/likert.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "likert.csv",
    "title": "In Austria, the poorer report worse health",
    "subtitle": "self-perceived health by household income, people aged 16 and over, 2025; the answers 'fair' split around the middle",
    "source": "Eurostat (hlth_silc_10), EU-SILC",
    "height": 300,
    "transform": [
        {"type": "calc", "as": "left", "expr": "=match(@answer, {'Very bad': -@share, 'Bad': -@share, 'Fair': -@share / 2})"},
        {"type": "calc", "as": "right", "expr": "=match(@answer, {'Very good': @share, 'Good': @share, 'Fair': @share / 2})"},
        {"type": "fold", "columns": ["left", "right"], "key": "side", "value": "part"},
        {"type": "filter", "expr": "@part != null"}
    ],
    "dims": {
        "x": {"column": "part", "format": ".0%", "grid": true, "axis": {"labels": {"props": {"text": "=format(max(@x, -@x), '.0%')"}}}},
        "y": {"column": "statement", "type": "categorical", "order": "rows"},
        "answer": {"column": "answer", "legend": {"symbol": "rect"}, "categories": {
            "Very bad": {"color": "#C3423F", "text": "white"}, "Bad": {"color": "#E8A09A", "text": "#222"},
            "Fair": {"color": "#D3D8DD", "text": "#222"}, "Good": {"color": "#9EC5E8", "text": "#222"},
            "Very good": {"color": "#1E4F77", "text": "white"}}},
        "share": {"column": "share", "name": "Share", "format": ".0%"}
    },
    "hover": {"value": false, "columns": ["answer", "share"], "filter": "@side == 'right' or @answer != 'Fair'"},
    "marks": [
        {"type": "bar", "by": "answer", "stack": "diverging", "stroke": "white", "stroke-width": 0.5},
        {"type": "text", "by": "answer", "stack": "diverging", "anchor": "inside", "font-size": 10, "fill": "@text",
        "props": {"pointer-events": "none"}, "text": "=if(@answer == 'Fair', '', format(@share, '.0%'))"},
        {"type": "text", "filter": "@answer == 'Fair' and @side == 'right'", "x": 0, "anchor": "center", "font-size": 10, "fill": "#222",
        "props": {"pointer-events": "none"},
         "text": "=format(@share, '.0%')"},
        {"type": "rule", "x": 0, "layer": "above", "stroke": "#5F6670"}
    ]
}
```

## An annotated line chart with arrows

Arrows point at what the text says: `"marker-end": "arrow"` (and
`"marker-start"`) of the `props` of a `rule` or a `line` draws an arrowhead
in the color of the stroke, in the page and in the exports. The marks of the notes have rows of their own (`data`), one
per note: a rule from `start` to `end` at the `y` of the row (columns of
the rows of the mark, on the scale of x as its dates), arrowheads at both
ends, is the period of the crisis, a rule from `from` to `to` points at the
peak, a `text` of the same row is its note. `include` gives the notes room
above the line; a `rule` at its date marks the event. The axis labels the
years (`"format": "%Y"`) once, at their first tick.

<!-- data/recipes/arrows.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "power.csv",
    "title": "Electricity prices are rising again",
    "subtitle": "Austria, monthly average of the day-ahead market until November 2026, EUR per MWh",
    "source": "Bundesnetzagentur | SMARD.de via Energy-Charts, CC BY 4.0",
    "height": 340,
    "dims": {
        "x": {"column": "date", "type": "date", "format": "%b %Y", "axis": {"format": "%Y"}},
        "y": {"column": "price", "name": "Price", "format": ".0f", "zero": true, "include": 600, "grid": true}
    },
    "marks": [
        {"type": "line", "stroke": "light-dark(#1E4F77, #6FA8DC)", "stroke-width": 2.5},
        {"type": "rule", "data": [{"y": 30, "start": "2021-09-01", "end": "2023-03-01"}], "x0": "start", "x1": "end",
            "stroke": "#C3423F", "stroke-width": 1.5,
        "props": {"marker-start": "arrow", "marker-end": "arrow"}},
        {"type": "text", "data": [{"x": "2022-06-01", "y": 30, "note": "Energy crisis"}], "text": "@note", "anchor": "top",
            "fill": "#C3423F", "font-size": 12, "font-weight": "bold"},
        {"type": "rule", "data": [{"x": "2022-08-01", "from": 565, "to": 505}], "y0": "from", "y1": "to", "stroke": "var(--gen-vis-text-color, #333)", "props": {"marker-end": "arrow"}},
        {"type": "text", "data": [{"x": "2022-08-01", "y": 565, "note": "Peak: 494 in August 2022"}], "text": "@note", "anchor": "end", "font-size": 11},
        {
            "type": "rule",
            "x": "=literal('2022-02-24')",
            "label": "Invasion of Ukraine",
            "layer": "below",
            "stroke": "#888",
            "stroke-dasharray": "3 3"
        }
    ]
}
```

## Boundary lines with labels above the plot

Limits, thresholds or breaks of a series as vertical lines, each
with its label above the plot area: `rule`s with a `label` of
`"position": "outside"`. The labels are centered on their lines, the
margin at the top grows to fit them; labels which would overlap (lines close
together, e.g. 30 and 35 in a narrow chart) stack in rows, so no pixel
expressions are needed. The lines are below the marks; `"layer": "above"`
draws one above them, `facet` limits one to some facets. The bins of the
values are a `bin` transform, a line from `lo` to `hi` per class draws
their steps, a `calc` divides the counts of 30 years by 30.

<!-- data/recipes/limits.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "hot-days.csv",
    "title": "Vienna has more than twice as many hot days as it used to",
    "subtitle": "days per year by their highest temperature at Hohe Warte, in classes of 1 °C",
    "source": "GeoSphere Austria (klima-v2-1d), CC BY 4.0",
    "height": 300,
    "transform": [
        {"type": "bin", "column": "value", "edges": [{"from": 20, "to": 40, "step": 1}], "by": ["period"], "as": "n", "start": "lo", "end": "hi"},
        {"type": "calc", "as": "days", "expr": "=@n / 30"}
    ],
    "dims": {
        "x": {"column": "lo", "name": "Class from", "domain": [20, 40], "axis": {"title": "Maximum temperature of the day in °C"}},
        "y": {"column": "days", "name": "Days per year", "zero": true, "grid": true, "format": ",.1f"},
        "period": {"column": "period", "legend": {"symbol": "line"}, "categories": {
            "before": {"name": "1961–1990", "color": "#5BA3D0"}, "after": {"name": "1996–2025", "color": "#C3423F"}}}
    },
    "marks": [
        {"type": "line", "by": "period", "x0": "lo", "x1": "hi", "stroke-width": 2},
        {
            "type": "rule",
            "x": 25,
            "label": {"text": "summer day", "position": "outside"},
            "layer": "below",
            "stroke": "#999",
            "stroke-dasharray": "4 2"
        },
        {
            "type": "rule",
            "x": 30,
            "label": {"text": "hot day", "position": "outside"},
            "layer": "below",
            "stroke": "#C3423F",
            "stroke-dasharray": "4 2"
        },
        {
            "type": "rule",
            "x": 35,
            "label": {"text": "35 °C", "position": "outside"},
            "layer": "below",
            "stroke": "#C3423F",
            "stroke-dasharray": "4 2"
        }
    ]
}
```

## Levels above growth rates in panels

Two plots of their own marks below each other, sharing x: `panels`, each
with its marks, its value dim (the dim of `y` of its marks, here `gdp` and
`growth`, each with its own axis) and a `height` as a weight (the levels
get two thirds of the height). With `facets` of a dim the panels are the
rows and the countries the columns of a grid: the levels have a scale per
country (the default), the growth rates one of the row (`"growth":
"row"`), so they compare across countries, x is shared by all. The labels
of x are at the bottom panel only, the titles of the panels are the
headers of the rows. The bars of the growth start at 0, the lines of the
levels do not: a dim takes the options of the marks of its own panel. See
[panels](definition.md#panels); panels in columns, e.g. a scatter plot with
the histograms of x and y beside it, in
[rows and columns](definition.md#panels-in-rows-and-columns).

<!-- data/recipes/panels.json -->
```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "gdp.csv",
    "title": "Austria's economy has stalled since 2022, Poland's keeps growing",
    "subtitle": "bn EUR of 2020 (a scale per country) and growth in %",
    "source": "Eurostat (nama_10_gdp), chain-linked volumes of 2020",
    "height": 340,
    "filter": {"country": ["Austria", "Germany", "Poland"]},
    "dims": {
        "x": {"column": "year", "interval": "year", "format": "%Y", "axis": {"ticks": 3}},
        "gdp": {"column": "gdp", "name": "GDP", "format": ",.0f", "grid": true, "ticks": 4},
        "growth": {"column": "growth", "type": "numeric", "name": "Growth", "format": "+.1f", "grid": true, "ticks": 3},
        "country": {"column": "country", "categories": {"Austria": {}, "Germany": {}, "Poland": {}}}
    },
    "facets": {"by": "country", "scales": {"x": "shared", "growth": "row"}},
    "panels": [
        {"title": "GDP", "height": 2, "marks": {"type": "line", "y": "gdp", "stroke": "light-dark(#1E4F77, #6FA8DC)", "stroke-width": 2}},
        {"title": "Growth", "marks": {"type": "bar", "y": "growth", "fill": "=@growth < 0 ? '#C3423F' : '#5BA3D0'"}}
    ]
}
```

## Things to know

- The default locale is `en` (`1,234.5`, English months and buttons):
  `"locale": "de"` for German ones, `language` for the ones of the texts.
- The categories of a vertical axis run from the top down, `reverse` puts the
  first one at the bottom; a horizontal axis runs from the left.
- The keys of an object of a `filter`, the names of `by` and of
  `hover.columns` are dims; a column of the data which names no dim is the
  dim of its column, so `{"year": "@globals.year"}` needs no dim `year`.
- In expressions of rows (filters, the attributes of marks) a dim or a column
  comes before a global of the same name, `@globals.<name>` is the global.
  The values of a filter object are of the globals only (no row), so there
  `{"year": "@year"}` is the dim `year` equal to the global `year`.
- A dim which only names a column and groups the rows of a mark which draws
  in the colors of its categories (`by` of a line, an area, a bar, a point
  or a text without a color of its own) has the categories of the data and
  the colors of the default scheme; `"fromData": false` draws them in one
  color. The props of the categories, e.g. `@name`, come before the columns
  of the row in the attributes of a mark.
- Inside a mark only its attributes are expressions of the rows; its options
  (`type`, `by`, `curve`, ...) can be expressions of the globals, e.g.
  `"curve": "=match(@smooth, {yes: 'monotoneX'}, 'linear')"`.
- The margins are measured of the axes and of the texts and labels of
  marks beyond the plot area (of cartesian charts); give a side only
  where the page needs a fixed one, e.g. charts aligned with each other, or
  give the sides of a house style once as css variables
  (`--gen-vis-margin-left`).
- The DOM names of 5.0: the group of a mark is `g.vis-mark` with
  `data-mark` (its id, `mark-<index>` by default) and the class of its type
  (`vis-mark-line`, `vis-mark-bar`, ...), the cells of the hover
  and the axes have `data-dim`.
- `gen-vis check def.json` checks a definition with its data (the schema
  and `validateDef`), `gen-vis export` prints the same warnings before it
  draws.
