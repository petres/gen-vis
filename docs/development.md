# Development

Repository scripts, tests, builds, publishing and the examples site.

```sh
npm install
npm run dev     # dev server with all definitions in data/, ?def=bev/def.json shows one with the prepared definition
npm test        # unit tests, rendering and schema check of all definitions in data/
npm run test:png  # the images of all definitions compared with tests/png/ (part of npm test, skipped in CI)
npm run test:utc  # the tests in the time zone UTC (TEST_TZ, e.g. of a server), without the snapshots and the images
npm run test:coverage  # npm test with the coverage of src/ (v8): a summary, coverage/index.html
npm run schema  # schema.json and the types of the definitions (types/definition.d.ts) of src/schema/definition.js, a test checks both
npm run types   # only the types of the definitions of schema.json
npm run typecheck  # tsc of the types/ of the package as an application sees them (of the module resolutions bundler, nodenext and node10): tests/types/consumer.ts and every definition of data/ and of the site as a Definition (not part of npm test, CI runs it), then typecheck:site
npm run typecheck:site  # vue-tsc of the Vue components of the site (site/*.vue, site/components/), their templates and scripts as JS of checkJs, see site/tsconfig.json
npm run lib     # the package in dist-lib/esm/: gen-vis.js (the module), vue.js (the Vue adapter), check.js, the parts in chunks/, and the export page dist-lib/export.html, then its size budget
npm run watch   # rebuilds dist-lib/esm/ on changes, e.g. for `npm link`
node bin/gen-vis.js export data/bev/def.json bev.svg   # the CLI of the static export, of dist-lib/
node bin/gen-vis.js check data/bev/def.json            # the check of definition files without a browser, of dist-lib/esm/check.js
npm run upload  # compresses dist-lib/ and copies all of it to GEN_VIS_UPLOAD (user@host:/path) in .env
npm run deploy  # npm run lib, then npm run upload
npm run site    # dev server of the examples site (site/), with the package built in dist-lib/
npm run site:build  # the examples site in dist-site/
```

The examples site (`site/`) is the GitHub Pages site, built and deployed
by `.github/workflows/pages.yml` on every push to `main`. It
uses the package as it is published, the module of `dist-lib/esm/`, so its styles
are in the cascade layer as in the applications. Every example is a
definition and the CSS of its look in `site/examples/` (listed in
`site/examples/index.js`), its data is in `site/public/data/`, the urls are
relative to the page. The definitions and the CSS can be edited on the page,
the editor completes the keys and values of the JSON Schema. The examples of
the use are `site/components/VueDemo.vue` and `site/public/standalone.html`
(with the browser module of `dist-lib/esm/`, copied to
`lib/esm/` of the page) of the chart `site/public/charts/seasons.json`, the
comparison with other libraries is `site/components/Comparison.vue`. The
page "How it works" is `site/guide.html` (`site/Guide.vue`, its chart built
step by step in `site/guide/steps.js`), the gallery is `site/gallery.html`
(`site/Gallery.vue`: charts of `data/` of real data in sections, the basic
charts first; the entries and their sections in `site/gallery/index.js`, the
files they need are served from `data/` in dev and copied at the build, see
`site/gallery/files.js`). Its audit, the features every entry shows and the
ones without an example, is `docs/features/gallery.md`; the data of a new
entry is real, with its source in `data/SOURCES.md`. The tests check and draw
the examples, as the ones of `data/`.

`tests/cli-export*.test.js` draw charts with the CLI of the static export in a
Chromium, Chrome or Edge of the system (they build the export page if it is
older than `src/`), they are skipped without one; `tests/cli-check.test.js`
is the one of `gen-vis check`. `tests/png.test.js` draws
every definition of `data/` and of the site with it, in one browser, 720 px
wide, and compares the images pixel by pixel with the ones of `tests/png/`
(pixelmatch): a test fails when the size differs or more than 0.2% of the
pixels, the diff is written to `tests/png-diff/` then. Intended changes of
the images are taken by `UPDATE_PNG=1 npx vitest run tests/png.test.js`
(a missing baseline is written in any run), commit them with the change.
The images are the ones of the Chromium of the development box (Debian,
arm64), the text of another browser or version may be a few pixels off,
which usually stays below the limit. In CI (the variable `CI` set, as by
GitHub Actions) the test is skipped: the runner's google-chrome is another
browser than the one of the baselines, and a failure there would block the
deploy of the site, so the images are compared on the development box
before a push (`npm test`, or `npm run test:png`).

`spec/` has the fixtures of the parts of the definitions which other
languages can implement ([spec/README.md](../spec/README.md)),
`tests/spec.test.js` runs them. The design of the definition language
(the language, the translation into the form the engine reads, the
schema of one source, the engine) is in [design-5.0.md](design-5.0.md).

The schema of the definitions is written in JavaScript,
`src/schema/definition.js` (with the vocabulary of `src/schema/dsl.js`),
with the text of every key: `npm run schema` writes `schema.json` and
`types/definition.d.ts` of it, `tests/schema.test.js` checks that both are
current and that the names of the registries (mark types, coordinate
systems, curves, locales, scales, projections, transforms) are the code's;
the structural check of `validateDef` walks the same source. A value of
several forms is a `cases` node of the dsl (if/then/else by the type of the
value, e.g. a mark or a list of marks), so a typo gives one error of ajv
(and an `if` error, which the tools leave out) instead of one per branch of
an `anyOf`; `option` is a name of a fixed list or an expression of the
globals (`"=..."`), the types of TypeScript make the branches a union and
the expression a template literal type (`scripts/types.js`). A change of
the language is a change of the source, `npm run schema`, the translator
(`src/utils/language.js`) and its tests (`tests/language.test.js`).

`tests/snapshots/` has the html of every definition in `data/`, drawn,
hovered and with the first entry of the legend toggled (`tests/examples.test.js`,
which also checks, hovers and draws each without data), so changes of the
code which change the charts are seen in the diff, `npx vitest -u` takes
intended ones. The tests run in the time zone of Vienna (`vite.config.js`),
the positions of the days of time scales differ a little in other zones, by
their changes of the daylight saving time, so the snapshots and the images
are the ones of Vienna (in another zone the snapshots are not compared).
The other tests hold in any zone: `TEST_TZ` sets another one, e.g.
`TEST_TZ=America/New_York npx vitest run --exclude tests/png.test.js`, `npm run test:utc` is
the one of UTC (as an export on a server). A test of a change of the
display waits for its condition (`rendered`, `settled`, `until` of
`tests/dom.js`, `vi.waitFor`), not for a fixed time.

The tests of a module are in its file (`tests/<module>.test.js`), the ones
of a review round too, with "(review of x.y)" in the name of their
describe. The fixtures (the examples of `data/`, small definitions and
their data, e.g. `lineDef`, `pointDef`, `polarDef`) are in
`tests/helpers/fixtures.js`, the page of jsdom (`useDom`, its stubs of the
measures, of fetch and of the observers, `mount`, `settled`, `until`) is
`tests/dom.js`; `useDom({ strict: true })` fails a test which logs an
error or warning it does not empty from `errors`. `.github/workflows/test.yml`
runs `npm test`, `npm run test:utc` and `npm run typecheck` on every push
and pull request.

The page of the dev server (`index.html`, `src/dev/`) shows the definitions in
`data/`, also of directories linked there locally (none are in the
repository), e.g. of the pages using the package,
without the mixins (`_*.json`). The CSS files in `data/` style the charts of
the page, the charts are in elements with the path of their directory
(`data-dir`) and of their definition (`data-def`), e.g. `data/fti/style.css`
is the look of the charts of `data/fti/` (`[data-dir="fti"]`). All definitions in `data/` are rendered,
hovered and checked by the tests, so they have to stay valid. `data/energy/`
is a selection of the energy dashboard, see its `README.md`.

To try changes in an application, `npm install --no-save ../gen-vis` links the
directory (with `npm run watch`). The `vue` of the Vue adapter of the linked
package would be the one of its own `node_modules`, a second Vue, so the
bundler of the application has to resolve `vue` to its own, e.g. `resolve.alias: { vue:
path.resolve('node_modules/vue') }` of webpack or `resolve.dedupe: ['vue']` of
vite.

## d3

The d3 code gen-vis uses is vendored in `src/vendor/d3/` (the files of `src/`
of the versions in its `versions.json` which the imports of gen-vis reach,
an index of the names used per package); gen-vis imports a package by its
index, e.g. `@/vendor/d3/d3-scale/index.js`. `node scripts/vendor-d3.js`
writes it again, `node scripts/vendor-d3.js d3-shape@3.2.1` with another
version, also after a new import of a name of d3; then the tests and the size
budget judge the result. The d3 packages in `devDependencies` are the ones of
the tests, of the same versions.

## Publishing

Changes by version are in `CHANGELOG.md`. `npm publish` builds the package
(`dist-lib/`) and runs the tests and the size budget with the tarball
(`prepublishOnly`).

The size budget (`scripts/size-budget.js`, `size-budget.json`) holds the
gzip and brotli sizes of the first load of the browser module (its entry and
the files it imports statically), of every part loaded later and, with
`--pack`, of the tarball. It runs after `npm run lib` and in the tests
(`tests/size.test.js`, skipped without a build) and fails if a file is over
its line. A change which needs more bytes moves its line and says so in the
CHANGELOG; the budget only goes down.

A prerelease (e.g. `5.0.0-alpha.1`) must be published with a tag, `npm
publish --tag alpha`; without one it becomes `latest`, the version that
`npm install @preschen/gen-vis` installs. The `@5` URLs in the docs and in
every `$schema` (unpkg and jsDelivr, e.g.
`https://unpkg.com/@preschen/gen-vis@5/schema.json`) resolve only to
non-prerelease versions, so they work once a 5.x release, e.g. 5.0.0, is on
npm. Until then editors can not load the schema from that URL, but gen-vis
itself accepts it: it only checks the URL, it does not fetch it.

`npm run upload` is separate from npm: it copies `dist-lib/` to your own
server. The module (`esm/`) is unversioned, always the latest upload, see
[usage](usage.md#browser-module).
