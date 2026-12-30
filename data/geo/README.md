# Geometries of the example maps

`austria.json` and `europe.json` are TopoJSON built from the GISCO data of
Eurostat, © EuroGeographics for the administrative boundaries, see the
[terms of use](https://ec.europa.eu/eurostat/web/gisco/geodata/administrative-units).
`world.json` is the one of [world-atlas](https://github.com/topojson/world-atlas)
(`countries-110m.json`, version 2.0.2) of [Natural Earth](https://www.naturalearthdata.com)
(public domain).

- `austria.json`: the nine Bundesländer (NUTS 2 2021, 1:3 million), object
  `states`, the ids are the NUTS codes, the properties `name` and `code`, the
  abbreviation of the data of `sprit-nuts`, e.g. `W`.
- `europe.json`: the countries (2020, 1:20 million), clipped to a circle of
  60° around 10° E, 52° N, the centre of the azimuthal maps of Europe, so any
  frame of such a map (also a tall one of a phone) shows whole countries, not
  the edge of the file (e.g. without overseas departments, without the
  Canary Islands, so a map fitted to Europe is not smaller), object
  `countries`, the ids are ISO codes, but `UK` (Kosovo is a part of `RS`), the
  properties `id` and `name`; built by `europe.sh` (mapshaper).
- `austria-districts.json`: the political districts of Austria of Statistik
  Austria ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/), 1
  January 2026), objects `districts` (ids of the districts, property `NAME`)
  and `states`, simplified along their shared arcs, the one of the energy
  dashboard of WIFO.
- `austria-districts-wien.json`: the political districts of Austria with
  Vienna as its 23 Gemeindebezirke (ids `901` to `923`, e.g. `Innere
  Stadt`, instead of `900`), objects `districts` (116, ids of the districts,
  properties `id` and `NAME`, the names of the other districts as in
  `austria-districts.json`) and `states` (ids `1` to `9`, property `NAME`),
  dissolved of the Gemeinden of Statistik Austria ("Gliederung Österreichs
  in Gemeinden", `OGDEXT_GEM_1`, 1 January 2026, [CC BY
  4.0](https://creativecommons.org/licenses/by/4.0/), "Datenquelle:
  Statistik Austria - data.statistik.gv.at", downloaded 13 December 2026),
  the names of the districts of "Gliederung Österreichs in Politische
  Bezirke" (`OGDEXT_POLBEZ_1`); one topology, so the borders of the states
  are the ones of the districts, simplified with mapshaper (about 300 m,
  in Vienna 20 m, so its inner districts keep their shapes in a zoom of
  Vienna), for `data/panels/districts-map.json`.
- `austria-municipalities.json`: the Gemeinden of Austria with Vienna as its
  23 Gemeindebezirke, of the same source and day as
  `austria-districts-wien.json` (`OGDEXT_GEM_1`, 1 January 2026, CC BY 4.0,
  downloaded 25 December 2026), objects `municipalities` (2,114, ids of five
  digits, property `name`), `districts` (116, merged of the municipalities by the
  first three digits of their ids) and `states` (for their borders),
  simplified with mapshaper (700 m, in Vienna 30 m, the 150 whose area or
  neighbours would change too much 120 m; on a grid of 12,000), the id is only the one of the feature,
  below the 512 kB a file of the image server, for
  `data/maps/municipalities.json`.
- `world.json`: the countries (1:110 million), object `countries`, the ids
  are ISO codes of two letters (Kosovo, Northern Cyprus and Somaliland
  without one), French Guiana (`GF`) and Svalbard (`SJ`) are features of
  their own, not parts of France and Norway, the property `name`, small
  countries are missing, e.g. Malta.

All are simplified and quantized, they are for maps of the size of a page.
