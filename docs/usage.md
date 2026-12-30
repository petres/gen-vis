# Usage

How a page draws charts from definitions: the browser module, the
core's JavaScript API and the Vue component, their props, events and slots,
images and styles; then the [static export](#static-export) (SVG, the export
page and the CLI `gen-vis`) and the [extensions](#extensions) (own mark types,
coordinate systems, schemes and defaults, the check outside the browser). The
definitions themselves are in [definition](definition.md).

```sh
npm install @preschen/gen-vis
```

The package is a core without a framework (`createGenVis`, see
[JavaScript](#javascript)), with the browser module for pages without a
bundler and an adapter of Vue 3 (`@preschen/gen-vis/vue`, see [Vue
component](#vue-component)), `vue` is an optional peer dependency.

## Browser module

The browser module includes d3 and the styles, for pages without a
bundler, e.g. from a CDN (`dist-lib/esm/gen-vis.js`): it is one file of
about 120 kB (gzipped) and fetches optional parts, e.g. for maps, from `chunks/`
next to it when a chart needs them:

```html
<div class="genVis" data-def-file="/data/bev/def.json"></div>

<script type="module">
import { mountGenVisByClass } from 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/gen-vis.js';
mountGenVisByClass('genVis');
</script>
```

The page needs a web server, also on your own computer (e.g. `npx serve` in its
directory): a browser does not load the definition and the data of a page opened as a
file (`file:`).

The module also sets `mountGenVisElement`, `mountGenVisByClass` and
`unmountGenVisElement` as globals of the window, e.g. for the scripts of a
page which run after it is loaded. (The single file `dist-lib/gen-vis.js`
and the core loader `gen-vis.core.js` of gen-vis 4 are gone, they had no
user; a page loads the module.)

It contains no Vue. A page that loads Vue 3 as a script (the global
`Vue` from `vue.global.prod.js`, or `vue` in its import map) gets a
component for its own Vue from the file of the Vue adapter next to it,
`vue-adapter.js` (it imports the module, 1.2 kB more; since 6.0 the module
itself has not the adapter): `vuePlugin(Vue)` is the
plugin which registers `<GenVis>` (its `component` is the component),
`createVueComponent(Vue)` the component itself, the same as the [Vue
component](#vue-component):

```js
import * as Vue from 'vue';
import { vuePlugin } from 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/vue-adapter.js';
Vue.createApp(App).use(vuePlugin(Vue)).mount('#app');
```

With a bundler it is the same module: `@preschen/gen-vis` is
`dist-lib/esm/gen-vis.js`, the Vue adapter `dist-lib/esm/vue.js`, `/check`
`dist-lib/esm/check.js` (the package has one build since 6.0, with d3 and its
other dependencies inside, so an application resolves none of them).
`@preschen/gen-vis/esm` is the module too, with its types (`types/esm.d.ts`,
the ones of the main entry).

`npm run lib` builds it in `dist-lib/esm/`, with the [export
page](#export-page). `npm run upload` copies all of `dist-lib/`
to your own server (`GEN_VIS_UPLOAD` in `.env`): the module is
unversioned, a page loads the latest upload. The upload also writes
compressed copies next to the files (`.br`, `.gz`) for servers which send
them as they are, e.g. nginx with `brotli_static` and `gzip_static`; a CDN
compresses them itself.

`mountGenVisByClass(className)` mounts all elements with the class which are
not mounted yet and returns their visualisations, `mountGenVisElement(element,
props)` mounts a single element (again, if it is mounted) and returns its
visualisation, e.g. for its [methods](#png), both set the class `vis-mounted` of
the element (the class is not what makes it mounted, e.g. a copy of a mounted
element with the class is mounted too). `unmountGenVisElement(element)` removes the visualisation, e.g.
before a page of a single page application removes the element.
The props are taken from the `data-` attributes, see below, and from `props`,
e.g. the events:

```js
mountGenVisElement(element, { onSelect: e => location.href = `/region/${e.key}` });
```

## JavaScript

`createGenVis(element, props)` draws a visualisation at the end of an element
(in a new element `.vis-outer`) and returns it, `props` are the
[props](#props), the listeners of the [events](#events-and-slots) (`onHover`,
`onSelect`, `onRendered`, `onError`, `'onUpdate:state'`) and the functions of
the slots (`slots`). Of the visualisation `update(props)` changes props, the
ones given together are applied together (in a microtask): a new `def`,
`defFile` or `data` is loaded again, a new `state`, new `globals` and a new
`highlight` are applied without it, the buttons follow theirs, a prop which
is not given keeps its value, `undefined` is its default. `on(event, fn)` and
`off(event, fn)` are the listeners of the events, `state` the changes of the
user (see [state](#state)), `props` the props it has, `el` its element,
`destroy()` removes it (its observers and the listeners of the document),
the [methods](#png) of the files are its methods, too:

```js
import { createGenVis } from '@preschen/gen-vis';

const chart = createGenVis(document.getElementById('chart'), {
    defFile: '/data/bev/def.json',
    download: true,
    'onUpdate:state': state => localStorage.chart = JSON.stringify(state),
});
chart.on('select', e => console.log(e.key));
chart.update({ globals: { lang: 'en' } });
```

A change only draws what it needs: a new state, new globals and a toggle of
a legend draw a new view of the rows already loaded (without loading or
transforming them again), a new width (it fills its element unless the
definition has a `width`) draws the plots again, the hover draws only
itself. A definition, state, globals or defaults object which the page changes in place
is a new one only with `update` (the chart keeps a copy of the ones it applied, also the
images and exports are of them; a watched prop of the Vue component is updated by Vue).

The package has the types of TypeScript, e.g. of the props, the events, the
visualisation and the methods, and of the definitions (`Definition` and its
parts, e.g. `Dim`, `Mark` and `Control`), of the [schema](definition.md#schema), so an
editor checks a definition of the code (TypeScript 5.0 or newer, of every
`moduleResolution`: `bundler`, `node16`/`nodenext` and the older `node`):

```ts
import type { Definition, Mark } from '@preschen/gen-vis';

const line: Mark = { type: 'line', by: 'land' };
const def: Definition = { data: 'data.csv', dims: { x: 'Jahr', y: 'Einwohner', land: 'Bundesland' }, marks: line };
```

An application gets the module as a page does: one file of about 120 kB gzipped
(Vite and webpack 5 copy the parts and the fonts next to it as they are).
Optional parts load on demand, from `chunks/`. The sizes are gzipped and rounded: the check of the
definitions (~56 kB, with the texts of the schema) with the first one of `check` (on a local page after the first draw, see the prop), the colors of d3
(`d3-scale-chromatic`, ~8 kB) for definitions which name a scheme or an
interpolator, the parts of maps (`d3-geo`, `topojson-client`, their mark
types, ~18 kB) with the first map, the zoom of maps (~2 kB) for one with
`zoom`, the parts of polar charts (~7 kB) with
the first one, the rare scales and curves (~5 kB: `log`, `pow`, `sqrt`,
`sequential`, `threshold`, `symlog`, `quantile`, `diverging`, ... and the
curves other than `linear`, `linearClosed` and `monotoneX`) for
definitions which name one,
the transforms (~8 kB), the canvas of many marks (~5 kB), the labels inside areas (~5 kB), the layout of
panels (~3 kB), the legend of scales of colors (~3 kB), the languages of
`Intl` (~1 kB) other than `de` and `en`, the parquet reader (~18 kB) for
parquet data, the PNG, the SVG and the CSV (~10 kB) with the first one, and
the hover (~8 kB) when the browser is idle after the first chart is drawn, or
with the first move of a pointer or key on a chart, which it then shows.

### Parquet

The parquet reader reads snappy, the compression of arrow (R, Python), pandas
and duckdb by default. A page whose files are compressed otherwise (gzip,
brotli, zstd, e.g. polars by default, or lz4) registers the decompressors
once, before its charts load, e.g. the ones of
[hyparquet-compressors](https://www.npmjs.com/package/hyparquet-compressors)
(75 kB gzipped, most of it brotli):

```js
import { registerCompressors } from '@preschen/gen-vis';
import { compressors } from 'hyparquet-compressors';
registerCompressors(compressors);
```

(of `@preschen/gen-vis/check` for scripts which read data with `parseData`).
Without them a chart of such a file shows an error which names its
compression. The CLI (`gen-vis export`, `gen-vis check`) reads snappy only:
write the files with snappy, e.g. `compression="snappy"` of polars.

## Vue component

```js
import GenVis from '@preschen/gen-vis/vue';

app.use(GenVis);
```

```html
<GenVis def-file="/data/bev/def.json"/>
<GenVis :def="def" :data="rows"/>
```

`import { GenVis } from '@preschen/gen-vis/vue'` registers the component
locally instead. The adapter uses the Vue of the application (`vue`, a peer
dependency), the component draws the visualisation of `createGenVis` in its
element, with the same props, `v-model:state`, the events, the slots (Vue
draws them, with the components and plugins of the application, they follow
the data of the page they use) and the [methods](#png) of a ref. Its props
are watched (`state`, `globals`, `highlight` and `defaults` deeply). `createVueComponent(Vue)`
and `vuePlugin(Vue)` of `@preschen/gen-vis/vue` are the component and the
plugin of another Vue, the types are the ones of `@preschen/gen-vis/vue`.

## Props

| Prop       | Attribute       | Description |
|------------|-----------------|-------------|
| `defFile`  | `data-def-file` | url of the definition; with `def` the url of its file, its parents and data are relative to it (e.g. a definition edited on a page). A definition file needs the [`$schema`](definition.md#schema) of gen-vis 6 or 5 (in itself or a parent), a `def` object may have none, also beside a `defFile`: a file outlives the page and may be one of gen-vis 4, an object is written with the code of the page |
| `def`      | `data-def`      | the definition, an object or a JSON string |
| `data`     | `data-data`     | the data as rows, a CSV/JSON string or bytes (an `ArrayBuffer` or `Uint8Array`, parquet or the text of CSV/JSON), if not given it is loaded from the `data` url of the definition |
| `debug`    | `data-debug`    | shows the prepared definition, with the warnings of `check` |
| `check`    | `data-check`    | logs the warnings of the check of the definition in the console, e.g. unknown mark types, while it is written, the check is only loaded then. Not given: on a local page (`file:`, `localhost` or `*.localhost`, `127.0.0.1`, `[::1]`, a host of a private network, `10.*`, `172.16.*` to `172.31.*`, `192.168.*`) after the first draw, of each definition once, with a note of it first; elsewhere not. `true` on every page, before the draw; `false` never (also not the hint of a chart whose marks draw nothing: once per chart, it names the check) |
| `state`    | `data-state`    | the changes of the user, see [state](#state), the attribute is JSON |
| `highlight` | `data-highlight` | the rows highlighted by the page, values of dims, e.g. `{"country": "AT"}` of the hover of another chart, see [linked charts](#linked-charts), the attribute is JSON |
| `globals`  | `data-globals`  | the globals of the page, e.g. the language or the year of a menu of the page, also of hidden controls, see [globals](definition.md#globals-and-controls), the attribute is JSON |
| `defaults` | `data-defaults` | the defaults of the parts instead of the built-in ones, e.g. `{"axis": {"padding": 2, "tickMarks": {"size": 4, "inset": 0}}, "margins": {"left": 60}}` for all axes and the left margin, the values of the definition take precedence, see [defaults](definition.md#defaults), the attribute is JSON |
| `download` | `data-download` | a button at the right of the footer to save it as a PNG, a string is the name of the file (default the title) |
| `copy`     | `data-copy`     | a button at the right of the footer to copy the PNG to the clipboard (only on https or localhost) |
| `csv`      | `data-csv`      | a button at the right of the footer to save the data shown as CSV, a string is the name of the file (default the title) |
| `svg`      | `data-svg`      | a button at the right of the footer to save it as an SVG, see [static export](#static-export), a string is the name of the file (default the title) |
| `table`    | `data-table`    | a button at the right of the footer which shows the rows shown as a table instead of the plots, and the chart again, see [the data](#accessibility-and-the-data) |
| `imageWidth` | `data-image-width` | the width of the PNG in pixels (the chart is laid out at it, also a definition with a `width` of its own), the one of the definition otherwise or 800, `screen` for the one on the screen (as it is seen, e.g. on a phone) |
| `lazy`     | `data-lazy`     | draws the visualisation only when it is near the viewport, `true` within one height of the viewport, a string is the `rootMargin` of the `IntersectionObserver`, e.g. `"800px 0px"`, a number or a length without a unit is pixels, e.g. `800` or `"800"` (a margin the browser refuses is the default one, with a warning); its files are loaded ahead (three heights) when the browser is idle, see [lazy loading](#lazy-loading) |
| `nonce`    | `data-nonce`    | the nonce of a content security policy of the page (`style-src 'nonce-…'`), for the stylesheets the package adds to the page, see [content security policy](#content-security-policy) |

The attributes are strings: `data-download`, `data-csv`, `data-svg`,
`data-copy`, `data-table`, `data-check`, `data-debug` and `data-lazy` without a value or
`"true"` are on, `"false"` is off, another value of `data-download`,
`data-csv` or `data-svg` is the name of the file, of `data-lazy` the margin.

Every visualisation has its own state, several of them can be used on a page.
If `def`, `defFile` or `data` change (`update` of [createGenVis](#javascript),
a new prop of the component), the visualisation is loaded again, also of
other `defaults` (a new object of the same content of `def` or `defaults`
is not loaded again, e.g. one written in a template of Vue, new data
always is), a new `state` or new `globals` are applied without
loading it again. Errors are shown in place of
the visualisation, e.g. of a definition or data which can not be loaded;
an error of the draw of a loaded definition, e.g. of a value of a control
whose marks can not be drawn, is shown below its title and controls, so the
user can choose another value: a new state, new globals or another width
draw it again.

## Events and slots

Besides `update:state` (see [state](#state)) the visualisation emits `rendered`
once it is drawn, again after every load of a new definition or new data
(and after a draw which failed before succeeds), `error` with the message of an error and
`hover` and `select` (a click, a tap or enter and space of the hover by the
keyboard, a click or a tap also of a chart with `"hover": false`) with the rows under the mouse, `hover` with `null` at its end (also
when the chart is drawn anew, e.g. of a new definition, or destroyed), the
events of the component, the listeners of `on(event, fn)` of
[createGenVis](#javascript) and of its props `onHover`, `onSelect`,
`onRendered`, `onError` and `'onUpdate:state'` (also of `mountGenVisElement`).
An error thrown by a listener is reported as an uncaught error of the page
(`reportError`, e.g. in the console), the other listeners still run and the
visualisation stays as it is.

The events and the slots have types, e.g. of `@hover` and of the props of
the slot `hover`.

```js
{ key: "2023", title: "2023", rows: [{ x: "2023", y: 4, land: "Wien" }, ...], nearest: { x: "2023", y: 4, land: "Wien" } }
```

`key` is the value of the position, e.g. of the horizontal axis or the key of
the region of a map, `title` the title of the hover, the rows are the values
of the dims (the categories as strings, of every format of the data, see
[data](definition.md#data)), `nearest` the row of the element under the mouse.

The slots replace parts of the visualisation, `hover` the content of the
hover (it also has `entries`, the formatted values of the default table),
`header` the title and the subtitle and `footer` the footer (its prop
`footer` is the HTML of the `source`, cleaned as the one the chart shows,
see [the options](definition.md#the-options)). `buttons` adds
buttons of the page at the right of the footer, before the ones of `table`, `copy`,
`csv`, `svg` and `download`, e.g. own icons, with `save()`, `copy()` and
`canCopy` of the [PNG](#png), `svg()` of the [SVG](#static-export),
`csv()` and `table(on)` (`tableShown` while the table is shown) of the
[data](#accessibility-and-the-data); `save`, `csv` and `svg` take the name of
the file without its extension, as `exportPng(name)` (e.g. `save('chart')`,
by default the one of the prop of the button or the title; an event of a
listener, e.g. `@click="save"`, is no name), `table` without true or false
(e.g. `@click="table"`) shows the other one:

```html
<GenVis def-file="/data/bev/def.json" @select="open">
    <template #hover="{ title, nearest }">
        <strong>{{ title }}</strong> {{ nearest?.land }}: {{ nearest?.y }}
    </template>
    <template #footer="{ footer }"><small v-html="footer"/></template>
    <template #buttons="{ save }"><button @click="save">PNG</button></template>
</GenVis>
```

Without Vue the slots are functions of their props (the prop `slots` of
[createGenVis](#javascript)) which return a node (e.g. an element or a
fragment), a text, a list of them or null. A slot is called again when its
props change, e.g. the header of new globals and the hover of another
position, its nodes are the ones from its first to its last:

```js
createGenVis(element, { defFile: '/data/bev/def.json', slots: {
    hover: ({ title, nearest }) => `${title}: ${nearest?.y}`,
    buttons: ({ save }) => Object.assign(document.createElement('button'), { textContent: 'PNG', onclick: save }),
} });
```

A button of the page with the class `vis-button` looks like the ones of
the package: an `svg` of strokes (e.g. a `viewBox` of 24×24, the icons of
the package are 16 pixels wide) in `--gen-vis-button-color`, darker under
the pointer (`--gen-vis-button-hover-color`), lighter if it is `disabled`
(`--gen-vis-button-disabled-color`, `#E3E5E8`), in the color of the text
with `aria-pressed="true"`, e.g. a toggle:

```html
<template #buttons>
    <button class="vis-button" title="Reset" @click="reset">
        <svg width="16" height="16" viewBox="0 0 24 24"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>
    </button>
</template>
```

Without the slot `hover` of the definition has templates of HTML of the
hover (`title` and `row`), its `filter`, `mode`, `box`, `marker`,
`position`, `side`, `offset` and `area`, see [`hover`](definition.md#hover).

## A picker of the page

The controls of a definition choose one entry. To let readers choose several, e.g.
countries with a search box, use a component of your page in the style of your page and pass its
values as a list in a global:

```json
{
    "$schema": "https://unpkg.com/@preschen/gen-vis@6/schema.json",
    "data": "life.csv",
    "globals": { "lands": ["AT", "DE"] },
    "filter": "@land in @globals.lands",
    "dims": { "x": "year", "y": "life", "land": { "column": "land", "legend": { "onlyData": true } } },
    "marks": { "type": "line", "by": "land" }
}
```

```js
const chart = createGenVis(el, { defFile: 'life.json' });
// the page's own combobox, `values` are the ones of the column
picker.addEventListener('change', () => chart.update({ globals: { lands: picker.values } }));
```

(Vue: `:globals="{ lands: selected }"`.) The list of the definition is the one of the
start and of the static export. An empty list shows no row; for "no choice shows all" write
`"@globals.lands == null or @land in @globals.lands"` and pass `null`.
The colors of the categories stay the same whatever is chosen, `onlyData` keeps
the others out of the legend.

## Linked charts

The charts of a page can be linked by their events and props, e.g. a map
and a list of the countries beside it: the hover of one chart highlights the
row of the other one (the prop `highlight`, values of dims, as an entry
of a legend highlights its category, see `highlight` and `others`
of the [marks](definition.md#highlight-and-others)), a hover of the chart itself replaces it while
it is shown, the method `setHighlight(entry)` does the same (it sets the
prop, also while the chart is loaded, `null` ends it). With
`v-model:state` and `globals` they share their controls and the
globals of the page:

```html
<GenVis def-file="/data/map.json" :highlight="country" @hover="e => country = e && { country: e.key }"/>
<GenVis def-file="/data/ranking.json" :highlight="country" @hover="e => country = e?.nearest && { country: e.nearest.country }"/>
```

```js
const ranking = createGenVis(list, { defFile: '/data/ranking.json' });
createGenVis(map, { defFile: '/data/map.json', onHover: e => ranking.setHighlight(e && { country: e.key }) });
```

## PNG

The image is a copy of the visualisation with the same state, drawn outside
of the screen in the width of `imageWidth`, so it is the same on every
screen, e.g. the facets have the columns of this width, or with `screen` in
the width it has on the screen, e.g. the layout of a phone (of a hidden
chart, which has no width there, the one of the definition or 800). It is twice the
size, narrow ones more (at least 800 pixels wide, e.g. three times of 360),
has no controls, their selection is a line below the subtitle, e.g.
`Einheit: Anteil · Jahr: 2024` (without the controls whose global the
title or the subtitle names, e.g. a year of `"title": "Bevölkerung
{year}"`, see `inImage` of the controls), the legends only have the entries shown and
the legend of the facets is left out, their titles name them. The PNG is
the SVG of the [static export](#exportsvg) drawn on a canvas, with
the faces of the fonts of the package its texts draw (their weights and
characters), so the PNG, the SVG and the PDF of the CLI are
the same drawing. The titles of the buttons are in the language of
`locale`, see [the options](definition.md#the-options).

Besides the buttons of `download` and `copy`, the methods of the
visualisation (of `createGenVis`, `mountGenVisElement` and a ref of the
component) are `exportPng(name)` (saves the file), `copyPng()` (copies it, in the click
of the user) and `image()` (the PNG as a `Blob`), e.g. for a button of the
page, `exportSvg(options)` is the SVG, see [static export](#static-export).
The copy of the images is drawn next to the chart, with the styles of the
page; of a chart in a hidden element (e.g. `display: none`, a tab not
shown) or a transformed one (e.g. `scale(0.5)`) it is drawn at the end of
the body with the `--gen-vis-*` variables, the font and the color of the
place of the chart (styles of its ancestors' selectors, e.g. `.tab .vis-title`,
do not apply there). They and `exportCsv` are an error while the
visualisation is loaded, also while a new definition or new data is
loaded, e.g. after `rendered` again, and while it shows an error:

```html
<GenVis ref="chart" def-file="/data/bev/def.json"/>
<button @click="$refs.chart.exportPng('bev')">PNG</button>
```

## Layout shifts

The height of a visualisation is known when it is drawn, so while it is loaded
it has the space of the css variable `--gen-vis-loading-height` (0 by default,
the root has the class `vis-loading`), e.g. of a typical one or per chart, so
the page does not move when it is drawn. A visualisation which was drawn
before on the page (with the same definition), e.g. after a navigation of
the page, has the height it had then; the mount of a chart forces no
layout of the page. A definition which is
changed is drawn when it is loaded, until then the one before is shown.

```css
.vis-outer { --gen-vis-loading-height: 450px; }
```

With the browser module the page is shown before the script mounts the
visualisations, so the space of the empty elements is set by the page:

```css
.genVis { --gen-vis-loading-height: 450px; }
.genVis:empty { min-height: var(--gen-vis-loading-height); }
```

```html
<div class="genVis" data-def-file="/data/map.json" style="--gen-vis-loading-height: 720px"></div>
```

## Lazy loading

With `lazy` a visualisation is drawn only when it comes near the viewport
(within one height of the viewport above or below it by default, or the
margin of `lazy`), e.g. of a page of ten charts of which a phone shows two,
so the requests of the charts at the top do not wait for the ones below.
Its definition, its parents and its data are loaded and prepared before,
when it is within three heights of the viewport and the browser is idle
(`requestIdleCallback`), so it is drawn at once when it comes near; the
charts further down are loaded only when the page is scrolled towards them. Until then it has the space of a
visualisation which is loaded (see [layout shifts](#layout-shifts)), so
`--gen-vis-loading-height` keeps the charts below out of view; without it
the empty charts have no height and the ones close below are loaded at once.
Once it is loaded it stays loaded, new props before are the ones it is
loaded with. Without an `IntersectionObserver`, e.g. of old browsers, it is
loaded at once. The buttons and the methods of the files (`exportPng`,
`image`, ...) need it loaded. Visualisations which are not loaded yet are
empty when the page is printed, the browser prints at once, so a page which
is printed leaves out `lazy`.

```html
<GenVis def-file="/data/bev/def.json" lazy/>
<div class="genVis" data-def-file="/data/map.json" data-lazy="800px"></div>
```

## Accessibility and the data

Every facet is named by the title and the name of the facet, the entries of
the legends are checkboxes of the keyboard (with shift only the entry, as a
double click), the titles of the controls
are their labels. A facet with a hover is in the order of the tab key: the
arrows to the left and the right move the hover to the position before and
after (of a map the regions by their names, of the `point` mode the points
from the left), the ones up and down to the row above and below, home and
end to the first and the last position, enter and space select it (the
event `select`, as a click), escape hides it. Without a title it is named by the subtitle or the `chart` of the locale, with
both the subtitle is its description. For screen readers it is an
application (`role="application"`, `aria-roledescription` of the `chart`
of the locale), so they pass the keys to it, its description names the
keys (`keys` of the locale), and they read the hover when the keys move it
(`aria-live`), not when the mouse does. A facet without a hover is an image
(`role="img"`), as the legend of a scale of colors (named by its title).

The data shown can be saved as CSV: the button of `csv` or the method
`exportCsv(name)` save the rows shown (of the visible categories and the
filter) in the columns of the dims, with the values as they are in the
data. A text which a spreadsheet would read as a formula (starting with
`=`, `+`, `-`, `@`, a tab or a carriage return, e.g. `=HYPERLINK(...)`)
gets a `'` before it; numbers, also negative ones, stay as they are.

The button of `table` (or `showTable(on)` of the visualisation, `true` the
table, `false` the chart, without an argument the other one, also of a
button of the page in the slot `buttons`) shows the same rows and columns
as a table instead of the plots, e.g. for screen readers and for the
numbers: the title, the controls, the legends and the footer stay, a change
of a control, of a legend, of the state or of the data changes its rows. The
values are the ones of the hover, numbers and dates in the format of their
dim or of the `locale`, the categories by their names; the header names the
columns as the CSV. It is a `<table class="vis-table">` with a `<caption>`
of the title (for screen readers, the title is above it), numbers at the
right, of at most the height of the plots it replaces, a region which
scrolls (also by the keyboard) below its header; of more than 1000 rows the
first 1000 and a note of the others (`more` of the locale). The button is a
toggle (`aria-pressed`), its module is loaded with its first click. The
images always show the chart; the table is not part of the [state](#state),
without `table` (e.g. `update({ table: false })`) the chart is shown.

## State

The state holds what the user changed compared to the definition: the
globals of the controls and the entries of the legends shown or hidden.

```json
{ "globals": { "values": "share" }, "visible": { "year": { "2019": true, "2022": false } } }
```

Of a map with a [`zoom`](definition.md#maps) also the section shown, `"zoom": {
"scale": 4, "center": [0.9, 0.3] }`: the factor and the center in shares of the
width and the height of the whole map, e.g. to open a page at a region.

The visualisation emits `update:state` on every change of the user, so with
`v-model:state` (or `'onUpdate:state'` and `update({ state })`) the page can
keep it, e.g. in the local storage, `state` of the visualisation is the one
it has. A given state
is applied when the visualisation is loaded, a new one (`null` for the
definition) is applied without loading it again. Globals, values and entries
the definition does not have (anymore) are ignored, new entries of the
definition keep their defaults.

A reload (a new `def`, `defFile`, `data` or other `defaults`) keeps the
state of the chart, as if the page had passed it back: the choices which
still apply (the control and its value, the category of an entry of a
legend) are kept, the others are the defaults (a choice of the user also wins
over the value of the `globals` of the page, until the page gives another
one; a page which takes its value back, with `null` or without the key, gives the
definition its own again), and if the state is another
one then, `update:state` is emitted. A `state` given in the same `update()`
(or a new prop of the component) is applied instead.

```html
<GenVis def-file="/data/bev/def.json" v-model:state="state"/>
```

## Styles

The styles of the package are injected once by its script (a `<style>` in
the head of the page, also of the browser module), in the cascade layer `gen-vis`, so every style
of the page overrides them, regardless of its specificity and of the order of
the styles, e.g.:

```css
.vis-control { display: block; margin: 6px 4px; }
.vis-subtitle { font-size: 15px; }
/* the row of the category `load` of the dim `type` in the hover */
.vis-hover-entry[data-type="load"] { font-style: italic; }
```

The charts fill the width of `.vis` inside its padding and border, so the
page can style it as a card (`vis-outer` is the root of the visualisation,
the element of the component):

```css
.vis { padding: 20px; border-radius: 12px; background: white; }
```

All classes of the package start with `vis-`, so styles of the page for
other elements do not apply to them, e.g. `.title` of a CSS framework, the
others are the `id` of a mark, e.g. `mark-0`, and the classes of the ticks
and the lines of the axes, `tick` and `domain`, as the ones of d3:

| Part | Classes |
|------|---------|
| the visualisation | `vis-mounted` (an element mounted by `mountGenVisByClass` or `mountGenVisElement`), `vis-outer` (the root, `vis-loading` while it is loaded), `vis` (with the `class` of the definition and the globals as `data-global-` attributes, `data-vis` the number of the chart), `vis-message` (the text instead of the marks), `vis-header` (`vis-title`, `vis-subtitle`, in the [PNG](#png) `vis-selection`), `vis-body`, `vis-error` |
| controls | `vis-controls`, `vis-control` (`vis-control-title`, `vis-radio`, `vis-slider`, `vis-slider-value`), the `id` of a control and of its entries as `data-id`, e.g. `.vis-control[data-id="scale"]` |
| legends | `vis-legends` (above the plots, `vis-legends-bottom`, `vis-legends-left` and `vis-legends-right`, the plots beside them are in `vis-plots`), `vis-legend` (`vis-legend-title`, `vis-legend-entries`, `vis-legend-entry`, the dim as `data-dim`, an entry with `data-key` and `data-visible`, `vis-legend-highlight` of the category of the hovered row, `bold` of an entry with that class in its [props](definition.md#legends)), `vis-legend-marks` (the entries of the marks with a [`legend`](definition.md#marks-at-values)), `vis-color-legend` (`vis-color-scale`, `vis-legend-missing`, `vis-swatch`) |
| facets | `vis-facet` (a facet), `vis-facet-title` (`vis-facet-title-center` of polar plots, centered, `vis-facet-col-title` of the columns of a grid), `vis-facet-row-title` (the headers of the rows of a grid, `vis-facet-row-title-top` above them, `-left` or `-right`, `-horizontal` or `-vertical`), `vis-facet-empty` (a cell of a grid without rows), `vis-facet-row` (a row of a grid, a flex box of its headers and facets), `vis-inset` (a panel over another one, `vis-inset-top-left` of its corner), `vis-svg`, `vis-zoom` (the buttons of the zoom of a map, `vis-zoom-in`, `vis-zoom-out`, `vis-zoom-reset`) |
| marks | `vis-mark` (with `vis-mark-<type>` of its type without the coordinate system, e.g. `vis-mark-line`, `vis-mark-bar`, `vis-mark-circle` of points, the `id` of the mark and its `data-mark`, `vis-below` or `vis-above` of its layer), `vis-group` (the elements of a group of a mark with an element per row, or its [canvas](#many-marks)), `vis-highlight` (the highlighted elements, their group `vis-highlight-group` of a highlight of a row), `vis-highlighting` (the plots of a facet while a highlight is shown), `vis-features` (the base of a map), `vis-mesh` (the mesh of a map), the keys of the features of maps as `data-geo-key` |
| axes | `vis-axis` and `vis-axis-bottom`, `-top`, `-left`, `-right`, `-angular` or `-radial` (the dim as `data-dim`, `vis-axis-at` of an axis at a value), `vis-axis-title` (`vis-axis-title-top`), `vis-grid` |
| labels of marks | `vis-mark-label` (the `label` of a rule, a rect or an arc, see [marks at values](definition.md#marks-at-values)), in `vis-mark-labels` |
| hover | `vis-hover` (`vis-hover-title`, `vis-hover-entries`, `vis-hover-entry`, `vis-hover-row` of a template, `vis-nearest`, the key of the category of every categorical dim of a row as `data-` attribute, e.g. `data-type="load"` of the dim `type` (`data-land-name` of `landName`), the cells of the values `vis-value`, the dim of a cell as `data-dim`, the hover prop of a category other than its name as `data-prop`, `vis-hover-total` the row of the total, with `"layout": "lines"` `vis-hover-names`, a `vis-hover-line` per value and its `vis-hover-name`), `vis-hover-marker`, `vis-events` |
| footer | `vis-footer` (`vis-footer-content`, `vis-buttons`, the buttons `vis-button` and `vis-table`, `vis-copy`, `vis-csv`, `vis-download-svg` or `vis-download`) |
| table | `vis-table-wrapper` (instead of the plots, `vis-body` is `hidden`), `table.vis-table` (`vis-number` of the cells of numbers), `vis-table-more` (the note of the rows not drawn) |

Styles of the page which are in a cascade layer themselves only override the
package if their layer is declared after it, e.g. `@layer gen-vis, page;`.

### Content security policy

A page with a content security policy of styles without `'unsafe-inline'`,
e.g. `Content-Security-Policy: style-src 'self' 'nonce-abc'`, gives the
package its nonce, the prop `nonce` (`data-nonce="abc"`, `:nonce` of Vue).
The package adds two kinds of `<style>` to the page, the stylesheet of the
package (once, in the head) and the one of the highlights of each chart:
both get the nonce. The stylesheet of the package is added when the script
is loaded, with the nonce of a script of the page if it has one (`<script
nonce="abc">`, as a policy of scripts of nonces has), else it is blocked
until the first chart with a `nonce` is created, which adds it again with
its nonce (the browser reports the first one as a violation); the
stylesheets of the exports (`exportSvg`, the PNG, `genVisExport` of its
option `nonce`) get it too. The styles the
package sets on its elements (e.g. the widths of the facets, the position of
the hover), the `style` in the HTML of the definition (e.g. of `source`
or of a template of the hover) and the declarations of a `style` in the
`props` of a mark (set one by one) are properties of the element
(`element.style`), which a policy does not block. The `inter.css` of the font (see
[the font](#the-font)) is a file to link, for a policy of `'self'` or of
the CDN.

The font and the colors of the package are css variables (the default in
brackets; for a dark page there is [a theme](#dark-pages)):

```css
.vis {
    --gen-vis-font-family: Arial, sans-serif;  /* Inter, system-ui, …, sans-serif */
    --gen-vis-grid-color: #444;                /* #01132E1C (#E3E5E8 on white, translucent), the grid lines */
    --gen-vis-axis-color: #777;                /* #9AA0A8, the lines and marks of the axes */
    --gen-vis-axis-label-color: #BBB;          /* #5F6670, their labels and titles */
    --gen-vis-muted-color: #AAA;               /* #5F6670, the subtitle and the footer */
    --gen-vis-hover-background: #222D;         /* #FFFFFF */
    --gen-vis-hover-border-color: #444;        /* #E3E5E8, the border and lines of the hover */
    --gen-vis-halo-color: #111;                /* white, behind labels on the plots */
    --gen-vis-text-color: #EEE;                /* #1F2328, the texts of marks without a fill */
    --gen-vis-background: #111;                /* #FFF, of the PNG and of the header of the table */
    color: #EEE;                               /* the titles, legends and the hover */
}
```

The others are `--gen-vis-marker-color` (`#9AA0A8`, the line of the hover),
`--gen-vis-marker-band-color` and `--gen-vis-marker-band-opacity` (the text
color at 0.07, the background of the band of the hover of bars),
`--gen-vis-cross-color` (the marker color, the crosshair of `hover.cross`),
`--gen-vis-band-color` (`#F1F2F4`), `--gen-vis-line-color` (`#9AA0A8`),
`--gen-vis-label-color` (`#5F6670`, the labels of marks; the texts and
points which `gen-vis migrate` writes of annotations of 5 have it with
`#444` and `#666`), `--gen-vis-missing-color` (`#EEE`, the missing values of a
legend), `--gen-vis-zoom-background` (the buttons of the zoom of a map), `--gen-vis-button-color` (`#B8BDC4`), `--gen-vis-button-hover-color`
(`#5F6670`), `--gen-vis-button-disabled-color` (`#E3E5E8`, of the buttons
of the page with the class `vis-button`), `--gen-vis-focus-color` (`#4269D0`, the first color of
observable10, the entries of legends and the facets) and
`--gen-vis-error-color` (`#B42318`); of sizes `--gen-vis-tick-inset` (the part of the tick marks inside the plot area, see [`tickMarks`](definition.md#axes); of the chart or an element around it, the labels are placed by the one of the chart, an axis of its own inset has `tickMarks.inset`) and the margins of a house style, `--gen-vis-margin-top`, `-right`, `-bottom` and `-left` (a length in pixels or `auto`, see [margins](definition.md#margins)) and `--gen-vis-legend-symbol-middle` (`0.36em`, the middle of the legend symbols above the baseline of their names). The default look: Inter, which the
package brings (see [the font](#the-font)), figures of the same width
in the hover (`tabular-nums`), grey axes, light grid lines, a hover card; the colors of
categories without colors are d3's `observable10`. The grey of a band and a line at a value
(`--gen-vis-band-color`, `--gen-vis-line-color`) is the color which `gen-vis
migrate` writes into the marks of annotations of 5, a mark of 6 has the
colors of its type.

### Dark pages

The charts are light unless the page says otherwise. The class `gen-vis-dark` on the page or on any
element around charts (or on a chart) makes them dark, `gen-vis-auto` as the system of the reader is:

```html
<html class="gen-vis-auto">
```

The classes set the variables above, `color-scheme` (the controls, the scroll bars) and the color
of the texts, not the background of the page: `--gen-vis-background` (`#16181D`) is the one the colors are made
for, e.g. `body { background: var(--gen-vis-background, white) }`. A page with a switch of its own adds and removes
`gen-vis-dark` with its class, the charts follow without a new draw. A style of
the page replaces single variables (`.gen-vis-dark { --gen-vis-background: #000 }`, the halo of the
texts follows). The images of a dark chart are dark; a printed page is light. On the command
line: `gen-vis export chart.json chart.png --class gen-vis-dark`.

The colors a definition writes stay as they are. Most need no change; for the others:

- `"light-dark(#1E4F77, #6FA8DC)"` is a color of CSS for each of the two, of every
  attribute and of the categories (Chrome 123, Safari 17.5, Firefox 120 and later).
- `"var(--gen-vis-text-color, #1F2328)"` instead of a black, `"var(--gen-vis-background, white)"`
  instead of the white between bars or around points, `"var(--gen-vis-muted-color, #5F6670)"`
  of a gray text.
- The `range` and the interpolator of a continuous scale of colors are computed, so they
  know no color of CSS (`gen-vis check` says so): a global of the page chooses them, e.g.
  `"range": "=@globals.dark ? ['#1B2A3A', '#8EC5FF'] : ['#EAF2FA', '#1E4F77']"` and
  `update({ globals: { dark: true } })`.

### The font

The default font is Inter (SIL Open Font License, `LICENSE-Inter.txt` next to
the files), of the package: its Latin and Latin Extended letters of the
weights 400 and 600 as woff2 files and its symbols which these have not,
superscripts and subscripts (e.g. CO₂, m³), arrows, mathematical operators
(≤, ≥, ≈, ∅), letterlike symbols (℃, №), fractions and Roman numerals and
geometric shapes (●, ▲), subset by `scripts/fonts.sh` (about 140 kB, a
browser loads only the ones of the texts, e.g. 50 kB of German; Inter has
no ⌀, the font of the computer draws it), once in the package, in
`dist-lib/esm/chunks/fonts/`: the module loads them of `new
URL("./chunks/fonts/…", import.meta.url)`, which bundlers of applications copy
(e.g. webpack 5 and vite; a copy of `dist-lib/`, e.g. of `npm run upload`,
has them, unpkg and jsDelivr serve them). The rules are
also a stylesheet next to them, `inter.css`, e.g. of the font for texts of
the page: an application imports it from the package
(`import '@preschen/gen-vis/inter.css'`, its bundler copies the woff2 files), a
page without a bundler links it of a CDN (`<link rel="stylesheet"
href="https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/chunks/fonts/inter.css">`).
A page with a font of its
own (`--gen-vis-font-family` or `fontFamily`) loads none of them. Charts
measure their texts again when a font of the page is loaded after their
first draw, the images load the font of the chart before they draw it.

The attributes of a definition can be css variables, e.g. the ones of the
page or of the package, `"stroke": "var(--gen-vis-grid-color)"` is the
color of the grid lines, also after the page changes it. Svg attributes do
not know variables, so a value with `var(` or `light-dark(` is a style of the element, not
an attribute, it is set at once, also with a transition, and it works for
the attributes which are css properties of svg, e.g. colors, widths,
opacities and fonts, not for positions, e.g. `x`. Of all attributes: of
marks, axes (`labels`, `line`, `tickMarks`), legends and the
highlight (`highlight` and `others` of marks).

### Many marks

2,000 or more points, bars or cells of a mark in a facet are drawn on a canvas by themselves, not as an SVG element
each. There is nothing to set, and no need to leave rows out or to sum them up for speed. Lines and areas are one
path per group anyway. How many marks a chart can have, measured in December 2026 in Chromium on an arm64 desktop
computer, with the rows already in the page:

| Marks | First draw: points | cells | points of a map | First hover | A step of the zoom of a map |
|---|---|---|---|---|---|
| 20,000 | 0.2 s | 0.15 s | 0.2 s | 0.02–0.05 s | 0.05 s |
| 100,000 | 0.7 s | 0.45 s | 0.9 s | 0.06–0.15 s | 0.15 s |
| 500,000 | 3.3 s | 2 s | 4.1 s | 0.2–0.6 s | 1.2 s |

So up to about **100,000 marks** a chart is drawn in less than a second and follows the pointer at once. With 500,000 it
takes two to four seconds and up to two gigabytes of memory, and the zoom of a map stutters; for more, or for a
smooth zoom of so many, a WebGL library is the better choice. The first hover takes longer than the ones after it, which
are done within a frame. A large file loads faster as [parquet](#parquet): 56,248 days are 468 kB.

What is different for the page:

- **Styles.** CSS of `circle` and `rect` applies as before (`fill`, `stroke`, `stroke-width`, `stroke-dasharray`, the
  opacities, `visibility` and `r`), as one style per group (`g.vis-group`), not to a single element: `:hover` and
  `:nth-child` do nothing.
- **Elements.** A mark keeps its elements if a canvas can not draw it the same way, e.g. with a gradient, a
  `mix-blend-mode`, an `opacity` of a group, or a `class`, `data-*` or `cursor` among its `props`
  ([the full list](definition.md#marks), at `canvas`). `"canvas": false` keeps them always, e.g. for a script which looks
  for them, `"canvas": true` takes the canvas for fewer marks too.
- **Transitions.** The marks on a canvas jump to their new places.
- **Images.** SVG and PDF files stay vector, with an element per mark, so they become large: 100,000 points are an SVG of
  8 MB and a PDF of 34 MB, a PNG of 2 MB. The hover, the highlight, the legend and the printed page are the same.

The canvas is drawn again
when an attribute of an element around the chart changes, e.g. the class of a dark
mode, at the end of a transition of them, or the color scheme of the system; another change of the styles, e.g. a
stylesheet added later, shows with the next draw.

## Static export

The static export makes images of a chart for documents: `exportSvg` is
the SVG of a chart in the browser, the [export page](#export-page) draws
charts for programs outside the browser and the [CLI](#cli) (`gen-vis
export`) writes SVG, PNG and PDF files of definition files at a physical
size, e.g. 16cm wide with texts of 8pt for Word. An [image
server](https://github.com/petres/gen-vis/blob/main/server/README.md) draws a definition sent by a script, e.g. with curl.

### `exportSvg`

`exportSvg(options)` (a method of the visualisation as `exportPng`, also of
a ref of the component) returns the SVG of the image (a string): the copy
of the [PNG](#png) (the width of `imageWidth`, the selection below the
subtitle, without the controls and the buttons) as one SVG of its own,
made for Word, LaTeX (through a PDF) and editors, which draw SVG but no
HTML and no CSS:

- the texts of the HTML (the title, the subtitle, the legends, the footer)
  are `<text>` elements at the positions the browser drew them, one per
  line, the texts stay texts (editable, in the fonts of the computer which
  opens it, e.g. Inter, which gen-vis brings for the PNG and the PDF but
  an SVG does not contain), backgrounds and borders are `<rect>` and
  `<line>` elements;
- the svg elements of the plots are copied with their styles as
  presentation attributes: no `foreignObject`, no `<style>`, no `class`
  and `style` attributes, no css variables (`var()`), no images, no fonts
  of its own;
- colors are hex colors with opacities of their own (`fill-opacity`, no
  `rgba()`, also of `oklch()` and `color()` in sRGB), lengths have no
  units (also no `em` of the texts, e.g. the `dy` of the ticks), an `href`
  is also an `xlink:href` (SVG 1.1, e.g. of the labels along a path of
  the polar charts), the baselines of CSS
  (`dominant-baseline`) are offsets of the texts, halos of labels
  (`paint-order`) two texts, nested svg elements groups (with a clip only
  where their content overflows them, e.g. a map);
- the ids (e.g. of the clips and the gradients of color legends) have a
  prefix of the content of the file (e.g. `gv1k3x9z-`), so several SVGs
  inlined in one HTML page keep their own, and an export of the same
  chart is the same file; no scripts and no handlers of events.

The options:

| Option | Description |
|--------|-------------|
| `parts` | the parts of the image, some of `title`, `subtitle`, `selection` (the line of the controls), `legend`, `plot` and `footer`, by default all; the image is cropped to them: the full width, the height from the first to the last part with the space of the image (15 pixels) above and below, e.g. `["legend", "plot"]` of a document which has the title in its text |
| `unit` | the unit of the attributes `width` and `height`: `px` (default), `cm`, `mm` or `in` (a CSS pixel is 1/96 in), the `viewBox` is in CSS pixels |
| `background` | a CSS color of the background, `null` none, by default the one of the PNG (`--gen-vis-background` or white) |

```js
const svg = await vis.exportSvg({ parts: ['legend', 'plot'], unit: 'cm' });
```

The prop `svg` adds a button which saves it (`exportSvg()` with the
defaults, the name of the file is the one of `svg` or the title). The
composer of the SVG is a part of its own, loaded with the first SVG (~5
kB gzipped), not with the chart.

Not drawn: shadows, gradients of CSS (their first color), images, rotated
HTML texts. Word imports the SVG as a picture (with a PNG of it for old
versions), "Convert to shape" of Word 365 makes its parts editable.

### Export page

For programs outside the browser (the CLI below, wrappers of Python or R),
`dist-lib/export.html` (built by `npm run lib`, in the package
`@preschen/gen-vis/export.html`, it loads `esm/export.js` next to it) is a
page which draws a chart at exactly the size asked for and returns its SVG
and the rectangle of its image in the page, so the program takes a
screenshot of it (PNG) or prints the SVG (PDF). A wrapper drives a headless
Chromium (Chrome, Edge) through the DevTools protocol (CDP), e.g. with
Playwright, `chromote` of R or a client of its own:

1. Open `export.html` from a server or from an origin whose requests the
   program answers (`Fetch.enable` of CDP, a route of Playwright), not as
   `file://` (modules need http). After the `load` event
   `window.genVisExport` is a function and `window.genVisExport.version`
   the version of the protocol (`1`).
2. Call `await window.genVisExport(options)` (CDP: `Runtime.evaluate` with
   `awaitPromise: true` and `returnByValue: true`), one chart at a time,
   each call removes the chart before. It resolves with the result below or
   rejects with an `Error` whose `message` is the message of gen-vis, e.g.
   `marks[0].type: unknown mark type 'nope', e.g. 'line', 'bar' or 'point'`; of CDP, evaluate
   `genVisExport(o).then(r => ({ result: r }), e => ({ error: e.message }))`.
   A page in the background draws no frames: the page is the one in front
   (`Page.bringToFront`) while it runs.
   Each call loads its files fresh (the definition, its parents, data,
   geometries; `resolve` too), so a page can stay open for many charts and
   callers: a file changed since the call before is drawn as it is now.
   Within one call each file is loaded once. Only the browser's own HTTP
   cache can still return an old file: a server whose files change answers
   with `Cache-Control: no-store` (the CLI does).
3. PNG: `Page.captureScreenshot` with `clip` = `box` and its `scale` (pixels
   per CSS pixel, e.g. 300 dpi = 300/96 = 3.125) and
   `captureBeyondViewport: true`, of a page with a transparent default
   background (`Emulation.setDefaultBackgroundColorOverride` of a color of
   alpha 0), the image has its own (`background`).
4. PDF: print the SVG in a page with only it (`@page { margin: 0 }`,
   `html, body { margin: 0 }`, `svg { display: block }`) with
   `Page.printToPDF`, margins 0, `printBackground: true`, `paperWidth` and
   `paperHeight` the size of the image in inches (CSS pixels / 96), so the
   PDF is the drawing of the SVG and its texts stay texts. The browser
   rounds the size of the page (e.g. 16.02cm of 16cm).
5. SVG: `svg` of the result as it is (a file of it begins with
   `<?xml version="1.0" encoding="UTF-8"?>`).

The options (one of `def` and `defUrl` is needed, the others are optional,
unknown ones are an error):

| Option | Description |
|--------|-------------|
| `def` | the definition, an object or a JSON string, its urls are relative to `baseUrl` (otherwise to the page) |
| `defUrl` | the url of the definition, it loads its data and parents relative to it |
| `data` | the data instead of the one of the definition: rows, a CSV or JSON text, or bytes (e.g. parquet) as `{ "base64": "..." }` |
| `dataUrl` | the url of the data instead of the one of the definition (parquet by its content) |
| `baseUrl` | the url of the relative urls of `def` (a `<base>` of the page) |
| `width` | the width of the whole image (with its padding): a number of CSS pixels (`800`, the default), `"800px"`, `"16cm"`, `"160mm"`, `"6in"` or `"480pt"`; the chart is laid out at exactly that width, also a definition with a `width` of its own, nothing is scaled afterwards, so 8pt in it is 8pt in a document; without it a definition with a `width` is an image of that width and the padding |
| `padding` | the space around the chart in CSS pixels, 0 or more, default 15 (the one of the PNG) |
| `unit` | the unit of the size of the SVG (`px`, `cm`, `mm`, `in`), default the one of `width` (`px` of `pt`); a width of `"16cm"` is the attribute `width="16cm"` |
| `css` | a stylesheet or a list of them: a text with a `{` is CSS, others are urls (loaded before the chart is drawn) |
| `classes` | a class or a list of classes of the element of the chart (`.vis-outer`), e.g. of a theme of `css` |
| `globals` | the globals, see [globals](definition.md#globals-and-controls) |
| `state` | the state, see [state](#state) |
| `defaults` | the defaults of the parts instead of the built-in ones, e.g. `{ "axis": { "padding": 2, "tickMarks": { "size": 4, "inset": 0 } }, "margins": { "left": 60 } }`, see [defaults](definition.md#defaults); also a function of the merged definition (see `resolve` below) which returns them (or a promise of them, `null` none), since 4.0.0 |
| `parts` | the parts of the image, see above, default all |
| `fontSize` | the size of the texts of gen-vis, e.g. `"8pt"`: 13px of most texts become it, the title (20px), the message (14px), the labels and titles of the axes and the footer (12px) and the small texts (11px) in proportion; sizes of the definition (props) stay as they are |
| `background` | a CSS color, `null` none (a transparent PNG), default the one of gen-vis (`--gen-vis-background` or white) |
| `schemes` | schemes of colors registered before the chart is drawn, for this call only (the next one has the schemes of the page before), e.g. `{ "house": ["#005CA9", "#E6A000"] }`, also of several sizes (`[null, null, ["#9EC5E8", "#005CA9"], ...]`), see `registerScheme` in [extensions](#schemes-of-colors); also a function of the merged definition (see `resolve` below) which returns such an object (or a promise of it), called before the chart is drawn, e.g. of colors by the mark types, since 4.0.0 |
| `timeout` | the time to wait for the chart in milliseconds (a number more than 0), default 30000 |
| `nonce` | the nonce of a content security policy of the page (`style-src 'nonce-…'`), of the stylesheets of `css` and the ones gen-vis adds, see [content security policy](#content-security-policy) |

The result (sizes in CSS pixels):

| Key | Description |
|-----|-------------|
| `version` | `1` |
| `svg` | the SVG, see `exportSvg` above |
| `width`, `height` | the size of the image (of `parts`), `width` is the one asked for (to a fraction of a pixel) |
| `box` | `{ x, y, width, height }`, the rectangle of the image in the page (document coordinates), the `clip` of a screenshot |
| `findings` | the texts of the image which overlap (`id` `textOverlap`) or are cut at an edge (`textCut`), and labels of rules and rects over the end of a bar or a point (`labelCovers`): `{ id, severity, path, message, count, texts }`, one per two parts of the chart, e.g. the labels of an axis, with what helps |

`await window.genVisExport.resolve(options)` (since 4.0.0, of protocol
version 1) is the definition of `def` or `defUrl` with its parents and
mixins, merged as the load of the chart merges them (`parent`, relative to
`baseUrl` or to `defUrl`, the files of the chart), as it is written, not yet resolved with its
globals; it takes the options of `genVisExport` (unknown ones are an
error, the others than `def`, `defUrl` and `baseUrl` are not used), leaves
the chart before as it is and rejects as `genVisExport` does, e.g. with
`Could not load '…/base.json': 404 Not Found`. A wrapper chooses its
colors by it, e.g. by the mark types of `merged.marks`, or gives a function
of it as `schemes` (or `defaults`), the page calls it with the merged
definition (its files are loaded once):

```js
await genVisExport({ defUrl, schemes: merged =>
    ({ house: [merged.marks].flat().some(m => m?.type == 'bar') ? barColors : lineColors }) });
```

The CLI has no functions of options (they do not come from the command
line); a program of its own evaluates them in the page.

The font of gen-vis is Inter, the one of the package (`dist-lib`, also of
the PDF of the CLI), so the images are the same on every computer; a
stylesheet of the options sets others (`--gen-vis-font-family`), e.g. the
one of a house style, of the computer or of a web font of the stylesheet
(the PDF of the CLI has the fonts of the computer and Inter). The version changes only
with changes which are not compatible, e.g. a new meaning of an option, new
options and new keys of the result are added without a new version.

### CLI

`gen-vis export` is the package's `bin` (node 22 or newer, no
dependencies beside the package's); [`gen-vis check`](#check) of the same
`bin` checks definition files without a browser, `gen-vis migrate`
rewrites definitions of 5 as ones of 6 ([migration-6.md](migration-6.md)), `gen-vis --version` prints the
version of the package. `export` draws definition files on the export page in a Chromium,
Chrome or Edge of the system and writes SVG, PNG and PDF files, chosen by
their extensions. Each definition is followed by its outputs, and one
browser draws them all:

```sh
npx gen-vis export data/bev/def.json bev.svg bev.png bev.pdf --width 16cm --font-size 8pt --dpi 300
npx gen-vis export a.json a.svg b.json b.svg b.png --parts legend,plot --css house.css --class house \
    --scheme house=#005CA9,#E6A000,#7AB51D --globals '{"lang": "en"}' \
    --defaults '{"axis": {"padding": 2, "tickMarks": {"size": 4, "inset": 0}}}'
```

`npx gen-vis export --help` lists all options. They match the export page's
options above:

- `--width` (default the `width` of the definition and the padding,
  else 800; it wins over the one of the definition), `--unit`, `--padding` (pixels, 0 or more,
  default 15), `--parts` (a comma-separated list), `--background` (`none`
  for a transparent one).
- `--css` (a file or CSS text) and `--class`, both repeatable;
  `--font-size`. The files a stylesheet loads (the `url()` of an
  `@font-face`) are in the directory of the stylesheet or under `--root`,
  others are refused (an error line, the chart falls back to another
  font).
- `--globals` and `--state` (JSON objects), `--defaults` (JSON or a JSON file, e.g.
  `--defaults house-defaults.json`, also the `margins` of a house style), `--data` (a CSV, JSON or parquet file
  instead of the definition's data), `--scheme name=color,color,...`
  (repeatable).
- PNG resolution: `--scale` (pixels per CSS pixel, default 2) or `--dpi`.
  The width is rounded to whole pixels, e.g. 1890 for 16cm at 300 dpi.
  A PNG of more than 150 million pixels is an error.
- `--timeout` (ms per chart, default 30000). It also ends a page which computes
  without an end, 5 seconds later, the next charts are drawn in a new one.
- `--root <dir>`: the directory of site-absolute paths (see below).
- `--allow-net`: the page may load `http://` and `https://` urls, e.g.
  remote data or a stylesheet of web fonts (see below).
- `--browser <path>`; otherwise `GEN_VIS_BROWSER` or `CHROME_PATH`, then
  `chromium`, `chromium-browser`, `google-chrome`, `chrome` or `msedge` on
  the PATH and the usual Chrome and Edge locations on macOS and Windows.
- `--no-sandbox` (or `GEN_VIS_NO_SANDBOX=1`). The browser runs without its
  sandbox anyway as root, or when it cannot start one (e.g. in a
  container); it says so.
- `--no-check`: no [check](#check) of the definitions before they are
  drawn, only the warnings of the draw are printed.
- `--strict`: a warning of the check or of the draw fails the chart: its
  outputs are not written, the exit code is 1. The draw also warns of texts which overlap or are cut in an image of
  this width; `check` does not draw, so it does not see them.

How it works and what to expect:

- No server is needed: the program answers the page's requests itself
  (CDP `Fetch`), so a definition loads its data and parents relative to its
  own file. Site-absolute paths such as `"/geo/europe.json"` are files in
  `--root <dir>`, the directory the site serves (without it they fail with a
  404 and a hint), e.g. `--root web/dist` or a directory with `geo/` in it.
- The page reads only the files of the directories (and their
  subdirectories) of the definition, of `--root`, of `--data` and of the
  `--css` files. A definition is code from somewhere else (e.g. a
  definition of a user of a server which exports charts), so it cannot put
  another file into its image, e.g. `"data": "../../.ssh/config"`: such a
  request fails with `refused: <file> is outside the directories gen-vis
  reads ...` and a 403. Its parents open no directory either (else a
  `"parent": "../.config/x.json"` would open its directory): a parent or
  data of a sibling directory (e.g. `"parent": "../_timeline.json"`) needs
  `--root` of a directory above both, e.g. `--root .` of a project. The
  check is of the paths (links in these directories are followed: they are
  the choice of their owner, not of the definition), the check before the
  draw reads the same files.
- A server which exports the definitions of its users: the export keeps
  their scripts, other files and the network out (without `--allow-net`), so
  it may draw them; such a definition does not belong on a page of others,
  see [the HTML of a definition](definition.md#parents-and-mixins). It
  does not limit what a chart costs: give the process limits of its own of
  time and memory (e.g. of a container or `timeout`) and the number of
  exports at once.
- Requests to other origins (`http://`, `https://`, e.g. remote data, or a
  `url()` of an expression of a style) fail, with `refused <url>: requests
  to other origins need --allow-net`, so an export does not reach the
  network or the local network. With `--allow-net` the program fetches
  `http(s)` urls itself (also of servers without CORS headers), also the ones
  of internal servers (`localhost`, addresses of the local network, services
  of a cloud): the rules of a browser for them do not hold. Do not set it for
  definitions of others, or only on a computer whose network allows no more
  than they may read. Other schemes stay refused. A content security policy of the page allows no
  scripts of a definition, no frames and no workers.
- Every chart is checked first, as by `gen-vis check`, its warnings are
  printed to the standard error with `check:` before them
  (`gen-vis: a.json: check: dims.x.column: 'yaer' is not a column of the
  data, did you mean 'year'?`), then the warnings of the draw (`gen-vis:
  a.json: warning: marks[0]: none of its 66 rows is drawn, ...`).
- A line per chart on the standard output names its outputs, the size of
  the chart in CSS pixels and, of a PNG, the pixels of the PNG, e.g.
  `bev.json -> bev.svg, bev.png (605x412 CSS px, PNG 1890x1287 px, 0.31 s)`.
- A chart that fails is reported with gen-vis's message, the others are
  still drawn, and the exit code is 1.
- SIGINT, SIGTERM and SIGHUP close the browser and remove its profile; the
  exit code is the shell's (130, 143, 129). The browser is driven over a
  pipe (`--remote-debugging-pipe`), so it also ends when the program is
  killed (SIGKILL), its profile (`gen-vis-*` in the temporary directory)
  stays then.
- Wrong arguments (e.g. an output of another format than `.svg`, `.png`
  and `.pdf`, `--globals` or `--state` which are no JSON object, no
  command) are a message of one line to the standard error and the exit
  code 2, of an unknown option or command with the one it probably is
  (`unknown option --widht of export, did you mean --width? (gen-vis export
  --help)`). `gen-vis <command> --help` prints the help of the command,
  `gen-vis --help` all of it.
- The PDF is a print of the SVG, so PDF and SVG are the same drawing.

### Check

`gen-vis check <def.json or dir>...` checks definition files in node, without a
browser, e.g. all definitions of a site before a deploy or in CI:

```sh
npx gen-vis check data/ --strict
```

Of a directory it checks the definitions below it (not of `node_modules`
and of directories whose names start with a dot): the JSON files of a
`$schema` of gen-vis or of a `parent`, but not the ones which are a parent
(or mixin) of another one there, e.g. a shared `_base.json`, which is
checked as a part of the ones of it; other JSON files, e.g. data, are left
out. A directory given is one the check reads, e.g. a parent of a
definition below it.

A definition is merged with its parents (and mixins), then checked by the
JSON Schema of the package (with ajv where it is installed, e.g. in a
project which validates its definitions; `validateDef` walks the same
schema without it) and by `validateDef` (see
[checks outside the browser](#checks-outside-the-browser))
with the rows of its data, read as the load reads them (CSV, TSV, JSON or
parquet, a template of the url of the data with the defaults of the
globals). It prints a line per finding to the standard output,
`<def.json>: <path>: <message>` of a warning and `<def.json>: error:
<path>: <message>` of an error (what the browser does not draw, in the
words of its message), in the paths and words of the definition:

```
p1.json: dims.x.column: 'yaer' is not a column of the data, did you mean 'year'?
p3.json: error: marks[0].type: unknown mark type 'lines', did you mean 'line'?
p6.json: marks[0].strok-width: no attribute of svg, did you mean 'stroke-width'?
```

and a summary to the standard error (`gen-vis: 11 definitions, 1 error,
5 warnings in 6, 2 not read`). A definition of gen-vis 5 is checked as one of
6: its `$schema` and each name or form of 5 are warnings which name
`gen-vis migrate` (see [migration-6.md](migration-6.md), which also
describes `gen-vis migrate` itself). A definition of gen-vis 4 (of its keys
`mapping`, `plot`, `formElements` or `options`, also of a parent, or of
its `$schema`) is not read: one line of the standard error names the file
and the keys, the exit code is 1; `gen-vis export` fails of it in the same
way. The check reads only local files: data
of an url of another origin (e.g. `https://example.org/data.csv`) is not
checked (a `note:` line says so, `--data <file>` checks a local copy), a
parent of one is not read. The exit code is 1 if a definition has an
error or could not be read (a missing file, a missing or remote parent, invalid JSON, no `$schema`), with
`--strict` also of a warning, 2 of wrong arguments. Options: `--data
<file>` (the data instead of the one of the definitions), `--root <dir>`
(the directory of site-absolute paths, as of `export`), `--scheme
<name>` or `--scheme <name>=<colors>` (repeatable, a scheme the page
registers, e.g. a house scheme of a wrapper of `genVisExport`: the check
knows it; the check of `export` knows the schemes of its `--scheme`),
`--strict`, `--json` (below).

A definition which sets a side of `margins` to a number gets a note
(`note: margins.bottom: 34 is set by hand, not measured: ...`): the
margins are measured of the axes and their texts, a fixed one cuts a
longer text or leaves a gap beside a shorter one; it is a note, not a
warning (`--strict` does not fail of it), as a fixed margin may be meant,
e.g. to align charts side by side. The draw warns if a text of an axis
does reach beyond the chart of a margin set by hand (see the warnings of
`export`).

`--json` writes one JSON document to the standard output instead of the
lines, for programs, e.g. an assistant which repairs a definition of its
findings:

```json
{
  "definitions": [
    { "file": "p3.json", "findings": [
      { "severity": "error", "id": "markType", "path": "marks[0].type", "pointer": "/marks/0/type",
        "message": "unknown mark type 'lines', did you mean 'line'?",
        "allowed": ["arc", "area", "bar", "..."] },
      { "severity": "note", "path": "margins.bottom", "pointer": "/margins/bottom", "message": "34 is set by hand, ..." }
    ] },
    { "file": "p9.json", "error": "invalid JSON: ..." }
  ],
  "errors": 1,
  "warnings": 0,
  "notRead": 1
}
```

`severity` is `error`, `warning` or `note`, `id` (of an error and some
warnings) the name of the message, which the draw gives the same, e.g.
`markType`, `dim`, `scheme`. `path` is the one of the line (null of a message without one), `pointer`
its JSON pointer (of the definition merged with its parents; null of a
path of the other values of a control, `controls[0].values[1] > ...`),
`allowed` of an unknown key the keys the schema has at that place, of an
unknown or wrong value the values of its enum (of all branches of the
schema there, e.g. the mark types of all coordinate systems). The summary
stays on the standard error, the exit codes are the same.

## Extensions

A page can register mark types, coordinate systems, color
schemes and defaults before its visualisations load. The definition checks also run
outside the browser, and the schema and types describe definitions for
editors.

### Mark types

A mark of a definition is drawn by its type, a mark type of the engine
(`registerMarkType`). The type gets the mark with its attributes as
`props`, its channels as the props of the scaled positions (e.g.
`"x": "lo"` is `"x": "@lo:scaled"`), see [the design](development.md#design). A
mark type returns the shapes of the groups of rows of a mark
(`marks(groups, mark, ctx)`), one group per combination of its categories,
the package draws them, it does not draw itself. A group has
its `rows`, the keys of its categories (`categories`), their props (`props`)
and the values of the props of the mark: of a row `at(row)`, of one prop
`prop(name)(row)` and the ones which are the same for all rows `attrs`
(also the ones of the dims of `by`), e.g. the color of a line, `complete(row)` is false if a dim of the props
has no value. The values are plain values, e.g. the position of
`"@x:scaled"`. `perRow(groups, element, translate, key)` are the marks of an
element per row (without the rows of missing values and the ones without
a position: an `x`, `y`, `cx`, `cy`, `x1`, `x2`, `y1`, `y2`, `width` or
`height` which is no finite number, e.g. of 0 of a log scale) with the
values of its props as attributes, `translate(values, row, group)` changes
them (null leaves the row out),
`perGroup(groups, d)` the ones of a path per group with `attrs` (a prop
which differs between the rows of the group, other than `d`, of its first
row) and the path `d(group)`, both move their elements with the `transition` of the options:

```js
import { registerMarkType, perRow } from '@preschen/gen-vis';

registerMarkType('my:spike', {
    update: true,
    keys: ['width'],
    defaults: { x: '@x:scaled', width: 2, fill: { or: ['@color', 'currentColor'] } },
    marks: (groups, mark, ctx) => perRow(groups, 'rect', v => ({
        ...v, x: v.x - v.width / 2, height: ctx.innerHeight,
    })),
});
```

`keys` are the keys of the marks of the type beside the ones of every mark
(`type`, `id`, `by`, `filter`, the style channels `fill`, `stroke`,
`opacity`, `stroke-width`, ..., `props`, see
[attributes](definition.md#attributes)), the positions (`x`, `y`, `x0`,
`x1`, `y0`, `y1`), `stack` and `curve`, here `"width": 3` of a mark; any
other attribute of svg of a mark of the type is one of its `props`, the
check names other keys (`unknown key of a my:spike mark`) and the draw
leaves them out.

`defaults` are the type's default props, an object or a function of the
mark's props. They apply under the full name (`"type": "my:spike"` of a
mark) and the short name (`"type": "spike"`) alike; the schema knows the
full name only (`"spike"` is no type of the schema: a short name of no
built-in type is usually a typo, e.g. `"lines"`). A short name resolves to the type
with the coordinate system's prefix (e.g. `cartesian:spike`), then to
`svg:spike`, otherwise to the only registered type of that name (here
`my:spike`). The attributes of a mark are merged
into the defaults (nested ones deeply, `null` removes one); the built-in
defaults are in `src/marks/defaults.js`. A registered type gets the
channels of a mark as attributes of its elements, as written: `x: "lo"` of
a mark is `x: "@lo:scaled"` of the item (a dim is its scaled position), a
number stays a number; the type reads them as any other attribute, e.g.
`x` of the defaults above, which `"x": "lo"` of a mark replaces.

The shapes are a layer, `{ element, groups: [{ categories, items }] }` (an
element per item in a `g.vis-group` per group) or `{ element, items }` (the
elements directly in the group of the mark), an item has the attributes of
its element (`text` is its text), `key(item)` of the layer is the key of its
element, by default its row or its index, `class` is a class of the group of
the mark and `fit` cuts or wraps the texts with a `max-width`, null draws
nothing, see `drawLayer` of `src/utils/draw.js`.

`ctx` is the facet: the `store` (see below), `inner` (the svg element `g` of its marks
and axes, a DOM element, its origin is the one of the coordinate system),
the `key` of the facet, its `rows`, the
`scales` by the names of the dims, `axis` (the names of the dims of
the positions and of the values), `stackOf(row)` (the start and the end of a
stacked value), `scope` (the names of the references of the facet, see
[names](definition.md#names)), `innerWidth`, `innerHeight` and `dims`
(the sizes of the coordinate system, e.g. its `radius`), `env` (the
environment of the chart on its page, e.g. the font of its texts, see
[coordinate systems](#coordinate-systems)), of maps also the
`projection` and the `path`. `curve: true` passes the `curve` of the mark,
`coords` limits a type to coordinate systems, e.g. `cartesian:bar` to
`cartesian`, `filled: true` says its marks are areas filled with the color of
their category, as bars (see `markType`). `markType(name, coord)` of the
package and of `/check` describes a mark type by its name as written, e.g.
`markType('cell')` is `{ name: 'svg:rect', coord: 'svg', kind: 'rect', filled:
true }`, e.g. for the colors of a house style. The types of `MarkType`, `MarkGroup`, `MarkContext`,
`MarkStore` and `Layer` are in the package.

The `store` of a registered mark type has the parts of the chart which are
for mark types, all read-only (a write is a `TypeError`, also of the context
itself):

| Part | |
|------|---|
| `def` | the prepared definition, e.g. `def.marks` or an option of the chart |
| `dim(name)` | a dim of the prepared definition, e.g. its `name` and its `categories` |
| `prop(name, key)` | the props of a category of a dim, e.g. its `color` and its `name`, undefined of other values |
| `format(format, name)` | the formatter of a d3 format in the locale of the chart, of times if the dim `name` is one of dates |
| `text(text)` | a text of the definition with the values of the globals |
| `locale` | the formatters of the locale of the chart |
| `rows` | all rows of the chart (the ones of the facet are `ctx.rows`); rows are never changed |
| `scope` | the names of the references of the chart: the globals and `totalWidth` |

Other parts of the store of the package are not parts of it: they can
change with any version.

A new view, e.g. of a toggle of a legend, a control or a new width, is
drawn into the elements of the one before, only the attributes which change
are set. With `update: true` the marks of a type are drawn into the
elements of the draw before (the groups are the ones of the same
categories, the elements per row the ones of the same rows or, of
`perRow(groups, element, translate, key)`, of the same `key(values)`, e.g.
`geo:region` the one of the same feature after a filter), the elements of
other types are removed before they are drawn again.

### Coordinate systems

A coordinate system (`registerCoord(name, coord)`) has the default ranges of
the orientations of its scales, the parts of its axes (the ticks, labels and
lines as layers or an axis of a side, also marks, drawn by the package), and the
geometry of the hover, see
`src/coords/index.js` and e.g. `src/coords/polar.js`. Its functions get DOM
elements, no d3 selections: `hover.area(ctx, parent)` appends the element of
the pointer events to the element `parent` and returns it,
`hover.marker(ctx, key, names, line, nearest)` places the svg element
`line` by its attributes (`x1`, `y1`, `x2`, `y2`, removed without a line),
`raise(ctx)` moves elements of `ctx.inner`. `load()` of a
coordinate system loads its parts with its first chart, e.g. the ones of maps
(`src/coords/geo.js`), again with the next one if it failed.

The interface of a coordinate system is **experimental**: it can change
with a minor version of 6.x until a page uses it. Its functions of a facet
(`prepare`, `axes`, `raise` and the ones of `hover`) get the
context of the mark types above, read-only, with the same small `store`;
`names(store)` gets that store too, and so do the functions of the module of
`load()`. `prepare(ctx)` returns what it adds to the context of the facet,
e.g. `{ projection, path }` of a map, which the other functions and the mark
types then find in their `ctx`; it does not write to `ctx`.

`ctx.env` is the environment of the chart on its page, measured before the
layout: `width` (of the plots), `visWidth` (of the chart, `totalWidth` of the
names), `rowHeaderWidth`, the `fontFamily` and `fontSize` of its texts, the
`tickInset` and the `styleMargins` of the styles of the page (`Environment`
of the types). It is the same for the mark types.

### Schemes of colors

A scheme of colors (`registerScheme(name, colors)`, `colors` an array of
CSS colors) is one of `scheme` of the categories and of the scales as the
ones of d3, e.g. the colors of a house style, which a stylesheet can not
give a definition; the categories take its colors in their order (again
from the first one if there are more), a scale of `classes` its first ones
(all of them if it has fewer), it needs no colors of d3 and takes precedence
over a scheme of d3 of the same name. A scheme of several sizes, as the
ones of d3, e.g. `Blues`, is an array whose entry n is the array of n
colors, entries without a size are `null` (holes): n categories (or
classes) take the first n colors of the smallest size of at least n
colors, more than the largest size its colors again from the first one,
e.g. `registerScheme('houseBlues', [null, null, ['#9EC5E8', '#005CA9'],
['#C6DBEF', '#6BAED6', '#005CA9']])`. A registered `observable10` is also
the palette of the categories without colors and without a scheme (the
default colors, d3's Observable10 otherwise), e.g. the colors of a house
style for every definition:

```js
import { registerScheme } from '@preschen/gen-vis';

registerScheme('house', ['#005CA9', '#E6A000', '#7AB51D', '#A6A6A6']);
// "land": { "column": "Bundesland", "scheme": "house", "legend": {} }
registerScheme('observable10', ['#005CA9', '#E6A000', '#7AB51D', '#A6A6A6']);
```

`registerScheme` returns a function that restores what was registered
under that name before (or removes the name again), e.g. for a scheme that
applies to one chart only:

```js
const restore = registerScheme('house', ['#005CA9', '#E6A000']);
// … draw or export …
restore();
```

### Defaults of the page

`registerDefaults(defaults)` replaces built-in defaults of the parts of all
charts of the page, see [defaults](definition.md#defaults): of the axes
(of all, of a type of scale, of a position), of the attributes of the
marks of a type, named lists of the props of categories by rank
(`"ranks": "lines"` of a dim), of the symbols of the legends and the margins of the
charts, e.g. of a house style:

```js
import { registerDefaults } from '@preschen/gen-vis';

registerDefaults({
    axis: { padding: 2, tickMarks: { size: 4, inset: 0 } },
    bandAxis: { tickMarks: false },
    marks: { line: { 'stroke-width': 1.33, 'stroke-dasharray': '@dash' }, point: { r: 2 } },
    ranks: { lines: [{ dash: 'none' }, { dash: '8 3' }, { dash: '1 1' }] },
    margins: { left: 64, right: 16 },
});
```

A side of the margins which a definition does not give is the one of the
css variable of the page (`--gen-vis-margin-left: 64px`), else the one of
the defaults, else measured, see [margins](definition.md#margins); a
stylesheet of a house style can give the margins instead of a script.

### The check and the browser module

`validateDef` knows registered mark types, coordinate systems and
schemes; `@preschen/gen-vis/check` exports `registerMarkType`, `markType`,
`registerCoord` and `registerScheme` too. The browser module exports
`registerMarkType`, `registerCoord`, `registerScheme`, `registerDefaults`,
`perRow` and `perGroup` as the package does. The schema only knows the
built-in ones.

### Schema and types

The package contains the JSON Schema of the definitions, `schema.json`, see
[`$schema`](definition.md#schema), and the types of TypeScript of the definitions and of
the API, see [JavaScript](#javascript). Both are written of one
source, `src/schema/definition.js` (`npm run schema`), which also has the
text of every key the editors show, see
[development](development.md); the schema only knows the built-in mark
types, coordinate systems and schemes.

### Checks outside the browser

`@preschen/gen-vis/check` merges and checks definitions in
scripts, e.g. all definitions of a page before a deploy, `load` reads the
file of an url:

```js
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolveParents, validateDef } from '@preschen/gen-vis/check';

const url = pathToFileURL('data/ecad/polar-tg.json').href;
const def = await resolveParents(JSON.parse(readFileSync(new URL(url), 'utf8')), url,
    u => readFileSync(new URL(u), 'utf8'));
console.log(validateDef(def));  // the warnings, e.g. unknown mark types
```

`validateDef(def, rows)` checks a definition: the keys and values of the schema, then
the meaning, e.g. unknown dims and references, with the paths of the
definition (`marks[0].fill: ...`), also the definition of every other
value of the controls (`controls[0].values[1] > marks[0].type: ...`).
It also warns of every key of a mark which is no key of its type, with the
key it probably is (`marks[0].stak: unknown key of a line mark, did you
mean 'stack'?`), the types whose key it is (`marks[0].r: no key of a line
mark, one of 'circle' marks`), the way to `props` of an attribute of svg
or a hint for the keys of other libraries, e.g. `size` or `shape` of a
point, `color` naming a column; of attributes of `props` which are no
attribute of the element of the mark), of keys of a transform its type does not read, of a fold whose
key or value replaces a column, of a line or an area without a vertical
position, of d3 formats which d3 reads as another one (`",.2q"`, an
unknown directive of a time format) and of values of a date dim which are
no dates (`"01/2023"`). With the `rows` of the
data it checks the data too: a dim's column which is not one of the data
or the transforms (`dims.x.column: 'yaer' is not a column of the data, did
you mean 'year'?`), a column which a transform reads (also of an
expression of a `calc` or a `filter`) and neither the data nor a transform
before it has, a channel naming neither a dim nor a column, a `by` of
a column without a dim, texts in a `numeric` dim, years as numbers in a
`date` dim, a key of the listed `categories` of a dim which is no value
of its column (of all rows; not a key of a parent) and of a closed list
(`"fromData": false`) the values of no category; the names of filters are the dims, the columns and the
globals (without rows any plain name may be a column). Dims without a type
get the type the load infers from the values (also for transform
columns, once `await loadTransforms()` has loaded the transforms). The
list has the texts, its property `findings` the same as objects
`{ severity, id, path, message }`: `error` of what the draw refuses, else
`warning`, the `path` null of a message without one. `gen-vis check` runs
it on files, see [export](#check).

The rows are the ones of `await parseData(data, format)`: a text or bytes
(parquet) as the load reads them, `format` is `dataFormat(url)`, the one of
the extension of the url (or the one given as its second argument, e.g. the
`dataFormat` of the definition):

```js
import { readFileSync } from 'node:fs';
import { dataFormat, loadTransforms, parseData, validateDef } from '@preschen/gen-vis/check';

const def = JSON.parse(readFileSync('data/bev/def.json'));
await loadTransforms();
const rows = await parseData(readFileSync('data/bev/data.csv'), dataFormat('data.csv'));
validateDef(def, rows).findings.forEach(f => console.log(f.severity, f.path, f.message));
```

The keys of a map need its geometry: `loadGeometry(def, load)` (of the merged definition, `load(url)` returns
the text of `geo.data`) is it, null without a map. `validateDef` warns if no value of `geo.join` has a feature and
has the ones without one in its `notes`:

```js
const geometry = await loadGeometry(def, url => readFile(path.join(dir, url), 'utf8'));
const warnings = validateDef(def, rows, { geometry });
warnings.notes;  // e.g. ["geo.join: 1 of the 28 values of 'country' has no feature with this key ..."]
```

A definition of gen-vis 4 is not read: `resolveParents` rejects of a part
(the definition or a parent) with the keys of 4.x (`mapping`, `plot`,
`formElements`, `options`) or with a `$schema` of another version than 6
or 5, as the load of a chart does, see [`$schema`](definition.md#schema);
`validateDef` of such a definition returns that one message and checks
nothing else. A part of gen-vis 5 is read as one of 6 (the rules of
`gen-vis migrate`); `validateDef` of a definition of 5 names its `$schema`
and each name or form which changes (`marks[0].orient: 'orient' is
'orientation' in gen-vis 6, see \`gen-vis migrate\``), then checks it as
one of 6. `migrateDef(def)` of `/check` is that rewrite for build
scripts: `{ def, changes, notes }`, the definition of 6 (a new object),
the changes and what it does not decide, each `{ path, message }`;
`chainLegends(parts)` the dims of a chain of parts (the root first) which
get a legend in 6 and not in 5, with the parts which declare them (the
CLI writes `"legend": false` into the first of them), likewise
`chainCategories(parts)` the dims whose listed `categories` were all of them
in 5 (`"fromData": false`), `chainRowHeaders(parts)` the parts with panels or
facets if their titles were at the right (`rowHeadersRight(def)` writes it),
and `chainLocale(parts)` whether the chart had the locale of 5 by default
(`"locale": "de"`). See
[migration-6.md](migration-6.md).

The steps of the load are exported as well, each JSON to JSON:

- `resolve(def, names)`: the expressions of the globals evaluated, `names`
  are the globals (and the fields of the entries of the controls), e.g.
  `{ "scale": "log" }`.

The form the engine reads (a definition translated and normalized, see
`spec/normalize.md`) is internal: it may change in any release, so it is
not exported.

The parts not bound to the browser (expressions, transforms, merging and
normalize) are specified by the fixtures in `spec/` (`spec/README.md`), so
other languages, e.g. Python or R, can implement them; the package tests
run them.
