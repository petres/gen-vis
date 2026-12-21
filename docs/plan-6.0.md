# Plan for 6.0

The plan which follows from the review of 5.4.0, [todo/review-6.0.md](todo/review-6.0.md)
(2026-12-20). The ids (S, Z, E, D with a number) are the findings there, with their evidence.

**Status (2026-12-21, 6.0.0 ready to publish).** Done in one go on the branch `v6`, without the
5.5 and 5.6 of phase 1 (the editor and the WIFO chain stay on 5.4.0 for now; energy-monitor is
migrated on a branch and draws all 61 charts as 5.4.0 did). Beyond this plan, decided on the way:
annotations are marks, the keys of a mark are a closed set (`props` for the rest), the locale is
English by default, listed categories are open, no resolving per value of a control. What is
left: D3 beyond the names of mark types, the ticks of a color legend through `coords/ticks.js`
(the second half of D16), S5, S10, Z14 (as planned, later), Z11 (the fonts stay). The target of the
first load (≤ 108 kB gzip) is not reached: 112.7 kB (5.4.0: 117.7); the hover is a part of its
own, the new checks of E1 and the shared messages of D9 cost about 0.9 kB of it. Speed and sizes
against 5.4.0 are in the CHANGELOG.

**6.0 in one sentence.** The language says each thing in one way, the engine has each concept
once, and the first load and the mount are smaller and faster, with tests which keep them there.
6.0 is no release of features: what is in [features/](features/) waits for 6.1 unless it falls out.

**Two rules for everything below.**

1. *6.0 changes names and rules, not pictures.* A definition of 5 which is migrated draws what it
   drew. Where a default changes, the migration writes the old one.
2. *The bar of 5 stays*: no change makes the first load bigger or the mount slower unless it pays
   for it. From 6.0 on a test says so, not a person.

## 1. Goals

| | 5.4.0 | 6.0 | by |
|---|---|---|---|
| first load of the browser module | 117.7 kB gzip / 103.6 kB brotli, 2 requests in a chain | **≤ 108 kB / ≤ 95 kB, 1 request** | Z2, Z3, Z5–Z8, Z12 |
| first load inside an application (Vite, webpack) | 121.5 / 119.2 kB gzip, 9 files | the one of the module | Z1 |
| requests in a chain before a parquet chart draws | 5 (entry, base, definition, data, reader) | 3 | Z3, Z9 |
| a d3 update | +5.5 kB without anyone deciding it | +0 | Z4 |
| lazy parts | see the review | each within its line of the budget; new: hover ≤ 7.5 kB | size budget |
| npm tarball | 812 kB packed | ≤ 550 kB (Inter stays in it, see section 8) | Z1, Z10 |
| mount of the 87 examples, warm (sum) | 1,611 ms | **−15 %** | S1–S4, S8 (−12.8 % measured), S9 |
| mount of the 87 examples, cold (sum, localhost) | 7,250 ms | −5 % | S3, Z2; the rest of a cold mount is the browser |
| a cold mount at 40 ms per round trip (median example) | 337 ms | **−15 %** | Z3, S6, Z9 |
| a line of 50,000 dates: cold / warm / resize | 173 / 62 / 24 ms | −15 % / **−40 %** / **−40 %** | S1, S2, S3 |
| four charts of one file of 50,000 rows: cold / warm | 411 / 265 ms | −25 % / −35 % | S2, S3 |
| 20,000 points, warm | 121 ms | −10 % | S4 |
| a pointer move over 200 lines with a legend | 18.7 ms | −50 % | S7 |
| everything else of the benchmark (facets, resize, toggle and hover of the examples) | | no regression beyond the noise | |
| first attempts of a reader of the docs which fail | 9 of 26 | ≤ 3 of 26, with a fresh reviewer before the release | E1, E3–E6, E12 |
| mistakes a local page says nothing about | 36 of 63 | only the ones the check misses too, and those ≤ 4 (10 today) | E1, E10 |
| `gen-vis check` of a definition the draw refuses | exit 0 | exit 1 | E2 |
| places to edit for a new transform type / lazy part | 7 / 6 | 1 / 1 | D6, D7 |
| answers which have drifted apart (probes P1–P5 of the review) | 5 | 0, each probe is a test | D1, D2, D5, D7, D11 |
| definitions of 5 (`data/` of 5.4.0 and all downstream ones) | | all migrate without a hand; the picture is the same | section 5 |
| tests | 70 s wall, CI only with the Pages build | ≤ 45 s; tests run on every push and pull request | D15 |

The stretch below 100 kB needs definitions compiled ahead (Z14, up to −13 kB): not in 6.0.

## 2. Decisions on the language

Each line: what changes, why, and how a definition of 5 gets there. "auto" = `gen-vis migrate`
rewrites it and the lazy part which reads definitions of 5 does the same in memory (section 5).
Counts are in the review (E5).

### Rules

| | 5 | 6 | why | migration |
|---|---|---|---|---|
| **The units of a channel** (E3) | the mark type and the spelling decide: a number is a value for bars, rules, points and texts, pixels for lines and areas; `"=70"` is a value, `"=30 + 40"` pixels | a channel is a value on the scale of its dim. It is pixels only where a reference says so: `@y:scaled`, `@plot:top`, the fields of bands and stacks; `literal(n)` stays the way to write a plain number of pixels (**done**) | the trap the reviewers of 5.0 and of 5.4 both fell into; it needs the typed channels of D11 anyway | auto. No definition downstream changes its picture; the 8 numbers on lines of the editor's archive become `literal(n)` |
| **Expressions are strings** (E6) | four spellings; an object of one key is an expression or a part, a table of keys decides | `"=…"`, the short `"@name"`, and `{name}` in texts. An object is always a part. | one syntax in the docs, the schema, the types and the check; `expressionKeys` goes | auto: a printer writes the string (3 files of `data/`, none downstream) |
| **A stack belongs to its mark** (D11) | `stack` of a mark, `stacked` and `stackBy` of a dim; one stacked dim per chart | `stack` of the mark only, with `{ by }` for what `stackBy` said; every stacked mark draws (**done**) | the bug "a second stacked dim draws nothing" and its wrong message (D1) | auto (2 files, both in `data/`) |
| **A column where a dim is expected** (E4) | a column works in channels, filters and transforms, not in `by`, filter objects, `@ref` of attributes, `hover.columns` | a column works everywhere; it is a dim with defaults | 2 of the 9 failed first attempts | none: it only accepts more, so it lands in 5.x |
| **An expression of globals gives any value** (E7) | a name of a dim from `match` is read as a color, a part from `literal({})` is refused | expressions of globals are resolved before the translation: they can give a name, a part or `false` (**done**) | "one control switches the measure" has no way today | none |
| **Templates** (D2) | `{year}`, `{year:name}` in texts; a hover also fills dotted names; the check follows the hover | one reader: `{name}` and `{name:field}` of globals everywhere, `{dim.prop}` where there is a row (hover); the check knows which is which | the same text means two things today | none downstream (`{globals.x}` is used nowhere) |
| **Errors and warnings** (E2) | everything is a warning, exit 0 | what the draw refuses is an error, exit 1; `--strict` still fails on warnings | CI | scripts which read the exit code |

### Names

All auto. The old name is not read by 6 itself (see section 5 for how a definition of 5 is still
drawn); the check of 6 answers an old name with the new one (`orient` is `orientation` in gen-vis
6), so a hand, or a model which learned 5, is told.

| 5 | 6 | |
|---|---|---|
| annotation `above: true` | `layer: "above"` | `layer` is the word for what is drawn over what, of marks and annotations |
| annotation `labelPosition` | `label: { text, position }` | as `axis.title`; a text alone stays valid |
| mark `orient` | `orientation` | as legends and scales |
| rule `x1`, `x2`, `y1`, `y2` | `x0`, `x1`, `y0`, `y1` | the two ends of a span have one pair of names for bars, areas and rules. The only rename in which an old name means another thing afterwards: the `$schema` of the file says which is meant. |
| `axis.domain` | `axis.line` | it is the line of the axis, not the domain of the scale |
| text `dodge: 12` | `spread: 12` | `dodge` stays what it is for bars: groups beside each other |
| `scale.order` | `order` of the dim, also `{ by }` | one vocabulary of orders (`ascending`, `descending`, `rows`, a list, `{ by }`) for dims, marks and transforms; a dim of colors keeps its colors |
| `scale.pad`, `scale.domain`, `scale.zero`, `scale.nice`, `scale.include`, `scale.reverse` | the keys of the dim | `scale` keeps what is about the scale itself: `type`, `range`, `orientation`, `of` |
| `facets.scales` of a grid: `"all"` | `"shared"` | one word |
| filter `{ not }`, `{ range }` | an expression | two forms less; an object of dims and values stays |
| `$schema` `…/gen-vis@5/schema.json` | `…/gen-vis@6/schema.json` | |

"Where" keeps four words with one meaning each: `position` (which side of the plot: axes, legends,
titles, the hover), `layer` (over or under), `anchor` (a text beside its point), `place` (how labels
find their place in areas). `hover.side` and `axis.at` stay: they are something else (the side of
the pointer; a value of the other axis).

### Left as it is, on purpose

- (**Listed `categories` are all of them** was in this list: in 6 the other values of the data
  follow them, `"fromData": false` closes the list; `migrate` writes it into the definitions of 5,
  section 5.)
- Annotations are below the marks, a legend lists its categories also when a filter removed their
  rows. The first pages say it (E12). Changing them would change every chart for a gain on the
  first day only. (**The locale** was in this list as `de`: it is `en` in 6, `migrate` writes
  `"locale": "de"`, section 5.)
- **A band scale of dates**, `fit`, `overlap` and `place` of maps against labels of areas: not
  looked at closely enough to decide; they stay in `todo/language.md`.
- ~~**Annotations stay** as the short way to write reference lines, bands and texts. They are
  documented as marks with a label and a legend entry, and one engine draws them and rules (D16).~~
  Changed (2026-12-21, branch `v6-annotations`): `annotations` left the language. A rule, a rect,
  a text or a point at values is a mark (one per facet when its channels read no column); marks
  learnt what annotations had (`label`, `legend`, `rect` of ranges, polar rules and arcs of
  ranges) and draw in their order, `layer` says otherwise; `gen-vis migrate` and the part `v5`
  write the annotations of 5 as marks (D16, see `docs/migration-6.md`).

The default of the legend is the one default this plan wants to change; it is a decision for Peter
(section 8).

## 3. The order of work

### Phase 0: the guards (on main, 5.4.x, nothing changes for a user)

They come first because everything after them is judged by them.

- **The size budget as a test**: `scripts/size-budget.js` and `size-budget.json` (from
  `size/scripts/size-budget.mjs` of the review), run after `npm run lib` and in `prepublishOnly`,
  wrapped by `tests/size.test.js`. It follows the static imports of the entry, so it also counts a
  chain. Run against the d3 releases of 2026-12 it fails, which is what it is for.
- **The benchmark in the repo**: `bench/` (from `speed/bench/` of the review), `npm run bench`.
  It compares two builds in one run, interleaved per case, and reports paired ratios: this is the
  only form which holds on a shared machine (the same build against itself: ±1 % on the sums of the
  examples, ±10 % on a large case). It fails if a sum of the examples is more than 5 % slower or a
  large case more than 20 % (5 passes). It takes minutes, so it runs before a release and when a
  change touches the data or the draw, not in `npm test`. What runs in `npm test` are counts which
  do not depend on the machine: the requests of a cold mount and the depth of their chain, and the
  layouts and draws per mount.
- **The probes as tests**: P1–P5 of the review (`dedup/scripts/drift.test.js`), marked as known
  failures until their finding is fixed.
- **The corpus of 5**: `tests/v5/`, the definitions and data of `data/` as of 5.4.0 with their PNG
  baselines and snapshots. Nothing in it is edited again. It is what "the picture is the same"
  means in phase 2.
- **The census**: `scripts/census.js` (from `lead/census.cjs` and `lead/channels.cjs`): which keys
  and forms the definitions of a list of directories use. It is how a rename is counted before it is
  decided.
- **Tests** (D15, the first half): `tests/helpers/` with one set of fixtures and stubs, one test
  of the examples instead of six sweeps, `cli.test.js` split, the `tsc` test into `typecheck`,
  `@vitest/coverage-v8`, a workflow which runs `test` and `test:utc` on push and pull request.

### Phase 1: one source for each concept, and everything else which breaks nothing (5.5, 5.6)

Released as 5.x, each with its chain as today. A user of 5 gets all of it.

- **5.5.0, engine**: D1 (the drawn stack), D2 (templates), D3 (the registries feed the schema), D4
  (shared helpers, the cycle), D13 (the registry of mark types), D5 (`dimKind`), D6 (descriptors of
  transform types), D7 (the table of lazy parts), D8 (`compile` with its forms), D14 (defaults from
  one source). In this order: each makes the next cheaper.
- **5.5.0, load**: Z9 (the parquet reader with the fetch), Z5 (Vite 8.4), Z4 (d3 vendored), Z7, Z8,
  Z12.
- **5.5.0, speed**: S1 (the formats of the hover), S2 (the converted columns), S3 (the texts of
  dates), S4 (the names of attributes), S8 (label props). All measured, all without a change of a
  pixel. Then S6 (the lazy parts asked for with the data, on the table of D7) and S9 (the compiled
  definition by its text, on D8).
- **5.6.0, author**: E1 (the check by itself on a local page, the hint of an empty chart), E4
  (columns as dims), D9 with E9 (one catalogue of messages), E10 (the checks which are missing),
  E12 (the first pages), E13 (the CLI), the message of E7.
- **5.6.0, parts**: D12 (the closures along their seams; `measureEnv` out of `comp/vis.js` is the
  first half of D10), then Z2 (the hover after the first draw) and S7 (its box updated in place).
- **The last 5.x** ships `gen-vis migrate --check`: it lists what 6 will change in a definition,
  without writing. Downstream can see the cost before 6 exists.

### Phase 2: 6.0 (branch `v6`, alphas)

| alpha | what | why in this order |
|---|---|---|
| 1 | **The package**: Z1 (one build), Z3 (the entry is the base), Z6 (the Vue adapter as an entry), Z10 (parquet codecs opt-in). **The language, the mechanical half**: the names and "expressions are strings" (E5, E6), errors of the check (E2), `$schema` of 6, `gen-vis migrate`, the lazy part which reads definitions of 5. *The language half is done (E5 but the stack keys, E6, `$schema` of 6, `gen-vis migrate`, the part `v5`), with the default of the legend (decision 2).* | everything downstream can be tried from here on |
| 2 | **D10**: the prepared definition is not changed after `prepare`; the state of the user and the environment (width, font, inset, margins) are values of their own; the layout in two pure stages. The interface of `registerCoord`. | the stacks of alpha 3 are computed in the rows stage; the caches of the speed items sit on these two stages |
| 3 | **D11**: typed channels, a stack per mark, the units of a channel (E3), E7 in full, D16 as far as it falls out. E8: the schema and the types per mark type, from descriptors. *Done: D11 (typed channels, a stack per mark), E3 (the units of a channel), E7, E8 (the keys of each mark type, closed, the other attributes in `props`).* | the rules of the language which need the new model |
| beta | the chain on branches of the downstream repos (section 6), the test with a fresh reader of the docs, benchmark and sizes against 5.4.0 in the CHANGELOG | |

What 6.0 does not wait for: S5 (data in columns), S10 (a canvas for many marks), Z13 (annotations as
a lazy part; gone with D16), Z14 (compiled definitions).

## 4. How to work

- **Branches.** Phases 0 and 1 on `main`. `v6` starts from `main` when 5.6.0 is out; `main` stays
  the line of 5 for fixes and is merged into `v6`, never the other way before the release.
- **Alphas.** `6.0.0-alpha.N` from `v6` with the npm tag `alpha`, as 5.0 did; Peter publishes.
  Between alphas the chain follows by commit, on branches.
- **One finding, one change.** A change names its finding, starts with the test which fails
  (a probe, a count, a picture), removes its line from `docs/todo/` and adds one to the CHANGELOG.
- **The gates of every change**: `npm test` (with the size budget and the counts of the
  benchmark), the corpus of 5 from alpha 1 on. **Of every release**: `npm run bench` against the
  last release, interleaved, with the numbers in the CHANGELOG; the downstream script of section 6.
- **The budget only goes down.** A change which needs more bytes says so in its CHANGELOG line and
  moves the line of the budget in the same commit; nothing else moves it up.
- **Agents.** The items of phase 1 are independent enough for one agent each, in a worktree, with
  the maintainer merging; D10 and D11 are one piece of work each and not split.

## 5. Migration

**`gen-vis migrate`** (`bin/migrate.js`):

```
gen-vis migrate <files or directories> [--write] [--check] [--root <dir>] [--json]
```

- Without `--write` it prints what would change, per file and path; `--check` exits with 1 if
  anything would (for CI downstream); `--json` reads a definition from stdin and writes the result
  and the notes (for the editor, which keeps definitions also as YAML).
- **It keeps the look of a file.** It edits the text at the positions of the keys and values which
  change (a JSON reader which keeps offsets, in `bin/` only), so the diff of a hand-formatted file
  is the changed lines.
- **One table of rules** (`src/v5/rules.js`): a path pattern, a test and a rewrite, from an object
  to an object and notes. Three users: the CLI; the lazy part `v5` of the module; `migrateDef(def)`
  of `@preschen/gen-vis/check` for build scripts. The table works on parts of definitions too (the
  defaults of a house style, a parent).
- **A file is migrated by itself**: the renames need no parents. A changed default (the legend)
  needs the resolved chain: `migrate` resolves each chart and writes the old default
  (`"legend": false`) into the root-most file of its chain which declares the dim and is migrated
  in the same run, so a shared parent gets it once (the lead's decision of 2026-12-20). So does the
  locale, `en` in 6: `"locale": "de"` into the root-most file of a chain without `locale` and
  `language`; and the listed categories, open in 6: `"fromData": false` into the root-most file
  which lists categories of a dim of a chain without `fromData`.
- **Notes** for what it will not decide, with the path: a `scale.order` on a dim of colors, a
  number on a line it wrote as `literal(n)`.

**Definitions of 5 keep drawing in 6.** A file whose `$schema` is the one of 5 is rewritten in
memory by the lazy part `v5` (the same table), each file of a chain by its own `$schema`, with one
warning in the console which names `gen-vis migrate`. This costs the first load nothing (the test
of the version is there already), costs a definition of 5 one more request, and is the reason the
reader of 6 needs no aliases. It is what the documents of the editor need: their definitions are
in the repositories of their authors, not in a repo which can be migrated in one commit. 7.0
removes the part; the CLI keeps migrating.

A definition without `$schema` (an object given by the code of a page) is read as 6, as 5 reads it
as 5. The check answers keys of 5 in it with their new names.

**The proof** is the corpus of 5 (phase 0): every definition of it, through the part `v5`, draws
the PNG and the snapshot of 5.4.0; `migrate --write` over a copy of it, then the check of 6, has no
finding. A picture which is meant to differ is listed in the test with its reason.

## 6. The chain downstream

The order of 5 stays: wifo-genvis-shared → wifo_genvis → wifo.genvis → editor; energy-monitor
beside them. From alpha 1 on, `scripts/downstream.js` runs for each alpha: for every directory it
is given it copies the definitions, runs `migrate --write` and the check on the copy, exports each
chart with 5.4.0 (as it is) and with the alpha (migrated, and unmigrated through `v5`) and reports
the files changed, the notes and the pictures which differ. It writes nothing into those repos.

| repo | definitions | what 6.0 means there |
|---|---|---|
| wifo-genvis-shared | 13 fixtures, the defaults and schemes of the WIFO style | `update-genvis.sh` copies a smaller `esm/` (one entry, no codecs; it can leave out `fonts/`, WIFO has its own); the defaults go through `migrate`; `compatibleSince` 6.0.0; its hand list of filled mark types becomes the `filled` of the registry (D13) |
| wifo_genvis (Python) | 26 | the vendored build of shared; definitions of users with the `$schema` of 5 keep drawing, the warning of `v5` is passed on as a Python warning; `validate` gets the schema of 6 |
| wifo.genvis (R) | 13 | the same |
| editor | 87 in the repo (tests, templates, the archive); the documents of its users | nothing has to happen on the day of the upgrade (`v5`). Then: new charts are written as 6 (`GENVIS_SCHEMA` of `backend/editor/chartdefs.py:46`, the card of the assistant), a document is migrated when it is opened for editing (`migrate --json`), `chartdefs.py` uses `files(def)` and "a body over a file is a parent" instead of its own merge. The large groups are `orient` (44 files), `scale.pad` (48), `scale.order` (41): all auto. It no longer pays for the d3 of its lock (Z1). |
| energy-monitor/web | 81, 68 with a parent | renames in a few files (`axis.domain`, `scale.pad` → `pad`, text `dodge`); webpack gets one file; the first parquet chart of a page two round trips earlier (Z3, Z9); `build/pages.js:31` uses the template reader of `/check` instead of its pattern. Deploying is Peter's. |

The chart server of WIFO (xram) ran an old vendored gen-vis at the last note in `/workspace/TODO.md`:
it should be on 5.4 or later before 6.0, so that it takes the same step as the others.

## 7. Risks

| risk | what is done about it |
|---|---|
| Two rewrites of the core (D10, D11) in one major change pictures by accident | the PNG and snapshot tests of the examples (101 and 91 cases), the corpus of 5, the downstream script; one alpha each; D10 first, with no change of the language in it |
| The hover arrives late (Z2) | it loads at idle after the first draw; a proxy keeps the first pointer or key event and replays it; on a slow network the first hover waits for one request, measured in the benchmark with latency |
| Definitions of 5 are never migrated because they keep working | the warning of `v5`, an error of the check ("a definition of gen-vis 5: gen-vis migrate"), the editor migrates on edit; 7.0 removes the part |
| Vendored d3 misses a fix | `scripts/vendor-d3.js` vendors again from a version on request; the size budget and the tests judge the result |
| One build (Z1): an application with a d3 of its own has two copies; bundlers must copy the lazy chunks and fonts | none downstream uses d3 beside gen-vis; Vite and webpack were tried by the reviewer with `@preschen/gen-vis/esm`, which is this build already |
| New code eats the saved bytes (E4, D9, D11) | the budget is a test from phase 0 on and only goes down |
| The benchmark is noisy on a shared machine | counts (layouts, draws, forced layouts, requests) are tests; times are compared only A against B in one run and only before a release |
| The check on local pages (E1) surprises: 48 kB more on `localhost`, findings in the console | lazy and after the first draw; `check: false` turns it off; the benchmark and the tests set it |
| Models which write definitions learned 5 | `docs/card.md` is generated; the check answers the names of 5 with those of 6 |
| The plan is too large to finish | phases 0 and 1 are worth their effort without 6.0; alpha 1 alone is a coherent 6.0 if D10 and D11 have to move to 7 (then E3 and the stacks move with them) |

## 8. Decisions which are Peter's

1. **Definitions of 5 in 6: read them through the lazy part `v5`, or refuse them as 5 refuses 4?**
   Recommended: read them, for the whole of 6. The documents of the editor cannot be migrated in
   one commit, and it costs the first load nothing.
2. **A legend by default for a dim whose colors are drawn?** Today a legend needs `"legend": {}`;
   2 of 9 failed first attempts were a chart of colors without a key. Recommended: yes, with
   `"legend": false` to turn it off and `migrate` writing that into every definition of 5 which has
   none, so no existing chart changes. A chart with a key too many can be read, one without cannot;
   that counts most for definitions written by the assistant of the editor. The cost: charts with
   direct labels need `"legend": false`.
3. **The ends of a rule become `x0`, `x1`** (as bars)? It is the one rename where `x1` means
   another thing afterwards. Recommended: yes; the `$schema` tells the two apart and `migrate` does
   it. Without it the language keeps two pairs of names for the same thing.
4. **d3: vendor the sources which are used, or pin exact versions?** Recommended: vendor (a day).
   A pin still breaks with the next `npm update` of someone else's lock as long as `dist/` exists,
   and after Z1 it only moves the question to the next time the lock is renewed.
5. **The default font stays Inter?** The reviewer proposed `system-ui` and Inter as an option
   (−144 kB of tarball). Recommended: keep Inter (rule 1: no picture changes); the wrappers stop
   copying `fonts/`, which gets them the same saving without a change here.
6. **The check runs by itself on `localhost` and `file:` pages** (E1). Recommended: yes. It is the
   largest gain for an author and costs a visitor nothing. (**done** on `v6`, also of hosts of a
   private network; 0.33 kB gzip of the first load, see the CHANGELOG)
7. **What 6.0 promises to extensions.** `registerMarkType` and `registerCoord` have no known user.
   D10 and D11 change what a coordinate system gets and what `mark.props` holds. Recommended: keep
   `registerMarkType` with a helper for the references of 5 for one major, and say in
   `docs/extensions.md` that `registerCoord` is experimental until someone uses it.
8. **Whether 6.0 waits for both rewrites (D10, D11).** Recommended: yes, in this order. The rule of
   the units and the stacks per mark are what make 6 a better language, and they need D11; shipping
   the names first and the rules in 7 would migrate everybody twice.
9. **Compiled definitions (Z14) are not in 6.0.** Recommended: so. They are the only way below
   100 kB and a second code path to keep; decide after 6.0 with the numbers it has then.
10. **Data in columns (S5) after 6.0, not in it.** Recommended: so. S2 and S3 take most of the warm
    gain for a day of work; columns are a third rewrite of the core. What 6.0 does for it: marks of
    extensions, slots and events are promised rows they may read, not change, so the rows can become
    views later without a major.
11. **A canvas for many marks (S10)** is the only way to make 5,000 bars or 20,000 points much
    faster, and it is a feature with its own questions (hover, highlight, CSS). Recommended: not in
    6.0; decide when a real chart needs it.
