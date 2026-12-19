# To do: speed and size

The numbers and how they were measured are in
[../design-5.0.md](../design-5.0.md#6-speed-and-size-what-was-measured-and-decided) and in
the CHANGELOG ("Fixes and features of the outside review"). The first load is about 116 kB gzip in
two requests (5.2.0 added 5.7 kB, the reviews of 2026-12-06; 5.3.0 2.2 kB, 1.7 of them panels; 5.3.1 1.3 kB, its fixes); a small chart mounts in 26–45 ms cold and 5–9 ms warm in headless Chromium. A chart is
slow because of its data, not because of its drawing.

The bar: a change must not make the first load bigger or the mount slower, unless it pays for it.

## Size

- **The hover loaded with the first pointer or key event** (`comp/facet-hover.js`, `comp/hover.js`,
  `coords/hover.js`). Measured with a stub: −4.9 kB gzip, −3.1 % of the cold mount. A real version
  keeps a small proxy which takes the first event. (Medium.)
- **The entry is only a re-export of the hashed base chunk** (`gen-vis.js`): the entry as the base,
  or a stable name of the base for `modulepreload`, saves one more round trip of every first load.
  Not tried. (Small to medium, changes the file names of the build.)
- **The Vue adapter as an entry of its own** (`src/lib.js`): −0.8 kB gzip. Breaks pages which import
  `vuePlugin` from `gen-vis.js`.
- About a quarter of the base is d3. The size of 4.1 (79.8 kB) is not in reach without dropping
  features.

## Speed

- **The first measure of the charts of a page in one pass**: all charts which become ready together
  measure first and draw afterwards (one scheduler of the module). Today every chart reads its width
  after the one before wrote its SVG, one forced layout each: up to −13 % if a page mounts many
  charts at once. (Medium.)
- **Large data: filter before converting** (`prepareData` of `utils/data.js` is about 80 of 112 ms
  warm of 252 000 rows). Tuning the loop gave nothing; the gain needs the data in columns, see
  [architecture.md](architecture.md).
- **`layout` builds all facets twice with automatic margins** and runs the marks of texts once more
  per layout (`textBoxes`).

## Build

- **Vite 8.4 breaks `inlineRuntime`** (`vite.config.js`, 2026-12-13): the helper of rolldown is
  written another way, the build of the browser module fails on purpose ("the helper of the bundler
  was not found"). Vite is kept at `~8.3.4` until the pattern is adapted to the new output (and the
  first load is measured again). (Small.)
- **The patch releases of d3 of 2026-12 make the first load 5.4 kB gzip bigger** (d3-shape 3.2.1,
  d3-scale 4.0.3, d3-array 3.2.5, ...: d3-shape alone 11.9 → 34.4 kB of rendered code in the base, they
  bundle worse); the lock keeps d3-shape 3.2.0, d3-scale 4.0.2 and the others of before. Before an
  update: why (exports, side effects), and the size of the base measured.
