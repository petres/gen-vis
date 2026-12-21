# Usage

How a page draws charts from definitions: the browser module, the
core's JavaScript API and the Vue component, their props, events and slots,
images and styles. The definitions themselves are in
[definition](definition.md), the static export in [static export](export.md).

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
110 kB (gzipped) and fetches optional parts, e.g. for maps, from `chunks/`
next to it when a chart needs them:

```html
<div class="genVis" data-def-file="/data/bev/def.json"></div>

<script type="module">
import { mountGenVisByClass } from 'https://cdn.jsdelivr.net/npm/@preschen/gen-vis@6/dist-lib/esm/gen-vis.js';
mountGenVisByClass('genVis');
</script>
```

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
page](export.md#export-page). `npm run upload` copies all of `dist-lib/`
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

An application gets the module as a page does: one file of 110 kB gzipped
(Vite and webpack 5 copy the parts and the fonts next to it as they are).
Optional parts load on demand, from `chunks/`. The sizes are gzipped: the check of the
definitions (~49 kB, with the texts of the schema) with the first one of `check` (on a local page after the first draw, see the prop), the colors of d3
(`d3-scale-chromatic`, ~8 kB) for definitions which name a scheme or an
interpolator, the parts of maps (`d3-geo`, `topojson-client`, their mark
types, ~18 kB) with the first map, the parts of polar charts (~7 kB) with
the first one, the rare scales and curves (~4.5 kB: `log`, `pow`, `sqrt`,
`sequential`, `threshold`, `symlog`, `quantile`, `diverging`, ... and the
curves other than `linear`, `linearClosed` and `monotoneX`) for
definitions which name one,
the transforms (~7 kB), the labels inside areas (~3 kB), the layout of
panels (~2.4 kB), the legend of scales of colors (~2.3 kB), the languages of
`Intl` (~1 kB) other than `de` and `en`, the parquet reader (~18 kB) for
parquet data, the PNG, the SVG and the CSV (~11 kB) with the first one, and
the hover (~7 kB) when the browser is idle after the first chart is drawn, or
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
| `defFile`  | `data-def-file` | url of the definition; with `def` the url of its file, its parents and data are relative to it (e.g. a definition edited on a page). A definition file needs the [`$schema`](definition.md#schema) of gen-vis 5 (in itself or a parent), a `def` object may have none: a file outlives the page and may be one of gen-vis 4, an object is written with the code of the page |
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
| `svg`      | `data-svg`      | a button at the right of the footer to save it as an SVG, see [static export](export.md#static-export), a string is the name of the file (default the title) |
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
`canCopy` of the [PNG](#png), `svg()` of the [SVG](export.md#static-export),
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
the SVG of the [static export](export.md#exportsvg) drawn on a canvas, with
the faces of the fonts of the package its texts draw (their weights and
characters), so the PNG, the SVG and the PDF of the CLI are
the same drawing. The titles of the buttons are in the language of
`locale`, see [the options](definition.md#the-options).

Besides the buttons of `download` and `copy`, the methods of the
visualisation (of `createGenVis`, `mountGenVisElement` and a ref of the
component) are `exportPng(name)` (saves the file), `copyPng()` (copies it, in the click
of the user) and `image()` (the PNG as a `Blob`), e.g. for a button of the
page, `exportSvg(options)` is the SVG, see [static export](export.md#static-export).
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
legend) are kept, the others are the defaults, and if the state is another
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
| facets | `vis-facet` (a facet), `vis-facet-title` (`vis-facet-title-center` of polar plots, centered, `vis-facet-col-title` of the columns of a grid), `vis-facet-row-title` (the headers of the rows of a grid, `vis-facet-row-title-left` or `-right`, `-horizontal` or `-vertical`), `vis-facet-empty` (a cell of a grid without rows), `vis-facet-row` (a row of a grid, a flex box of its headers and facets), `vis-svg` |
| marks | `vis-mark` (with `vis-mark-<type>` of its type without the coordinate system, e.g. `vis-mark-line`, `vis-mark-bar`, `vis-mark-circle` of points, the `id` of the mark and its `data-mark`, `vis-below` or `vis-above` of its layer), `vis-group` (the elements of a group of a mark with an element per row), `vis-highlight` (the highlighted elements, their group `vis-highlight-group` of a highlight of a row), `vis-highlighting` (the plots of a facet while a highlight is shown), `vis-features` (the base of a map), `vis-mesh` (the mesh of a map), the keys of the features of maps as `data-geo-key` |
| axes | `vis-axis` and `vis-axis-bottom`, `-top`, `-left`, `-right`, `-angular` or `-radial` (the dim as `data-dim`, `vis-axis-at` of an axis at a value), `vis-axis-title` (`vis-axis-title-top`), `vis-grid` |
| labels of marks | `vis-mark-label` (the `label` of a rule, a rect or an arc, see [marks at values](definition.md#marks-at-values)), in `vis-mark-labels` |
| hover | `vis-hover` (`vis-hover-title`, `vis-hover-entries`, `vis-hover-entry`, `vis-hover-row` of a template, `vis-nearest`, the key of the category of every categorical dim of a row as `data-` attribute, e.g. `data-type="load"` of the dim `type` (`data-land-name` of `landName`), the cells of the values `vis-value`, the dim of a cell as `data-dim`, the hover prop of a category other than its name as `data-prop`, `vis-hover-total` the row of the total), `vis-hover-marker`, `vis-events` |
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

The font and the colors of the package are css variables, e.g. for a dark
page (the default in brackets):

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
legend), `--gen-vis-button-color` (`#B8BDC4`), `--gen-vis-button-hover-color`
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
not know variables, so a value with `var(` is a style of the element, not
an attribute, it is set at once, also with a transition, and it works for
the attributes which are css properties of svg, e.g. colors, widths,
opacities and fonts, not for positions, e.g. `x`. Of all attributes: of
marks, axes (`labels`, `domain`, `tickMarks`), legends and the
highlight (`highlight` and `others` of marks).
